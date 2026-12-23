import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { redactSensitiveEmployeeFields } from "@/lib/employees/hierarchy";
import type { Employee } from "@/types/phase2";
import { EmployeeDetailClient } from "@/components/employees/employee-detail-client";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireActiveTenantContext();
  const canViewAll = hasPermission(ctx.permissions, [
    PERMISSIONS.EMPLOYEES_VIEW,
    PERMISSIONS.EMPLOYEES_READ,
    PERMISSIONS.EMPLOYEES_MANAGE,
  ]);
  const canViewSelf = hasPermission(ctx.permissions, [
    PERMISSIONS.EMPLOYEES_VIEW_SELF,
    PERMISSIONS.EMPLOYEES_UPDATE_OWN_PROFILE,
  ]);

  if (!canViewAll && !canViewSelf) {
    redirect("/app/dashboard?error=forbidden");
  }

  const { id } = await params;
  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [
    { data: emp, error: employeeError },
    { data: directReports },
    { data: documents },
    { data: activities },
    { data: allEmployees },
    { data: memberRows },
    { data: roles },
  ] = await Promise.all([
    supabase
      .from("employees")
      .select("*, departments:departments!employees_department_same_tenant_fkey(name)")
      .eq("id", id)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("employees")
      .select("id, first_name, last_name, job_title, status")
      .eq("tenant_id", tenantId)
      .eq("manager_employee_id", id)
      .order("first_name"),
    supabase
      .from("employee_documents_metadata")
      .select("id, title, document_type, reference_code, issued_at")
      .eq("tenant_id", tenantId)
      .eq("employee_id", id)
      .order("created_at", { ascending: false }),
    hasPermission(ctx.permissions, PERMISSIONS.AUDIT_READ)
      ? supabase
          .from("audit_logs")
          .select("id, action, actor_email, created_at")
          .eq("tenant_id", tenantId)
          .eq("target_type", "employee")
          .eq("target_id", id)
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
    supabase
      .from("employees")
      .select("id, first_name, last_name, job_title, membership_id")
      .eq("tenant_id", tenantId),
    supabase
      .from("tenant_memberships")
      .select("id, profiles:profiles!tenant_memberships_user_id_fkey(full_name, email)")
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
    supabase
      .from("roles")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .order("name"),
  ]);

  if (employeeError) {
    console.error("[EmployeeDetailPage] employee query failed:", employeeError.message);
    throw new Error("Could not load this employee record. Please try again.");
  }

  if (!emp) {
    notFound();
  }

  const isSelf = emp.membership_id === ctx.membershipId || emp.auth_user_id === ctx.userId;
  if (!canViewAll && !isSelf) {
    redirect("/app/employees?error=forbidden");
  }

  const canViewSensitive =
    isSelf ||
    hasPermission(ctx.permissions, [
      PERMISSIONS.EMPLOYEES_VIEW_SENSITIVE,
      PERMISSIONS.EMPLOYEES_MANAGE,
    ]);

  const managerRow = emp.manager_employee_id
    ? (allEmployees ?? []).find((e) => e.id === emp.manager_employee_id)
    : undefined;

  const linkedIds = new Set(
    (allEmployees ?? []).map((e) => e.membership_id).filter((m): m is string => Boolean(m))
  );

  const linkedMem = emp.membership_id
    ? (memberRows ?? []).find((m) => m.id === emp.membership_id)
    : undefined;
  const linkedAccountEmail = linkedMem
    ? ((linkedMem.profiles as unknown as { email: string } | null)?.email ?? null)
    : null;

  const unlinkedMemberships = (memberRows ?? [])
    .filter((m) => !linkedIds.has(m.id))
    .map((m) => {
      const p = m.profiles as unknown as { full_name: string | null; email: string } | null;
      return { id: m.id, label: p?.full_name ? `${p.full_name} (${p.email})` : p?.email ?? m.id };
    });

  return (
    <EmployeeDetailClient
      employee={redactSensitiveEmployeeFields(emp as unknown as Employee, canViewSensitive)}
      departmentName={(emp.departments as unknown as { name: string } | null)?.name ?? null}
      manager={
        managerRow
          ? {
              id: managerRow.id,
              name: `${managerRow.first_name} ${managerRow.last_name}`,
              title: managerRow.job_title,
            }
          : null
      }
      directReports={(directReports ?? []).map((dr) => ({
        id: dr.id,
        name: `${dr.first_name} ${dr.last_name}`,
        title: dr.job_title,
        status: dr.status,
      }))}
      linkedAccountEmail={linkedAccountEmail}
      unlinkedMemberships={unlinkedMemberships}
      roles={roles ?? []}
      documents={documents ?? []}
      activities={activities ?? []}
      canUpdate={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_UPDATE,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
      canViewSensitive={canViewSensitive}
      canInvite={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_INVITE,
        PERMISSIONS.USERS_INVITE,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
      isSelf={isSelf}
      canEditSelf={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_UPDATE_OWN_PROFILE,
        PERMISSIONS.EMPLOYEES_EDIT_SELF,
      ])}
    />
  );
}
