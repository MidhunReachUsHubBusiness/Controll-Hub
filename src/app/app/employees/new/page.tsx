import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { EmployeeForm } from "@/components/employees/employee-form";

export default async function NewEmployeePage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.EMPLOYEES_CREATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ])
  ) {
    redirect("/app/employees?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: departments }, { data: empRows }, { data: memberRows }] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("name"),
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_number, membership_id")
      .eq("tenant_id", tenantId)
      .order("first_name"),
    supabase
      .from("tenant_memberships")
      .select("id, profiles:profiles!tenant_memberships_user_id_fkey(full_name, email)")
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
  ]);

  const linkedIds = new Set(
    (empRows ?? []).map((e) => e.membership_id).filter((id): id is string => Boolean(id))
  );

  const unlinkedMemberships = (memberRows ?? [])
    .filter((m) => !linkedIds.has(m.id))
    .map((m) => {
      const p = m.profiles as unknown as { full_name: string | null; email: string } | null;
      return { id: m.id, label: p?.full_name ? `${p.full_name} (${p.email})` : p?.email ?? m.id };
    });

  const nextNum = `EMP-${((empRows?.length ?? 0) + 1).toString().padStart(3, "0")}`;

  return (
    <EmployeeForm
      mode="create"
      suggestedNumber={nextNum}
      departments={departments ?? []}
      managers={(empRows ?? []).map((e) => ({
        id: e.id,
        name: `${e.first_name} ${e.last_name} (${e.employee_number})`,
      }))}
      unlinkedMemberships={unlinkedMemberships}
      canViewSensitive={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_VIEW_SENSITIVE,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
      canManageDepartment={true}
      canCreateDepartment={hasPermission(ctx.permissions, PERMISSIONS.DEPARTMENTS_MANAGE)}
      canManageReporting={true}
    />
  );
}
