-- 0008_phase2_1_employee_enhancements.sql
-- Phase 2.1: Granular Employee RBAC permissions, auth_user_id, probation_end_date,
-- created_by, and circular reporting prevention trigger

-- 1. Add missing columns to public.employees (non-destructive)
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS probation_end_date date,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS employees_tenant_auth_user_unique_idx
  ON public.employees (tenant_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS employees_tenant_job_title_idx
  ON public.employees (tenant_id, job_title);

CREATE INDEX IF NOT EXISTS employees_tenant_manager_idx
  ON public.employees (tenant_id, manager_employee_id);

-- 2. Prevent self-reporting and circular reporting relationships
CREATE OR REPLACE FUNCTION public.prevent_circular_reporting_manager()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_cycle boolean := false;
BEGIN
  IF NEW.manager_employee_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.manager_employee_id = NEW.id THEN
    RAISE EXCEPTION 'An employee cannot report to themselves.'
      USING ERRCODE = 'check_violation';
  END IF;

  WITH RECURSIVE chain AS (
    SELECT e.id, e.manager_employee_id
    FROM public.employees e
    WHERE e.id = NEW.manager_employee_id
      AND e.tenant_id = NEW.tenant_id
    UNION ALL
    SELECT parent.id, parent.manager_employee_id
    FROM public.employees parent
    JOIN chain c ON c.manager_employee_id = parent.id
    WHERE parent.tenant_id = NEW.tenant_id
  )
  SELECT EXISTS (SELECT 1 FROM chain WHERE id = NEW.id) INTO v_has_cycle;

  IF v_has_cycle THEN
    RAISE EXCEPTION 'Circular reporting hierarchy detected.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_prevent_circular_reporting ON public.employees;
CREATE TRIGGER trigger_prevent_circular_reporting
  BEFORE INSERT OR UPDATE OF manager_employee_id ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.prevent_circular_reporting_manager();

-- 3. Seed granular Phase 2.1 Employee permissions
INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('employees.view', 'View Employee Directory', 'View non-sensitive employee directory and profiles', 'employees', 'tenant'),
  ('employees.create', 'Create Employees', 'Add new employee records', 'employees', 'tenant'),
  ('employees.update', 'Update Employees', 'Edit employee employment and organizational details', 'employees', 'tenant'),
  ('employees.deactivate', 'Deactivate Employees', 'Deactivate or terminate employee records', 'employees', 'tenant'),
  ('employees.view_sensitive', 'View Sensitive HR Info', 'View personal email, phone number, and confidential HR notes', 'employees', 'tenant'),
  ('employees.manage_department', 'Manage Employee Department', 'Reassign employee departments', 'employees', 'tenant'),
  ('employees.manage_reporting', 'Manage Reporting Hierarchy', 'Assign and update reporting managers', 'employees', 'tenant'),
  ('employees.invite', 'Invite Employees', 'Send workspace invitations for unlinked employees', 'employees', 'tenant'),
  ('employees.update_own_profile', 'Update Own Profile', 'Update permitted self-service contact details', 'employees', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

-- 4. Update seed_phase2_tenant_defaults to include granular Phase 2.1 permissions
CREATE OR REPLACE FUNCTION public.seed_phase2_1_permissions_for_tenant(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role RECORD;
BEGIN
  -- Company Owner & Company Admin get all tenant permissions
  FOR v_role IN
    SELECT id FROM public.roles
    WHERE tenant_id = p_tenant_id AND key IN ('company_owner', 'company_admin')
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p WHERE p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  -- HR Manager gets granular employee permissions
  FOR v_role IN
    SELECT id FROM public.roles
    WHERE tenant_id = p_tenant_id AND key = 'hr_manager'
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.key IN (
      'employees.view', 'employees.create', 'employees.update', 'employees.deactivate',
      'employees.view_sensitive', 'employees.manage_department', 'employees.manage_reporting',
      'employees.invite', 'employees.update_own_profile'
    )
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  -- Employee gets self-service permission
  FOR v_role IN
    SELECT id FROM public.roles
    WHERE tenant_id = p_tenant_id AND key = 'employee'
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.key IN ('employees.update_own_profile')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase2_1_permissions_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase2_1()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase2_1_permissions_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase2_1 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase2_1
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase2_1();

-- 5. Update RLS policies on public.employees to honor both granular Phase 2.1 and Phase 2 permissions
DROP POLICY IF EXISTS employees_select_policy ON public.employees;
CREATE POLICY employees_select_policy
  ON public.employees FOR SELECT
  TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'employees.view')
    OR public.has_tenant_permission(tenant_id, 'employees.read')
    OR public.has_tenant_permission(tenant_id, 'employees.manage')
    OR (
      (
        public.has_tenant_permission(tenant_id, 'employees.view_self')
        OR public.has_tenant_permission(tenant_id, 'employees.update_own_profile')
      )
      AND (
        id = public.get_my_employee_id(tenant_id)
        OR auth_user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS employees_insert_policy ON public.employees;
CREATE POLICY employees_insert_policy
  ON public.employees FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'employees.create')
    OR public.has_tenant_permission(tenant_id, 'employees.manage')
  );

DROP POLICY IF EXISTS employees_update_policy ON public.employees;
CREATE POLICY employees_update_policy
  ON public.employees FOR UPDATE
  TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'employees.update')
    OR public.has_tenant_permission(tenant_id, 'employees.deactivate')
    OR public.has_tenant_permission(tenant_id, 'employees.manage')
    OR (
      (
        public.has_tenant_permission(tenant_id, 'employees.edit_self')
        OR public.has_tenant_permission(tenant_id, 'employees.update_own_profile')
      )
      AND (
        id = public.get_my_employee_id(tenant_id)
        OR auth_user_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'employees.update')
    OR public.has_tenant_permission(tenant_id, 'employees.deactivate')
    OR public.has_tenant_permission(tenant_id, 'employees.manage')
    OR (
      (
        public.has_tenant_permission(tenant_id, 'employees.edit_self')
        OR public.has_tenant_permission(tenant_id, 'employees.update_own_profile')
      )
      AND (
        id = public.get_my_employee_id(tenant_id)
        OR auth_user_id = auth.uid()
      )
    )
  );
