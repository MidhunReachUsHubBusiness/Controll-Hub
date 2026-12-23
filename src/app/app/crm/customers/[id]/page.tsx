import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Contact, Handshake } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.CRM_CUSTOMERS_VIEW,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CRM_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: customer }, { data: contacts }, { data: opportunities }, { data: activities }] =
    await Promise.all([
      supabase.from("crm_customers").select("*").eq("id", id).eq("tenant_id", tenantId).maybeSingle(),
      supabase.from("crm_contacts").select("*").eq("customer_id", id).eq("tenant_id", tenantId).order("is_primary", { ascending: false }),
      supabase.from("crm_opportunities").select("id, title, amount, probability, status").eq("customer_id", id).eq("tenant_id", tenantId),
      supabase.from("crm_activities").select("id, activity_type, summary, created_at").eq("entity_type", "customer").eq("entity_id", id).eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(20),
    ]);

  if (!customer) notFound();

  return (
    <div className="space-y-6 max-w-5xl">
      <Button variant="outline" size="sm" asChild>
        <Link href="/app/crm/customers">
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>
      </Button>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{customer.name}</h1>
          <p className="text-sm text-muted-foreground">
            {customer.customer_type} · {customer.industry || "—"} · {customer.email || "No email"}
          </p>
        </div>
        <Badge variant={customer.status === "active" ? "success" : "secondary"}>{customer.status}</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Contact className="h-4 w-4 text-primary" />
              Contacts ({contacts?.length ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {!contacts || contacts.length === 0 ? (
              <p className="text-muted-foreground">No contacts linked to this customer.</p>
            ) : (
              contacts.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <Link href={`/app/crm/contacts/${c.id}`} className="font-medium hover:text-primary hover:underline">
                      {c.first_name} {c.last_name}
                    </Link>
                    <div className="text-xs text-muted-foreground">{c.email} · {c.job_title || "—"}</div>
                  </div>
                  {c.is_primary ? <Badge variant="secondary">Primary</Badge> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Handshake className="h-4 w-4 text-primary" />
              Opportunities ({opportunities?.length ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {!opportunities || opportunities.length === 0 ? (
              <p className="text-muted-foreground">No opportunities for this customer.</p>
            ) : (
              opportunities.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium">{o.title}</div>
                    <div className="text-xs text-muted-foreground">{o.probability}% probability</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{formatCurrency(o.amount)}</div>
                    <Badge variant="outline" className="text-[10px]">{o.status}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity History</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {!activities || activities.length === 0 ? (
            <p className="text-muted-foreground">No activity recorded.</p>
          ) : (
            activities.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5">
                <div>
                  <Badge variant="outline" className="mr-2 text-[11px]">{a.activity_type}</Badge>
                  <span>{a.summary}</span>
                </div>
                <span className="text-xs text-muted-foreground">{formatDate(a.created_at, true)}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
