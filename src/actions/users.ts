"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS, SYSTEM_ROLE_KEYS } from "@/lib/auth/constants";
import { assertNotRemovingLastOwner, canAssignRoleKey } from "@/lib/auth/rbac";
import { logAuditEvent } from "@/lib/audit/logger";
import { getPublicEnv } from "@/lib/env";
import {
  inviteUserSchema,
  updateMembershipSchema,
  type InviteUserInput,
  type UpdateMembershipInput,
} from "@/lib/validations/users";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function inviteUserAction(
  input: InviteUserInput
): Promise<ActionResult<{ emailSent: boolean; note: string }>> {
  const parsed = inviteUserSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid invitation input." };
  }

  try {
    const ctx = await requireTenantPermission([PERMISSIONS.USERS_INVITE, PERMISSIONS.USERS_MANAGE]);
    const supabase = await createClient();
    const normalizedEmail = parsed.data.email.toLowerCase();

    // Verify role belongs to active tenant
    const { data: role } = await supabase
      .from("roles")
      .select("id, key, name")
      .eq("id", parsed.data.roleId)
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("is_active", true)
      .maybeSingle();

    if (!role) {
      return { success: false, error: "Selected role does not exist in this company." };
    }

    if (!canAssignRoleKey(ctx.roleKeys, role.key)) {
      return {
        success: false,
        error: "Only a Company Owner can invite another Company Owner.",
      };
    }

    // Verify department belongs to active tenant if provided
    const departmentId = parsed.data.departmentId || null;
    if (departmentId) {
      const { data: dept } = await supabase
        .from("departments")
        .select("id")
        .eq("id", departmentId)
        .eq("tenant_id", ctx.activeTenant.id)
        .eq("status", "active")
        .maybeSingle();
      if (!dept) {
        return { success: false, error: "Selected department is invalid or inactive." };
      }
    }

    // Check if user is already a member of this tenant
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", normalizedEmail)
      .maybeSingle();

    if (existingProfile) {
      const { data: existingMember } = await supabase
        .from("tenant_memberships")
        .select("id, status")
        .eq("tenant_id", ctx.activeTenant.id)
        .eq("user_id", existingProfile.id)
        .maybeSingle();

      if (existingMember) {
        return {
          success: false,
          error: "This user is already a member of this company workspace.",
        };
      }
    }

    // Existing ControlHub accounts only need a tenant invitation. Sending a
    // new Auth invitation requires the server-only service-role key.
    let emailSent = false;
    let note = `${normalizedEmail} already has a ControlHub account. Pending workspace invitation recorded; they will join automatically when they sign in.`;

    if (!existingProfile) {
      if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
        return {
          success: false,
          error:
            "Email invitations are not configured on this server. Ask your administrator to add SUPABASE_SERVICE_ROLE_KEY to the server environment and restart the app.",
        };
      }

      const adminClient = createAdminClient();
      const { NEXT_PUBLIC_APP_URL } = getPublicEnv();
      const { error: inviteAuthError } = await adminClient.auth.admin.inviteUserByEmail(
        normalizedEmail,
        {
          redirectTo: `${NEXT_PUBLIC_APP_URL}/auth/callback?next=/app/dashboard`,
          data: {
            invited_tenant_id: ctx.activeTenant.id,
            invited_tenant_name: ctx.activeTenant.name,
          },
        }
      );

      if (!inviteAuthError) {
        emailSent = true;
        note = `Invitation email sent to ${normalizedEmail}.`;
      } else {
        const msg = inviteAuthError.message.toLowerCase();
        if (!(msg.includes("already") && msg.includes("registered"))) {
          return {
            success: false,
            error: `Supabase Auth could not send invitation: ${inviteAuthError.message}`,
          };
        }
      }
    }

    const { data: invitation, error: insertError } = await supabase
      .from("invitations")
      .insert({
        tenant_id: ctx.activeTenant.id,
        email: normalizedEmail,
        role_id: role.id,
        department_id: departmentId,
        invited_by: ctx.userId,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertError) {
      return { success: false, error: insertError.message };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "user.invited",
      targetType: "invitation",
      targetId: invitation.id,
      metadata: {
        invitedEmail: normalizedEmail,
        roleKey: role.key,
        emailSent,
      },
    });

    revalidatePath("/app/users");
    return { success: true, data: { emailSent, note } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function revokeInvitationAction(invitationId: string): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([PERMISSIONS.USERS_INVITE, PERMISSIONS.USERS_MANAGE]);
    const supabase = await createClient();

    const { data: inv, error } = await supabase
      .from("invitations")
      .update({ status: "revoked" })
      .eq("id", invitationId)
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("status", "pending")
      .select("id, email")
      .maybeSingle();

    if (error || !inv) {
      return { success: false, error: error?.message ?? "Pending invitation not found." };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "invitation.revoked",
      targetType: "invitation",
      targetId: inv.id,
      metadata: { email: inv.email },
    });

    revalidatePath("/app/users");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateMembershipAction(
  input: UpdateMembershipInput
): Promise<ActionResult> {
  const parsed = updateMembershipSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid membership update." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.USERS_MANAGE);
    const supabase = await createClient();

    // Load target membership scoped to active tenant
    const { data: targetMembership } = await supabase
      .from("tenant_memberships")
      .select("id, user_id, status, department_id")
      .eq("id", parsed.data.membershipId)
      .eq("tenant_id", ctx.activeTenant.id)
      .maybeSingle();

    if (!targetMembership) {
      return { success: false, error: "Member not found in this workspace." };
    }

    // Validate all requested roles belong to active tenant
    const { data: requestedRoles } = await supabase
      .from("roles")
      .select("id, key, name")
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("is_active", true)
      .in("id", parsed.data.roleIds);

    if (!requestedRoles || requestedRoles.length !== parsed.data.roleIds.length) {
      return { success: false, error: "One or more selected roles are invalid for this company." };
    }

    // Load current roles of target member
    const { data: currentRoleRows } = await supabase
      .from("membership_roles")
      .select("role_id, roles:roles!membership_roles_role_same_tenant_fkey(key)")
      .eq("membership_id", targetMembership.id)
      .eq("tenant_id", ctx.activeTenant.id);

    const currentRoleKeys = (currentRoleRows ?? [])
      .map((r) => (r.roles as unknown as { key: string } | null)?.key)
      .filter((k): k is string => Boolean(k));

    const nextRoleKeys = requestedRoles.map((r) => r.key);
    const targetCurrentlyIsOwner = currentRoleKeys.includes(SYSTEM_ROLE_KEYS.COMPANY_OWNER);
    const nextStatus = parsed.data.status ?? targetMembership.status;
    const targetWillRemainOwner =
      nextStatus === "active" && nextRoleKeys.includes(SYSTEM_ROLE_KEYS.COMPANY_OWNER);

    // Prevent non-owners from granting/removing Company Owner role
    const ownerRoleChanged =
      targetCurrentlyIsOwner !== nextRoleKeys.includes(SYSTEM_ROLE_KEYS.COMPANY_OWNER);
    if (ownerRoleChanged && !canAssignRoleKey(ctx.roleKeys, SYSTEM_ROLE_KEYS.COMPANY_OWNER)) {
      return {
        success: false,
        error: "Only a Company Owner can assign or remove the Company Owner role.",
      };
    }

    // Last active owner protection
    if (targetCurrentlyIsOwner && !targetWillRemainOwner) {
      const { data: ownerCount } = await supabase.rpc("count_active_company_owners", {
        p_tenant_id: ctx.activeTenant.id,
      });
      assertNotRemovingLastOwner({
        targetCurrentlyIsOwner,
        targetWillRemainOwner,
        activeOwnerCount: typeof ownerCount === "number" ? ownerCount : 1,
      });
    }

    // Validate department belongs to active tenant if set
    if (parsed.data.departmentId) {
      const { data: dept } = await supabase
        .from("departments")
        .select("id")
        .eq("id", parsed.data.departmentId)
        .eq("tenant_id", ctx.activeTenant.id)
        .maybeSingle();
      if (!dept) {
        return { success: false, error: "Selected department does not belong to this company." };
      }
    }

    // Update membership fields
    const { error: updateErr } = await supabase
      .from("tenant_memberships")
      .update({
        department_id:
          parsed.data.departmentId === undefined
            ? targetMembership.department_id
            : parsed.data.departmentId,
        job_title: parsed.data.jobTitle,
        status: nextStatus,
      })
      .eq("id", targetMembership.id)
      .eq("tenant_id", ctx.activeTenant.id);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    // Sync membership roles safely: insert new ones first, then delete removed ones
    // (doing insert before delete avoids tripping the last-owner delete trigger when keeping owner)
    const currentRoleIds = new Set((currentRoleRows ?? []).map((r) => r.role_id));
    const nextRoleIdSet = new Set(parsed.data.roleIds);

    const toInsert = parsed.data.roleIds.filter((id) => !currentRoleIds.has(id));
    const toDelete = Array.from(currentRoleIds).filter((id) => !nextRoleIdSet.has(id));

    if (toInsert.length > 0) {
      const { error: insertRolesErr } = await supabase.from("membership_roles").insert(
        toInsert.map((roleId) => ({
          tenant_id: ctx.activeTenant.id,
          membership_id: targetMembership.id,
          role_id: roleId,
          assigned_by: ctx.userId,
        }))
      );
      if (insertRolesErr) {
        return { success: false, error: insertRolesErr.message };
      }
    }

    if (toDelete.length > 0) {
      const { error: deleteRolesErr } = await supabase
        .from("membership_roles")
        .delete()
        .eq("tenant_id", ctx.activeTenant.id)
        .eq("membership_id", targetMembership.id)
        .in("role_id", toDelete);
      if (deleteRolesErr) {
        return { success: false, error: deleteRolesErr.message };
      }
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "membership.updated",
      targetType: "tenant_membership",
      targetId: targetMembership.id,
      metadata: {
        status: nextStatus,
        departmentId: parsed.data.departmentId ?? null,
        roleKeys: nextRoleKeys,
      },
    });

    revalidatePath("/app/users");
    revalidatePath(`/app/users/${targetMembership.id}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
