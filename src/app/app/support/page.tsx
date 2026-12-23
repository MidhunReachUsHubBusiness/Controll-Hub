import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { SupportClient } from "@/components/operations/operations-clients";

export default async function SupportPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.SUPPORT_VIEW, PERMISSIONS.SUPPORT_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;
  const [{ data: tickets }, { data: customers }] = await Promise.all([
    supabase.from("support_tickets").select("id, ticket_number, subject, priority, status, crm_customers:customer_id(name)").eq("tenant_id", tenantId).order("created_at", { ascending: false }),
    supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
  ]);
  return (
    <SupportClient
      tickets={(tickets ?? []).map((t) => ({
        id: t.id,
        ticket_number: t.ticket_number,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        customerName: (t.crm_customers as unknown as { name: string } | null)?.name ?? null,
      }))}
      customers={customers ?? []}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.SUPPORT_MANAGE)}
    />
  );
}
