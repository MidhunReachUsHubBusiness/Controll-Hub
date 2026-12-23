-- 0020_atomic_subscription_review_rpc.sql
-- Atomic Platform Admin RPC for reviewing a tenant subscription change request
-- and activating the requested subscription tier in a single transaction.

CREATE OR REPLACE FUNCTION public.review_subscription_change_request(
  p_request_id uuid,
  p_decision text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_req public.subscription_change_requests;
BEGIN
  IF v_admin_id IS NULL OR NOT public.is_platform_admin(v_admin_id) THEN
    RAISE EXCEPTION 'Platform Super Admin access required.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected.'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT *
  INTO v_req
  FROM public.subscription_change_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription change request not found.'
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'This subscription change request has already been reviewed.'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.subscription_change_requests
  SET status = p_decision,
      reviewed_by = v_admin_id,
      reviewed_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
  WHERE id = v_req.id;

  IF p_decision = 'approved' THEN
    INSERT INTO public.tenant_subscriptions (
      tenant_id, plan_id, billing_cycle, status, updated_at
    )
    VALUES (
      v_req.tenant_id, v_req.requested_plan_id, v_req.billing_cycle, 'active', timezone('utc', now())
    )
    ON CONFLICT (tenant_id) DO UPDATE SET
      plan_id = EXCLUDED.plan_id,
      billing_cycle = EXCLUDED.billing_cycle,
      status = 'active',
      updated_at = timezone('utc', now());
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_subscription_change_request(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_subscription_change_request(uuid, text) TO authenticated;
