-- 0018_harden_billing_subscriptions.sql
-- Security fix (SEC-001): Prevent tenants from self-activating paid subscription plans.
-- Tenants may submit pending subscription_change_requests; only Platform Admins (or verified
-- server-side billing webhooks via service_role) can mutate tenant_subscriptions.

DROP POLICY IF EXISTS tenant_subs_write ON public.tenant_subscriptions;
DROP POLICY IF EXISTS tenant_subs_platform_admin_write ON public.tenant_subscriptions;

CREATE POLICY tenant_subs_platform_admin_write
  ON public.tenant_subscriptions FOR ALL
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

CREATE TABLE IF NOT EXISTS public.subscription_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  requested_plan_id uuid NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'canceled')),
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_sub_change_requests_tenant_status
  ON public.subscription_change_requests (tenant_id, status, created_at DESC);

ALTER TABLE public.subscription_change_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY sub_requests_select
  ON public.subscription_change_requests FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin()
    OR public.has_tenant_permission(tenant_id, 'billing.view')
    OR public.has_tenant_permission(tenant_id, 'billing.manage')
    OR public.has_tenant_permission(tenant_id, 'settings.manage')
  );

CREATE POLICY sub_requests_tenant_insert
  ON public.subscription_change_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      public.has_tenant_permission(tenant_id, 'billing.manage')
      OR public.has_tenant_permission(tenant_id, 'settings.manage')
    )
    AND status = 'pending'
    AND requested_by = auth.uid()
  );

CREATE POLICY sub_requests_platform_admin_update
  ON public.subscription_change_requests FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

CREATE POLICY sub_requests_platform_admin_delete
  ON public.subscription_change_requests FOR DELETE
  TO authenticated
  USING (public.is_platform_admin());
