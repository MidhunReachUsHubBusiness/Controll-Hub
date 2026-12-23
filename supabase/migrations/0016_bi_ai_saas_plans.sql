-- 0016_bi_ai_saas_plans.sql
-- Phase 9 (BI Analytics & AI Business Assistant) & Phase 10 (SaaS Plans & Tenant Subscriptions)

INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('analytics.view', 'View Executive Analytics', 'View cross-module business intelligence dashboards', 'analytics', 'tenant'),
  ('ai.use', 'Use AI Business Assistant', 'Query the authorized tenant AI business assistant', 'ai', 'tenant'),
  ('billing.view', 'View Billing & Plan', 'View active subscription plan and usage limits', 'billing', 'tenant'),
  ('billing.manage', 'Manage Billing & Plan', 'Manage subscription plan requests and billing settings', 'billing', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

CREATE OR REPLACE FUNCTION public.seed_phase9_10_for_tenant(p_tenant_id uuid)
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
    WHERE p.category IN ('analytics', 'ai', 'billing') AND p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  FOR v_role IN
    SELECT id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'employee'
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.key IN ('ai.use')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase9_10_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase9_10()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase9_10_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase9_10 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase9_10
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase9_10();

CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL,
  monthly_price_cents integer NOT NULL DEFAULT 0,
  annual_price_cents integer NOT NULL DEFAULT 0,
  max_users integer NOT NULL DEFAULT 10,
  max_projects integer NOT NULL DEFAULT 25,
  features_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.subscription_plans (key, name, description, monthly_price_cents, annual_price_cents, max_users, max_projects, features_json)
VALUES
  ('starter', 'Starter', 'Core organization, HR directory, CRM, and task tracking for growing teams.', 0, 0, 15, 25, '["Multi-tenant RBAC", "HR & Attendance", "CRM Pipeline", "Projects & Tasks"]'::jsonb),
  ('growth', 'Growth', 'Full operations suite with Payroll, Finance, Support, DevOps, and Workflows.', 4900, 49000, 100, 250, '["Everything in Starter", "Payroll & Finance", "Dev & DevOps Tracking", "Workflow Automation"]'::jsonb),
  ('enterprise', 'Enterprise', 'Unlimited scale, custom roles, executive BI, AI Assistant, and dedicated SLAs.', 14900, 149000, 10000, 10000, '["Everything in Growth", "Executive BI", "AI Business Assistant", "Priority Support SLA"]'::jsonb)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  monthly_price_cents = EXCLUDED.monthly_price_cents,
  annual_price_cents = EXCLUDED.annual_price_cents,
  max_users = EXCLUDED.max_users,
  max_projects = EXCLUDED.max_projects,
  features_json = EXCLUDED.features_json;

CREATE TABLE IF NOT EXISTS public.tenant_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('trialing', 'active', 'past_due', 'canceled')),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
  current_period_start timestamptz NOT NULL DEFAULT timezone('utc', now()),
  current_period_end timestamptz NOT NULL DEFAULT timezone('utc', now()) + interval '30 days',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Workspace Briefing',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  grounding_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT ai_msg_conv_same_tenant_fkey FOREIGN KEY (tenant_id, conversation_id) REFERENCES public.ai_conversations(tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY plans_select_auth ON public.subscription_plans FOR SELECT TO authenticated USING (true);
CREATE POLICY plans_admin_write ON public.subscription_plans FOR ALL TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

CREATE POLICY tenant_subs_select ON public.tenant_subscriptions FOR SELECT TO authenticated
  USING (
    public.is_platform_admin()
    OR public.has_tenant_permission(tenant_id, 'billing.view')
    OR public.has_tenant_permission(tenant_id, 'billing.manage')
    OR public.has_tenant_permission(tenant_id, 'settings.manage')
  );

CREATE POLICY tenant_subs_write ON public.tenant_subscriptions FOR ALL TO authenticated
  USING (public.is_platform_admin() OR public.has_tenant_permission(tenant_id, 'billing.manage'))
  WITH CHECK (public.is_platform_admin() OR public.has_tenant_permission(tenant_id, 'billing.manage'));

CREATE POLICY ai_conversations_own ON public.ai_conversations FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id) AND user_id = auth.uid())
  WITH CHECK (public.is_tenant_member(tenant_id) AND user_id = auth.uid());

CREATE POLICY ai_messages_own ON public.ai_messages FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id) AND user_id = auth.uid())
  WITH CHECK (public.is_tenant_member(tenant_id) AND user_id = auth.uid());
