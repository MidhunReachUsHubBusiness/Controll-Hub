-- 0017_fix_profile_recovery_and_onboarding.sql
-- Fix "User profile not found." during company onboarding by:
-- 1. Backfilling any existing auth.users rows missing from public.profiles
-- 2. Adding strict own-profile INSERT RLS policy (id = auth.uid())
-- 3. Providing idempotent public.ensure_current_user_profile() RPC
-- 4. Ensuring on_auth_user_created trigger exists and is idempotent
-- 5. Hardening create_company_with_owner() to atomically recover a missing profile for auth.uid()

-- 1. Backfill existing authenticated users who do not yet have a profile row
INSERT INTO public.profiles (id, email, full_name)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(
    NULLIF(trim(COALESCE(u.raw_user_meta_data ->> 'full_name', '')), ''),
    NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
    'User'
  )
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- 2. Allow authenticated users to insert ONLY their own profile row
DROP POLICY IF EXISTS profiles_insert_own_policy ON public.profiles;
CREATE POLICY profiles_insert_own_policy
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

-- 3. Re-ensure handle_new_user() trigger on auth.users is up to date and idempotent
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
    COALESCE(
      NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
      NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      'User'
    )
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(trim(public.profiles.full_name), ''), EXCLUDED.full_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4. Idempotent self-recovery RPC for the currently authenticated user (never accepts arbitrary user IDs)
CREATE OR REPLACE FUNCTION public.ensure_current_user_profile()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_auth_email text;
  v_auth_name text;
  v_profile public.profiles;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF FOUND THEN
    RETURN v_profile;
  END IF;

  SELECT
    COALESCE(u.email, ''),
    COALESCE(
      NULLIF(trim(COALESCE(u.raw_user_meta_data ->> 'full_name', '')), ''),
      NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
      'User'
    )
  INTO v_auth_email, v_auth_name
  FROM auth.users u
  WHERE u.id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Authenticated user record not found.'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  INSERT INTO public.profiles (id, email, full_name)
  VALUES (v_user_id, v_auth_email, v_auth_name)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(trim(public.profiles.full_name), ''), EXCLUDED.full_name)
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_current_user_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_current_user_profile() TO authenticated;

-- 5. Harden create_company_with_owner to recover a missing profile for auth.uid() atomically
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
  v_auth_name text;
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
    SELECT
      COALESCE(u.email, ''),
      COALESCE(
        NULLIF(trim(COALESCE(u.raw_user_meta_data ->> 'full_name', '')), ''),
        NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
        'User'
      )
    INTO v_user_email, v_auth_name
    FROM auth.users u
    WHERE u.id = v_user_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'User profile not found.'
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    INSERT INTO public.profiles (id, email, full_name)
    VALUES (v_user_id, v_user_email, v_auth_name)
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      full_name = COALESCE(NULLIF(trim(public.profiles.full_name), ''), EXCLUDED.full_name);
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

  INSERT INTO public.tenant_settings (tenant_id, default_timezone)
  VALUES (v_tenant_id, COALESCE(NULLIF(trim(COALESCE(p_timezone, '')), ''), 'UTC'));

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

  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT v_tenant_id, v_owner_role_id, p.id
  FROM public.permissions p
  WHERE p.scope = 'tenant';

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

  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT v_tenant_id, v_manager_role_id, p.id
  FROM public.permissions p
  WHERE p.key IN (
    'tenant.read', 'users.read', 'departments.read', 'dashboard.view_department'
  );

  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT v_tenant_id, v_employee_role_id, p.id
  FROM public.permissions p
  WHERE p.key IN ('tenant.read', 'departments.read');

  INSERT INTO public.tenant_memberships (tenant_id, user_id, status, job_title)
  VALUES (v_tenant_id, v_user_id, 'active', 'Founder / Owner')
  RETURNING id INTO v_membership_id;

  INSERT INTO public.membership_roles (tenant_id, membership_id, role_id, assigned_by)
  VALUES (v_tenant_id, v_membership_id, v_owner_role_id, v_user_id);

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
