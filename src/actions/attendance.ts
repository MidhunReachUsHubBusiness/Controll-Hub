"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { logAuditEvent } from "@/lib/audit/logger";
import {
  leaveRequestSchema,
  timeEntrySchema,
  validateCheckInAllowed,
  validateCheckOutAllowed,
  type LeaveRequestInput,
  type TimeEntryInput,
} from "@/lib/validations/attendance";
import { getErrorMessage, getWorkDateInTimeZone } from "@/lib/utils";
import type { ActionResult } from "./tenant";

async function resolveMyEmployeeAndTimezone(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
  membershipId: string,
  fallbackTimezone: string
) {
  const [{ data: emp }, { data: settings }] = await Promise.all([
    supabase
      .from("employees")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("membership_id", membershipId)
      .maybeSingle(),
    supabase
      .from("tenant_settings")
      .select("default_timezone")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
  ]);

  return {
    employeeId: emp?.id ?? null,
    timeZone: settings?.default_timezone ?? fallbackTimezone ?? "UTC",
  };
}

export async function checkInAction(
  status: "present" | "remote" = "present"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.ATTENDANCE_SELF,
      PERMISSIONS.ATTENDANCE_MANAGE,
    ]);
    const supabase = await createClient();
    const { employeeId, timeZone } = await resolveMyEmployeeAndTimezone(
      supabase,
      ctx.activeTenant.id,
      ctx.membershipId,
      ctx.activeTenant.timezone
    );

    if (!employeeId) {
      return {
        success: false,
        error: "Your user account is not linked to an Employee record yet. Contact HR.",
      };
    }

    const workDate = getWorkDateInTimeZone(timeZone);
    const { data: existing } = await supabase
      .from("attendance_records")
      .select("id")
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("employee_id", employeeId)
      .eq("work_date", workDate)
      .maybeSingle();

    validateCheckInAllowed(existing);

    const { error } = await supabase.from("attendance_records").insert({
      tenant_id: ctx.activeTenant.id,
      employee_id: employeeId,
      work_date: workDate,
      check_in_at: new Date().toISOString(),
      status,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/app/attendance");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function checkOutAction(): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.ATTENDANCE_SELF,
      PERMISSIONS.ATTENDANCE_MANAGE,
    ]);
    const supabase = await createClient();
    const { employeeId, timeZone } = await resolveMyEmployeeAndTimezone(
      supabase,
      ctx.activeTenant.id,
      ctx.membershipId,
      ctx.activeTenant.timezone
    );

    if (!employeeId) {
      return { success: false, error: "Employee profile not linked." };
    }

    const workDate = getWorkDateInTimeZone(timeZone);
    const { data: existing } = await supabase
      .from("attendance_records")
      .select("id, check_in_at, check_out_at")
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("employee_id", employeeId)
      .eq("work_date", workDate)
      .maybeSingle();

    const nowIso = new Date().toISOString();
    validateCheckOutAllowed(existing, nowIso);

    const { error } = await supabase
      .from("attendance_records")
      .update({ check_out_at: nowIso })
      .eq("id", existing!.id)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/app/attendance");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function logTimeEntryAction(input: TimeEntryInput): Promise<ActionResult> {
  const parsed = timeEntrySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid time entry." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TIMESHEETS_SELF,
      PERMISSIONS.TIMESHEETS_MANAGE,
    ]);
    if (parsed.data.isManual && !hasPermission(ctx.permissions, PERMISSIONS.TIMESHEETS_MANAGE)) {
      return {
        success: false,
        error: "You do not have permission to log manual override time entries.",
      };
    }

    const supabase = await createClient();
    const { employeeId } = await resolveMyEmployeeAndTimezone(
      supabase,
      ctx.activeTenant.id,
      ctx.membershipId,
      ctx.activeTenant.timezone
    );

    if (!employeeId) {
      return { success: false, error: "Your account is not linked to an Employee record." };
    }

    // Compute Monday week_start_date for entryDate
    const entryDateObj = new Date(`${parsed.data.entryDate}T00:00:00Z`);
    const day = entryDateObj.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    entryDateObj.setUTCDate(entryDateObj.getUTCDate() + diff);
    const weekStart = entryDateObj.toISOString().slice(0, 10);

    // Ensure weekly timesheet exists
    const { data: existingTs } = await supabase
      .from("timesheets")
      .select("id, total_minutes, status")
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("employee_id", employeeId)
      .eq("week_start_date", weekStart)
      .maybeSingle();

    if (existingTs?.status === "approved") {
      return { success: false, error: "Cannot add entries to an already approved timesheet." };
    }

    let timesheetId = existingTs?.id;
    if (!timesheetId) {
      const { data: newTs, error: tsErr } = await supabase
        .from("timesheets")
        .insert({
          tenant_id: ctx.activeTenant.id,
          employee_id: employeeId,
          week_start_date: weekStart,
          status: "draft",
          total_minutes: 0,
        })
        .select("id")
        .single();
      if (tsErr || !newTs) {
        return { success: false, error: tsErr?.message ?? "Failed to initialize timesheet." };
      }
      timesheetId = newTs.id;
    }

    const { error: entryErr } = await supabase.from("time_entries").insert({
      tenant_id: ctx.activeTenant.id,
      employee_id: employeeId,
      timesheet_id: timesheetId,
      project_id: parsed.data.projectId,
      task_id: parsed.data.taskId || null,
      entry_date: parsed.data.entryDate,
      duration_minutes: parsed.data.durationMinutes,
      is_billable: parsed.data.isBillable,
      is_manual: parsed.data.isManual,
      description: parsed.data.description || null,
    });

    if (entryErr) {
      return { success: false, error: entryErr.message };
    }

    await supabase
      .from("timesheets")
      .update({
        total_minutes: (existingTs?.total_minutes ?? 0) + parsed.data.durationMinutes,
      })
      .eq("id", timesheetId)
      .eq("tenant_id", ctx.activeTenant.id);

    revalidatePath("/app/timesheets");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function submitTimesheetAction(timesheetId: string): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.TIMESHEETS_SELF,
      PERMISSIONS.TIMESHEETS_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("timesheets")
      .update({ status: "submitted", submitted_at: new Date().toISOString() })
      .eq("id", timesheetId)
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("status", "draft");

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/timesheets");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function reviewTimesheetAction(
  timesheetId: string,
  decision: "approved" | "rejected"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.TIMESHEETS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("timesheets")
      .update({
        status: decision,
        reviewed_by_membership_id: ctx.membershipId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", timesheetId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/timesheets");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createLeaveRequestAction(input: LeaveRequestInput): Promise<ActionResult> {
  const parsed = leaveRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid leave request." };
  }

  try {
    const ctx = await requireTenantPermission([PERMISSIONS.LEAVE_SELF, PERMISSIONS.LEAVE_APPROVE]);
    const supabase = await createClient();
    const { employeeId } = await resolveMyEmployeeAndTimezone(
      supabase,
      ctx.activeTenant.id,
      ctx.membershipId,
      ctx.activeTenant.timezone
    );

    if (!employeeId) {
      return { success: false, error: "Your account is not linked to an Employee record." };
    }

    const { error } = await supabase.from("leave_requests").insert({
      tenant_id: ctx.activeTenant.id,
      employee_id: employeeId,
      leave_type_id: parsed.data.leaveTypeId,
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
      total_days: parsed.data.totalDays,
      reason: parsed.data.reason || null,
      status: "pending",
    });

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/leave");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createHolidayAction(input: {
  name: string;
  holidayDate: string;
  isOptional: boolean;
}): Promise<ActionResult> {
  if (!input.name.trim() || !input.holidayDate) {
    return { success: false, error: "Holiday name and date are required." };
  }
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.SETTINGS_MANAGE,
    ]);
    const supabase = await createClient();
    const { error } = await supabase.from("company_holidays").insert({
      tenant_id: ctx.activeTenant.id,
      name: input.name.trim(),
      holiday_date: input.holidayDate,
      is_optional: input.isOptional,
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/holidays");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function deleteHolidayAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.SETTINGS_MANAGE,
    ]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("company_holidays")
      .delete()
      .eq("id", id)
      .eq("tenant_id", ctx.activeTenant.id);
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/holidays");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function decideLeaveRequestAction(
  requestId: string,
  decision: "approved" | "rejected"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.LEAVE_APPROVE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("leave_requests")
      .update({
        status: decision,
        approver_membership_id: ctx.membershipId,
        decided_at: new Date().toISOString(),
      })
      .eq("id", requestId)
      .eq("tenant_id", ctx.activeTenant.id)
      .eq("status", "pending");

    if (error) return { success: false, error: error.message };

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: `leave.${decision}`,
      targetType: "leave_request",
      targetId: requestId,
    });

    revalidatePath("/app/leave");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createHolidayAction(input: {
  name: string;
  holidayDate: string;
  isOptional: boolean;
}): Promise<ActionResult> {
  if (!input.name.trim() || !input.holidayDate) {
    return { success: false, error: "Holiday name and date are required." };
  }
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.SETTINGS_MANAGE,
    ]);
    const supabase = await createClient();
    const { error } = await supabase.from("company_holidays").insert({
      tenant_id: ctx.activeTenant.id,
      name: input.name.trim(),
      holiday_date: input.holidayDate,
      is_optional: input.isOptional,
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/holidays");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function deleteHolidayAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.ATTENDANCE_MANAGE,
      PERMISSIONS.SETTINGS_MANAGE,
    ]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("company_holidays")
      .delete()
      .eq("id", id)
      .eq("tenant_id", ctx.activeTenant.id);
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/holidays");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
