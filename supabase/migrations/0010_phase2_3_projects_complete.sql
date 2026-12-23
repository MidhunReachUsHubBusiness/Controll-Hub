-- 0010_phase2_3_projects_complete.sql
-- Phase 2.3: Complete Project Management enhancements, project_activities, and granular RBAC permissions

-- 1. Granular Project Management permissions
INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('projects.view', 'View Projects', 'View projects, milestones, and team members', 'projects', 'tenant'),
  ('projects.create', 'Create Projects', 'Create new internal and client projects', 'projects', 'tenant'),
  ('projects.update', 'Update Projects', 'Edit project details, status, priority, and progress', 'projects', 'tenant'),
  ('projects.delete', 'Delete Projects', 'Permanently delete unused projects', 'projects', 'tenant'),
  ('projects.archive', 'Archive Projects', 'Archive or restore projects', 'projects', 'tenant'),
  ('projects.manage_members', 'Manage Project Team', 'Add or remove employees and assign project roles', 'projects', 'tenant'),
  ('projects.manage_milestones', 'Manage Milestones', 'Create, edit, and complete project milestones', 'projects', 'tenant'),
  ('projects.view_reports', 'View Project Reports', 'View project dashboard metrics and reports', 'projects', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

CREATE OR REPLACE FUNCTION public.seed_phase2_3_projects_for_tenant(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role RECORD;
BEGIN
  FOR v_role IN
    SELECT id FROM public.roles
    WHERE tenant_id = p_tenant_id AND key IN ('company_owner', 'company_admin', 'project_manager')
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id
    FROM public.permissions p
    WHERE p.category = 'projects' AND p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  FOR v_role IN
    SELECT id FROM public.roles
    WHERE tenant_id = p_tenant_id AND key = 'employee'
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id
    FROM public.permissions p
    WHERE p.key IN ('projects.view')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase2_3_projects_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase2_3()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase2_3_projects_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase2_3 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase2_3
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase2_3();

-- 2. Extend projects, project_members, and project_milestones non-destructively
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS estimated_cost numeric(14, 2) CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  ADD COLUMN IF NOT EXISTS manager_employee_id uuid,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notes text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_manager_employee_same_tenant_fkey') THEN
    ALTER TABLE public.projects
      ADD CONSTRAINT projects_manager_employee_same_tenant_fkey
      FOREIGN KEY (tenant_id, manager_employee_id)
      REFERENCES public.employees(tenant_id, id)
      ON DELETE SET NULL;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS projects_tenant_archived_idx ON public.projects (tenant_id, is_archived, status);
CREATE INDEX IF NOT EXISTS projects_tenant_customer_idx ON public.projects (tenant_id, customer_id);

ALTER TABLE public.project_members
  ADD COLUMN IF NOT EXISTS employee_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_members_employee_same_tenant_fkey') THEN
    ALTER TABLE public.project_members
      ADD CONSTRAINT project_members_employee_same_tenant_fkey
      FOREIGN KEY (tenant_id, employee_id)
      REFERENCES public.employees(tenant_id, id)
      ON DELETE CASCADE;
  END IF;
END;
$$;

ALTER TABLE public.project_milestones
  ADD COLUMN IF NOT EXISTS owner_employee_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_milestones_owner_emp_same_tenant_fkey') THEN
    ALTER TABLE public.project_milestones
      ADD CONSTRAINT project_milestones_owner_emp_same_tenant_fkey
      FOREIGN KEY (tenant_id, owner_employee_id)
      REFERENCES public.employees(tenant_id, id)
      ON DELETE SET NULL;
  END IF;
END;
$$;

-- 3. Project Activities table
CREATE TABLE IF NOT EXISTS public.project_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  activity_type text NOT NULL CHECK (activity_type IN ('note', 'status_change', 'member_added', 'member_removed', 'milestone_update', 'budget_update')),
  summary text NOT NULL CHECK (char_length(trim(summary)) >= 2),
  details text,
  actor_membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT project_activities_project_same_tenant_fkey
    FOREIGN KEY (tenant_id, project_id)
    REFERENCES public.projects(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT project_activities_actor_same_tenant_fkey
    FOREIGN KEY (tenant_id, actor_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS project_activities_tenant_project_idx
  ON public.project_activities (tenant_id, project_id, created_at DESC);

ALTER TABLE public.project_activities ENABLE ROW LEVEL SECURITY;

-- 4. Update RLS policies for granular Phase 2.3 permissions
DROP POLICY IF EXISTS projects_select_policy ON public.projects;
CREATE POLICY projects_select_policy ON public.projects FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.view')
    OR public.has_tenant_permission(tenant_id, 'projects.read')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
    OR public.is_project_member(tenant_id, id)
  );

DROP POLICY IF EXISTS projects_write_policy ON public.projects;
CREATE POLICY projects_insert_policy ON public.projects FOR INSERT TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'projects.create')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  );
CREATE POLICY projects_update_policy ON public.projects FOR UPDATE TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.update')
    OR public.has_tenant_permission(tenant_id, 'projects.archive')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'projects.update')
    OR public.has_tenant_permission(tenant_id, 'projects.archive')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  );
CREATE POLICY projects_delete_policy ON public.projects FOR DELETE TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.delete')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  );

DROP POLICY IF EXISTS project_members_select_policy ON public.project_members;
CREATE POLICY project_members_select_policy ON public.project_members FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.view')
    OR public.has_tenant_permission(tenant_id, 'projects.read')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
    OR public.is_project_member(tenant_id, project_id)
  );

DROP POLICY IF EXISTS project_members_write_policy ON public.project_members;
CREATE POLICY project_members_write_policy ON public.project_members FOR ALL TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.manage_members')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'projects.manage_members')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  );

DROP POLICY IF EXISTS project_milestones_select_policy ON public.project_milestones;
CREATE POLICY project_milestones_select_policy ON public.project_milestones FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.view')
    OR public.has_tenant_permission(tenant_id, 'projects.read')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
    OR public.is_project_member(tenant_id, project_id)
  );

DROP POLICY IF EXISTS project_milestones_write_policy ON public.project_milestones;
CREATE POLICY project_milestones_write_policy ON public.project_milestones FOR ALL TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.manage_milestones')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'projects.manage_milestones')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  );

CREATE POLICY project_activities_select_policy ON public.project_activities FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.view')
    OR public.has_tenant_permission(tenant_id, 'projects.read')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
    OR public.is_project_member(tenant_id, project_id)
  );
CREATE POLICY project_activities_insert_policy ON public.project_activities FOR INSERT TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'projects.update')
    OR public.has_tenant_permission(tenant_id, 'projects.manage_members')
    OR public.has_tenant_permission(tenant_id, 'projects.manage_milestones')
    OR public.has_tenant_permission(tenant_id, 'projects.manage')
  );
