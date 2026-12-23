import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Contact, Handshake, TrendingUp, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CrmDashboardPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [
    { count: leadsCount },
    { count: customersCount },
    { count: contactsCount },
    { data: stages },
    { data: opportunities },
    { data: activities },
  ] = await Promise.all([
    supabase.from("crm_leads").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase.from("crm_customers").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase.from("crm_contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase.from("crm_pipeline_stages").select("id, name, is_won, is_lost").eq("tenant_id", tenantId).order("position"),
    supabase.from("crm_opportunities").select("id, amount, stage_id").eq("tenant_id", tenantId),
    supabase.from("crm_activities").select("id, activity_type, summary, created_at").eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(6),
  ]);

  const stageMap = new Map((stages ?? []).map((s) => [s.id, s]));
  const openPipelineValue = (opportunities ?? []).reduce((sum, opp) => {
    const st = stageMap.get(opp.stage_id);
    if (st && !st.is_lost) return sum + Number(opp.amount ?? 0);
    return sum;
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">CRM Overview</h1>
          <p className="text-sm text-muted-foreground">
            Leads, customers, contacts, and active sales pipeline for {ctx.activeTenant.name}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/app/crm/leads">Leads</Link>
          </Button>
          <Button asChild>
            <Link href="/app/crm/opportunities">Sales Pipeline</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/app/crm/leads">
          <Card className="hover:border-primary/40 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Leads</CardTitle>
              <UserCheck className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{leadsCount ?? 0}</div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/app/crm/customers">
          <Card className="hover:border-primary/40 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Customers</CardTitle>
              <Building2 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{customersCount ?? 0}</div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/app/crm/contacts">
          <Card className="hover:border-primary/40 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Contacts</CardTitle>
              <Contact className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{contactsCount ?? 0}</div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/app/crm/opportunities">
          <Card className="hover:border-primary/40 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pipeline Value</CardTitle>
              <TrendingUp className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCurrency(openPipelineValue)}</div>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pipeline by Stage</CardTitle>
            <CardDescription>Active deal distribution across stages.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(stages ?? []).map((stage) => {
              const stageOpps = (opportunities ?? []).filter((o) => o.stage_id === stage.id);
              const total = stageOpps.reduce((s, o) => s + Number(o.amount ?? 0), 0);
              return (
                <div key={stage.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <Handshake className="h-4 w-4 text-primary" />
                    <span className="font-medium">{stage.name}</span>
                    <Badge variant="secondary">{stageOpps.length}</Badge>
                  </div>
                  <span className="font-semibold">{formatCurrency(total)}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent CRM Activity</CardTitle>
            <CardDescription>Latest notes, status changes, and conversions.</CardDescription>
          </CardHeader>
          <CardContent>
            {!activities || activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">No CRM activity recorded yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {activities.map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <Badge variant="outline" className="mr-2 text-[11px]">
                        {a.activity_type}
                      </Badge>
                      <span>{a.summary}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDate(a.created_at)}</span>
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
