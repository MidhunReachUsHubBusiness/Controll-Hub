import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { getWorkDateInTimeZone } from "@/lib/utils";
import { AttendanceClient, type AttendanceListItem } from "@/components/attendance/attendance-client";

export default async function AttendancePage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.ATTENDANCE_READ,
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.ATTENDANCE_SELF,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: myEmp }, { data: settings }, { data: rows }] = await Promise.all([
    supabase
      .from("employees")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("membership_id", ctx.membershipId)
      .maybeSingle(),
    supabase
      .from("tenant_settings")
      .select("default_timezone")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select("*, employees:employee_id(first_name, last_name)")
      .eq("tenant_id", tenantId)
      .order("work_date", { ascending: false })
      .limit(60),
  ]);

  const timeZone = settings?.default_timezone ?? ctx.activeTenant.timezone ?? "UTC";
  const todayWorkDate = getWorkDateInTimeZone(timeZone);

  const todayRow = myEmp
    ? (rows ?? []).find((r) => r.employee_id === myEmp.id && r.work_date === todayWorkDate)
    : undefined;

  const records: AttendanceListItem[] = (rows ?? []).map((r) => {
    const emp = r.employees as unknown as { first_name: string; last_name: string } | null;
    return {
      id: r.id,
      employeeName: emp ? `${emp.first_name} ${emp.last_name}` : "Employee",
      workDate: r.work_date,
      checkInAt: r.check_in_at,
      checkOutAt: r.check_out_at,
      workedMinutes: r.worked_minutes,
      status: r.status,
    };
  });

  return (
    <AttendanceClient
      records={records}
      todayRecord={
        todayRow
          ? {
              id: todayRow.id,
              checkInAt: todayRow.check_in_at,
              checkOutAt: todayRow.check_out_at,
            }
          : null
      }
      timeZone={timeZone}
      hasEmployeeProfile={Boolean(myEmp)}
    />
  );
}
