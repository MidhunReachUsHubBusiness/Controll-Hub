import Link from "next/link";
import { redirect } from "next/navigation";
import { DollarSign, FileText, Receipt, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function FinanceOverviewPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.FINANCE_VIEW,
      PERMISSIONS.FINANCE_MANAGE,
      PERMISSIONS.FINANCE_INVOICES_MANAGE,
      PERMISSIONS.FINANCE_EXPENSES_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: invoices }, { data: expenses }, { data: accounts }] = await Promise.all([
    supabase.from("invoices").select("total_amount, paid_amount, status").eq("tenant_id", tenantId),
    supabase.from("expenses").select("amount, status").eq("tenant_id", tenantId),
    supabase.from("chart_of_accounts").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
  ]);

  const totalInvoiced = (invoices ?? []).filter((i) => i.status !== "void").reduce((s, i) => s + Number(i.total_amount), 0);
  const totalCollected = (invoices ?? []).filter((i) => i.status !== "void").reduce((s, i) => s + Number(i.paid_amount), 0);
  const receivables = Math.max(0, totalInvoiced - totalCollected);
  const approvedExpenses = (expenses ?? []).filter((e) => e.status === "approved" || e.status === "reimbursed").reduce((s, e) => s + Number(e.amount), 0);
  const netCashFlow = totalCollected - approvedExpenses;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Finance &amp; Accounting</h1>
          <p className="text-sm text-muted-foreground">
            Invoices, receivables, expenses, and P&amp;L summary for {ctx.activeTenant.name}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><Link href="/app/finance/accounts">Chart of Accounts</Link></Button>
          <Button variant="outline" asChild><Link href="/app/finance/expenses">Expenses</Link></Button>
          <Button asChild><Link href="/app/finance/invoices">Invoices</Link></Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Collected Revenue</CardTitle><DollarSign className="h-4 w-4 text-emerald-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(totalCollected)}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Accounts Receivable</CardTitle><FileText className="h-4 w-4 text-primary" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(receivables)}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Approved Expenses</CardTitle><Receipt className="h-4 w-4 text-amber-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(approvedExpenses)}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Net Cash Flow</CardTitle><Wallet className="h-4 w-4 text-primary" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(netCashFlow)}</div><CardDescription className="text-xs">{accounts?.length ?? 0} ledger accounts</CardDescription></CardContent></Card>
      </div>
    </div>
  );
}
