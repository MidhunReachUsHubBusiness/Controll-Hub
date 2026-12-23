import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { TasksClient, type TaskListItem } from "@/components/tasks/tasks-client";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.TASKS_READ,
      PERMISSIONS.TASKS_MANAGE,
      PERMISSIONS.TASKS_VIEW_SELF,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const { project } = await searchParams;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: taskRows }, { data: projects }, { data: memberRows }] = await Promise.all([
    supabase
      .from("tasks")
      .select(
        `
        *,
        projects:project_id(name),
        task_assignees(membership_id, tenant_memberships:membership_id(profiles:user_id(full_name, email))),
        task_comments(id)
      `
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false }),
    supabase.from("projects").select("id, name").eq("tenant_id", tenantId).order("name"),
    supabase
      .from("tenant_memberships")
      .select("id, profiles:user_id(full_name, email)")
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
  ]);

  const tasks: TaskListItem[] = (taskRows ?? []).map((t) => {
    const assignees = (t.task_assignees ?? []) as unknown as {
      membership_id: string;
      tenant_memberships: { profiles: { full_name: string | null; email: string } | null } | null;
    }[];
    return {
      ...(t as unknown as TaskListItem),
      projectName: (t.projects as unknown as { name: string } | null)?.name ?? "Project",
      assigneeIds: assignees.map((a) => a.membership_id),
      assigneeNames: assignees.map(
        (a) =>
          a.tenant_memberships?.profiles?.full_name ||
          a.tenant_memberships?.profiles?.email ||
          "Member"
      ),
      commentCount: Array.isArray(t.task_comments) ? t.task_comments.length : 0,
    };
  });

  const members = (memberRows ?? []).map((m) => {
    const p = m.profiles as unknown as { full_name: string | null; email: string } | null;
    return { id: m.id, label: p?.full_name || p?.email || m.id };
  });

  return (
    <TasksClient
      tasks={tasks}
      projects={projects ?? []}
      members={members}
      currentMembershipId={ctx.membershipId}
      canCreate={hasPermission(ctx.permissions, [PERMISSIONS.TASKS_MANAGE, PERMISSIONS.TASKS_READ])}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.TASKS_MANAGE)}
      initialProjectFilter={project || "all"}
    />
  );
}
