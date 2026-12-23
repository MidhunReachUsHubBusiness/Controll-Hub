import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { TenantSettings } from "@/types/database";
import { CompanySettingsForm } from "@/components/company/company-settings-form";

export default async function CompanySettingsPage() {
  const ctx = await requireActiveTenantContext();

  if (!hasPermission(ctx.permissions, PERMISSIONS.SETTINGS_MANAGE)) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("tenant_settings")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .single();

  if (!settings) {
    redirect("/app/dashboard");
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Company Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Configure workspace governance, session policies, and regional defaults.
        </p>
      </div>
      <CompanySettingsForm settings={settings as TenantSettings} />
    </div>
  );
}
