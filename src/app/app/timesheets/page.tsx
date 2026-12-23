import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import {
  TimesheetsClient,
  type TimeEntryItem,
  type TimesheetItem,
} from "@/components/attendance/timesheets-client";

export default async function TimesheetsPage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.TIMESHEETS_READ,
      PERMISSIONS.TIMESHEETS_MANAGE,
      PERMISSIONS.TIMESHEETS_SELF,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: myEmp }, { data: tsRows }, { data: entryRows }, { data: projects }] =
    await Promise.all([
      supabase
        .from("employees")
        .select("id")
        .eq("tenant_id", tenantId)
        .eq("membership_id", ctx.membershipId)
        .maybeSingle(),
      supabase
        .from("timesheets")
        .select("*, employees:employee_id(first_name, last_name)")
        .eq("tenant_id", tenantId)
        .order("week_start_date", { ascending: false })
        .limit(40),
      supabase
        .from("time_entries")
        .select("*, employees:employee_id(first_name, last_name), projects:project_id(name)")
        .eq("tenant_id", tenantId)
        .order("entry_date", { ascending: false })
        .limit(40),
      supabase.from("projects").select("id, name").eq("tenant_id", tenantId).order("name"),
    ]);

  const timesheets: TimesheetItem[] = (tsRows ?? []).map((t) => {
    const emp = t.employees as unknown as { first_name: string; last_name: string } | null;
    return {
      id: t.id,
      employeeName: emp ? `${emp.first_name} ${emp.last_name}` : "Employee",
      weekStartDate: t.week_start_date,
      status: t.status,
      totalMinutes: t.total_minutes,
      isOwn: Boolean(myEmp && t.employee_id === myEmp.id),
    };
  });

  const entries: TimeEntryItem[] = (entryRows ?? []).map((e) => {
    const emp = e.employees as unknown as { first_name: string; last_name: string } | null;
    const proj = e.projects as unknown as { name: string } | null;
    return {
      id: e.id,
      employeeName: emp ? `${emp.first_name} ${emp.last_name}` : "Employee",
      projectName: proj?.name ?? "Project",
      entryDate: e.entry_date,
      durationMinutes: e.duration_minutes,
      isBillable: e.is_billable,
      isManual: e.is_manual,
      description: e.description,
    };
  });

  return (
    <TimesheetsClient
      timesheets={timesheets}
      entries={entries}
      projects={projects ?? []}
      canManage={hasPermission(ctx.permissions, PERMISSIONS.TIMESHEETS_MANAGE)}
      hasEmployeeProfile={Boolean(myEmp)}
    />
  );
}
