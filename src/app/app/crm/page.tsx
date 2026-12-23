import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Handshake,
  TrendingUp,
  UserCheck,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { calculateConversionRate, calculateWeightedRevenue } from "@/lib/crm/metrics";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CrmDashboardPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.CRM_DASHBOARD_VIEW,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CRM_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [
    { data: leads },
    { count: customersCount },
    { data: stages },
    { data: opportunities },
    { data: followups },
  ] = await Promise.all([
    supabase.from("crm_leads").select("id, status").eq("tenant_id", tenantId).eq("is_archived", false),
    supabase.from("crm_customers").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase.from("crm_pipeline_stages").select("id, name, is_won, is_lost").eq("tenant_id", tenantId).eq("is_active", true).order("position"),
    supabase.from("crm_opportunities").select("id, amount, probability, stage_id, status").eq("tenant_id", tenantId),
    supabase.from("crm_followups").select("id, title, due_at, entity_type").eq("tenant_id", tenantId).eq("status", "pending").order("due_at").limit(5),
  ]);

  const totalLeads = leads?.length ?? 0;
  const newLeads = (leads ?? []).filter((l) => l.status === "new").length;
  const qualifiedLeads = (leads ?? []).filter((l) => l.status === "qualified").length;
  const convertedLeads = (leads ?? []).filter((l) => l.status === "converted").length;
  const conversionRate = calculateConversionRate(convertedLeads, totalLeads);

  const stageMap = new Map((stages ?? []).map((s) => [s.id, s]));
  let activeOpps = 0;
  let pipelineValue = 0;
  let weightedPipelineValue = 0;
  let wonRevenue = 0;
  let lostOpps = 0;

  for (const opp of opportunities ?? []) {
    const st = stageMap.get(opp.stage_id);
    const amt = Number(opp.amount ?? 0);
    if (st?.is_won || opp.status === "won") {
      wonRevenue += amt;
    } else if (st?.is_lost || opp.status === "lost") {
      lostOpps += 1;
    } else {
      activeOpps += 1;
      pipelineValue += amt;
      weightedPipelineValue += calculateWeightedRevenue(amt, opp.probability);
    }
  }

  const kpis = [
    { label: "Total Leads", value: String(totalLeads), sub: `${newLeads} new · ${qualifiedLeads} qualified`, icon: UserCheck },
    { label: "Conversion Rate", value: `${conversionRate}%`, sub: `${convertedLeads} converted leads`, icon: CheckCircle2 },
    { label: "Total Customers", value: String(customersCount ?? 0), sub: "Active accounts", icon: Building2 },
    { label: "Active Opportunities", value: String(activeOpps), sub: `${lostOpps} lost`, icon: Handshake },
    { label: "Pipeline Value", value: formatCurrency(pipelineValue), sub: `Weighted: ${formatCurrency(weightedPipelineValue)}`, icon: TrendingUp },
    { label: "Won Revenue", value: formatCurrency(wonRevenue), sub: "Closed won total", icon: CheckCircle2 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">CRM Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Pipeline performance, lead conversion, and upcoming follow-ups.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/app/crm/leads">Leads</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/app/crm/reports">Reports</Link>
          </Button>
          <Button asChild>
            <Link href="/app/crm/pipeline">Kanban Pipeline</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{kpi.label}</CardTitle>
                <Icon className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{kpi.value}</div>
                <p className="text-xs text-muted-foreground mt-1">{kpi.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Stage Distribution</CardTitle>
            <CardDescription>Deal counts and expected revenue by stage.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(stages ?? []).map((stage) => {
              const items = (opportunities ?? []).filter((o) => o.stage_id === stage.id);
              const total = items.reduce((s, o) => s + Number(o.amount ?? 0), 0);
              return (
                <div key={stage.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                  <div className="flex items-center gap-2">
                    {stage.is_lost ? <XCircle className="h-4 w-4 text-destructive" /> : <Handshake className="h-4 w-4 text-primary" />}
                    <span className="font-medium">{stage.name}</span>
                    <Badge variant="secondary">{items.length}</Badge>
                  </div>
                  <span className="font-semibold">{formatCurrency(total)}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Follow-ups</CardTitle>
              <CardDescription>Pending scheduled actions.</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/app/crm/activities">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!followups || followups.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending follow-ups scheduled.</p>
            ) : (
              <div className="divide-y divide-border">
                {followups.map((f) => (
                  <div key={f.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-4 w-4 text-primary" />
                      <span className="font-medium">{f.title}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDate(f.due_at, true)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
