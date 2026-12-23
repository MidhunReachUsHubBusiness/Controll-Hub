import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { CrmLead } from "@/types/phase2";
import { LeadDetailClient } from "@/components/crm/lead-detail-client";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: lead }, { data: customers }, { data: activities }, { data: emp }] =
    await Promise.all([
      supabase
        .from("crm_leads")
        .select("*")
        .eq("id", id)
        .eq("tenant_id", tenantId)
        .maybeSingle(),
      supabase.from("crm_customers").select("id, name").eq("tenant_id", tenantId).order("name"),
      supabase
        .from("crm_activities")
        .select("id, activity_type, summary, details, created_at")
        .eq("tenant_id", tenantId)
        .eq("entity_type", "lead")
        .eq("entity_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("employees")
        .select("id, first_name, last_name")
        .eq("tenant_id", tenantId),
    ]);

  if (!lead) {
    notFound();
  }

  const assignedEmp = lead.assigned_employee_id
    ? (emp ?? []).find((e) => e.id === lead.assigned_employee_id)
    : undefined;

  return (
    <LeadDetailClient
      lead={lead as CrmLead}
      assignedEmployeeName={assignedEmp ? `${assignedEmp.first_name} ${assignedEmp.last_name}` : null}
      customers={customers ?? []}
      activities={activities ?? []}
      canConvert={hasPermission(ctx.permissions, [PERMISSIONS.CRM_LEADS_CONVERT, PERMISSIONS.CRM_MANAGE])}
      canDelete={hasPermission(ctx.permissions, [PERMISSIONS.CRM_LEADS_DELETE, PERMISSIONS.CRM_MANAGE])}
      canLogActivity={hasPermission(ctx.permissions, [PERMISSIONS.CRM_ACTIVITIES_MANAGE, PERMISSIONS.CRM_MANAGE])}
    />
  );
}
