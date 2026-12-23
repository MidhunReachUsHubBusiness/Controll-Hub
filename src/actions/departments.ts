"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { logAuditEvent } from "@/lib/audit/logger";
import { departmentSchema, type DepartmentInput } from "@/lib/validations/departments";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createDepartmentAction(
  input: DepartmentInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = departmentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid department data." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.DEPARTMENTS_MANAGE);
    const supabase = await createClient();

    const managerId = parsed.data.managerMembershipId || null;
    if (managerId) {
      const { data: mgr } = await supabase
        .from("tenant_memberships")
        .select("id")
        .eq("id", managerId)
        .eq("tenant_id", ctx.activeTenant.id)
        .eq("status", "active")
        .maybeSingle();

      if (!mgr) {
        return {
          success: false,
          error: "Department manager must be an active member of this company.",
        };
      }
    }

    const { data, error } = await supabase
      .from("departments")
      .insert({
        tenant_id: ctx.activeTenant.id,
        name: parsed.data.name,
        code: parsed.data.code || null,
        description: parsed.data.description || null,
        manager_membership_id: managerId,
        status: parsed.data.status,
      })
      .select("id")
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "department.created",
      targetType: "department",
      targetId: data.id,
      metadata: { name: parsed.data.name, code: parsed.data.code || null },
    });

    revalidatePath("/app/departments");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateDepartmentAction(
  departmentId: string,
  input: DepartmentInput
): Promise<ActionResult> {
  const parsed = departmentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid department data." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.DEPARTMENTS_MANAGE);
    const supabase = await createClient();

    const managerId = parsed.data.managerMembershipId || null;
    if (managerId) {
      const { data: mgr } = await supabase
        .from("tenant_memberships")
        .select("id")
        .eq("id", managerId)
        .eq("tenant_id", ctx.activeTenant.id)
        .eq("status", "active")
        .maybeSingle();

      if (!mgr) {
        return {
          success: false,
          error: "Department manager must be an active member of this company.",
        };
      }
    }

    const { error } = await supabase
      .from("departments")
      .update({
        name: parsed.data.name,
        code: parsed.data.code || null,
        description: parsed.data.description || null,
        manager_membership_id: managerId,
        status: parsed.data.status,
      })
      .eq("id", departmentId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) {
      return { success: false, error: error.message };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "department.updated",
      targetType: "department",
      targetId: departmentId,
      metadata: { name: parsed.data.name, status: parsed.data.status },
    });

    revalidatePath("/app/departments");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function toggleDepartmentStatusAction(
  departmentId: string,
  status: "active" | "inactive"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.DEPARTMENTS_MANAGE);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("departments")
      .update({ status })
      .eq("id", departmentId)
      .eq("tenant_id", ctx.activeTenant.id)
      .select("id, name")
      .maybeSingle();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Department not found." };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "department.status_changed",
      targetType: "department",
      targetId: departmentId,
      metadata: { name: data.name, status },
    });

    revalidatePath("/app/departments");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
