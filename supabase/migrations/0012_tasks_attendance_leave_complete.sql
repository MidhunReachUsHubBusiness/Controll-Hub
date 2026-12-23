-- 0012_tasks_attendance_leave_complete.sql
-- Phase 2.4 & 2.5: Task Checklists, Company Holidays, Attendance Overtime & Corrections

CREATE TABLE IF NOT EXISTS public.task_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  is_completed boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT task_checklists_task_same_tenant_fkey
    FOREIGN KEY (tenant_id, task_id)
    REFERENCES public.tasks(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS task_checklists_tenant_task_idx ON public.task_checklists (tenant_id, task_id, position);

CREATE TABLE IF NOT EXISTS public.company_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  holiday_date date NOT NULL,
  is_optional boolean NOT NULL DEFAULT false,
  description text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, holiday_date, name)
);

CREATE INDEX IF NOT EXISTS company_holidays_tenant_date_idx ON public.company_holidays (tenant_id, holiday_date);

ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS overtime_minutes integer NOT NULL DEFAULT 0 CHECK (overtime_minutes >= 0),
  ADD COLUMN IF NOT EXISTS break_minutes integer NOT NULL DEFAULT 0 CHECK (break_minutes >= 0);

CREATE TABLE IF NOT EXISTS public.attendance_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  attendance_record_id uuid NOT NULL REFERENCES public.attendance_records(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  requested_check_in_at timestamptz NOT NULL,
  requested_check_out_at timestamptz,
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 3),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by_membership_id uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT att_corr_emp_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE CASCADE
);

ALTER TABLE public.task_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_corrections ENABLE ROW LEVEL SECURITY;

CREATE POLICY task_checklists_select_policy ON public.task_checklists FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR public.is_task_assignee(tenant_id, task_id)
    OR EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.tenant_id = tenant_id AND public.is_project_member(tenant_id, t.project_id)
    )
  );
CREATE POLICY task_checklists_write_policy ON public.task_checklists FOR ALL TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR (public.has_tenant_permission(tenant_id, 'tasks.view_self') AND public.is_task_assignee(tenant_id, task_id))
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR (public.has_tenant_permission(tenant_id, 'tasks.view_self') AND public.is_task_assignee(tenant_id, task_id))
  );

CREATE POLICY company_holidays_select_policy ON public.company_holidays FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));
CREATE POLICY company_holidays_write_policy ON public.company_holidays FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'attendance.manage') OR public.has_tenant_permission(tenant_id, 'settings.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'attendance.manage') OR public.has_tenant_permission(tenant_id, 'settings.manage'));

CREATE POLICY att_corr_select_policy ON public.attendance_corrections FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'attendance.manage')
    OR public.has_tenant_permission(tenant_id, 'attendance.read')
    OR (public.has_tenant_permission(tenant_id, 'attendance.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY att_corr_insert_policy ON public.attendance_corrections FOR INSERT TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'attendance.manage')
    OR (public.has_tenant_permission(tenant_id, 'attendance.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY att_corr_update_policy ON public.attendance_corrections FOR UPDATE TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'attendance.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'attendance.manage'));
