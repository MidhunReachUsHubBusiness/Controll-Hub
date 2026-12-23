import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { ExpensesClient } from "@/components/finance/expenses-client";

export default async function FinanceExpensesPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.FINANCE_VIEW,
      PERMISSIONS.FINANCE_EXPENSES_MANAGE,
      PERMISSIONS.FINANCE_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("expenses")
    .select("id, expense_date, category, vendor, amount, status")
    .eq("tenant_id", ctx.activeTenant.id)
    .order("expense_date", { ascending: false });

  return (
    <ExpensesClient
      expenses={(data ?? []).map((e) => ({ ...e, amount: Number(e.amount) }))}
      canManage={hasPermission(ctx.permissions, [PERMISSIONS.FINANCE_EXPENSES_MANAGE, PERMISSIONS.FINANCE_MANAGE])}
    />
  );
}
