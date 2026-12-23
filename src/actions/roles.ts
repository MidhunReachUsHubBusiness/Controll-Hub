"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS, SYSTEM_ROLE_KEYS } from "@/lib/auth/constants";
import { logAuditEvent } from "@/lib/audit/logger";
import {
  createRoleSchema,
  updateRolePermissionsSchema,
  type CreateRoleInput,
  type UpdateRolePermissionsInput,
} from "@/lib/validations/roles";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createRoleAction(
  input: CreateRoleInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = createRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid role input." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.ROLES_MANAGE);
    const supabase = await createClient();

    // Prevent reserved platform-like keys
    if (["super_admin", "platform_support", "platform_admin"].includes(parsed.data.key)) {
      return { success: false, error: "This role key is reserved for platform administration." };
    }

    // Validate all permission IDs exist in tenant-scoped permissions catalog
    const { data: validPerms } = await supabase
      .from("permissions")
      .select("id")
      .eq("scope", "tenant")
      .in("id", parsed.data.permissionIds);

    if (!validPerms || validPerms.length !== parsed.data.permissionIds.length) {
      return { success: false, error: "One or more selected permissions are invalid." };
    }

    const { data: role, error: roleError } = await supabase
      .from("roles")
      .insert({
        tenant_id: ctx.activeTenant.id,
        name: parsed.data.name,
        key: parsed.data.key,
        description: parsed.data.description || null,
        is_system: false,
      })
      .select("id")
      .single();

    if (roleError || !role) {
      return { success: false, error: roleError?.message ?? "Failed to create role." };
    }

    const { error: permError } = await supabase.from("role_permissions").insert(
      parsed.data.permissionIds.map((permissionId) => ({
        tenant_id: ctx.activeTenant.id,
        role_id: role.id,
        permission_id: permissionId,
      }))
    );

    if (permError) {
      return { success: false, error: permError.message };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "role.created",
      targetType: "role",
      targetId: role.id,
      metadata: {
        name: parsed.data.name,
        key: parsed.data.key,
        permissionCount: parsed.data.permissionIds.length,
      },
    });

    revalidatePath("/app/roles");
    return { success: true, data: { id: role.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateRolePermissionsAction(
  input: UpdateRolePermissionsInput
): Promise<ActionResult> {
  const parsed = updateRolePermissionsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid role update." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.ROLES_MANAGE);
    const supabase = await createClient();

    const { data: role } = await supabase
      .from("roles")
      .select("id, key, name, is_system")
      .eq("id", parsed.data.roleId)
      .eq("tenant_id", ctx.activeTenant.id)
      .maybeSingle();

    if (!role) {
      return { success: false, error: "Role not found in this company." };
    }

    if (role.key === SYSTEM_ROLE_KEYS.COMPANY_OWNER) {
      return {
        success: false,
        error: "Company Owner permissions are locked to preserve full workspace recovery.",
      };
    }

    const { data: validPerms } = await supabase
      .from("permissions")
      .select("id")
      .eq("scope", "tenant")
      .in("id", parsed.data.permissionIds);

    if ((validPerms?.length ?? 0) !== parsed.data.permissionIds.length) {
      return { success: false, error: "Invalid permissions specified." };
    }

    if (parsed.data.name || parsed.data.description !== undefined) {
      await supabase
        .from("roles")
        .update({
          name: parsed.data.name ?? role.name,
          description: parsed.data.description || null,
        })
        .eq("id", role.id)
        .eq("tenant_id", ctx.activeTenant.id);
    }

    await supabase
      .from("role_permissions")
      .delete()
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("role_id", role.id);

    if (parsed.data.permissionIds.length > 0) {
      const { error: insertErr } = await supabase.from("role_permissions").insert(
        parsed.data.permissionIds.map((permissionId) => ({
          tenant_id: ctx.activeTenant.id,
          role_id: role.id,
          permission_id: permissionId,
        }))
      );
      if (insertErr) {
        return { success: false, error: insertErr.message };
      }
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "role.permissions_updated",
      targetType: "role",
      targetId: role.id,
      metadata: {
        roleKey: role.key,
        permissionCount: parsed.data.permissionIds.length,
      },
    });

    revalidatePath("/app/roles");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
