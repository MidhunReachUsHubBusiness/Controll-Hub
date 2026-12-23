import Link from "next/link";
import {
  Activity,
  AlertCircle,
  Briefcase,
  CalendarClock,
  CheckSquare,
  IdCard,
  TrendingUp,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { formatCurrency, formatDate, getWorkDateInTimeZone } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export default async function TenantDashboardPage() {
  const ctx = await requireActiveTenantContext();
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;
  const todayStr = getWorkDateInTimeZone(ctx.activeTenant.timezone);

  const canViewEmployees = hasPermission(ctx.permissions, [
    PERMISSIONS.EMPLOYEES_READ,
    PERMISSIONS.EMPLOYEES_MANAGE,
  ]);
  const canViewProjects = hasPermission(ctx.permissions, [
    PERMISSIONS.PROJECTS_READ,
    PERMISSIONS.PROJECTS_MANAGE,
  ]);
  const canViewTasks = hasPermission(ctx.permissions, [
    PERMISSIONS.TASKS_READ,
    PERMISSIONS.TASKS_MANAGE,
    PERMISSIONS.TASKS_VIEW_SELF,
  ]);
  const canViewCrm = hasPermission(ctx.permissions, [
    PERMISSIONS.CRM_READ,
    PERMISSIONS.CRM_MANAGE,
  ]);
  const canViewAttendance = hasPermission(ctx.permissions, [
    PERMISSIONS.ATTENDANCE_READ,
    PERMISSIONS.ATTENDANCE_MANAGE,
    PERMISSIONS.ATTENDANCE_SELF,
  ]);
  const canViewAudit = hasPermission(ctx.permissions, PERMISSIONS.AUDIT_READ);

  const [
    empRes,
    projRes,
    pendingTasksRes,
    overdueTasksRes,
    crmOppsRes,
    attendanceTodayRes,
    auditRes,
  ] = await Promise.all([
    canViewEmployees
      ? supabase
          .from("employees")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId)
          .eq("status", "active")
      : Promise.resolve({ count: null }),
    canViewProjects
      ? supabase
          .from("projects")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId)
          .eq("status", "active")
      : Promise.resolve({ count: null }),
    canViewTasks
      ? supabase
          .from("tasks")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId)
          .neq("status", "done")
      : Promise.resolve({ count: null }),
    canViewTasks
      ? supabase
          .from("tasks")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId)
          .neq("status", "done")
          .lt("due_date", todayStr)
      : Promise.resolve({ count: null }),
    canViewCrm
      ? supabase
          .from("crm_opportunities")
          .select("amount, crm_pipeline_stages:stage_id(is_lost)")
          .eq("tenant_id", tenantId)
      : Promise.resolve({ data: null }),
    canViewAttendance
      ? supabase
          .from("attendance_records")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId)
          .eq("work_date", todayStr)
      : Promise.resolve({ count: null }),
    canViewAudit
      ? supabase
          .from("audit_logs")
          .select("id, action, actor_email, target_type, created_at")
          .eq("tenant_id", tenantId)
          .eq("scope", "tenant")
          .order("created_at", { ascending: false })
          .limit(6)
      : Promise.resolve({ data: null }),
  ]);

  const pipelineTotal = (crmOppsRes.data ?? []).reduce((sum, row) => {
    const st = row.crm_pipeline_stages as unknown as { is_lost: boolean } | null;
    if (st && st.is_lost) return sum;
    return sum + Number(row.amount ?? 0);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {ctx.activeTenant.name} Workspace
          </h1>
          <p className="text-sm text-muted-foreground">
            Signed in as {ctx.profile.full_name || ctx.email} ·{" "}
            {ctx.roles.map((r) => r.name).join(", ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canViewAttendance ? (
            <Button variant="outline" asChild>
              <Link href="/app/attendance">Attendance</Link>
            </Button>
          ) : null}
          {canViewTasks ? (
            <Button asChild>
              <Link href="/app/tasks">My Tasks</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {canViewEmployees ? (
          <Link href="/app/employees">
            <Card className="hover:border-primary/40 transition-colors">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Active Employees
                </CardTitle>
                <IdCard className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{empRes.count ?? 0}</div>
              </CardContent>
            </Card>
          </Link>
        ) : null}

        {canViewProjects ? (
          <Link href="/app/projects">
            <Card className="hover:border-primary/40 transition-colors">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Active Projects
                </CardTitle>
                <Briefcase className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{projRes.count ?? 0}</div>
              </CardContent>
            </Card>
          </Link>
        ) : null}

        {canViewTasks ? (
          <Link href="/app/tasks">
            <Card className="hover:border-primary/40 transition-colors">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Pending / Overdue Tasks
                </CardTitle>
                <CheckSquare className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent className="flex items-baseline gap-3">
                <div className="text-2xl font-bold">{pendingTasksRes.count ?? 0}</div>
                {(overdueTasksRes.count ?? 0) > 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {overdueTasksRes.count} overdue
                  </span>
                ) : null}
              </CardContent>
            </Card>
          </Link>
        ) : null}

        {canViewCrm ? (
          <Link href="/app/crm/opportunities">
            <Card className="hover:border-primary/40 transition-colors">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  CRM Open Pipeline
                </CardTitle>
                <TrendingUp className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatCurrency(pipelineTotal)}</div>
              </CardContent>
            </Card>
          </Link>
        ) : null}

        {canViewAttendance ? (
          <Link href="/app/attendance">
            <Card className="hover:border-primary/40 transition-colors">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Checked In Today
                </CardTitle>
                <CalendarClock className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{attendanceTodayRes.count ?? 0}</div>
              </CardContent>
            </Card>
          </Link>
        ) : null}
      </div>

      {canViewAudit ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Workspace Activity</CardTitle>
              <CardDescription>Latest security and operational events.</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/app/audit-logs">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!auditRes.data || auditRes.data.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No activity recorded yet"
                description="Administrative and operational events will appear here."
              />
            ) : (
              <div className="divide-y divide-border">
                {auditRes.data.map((event) => (
                  <div
                    key={event.id}
                    className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        {event.action}
                      </Badge>
                      <span>{event.actor_email || "System"}</span>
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
      ) : null}
    </div>
  );
}
