"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { logAuditEvent } from "@/lib/audit/logger";
import {
  milestoneSchema,
  projectSchema,
  taskSchema,
  type MilestoneInput,
  type ProjectInput,
  type TaskInput,
} from "@/lib/validations/projects";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createProjectAction(
  input: ProjectInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid project data." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PROJECTS_MANAGE);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("projects")
      .insert({
        tenant_id: ctx.activeTenant.id,
        project_number: parsed.data.projectNumber,
        name: parsed.data.name,
        description: parsed.data.description || null,
        project_type: parsed.data.projectType,
        customer_id: parsed.data.projectType === "client" ? parsed.data.customerId || null : null,
        owner_membership_id: ctx.membershipId,
        manager_membership_id: parsed.data.managerMembershipId || ctx.membershipId,
        status: parsed.data.status,
        start_date: parsed.data.startDate || null,
        end_date: parsed.data.endDate || null,
        budget: parsed.data.budget ?? null,
        progress: parsed.data.progress,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Failed to create project." };
    }

    await supabase.from("project_members").insert({
      tenant_id: ctx.activeTenant.id,
      project_id: data.id,
      membership_id: ctx.membershipId,
      project_role: "lead",
    });

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "project.created",
      targetType: "project",
      targetId: data.id,
      metadata: { projectNumber: parsed.data.projectNumber, name: parsed.data.name },
    });

    revalidatePath("/app/projects");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateProjectAction(
  projectId: string,
  input: Partial<Pick<ProjectInput, "status" | "progress">>
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PROJECTS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("projects")
      .update({
        ...(input.status ? { status: input.status } : {}),
        ...(typeof input.progress === "number" ? { progress: input.progress } : {}),
      })
      .eq("id", projectId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/projects");
    revalidatePath(`/app/projects/${projectId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function addProjectMemberAction(
  projectId: string,
  membershipId: string,
  projectRole: "lead" | "member" | "viewer" = "member"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PROJECTS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase.from("project_members").upsert(
      {
        tenant_id: ctx.activeTenant.id,
        project_id: projectId,
        membership_id: membershipId,
        project_role: projectRole,
      },
      { onConflict: "project_id,membership_id" }
    );

    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/projects/${projectId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createMilestoneAction(input: MilestoneInput): Promise<ActionResult> {
  const parsed = milestoneSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid milestone." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PROJECTS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase.from("project_milestones").insert({
      tenant_id: ctx.activeTenant.id,
      project_id: parsed.data.projectId,
      title: parsed.data.title,
      description: parsed.data.description || null,
      due_date: parsed.data.dueDate || null,
    });

    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/projects/${parsed.data.projectId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateMilestoneStatusAction(
  milestoneId: string,
  projectId: string,
  status: "pending" | "in_progress" | "completed"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PROJECTS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("project_milestones")
      .update({
        status,
        completed_at: status === "completed" ? new Date().toISOString() : null,
      })
      .eq("id", milestoneId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/projects/${projectId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createTaskAction(input: TaskInput): Promise<ActionResult<{ id: string }>> {
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid task data." };
  }

  try {
    const ctx = await requireTenantPermission([PERMISSIONS.TASKS_MANAGE, PERMISSIONS.TASKS_READ]);
    const supabase = await createClient();

    const { data: task, error } = await supabase
      .from("tasks")
      .insert({
        tenant_id: ctx.activeTenant.id,
        project_id: parsed.data.projectId,
        parent_task_id: parsed.data.parentTaskId || null,
        title: parsed.data.title,
        description: parsed.data.description || null,
        status: parsed.data.status,
        priority: parsed.data.priority,
        start_date: parsed.data.startDate || null,
        due_date: parsed.data.dueDate || null,
        estimated_hours: parsed.data.estimatedHours ?? null,
        created_by_membership_id: ctx.membershipId,
      })
      .select("id")
      .single();

    if (error || !task) {
      return { success: false, error: error?.message ?? "Failed to create task." };
    }

    if (parsed.data.assigneeMembershipIds.length > 0 && hasPermission(ctx.permissions, PERMISSIONS.TASKS_MANAGE)) {
      await supabase.from("task_assignees").insert(
        parsed.data.assigneeMembershipIds.map((membershipId) => ({
          tenant_id: ctx.activeTenant.id,
          task_id: task.id,
          membership_id: membershipId,
        }))
      );
    }

    revalidatePath("/app/tasks");
    revalidatePath(`/app/projects/${parsed.data.projectId}`);
    return { success: true, data: { id: task.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateTaskStatusAction(
  taskId: string,
  status: "todo" | "in_progress" | "in_review" | "done" | "blocked"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TASKS_MANAGE,
      PERMISSIONS.TASKS_VIEW_SELF,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("tasks")
      .update({ status })
      .eq("id", taskId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/tasks");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function addTaskCommentAction(taskId: string, body: string): Promise<ActionResult> {
  if (!body.trim()) {
    return { success: false, error: "Comment cannot be empty." };
  }
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TASKS_MANAGE,
      PERMISSIONS.TASKS_VIEW_SELF,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("task_comments").insert({
      tenant_id: ctx.activeTenant.id,
      task_id: taskId,
      author_membership_id: ctx.membershipId,
      body: body.trim(),
    });

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/tasks");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
