"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { logAuditEvent } from "@/lib/audit/logger";
import { computeInvoiceTotals, fromCents, toCents } from "@/lib/finance/calculations";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createAccountAction(input: {
  code: string;
  name: string;
  accountType: "asset" | "liability" | "equity" | "revenue" | "expense";
}): Promise<ActionResult> {
  if (!input.code.trim() || !input.name.trim()) {
    return { success: false, error: "Account code and name are required." };
  }
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.FINANCE_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase.from("chart_of_accounts").insert({
      tenant_id: ctx.activeTenant.id,
      code: input.code.trim(),
      name: input.name.trim(),
      account_type: input.accountType,
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/finance/accounts");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createInvoiceAction(input: {
  invoiceNumber: string;
  customerId: string;
  projectId?: string;
  dueDate: string;
  subtotal: number;
  taxRatePercent: number;
  notes?: string;
}): Promise<ActionResult> {
  if (!input.invoiceNumber.trim() || !input.customerId || !input.dueDate || input.subtotal < 0) {
    return { success: false, error: "Invoice number, customer, due date, and subtotal are required." };
  }
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.FINANCE_INVOICES_MANAGE,
      PERMISSIONS.FINANCE_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const totals = computeInvoiceTotals(input.subtotal, input.taxRatePercent);

    const { data, error } = await supabase
      .from("invoices")
      .insert({
        tenant_id: tenantId,
        invoice_number: input.invoiceNumber.trim(),
        customer_id: input.customerId,
        project_id: input.projectId || null,
        due_date: input.dueDate,
        subtotal: totals.subtotal,
        tax_amount: totals.taxAmount,
        total_amount: totals.totalAmount,
        status: "sent",
        notes: input.notes || null,
      })
      .select("id")
      .single();

    if (error || !data) return { success: false, error: error?.message ?? "Failed to create invoice." };

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "finance.invoice_created",
      targetType: "invoice",
      targetId: data.id,
      metadata: { invoiceNumber: input.invoiceNumber, totalAmount: totals.totalAmount },
    });

    revalidatePath("/app/finance");
    revalidatePath("/app/finance/invoices");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function recordPaymentAction(input: {
  invoiceId: string;
  amount: number;
  method: "bank_transfer" | "card" | "cash" | "other";
  reference?: string;
}): Promise<ActionResult> {
  if (input.amount <= 0) return { success: false, error: "Payment amount must be positive." };
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.FINANCE_INVOICES_MANAGE,
      PERMISSIONS.FINANCE_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { data: inv } = await supabase
      .from("invoices")
      .select("id, total_amount, paid_amount")
      .eq("id", input.invoiceId)
      .eq("tenant_id", tenantId)
      .maybeSingle();

    if (!inv) return { success: false, error: "Invoice not found." };

    const { error: payErr } = await supabase.from("payments").insert({
      tenant_id: tenantId,
      invoice_id: inv.id,
      amount: input.amount,
      method: input.method,
      reference: input.reference || null,
    });
    if (payErr) return { success: false, error: payErr.message };

    const nextPaid = fromCents(toCents(Number(inv.paid_amount)) + toCents(input.amount));
    const nextStatus = nextPaid >= Number(inv.total_amount) ? "paid" : "partially_paid";

    await supabase
      .from("invoices")
      .update({ paid_amount: nextPaid, status: nextStatus })
      .eq("id", inv.id)
      .eq("tenant_id", tenantId);

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "finance.payment_recorded",
      targetType: "invoice",
      targetId: inv.id,
      metadata: { amount: input.amount, status: nextStatus },
    });

    revalidatePath("/app/finance");
    revalidatePath("/app/finance/invoices");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createExpenseAction(input: {
  expenseDate: string;
  category: string;
  vendor?: string;
  amount: number;
  description?: string;
}): Promise<ActionResult> {
  if (!input.category.trim() || input.amount <= 0) {
    return { success: false, error: "Category and positive amount are required." };
  }
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.FINANCE_EXPENSES_MANAGE,
      PERMISSIONS.FINANCE_MANAGE,
    ]);
    const supabase = await createClient();
    const { error } = await supabase.from("expenses").insert({
      tenant_id: ctx.activeTenant.id,
      expense_date: input.expenseDate || new Date().toISOString().slice(0, 10),
      category: input.category.trim(),
      vendor: input.vendor?.trim() || null,
      amount: input.amount,
      description: input.description?.trim() || null,
      status: "pending",
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/finance");
    revalidatePath("/app/finance/expenses");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function decideExpenseAction(
  expenseId: string,
  decision: "approved" | "rejected"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.FINANCE_EXPENSES_MANAGE,
      PERMISSIONS.FINANCE_MANAGE,
    ]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("expenses")
      .update({ status: decision })
      .eq("id", expenseId)
      .eq("tenant_id", ctx.activeTenant.id);
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/finance");
    revalidatePath("/app/finance/expenses");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
