import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { createClient } from "@/lib/supabase/server";
import { WorkflowsClient } from "@/components/automation/automation-clients";

export default async function WorkflowsPage() {
  const context = await requireTenantPermission([
    PERMISSIONS.WORKFLOWS_VIEW,
    PERMISSIONS.WORKFLOWS_MANAGE,
  ]);
  const supabase = await createClient();

  const [{ data: workflows }, { data: executions }] = await Promise.all([
    supabase
      .from("workflows")
      .select(
        "id, name, description, trigger_event, condition_field, condition_operator, condition_value, action_type, is_active"
      )
      .eq("tenant_id", context.activeTenant.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("workflow_executions")
      .select("id, workflow_id, status, result_summary, executed_at")
      .eq("tenant_id", context.activeTenant.id)
      .order("executed_at", { ascending: false })
      .limit(25),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Workflow Automation</h1>
        <p className="text-sm text-muted-foreground">
          Automate notifications, audit alerts, and follow-ups using safe declarative rules.
        </p>
      </div>
      <WorkflowsClient
        workflows={workflows ?? []}
        executions={executions ?? []}
        canManage={hasPermission(context.permissions, PERMISSIONS.WORKFLOWS_MANAGE)}
      />
    </div>
  );
}
