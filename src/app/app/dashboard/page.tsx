import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Building2,
  FolderKanban,
  Mail,
  Shield,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS, SYSTEM_ROLE_KEYS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default async function TenantDashboardPage() {
  const ctx = await requireActiveTenantContext();
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const isOrgAdmin = hasPermission(ctx.permissions, PERMISSIONS.DASHBOARD_VIEW_ORG);
  const isDeptManager =
    !isOrgAdmin && hasPermission(ctx.permissions, PERMISSIONS.DASHBOARD_VIEW_DEPARTMENT);

  if (isOrgAdmin) {
    const [
      { count: activeUsersCount },
      { count: pendingInvitesCount },
      { count: activeDeptsCount },
      { count: rolesCount },
      { data: recentAudit },
    ] = await Promise.all([
      supabase
        .from("tenant_memberships")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("status", "active"),
      supabase
        .from("invitations")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("status", "pending"),
      supabase
        .from("departments")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("status", "active"),
      supabase
        .from("roles")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("is_active", true),
      supabase
        .from("audit_logs")
        .select("id, action, actor_email, target_type, created_at")
        .eq("tenant_id", tenantId)
        .eq("scope", "tenant")
        .order("created_at", { ascending: false })
        .limit(6),
    ]);

    const stats = [
      {
        label: "Active Members",
        value: activeUsersCount ?? 0,
        icon: Users,
        href: "/app/users",
      },
      {
        label: "Pending Invitations",
        value: pendingInvitesCount ?? 0,
        icon: Mail,
        href: "/app/users",
      },
      {
        label: "Active Departments",
        value: activeDeptsCount ?? 0,
        icon: FolderKanban,
        href: "/app/departments",
      },
      {
        label: "Workspace Roles",
        value: rolesCount ?? 0,
        icon: Shield,
        href: "/app/roles",
      },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {ctx.activeTenant.name} Overview
            </h1>
            <p className="text-sm text-muted-foreground">
              {ctx.primaryRoleKey === SYSTEM_ROLE_KEYS.COMPANY_OWNER
                ? "Company Owner workspace"
                : "Company Administrator workspace"}{" "}
              · {ctx.activeTenant.industry}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/app/departments">Manage Departments</Link>
            </Button>
            <Button asChild>
              <Link href="/app/users">
                Manage Users <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Link key={stat.label} href={stat.href}>
                <Card className="transition-colors hover:border-primary/40">
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {stat.label}
                    </CardTitle>
                    <Icon className="h-4 w-4 text-primary" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-foreground">{stat.value}</div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Workspace Activity</CardTitle>
              <CardDescription>
                Latest administrative and security events in {ctx.activeTenant.name}.
              </CardDescription>
            </div>
            {hasPermission(ctx.permissions, PERMISSIONS.AUDIT_READ) ? (
              <Button variant="outline" size="sm" asChild>
                <Link href="/app/audit-logs">View all logs</Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {!recentAudit || recentAudit.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No activity recorded yet"
                description="Administrative events such as invitations, role updates, and department changes will appear here."
              />
            ) : (
              <div className="divide-y divide-border">
                {recentAudit.map((event) => (
                  <div
                    key={event.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        {event.action}
                      </Badge>
                      <span className="text-sm text-foreground">
                        {event.actor_email || "System"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        ({event.target_type})
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(event.created_at, true)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isDeptManager) {
    const { data: managedDepts } = await supabase
      .from("departments")
      .select("id, name, code, status")
      .eq("tenant_id", tenantId)
      .eq("manager_membership_id", ctx.membershipId);

    const deptIds = (managedDepts ?? []).map((d) => d.id);
    let teamCount = 0;
    if (deptIds.length > 0) {
      const { count } = await supabase
        .from("tenant_memberships")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("status", "active")
        .in("department_id", deptIds);
      teamCount = count ?? 0;
    }

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Department Manager Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            {ctx.activeTenant.name} · Overseeing your assigned departments
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Managed Departments
              </CardTitle>
              <FolderKanban className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{managedDepts?.length ?? 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Active Department Members
              </CardTitle>
              <Users className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{teamCount}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Your Managed Departments</CardTitle>
          </CardHeader>
          <CardContent>
            {!managedDepts || managedDepts.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No departments assigned yet"
                description="Ask a Company Admin to assign you as manager of a department."
              />
            ) : (
              <div className="divide-y divide-border">
                {managedDepts.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-medium text-sm">{d.name}</div>
                      {d.code ? (
                        <div className="text-xs font-mono text-muted-foreground">{d.code}</div>
                      ) : null}
                    </div>
                    <Badge variant={d.status === "active" ? "success" : "secondary"}>
                      {d.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Standard Employee dashboard
  let departmentName: string | null = null;
  if (ctx.departmentId) {
    const { data: dept } = await supabase
      .from("departments")
      .select("name")
      .eq("id", ctx.departmentId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    departmentName = dept?.name ?? null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Welcome, {ctx.profile.full_name || ctx.email}
        </h1>
        <p className="text-sm text-muted-foreground">
          {ctx.activeTenant.name} · Member Workspace
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Company</CardTitle>
            <Building2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold">{ctx.activeTenant.name}</div>
            <p className="text-xs text-muted-foreground mt-1">{ctx.activeTenant.industry}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Department</CardTitle>
            <FolderKanban className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold">{departmentName || "Unassigned"}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Assigned Roles
            </CardTitle>
            <Shield className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {ctx.roles.map((r) => (
              <Badge key={r.id} variant="secondary">
                {r.name}
              </Badge>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
