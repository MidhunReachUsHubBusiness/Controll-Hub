"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { logAuditEvent } from "@/lib/audit/logger";
import { computePayslipNumbers, fromCents, toCents } from "@/lib/finance/calculations";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function upsertCompensationAction(input: {
  employeeId: string;
  currency: string;
  baseSalary: number;
  allowances: number;
  deductions: number;
  taxJurisdiction: string;
  taxRatePercent: number;
}): Promise<ActionResult> {
  if (!input.employeeId || input.baseSalary < 0) {
    return { success: false, error: "Invalid compensation values." };
  }
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PAYROLL_MANAGE);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    await supabase
      .from("employee_compensations")
      .update({ is_active: false })
      .eq("tenant_id", tenantId)
      .eq("employee_id", input.employeeId)
      .eq("is_active", true);

    const { error } = await supabase.from("employee_compensations").insert({
      tenant_id: tenantId,
      employee_id: input.employeeId,
      currency: input.currency || "USD",
      base_salary: input.baseSalary,
      allowances: input.allowances,
      deductions: input.deductions,
      tax_jurisdiction: input.taxJurisdiction || "US-Federal",
      tax_rate_percent: input.taxRatePercent,
      is_active: true,
    });

    if (error) return { success: false, error: error.message };

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "payroll.compensation_updated",
      targetType: "employee",
      targetId: input.employeeId,
      metadata: { jurisdiction: input.taxJurisdiction },
    });

    revalidatePath("/app/payroll");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createPayrollRunAction(input: {
  periodName: string;
  periodStart: string;
  periodEnd: string;
}): Promise<ActionResult> {
  if (!input.periodName.trim() || !input.periodStart || !input.periodEnd) {
    return { success: false, error: "Period name and dates are required." };
  }
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PAYROLL_MANAGE);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { data: comps } = await supabase
      .from("employee_compensations")
      .select("employee_id, currency, base_salary, allowances, deductions, tax_rate_percent")
      .eq("tenant_id", tenantId)
      .eq("is_active", true);

    if (!comps || comps.length === 0) {
      return { success: false, error: "No active employee compensation structures configured." };
    }

    let totalGrossCents = 0;
    let totalNetCents = 0;

    const payslipRows = comps.map((c) => {
      const calc = computePayslipNumbers({
        baseSalary: Number(c.base_salary),
        allowances: Number(c.allowances),
        deductions: Number(c.deductions),
        taxRatePercent: Number(c.tax_rate_percent),
      });
      totalGrossCents += toCents(calc.grossPay);
      totalNetCents += toCents(calc.netPay);
      return {
        tenant_id: tenantId,
        employee_id: c.employee_id,
        currency: c.currency,
        gross_pay: calc.grossPay,
        allowances: calc.allowances,
        deductions: calc.deductions,
        tax_amount: calc.taxAmount,
        net_pay: calc.netPay,
        status: "draft" as const,
      };
    });

    const { data: run, error: runErr } = await supabase
      .from("payroll_runs")
      .insert({
        tenant_id: tenantId,
        period_name: input.periodName.trim(),
        period_start: input.periodStart,
        period_end: input.periodEnd,
        status: "draft",
        total_gross: fromCents(totalGrossCents),
        total_net: fromCents(totalNetCents),
      })
      .select("id")
      .single();

    if (runErr || !run) return { success: false, error: runErr?.message ?? "Failed to create payroll run." };

    const { error: slipErr } = await supabase.from("payslips").insert(
      payslipRows.map((p) => ({ ...p, payroll_run_id: run.id }))
    );
    if (slipErr) return { success: false, error: slipErr.message };

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "payroll.run_created",
      targetType: "payroll_run",
      targetId: run.id,
      metadata: { periodName: input.periodName, employees: payslipRows.length },
    });

    revalidatePath("/app/payroll");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function approvePayrollRunAction(runId: string): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.PAYROLL_APPROVE);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { error } = await supabase
      .from("payroll_runs")
      .update({
        status: "approved",
        approved_by_membership_id: ctx.membershipId,
        approved_at: new Date().toISOString(),
      })
      .eq("id", runId)
      .eq("tenant_id", tenantId);

    if (error) return { success: false, error: error.message };

    await supabase
      .from("payslips")
      .update({ status: "issued" })
      .eq("payroll_run_id", runId)
      .eq("tenant_id", tenantId);

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "payroll.run_approved",
      targetType: "payroll_run",
      targetId: runId,
    });

    revalidatePath("/app/payroll");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
