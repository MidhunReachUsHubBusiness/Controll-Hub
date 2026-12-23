import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { EmployeesClient, type EmployeeListItem } from "@/components/employees/employees-client";

const ALLOWED_SORT_COLUMNS = new Set([
  "employee_number",
  "first_name",
  "joining_date",
  "status",
]);

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    dept?: string;
    title?: string;
    status?: string;
    type?: string;
    sort?: string;
    page?: string;
  }>;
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

  const sp = await searchParams;
  const pageSize = 15;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const sortCol = ALLOWED_SORT_COLUMNS.has(sp.sort ?? "")
    ? (sp.sort as string)
    : "employee_number";

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  let query = supabase
    .from("employees")
    .select(
      `
      id,
      employee_number,
      first_name,
      last_name,
      work_email,
      job_title,
      department_id,
      employment_type,
      status,
      joining_date,
      membership_id,
      departments:departments!employees_department_same_tenant_fkey (name)
    `,
      { count: "exact" }
    )
    .eq("tenant_id", tenantId);

  if (sp.dept) query = query.eq("department_id", sp.dept);
  if (sp.title) query = query.eq("job_title", sp.title);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.type) query = query.eq("employment_type", sp.type);
  if (sp.q && sp.q.trim().length > 0) {
    const term = sp.q.trim().replace(/[%_,]/g, "");
    query = query.or(
      `first_name.ilike.%${term}%,last_name.ilike.%${term}%,employee_number.ilike.%${term}%,work_email.ilike.%${term}%`
    );
  }

  const [employeesResult, departmentsResult, titlesResult] = await Promise.all([
    query.order(sortCol, { ascending: true }).range(from, to),
    supabase
      .from("departments")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .order("name"),
    supabase
      .from("employees")
      .select("job_title")
      .eq("tenant_id", tenantId)
      .not("job_title", "is", null),
  ]);

  if (employeesResult.error) {
    console.error("[EmployeesPage] employee query failed:", employeesResult.error.message);
    throw new Error("Could not load the employee directory. Please try again.");
  }
  if (departmentsResult.error || titlesResult.error) {
    const error = departmentsResult.error ?? titlesResult.error;
    console.error("[EmployeesPage] employee filters query failed:", error?.message);
    throw new Error("Could not load employee directory filters. Please try again.");
  }

  const { data: empRows, count } = employeesResult;
  const { data: deptRows } = departmentsResult;
  const { data: titleRows } = titlesResult;

  const employees: EmployeeListItem[] = (empRows ?? []).map((e) => ({
    id: e.id,
    employeeNumber: e.employee_number,
    fullName: `${e.first_name} ${e.last_name}`,
    workEmail: e.work_email,
    jobTitle: e.job_title,
    departmentId: e.department_id,
    departmentName: (e.departments as unknown as { name: string } | null)?.name ?? null,
    employmentType: e.employment_type,
    status: e.status,
    joiningDate: e.joining_date,
    hasAuthAccount: Boolean(e.membership_id),
  }));

  const jobTitles = Array.from(
    new Set(
      (titleRows ?? [])
        .map((r) => r.job_title)
        .filter((t): t is string => Boolean(t && t.trim()))
    )
  ).sort();

  return (
    <EmployeesClient
      employees={employees}
      totalCount={count ?? 0}
      page={page}
      pageSize={pageSize}
      departments={deptRows ?? []}
      jobTitles={jobTitles}
      canCreate={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_CREATE,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
      canUpdate={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_UPDATE,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
      canDeactivate={hasPermission(ctx.permissions, [
        PERMISSIONS.EMPLOYEES_DEACTIVATE,
        PERMISSIONS.EMPLOYEES_MANAGE,
      ])}
    />
  );
}
