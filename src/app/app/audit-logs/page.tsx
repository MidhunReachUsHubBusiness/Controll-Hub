import { redirect } from "next/navigation";
import { Activity } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default async function TenantAuditLogsPage() {
  const ctx = await requireActiveTenantContext();

  if (!hasPermission(ctx.permissions, PERMISSIONS.AUDIT_READ)) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const { data: logs } = await supabase
    .from("audit_logs")
    .select("*")
    .eq("tenant_id", ctx.activeTenant.id)
    .eq("scope", "tenant")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Audit Logs</h1>
        <p className="text-sm text-muted-foreground">
          Immutable security and administrative event trail for {ctx.activeTenant.name}.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Events ({logs?.length ?? 0})</CardTitle>
          <CardDescription>
            Records are append-only and cannot be modified or deleted by workspace users.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!logs || logs.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No audit events found"
              description="Administrative actions in this workspace will be recorded here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Timestamp</th>
                    <th className="pb-3 pr-4">Action</th>
                    <th className="pb-3 pr-4">Actor</th>
                    <th className="pb-3 pr-4">Target</th>
                    <th className="pb-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 pr-4 whitespace-nowrap text-xs text-muted-foreground">
                        {formatDate(log.created_at, true)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="secondary" className="font-mono text-[11px]">
                          {log.action}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-foreground">
                        {log.actor_email || "System"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {log.target_type}
                        {log.target_id ? ` · ${log.target_id.slice(0, 8)}` : ""}
                      </td>
                      <td className="py-3 font-mono text-xs text-muted-foreground max-w-xs truncate">
                        {JSON.stringify(log.metadata ?? {})}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
