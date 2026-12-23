import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { redactSensitiveEmployeeFields } from "@/lib/employees/hierarchy";
import type { Employee } from "@/types/phase2";
import { EmployeeForm } from "@/components/employees/employee-form";

export default async function EditEmployeePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.EMPLOYEES_UPDATE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ])
  ) {
    redirect("/app/employees?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: emp }, { data: departments }, { data: managers }] = await Promise.all([
    supabase
      .from("employees")
      .select("*")
      .eq("id", id)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("departments")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("name"),
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_number")
      .eq("tenant_id", tenantId)
      .order("first_name"),
  ]);

  if (!emp) {
    notFound();
  }

  const canViewSensitive = hasPermission(ctx.permissions, [
    PERMISSIONS.EMPLOYEES_VIEW_SENSITIVE,
    PERMISSIONS.EMPLOYEES_MANAGE,
  ]);

  return (
    <EmployeeForm
      mode="edit"
      employee={redactSensitiveEmployeeFields(emp as Employee, canViewSensitive)}
      departments={departments ?? []}
      managers={(managers ?? []).map((m) => ({
        id: m.id,
        name: `${m.first_name} ${m.last_name} (${m.employee_number})`,
      }))}
      unlinkedMemberships={[]}
      canViewSensitive={canViewSensitive}
      canManageDepartment={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
      canCreateDepartment={hasPermission(ctx.permissions, PERMISSIONS.DEPARTMENTS_MANAGE)}
      canManageReporting={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_MANAGE_REPORTING,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
    />
  );
}
