import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.CRM_CONTACTS_VIEW,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CRM_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const { data: contact } = await supabase
    .from("crm_contacts")
    .select("*, crm_customers:customer_id(id, name)")
    .eq("id", id)
    .eq("tenant_id", ctx.activeTenant.id)
    .maybeSingle();

  if (!contact) notFound();
  const customer = contact.crm_customers as unknown as { id: string; name: string } | null;

  return (
    <div className="space-y-6 max-w-3xl">
      <Button variant="outline" size="sm" asChild>
        <Link href="/app/crm/contacts">
          <ArrowLeft className="h-4 w-4" />
          Back to Contacts
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl">
              {contact.first_name} {contact.last_name}
            </CardTitle>
            {contact.is_primary ? <Badge variant="secondary">Primary Contact</Badge> : null}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <div className="text-xs text-muted-foreground">Customer</div>
            {customer ? (
              <Link href={`/app/crm/customers/${customer.id}`} className="font-medium text-primary hover:underline">
                {customer.name}
              </Link>
            ) : (
              "—"
            )}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Job Title</div>
            <div className="font-medium">{contact.job_title || "—"}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Work Email</div>
            <div className="font-medium">{contact.email}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Phone</div>
            <div className="font-medium">{contact.phone || "—"}</div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
