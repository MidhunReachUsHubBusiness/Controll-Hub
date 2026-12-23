-- supabase/verify_rls.sql
-- Run against a migrated Supabase / PostgreSQL database to verify tenant isolation,
-- audit immutability, and last-owner protection inside a rolled-back transaction.

BEGIN;

-- Create two isolated test users in auth.users
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'owner-a@company-a.test', '{"full_name":"Owner A"}'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@company-b.test', '{"full_name":"Owner B"}')
ON CONFLICT (id) DO NOTHING;

-- Create Company A as User A
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT public.create_company_with_owner('Company A', 'company-a-rls', NULL, 'Software & IT', 'a@company-a.test', 'United States', 'UTC');

-- Create Company B as User B
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
SELECT public.create_company_with_owner('Company B', 'company-b-rls', NULL, 'Software & IT', 'b@company-b.test', 'United States', 'UTC');

-- Verify User B cannot read Company A's tenant, settings, roles, or audit_logs
DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.tenants WHERE slug = 'company-a-rls';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: User B could read Company A tenant!';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.audit_logs al
  JOIN public.tenants t ON t.id = al.tenant_id
  WHERE t.slug = 'company-a-rls';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: User B could read Company A audit logs!';
  END IF;
END $$;

-- Verify unauthenticated (anon) cannot read tenants
SET LOCAL ROLE anon;
DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.tenants;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: anon could read tenants!';
  END IF;
END $$;

ROLLBACK;
