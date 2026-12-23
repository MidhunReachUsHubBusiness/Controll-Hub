import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, CalendarClock, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { isProjectOverdue, summarizeProjects } from "@/lib/projects/metrics";
import { formatCurrency, formatDate, getWorkDateInTimeZone } from "@/lib/utils";
import type { Project } from "@/types/phase2";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ProjectReportsPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.PROJECTS_VIEW_REPORTS,
      PERMISSIONS.PROJECTS_VIEW,
      PERMISSIONS.PROJECTS_MANAGE,
    ])
  ) {
    redirect("/app/projects?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;
  const todayStr = getWorkDateInTimeZone(ctx.activeTenant.timezone);

  const [{ data: projectRows }, { data: activities }] = await Promise.all([
    supabase.from("projects").select("*").eq("tenant_id", tenantId).order("end_date"),
    supabase
      .from("project_activities")
      .select("id, activity_type, summary, created_at, projects:project_id(name)")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const projects = (projectRows ?? []) as unknown as Project[];
  const summary = summarizeProjects(projects, todayStr);
  const upcoming = projects.filter(
    (p) => !p.is_archived && p.status !== "completed" && p.end_date && p.end_date >= todayStr
  ).slice(0, 6);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Project Dashboard &amp; Reports
        </h1>
        <p className="text-sm text-muted-foreground">
          Portfolio status, budget vs estimated cost, upcoming deadlines, and recent activity.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Total / Active</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{summary.total} / {summary.active}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Completed / On Hold</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{summary.completed} / {summary.onHold}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Overdue Projects</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold text-destructive flex items-center gap-2"><AlertCircle className="h-5 w-5" />{summary.overdue}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Budget / Est. Cost</CardTitle></CardHeader><CardContent><div className="text-lg font-bold">{formatCurrency(summary.totalBudget)} / {formatCurrency(summary.totalEstimatedCost)}</div></CardContent></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" />
              Upcoming Deadlines
            </CardTitle>
            <CardDescription>Active projects with upcoming target end dates.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {upcoming.length === 0 ? (
              <p className="text-muted-foreground">No upcoming project deadlines.</p>
            ) : (
              upcoming.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <Link href={`/app/projects/${p.id}`} className="font-medium hover:text-primary hover:underline">
                      {p.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">{p.project_number} · {p.progress}%</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isProjectOverdue(p, todayStr) ? <Badge variant="destructive">Overdue</Badge> : null}
                    <span className="text-xs text-muted-foreground">{formatDate(p.end_date)}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              Recent Project Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {!activities || activities.length === 0 ? (
              <p className="text-muted-foreground">No project activity recorded yet.</p>
            ) : (
              activities.map((a) => {
                const proj = a.projects as unknown as { name: string } | null;
                return (
                  <div key={a.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <Badge variant="outline" className="mr-2 text-[11px]">{proj?.name ?? "Project"}</Badge>
                      <span>{a.summary}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDate(a.created_at)}</span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
