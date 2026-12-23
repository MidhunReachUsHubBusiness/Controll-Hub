-- 0006_phase2_projects_tasks.sql
-- Phase 2: Project Management & Task Management Modules

-- 1. Projects
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_number text NOT NULL CHECK (char_length(trim(project_number)) >= 1),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  description text,
  project_type text NOT NULL DEFAULT 'internal' CHECK (project_type IN ('internal', 'client')),
  customer_id uuid,
  owner_membership_id uuid,
  manager_membership_id uuid,
  status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'active', 'on_hold', 'completed', 'cancelled')),
  start_date date,
  end_date date,
  budget numeric(14, 2) CHECK (budget IS NULL OR budget >= 0),
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, project_number),
  CONSTRAINT projects_customer_same_tenant_fkey
    FOREIGN KEY (tenant_id, customer_id)
    REFERENCES public.crm_customers(tenant_id, id)
    ON DELETE SET NULL,
  CONSTRAINT projects_owner_same_tenant_fkey
    FOREIGN KEY (tenant_id, owner_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL,
  CONSTRAINT projects_manager_same_tenant_fkey
    FOREIGN KEY (tenant_id, manager_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX projects_tenant_status_idx ON public.projects (tenant_id, status);

CREATE TRIGGER set_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Project Members
CREATE TABLE public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  project_role text NOT NULL DEFAULT 'member' CHECK (project_role IN ('lead', 'member', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (project_id, membership_id),
  CONSTRAINT project_members_project_same_tenant_fkey
    FOREIGN KEY (tenant_id, project_id)
    REFERENCES public.projects(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT project_members_member_same_tenant_fkey
    FOREIGN KEY (tenant_id, membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX project_members_tenant_project_idx ON public.project_members (tenant_id, project_id);

-- 3. Project Milestones
CREATE TABLE public.project_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  description text,
  due_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT project_milestones_project_same_tenant_fkey
    FOREIGN KEY (tenant_id, project_id)
    REFERENCES public.projects(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX project_milestones_tenant_project_idx ON public.project_milestones (tenant_id, project_id);

CREATE TRIGGER set_project_milestones_updated_at
  BEFORE UPDATE ON public.project_milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Tasks
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  parent_task_id uuid,
  task_key text,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  description text,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'in_review', 'done', 'blocked')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  start_date date,
  due_date date,
  estimated_hours numeric(6, 2),
  created_by_membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  CONSTRAINT tasks_project_same_tenant_fkey
    FOREIGN KEY (tenant_id, project_id)
    REFERENCES public.projects(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT tasks_parent_same_tenant_fkey
    FOREIGN KEY (tenant_id, parent_task_id)
    REFERENCES public.tasks(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT tasks_creator_same_tenant_fkey
    FOREIGN KEY (tenant_id, created_by_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX tasks_tenant_project_status_idx ON public.tasks (tenant_id, project_id, status);
CREATE INDEX tasks_tenant_due_idx ON public.tasks (tenant_id, due_date);

CREATE TRIGGER set_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Task Assignees (supports multiple assignees)
CREATE TABLE public.task_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (task_id, membership_id),
  CONSTRAINT task_assignees_task_same_tenant_fkey
    FOREIGN KEY (tenant_id, task_id)
    REFERENCES public.tasks(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT task_assignees_member_same_tenant_fkey
    FOREIGN KEY (tenant_id, membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX task_assignees_tenant_member_idx ON public.task_assignees (tenant_id, membership_id);

-- 6. Task Dependencies
CREATE TABLE public.task_dependencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL,
  depends_on_task_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id),
  CONSTRAINT task_deps_task_same_tenant_fkey
    FOREIGN KEY (tenant_id, task_id)
    REFERENCES public.tasks(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT task_deps_depends_same_tenant_fkey
    FOREIGN KEY (tenant_id, depends_on_task_id)
    REFERENCES public.tasks(tenant_id, id)
    ON DELETE CASCADE
);

-- 7. Task Comments
CREATE TABLE public.task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL,
  author_membership_id uuid,
  body text NOT NULL CHECK (char_length(trim(body)) >= 1),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT task_comments_task_same_tenant_fkey
    FOREIGN KEY (tenant_id, task_id)
    REFERENCES public.tasks(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT task_comments_author_same_tenant_fkey
    FOREIGN KEY (tenant_id, author_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX task_comments_tenant_task_idx ON public.task_comments (tenant_id, task_id, created_at);

CREATE TRIGGER set_task_comments_updated_at
  BEFORE UPDATE ON public.task_comments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Project & Task Authorization Helpers
CREATE OR REPLACE FUNCTION public.is_project_member(
  p_tenant_id uuid,
  p_project_id uuid,
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.projects p
    JOIN public.tenant_memberships tm ON tm.tenant_id = p.tenant_id AND tm.user_id = p_user_id AND tm.status = 'active'
    LEFT JOIN public.project_members pm ON pm.project_id = p.id AND pm.membership_id = tm.id AND pm.tenant_id = p.tenant_id
    WHERE p.id = p_project_id
      AND p.tenant_id = p_tenant_id
      AND (
        p.owner_membership_id = tm.id
        OR p.manager_membership_id = tm.id
        OR pm.id IS NOT NULL
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_task_assignee(
  p_tenant_id uuid,
  p_task_id uuid,
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.task_assignees ta
    JOIN public.tenant_memberships tm ON tm.id = ta.membership_id AND tm.tenant_id = ta.tenant_id
    WHERE ta.tenant_id = p_tenant_id
      AND ta.task_id = p_task_id
      AND tm.user_id = p_user_id
      AND tm.status = 'active'
  );
$$;

-- 9. Enable RLS & Policies
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY projects_select_policy ON public.projects FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.manage')
    OR public.has_tenant_permission(tenant_id, 'projects.read')
    OR public.is_project_member(tenant_id, id)
  );
CREATE POLICY projects_write_policy ON public.projects FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'projects.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'projects.manage'));

CREATE POLICY project_members_select_policy ON public.project_members FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.manage')
    OR public.has_tenant_permission(tenant_id, 'projects.read')
    OR public.is_project_member(tenant_id, project_id)
  );
CREATE POLICY project_members_write_policy ON public.project_members FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'projects.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'projects.manage'));

CREATE POLICY project_milestones_select_policy ON public.project_milestones FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'projects.manage')
    OR public.has_tenant_permission(tenant_id, 'projects.read')
    OR public.is_project_member(tenant_id, project_id)
  );
CREATE POLICY project_milestones_write_policy ON public.project_milestones FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'projects.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'projects.manage'));

CREATE POLICY tasks_select_policy ON public.tasks FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR (public.has_tenant_permission(tenant_id, 'tasks.read') AND public.is_project_member(tenant_id, project_id))
    OR (public.has_tenant_permission(tenant_id, 'tasks.view_self') AND (public.is_project_member(tenant_id, project_id) OR public.is_task_assignee(tenant_id, id)))
  );
CREATE POLICY tasks_insert_policy ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR (public.has_tenant_permission(tenant_id, 'tasks.read') AND public.is_project_member(tenant_id, project_id))
  );
CREATE POLICY tasks_update_policy ON public.tasks FOR UPDATE TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR (public.has_tenant_permission(tenant_id, 'tasks.view_self') AND public.is_task_assignee(tenant_id, id))
  )
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR (public.has_tenant_permission(tenant_id, 'tasks.view_self') AND public.is_task_assignee(tenant_id, id))
  );
CREATE POLICY tasks_delete_policy ON public.tasks FOR DELETE TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'tasks.manage'));

CREATE POLICY task_assignees_select_policy ON public.task_assignees FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));
CREATE POLICY task_assignees_write_policy ON public.task_assignees FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'tasks.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'tasks.manage'));

CREATE POLICY task_deps_select_policy ON public.task_dependencies FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));
CREATE POLICY task_deps_write_policy ON public.task_dependencies FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'tasks.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'tasks.manage'));

CREATE POLICY task_comments_select_policy ON public.task_comments FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR public.is_task_assignee(tenant_id, task_id)
    OR EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.tenant_id = tenant_id AND public.is_project_member(tenant_id, t.project_id)
    )
  );
CREATE POLICY task_comments_insert_policy ON public.task_comments FOR INSERT TO authenticated
  WITH CHECK (
    public.has_tenant_permission(tenant_id, 'tasks.manage')
    OR (public.has_tenant_permission(tenant_id, 'tasks.view_self') AND public.is_task_assignee(tenant_id, task_id))
  );
