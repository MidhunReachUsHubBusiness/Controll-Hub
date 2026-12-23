import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { createClient } from "@/lib/supabase/server";
import { fromCents, toCents } from "@/lib/finance/calculations";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ExecutiveAnalyticsPage() {
  const context = await requireTenantPermission([PERMISSIONS.ANALYTICS_VIEW, PERMISSIONS.TENANT_READ]);
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [
    { count: employees },
    { count: projects },
    { count: tasksOpen },
    { count: tasksOverdue },
    { count: openTickets },
    { count: deployments },
    { data: opps },
    { data: invoices },
    { data: expenses },
  ] = await Promise.all([
    supabase.from("employees").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).eq("status", "active"),
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).in("status", ["planning", "active"]),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).neq("status", "done"),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).neq("status", "done").lt("due_date", today),
    supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).in("status", ["open", "in_progress"]),
    supabase.from("dev_deployments").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id),
    supabase.from("crm_opportunities").select("amount, status").eq("tenant_id", context.activeTenant.id),
    supabase.from("invoices").select("total_amount, status").eq("tenant_id", context.activeTenant.id),
    supabase.from("expenses").select("amount").eq("tenant_id", context.activeTenant.id),
  ]);

  const pipelineValue = (opps ?? [])
    .filter((o) => o.status === "open")
    .reduce((sum, o) => sum + Number(o.amount ?? 0), 0);

  const invoicedPaidCents = (invoices ?? [])
    .filter((i) => i.status === "paid")
    .reduce((sum, i) => sum + toCents(Number(i.total_amount ?? 0)), 0);

  const expenseTotalCents = (expenses ?? []).reduce((sum, e) => sum + toCents(Number(e.amount ?? 0)), 0);

  const kpis = [
    { label: "Active Employees", value: String(employees ?? 0), note: "HR directory" },
    { label: "Active Projects", value: String(projects ?? 0), note: "Planning & active" },
    { label: "Open Tasks", value: String(tasksOpen ?? 0), note: `${tasksOverdue ?? 0} overdue` },
    { label: "Open CRM Pipeline", value: `$${pipelineValue.toLocaleString()}`, note: "Open opportunities" },
    { label: "Paid Invoices", value: `$${fromCents(invoicedPaidCents).toFixed(2)}`, note: "Settled revenue" },
    { label: "Recorded Expenses", value: `$${fromCents(expenseTotalCents).toFixed(2)}`, note: "Total expenses" },
    { label: "Open Support Tickets", value: String(openTickets ?? 0), note: "Customer queue" },
    { label: "Deployments Logged", value: String(deployments ?? 0), note: "DevOps releases" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Executive Business Intelligence</h1>
        <p className="text-sm text-muted-foreground">
          Cross-module operational metrics calculated from authorized {context.activeTenant.name} records.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardHeader className="pb-2">
              <CardDescription>{kpi.label}</CardDescription>
              <CardTitle className="text-2xl">{kpi.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{kpi.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
