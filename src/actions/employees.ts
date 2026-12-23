"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { logAuditEvent } from "@/lib/audit/logger";
import { dispatchWorkflowEvent } from "@/lib/workflows/dispatcher";
import { wouldCreateReportingCycle } from "@/lib/employees/hierarchy";
import { inviteUserAction } from "@/actions/users";
import {
  employeeDocMetadataSchema,
  employeeSchema,
  employeeSelfUpdateSchema,
  type EmployeeDocMetadataInput,
  type EmployeeInput,
  type EmployeeSelfUpdateInput,
} from "@/lib/validations/employees";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createEmployeeAction(
  input: EmployeeInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid employee data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_CREATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;
    const normalizedEmail = parsed.data.workEmail.toLowerCase();

    // Verify department belongs to active tenant
    const { data: dept } = await supabase
      .from("departments")
      .select("id")
      .eq("id", parsed.data.departmentId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (!dept) {
      return { success: false, error: "Selected department does not belong to this company." };
    }

    // Verify manager belongs to active tenant if provided
    const managerId = parsed.data.managerEmployeeId || null;
    if (managerId) {
      const { data: mgr } = await supabase
        .from("employees")
        .select("id")
        .eq("id", managerId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!mgr) {
        return { success: false, error: "Reporting manager must belong to this company." };
      }
    }

    // Verify membership belongs to active tenant if linking at creation
    let authUserId: string | null = null;
    const membershipId = parsed.data.membershipId || null;
    if (membershipId) {
      const { data: mem } = await supabase
        .from("tenant_memberships")
        .select("id, user_id")
        .eq("id", membershipId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (!mem) {
        return { success: false, error: "Selected workspace account does not belong to this company." };
      }
      authUserId = mem.user_id;
    }

    const canWriteSensitive = hasPermission(ctx.permissions, [
      PERMISSIONS.EMPLOYEES_VIEW_SENSITIVE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);

    const { data, error } = await supabase
      .from("employees")
      .insert({
        tenant_id: tenantId,
        employee_number: parsed.data.employeeNumber,
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        work_email: normalizedEmail,
        personal_email: canWriteSensitive ? parsed.data.personalEmail || null : null,
        phone: canWriteSensitive ? parsed.data.phone || null : null,
        job_title: parsed.data.jobTitle,
        department_id: parsed.data.departmentId,
        manager_employee_id: managerId,
        membership_id: membershipId,
        auth_user_id: authUserId,
        employment_type: parsed.data.employmentType,
        status: parsed.data.status,
        joining_date: parsed.data.joiningDate,
        probation_end_date: parsed.data.probationEndDate || null,
        termination_date: parsed.data.terminationDate || null,
        work_location: parsed.data.workLocation || null,
        emergency_contact_name: canWriteSensitive ? parsed.data.emergencyContactName || null : null,
        emergency_contact_phone: canWriteSensitive ? parsed.data.emergencyContactPhone || null : null,
        notes: canWriteSensitive ? parsed.data.notes || null : null,
        created_by: ctx.userId,
      })
      .select("id")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        return {
          success: false,
          error: "An employee with this employee number or work email already exists in this company.",
        };
      }
      return { success: false, error: error?.message ?? "Could not create employee." };
    }

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "employee.created",
      targetType: "employee",
      targetId: data.id,
      metadata: {
        employeeNumber: parsed.data.employeeNumber,
        workEmail: normalizedEmail,
        linkedAccount: Boolean(membershipId),
      },
    });

    await dispatchWorkflowEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      event: "employee.created",
      payload: {
        employeeId: data.id,
        employeeNumber: parsed.data.employeeNumber,
        workEmail: normalizedEmail,
      },
    });

    revalidatePath("/app/employees");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateEmployeeAction(
  employeeId: string,
  input: EmployeeInput
): Promise<ActionResult> {
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid employee data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_UPDATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { data: existing } = await supabase
      .from("employees")
      .select("*")
      .eq("id", employeeId)
      .eq("tenant_id", tenantId)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Employee record not found." };
    }

    const nextDeptId = parsed.data.departmentId;
    if (
      nextDeptId !== existing.department_id &&
      !hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])
    ) {
      return { success: false, error: "You do not have permission to change employee departments." };
    }

    const nextManagerId = parsed.data.managerEmployeeId || null;
    if (nextManagerId !== existing.manager_employee_id) {
      if (
        !hasPermission(ctx.permissions, [
          PERMISSIONS.EMPLOYEES_MANAGE_REPORTING,
          PERMISSIONS.EMPLOYEES_MANAGE,
        ])
      ) {
        return { success: false, error: "You do not have permission to modify reporting hierarchy." };
      }

      const { data: allNodes } = await supabase
        .from("employees")
        .select("id, manager_employee_id")
        .eq("tenant_id", tenantId);

      if (wouldCreateReportingCycle(allNodes ?? [], employeeId, nextManagerId)) {
        return {
          success: false,
          error: "Invalid reporting manager: cannot report to self or create a circular hierarchy.",
        };
      }
    }

    const canEditSensitive = hasPermission(ctx.permissions, [
      PERMISSIONS.EMPLOYEES_VIEW_SENSITIVE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);

    const sensitiveChanged =
      canEditSensitive &&
      ((parsed.data.personalEmail || null) !== existing.personal_email ||
        (parsed.data.phone || null) !== existing.phone ||
        (parsed.data.notes || null) !== existing.notes);

    const { error } = await supabase
      .from("employees")
      .update({
        employee_number: parsed.data.employeeNumber,
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        work_email: parsed.data.workEmail.toLowerCase(),
        job_title: parsed.data.jobTitle,
        department_id: nextDeptId,
        manager_employee_id: nextManagerId,
        employment_type: parsed.data.employmentType,
        status: parsed.data.status,
        joining_date: parsed.data.joiningDate,
        probation_end_date: parsed.data.probationEndDate || null,
        termination_date: parsed.data.terminationDate || null,
        work_location: parsed.data.workLocation || null,
        ...(canEditSensitive
          ? {
              personal_email: parsed.data.personalEmail || null,
              phone: parsed.data.phone || null,
              emergency_contact_name: parsed.data.emergencyContactName || null,
              emergency_contact_phone: parsed.data.emergencyContactPhone || null,
              notes: parsed.data.notes || null,
            }
          : {}),
      })
      .eq("id", employeeId)
      .eq("tenant_id", tenantId);

    if (error) {
      if (error.code === "23505") {
        return {
          success: false,
          error: "Duplicate employee number or work email within this company.",
        };
      }
      return { success: false, error: error.message };
    }

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "employee.updated",
      targetType: "employee",
      targetId: employeeId,
      metadata: { status: parsed.data.status },
    });

    if (nextDeptId !== existing.department_id) {
      await logAuditEvent({
        tenantId,
        actorUserId: ctx.userId,
        actorEmail: ctx.email,
        scope: "tenant",
        action: "employee.department_changed",
        targetType: "employee",
        targetId: employeeId,
        metadata: { fromDepartmentId: existing.department_id, toDepartmentId: nextDeptId },
      });
    }

    if (nextManagerId !== existing.manager_employee_id) {
      await logAuditEvent({
        tenantId,
        actorUserId: ctx.userId,
        actorEmail: ctx.email,
        scope: "tenant",
        action: "employee.manager_changed",
        targetType: "employee",
        targetId: employeeId,
        metadata: { fromManagerId: existing.manager_employee_id, toManagerId: nextManagerId },
      });
    }

    if (sensitiveChanged) {
      await logAuditEvent({
        tenantId,
        actorUserId: ctx.userId,
        actorEmail: ctx.email,
        scope: "tenant",
        action: "employee.sensitive_updated",
        targetType: "employee",
        targetId: employeeId,
        metadata: { updatedBy: "hr_admin" },
      });
    }

    revalidatePath("/app/employees");
    revalidatePath(`/app/employees/${employeeId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function deactivateEmployeeAction(
  employeeId: string,
  employmentEndDate?: string
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_DEACTIVATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;
    const endDate = employmentEndDate || new Date().toISOString().slice(0, 10);

    const { data, error } = await supabase
      .from("employees")
      .update({
        status: "terminated",
        termination_date: endDate,
      })
      .eq("id", employeeId)
      .eq("tenant_id", tenantId)
      .select("id, employee_number")
      .maybeSingle();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Employee record not found." };
    }

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "employee.deactivated",
      targetType: "employee",
      targetId: employeeId,
      metadata: { employeeNumber: data.employee_number, terminationDate: endDate },
    });

    revalidatePath("/app/employees");
    revalidatePath(`/app/employees/${employeeId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function linkEmployeeAccountAction(
  employeeId: string,
  membershipId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_UPDATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { data: membership } = await supabase
      .from("tenant_memberships")
      .select("id, user_id")
      .eq("id", membershipId)
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .maybeSingle();

    if (!membership) {
      return { success: false, error: "Workspace membership not found in this company." };
    }

    const { error } = await supabase
      .from("employees")
      .update({
        membership_id: membership.id,
        auth_user_id: membership.user_id,
      })
      .eq("id", employeeId)
      .eq("tenant_id", tenantId);

    if (error) {
      if (error.code === "23505") {
        return { success: false, error: "That user account is already linked to another employee." };
      }
      return { success: false, error: error.message };
    }

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "employee.account_linked",
      targetType: "employee",
      targetId: employeeId,
      metadata: { membershipId: membership.id },
    });

    revalidatePath("/app/employees");
    revalidatePath(`/app/employees/${employeeId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function inviteEmployeeAction(
  employeeId: string,
  roleId: string
): Promise<ActionResult<{ note: string }>> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_INVITE,
      PERMISSIONS.USERS_INVITE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { data: emp } = await supabase
      .from("employees")
      .select("id, work_email, department_id, membership_id")
      .eq("id", employeeId)
      .eq("tenant_id", tenantId)
      .maybeSingle();

    if (!emp) {
      return { success: false, error: "Employee not found." };
    }
    if (emp.membership_id) {
      return { success: false, error: "Employee already has a linked workspace account." };
    }

    const inviteRes = await inviteUserAction({
      email: emp.work_email,
      roleId,
      departmentId: emp.department_id ?? "",
    });

    if (!inviteRes.success) {
      return { success: false, error: inviteRes.error };
    }

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "employee.invited",
      targetType: "employee",
      targetId: employeeId,
      metadata: { workEmail: emp.work_email },
    });

    revalidatePath(`/app/employees/${employeeId}`);
    return { success: true, data: { note: inviteRes.data?.note ?? "Invitation sent." } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateMyEmployeeProfileAction(
  employeeId: string,
  input: EmployeeSelfUpdateInput
): Promise<ActionResult> {
  const parsed = employeeSelfUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid profile update." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_UPDATE_OWN_PROFILE,
      PERMISSIONS.EMPLOYEES_EDIT_SELF,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("employees")
      .update({
        personal_email: parsed.data.personalEmail || null,
        phone: parsed.data.phone || null,
        work_location: parsed.data.workLocation || null,
        emergency_contact_name: parsed.data.emergencyContactName || null,
        emergency_contact_phone: parsed.data.emergencyContactPhone || null,
      })
      .eq("id", employeeId)
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("membership_id", ctx.membershipId);

    if (error) {
      return { success: false, error: error.message };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "employee.sensitive_updated",
      targetType: "employee",
      targetId: employeeId,
      metadata: { updatedBy: "self_service" },
    });

    revalidatePath(`/app/employees/${employeeId}`);
    revalidatePath(`/app/employees/${employeeId}/edit`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function addEmployeeDocumentMetadataAction(
  input: EmployeeDocMetadataInput
): Promise<ActionResult> {
  const parsed = employeeDocMetadataSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid metadata." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_UPDATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("employee_documents_metadata").insert({
      tenant_id: ctx.activeTenant.id,
      employee_id: parsed.data.employeeId,
      title: parsed.data.title,
      document_type: parsed.data.documentType,
      reference_code: parsed.data.referenceCode || null,
      issued_at: parsed.data.issuedAt || null,
      expires_at: parsed.data.expiresAt || null,
      notes: parsed.data.notes || null,
      created_by: ctx.userId,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/app/employees/${parsed.data.employeeId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function deleteEmployeeDocumentMetadataAction(
  docId: string,
  employeeId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.EMPLOYEES_UPDATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("employee_documents_metadata")
      .delete()
      .eq("id", docId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/app/employees/${employeeId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
