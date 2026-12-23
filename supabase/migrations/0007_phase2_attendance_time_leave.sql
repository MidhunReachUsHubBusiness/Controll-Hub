-- 0007_phase2_attendance_time_leave.sql
-- Phase 2: Attendance, Time Tracking, Timesheets, and Leave Management

-- 1. Attendance Records (UTC timestamps, 1 record per employee per work_date)
CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  work_date date NOT NULL,
  check_in_at timestamptz NOT NULL,
  check_out_at timestamptz,
  worked_minutes integer GENERATED ALWAYS AS (
    CASE
      WHEN check_out_at IS NOT NULL THEN GREATEST(0, floor(extract(epoch FROM (check_out_at - check_in_at)) / 60)::integer)
      ELSE 0
    END
  ) STORED,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'half_day', 'remote', 'absent')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, employee_id, work_date),
  CHECK (check_out_at IS NULL OR check_out_at > check_in_at),
  CONSTRAINT attendance_employee_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX attendance_tenant_date_idx ON public.attendance_records (tenant_id, work_date DESC);

CREATE TRIGGER set_attendance_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Timesheets
CREATE TABLE public.timesheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  week_start_date date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected')),
  total_minutes integer NOT NULL DEFAULT 0 CHECK (total_minutes >= 0),
  submitted_at timestamptz,
  reviewed_by_membership_id uuid,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, employee_id, week_start_date),
  CONSTRAINT timesheets_employee_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT timesheets_reviewer_same_tenant_fkey
    FOREIGN KEY (tenant_id, reviewed_by_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX timesheets_tenant_status_idx ON public.timesheets (tenant_id, status, week_start_date DESC);

CREATE TRIGGER set_timesheets_updated_at
  BEFORE UPDATE ON public.timesheets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Time Entries
CREATE TABLE public.time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  timesheet_id uuid,
  project_id uuid NOT NULL,
  task_id uuid,
  entry_date date NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
  is_billable boolean NOT NULL DEFAULT true,
  is_manual boolean NOT NULL DEFAULT false,
  description text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT time_entries_employee_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT time_entries_timesheet_same_tenant_fkey
    FOREIGN KEY (tenant_id, timesheet_id)
    REFERENCES public.timesheets(tenant_id, id)
    ON DELETE SET NULL,
  CONSTRAINT time_entries_project_same_tenant_fkey
    FOREIGN KEY (tenant_id, project_id)
    REFERENCES public.projects(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT time_entries_task_same_tenant_fkey
    FOREIGN KEY (tenant_id, task_id)
    REFERENCES public.tasks(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX time_entries_tenant_employee_date_idx ON public.time_entries (tenant_id, employee_id, entry_date DESC);

CREATE TRIGGER set_time_entries_updated_at
  BEFORE UPDATE ON public.time_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Leave Types
CREATE TABLE public.leave_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  key text NOT NULL,
  name text NOT NULL,
  annual_allowance_days integer NOT NULL DEFAULT 15 CHECK (annual_allowance_days >= 0),
  is_paid boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, key)
);

CREATE TRIGGER set_leave_types_updated_at
  BEFORE UPDATE ON public.leave_types
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.seed_leave_types_for_tenant(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.leave_types (tenant_id, key, name, annual_allowance_days, is_paid)
  VALUES
    (p_tenant_id, 'annual', 'Annual Leave', 20, true),
    (p_tenant_id, 'sick', 'Sick Leave', 10, true),
    (p_tenant_id, 'casual', 'Casual Leave', 7, true),
    (p_tenant_id, 'unpaid', 'Unpaid Leave', 30, false)
  ON CONFLICT (tenant_id, key) DO NOTHING;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_leave_types_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_leave()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_leave_types_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_leave ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_leave
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_leave();

-- 5. Leave Requests
CREATE TABLE public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  leave_type_id uuid NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  total_days numeric(5, 1) NOT NULL CHECK (total_days > 0),
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  approver_membership_id uuid,
  decided_at timestamptz,
  decision_notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CHECK (end_date >= start_date),
  CONSTRAINT leave_requests_employee_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT leave_requests_type_same_tenant_fkey
    FOREIGN KEY (tenant_id, leave_type_id)
    REFERENCES public.leave_types(tenant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT leave_requests_approver_same_tenant_fkey
    FOREIGN KEY (tenant_id, approver_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX leave_requests_tenant_status_idx ON public.leave_requests (tenant_id, status, start_date DESC);

CREATE TRIGGER set_leave_requests_updated_at
  BEFORE UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Enable RLS & Policies
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY attendance_select_policy ON public.attendance_records FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'attendance.read')
    OR public.has_tenant_permission(tenant_id, 'attendance.manage')
    OR (public.has_tenant_permission(tenant_id, 'attendance.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY attendance_insert_policy ON public.attendance_records FOR INSERT TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'attendance.manage')
    OR (public.has_tenant_permission(tenant_id, 'attendance.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY attendance_update_policy ON public.attendance_records FOR UPDATE TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'attendance.manage')
    OR (public.has_tenant_permission(tenant_id, 'attendance.self') AND employee_id = public.get_my_employee_id(tenant_id))
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'attendance.manage')
    OR (public.has_tenant_permission(tenant_id, 'attendance.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );

CREATE POLICY timesheets_select_policy ON public.timesheets FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'timesheets.read')
    OR public.has_tenant_permission(tenant_id, 'timesheets.manage')
    OR (public.has_tenant_permission(tenant_id, 'timesheets.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY timesheets_write_policy ON public.timesheets FOR ALL TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'timesheets.manage')
    OR (public.has_tenant_permission(tenant_id, 'timesheets.self') AND employee_id = public.get_my_employee_id(tenant_id))
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'timesheets.manage')
    OR (public.has_tenant_permission(tenant_id, 'timesheets.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );

CREATE POLICY time_entries_select_policy ON public.time_entries FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'timesheets.read')
    OR public.has_tenant_permission(tenant_id, 'timesheets.manage')
    OR (public.has_tenant_permission(tenant_id, 'timesheets.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY time_entries_write_policy ON public.time_entries FOR ALL TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'timesheets.manage')
    OR (
      public.has_tenant_permission(tenant_id, 'timesheets.self')
      AND employee_id = public.get_my_employee_id(tenant_id)
      AND is_manual = false
    )
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'timesheets.manage')
    OR (
      public.has_tenant_permission(tenant_id, 'timesheets.self')
      AND employee_id = public.get_my_employee_id(tenant_id)
      AND is_manual = false
    )
  );

CREATE POLICY leave_types_select_policy ON public.leave_types FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY leave_requests_select_policy ON public.leave_requests FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'leave.read')
    OR public.has_tenant_permission(tenant_id, 'leave.approve')
    OR (public.has_tenant_permission(tenant_id, 'leave.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY leave_requests_insert_policy ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'leave.approve')
    OR (public.has_tenant_permission(tenant_id, 'leave.self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY leave_requests_update_policy ON public.leave_requests FOR UPDATE TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'leave.approve')
    OR (
      public.has_tenant_permission(tenant_id, 'leave.self')
      AND employee_id = public.get_my_employee_id(tenant_id)
      AND status = 'pending'
    )
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'leave.approve')
    OR (
      public.has_tenant_permission(tenant_id, 'leave.self')
      AND employee_id = public.get_my_employee_id(tenant_id)
      AND status IN ('pending', 'cancelled')
    )
  );
