import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { summarizeProjects } from "@/lib/projects/metrics";
import { getWorkDateInTimeZone } from "@/lib/utils";
import type { Project } from "@/types/phase2";
import { ProjectsClient, type ProjectListItem } from "@/components/projects/projects-client";

export default async function ProjectsPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.PROJECTS_VIEW,
      PERMISSIONS.PROJECTS_READ,
      PERMISSIONS.PROJECTS_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const { data: projectRows } = await supabase
    .from("projects")
    .select("*, crm_customers:customer_id(name)")
    .eq("tenant_id", ctx.activeTenant.id)
    .order("created_at", { ascending: false });

  const projects: ProjectListItem[] = (projectRows ?? []).map((p) => ({
    ...(p as unknown as ProjectListItem),
    customerName: (p.crm_customers as unknown as { name: string } | null)?.name ?? null,
  }));

  const todayStr = getWorkDateInTimeZone(ctx.activeTenant.timezone);
  const summary = summarizeProjects(projects as unknown as Project[], todayStr);

  return (
    <ProjectsClient
      projects={projects}
      summary={summary}
      canCreate={hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_CREATE, PERMISSIONS.PROJECTS_MANAGE])}
      canUpdate={hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_UPDATE, PERMISSIONS.PROJECTS_MANAGE])}
      canArchive={hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_ARCHIVE, PERMISSIONS.PROJECTS_MANAGE])}
      canViewReports={hasPermission(ctx.permissions, [PERMISSIONS.PROJECTS_VIEW_REPORTS, PERMISSIONS.PROJECTS_MANAGE])}
    />
  );
}
