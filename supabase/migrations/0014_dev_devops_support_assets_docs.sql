-- 0014_dev_devops_support_assets_docs.sql
-- Phase 5 (Software Dev & DevOps) & Phase 6 (Support, Assets & Knowledge Base)

INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('dev.view', 'View Software Dev', 'View repositories and sprints', 'development', 'tenant'),
  ('dev.manage', 'Manage Software Dev', 'Create repositories and manage sprints', 'development', 'tenant'),
  ('devops.view', 'View DevOps & Deployments', 'View deployment history and environments', 'devops', 'tenant'),
  ('devops.manage', 'Manage DevOps', 'Record deployments and manage release tracking', 'devops', 'tenant'),
  ('support.view', 'View Support Tickets', 'View customer support tickets and SLAs', 'support', 'tenant'),
  ('support.manage', 'Manage Support Tickets', 'Create, assign, and resolve support tickets', 'support', 'tenant'),
  ('assets.view', 'View Company Assets', 'View hardware and software license inventory', 'assets', 'tenant'),
  ('assets.manage', 'Manage Company Assets', 'Create, assign, and retire company assets', 'assets', 'tenant'),
  ('knowledge.view', 'View Knowledge Base', 'Read internal policies, SOPs, and docs', 'knowledge', 'tenant'),
  ('knowledge.manage', 'Manage Knowledge Base', 'Create and publish internal policies and SOPs', 'knowledge', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

CREATE OR REPLACE FUNCTION public.seed_phase5_6_for_tenant(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_role RECORD;
BEGIN
  FOR v_role IN
    SELECT id FROM public.roles
    WHERE tenant_id = p_tenant_id AND key IN ('company_owner', 'company_admin')
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.category IN ('development', 'devops', 'support', 'assets', 'knowledge') AND p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  FOR v_role IN
    SELECT id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'employee'
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.key IN ('knowledge.view', 'dev.view', 'support.view')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase5_6_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase5_6()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase5_6_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase5_6 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase5_6
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase5_6();

CREATE TABLE IF NOT EXISTS public.dev_repositories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  provider text NOT NULL DEFAULT 'github' CHECK (provider IN ('github', 'gitlab', 'bitbucket', 'manual')),
  repo_url text,
  default_branch text NOT NULL DEFAULT 'main',
  project_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  CONSTRAINT dev_repos_project_same_tenant_fkey FOREIGN KEY (tenant_id, project_id) REFERENCES public.projects(tenant_id, id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.dev_sprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  name text NOT NULL,
  goal text,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'active', 'completed')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT dev_sprints_project_same_tenant_fkey FOREIGN KEY (tenant_id, project_id) REFERENCES public.projects(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.dev_deployments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  repository_id uuid NOT NULL,
  environment text NOT NULL DEFAULT 'production' CHECK (environment IN ('development', 'staging', 'production')),
  version_tag text NOT NULL,
  status text NOT NULL DEFAULT 'succeeded' CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
  deployed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT dev_deploys_repo_same_tenant_fkey FOREIGN KEY (tenant_id, repository_id) REFERENCES public.dev_repositories(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  ticket_number text NOT NULL,
  customer_id uuid,
  project_id uuid,
  subject text NOT NULL,
  description text,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  assigned_employee_id uuid,
  sla_due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, ticket_number),
  CONSTRAINT tickets_cust_same_tenant_fkey FOREIGN KEY (tenant_id, customer_id) REFERENCES public.crm_customers(tenant_id, id) ON DELETE SET NULL,
  CONSTRAINT tickets_proj_same_tenant_fkey FOREIGN KEY (tenant_id, project_id) REFERENCES public.projects(tenant_id, id) ON DELETE SET NULL,
  CONSTRAINT tickets_emp_same_tenant_fkey FOREIGN KEY (tenant_id, assigned_employee_id) REFERENCES public.employees(tenant_id, id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.company_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  asset_tag text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'laptop' CHECK (category IN ('laptop', 'monitor', 'license', 'server', 'mobile', 'other')),
  serial_number text,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'assigned', 'maintenance', 'retired')),
  assigned_employee_id uuid,
  purchase_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, asset_tag),
  CONSTRAINT assets_emp_same_tenant_fkey FOREIGN KEY (tenant_id, assigned_employee_id) REFERENCES public.employees(tenant_id, id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.knowledge_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'sop' CHECK (category IN ('sop', 'policy', 'engineering', 'hr', 'onboarding')),
  content text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  is_published boolean NOT NULL DEFAULT true,
  author_membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.dev_repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dev_sprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dev_deployments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_articles ENABLE ROW LEVEL SECURITY;

CREATE POLICY dev_repos_select ON public.dev_repositories FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'dev.view') OR public.has_tenant_permission(tenant_id, 'dev.manage'));
CREATE POLICY dev_repos_write ON public.dev_repositories FOR ALL TO authenticated USING (public.has_tenant_permission(tenant_id, 'dev.manage')) WITH CHECK (public.has_tenant_permission(tenant_id, 'dev.manage'));

CREATE POLICY dev_sprints_select ON public.dev_sprints FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'dev.view') OR public.has_tenant_permission(tenant_id, 'dev.manage'));
CREATE POLICY dev_sprints_write ON public.dev_sprints FOR ALL TO authenticated USING (public.has_tenant_permission(tenant_id, 'dev.manage')) WITH CHECK (public.has_tenant_permission(tenant_id, 'dev.manage'));

CREATE POLICY dev_deploys_select ON public.dev_deployments FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'devops.view') OR public.has_tenant_permission(tenant_id, 'devops.manage'));
CREATE POLICY dev_deploys_write ON public.dev_deployments FOR ALL TO authenticated USING (public.has_tenant_permission(tenant_id, 'devops.manage')) WITH CHECK (public.has_tenant_permission(tenant_id, 'devops.manage'));

CREATE POLICY support_tickets_select ON public.support_tickets FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'support.view') OR public.has_tenant_permission(tenant_id, 'support.manage'));
CREATE POLICY support_tickets_write ON public.support_tickets FOR ALL TO authenticated USING (public.has_tenant_permission(tenant_id, 'support.manage')) WITH CHECK (public.has_tenant_permission(tenant_id, 'support.manage'));

CREATE POLICY company_assets_select ON public.company_assets FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'assets.view') OR public.has_tenant_permission(tenant_id, 'assets.manage'));
CREATE POLICY company_assets_write ON public.company_assets FOR ALL TO authenticated USING (public.has_tenant_permission(tenant_id, 'assets.manage')) WITH CHECK (public.has_tenant_permission(tenant_id, 'assets.manage'));

CREATE POLICY knowledge_select ON public.knowledge_articles FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'knowledge.view') OR public.has_tenant_permission(tenant_id, 'knowledge.manage'));
CREATE POLICY knowledge_write ON public.knowledge_articles FOR ALL TO authenticated USING (public.has_tenant_permission(tenant_id, 'knowledge.manage')) WITH CHECK (public.has_tenant_permission(tenant_id, 'knowledge.manage'));
