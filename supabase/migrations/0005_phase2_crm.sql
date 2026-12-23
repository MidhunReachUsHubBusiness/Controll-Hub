-- 0005_phase2_crm.sql
-- Phase 2: CRM Module (Pipeline Stages, Customers, Leads, Contacts, Opportunities, Activities, Lead Conversion RPC)

-- 1. Pipeline Stages
CREATE TABLE public.crm_pipeline_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  key text NOT NULL,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 1,
  is_won boolean NOT NULL DEFAULT false,
  is_lost boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, key)
);

CREATE INDEX crm_stages_tenant_pos_idx ON public.crm_pipeline_stages (tenant_id, position);

CREATE TRIGGER set_crm_stages_updated_at
  BEFORE UPDATE ON public.crm_pipeline_stages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed default CRM stages per tenant
CREATE OR REPLACE FUNCTION public.seed_crm_stages_for_tenant(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.crm_pipeline_stages (tenant_id, key, name, position, is_won, is_lost)
  VALUES
    (p_tenant_id, 'discovery', 'Discovery', 1, false, false),
    (p_tenant_id, 'qualified', 'Qualified', 2, false, false),
    (p_tenant_id, 'proposal', 'Proposal Sent', 3, false, false),
    (p_tenant_id, 'negotiation', 'Negotiation', 4, false, false),
    (p_tenant_id, 'won', 'Closed Won', 5, true, false),
    (p_tenant_id, 'lost', 'Closed Lost', 6, false, true)
  ON CONFLICT (tenant_id, key) DO NOTHING;
END;
$$;

DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_crm_stages_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_crm()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_crm_stages_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_crm ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_crm
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_crm();

-- 2. Customers
CREATE TABLE public.crm_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  legal_name text,
  industry text,
  website text,
  email text,
  phone text,
  country text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'churned')),
  owner_membership_id uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  CONSTRAINT crm_customers_owner_same_tenant_fkey
    FOREIGN KEY (tenant_id, owner_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX crm_customers_tenant_status_idx ON public.crm_customers (tenant_id, status);
CREATE INDEX crm_customers_tenant_name_idx ON public.crm_customers (tenant_id, lower(name));

CREATE TRIGGER set_crm_customers_updated_at
  BEFORE UPDATE ON public.crm_customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Leads
CREATE TABLE public.crm_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  company_name text NOT NULL CHECK (char_length(trim(company_name)) >= 2),
  contact_name text NOT NULL CHECK (char_length(trim(contact_name)) >= 2),
  email text NOT NULL,
  phone text,
  source text NOT NULL DEFAULT 'website' CHECK (source IN ('website', 'referral', 'outbound', 'partner', 'event', 'other')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'converted', 'lost')),
  assigned_membership_id uuid,
  converted_customer_id uuid,
  converted_at timestamptz,
  estimated_value numeric(14, 2) DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  CONSTRAINT crm_leads_assigned_same_tenant_fkey
    FOREIGN KEY (tenant_id, assigned_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL,
  CONSTRAINT crm_leads_customer_same_tenant_fkey
    FOREIGN KEY (tenant_id, converted_customer_id)
    REFERENCES public.crm_customers(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX crm_leads_tenant_status_idx ON public.crm_leads (tenant_id, status);
CREATE INDEX crm_leads_tenant_email_idx ON public.crm_leads (tenant_id, lower(email));

CREATE TRIGGER set_crm_leads_updated_at
  BEFORE UPDATE ON public.crm_leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Contacts
CREATE TABLE public.crm_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  first_name text NOT NULL CHECK (char_length(trim(first_name)) >= 1),
  last_name text NOT NULL CHECK (char_length(trim(last_name)) >= 1),
  email text NOT NULL,
  phone text,
  job_title text,
  is_primary boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  CONSTRAINT crm_contacts_customer_same_tenant_fkey
    FOREIGN KEY (tenant_id, customer_id)
    REFERENCES public.crm_customers(tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX crm_contacts_tenant_customer_idx ON public.crm_contacts (tenant_id, customer_id);

CREATE TRIGGER set_crm_contacts_updated_at
  BEFORE UPDATE ON public.crm_contacts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Opportunities
CREATE TABLE public.crm_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  customer_id uuid NOT NULL,
  lead_id uuid,
  stage_id uuid NOT NULL,
  owner_membership_id uuid,
  amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'USD',
  probability integer NOT NULL DEFAULT 25 CHECK (probability >= 0 AND probability <= 100),
  expected_close_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  CONSTRAINT crm_opps_customer_same_tenant_fkey
    FOREIGN KEY (tenant_id, customer_id)
    REFERENCES public.crm_customers(tenant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT crm_opps_lead_same_tenant_fkey
    FOREIGN KEY (tenant_id, lead_id)
    REFERENCES public.crm_leads(tenant_id, id)
    ON DELETE SET NULL,
  CONSTRAINT crm_opps_stage_same_tenant_fkey
    FOREIGN KEY (tenant_id, stage_id)
    REFERENCES public.crm_pipeline_stages(tenant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT crm_opps_owner_same_tenant_fkey
    FOREIGN KEY (tenant_id, owner_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX crm_opps_tenant_stage_idx ON public.crm_opportunities (tenant_id, stage_id);
CREATE INDEX crm_opps_tenant_customer_idx ON public.crm_opportunities (tenant_id, customer_id);

CREATE TRIGGER set_crm_opportunities_updated_at
  BEFORE UPDATE ON public.crm_opportunities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. CRM Activities
CREATE TABLE public.crm_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('lead', 'customer', 'contact', 'opportunity')),
  entity_id uuid NOT NULL,
  activity_type text NOT NULL CHECK (activity_type IN ('note', 'call', 'email', 'meeting', 'status_change')),
  summary text NOT NULL,
  details text,
  due_at timestamptz,
  completed_at timestamptz,
  actor_membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT crm_activities_actor_same_tenant_fkey
    FOREIGN KEY (tenant_id, actor_membership_id)
    REFERENCES public.tenant_memberships(tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX crm_activities_tenant_entity_idx ON public.crm_activities (tenant_id, entity_type, entity_id, created_at DESC);

CREATE TRIGGER set_crm_activities_updated_at
  BEFORE UPDATE ON public.crm_activities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Atomic Lead Conversion RPC (prevents duplicate customer creation)
CREATE OR REPLACE FUNCTION public.convert_crm_lead_to_customer(
  p_tenant_id uuid,
  p_lead_id uuid,
  p_create_opportunity boolean DEFAULT true,
  p_opportunity_title text DEFAULT NULL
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
  v_stage_id uuid;
  v_actor_membership_id uuid;
  v_first_name text;
  v_last_name text;
BEGIN
  IF v_user_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'crm.manage', v_user_id) THEN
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

  -- Idempotent guard: already converted
  IF v_lead.status = 'converted' AND v_lead.converted_customer_id IS NOT NULL THEN
    RETURN v_lead.converted_customer_id;
  END IF;

  SELECT id INTO v_actor_membership_id
  FROM public.tenant_memberships
  WHERE tenant_id = p_tenant_id AND user_id = v_user_id AND status = 'active'
  LIMIT 1;

  -- Reuse existing customer if same company name or email exists in tenant
  SELECT id INTO v_customer_id
  FROM public.crm_customers
  WHERE tenant_id = p_tenant_id
    AND (lower(name) = lower(v_lead.company_name) OR (email IS NOT NULL AND lower(email) = lower(v_lead.email)))
  LIMIT 1;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.crm_customers (
      tenant_id, name, email, phone, status, owner_membership_id, notes
    )
    VALUES (
      p_tenant_id,
      v_lead.company_name,
      v_lead.email,
      v_lead.phone,
      'active',
      COALESCE(v_lead.assigned_membership_id, v_actor_membership_id),
      v_lead.notes
    )
    RETURNING id INTO v_customer_id;
  END IF;

  -- Ensure contact exists for this customer
  IF NOT EXISTS (
    SELECT 1 FROM public.crm_contacts
    WHERE tenant_id = p_tenant_id AND customer_id = v_customer_id AND lower(email) = lower(v_lead.email)
  ) THEN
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
    );
  END IF;

  -- Optionally create initial pipeline opportunity
  IF p_create_opportunity THEN
    SELECT id INTO v_stage_id
    FROM public.crm_pipeline_stages
    WHERE tenant_id = p_tenant_id AND is_won = false AND is_lost = false AND is_active = true
    ORDER BY position ASC
    LIMIT 1;

    IF v_stage_id IS NOT NULL THEN
      INSERT INTO public.crm_opportunities (
        tenant_id, title, customer_id, lead_id, stage_id, owner_membership_id, amount, probability
      )
      VALUES (
        p_tenant_id,
        COALESCE(NULLIF(trim(COALESCE(p_opportunity_title, '')), ''), v_lead.company_name || ' - New Deal'),
        v_customer_id,
        v_lead.id,
        v_stage_id,
        COALESCE(v_lead.assigned_membership_id, v_actor_membership_id),
        COALESCE(v_lead.estimated_value, 0),
        25
      );
    END IF;
  END IF;

  UPDATE public.crm_leads
  SET status = 'converted',
      converted_customer_id = v_customer_id,
      converted_at = timezone('utc', now())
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

-- 8. Enable RLS & Policies for CRM
ALTER TABLE public.crm_pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY crm_stages_select_policy ON public.crm_pipeline_stages FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_customers_select_policy ON public.crm_customers FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.manage'));
CREATE POLICY crm_customers_write_policy ON public.crm_customers FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_leads_select_policy ON public.crm_leads FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.manage'));
CREATE POLICY crm_leads_write_policy ON public.crm_leads FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_contacts_select_policy ON public.crm_contacts FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.manage'));
CREATE POLICY crm_contacts_write_policy ON public.crm_contacts FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_opps_select_policy ON public.crm_opportunities FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.manage'));
CREATE POLICY crm_opps_write_policy ON public.crm_opportunities FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.manage'));

CREATE POLICY crm_activities_select_policy ON public.crm_activities FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.read') OR public.has_tenant_permission(tenant_id, 'crm.manage'));
CREATE POLICY crm_activities_write_policy ON public.crm_activities FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'crm.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'crm.manage'));
