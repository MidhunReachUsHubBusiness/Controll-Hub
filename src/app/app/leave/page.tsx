import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireActiveTenantContext } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { LeaveClient, type LeaveRequestItem } from "@/components/attendance/leave-client";

export default async function LeavePage() {
  const ctx = await requireActiveTenantContext();
  if (
    !hasPermission(ctx.permissions, [
      PERMISSIONS.LEAVE_READ,
      PERMISSIONS.LEAVE_APPROVE,
      PERMISSIONS.LEAVE_SELF,
    ])
  ) {
    redirect("/app/dashboard?error=forbidden");
  }

  const supabase = await createClient();
  const tenantId = ctx.activeTenant.id;

  const [{ data: myEmp }, { data: leaveTypes }, { data: reqRows }] = await Promise.all([
    supabase
      .from("employees")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("membership_id", ctx.membershipId)
      .maybeSingle(),
    supabase
      .from("leave_types")
      .select("id, name, annual_allowance_days")
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("leave_requests")
      .select("*, employees:employee_id(first_name, last_name), leave_types:leave_type_id(name)")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const requests: LeaveRequestItem[] = (reqRows ?? []).map((r) => {
    const emp = r.employees as unknown as { first_name: string; last_name: string } | null;
    const lt = r.leave_types as unknown as { name: string } | null;
    return {
      id: r.id,
      employeeName: emp ? `${emp.first_name} ${emp.last_name}` : "Employee",
      leaveTypeName: lt?.name ?? "Leave",
      startDate: r.start_date,
      endDate: r.end_date,
      totalDays: Number(r.total_days),
      reason: r.reason,
      status: r.status,
    };
  });

  return (
    <LeaveClient
      requests={requests}
      leaveTypes={leaveTypes ?? []}
      canApprove={hasPermission(ctx.permissions, PERMISSIONS.LEAVE_APPROVE)}
      hasEmployeeProfile={Boolean(myEmp)}
    />
  );
}
