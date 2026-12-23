import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { DepartmentsClient, type DepartmentItem } from "@/components/departments/departments-client";

export default async function DepartmentsPage() {
  const ctx = await requireActiveTenantContext();

  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.DEPARTMENTS_READ,
      PERMISSIONS.DEPARTMENTS_MANAGE,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: deptRows }, { data: memberRows }] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name, code, description, manager_membership_id, status")
      .eq("tenant_id", tenantId)
      .order("name"),
    supabase
      .from("tenant_memberships")
      .select("id, department_id, status, profiles:profiles!tenant_memberships_user_id_fkey(full_name, email)")
      .eq("tenant_id", tenantId),
  ]);

  const memberMap = new Map<string, string>();
  const deptCounts = new Map<string, number>();
  const activeMembers: { membershipId: string; label: string }[] = [];

  for (const m of memberRows ?? []) {
    const profile = m.profiles as unknown as { full_name: string | null; email: string } | null;
    const label = profile?.full_name ? `${profile.full_name} (${profile.email})` : profile?.email ?? "Member";
    memberMap.set(m.id, profile?.full_name || profile?.email || "Member");

    if (m.status === "active") {
      activeMembers.push({ membershipId: m.id, label });
    }
    if (m.department_id) {
      deptCounts.set(m.department_id, (deptCounts.get(m.department_id) ?? 0) + 1);
    }
  }

  const departments: DepartmentItem[] = (deptRows ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    description: d.description,
    managerMembershipId: d.manager_membership_id,
    managerName: d.manager_membership_id ? memberMap.get(d.manager_membership_id) ?? null : null,
    status: d.status as "active" | "inactive",
    memberCount: deptCounts.get(d.id) ?? 0,
  }));

  return (
    <DepartmentsClient
      departments={departments}
      activeMembers={activeMembers}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.DEPARTMENTS_MANAGE)}
    />
  );
}
