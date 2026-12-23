-- 0009_phase2_2_crm_complete.sql
-- Phase 2.2: Complete CRM tables, columns, granular permissions, RLS, and enhanced conversion RPC

-- 1. Granular CRM permissions
INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('crm.dashboard.view', 'View CRM Dashboard', 'View CRM KPIs and pipeline summary', 'crm', 'tenant'),
  ('crm.leads.view', 'View Leads', 'View sales leads and activity history', 'crm', 'tenant'),
  ('crm.leads.create', 'Create Leads', 'Create new sales leads', 'crm', 'tenant'),
  ('crm.leads.update', 'Update Leads', 'Edit lead details and status', 'crm', 'tenant'),
  ('crm.leads.delete', 'Archive/Delete Leads', 'Archive or delete leads', 'crm', 'tenant'),
  ('crm.leads.assign', 'Assign Leads', 'Assign leads to employees or salespeople', 'crm', 'tenant'),
  ('crm.leads.convert', 'Convert Leads', 'Convert qualified leads into customers and opportunities', 'crm', 'tenant'),
  ('crm.customers.view', 'View Customers', 'View customer directory and profiles', 'crm', 'tenant'),
  ('crm.customers.create', 'Create Customers', 'Create new customer accounts', 'crm', 'tenant'),
  ('crm.customers.update', 'Update Customers', 'Edit customer details and account owners', 'crm', 'tenant'),
  ('crm.contacts.view', 'View Contacts', 'View customer contacts', 'crm', 'tenant'),
  ('crm.contacts.manage', 'Manage Contacts', 'Create and edit customer contacts', 'crm', 'tenant'),
  ('crm.opportunities.view', 'View Opportunities', 'View sales opportunities and pipeline', 'crm', 'tenant'),
  ('crm.opportunities.manage', 'Manage Opportunities', 'Create, edit, and move pipeline opportunities', 'crm', 'tenant'),
  ('crm.pipeline.manage', 'Manage Pipeline Stages', 'Create, rename, reorder, and archive pipeline stages', 'crm', 'tenant'),
  ('crm.activities.manage', 'Manage CRM Activities', 'Log calls, meetings, notes, and follow-ups', 'crm', 'tenant'),
  ('crm.reports.view', 'View CRM Reports', 'View lead source, conversion, and revenue reports', 'crm', 'tenant'),
  ('crm.settings.manage', 'Manage CRM Settings', 'Configure lead sources, tags, and CRM defaults', 'crm', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

-- Grant granular CRM permissions to company_owner, company_admin, and sales_manager
CREATE OR REPLACE FUNCTION public.seed_phase2_2_crm_for_tenant(p_tenant_id uuid)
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
    WHERE tenant_id = p_tenant_id AND key IN ('company_owner', 'company_admin', 'sales_manager')
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id
    FROM public.permissions p
    WHERE p.category = 'crm' AND p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;
END;
$$;

-- 2. CRM Lead Sources
CREATE TABLE IF NOT EXISTS public.crm_lead_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  key text NOT NULL,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, key)
);

CREATE OR REPLACE FUNCTION public.seed_crm_sources_for_tenant(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.crm_lead_sources (tenant_id, key, name)
  VALUES
    (p_tenant_id, 'website', 'Website'),
    (p_tenant_id, 'referral', 'Referral'),
    (p_tenant_id, 'outbound', 'Outbound'),
    (p_tenant_id, 'partner', 'Partner'),
    (p_tenant_id, 'event', 'Event'),
    (p_tenant_id, 'other', 'Other')
  ON CONFLICT (tenant_id, key) DO NOTHING;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase2_2_crm_for_tenant(v_t.id);
    PERFORM public.seed_crm_sources_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase2_2()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase2_2_crm_for_tenant(NEW.id);
  PERFORM public.seed_crm_sources_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase2_2 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase2_2
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase2_2();

-- 3. Extend existing CRM tables non-destructively
ALTER TABLE public.crm_pipeline_stages
  ADD COLUMN IF NOT EXISTS default_probability integer NOT NULL DEFAULT 25 CHECK (default_probability >= 0 AND default_probability <= 100);

ALTER TABLE public.crm_leads
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS industry text,
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS lead_score integer NOT NULL DEFAULT 0 CHECK (lead_score >= 0 AND lead_score <= 100),
  ADD COLUMN IF NOT EXISTS assigned_employee_id uuid,
  ADD COLUMN IF NOT EXISTS converted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS duplicate_override_reason text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crm_leads_employee_same_tenant_fkey'
  ) THEN
    ALTER TABLE public.crm_leads
      ADD CONSTRAINT crm_leads_employee_same_tenant_fkey
      FOREIGN KEY (tenant_id, assigned_employee_id)
      REFERENCES public.employees(tenant_id, id)
      ON DELETE SET NULL;
  END IF;
END;
$$;

ALTER TABLE public.crm_customers
  ADD COLUMN IF NOT EXISTS customer_type text NOT NULL DEFAULT 'company' CHECK (customer_type IN ('company', 'individual')),
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS assigned_employee_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crm_customers_employee_same_tenant_fkey'
  ) THEN
    ALTER TABLE public.crm_customers
      ADD CONSTRAINT crm_customers_employee_same_tenant_fkey
      FOREIGN KEY (tenant_id, assigned_employee_id)
      REFERENCES public.employees(tenant_id, id)
      ON DELETE SET NULL;
  END IF;
END;
$$;

ALTER TABLE public.crm_opportunities
  ADD COLUMN IF NOT EXISTS contact_id uuid,
  ADD COLUMN IF NOT EXISTS assigned_employee_id uuid,
  ADD COLUMN IF NOT EXISTS weighted_revenue numeric(14, 2) GENERATED ALWAYS AS (round((amount * probability / 100.0), 2)) STORED,
  ADD COLUMN IF NOT EXISTS competitor_info text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost')),
  ADD COLUMN IF NOT EXISTS loss_reason text,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crm_opps_contact_same_tenant_fkey'
  ) THEN
    ALTER TABLE public.crm_opportunities
      ADD CONSTRAINT crm_opps_contact_same_tenant_fkey
      FOREIGN KEY (tenant_id, contact_id)
      REFERENCES public.crm_contacts(tenant_id, id)
      ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crm_opps_employee_same_tenant_fkey'
  ) THEN
    ALTER TABLE public.crm_opportunities
      ADD CONSTRAINT crm_opps_employee_same_tenant_fkey
      FOREIGN KEY (tenant_id, assigned_employee_id)
      REFERENCES public.employees(tenant_id, id)
      ON DELETE SET NULL;
  END IF;
END;
$$;

ALTER TABLE public.crm_activities
  ADD COLUMN IF NOT EXISTS outcome text,
  ADD COLUMN IF NOT EXISTS assigned_employee_id uuid;

-- 4. CRM Notes, Follow-ups, and Tags
CREATE TABLE IF NOT EXISTS public.crm_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('lead', 'customer', 'contact', 'opportunity')),
  entity_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(trim(body)) >= 1),
  created_by_membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT crm_notes_author_same_tenant_fkey
    FOREIGN KEY (tenant_id, created_by_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS crm_notes_tenant_entity_idx ON public.crm_notes (tenant_id, entity_type, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.crm_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('lead', 'customer', 'contact', 'opportunity')),
  entity_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  due_at timestamptz NOT NULL,
  reminder_at timestamptz,
  assigned_employee_id uuid,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  outcome text,
  completed_at timestamptz,
  created_by_membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT crm_followups_emp_same_tenant_fkey
    FOREIGN KEY (tenant_id, assigned_employee_id)
    REFERENCES public.employees(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS crm_followups_tenant_due_idx ON public.crm_followups (tenant_id, status, due_at);

CREATE TABLE IF NOT EXISTS public.crm_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text DEFAULT 'slate',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS public.crm_lead_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL,
  tag_id uuid NOT NULL,
  UNIQUE (lead_id, tag_id),
  CONSTRAINT crm_lead_tags_lead_fkey FOREIGN KEY (tenant_id, lead_id) REFERENCES public.crm_leads(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT crm_lead_tags_tag_fkey FOREIGN KEY (tenant_id, tag_id) REFERENCES public.crm_tags(tenant_id, id) ON DELETE CASCADE
);

-- 5. Enhanced Lead Conversion RPC (supports selecting existing customer + records converted_by)
CREATE OR REPLACE FUNCTION public.convert_crm_lead_to_customer(
  p_tenant_id uuid,
  p_lead_id uuid,
  p_create_opportunity boolean DEFAULT true,
  p_opportunity_title text DEFAULT NULL,
  p_existing_customer_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_lead RECORD;
  v_customer_id uuid;
  v_contact_id uuid;
  v_stage RECORD;
  v_actor_membership_id uuid;
  v_first_name text;
  v_last_name text;
BEGIN
  IF v_user_id IS NULL OR NOT (
    public.has_tenant_permission(p_tenant_id, 'crm.leads.convert', v_user_id)
    OR public.has_tenant_permission(p_tenant_id, 'crm.manage', v_user_id)
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to convert CRM leads.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.crm_leads
  WHERE id = p_lead_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF v_lead IS NULL THEN
    RAISE EXCEPTION 'Lead not found in this tenant.'
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_lead.status = 'converted' AND v_lead.converted_customer_id IS NOT NULL THEN
    RETURN v_lead.converted_customer_id;
  END IF;

  SELECT id INTO v_actor_membership_id
  FROM public.tenant_memberships
  WHERE tenant_id = p_tenant_id AND user_id = v_user_id AND status = 'active'
  LIMIT 1;

  IF p_existing_customer_id IS NOT NULL THEN
    SELECT id INTO v_customer_id
    FROM public.crm_customers
    WHERE id = p_existing_customer_id AND tenant_id = p_tenant_id;
    IF v_customer_id IS NULL THEN
      RAISE EXCEPTION 'Selected existing customer does not belong to this tenant.';
    END IF;
  ELSE
    SELECT id INTO v_customer_id
    FROM public.crm_customers
    WHERE tenant_id = p_tenant_id
      AND (lower(name) = lower(v_lead.company_name) OR (email IS NOT NULL AND lower(email) = lower(v_lead.email)))
    LIMIT 1;

    IF v_customer_id IS NULL THEN
      INSERT INTO public.crm_customers (
        tenant_id, name, industry, website, email, phone, status, owner_membership_id, assigned_employee_id, notes
      )
      VALUES (
        p_tenant_id,
        v_lead.company_name,
        v_lead.industry,
        v_lead.website,
        v_lead.email,
        v_lead.phone,
        'active',
        COALESCE(v_lead.assigned_membership_id, v_actor_membership_id),
        v_lead.assigned_employee_id,
        v_lead.notes
      )
      RETURNING id INTO v_customer_id;
    END IF;
  END IF;

  SELECT id INTO v_contact_id
  FROM public.crm_contacts
  WHERE tenant_id = p_tenant_id AND customer_id = v_customer_id AND lower(email) = lower(v_lead.email)
  LIMIT 1;

  IF v_contact_id IS NULL THEN
    v_first_name := split_part(trim(v_lead.contact_name), ' ', 1);
    v_last_name := COALESCE(NULLIF(trim(substring(trim(v_lead.contact_name) FROM position(' ' IN trim(v_lead.contact_name)) + 1)), ''), '-');
    IF position(' ' IN trim(v_lead.contact_name)) = 0 THEN
      v_last_name := '-';
    END IF;

    INSERT INTO public.crm_contacts (
      tenant_id, customer_id, first_name, last_name, email, phone, is_primary
    )
    VALUES (
      p_tenant_id, v_customer_id, v_first_name, v_last_name, v_lead.email, v_lead.phone, true
    )
    RETURNING id INTO v_contact_id;
  END IF;

  IF p_create_opportunity THEN
    SELECT id, default_probability INTO v_stage
    FROM public.crm_pipeline_stages
    WHERE tenant_id = p_tenant_id AND is_won = false AND is_lost = false AND is_active = true
    ORDER BY position ASC
    LIMIT 1;

    IF v_stage.id IS NOT NULL THEN
      INSERT INTO public.crm_opportunities (
        tenant_id, title, customer_id, contact_id, lead_id, stage_id,
        owner_membership_id, assigned_employee_id, amount, probability, status
      )
      VALUES (
        p_tenant_id,
        COALESCE(NULLIF(trim(COALESCE(p_opportunity_title, '')), ''), v_lead.company_name || ' - New Deal'),
        v_customer_id,
        v_contact_id,
        v_lead.id,
        v_stage.id,
        COALESCE(v_lead.assigned_membership_id, v_actor_membership_id),
        v_lead.assigned_employee_id,
        COALESCE(v_lead.estimated_value, 0),
        COALESCE(v_stage.default_probability, 25),
        'open'
      );
    END IF;
  END IF;

  UPDATE public.crm_leads
  SET status = 'converted',
      converted_customer_id = v_customer_id,
      converted_at = timezone('utc', now()),
      converted_by = v_user_id
  WHERE id = v_lead.id AND tenant_id = p_tenant_id;

  INSERT INTO public.crm_activities (
    tenant_id, entity_type, entity_id, activity_type, summary, actor_membership_id
  )
  VALUES (
    p_tenant_id, 'lead', v_lead.id, 'status_change',
    'Lead converted to customer', v_actor_membership_id
  );

  RETURN v_customer_id;
END;
$$;

-- 6. Enable RLS on new CRM tables & update policies for granular permissions
ALTER TABLE public.crm_lead_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_lead_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY crm_sources_select_policy ON public.crm_lead_sources FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));
CREATE POLICY crm_sources_write_policy ON public.crm_lead_sources FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.settings.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.settings.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_notes_select_policy ON public.crm_notes FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.leads.view') OR public.has_tenant_permission(tenant_id, 'crm.customers.view'));
CREATE POLICY crm_notes_write_policy ON public.crm_notes FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.activities.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.activities.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_followups_select_policy ON public.crm_followups FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.activities.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'));
CREATE POLICY crm_followups_write_policy ON public.crm_followups FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.activities.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.activities.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_tags_select_policy ON public.crm_tags FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));
CREATE POLICY crm_tags_write_policy ON public.crm_tags FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.settings.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.settings.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_lead_tags_select_policy ON public.crm_lead_tags FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.leads.view'));
CREATE POLICY crm_lead_tags_write_policy ON public.crm_lead_tags FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.leads.update') OR public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.leads.update') OR public.has_tenant_permission(tenant_id, 'crm.manage'));

-- Allow pipeline stage management with crm.pipeline.manage
CREATE POLICY crm_stages_write_policy ON public.crm_pipeline_stages FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.pipeline.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.pipeline.manage') OR public.has_tenant_permission(tenant_id, 'crm.manage'));
