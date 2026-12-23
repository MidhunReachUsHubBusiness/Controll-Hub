import { Activity } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default async function PlatformAuditLogsPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();

  const { data: logs } = await supabase
    .from("audit_logs")
    .select("*")
    .eq("scope", "platform")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Platform Audit Logs
        </h1>
        <p className="text-sm text-muted-foreground">
          Platform-scoped administrative events (tenant-internal logs remain isolated).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Platform Events ({logs?.length ?? 0})</CardTitle>
          <CardDescription>Immutable platform audit records.</CardDescription>
        </CardHeader>
        <CardContent>
          {!logs || logs.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No platform audit events"
              description="Platform-level administrative actions will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Timestamp</th>
                    <th className="pb-3 pr-4">Action</th>
                    <th className="pb-3 pr-4">Actor</th>
                    <th className="pb-3">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {formatDate(log.created_at, true)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="secondary" className="font-mono text-[11px]">
                          {log.action}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">{log.actor_email || "System"}</td>
                      <td className="py-3 text-xs text-muted-foreground">{log.target_type}</td>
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
