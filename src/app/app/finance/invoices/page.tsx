import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { InvoicesClient } from "@/components/finance/invoices-client";

export default async function FinanceInvoicesPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.FINANCE_VIEW,
      PERMISSIONS.FINANCE_INVOICES_MANAGE,
      PERMISSIONS.FINANCE_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;
  const [{ data: invRows }, { data: customers }] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, due_date, total_amount, paid_amount, status, crm_customers:customer_id(name)")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false }),
    supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
  ]);

  return (
    <InvoicesClient
      invoices={(invRows ?? []).map((i) => ({
        id: i.id,
        invoice_number: i.invoice_number,
        customerName: (i.crm_customers as unknown as { name: string } | null)?.name ?? "Customer",
        due_date: i.due_date,
        total_amount: Number(i.total_amount),
        paid_amount: Number(i.paid_amount),
        status: i.status,
      }))}
      customers={customers ?? []}
      canManage={hasPermission(ctx.permissions, [PERMISSIONS.FINANCE_INVOICES_MANAGE, PERMISSIONS.FINANCE_MANAGE])}
    />
  );
}
