-- 0004_phase2_permissions_and_employees.sql
-- Phase 2: Extended RBAC permissions, role templates, and Employee Management tables

-- 1. Seed Phase 2 tenant-scoped permissions
INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('employees.read', 'View Employees', 'View company employee directory and profiles', 'employees', 'tenant'),
  ('employees.manage', 'Manage Employees', 'Create, edit, and manage employee records and metadata', 'employees', 'tenant'),
  ('employees.view_self', 'View Own Employee Profile', 'View own linked employee record', 'employees', 'tenant'),
  ('employees.edit_self', 'Edit Own Employee Profile', 'Update personal contact and emergency details', 'employees', 'tenant'),
  ('crm.read', 'View CRM', 'View leads, customers, contacts, and opportunities', 'crm', 'tenant'),
  ('crm.manage', 'Manage CRM', 'Create, edit, convert leads, and manage pipeline deals', 'crm', 'tenant'),
  ('crm.leads_assign', 'Assign CRM Leads', 'Assign or reassign leads to team members', 'crm', 'tenant'),
  ('projects.read', 'View Projects', 'View company projects and milestones', 'projects', 'tenant'),
  ('projects.manage', 'Manage Projects', 'Create, edit, and manage projects, members, and milestones', 'projects', 'tenant'),
  ('tasks.read', 'View Tasks', 'View tasks in accessible projects', 'tasks', 'tenant'),
  ('tasks.manage', 'Manage Tasks', 'Create, edit, assign, and update tasks and dependencies', 'tasks', 'tenant'),
  ('tasks.view_self', 'View & Update Assigned Tasks', 'View and update status/comments on assigned tasks', 'tasks', 'tenant'),
  ('attendance.read', 'View All Attendance', 'View company-wide attendance records', 'attendance', 'tenant'),
  ('attendance.manage', 'Manage Attendance', 'Edit and administer employee attendance records', 'attendance', 'tenant'),
  ('attendance.self', 'Self Check-In & Check-Out', 'Record own daily check-in, check-out, and view history', 'attendance', 'tenant'),
  ('timesheets.read', 'View All Timesheets', 'View and review employee timesheets and time entries', 'timesheets', 'tenant'),
  ('timesheets.manage', 'Manage & Approve Timesheets', 'Approve, reject, or log manual time entries', 'timesheets', 'tenant'),
  ('timesheets.self', 'Log Own Time & Timesheets', 'Log time entries and submit own timesheets', 'timesheets', 'tenant'),
  ('leave.read', 'View All Leave Requests', 'View company leave requests', 'leave', 'tenant'),
  ('leave.approve', 'Approve Leave Requests', 'Approve or reject employee leave requests', 'leave', 'tenant'),
  ('leave.self', 'Request Own Leave', 'Submit and cancel own leave requests', 'leave', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

-- 2. Helper to seed Phase 2 permissions and roles for a tenant
CREATE OR REPLACE FUNCTION public.seed_phase2_tenant_defaults(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_role_id uuid;
  v_admin_role_id uuid;
  v_emp_role_id uuid;
  v_hr_role_id uuid;
  v_pm_role_id uuid;
  v_sales_role_id uuid;
BEGIN
  -- Grant all tenant permissions to company_owner
  SELECT id INTO v_owner_role_id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'company_owner';
  IF v_owner_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_owner_role_id, p.id FROM public.permissions p WHERE p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Grant operational Phase 2 permissions to company_admin
  SELECT id INTO v_admin_role_id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'company_admin';
  IF v_admin_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_admin_role_id, p.id FROM public.permissions p WHERE p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Grant self-service permissions to employee role
  SELECT id INTO v_emp_role_id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'employee';
  IF v_emp_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_emp_role_id, p.id FROM public.permissions p
    WHERE p.key IN (
      'employees.view_self', 'employees.edit_self',
      'projects.read', 'tasks.view_self',
      'attendance.self', 'timesheets.self', 'leave.self'
    )
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Create HR Manager role template
  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (p_tenant_id, 'hr_manager', 'HR Manager', 'Manages employee directory, onboarding records, attendance, and leave approvals.', true)
  ON CONFLICT (tenant_id, key) DO NOTHING
  RETURNING id INTO v_hr_role_id;
  IF v_hr_role_id IS NULL THEN
    SELECT id INTO v_hr_role_id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'hr_manager';
  END IF;
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT p_tenant_id, v_hr_role_id, p.id FROM public.permissions p
  WHERE p.key IN (
    'tenant.read', 'users.read', 'departments.read',
    'employees.read', 'employees.manage', 'employees.view_self', 'employees.edit_self',
    'attendance.read', 'attendance.manage', 'attendance.self',
    'timesheets.read', 'leave.read', 'leave.approve', 'leave.self',
    'dashboard.view_department'
  )
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  -- Create Project Manager role template
  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (p_tenant_id, 'project_manager', 'Project Manager', 'Manages projects, milestones, tasks, and team timesheet approvals.', true)
  ON CONFLICT (tenant_id, key) DO NOTHING
  RETURNING id INTO v_pm_role_id;
  IF v_pm_role_id IS NULL THEN
    SELECT id INTO v_pm_role_id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'project_manager';
  END IF;
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT p_tenant_id, v_pm_role_id, p.id FROM public.permissions p
  WHERE p.key IN (
    'tenant.read', 'users.read', 'departments.read', 'employees.read',
    'projects.read', 'projects.manage', 'tasks.read', 'tasks.manage', 'tasks.view_self',
    'timesheets.read', 'timesheets.manage', 'timesheets.self',
    'attendance.self', 'leave.self', 'dashboard.view_department'
  )
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  -- Create Sales Manager role template
  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (p_tenant_id, 'sales_manager', 'Sales Manager', 'Manages CRM leads, customers, contacts, and sales pipeline opportunities.', true)
  ON CONFLICT (tenant_id, key) DO NOTHING
  RETURNING id INTO v_sales_role_id;
  IF v_sales_role_id IS NULL THEN
    SELECT id INTO v_sales_role_id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'sales_manager';
  END IF;
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT p_tenant_id, v_sales_role_id, p.id FROM public.permissions p
  WHERE p.key IN (
    'tenant.read', 'users.read', 'crm.read', 'crm.manage', 'crm.leads_assign',
    'employees.view_self', 'employees.edit_self', 'attendance.self', 'timesheets.self', 'leave.self'
  )
  ON CONFLICT (role_id, permission_id) DO NOTHING;
END;
$$;

-- Backfill existing tenants
DO $$
DECLARE
  v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase2_tenant_defaults(v_t.id);
  END LOOP;
END;
$$;

-- Trigger on new tenants so future companies automatically receive Phase 2 role templates
CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase2()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase2_tenant_defaults(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase2 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase2
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase2();

-- 3. Employees table (separate from auth.users; optional link to tenant_memberships)
CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  membership_id uuid,
  employee_number text NOT NULL CHECK (char_length(trim(employee_number)) >= 1),
  first_name text NOT NULL CHECK (char_length(trim(first_name)) >= 1),
  last_name text NOT NULL CHECK (char_length(trim(last_name)) >= 1),
  work_email text NOT NULL,
  personal_email text,
  phone text,
  job_title text,
  department_id uuid,
  manager_employee_id uuid,
  employment_type text NOT NULL DEFAULT 'full_time' CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'intern')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'terminated', 'onboarding')),
  joining_date date NOT NULL DEFAULT CURRENT_DATE,
  termination_date date,
  work_location text,
  emergency_contact_name text,
  emergency_contact_phone text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, employee_number),
  CONSTRAINT employees_membership_same_tenant_fkey
    FOREIGN KEY (tenant_id, membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL,
  CONSTRAINT employees_department_same_tenant_fkey
    FOREIGN KEY (tenant_id, department_id)
    REFERENCES public.departments(tenant_id, id)
    ON DELETE SET NULL,
  CONSTRAINT employees_manager_same_tenant_fkey
    FOREIGN KEY (tenant_id, manager_employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX employees_tenant_email_lower_idx ON public.employees (tenant_id, lower(work_email));
CREATE UNIQUE INDEX employees_tenant_membership_unique_idx ON public.employees (tenant_id, membership_id) WHERE membership_id IS NOT NULL;
CREATE INDEX employees_tenant_status_idx ON public.employees (tenant_id, status);
CREATE INDEX employees_tenant_dept_idx ON public.employees (tenant_id, department_id);

CREATE TRIGGER set_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Employee Document Metadata (metadata only, no file storage)
CREATE TABLE public.employee_documents_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  document_type text NOT NULL CHECK (document_type IN ('contract', 'id_proof', 'tax_form', 'certification', 'nda', 'other')),
  reference_code text,
  issued_at date,
  expires_at date,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT emp_docs_employee_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX emp_docs_tenant_employee_idx ON public.employee_documents_metadata (tenant_id, employee_id);

CREATE TRIGGER set_emp_docs_updated_at
  BEFORE UPDATE ON public.employee_documents_metadata
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper: get employee_id for current authenticated user in a tenant
CREATE OR REPLACE FUNCTION public.get_my_employee_id(
  p_tenant_id uuid,
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.id
  FROM public.employees e
  JOIN public.tenant_memberships tm ON tm.id = e.membership_id AND tm.tenant_id = e.tenant_id
  WHERE e.tenant_id = p_tenant_id
    AND tm.user_id = p_user_id
    AND tm.status = 'active'
  LIMIT 1;
$$;

-- 5. Enable RLS & Policies for Employees
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_documents_metadata ENABLE ROW LEVEL SECURITY;

CREATE POLICY employees_select_policy
  ON public.employees FOR SELECT
  TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'employees.read')
    OR public.has_tenant_permission(tenant_id, 'employees.manage')
    OR (
      public.has_tenant_permission(tenant_id, 'employees.view_self')
      AND id = public.get_my_employee_id(tenant_id)
    )
  );

CREATE POLICY employees_insert_policy
  ON public.employees FOR INSERT
  TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'employees.manage'));

CREATE POLICY employees_update_policy
  ON public.employees FOR UPDATE
  TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'employees.manage')
    OR (
      public.has_tenant_permission(tenant_id, 'employees.edit_self')
      AND id = public.get_my_employee_id(tenant_id)
    )
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'employees.manage')
    OR (
      public.has_tenant_permission(tenant_id, 'employees.edit_self')
      AND id = public.get_my_employee_id(tenant_id)
    )
  );

CREATE POLICY emp_docs_select_policy
  ON public.employee_documents_metadata FOR SELECT
  TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'employees.read')
    OR public.has_tenant_permission(tenant_id, 'employees.manage')
    OR (
      public.has_tenant_permission(tenant_id, 'employees.view_self')
      AND employee_id = public.get_my_employee_id(tenant_id)
    )
  );

CREATE POLICY emp_docs_insert_policy
  ON public.employee_documents_metadata FOR INSERT
  TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'employees.manage'));

CREATE POLICY emp_docs_delete_policy
  ON public.employee_documents_metadata FOR DELETE
  TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'employees.manage'));
