import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { MilestonesClient } from "@/components/projects/milestones-client";

export default async function ProjectMilestonesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: project }, { data: milestones }, { data: employees }] = await Promise.all([
    supabase.from("projects").select("id, name").eq("id", id).eq("tenant_id", tenantId).maybeSingle(),
    supabase
      .from("project_milestones")
      .select("id, title, description, due_date, status, employees:owner_employee_id(first_name, last_name)")
      .eq("project_id", id)
      .eq("tenant_id", tenantId)
      .order("due_date"),
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_number")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("first_name"),
  ]);

  if (!project) notFound();

  return (
    <MilestonesClient
      projectId={project.id}
      projectName={project.name}
      milestones={(milestones ?? []).map((m) => {
        const owner = m.employees as unknown as { first_name: string; last_name: string } | null;
        return {
          id: m.id,
          title: m.title,
          description: m.description,
          due_date: m.due_date,
          status: m.status as "pending" | "in_progress" | "completed",
          ownerName: owner ? `${owner.first_name} ${owner.last_name}` : null,
        };
      })}
      employees={(employees ?? []).map((e) => ({
        id: e.id,
        label: `${e.first_name} ${e.last_name} (${e.employee_number})`,
      }))}
      canManage={hasPermission(ctx.permissions, [
        PERMISSIONS.PROJECTS_MANAGE_MILESTONES,
        PERMISSIONS.PROJECTS_MANAGE,
      ])}
    />
  );
}
