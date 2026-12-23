-- 0013_payroll_and_finance.sql
-- Phase 3 (Payroll & Compensation) & Phase 4 (Finance & Accounting)

-- 1. Permissions
INSERT INTO public.permissions (key, name, description, category, scope)
VALUES
  ('payroll.view', 'View Payroll', 'View employee compensation and payroll runs', 'payroll', 'tenant'),
  ('payroll.manage', 'Manage Payroll', 'Configure salary structures and run payroll', 'payroll', 'tenant'),
  ('payroll.approve', 'Approve Payroll', 'Approve payroll runs for disbursement', 'payroll', 'tenant'),
  ('payroll.view_self', 'View Own Payslips', 'View own issued payslips', 'payroll', 'tenant'),
  ('finance.view', 'View Finance', 'View financial overview and ledgers', 'finance', 'tenant'),
  ('finance.manage', 'Manage Finance & Accounts', 'Manage chart of accounts and financial settings', 'finance', 'tenant'),
  ('finance.invoices.manage', 'Manage Invoices & Payments', 'Create invoices and record customer payments', 'finance', 'tenant'),
  ('finance.expenses.manage', 'Manage Expenses', 'Submit, approve, and track company expenses', 'finance', 'tenant'),
  ('finance.reports.view', 'View Financial Reports', 'View P&L, cash flow, and receivables reports', 'finance', 'tenant')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

CREATE OR REPLACE FUNCTION public.seed_phase3_4_for_tenant(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role RECORD;
  v_fin_role_id uuid;
BEGIN
  FOR v_role IN
    SELECT id FROM public.roles
    WHERE tenant_id = p_tenant_id AND key IN ('company_owner', 'company_admin')
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.category IN ('payroll', 'finance') AND p.scope = 'tenant'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  FOR v_role IN
    SELECT id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'employee'
  LOOP
    INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
    SELECT p_tenant_id, v_role.id, p.id FROM public.permissions p
    WHERE p.key IN ('payroll.view_self')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;

  -- Create Finance Manager role template
  INSERT INTO public.roles (tenant_id, key, name, description, is_system)
  VALUES (p_tenant_id, 'finance_manager', 'Finance Manager', 'Manages chart of accounts, invoicing, expenses, payroll approvals, and financial reports.', true)
  ON CONFLICT (tenant_id, key) DO NOTHING
  RETURNING id INTO v_fin_role_id;
  IF v_fin_role_id IS NULL THEN
    SELECT id INTO v_fin_role_id FROM public.roles WHERE tenant_id = p_tenant_id AND key = 'finance_manager';
  END IF;
  INSERT INTO public.role_permissions (tenant_id, role_id, permission_id)
  SELECT p_tenant_id, v_fin_role_id, p.id FROM public.permissions p
  WHERE p.category IN ('payroll', 'finance') OR p.key IN ('tenant.read', 'employees.read')
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  -- Seed default chart of accounts
  INSERT INTO public.chart_of_accounts (tenant_id, code, name, account_type)
  VALUES
    (p_tenant_id, '1000', 'Operating Cash & Bank', 'asset'),
    (p_tenant_id, '1200', 'Accounts Receivable', 'asset'),
    (p_tenant_id, '2000', 'Accounts Payable', 'liability'),
    (p_tenant_id, '4000', 'Software & Services Revenue', 'revenue'),
    (p_tenant_id, '5000', 'Payroll & Compensation Expense', 'expense'),
    (p_tenant_id, '5100', 'Cloud & Infrastructure Expense', 'expense')
  ON CONFLICT (tenant_id, code) DO NOTHING;
END;
$$;

-- 2. Payroll Tables
CREATE TABLE IF NOT EXISTS public.employee_compensations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  base_salary numeric(14, 2) NOT NULL CHECK (base_salary >= 0),
  allowances numeric(14, 2) NOT NULL DEFAULT 0 CHECK (allowances >= 0),
  deductions numeric(14, 2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  tax_jurisdiction text NOT NULL DEFAULT 'US-Federal',
  tax_rate_percent numeric(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 75),
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT emp_comp_employee_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id) REFERENCES public.employees(tenant_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS emp_comp_active_unique_idx
  ON public.employee_compensations (tenant_id, employee_id) WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  period_name text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'processing', 'approved', 'paid')),
  total_gross numeric(14, 2) NOT NULL DEFAULT 0,
  total_net numeric(14, 2) NOT NULL DEFAULT 0,
  approved_by_membership_id uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  CHECK (period_end >= period_start)
);

CREATE TABLE IF NOT EXISTS public.payslips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  payroll_run_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  gross_pay numeric(14, 2) NOT NULL,
  allowances numeric(14, 2) NOT NULL DEFAULT 0,
  deductions numeric(14, 2) NOT NULL DEFAULT 0,
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0,
  net_pay numeric(14, 2) NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (payroll_run_id, employee_id),
  CONSTRAINT payslips_run_same_tenant_fkey
    FOREIGN KEY (tenant_id, payroll_run_id) REFERENCES public.payroll_runs(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT payslips_emp_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id) REFERENCES public.employees(tenant_id, id) ON DELETE CASCADE
);

-- 3. Finance & Accounting Tables
CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  invoice_number text NOT NULL,
  customer_id uuid NOT NULL,
  project_id uuid,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  subtotal numeric(14, 2) NOT NULL CHECK (subtotal >= 0),
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(14, 2) NOT NULL CHECK (total_amount >= 0),
  paid_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'partially_paid', 'paid', 'overdue', 'void')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, invoice_number),
  CONSTRAINT invoices_customer_same_tenant_fkey
    FOREIGN KEY (tenant_id, customer_id) REFERENCES public.crm_customers(tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT invoices_project_same_tenant_fkey
    FOREIGN KEY (tenant_id, project_id) REFERENCES public.projects(tenant_id, id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  method text NOT NULL DEFAULT 'bank_transfer' CHECK (method IN ('bank_transfer', 'card', 'cash', 'other')),
  reference text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT payments_invoice_same_tenant_fkey
    FOREIGN KEY (tenant_id, invoice_id) REFERENCES public.invoices(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  category text NOT NULL,
  vendor text,
  project_id uuid,
  employee_id uuid,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'reimbursed', 'rejected')),
  description text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT expenses_project_same_tenant_fkey
    FOREIGN KEY (tenant_id, project_id) REFERENCES public.projects(tenant_id, id) ON DELETE SET NULL,
  CONSTRAINT expenses_employee_same_tenant_fkey
    FOREIGN KEY (tenant_id, employee_id) REFERENCES public.employees(tenant_id, id) ON DELETE SET NULL
);

-- Seed existing tenants & trigger for new tenants
DO $$
DECLARE v_t RECORD;
BEGIN
  FOR v_t IN SELECT id FROM public.tenants LOOP
    PERFORM public.seed_phase3_4_for_tenant(v_t.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_tenant_created_seed_phase3_4()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_phase3_4_for_tenant(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tenant_created_seed_phase3_4 ON public.tenants;
CREATE TRIGGER trigger_tenant_created_seed_phase3_4
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.on_tenant_created_seed_phase3_4();

-- 4. RLS Policies
ALTER TABLE public.employee_compensations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payslips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY emp_comp_select ON public.employee_compensations FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'payroll.view') OR public.has_tenant_permission(tenant_id, 'payroll.manage'));
CREATE POLICY emp_comp_write ON public.employee_compensations FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'payroll.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'payroll.manage'));

CREATE POLICY payroll_runs_select ON public.payroll_runs FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'payroll.view') OR public.has_tenant_permission(tenant_id, 'payroll.manage'));
CREATE POLICY payroll_runs_write ON public.payroll_runs FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'payroll.manage') OR public.has_tenant_permission(tenant_id, 'payroll.approve'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'payroll.manage') OR public.has_tenant_permission(tenant_id, 'payroll.approve'));

CREATE POLICY payslips_select ON public.payslips FOR SELECT TO authenticated
  USING (
    public.has_tenant_permission(tenant_id, 'payroll.view')
    OR public.has_tenant_permission(tenant_id, 'payroll.manage')
    OR (public.has_tenant_permission(tenant_id, 'payroll.view_self') AND employee_id = public.get_my_employee_id(tenant_id))
  );
CREATE POLICY payslips_write ON public.payslips FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'payroll.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'payroll.manage'));

CREATE POLICY coa_select ON public.chart_of_accounts FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.view') OR public.has_tenant_permission(tenant_id, 'finance.manage'));
CREATE POLICY coa_write ON public.chart_of_accounts FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'finance.manage'));

CREATE POLICY invoices_select ON public.invoices FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.view') OR public.has_tenant_permission(tenant_id, 'finance.invoices.manage'));
CREATE POLICY invoices_write ON public.invoices FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.invoices.manage') OR public.has_tenant_permission(tenant_id, 'finance.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'finance.invoices.manage') OR public.has_tenant_permission(tenant_id, 'finance.manage'));

CREATE POLICY payments_select ON public.payments FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.view') OR public.has_tenant_permission(tenant_id, 'finance.invoices.manage'));
CREATE POLICY payments_write ON public.payments FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.invoices.manage') OR public.has_tenant_permission(tenant_id, 'finance.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'finance.invoices.manage') OR public.has_tenant_permission(tenant_id, 'finance.manage'));

CREATE POLICY expenses_select ON public.expenses FOR SELECT TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.view') OR public.has_tenant_permission(tenant_id, 'finance.expenses.manage'));
CREATE POLICY expenses_write ON public.expenses FOR ALL TO authenticated
  USING (public.has_tenant_permission(tenant_id, 'finance.expenses.manage') OR public.has_tenant_permission(tenant_id, 'finance.manage'))
  WITH CHECK (public.has_tenant_permission(tenant_id, 'finance.expenses.manage') OR public.has_tenant_permission(tenant_id, 'finance.manage'));
