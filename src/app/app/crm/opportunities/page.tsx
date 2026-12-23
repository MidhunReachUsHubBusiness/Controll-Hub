import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { CrmPipelineStage } from "@/types/phase2";
import { OpportunitiesClient, type OpportunityItem } from "@/components/crm/opportunities-client";

export default async function CrmOpportunitiesPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: stages }, { data: oppRows }, { data: customers }] = await Promise.all([
    supabase.from("crm_pipeline_stages").select("*").eq("tenant_id", tenantId).eq("is_active", true).order("position"),
    supabase.from("crm_opportunities").select("id, title, stage_id, amount, probability, crm_customers:customer_id(name)").eq("tenant_id", tenantId).order("created_at", { ascending: false }),
    supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
  ]);

  const opportunities: OpportunityItem[] = (oppRows ?? []).map((o) => ({
    id: o.id,
    title: o.title,
    stageId: o.stage_id,
    amount: Number(o.amount ?? 0),
    probability: o.probability,
    customerName: (o.crm_customers as unknown as { name: string } | null)?.name ?? "—",
  }));

  return (
    <OpportunitiesClient
      stages={(stages ?? []) as CrmPipelineStage[]}
      opportunities={opportunities}
      customers={customers ?? []}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.CRM_MANAGE)}
    />
  );
}
