import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import {
  UsersClient,
  type InvitationListItem,
  type MemberListItem,
} from "@/components/users/users-client";

export default async function UsersPage() {
  const ctx = await requireActiveTenantContext();

  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.USERS_READ,
      PERMISSIONS.USERS_MANAGE,
      PERMISSIONS.USERS_INVITE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: memberRows }, { data: invRows }, { data: roleRows }, { data: deptRows }] =
    await Promise.all([
      supabase
        .from("tenant_memberships")
        .select(
          `
          id,
          user_id,
          job_title,
          status,
          joined_at,
          profiles:profiles!tenant_memberships_user_id_fkey (full_name, email),
          departments:departments!tenant_memberships_department_same_tenant_fkey (name),
          membership_roles (
            roles:roles!membership_roles_role_same_tenant_fkey (id, key, name)
          )
        `
        )
        .eq("tenant_id", tenantId)
        .order("joined_at", { ascending: false }),
      supabase
        .from("invitations")
        .select(
          `
          id,
          email,
          status,
          expires_at,
          created_at,
          roles:roles!invitations_role_same_tenant_fkey (name),
          departments:departments!invitations_department_same_tenant_fkey (name)
        `
        )
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false }),
      supabase
        .from("roles")
        .select("id, key, name")
        .eq("tenant_id", tenantId)
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("departments")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .eq("status", "active")
        .order("name"),
    ]);

  const members: MemberListItem[] = (memberRows ?? []).map((row) => {
    const profile = row.profiles as unknown as { full_name: string | null; email: string } | null;
    const dept = row.departments as unknown as { name: string } | null;
    const mRoles = (row.membership_roles ?? []) as unknown as {
      roles: { id: string; key: string; name: string } | null;
    }[];

    return {
      id: row.id,
      userId: row.user_id,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? "",
      jobTitle: row.job_title,
      status: row.status,
      departmentName: dept?.name ?? null,
      roles: mRoles.map((mr) => mr.roles).filter((r): r is { id: string; key: string; name: string } => Boolean(r)),
      joinedAt: row.joined_at,
    };
  });

  const invitations: InvitationListItem[] = (invRows ?? []).map((row) => {
    const role = row.roles as unknown as { name: string } | null;
    const dept = row.departments as unknown as { name: string } | null;
    return {
      id: row.id,
      email: row.email,
      status: row.status,
      roleName: role?.name ?? "Member",
      departmentName: dept?.name ?? null,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    };
  });

  return (
    <UsersClient
      members={members}
      invitations={invitations}
      roles={roleRows ?? []}
      departments={deptRows ?? []}
      canInvite={hasPermission(ctx.permissions, [PERMISSIONS.USERS_INVITE, PERMISSIONS.USERS_MANAGE])}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.USERS_MANAGE)}
    />
  );
}
