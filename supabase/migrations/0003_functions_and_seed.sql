-- 0003_functions_and_seed.sql
-- Seed permission catalog, auth triggers, last-owner protection, and atomic onboarding RPC

-- 1. Seed global tenant-scoped permission catalog
INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('tenant.read', 'View Company Profile', 'View company details and workspace overview', 'company', 'tenant'),
  ('tenant.update', 'Manage Company Profile', 'Update company name, legal details, and contact info', 'company', 'tenant'),
  ('settings.manage', 'Manage Company Settings', 'Configure workspace defaults, retention, and security policies', 'company', 'tenant'),
  ('users.read', 'View Users', 'View team members, profiles, and department assignments', 'users', 'tenant'),
  ('users.invite', 'Invite Users', 'Send and revoke workspace invitations', 'users', 'tenant'),
  ('users.manage', 'Manage Users & Access', 'Edit memberships, assign roles, departments, and suspend/activate users', 'users', 'tenant'),
  ('departments.read', 'View Departments', 'View company departments and assigned managers', 'departments', 'tenant'),
  ('departments.manage', 'Manage Departments', 'Create, edit, assign managers, and deactivate departments', 'departments', 'tenant'),
  ('roles.read', 'View Roles & Permissions', 'View workspace roles and their permission matrices', 'roles', 'tenant'),
  ('roles.manage', 'Manage Roles & Permissions', 'Create custom roles and update role permissions', 'roles', 'tenant'),
  ('audit.read', 'View Audit Logs', 'Inspect security and administrative audit trail', 'audit', 'tenant'),
  ('dashboard.view_org', 'View Organization Dashboard', 'View organization-wide metrics and administrative summary', 'dashboard', 'tenant'),
  ('dashboard.view_department', 'View Department Dashboard', 'View department-level metrics and team summary', 'dashboard', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

-- 2. Sync new auth.users to public.profiles automatically
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(COALESCE(NEW.email, ''), '@', 1))
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Protect the last active Company Owner from removal or deactivation
CREATE OR REPLACE FUNCTION public.count_active_company_owners(p_tenant_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(DISTINCT tm.id)::integer
  FROM public.tenant_memberships tm
  JOIN public.membership_roles mr ON mr.membership_id = tm.id AND mr.tenant_id = tm.tenant_id
  JOIN public.roles r ON r.id = mr.role_id AND r.tenant_id = tm.tenant_id
  WHERE tm.tenant_id = p_tenant_id
    AND tm.status = 'active'
    AND r.key = 'company_owner'
    AND r.is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.prevent_last_owner_role_removal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role_key text;
  v_remaining_owners integer;
BEGIN
  SELECT key INTO v_role_key
  FROM public.roles
  WHERE id = OLD.role_id AND tenant_id = OLD.tenant_id;

  IF v_role_key = 'company_owner' THEN
    SELECT count(DISTINCT tm.id)::integer INTO v_remaining_owners
    FROM public.tenant_memberships tm
    JOIN public.membership_roles mr ON mr.membership_id = tm.id AND mr.tenant_id = tm.tenant_id
    JOIN public.roles r ON r.id = mr.role_id AND r.tenant_id = tm.tenant_id
    WHERE tm.tenant_id = OLD.tenant_id
      AND tm.status = 'active'
      AND r.key = 'company_owner'
      AND r.is_active = true
      AND mr.id <> OLD.id;

    IF v_remaining_owners < 1 THEN
      RAISE EXCEPTION 'Cannot remove the last active Company Owner from this workspace.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER protect_last_owner_on_role_delete
  BEFORE DELETE ON public.membership_roles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_last_owner_role_removal();

CREATE OR REPLACE FUNCTION public.prevent_last_owner_deactivation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_owner boolean;
  v_remaining_owners integer;
BEGIN
  IF OLD.status = 'active' AND NEW.status <> 'active' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.membership_roles mr
      JOIN public.roles r ON r.id = mr.role_id AND r.tenant_id = mr.tenant_id
      WHERE mr.membership_id = OLD.id
        AND mr.tenant_id = OLD.tenant_id
        AND r.key = 'company_owner'
        AND r.is_active = true
    ) INTO v_is_owner;

    IF v_is_owner THEN
      SELECT count(DISTINCT tm.id)::integer INTO v_remaining_owners
      FROM public.tenant_memberships tm
      JOIN public.membership_roles mr ON mr.membership_id = tm.id AND mr.tenant_id = tm.tenant_id
      JOIN public.roles r ON r.id = mr.role_id AND r.tenant_id = tm.tenant_id
      WHERE tm.tenant_id = OLD.tenant_id
        AND tm.status = 'active'
        AND r.key = 'company_owner'
        AND r.is_active = true
        AND tm.id <> OLD.id;

      IF v_remaining_owners < 1 THEN
        RAISE EXCEPTION 'Cannot deactivate or suspend the last active Company Owner.'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_last_owner_on_membership_update
  BEFORE UPDATE OF status ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION public.prevent_last_owner_deactivation();

-- 4. Atomic Company Onboarding RPC
CREATE OR REPLACE FUNCTION public.create_company_with_owner(
  p_name text,
  p_slug text,
  p_legal_name text DEFAULT NULL,
  p_industry text DEFAULT 'Software & IT',
  p_business_email text DEFAULT NULL,
  p_country text DEFAULT 'United States',
  p_timezone text DEFAULT 'UTC',
  p_website text DEFAULT NULL,
  p_company_size text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_user_email text;
  v_tenant_id uuid;
  v_membership_id uuid;
  v_owner_role_id uuid;
  v_admin_role_id uuid;
  v_manager_role_id uuid;
  v_employee_role_id uuid;
  v_clean_slug text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to create a company.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT email INTO v_user_email FROM public.profiles WHERE id = v_user_id;
  IF v_user_email IS NULL THEN
    RAISE EXCEPTION 'User profile not found.'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  v_clean_slug := lower(regexp_replace(trim(p_slug), '[^a-z0-9-]+', '-', 'g'));
  v_clean_slug := regexp_replace(v_clean_slug, '^-+|-+$', '', 'g');

  IF char_length(v_clean_slug) < 2 THEN
    RAISE EXCEPTION 'Company slug must be at least 2 characters.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_clean_slug) THEN
    RAISE EXCEPTION 'A company with this workspace URL slug already exists.'
      USING ERRCODE = 'unique_violation';
  END IF;

  -- Create tenant
  INSERT INTO public.tenants (
    name, slug, legal_name, industry, business_email,
    country, timezone, website, company_size, created_by
  )
  VALUES (
    trim(p_name),
    v_clean_slug,
    NULLIF(trim(COALESCE(p_legal_name, '')), ''),
    COALESCE(NULLIF(trim(COALESCE(p_industry, '')), ''), 'Software & IT'),
    COALESCE(NULLIF(trim(COALESCE(p_business_email, '')), ''), v_user_email),
    COALESCE(NULLIF(trim(COALESCE(p_country, '')), ''), 'United States'),
    COALESCE(NULLIF(trim(COALESCE(p_timezone, '')), ''), 'UTC'),
    NULLIF(trim(COALESCE(p_website, '')), ''),
    NULLIF(trim(COALESCE(p_company_size, '')), ''),
    v_user_id
  )
  RETURNING id INTO v_tenant_id;

  -- Create default tenant settings
  INSERT INTO public.tenant_settings (tenant_id, default_timezone)
  VALUES (v_tenant_id, COALESCE(NULLIF(trim(COALESCE(p_timezone, '')), ''), 'UTC'));

  -- Seed initial system roles for this tenant
  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (v_tenant_id, 'company_owner', 'Company Owner', 'Full administrative control over the company workspace, billing settings, and ownership.', true)
  RETURNING id INTO v_owner_role_id;

  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (v_tenant_id, 'company_admin', 'Company Admin', 'Manages users, departments, roles, and operational settings.', true)
  RETURNING id INTO v_admin_role_id;

  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (v_tenant_id, 'department_manager', 'Department Manager', 'Oversees assigned department members and department operations.', true)
  RETURNING id INTO v_manager_role_id;

  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (v_tenant_id, 'employee', 'Employee', 'Standard workspace member access.', true)
  RETURNING id INTO v_employee_role_id;

  -- Company Owner gets all tenant permissions
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT v_tenant_id, v_owner_role_id, p.id
  FROM public.permissions p
  WHERE p.scope = 'tenant';

  -- Company Admin gets all except tenant.update? No, admins manage users/depts/roles/audit/settings/company
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT v_tenant_id, v_admin_role_id, p.id
  FROM public.permissions p
  WHERE p.key IN (
    'tenant.read', 'tenant.update', 'settings.manage',
    'users.read', 'users.invite', 'users.manage',
    'departments.read', 'departments.manage',
    'roles.read', 'roles.manage',
    'audit.read', 'dashboard.view_org', 'dashboard.view_department'
  );

  -- Department Manager permissions
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT v_tenant_id, v_manager_role_id, p.id
  FROM public.permissions p
  WHERE p.key IN (
    'tenant.read', 'users.read', 'departments.read', 'dashboard.view_department'
  );

  -- Employee permissions
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT v_tenant_id, v_employee_role_id, p.id
  FROM public.permissions p
  WHERE p.key IN ('tenant.read', 'departments.read');

  -- Create initial active membership for creator
  INSERT INTO public.tenant_memberships (tenant_id, user_id, status, job_title)
  VALUES (v_tenant_id, v_user_id, 'active', 'Founder / Owner')
  RETURNING id INTO v_membership_id;

  -- Assign Company Owner role
  INSERT INTO public.membership_roles (tenant_id, membership_id, role_id, assigned_by)
  VALUES (v_tenant_id, v_membership_id, v_owner_role_id, v_user_id);

  -- Record immutable audit log
  INSERT INTO public.audit_logs (
    tenant_id, actor_user_id, actor_email, scope, action, target_type, target_id, metadata
  )
  VALUES (
    v_tenant_id,
    v_user_id,
    v_user_email,
    'tenant',
    'tenant.created',
    'tenant',
    v_tenant_id::text,
    jsonb_build_object('name', trim(p_name), 'slug', v_clean_slug)
  );

  RETURN v_tenant_id;
END;
$$;

-- 5. Accept pending invitations for the authenticated user
CREATE OR REPLACE FUNCTION public.accept_pending_invitations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_user_email text;
  v_inv RECORD;
  v_membership_id uuid;
  v_accepted_count integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN 0;
  END IF;

  SELECT email INTO v_user_email FROM public.profiles WHERE id = v_user_id;
  IF v_user_email IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_inv IN
    SELECT i.*
    FROM public.invitations i
    JOIN public.tenants t ON t.id = i.tenant_id
    WHERE lower(i.email) = lower(v_user_email)
      AND i.status = 'pending'
      AND i.expires_at > timezone('utc', now())
      AND t.status = 'active'
  LOOP
    INSERT INTO public.tenant_memberships (
      tenant_id, user_id, department_id, status, invited_by
    )
    VALUES (
      v_inv.tenant_id, v_user_id, v_inv.department_id, 'active', v_inv.invited_by
    )
    ON CONFLICT (tenant_id, user_id) DO UPDATE SET
      status = 'active',
      department_id = COALESCE(EXCLUDED.department_id, public.tenant_memberships.department_id)
    RETURNING id INTO v_membership_id;

    INSERT INTO public.membership_roles (
      tenant_id, membership_id, role_id, assigned_by
    )
    VALUES (
      v_inv.tenant_id, v_membership_id, v_inv.role_id, v_inv.invited_by
    )
    ON CONFLICT (membership_id, role_id) DO NOTHING;

    UPDATE public.invitations
    SET status = 'accepted',
        accepted_at = timezone('utc', now()),
        accepted_by = v_user_id
    WHERE id = v_inv.id;

    INSERT INTO public.audit_logs (
      tenant_id, actor_user_id, actor_email, scope, action, target_type, target_id, metadata
    )
    VALUES (
      v_inv.tenant_id,
      v_user_id,
      v_user_email,
      'tenant',
      'invitation.accepted',
      'invitation',
      v_inv.id::text,
      jsonb_build_object('email', v_user_email, 'role_id', v_inv.role_id)
    );

    v_accepted_count := v_accepted_count + 1;
  END LOOP;

  RETURN v_accepted_count;
END;
$$;
