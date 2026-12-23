import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { CrmLead } from "@/types/phase2";
import { LeadsClient } from "@/components/crm/leads-client";

export default async function CrmLeadsPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: leads }, { data: memberRows }] = await Promise.all([
    supabase
      .from("crm_leads")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false }),
    supabase
      .from("tenant_memberships")
      .select("id, profiles:user_id (full_name, email)")
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
  ]);

  const members = (memberRows ?? []).map((m) => {
    const p = m.profiles as unknown as { full_name: string | null; email: string } | null;
    return { id: m.id, label: p?.full_name || p?.email || m.id };
  });

  return (
    <LeadsClient
      leads={(leads ?? []) as CrmLead[]}
      members={members}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.CRM_MANAGE)}
    />
  );
}
