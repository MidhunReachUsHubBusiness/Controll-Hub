import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import {
  ActivitiesClient,
  type ActivityItem,
  type FollowupItem,
} from "@/components/crm/activities-client";

export default async function CrmActivitiesPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.CRM_ACTIVITIES_MANAGE,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CRM_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: followups }, { data: activities }] = await Promise.all([
    supabase
      .from("crm_followups")
      .select("id, entity_type, title, due_at, status")
      .eq("tenant_id", tenantId)
      .order("due_at", { ascending: true })
      .limit(50),
    supabase
      .from("crm_activities")
      .select("id, entity_type, activity_type, summary, details, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <ActivitiesClient
      followups={(followups ?? []) as FollowupItem[]}
      activities={(activities ?? []) as ActivityItem[]}
      canManage={hasPermission(ctx.permissions, [PERMISSIONS.CRM_ACTIVITIES_MANAGE, PERMISSIONS.CRM_MANAGE])}
    />
  );
}
