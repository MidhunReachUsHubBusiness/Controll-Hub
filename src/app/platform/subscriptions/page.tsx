import { requirePlatformAdmin } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { PlatformSubscriptionsClient } from "@/components/intelligence/intelligence-clients";

export default async function PlatformSubscriptionsPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();

  const [{ data: tenants }, { data: plans }, { data: subs }] = await Promise.all([
    supabase.from("tenants").select("id, name").order("name"),
    supabase.from("subscription_plans").select("id, name").order("monthly_price_cents"),
    supabase.from("tenant_subscriptions").select("tenant_id, plan_id, status"),
  ]);

  const planMap = new Map((plans ?? []).map((p) => [p.id, p.name]));
  const subMap = new Map((subs ?? []).map((s) => [s.tenant_id, s]));

  const rows = (tenants ?? []).map((t) => {
    const sub = subMap.get(t.id);
    return {
      tenantId: t.id,
      tenantName: t.name,
      planId: sub?.plan_id ?? null,
      planName: sub?.plan_id ? (planMap.get(sub.plan_id) ?? "Starter") : "Starter (Default)",
      status: sub?.status ?? "active",
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tenant Subscriptions</h1>
        <p className="text-sm text-muted-foreground">
          Manage company subscription assignments without exposing private business records.
        </p>
      </div>
      <PlatformSubscriptionsClient rows={rows} plans={plans ?? []} />
    </div>
  );
}
