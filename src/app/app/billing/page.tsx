import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { createClient } from "@/lib/supabase/server";
import { TenantBillingClient } from "@/components/intelligence/intelligence-clients";

export default async function BillingPage() {
  const context = await requireTenantPermission([
    PERMISSIONS.BILLING_VIEW,
    PERMISSIONS.BILLING_MANAGE,
    PERMISSIONS.SETTINGS_MANAGE,
  ]);
  const supabase = await createClient();

  const [{ data: plans }, { data: sub }, { data: pendingRequest }] = await Promise.all([
    supabase
      .from("subscription_plans")
      .select("id, key, name, description, monthly_price_cents, annual_price_cents, max_users, max_projects, features_json")
      .eq("is_active", true)
      .order("monthly_price_cents"),
    supabase
      .from("tenant_subscriptions")
      .select("plan_id, billing_cycle, status")
      .eq("tenant_id", context.activeTenant.id)
      .maybeSingle(),
    supabase
      .from("subscription_change_requests")
      .select("id, requested_plan_id, billing_cycle, status, created_at")
      .eq("tenant_id", context.activeTenant.id)
      .eq("status", "pending")
      .maybeSingle(),
  ]);

  const formattedPlans = (plans ?? []).map((p) => ({
    ...p,
    features_json: Array.isArray(p.features_json) ? (p.features_json as string[]) : [],
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Subscription & Plan</h1>
        <p className="text-sm text-muted-foreground">
          View your Control Hub workspace tier or submit a plan change request for billing approval.
        </p>
      </div>
      <TenantBillingClient
        plans={formattedPlans}
        activePlanId={sub?.plan_id ?? formattedPlans[0]?.id ?? null}
        billingCycle={sub?.billing_cycle ?? "monthly"}
        status={sub?.status ?? "active"}
        pendingPlanId={pendingRequest?.requested_plan_id ?? null}
        canManage={hasPermission(context.permissions, [
          PERMISSIONS.BILLING_MANAGE,
          PERMISSIONS.SETTINGS_MANAGE,
        ])}
      />
    </div>
  );
}
