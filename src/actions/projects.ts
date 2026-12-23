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
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_CREATE,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    // Validate CRM customer belongs to active tenant
    const customerId =
      parsed.data.projectType === "client" ? parsed.data.customerId || null : null;
    if (customerId) {
      const { data: cust } = await supabase
        .from("crm_customers")
        .select("id")
        .eq("id", customerId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!cust) {
        return { success: false, error: "Selected CRM customer does not belong to this company." };
      }
    }

    // Validate manager employee belongs to active tenant
    const managerEmployeeId = parsed.data.managerEmployeeId || null;
    let managerMembershipId = parsed.data.managerMembershipId || ctx.membershipId;
    if (managerEmployeeId) {
      const { data: emp } = await supabase
        .from("employees")
        .select("id, membership_id")
        .eq("id", managerEmployeeId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!emp) {
        return { success: false, error: "Selected project manager does not belong to this company." };
      }
      if (emp.membership_id) {
        managerMembershipId = emp.membership_id;
      }
    }

    const { data, error } = await supabase
      .from("projects")
      .insert({
        tenant_id: tenantId,
        project_number: parsed.data.projectNumber,
        name: parsed.data.name,
        description: parsed.data.description || null,
        project_type: parsed.data.projectType,
        customer_id: customerId,
        owner_membership_id: ctx.membershipId,
        manager_membership_id: managerMembershipId,
        manager_employee_id: managerEmployeeId,
        status: parsed.data.status,
        priority: parsed.data.priority,
        start_date: parsed.data.startDate || null,
        end_date: parsed.data.endDate || null,
        budget: parsed.data.budget ?? null,
        estimated_cost: parsed.data.estimatedCost ?? null,
        progress: parsed.data.progress,
        notes: parsed.data.notes || null,
      })
      .select("id")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        return { success: false, error: "A project with this reference number already exists." };
      }
      return { success: false, error: error?.message ?? "Failed to create project." };
    }

    await supabase.from("project_members").insert({
      tenant_id: tenantId,
      project_id: data.id,
      membership_id: ctx.membershipId,
      employee_id: managerEmployeeId,
      project_role: "lead",
    });

    await supabase.from("project_activities").insert({
      tenant_id: tenantId,
      project_id: data.id,
      activity_type: "status_change",
      summary: `Project created (${parsed.data.projectNumber})`,
      actor_membership_id: ctx.membershipId,
    });

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "project.created",
      targetType: "project",
      targetId: data.id,
      metadata: {
        projectNumber: parsed.data.projectNumber,
        name: parsed.data.name,
        customerId,
      },
    });

    revalidatePath("/app/projects");
    revalidatePath("/app/projects/reports");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateProjectFullAction(
  projectId: string,
  input: ProjectInput
): Promise<ActionResult> {
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid project data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_UPDATE,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const customerId =
      parsed.data.projectType === "client" ? parsed.data.customerId || null : null;
    if (customerId) {
      const { data: cust } = await supabase
        .from("crm_customers")
        .select("id")
        .eq("id", customerId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!cust) {
        return { success: false, error: "Selected CRM customer does not belong to this company." };
      }
    }

    const managerEmployeeId = parsed.data.managerEmployeeId || null;
    if (managerEmployeeId) {
      const { data: emp } = await supabase
        .from("employees")
        .select("id")
        .eq("id", managerEmployeeId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!emp) {
        return { success: false, error: "Selected manager does not belong to this company." };
      }
    }

    const { error } = await supabase
      .from("projects")
      .update({
        project_number: parsed.data.projectNumber,
        name: parsed.data.name,
        description: parsed.data.description || null,
        project_type: parsed.data.projectType,
        customer_id: customerId,
        manager_employee_id: managerEmployeeId,
        status: parsed.data.status,
        priority: parsed.data.priority,
        start_date: parsed.data.startDate || null,
        end_date: parsed.data.endDate || null,
        budget: parsed.data.budget ?? null,
        estimated_cost: parsed.data.estimatedCost ?? null,
        progress: parsed.data.progress,
        notes: parsed.data.notes || null,
      })
      .eq("id", projectId)
      .eq("tenant_id", tenantId);

    if (error) {
      if (error.code === "23505") {
        return { success: false, error: "Project reference number already exists." };
      }
      return { success: false, error: error.message };
    }

    await supabase.from("project_activities").insert({
      tenant_id: tenantId,
      project_id: projectId,
      activity_type: "status_change",
      summary: `Project updated (status: ${parsed.data.status}, progress: ${parsed.data.progress}%)`,
      actor_membership_id: ctx.membershipId,
    });

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "project.updated",
      targetType: "project",
      targetId: projectId,
      metadata: { status: parsed.data.status, progress: parsed.data.progress },
    });

    revalidatePath("/app/projects");
    revalidatePath(`/app/projects/${projectId}`);
    revalidatePath("/app/projects/reports");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateProjectAction(
  projectId: string,
  input: Partial<Pick<ProjectInput, "status" | "progress">>
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_UPDATE,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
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

    await supabase.from("project_activities").insert({
      tenant_id: ctx.activeTenant.id,
      project_id: projectId,
      activity_type: "status_change",
      summary: `Project progress updated to ${input.progress ?? "—"}%`,
      actor_membership_id: ctx.membershipId,
    });

    revalidatePath("/app/projects");
    revalidatePath(`/app/projects/${projectId}`);
    revalidatePath("/app/projects/reports");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function archiveProjectAction(
  projectId: string,
  isArchived: boolean
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_ARCHIVE,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("projects")
      .update({ is_archived: isArchived })
      .eq("id", projectId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: isArchived ? "project.archived" : "project.restored",
      targetType: "project",
      targetId: projectId,
    });

    revalidatePath("/app/projects");
    revalidatePath(`/app/projects/${projectId}`);
    revalidatePath("/app/projects/reports");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function addProjectMemberAction(
  projectId: string,
  membershipId: string,
  projectRole: "lead" | "member" | "viewer" = "member",
  employeeId?: string | null
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_MANAGE_MEMBERS,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    let resolvedMembershipId = membershipId;
    if (employeeId) {
      const { data: emp } = await supabase
        .from("employees")
        .select("id, membership_id, first_name, last_name")
        .eq("id", employeeId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!emp) {
        return { success: false, error: "Employee not found in this company." };
      }
      if (!emp.membership_id && !resolvedMembershipId) {
        return {
          success: false,
          error: "Employee must be linked to a workspace membership before adding to a project.",
        };
      }
      resolvedMembershipId = emp.membership_id || resolvedMembershipId;
    }

    const { error } = await supabase.from("project_members").upsert(
      {
        tenant_id: tenantId,
        project_id: projectId,
        membership_id: resolvedMembershipId,
        employee_id: employeeId || null,
        project_role: projectRole,
      },
      { onConflict: "project_id,membership_id" }
    );

    if (error) return { success: false, error: error.message };

    await supabase.from("project_activities").insert({
      tenant_id: tenantId,
      project_id: projectId,
      activity_type: "member_added",
      summary: `Team member added (${projectRole})`,
      actor_membership_id: ctx.membershipId,
    });

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "project.member_added",
      targetType: "project",
      targetId: projectId,
      metadata: { membershipId: resolvedMembershipId, projectRole },
    });

    revalidatePath(`/app/projects/${projectId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function removeProjectMemberAction(
  projectId: string,
  memberRecordId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_MANAGE_MEMBERS,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { error } = await supabase
      .from("project_members")
      .delete()
      .eq("id", memberRecordId)
      .eq("project_id", projectId)
      .eq("tenant_id", tenantId);

    if (error) return { success: false, error: error.message };

    await supabase.from("project_activities").insert({
      tenant_id: tenantId,
      project_id: projectId,
      activity_type: "member_removed",
      summary: "Team member removed from project",
      actor_membership_id: ctx.membershipId,
    });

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
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_MANAGE_MILESTONES,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    if (parsed.data.ownerEmployeeId) {
      const { data: emp } = await supabase
        .from("employees")
        .select("id")
        .eq("id", parsed.data.ownerEmployeeId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!emp) {
        return { success: false, error: "Milestone owner does not belong to this company." };
      }
    }

    const { error } = await supabase.from("project_milestones").insert({
      tenant_id: tenantId,
      project_id: parsed.data.projectId,
      title: parsed.data.title,
      description: parsed.data.description || null,
      due_date: parsed.data.dueDate || null,
      owner_employee_id: parsed.data.ownerEmployeeId || null,
      status: parsed.data.status ?? "pending",
    });

    if (error) return { success: false, error: error.message };

    await supabase.from("project_activities").insert({
      tenant_id: tenantId,
      project_id: parsed.data.projectId,
      activity_type: "milestone_update",
      summary: `Milestone created: ${parsed.data.title}`,
      actor_membership_id: ctx.membershipId,
    });

    revalidatePath(`/app/projects/${parsed.data.projectId}`);
    revalidatePath(`/app/projects/${parsed.data.projectId}/milestones`);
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
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_MANAGE_MILESTONES,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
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

    await supabase.from("project_activities").insert({
      tenant_id: ctx.activeTenant.id,
      project_id: projectId,
      activity_type: "milestone_update",
      summary: `Milestone marked ${status.replace("_", " ")}`,
      actor_membership_id: ctx.membershipId,
    });

    revalidatePath(`/app/projects/${projectId}`);
    revalidatePath(`/app/projects/${projectId}/milestones`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function logProjectNoteAction(
  projectId: string,
  summary: string,
  details?: string
): Promise<ActionResult> {
  if (!summary.trim()) {
    return { success: false, error: "Note summary is required." };
  }
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.PROJECTS_UPDATE,
      PERMISSIONS.PROJECTS_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("project_activities").insert({
      tenant_id: ctx.activeTenant.id,
      project_id: projectId,
      activity_type: "note",
      summary: summary.trim(),
      details: details?.trim() || null,
      actor_membership_id: ctx.membershipId,
    });

    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/projects/${projectId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

// Preserve Phase 2 Task actions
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

    if (
      parsed.data.assigneeMembershipIds.length > 0 &&
      hasPermission(ctx.permissions, PERMISSIONS.TASKS_MANAGE)
    ) {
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
    revalidatePath(`/app/tasks/${taskId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function addTaskChecklistItemAction(
  taskId: string,
  title: string
): Promise<ActionResult> {
  if (!title.trim()) return { success: false, error: "Checklist item cannot be empty." };
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TASKS_MANAGE,
      PERMISSIONS.TASKS_VIEW_SELF,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("task_checklists").insert({
      tenant_id: ctx.activeTenant.id,
      task_id: taskId,
      title: title.trim(),
    });
    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/tasks/${taskId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function toggleTaskChecklistItemAction(
  itemId: string,
  taskId: string,
  isCompleted: boolean
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TASKS_MANAGE,
      PERMISSIONS.TASKS_VIEW_SELF,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("task_checklists")
      .update({ is_completed: isCompleted })
      .eq("id", itemId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/tasks/${taskId}`);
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
    revalidatePath(`/app/tasks/${taskId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function addTaskChecklistItemAction(
  taskId: string,
  title: string
): Promise<ActionResult> {
  if (!title.trim()) return { success: false, error: "Checklist item cannot be empty." };
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TASKS_MANAGE,
      PERMISSIONS.TASKS_VIEW_SELF,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("task_checklists").insert({
      tenant_id: ctx.activeTenant.id,
      task_id: taskId,
      title: title.trim(),
    });
    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/tasks/${taskId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function toggleTaskChecklistItemAction(
  itemId: string,
  taskId: string,
  isCompleted: boolean
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TASKS_MANAGE,
      PERMISSIONS.TASKS_VIEW_SELF,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("task_checklists")
      .update({ is_completed: isCompleted })
      .eq("id", itemId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath(`/app/tasks/${taskId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
