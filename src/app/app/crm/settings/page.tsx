import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { CrmPipelineStage } from "@/types/phase2";
import { CrmSettingsClient } from "@/components/crm/crm-settings-client";

export default async function CrmSettingsPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.CRM_SETTINGS_MANAGE,
      PERMISSIONS.CRM_PIPELINE_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ])
  ) {
    redirect("/app/crm?error=forbidden");
  }

  const supabase = await createClient();
  const { data: stages } = await supabase
    .from("crm_pipeline_stages")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .order("position");

  return <CrmSettingsClient stages={(stages ?? []) as CrmPipelineStage[]} />;
}
