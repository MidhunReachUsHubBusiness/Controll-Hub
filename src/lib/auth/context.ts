import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { PlatformAdmin, Profile, Role, Tenant, TenantStatus } from "@/types/database";
import { ACTIVE_TENANT_COOKIE } from "./constants";
import { AuthorizationError, getPrimaryRoleKey, hasPermission } from "./rbac";

export interface TenantMembershipSummary {
  membershipId: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantStatus: TenantStatus;
  departmentId: string | null;
  jobTitle: string | null;
  status: string;
}

export interface ActiveTenantContext {
  userId: string;
  email: string;
  profile: Profile;
  platformAdmin: PlatformAdmin | null;
  activeTenant: Tenant;
  membershipId: string;
  departmentId: string | null;
  roles: Pick<Role, "id" | "key" | "name" | "is_system">[];
  roleKeys: string[];
  primaryRoleKey: string;
  permissions: string[];
  availableTenants: TenantMembershipSummary[];
}

export interface AuthSession {
  userId: string;
  email: string;
  profile: Profile;
  platformAdmin: PlatformAdmin | null;
}

export async function getAuthSession(): Promise<AuthSession | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // Missing/expired credentials mean the visitor is signed out. Other auth
  // failures (for example a network or Supabase outage) must not masquerade
  // as an ordinary signed-out session.
  if (error) {
    if (error.status === 400 || error.status === 401 || error.name === "AuthSessionMissingError") {
      return null;
    }
    throw new Error(`Could not verify the current session: ${error.message}`);
  }
  if (!user) {
    return null;
  }

  const [profileResult, platformAdminResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("platform_admins")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle(),
  ]);
  if (profileResult.error) {
    throw new Error(`Could not load your profile: ${profileResult.error.message}`);
  }
  if (platformAdminResult.error) {
    throw new Error(`Could not verify platform access: ${platformAdminResult.error.message}`);
  }

  let resolvedRow = profileResult.data as Profile | null;

  if (!resolvedRow) {
    // Recover missing profile row idempotently for existing auth users
    const { data: ensuredProfile, error: ensureError } = await supabase.rpc("ensure_current_user_profile");
    if (ensuredProfile) {
      resolvedRow = ensuredProfile as Profile;
    } else {
      const fallbackName =
        (user.user_metadata?.full_name as string | undefined)?.trim() ||
        user.email?.split("@")[0] ||
        null;
      const { data: upsertedProfile, error: upsertError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            email: user.email ?? "",
            full_name: fallbackName,
          },
          { onConflict: "id" }
        )
        .select("*")
        .maybeSingle();
      if (upsertError) {
        throw new Error(`Could not create your profile: ${upsertError.message}`);
      }
      resolvedRow = (upsertedProfile as Profile | null) ?? null;
    }
    if (!resolvedRow && ensureError) {
      throw new Error(`Could not recover your profile: ${ensureError.message}`);
    }
    if (!resolvedRow) {
      throw new Error("Your profile could not be loaded or created.");
    }
  }

  const resolvedProfile: Profile = resolvedRow ?? {
    id: user.id,
    email: user.email ?? "",
    full_name: (user.user_metadata?.full_name as string | undefined) ?? null,
    avatar_url: null,
    job_title: null,
    phone: null,
    is_active: true,
    created_at: user.created_at,
    updated_at: user.created_at,
  };

  return {
    userId: user.id,
    email: resolvedProfile.email,
    profile: resolvedProfile,
    platformAdmin: (platformAdminResult.data as PlatformAdmin | null) ?? null,
  };
}

export async function requireAuthSession(): Promise<AuthSession> {
  const session = await getAuthSession();
  if (!session) {
    redirect("/auth/sign-in");
  }
  return session;
}

export async function requirePlatformAdmin(): Promise<AuthSession & { platformAdmin: PlatformAdmin }> {
  const session = await requireAuthSession();
  if (!session.platformAdmin || !session.platformAdmin.is_active) {
    redirect("/app/dashboard?error=platform_access_denied");
  }
  return session as AuthSession & { platformAdmin: PlatformAdmin };
}

export async function getActiveTenantContext(): Promise<ActiveTenantContext | null> {
  const session = await getAuthSession();
  if (!session) return null;

  const supabase = await createClient();

  const { data: memberships, error: memError } = await supabase
    .from("tenant_memberships")
    .select("id, tenant_id, department_id, job_title, status")
    .eq("user_id", session.userId)
    .eq("status", "active");

  if (memError) {
    console.error("[getActiveTenantContext] memberships query failed:", memError.message);
    throw new Error(`Could not load workspace memberships: ${memError.message}`);
  }

  if (!memberships || memberships.length === 0) {
    return null;
  }

  const tenantIds = Array.from(new Set(memberships.map((m) => m.tenant_id)));
  const { data: tenantRows, error: tenantsError } = await supabase
    .from("tenants")
    .select(
      "id, name, slug, legal_name, industry, business_email, country, timezone, website, company_size, status, created_by, created_at, updated_at"
    )
    .in("id", tenantIds)
    .eq("status", "active");

  if (tenantsError) {
    console.error("[getActiveTenantContext] tenants query failed:", tenantsError.message);
    throw new Error(`Could not load workspace details: ${tenantsError.message}`);
  }

  const tenantMap = new Map((tenantRows ?? []).map((t) => [t.id, t as Tenant]));

  const activeRows = memberships
    .map((m) => ({
      ...m,
      tenant: tenantMap.get(m.tenant_id) ?? null,
    }))
    .filter((m): m is typeof m & { tenant: Tenant } => m.tenant !== null);

  if (activeRows.length === 0) {
    return null;
  }

  const cookieStore = await cookies();
  const requestedTenantId = cookieStore.get(ACTIVE_TENANT_COOKIE)?.value;

  // Validate requested tenant ID against actual active memberships
  const selectedRow =
    activeRows.find((m) => m.tenant_id === requestedTenantId) ?? activeRows[0];

  const activeTenant = selectedRow.tenant;

  const { data: membershipRoleRows, error: membershipRolesError } = await supabase
    .from("membership_roles")
    .select("role_id")
    .eq("membership_id", selectedRow.id)
    .eq("tenant_id", activeTenant.id);

  if (membershipRolesError) {
    console.error("[getActiveTenantContext] role assignment query failed:", membershipRolesError.message);
    throw new Error("Workspace role assignments could not be loaded.");
  }

  const roleIds = [...new Set((membershipRoleRows ?? []).map((row) => row.role_id))];
  const [{ data: roleRows, error: rolesError }, { data: rolePermissionRows, error: rolePermissionsError }] =
    roleIds.length > 0
      ? await Promise.all([
          supabase
            .from("roles")
            .select("id, key, name, is_system, is_active")
            .eq("tenant_id", activeTenant.id)
            .in("id", roleIds),
          supabase
            .from("role_permissions")
            .select("role_id, permission_id")
            .eq("tenant_id", activeTenant.id)
            .in("role_id", roleIds),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];

  if (rolesError || rolePermissionsError) {
    const error = rolesError ?? rolePermissionsError;
    console.error("[getActiveTenantContext] role permission query failed:", error?.message);
    throw new Error("Workspace roles and permissions could not be loaded.");
  }

  const activeRoleRows = (roleRows ?? []).filter((role) => role.is_active);
  const roles: Pick<Role, "id" | "key" | "name" | "is_system">[] = activeRoleRows.map((role) => ({
    id: role.id,
    key: role.key,
    name: role.name,
    is_system: role.is_system,
  }));
  const activeRoleIds = new Set(activeRoleRows.map((role) => role.id));
  const permissionIds = [
    ...new Set(
      (rolePermissionRows ?? [])
        .filter((row) => activeRoleIds.has(row.role_id))
        .map((row) => row.permission_id)
    ),
  ];

  const { data: permissionRows, error: permissionsError } =
    permissionIds.length > 0
      ? await supabase
          .from("permissions")
          .select("id, key")
          .eq("scope", "tenant")
          .in("id", permissionIds)
      : { data: [], error: null };

  if (permissionsError) {
    console.error("[getActiveTenantContext] permission catalog query failed:", permissionsError.message);
    throw new Error("Workspace permissions could not be loaded.");
  }

  const permissionSet = new Set((permissionRows ?? []).map((permission) => permission.key));

  const roleKeys = roles.map((r) => r.key);
  const availableTenants: TenantMembershipSummary[] = activeRows.map((m) => {
    const t = m.tenant;
    return {
      membershipId: m.id,
      tenantId: t.id,
      tenantName: t.name,
      tenantSlug: t.slug,
      tenantStatus: t.status,
      departmentId: m.department_id,
      jobTitle: m.job_title,
      status: m.status,
    };
  });

  return {
    userId: session.userId,
    email: session.email,
    profile: session.profile,
    platformAdmin: session.platformAdmin,
    activeTenant,
    membershipId: selectedRow.id,
    departmentId: selectedRow.department_id,
    roles,
    roleKeys,
    primaryRoleKey: getPrimaryRoleKey(roleKeys),
    permissions: Array.from(permissionSet),
    availableTenants,
  };
}

export async function requireActiveTenantContext(): Promise<ActiveTenantContext> {
  const session = await requireAuthSession();
  const context = await getActiveTenantContext();

  if (!context) {
    if (session.platformAdmin?.is_active) {
      redirect("/platform/dashboard");
    }
    redirect("/onboarding/company");
  }

  return context;
}

export async function requireTenantPermission(
  required: string | readonly string[]
): Promise<ActiveTenantContext> {
  const context = await requireActiveTenantContext();
  if (!hasPermission(context.permissions, required)) {
    throw new AuthorizationError();
  }
  return context;
}
