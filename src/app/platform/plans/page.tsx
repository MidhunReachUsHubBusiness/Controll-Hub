import { requirePlatformAdmin } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { PlatformPlansClient } from "@/components/intelligence/intelligence-clients";

export default async function PlatformPlansPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();

  const { data: plans } = await supabase
    .from("subscription_plans")
    .select("id, key, name, description, monthly_price_cents, annual_price_cents, max_users, max_projects, features_json")
    .order("monthly_price_cents");

  const formatted = (plans ?? []).map((p) => ({
    ...p,
    features_json: Array.isArray(p.features_json) ? (p.features_json as string[]) : [],
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">SaaS Subscription Plans</h1>
        <p className="text-sm text-muted-foreground">
          Configure global platform tiers, pricing, and workspace quotas.
        </p>
      </div>
      <PlatformPlansClient plans={formatted} />
    </div>
  );
}
