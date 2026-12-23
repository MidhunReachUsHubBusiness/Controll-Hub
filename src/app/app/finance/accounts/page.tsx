import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ChartOfAccountsPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.FINANCE_VIEW, PERMISSIONS.FINANCE_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("chart_of_accounts")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .order("code");

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Chart of Accounts</h1>
        <p className="text-sm text-muted-foreground">Tenant-scoped general ledger account structure.</p>
      </div>
      <Card>
        <CardHeader><CardTitle>Accounts ({accounts?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {(accounts ?? []).map((a) => (
            <div key={a.id} className="flex items-center justify-between py-2.5">
              <div>
                <span className="font-mono text-xs text-muted-foreground mr-3">{a.code}</span>
                <span className="font-medium">{a.name}</span>
              </div>
              <Badge variant="outline" className="capitalize">{a.account_type}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
