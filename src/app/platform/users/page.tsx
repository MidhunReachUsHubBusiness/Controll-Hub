import { Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default async function PlatformUsersPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();

  const [{ data: profiles }, { data: admins }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, is_active, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("platform_admins").select("user_id, role, is_active"),
  ]);

  const adminMap = new Map(
    (admins ?? []).filter((a) => a.is_active).map((a) => [a.user_id, a.role])
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Platform Users</h1>
        <p className="text-sm text-muted-foreground">
          Registered user identities and platform administrator assignments.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Users ({profiles?.length ?? 0})</CardTitle>
          <CardDescription>Global user accounts across ControlHub.</CardDescription>
        </CardHeader>
        <CardContent>
          {!profiles || profiles.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No users registered"
              description="Registered user profiles will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">User</th>
                    <th className="pb-3 pr-4">Platform Role</th>
                    <th className="pb-3 pr-4">Account Status</th>
                    <th className="pb-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {profiles.map((p) => {
                    const platformRole = adminMap.get(p.id);
                    return (
                      <tr key={p.id}>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-foreground">
                            {p.full_name || p.email}
                          </div>
                          <div className="text-xs text-muted-foreground">{p.email}</div>
                        </td>
                        <td className="py-3 pr-4">
                          {platformRole ? (
                            <Badge variant="warning">{platformRole}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Standard user</span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={p.is_active ? "success" : "secondary"}>
                            {p.is_active ? "active" : "inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 text-xs text-muted-foreground">
                          {formatDate(p.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
