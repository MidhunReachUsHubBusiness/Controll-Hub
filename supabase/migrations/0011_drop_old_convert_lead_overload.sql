-- 0011_drop_old_convert_lead_overload.sql
-- Drop the 4-parameter overload from 0005 so PostgREST resolves the 5-parameter version from 0009 cleanly.

DROP FUNCTION IF EXISTS public.convert_crm_lead_to_customer(uuid, uuid, boolean, text);
