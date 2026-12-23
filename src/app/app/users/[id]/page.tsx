import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS, SYSTEM_ROLE_KEYS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { UserDetailClient } from "@/components/users/user-detail-client";

export default async function UserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  if (!hasPermission(ctx.permissions, PERMISSIONS.USERS_MANAGE)) {
    redirect("/app/users?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: memberRow }, { data: roles }, { data: departments }] = await Promise.all([
    supabase
      .from("tenant_memberships")
      .select(
        `
        id,
        job_title,
        status,
        department_id,
        joined_at,
        profiles:profiles!tenant_memberships_user_id_fkey(full_name, email),
        membership_roles (role_id)
      `
      )
      .eq("id", id)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("roles")
      .select("id, key, name, description")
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

  if (!memberRow) {
    notFound();
  }

  const profile = memberRow.profiles as unknown as {
    full_name: string | null;
    email: string;
  } | null;

  const roleIds = ((memberRow.membership_roles ?? []) as unknown as { role_id: string }[]).map(
    (r) => r.role_id
  );

  return (
    <UserDetailClient
      member={{
        id: memberRow.id,
        fullName: profile?.full_name ?? null,
        email: profile?.email ?? "",
        jobTitle: memberRow.job_title,
        status: memberRow.status as "active" | "inactive" | "suspended",
        departmentId: memberRow.department_id,
        joinedAt: memberRow.joined_at,
        roleIds,
      }}
      roles={roles ?? []}
      departments={departments ?? []}
      actorIsOwner={ctx.roleKeys.includes(SYSTEM_ROLE_KEYS.COMPANY_OWNER)}
    />
  );
}
