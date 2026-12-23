import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import type { Permission } from "@/types/database";
import { RolesClient, type RoleWithPermissions } from "@/components/roles/roles-client";

export default async function RolesPage() {
  const ctx = await requireActiveTenantContext();

  if (!hasPermission(ctx.permissions, [PERMISSIONS.ROLES_READ, PERMISSIONS.ROLES_MANAGE])) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: roleRows }, { data: permRows }] = await Promise.all([
    supabase
      .from("roles")
      .select(
        `
        id,
        key,
        name,
        description,
        is_system,
        role_permissions (permission_id)
      `
      )
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .order("is_system", { ascending: false })
      .order("name"),
    supabase.from("permissions").select("*").eq("scope", "tenant").order("category").order("name"),
  ]);

  const roles: RoleWithPermissions[] = (roleRows ?? []).map((r) => ({
    id: r.id,
    key: r.key,
    name: r.name,
    description: r.description,
    isSystem: r.is_system,
    permissionIds: (
      (r.role_permissions ?? []) as unknown as { permission_id: string }[]
    ).map((rp) => rp.permission_id),
  }));

  return (
    <RolesClient
      roles={roles}
      permissions={(permRows ?? []) as Permission[]}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.ROLES_MANAGE)}
    />
  );
}
