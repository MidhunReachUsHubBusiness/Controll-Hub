import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { PayrollClient } from "@/components/payroll/payroll-client";

export default async function PayrollPage() {
  const ctx = await requireActiveTenantContext();
  const canViewAll = hasPermission(ctx.permissions, [
    PERMISSIONS.PAYROLL_VIEW,
    PERMISSIONS.PAYROLL_MANAGE,
    PERMISSIONS.PAYROLL_APPROVE,
  ]);
  const canViewSelf = hasPermission(ctx.permissions, PERMISSIONS.PAYROLL_VIEW_SELF);

  if (!canViewAll && !canViewSelf) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: employees }, { data: comps }, { data: runs }, { data: myPayslips }] =
    await Promise.all([
      canViewAll
        ? supabase.from("employees").select("id, first_name, last_name, employee_number").eq("tenant_id", tenantId).eq("status", "active").order("first_name")
        : Promise.resolve({ data: [] }),
      canViewAll
        ? supabase.from("employee_compensations").select("*, employees:employee_id(first_name, last_name)").eq("tenant_id", tenantId).eq("is_active", true)
        : Promise.resolve({ data: [] }),
      canViewAll
        ? supabase.from("payroll_runs").select("*").eq("tenant_id", tenantId).order("period_start", { ascending: false })
        : Promise.resolve({ data: [] }),
      supabase.from("payslips").select("id, currency, gross_pay, tax_amount, net_pay, status").eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(12),
    ]);

  return (
    <PayrollClient
      employees={(employees ?? []).map((e) => ({
        id: e.id,
        label: `${e.first_name} ${e.last_name} (${e.employee_number})`,
      }))}
      compensations={(comps ?? []).map((c) => {
        const emp = c.employees as unknown as { first_name: string; last_name: string } | null;
        return {
          id: c.id,
          employeeName: emp ? `${emp.first_name} ${emp.last_name}` : "Employee",
          currency: c.currency,
          base_salary: Number(c.base_salary),
          allowances: Number(c.allowances),
          deductions: Number(c.deductions),
          tax_jurisdiction: c.tax_jurisdiction,
          tax_rate_percent: Number(c.tax_rate_percent),
        };
      })}
      runs={(runs ?? []).map((r) => ({
        id: r.id,
        period_name: r.period_name,
        period_start: r.period_start,
        period_end: r.period_end,
        status: r.status,
        total_gross: Number(r.total_gross),
        total_net: Number(r.total_net),
      }))}
      myPayslips={(myPayslips ?? []).map((p) => ({
        id: p.id,
        currency: p.currency,
        gross_pay: Number(p.gross_pay),
        tax_amount: Number(p.tax_amount),
        net_pay: Number(p.net_pay),
        status: p.status,
      }))}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.PAYROLL_MANAGE)}
      canApprove={hasPermission(ctx.permissions, PERMISSIONS.PAYROLL_APPROVE)}
    />
  );
}
