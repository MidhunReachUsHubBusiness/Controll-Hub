import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { CrmLead } from "@/types/phase2";
import { LeadsClient } from "@/components/crm/leads-client";

export default async function CrmLeadsPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.CRM_LEADS_VIEW,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CRM_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const { data: leads } = await supabase
    .from("crm_leads")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .eq("is_archived", false)
    .order("created_at", { ascending: false });

  return (
    <LeadsClient
      leads={(leads ?? []) as CrmLead[]}
      canManage={hasPermission(ctx.permissions, [
        PERMISSIONS.CRM_LEADS_CREATE,
        PERMISSIONS.CRM_LEADS_UPDATE,
        PERMISSIONS.CRM_MANAGE,
      ])}
    />
  );
}
