import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { Task } from "@/types/phase2";
import { TaskDetailClient } from "@/components/tasks/task-detail-client";

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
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

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: task }, { data: checklists }, { data: subtasks }, { data: comments }] =
    await Promise.all([
      supabase.from("tasks").select("*, projects:project_id(name)").eq("id", id).eq("tenant_id", tenantId).maybeSingle(),
      supabase.from("task_checklists").select("id, title, is_completed").eq("task_id", id).eq("tenant_id", tenantId).order("position"),
      supabase.from("tasks").select("id, title, status").eq("parent_task_id", id).eq("tenant_id", tenantId),
      supabase.from("task_comments").select("id, body, created_at, tenant_memberships:author_membership_id(profiles:user_id(full_name, email))").eq("task_id", id).eq("tenant_id", tenantId).order("created_at", { ascending: false }),
    ]);

  if (!task) notFound();

  return (
    <TaskDetailClient
      task={task as unknown as Task}
      projectName={(task.projects as unknown as { name: string } | null)?.name ?? "Project"}
      checklists={checklists ?? []}
      subtasks={subtasks ?? []}
      comments={(comments ?? []).map((c) => {
        const tm = c.tenant_memberships as unknown as { profiles: { full_name: string | null; email: string } | null } | null;
        return {
          id: c.id,
          body: c.body,
          authorName: tm?.profiles?.full_name || tm?.profiles?.email || "Member",
          created_at: c.created_at,
        };
      })}
      canUpdate={hasPermission(ctx.permissions, [PERMISSIONS.TASKS_MANAGE, PERMISSIONS.TASKS_VIEW_SELF])}
    />
  );
}
