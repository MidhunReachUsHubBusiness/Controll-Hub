import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { LeadForm } from "@/components/crm/lead-form";

export default async function NewLeadPage() {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, [PERMISSIONS.CRM_LEADS_CREATE, PERMISSIONS.CRM_MANAGE])) {
    redirect("/app/crm/leads?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: employees }, { data: sources }] = await Promise.all([
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_number")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("first_name"),
    supabase
      .from("crm_lead_sources")
      .select("key, name")
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .order("name"),
  ]);

  return (
    <LeadForm
      employees={(employees ?? []).map((e) => ({
        id: e.id,
        label: `${e.first_name} ${e.last_name} (${e.employee_number})`,
      }))}
      sources={
        sources && sources.length > 0
          ? sources
          : [
              { key: "website", name: "Website" },
              { key: "referral", name: "Referral" },
              { key: "outbound", name: "Outbound" },
              { key: "partner", name: "Partner" },
              { key: "event", name: "Event" },
              { key: "other", name: "Other" },
            ]
      }
      canAssign={hasPermission(ctx.permissions, [
        PERMISSIONS.CRM_LEADS_ASSIGN_GRANULAR,
        PERMISSIONS.CRM_LEADS_ASSIGN,
        PERMISSIONS.CRM_MANAGE,
      ])}
    />
  );
}
