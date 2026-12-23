-- 0015_integrations_workflows_notifications.sql
-- Phase 7 (Integrations Hub), Phase 8 (Workflow Automation) & Module O (Notifications & Announcements)

INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('integrations.view', 'View Integrations', 'View configured external integrations and sync logs', 'integrations', 'tenant'),
  ('integrations.manage', 'Manage Integrations', 'Configure, verify, and disconnect external integrations', 'integrations', 'tenant'),
  ('workflows.view', 'View Workflows', 'View automation rules and execution history', 'workflows', 'tenant'),
  ('workflows.manage', 'Manage Workflows', 'Create, enable, disable, and test workflow automations', 'workflows', 'tenant'),
  ('notifications.view', 'View Notifications', 'View personal notifications and company announcements', 'notifications', 'tenant'),
  ('notifications.manage', 'Manage Announcements', 'Publish workspace announcements and send alerts', 'notifications', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

CREATE OR REPLACE FUNCTION public.seed_phase7_8_for_tenant(p_tenant_id uuid)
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
    WHERE p.category IN ('integrations', 'workflows', 'notifications') AND p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  FOR v_role IN
    SELECT id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'employee'
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.key IN ('notifications.view')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase7_8_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase7_8()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase7_8_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase7_8 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase7_8
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase7_8();

CREATE TABLE IF NOT EXISTS public.integration_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('development', 'communication', 'crm', 'accounting', 'project_management', 'cloud', 'ai')),
  description text NOT NULL,
  auth_type text NOT NULL DEFAULT 'oauth2' CHECK (auth_type IN ('oauth2', 'api_key', 'webhook')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.integration_providers (key, name, category, description, auth_type)
VALUES
  ('github', 'GitHub', 'development', 'Sync repositories, commits, and pull request status.', 'oauth2'),
  ('gitlab', 'GitLab', 'development', 'Connect GitLab projects, merge requests, and pipelines.', 'oauth2'),
  ('jira', 'Jira', 'project_management', 'Mirror engineering issues and sprint statuses.', 'oauth2'),
  ('slack', 'Slack', 'communication', 'Deliver workspace notifications and approval alerts to channels.', 'oauth2'),
  ('google_workspace', 'Google Workspace', 'communication', 'Directory & calendar synchronization.', 'oauth2'),
  ('quickbooks', 'QuickBooks Online', 'accounting', 'Export invoices and reconcile ledger accounts.', 'oauth2'),
  ('stripe', 'Stripe', 'accounting', 'Track customer subscription and invoice payments.', 'api_key'),
  ('openai', 'OpenAI / LLM Provider', 'ai', 'Optional external LLM endpoint for AI Assistant summaries.', 'api_key')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  auth_type = EXCLUDED.auth_type;

CREATE TABLE IF NOT EXISTS public.tenant_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider_key text NOT NULL REFERENCES public.integration_providers(key) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected', 'configured', 'verified', 'error')),
  display_label text,
  config_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_verified_at timestamptz,
  last_error text,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, provider_key),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS public.integration_sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  tenant_integration_id uuid NOT NULL,
  event_type text NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'warning', 'error')),
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT sync_logs_integration_same_tenant_fkey FOREIGN KEY (tenant_id, tenant_integration_id) REFERENCES public.tenant_integrations(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  trigger_event text NOT NULL CHECK (trigger_event IN (
    'employee.created',
    'lead.converted',
    'project.created',
    'task.overdue',
    'leave.requested',
    'invoice.overdue',
    'deployment.failed'
  )),
  condition_field text,
  condition_operator text CHECK (condition_operator IN ('equals', 'not_equals', 'contains', 'gt')),
  condition_value text,
  action_type text NOT NULL CHECK (action_type IN ('create_notification', 'create_task', 'record_audit')),
  action_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS public.workflow_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  workflow_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'skipped', 'failed')),
  trigger_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_summary text,
  error_message text,
  executed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT wf_exec_workflow_same_tenant_fkey FOREIGN KEY (tenant_id, workflow_id) REFERENCES public.workflows(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  category text NOT NULL DEFAULT 'system' CHECK (category IN ('system', 'approval', 'deadline', 'workflow', 'announcement')),
  link_href text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_notifications_tenant_user_unread ON public.notifications (tenant_id, user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
  published_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.integration_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY integration_providers_read ON public.integration_providers FOR SELECT TO authenticated USING (true);

CREATE POLICY tenant_integrations_select ON public.tenant_integrations FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'integrations.view') OR public.has_tenant_permission(tenant_id, 'integrations.manage'));
CREATE POLICY tenant_integrations_write ON public.tenant_integrations FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'integrations.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'integrations.manage'));

CREATE POLICY integration_sync_logs_select ON public.integration_sync_logs FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'integrations.view') OR public.has_tenant_permission(tenant_id, 'integrations.manage'));
CREATE POLICY integration_sync_logs_insert ON public.integration_sync_logs FOR INSERT TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'integrations.manage'));

CREATE POLICY workflows_select ON public.workflows FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'workflows.view') OR public.has_tenant_permission(tenant_id, 'workflows.manage'));
CREATE POLICY workflows_write ON public.workflows FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'workflows.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'workflows.manage'));

CREATE POLICY workflow_executions_select ON public.workflow_executions FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'workflows.view') OR public.has_tenant_permission(tenant_id, 'workflows.manage'));
CREATE POLICY workflow_executions_insert ON public.workflow_executions FOR INSERT TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'workflows.manage'));

CREATE POLICY notifications_select_own ON public.notifications FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id) AND user_id = auth.uid());
CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE TO authenticated
  USING (public.is_tenant_member(tenant_id) AND user_id = auth.uid())
  WITH CHECK (public.is_tenant_member(tenant_id) AND user_id = auth.uid());
CREATE POLICY notifications_insert_mgr ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_tenant_permission(tenant_id, 'notifications.manage') OR public.has_tenant_permission(tenant_id, 'workflows.manage'));

CREATE POLICY announcements_select ON public.announcements FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));
CREATE POLICY announcements_write ON public.announcements FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'notifications.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'notifications.manage'));
