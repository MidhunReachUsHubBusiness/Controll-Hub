import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { calculateConversionRate, calculateWeightedRevenue } from "@/lib/crm/metrics";
import { formatCurrency } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CrmReportsPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.CRM_REPORTS_VIEW,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CRM_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: leads }, { data: stages }, { data: opportunities }] = await Promise.all([
    supabase.from("crm_leads").select("source, status").eq("tenant_id", tenantId).eq("is_archived", false),
    supabase.from("crm_pipeline_stages").select("id, name, is_won, is_lost").eq("tenant_id", tenantId).order("position"),
    supabase.from("crm_opportunities").select("amount, probability, stage_id, status").eq("tenant_id", tenantId),
  ]);

  const sourceCounts = new Map<string, { total: number; converted: number }>();
  for (const l of leads ?? []) {
    const cur = sourceCounts.get(l.source) ?? { total: 0, converted: 0 };
    cur.total += 1;
    if (l.status === "converted") cur.converted += 1;
    sourceCounts.set(l.source, cur);
  }

  const totalLeads = leads?.length ?? 0;
  const convertedLeads = (leads ?? []).filter((l) => l.status === "converted").length;
  const totalExpected = (opportunities ?? []).reduce((s, o) => s + Number(o.amount ?? 0), 0);
  const totalWeighted = (opportunities ?? []).reduce(
    (s, o) => s + calculateWeightedRevenue(Number(o.amount ?? 0), o.probability),
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">CRM Reports</h1>
        <p className="text-sm text-muted-foreground">
          Lead sources, conversion efficiency, stage distribution, and weighted revenue forecast.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Lead Conversion Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{calculateConversionRate(convertedLeads, totalLeads)}%</div>
            <p className="text-xs text-muted-foreground">{convertedLeads} of {totalLeads} leads</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Deal Volume</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalExpected)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Weighted Forecast</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalWeighted)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Lead Sources Breakdown</CardTitle>
            <CardDescription>Volume and conversion by acquisition channel.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {Array.from(sourceCounts.entries()).map(([src, stats]) => (
              <div key={src} className="flex items-center justify-between py-2.5">
                <span className="capitalize font-medium">{src}</span>
                <div className="flex items-center gap-3">
                  <Badge variant="secondary">{stats.total} leads</Badge>
                  <span className="text-xs text-muted-foreground">
                    {calculateConversionRate(stats.converted, stats.total)}% conv.
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pipeline Stage Distribution</CardTitle>
            <CardDescription>Opportunities and weighted revenue per stage.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {(stages ?? []).map((st) => {
              const items = (opportunities ?? []).filter((o) => o.stage_id === st.id);
              const amt = items.reduce((s, o) => s + Number(o.amount ?? 0), 0);
              return (
                <div key={st.id} className="flex items-center justify-between py-2.5">
                  <span className="font-medium">{st.name}</span>
                  <div className="flex items-center gap-3">
                    <Badge variant="outline">{items.length} deals</Badge>
                    <span className="font-semibold">{formatCurrency(amt)}</span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
