import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { createClient } from "@/lib/supabase/server";
import { IntegrationsClient } from "@/components/automation/automation-clients";

export default async function IntegrationsPage() {
  const context = await requireTenantPermission([
    PERMISSIONS.INTEGRATIONS_VIEW,
    PERMISSIONS.INTEGRATIONS_MANAGE,
  ]);
  const supabase = await createClient();

  const [{ data: providers }, { data: integrations }, { data: logs }] = await Promise.all([
    supabase
      .from("integration_providers")
      .select("key, name, category, description, auth_type")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("tenant_integrations")
      .select("id, provider_key, status, display_label, config_metadata, last_error, updated_at")
      .eq("tenant_id", context.activeTenant.id),
    supabase
      .from("integration_sync_logs")
      .select("id, event_type, status, message, created_at")
      .eq("tenant_id", context.activeTenant.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Integrations Hub</h1>
        <p className="text-sm text-muted-foreground">
          Connect external engineering, communication, accounting, and AI providers per company.
        </p>
      </div>
      <IntegrationsClient
        providers={providers ?? []}
        integrations={integrations ?? []}
        logs={logs ?? []}
        canManage={hasPermission(context.permissions, PERMISSIONS.INTEGRATIONS_MANAGE)}
      />
    </div>
  );
}
