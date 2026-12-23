"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatformAdmin, requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { createClient } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/audit/logger";
import { fromCents, toCents } from "@/lib/finance/calculations";
import type { ActionResult } from "@/actions/tenant";

const aiQuerySchema = z.object({
  question: z.string().min(2).max(1000),
  conversationId: z.string().uuid().optional(),
});

export async function askAiAssistantAction(
  values: z.infer<typeof aiQuerySchema>
): Promise<ActionResult<{ conversationId: string; answer: string }>> {
  try {
    const context = await requireTenantPermission([PERMISSIONS.AI_USE, PERMISSIONS.TENANT_READ]);
    const parsed = aiQuerySchema.safeParse(values);
    if (!parsed.success) return { success: false, error: "Please enter a valid question." };

    const supabase = await createClient();

    let conversationId = parsed.data.conversationId;
    if (!conversationId) {
      const { data: conv, error: convErr } = await supabase
        .from("ai_conversations")
        .insert({
          tenant_id: context.activeTenant.id,
          user_id: context.userId,
          title: parsed.data.question.slice(0, 60),
        })
        .select("id")
        .single();
      if (convErr || !conv) return { success: false, error: convErr?.message ?? "Failed to start conversation" };
      conversationId = conv.id;
    }

    await supabase.from("ai_messages").insert({
      tenant_id: context.activeTenant.id,
      conversation_id: conversationId,
      user_id: context.userId,
      role: "user",
      content: parsed.data.question,
    });

    // Query real authorized tenant data under RLS (never fabricates figures)
    const today = new Date().toISOString().slice(0, 10);
    const [
      { count: employeeCount },
      { count: activeProjects },
      { count: pendingTasks },
      { count: overdueTasks },
      { count: openTickets },
      { data: opportunities },
      { data: invoices },
    ] = await Promise.all([
      supabase.from("employees").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).eq("status", "active"),
      supabase.from("projects").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).in("status", ["planning", "active"]),
      supabase.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).neq("status", "done"),
      supabase.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).neq("status", "done").lt("due_date", today),
      supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).in("status", ["open", "in_progress"]),
      supabase.from("crm_opportunities").select("amount, status").eq("tenant_id", context.activeTenant.id),
      supabase.from("invoices").select("total_amount, status").eq("tenant_id", context.activeTenant.id),
    ]);

    const openPipeline = (opportunities ?? [])
      .filter((o) => o.status === "open")
      .reduce((acc, o) => acc + Number(o.amount ?? 0), 0);

    const unpaidInvoicesCents = (invoices ?? [])
      .filter((inv) => inv.status === "sent" || inv.status === "overdue")
      .reduce((acc, inv) => acc + toCents(Number(inv.total_amount ?? 0)), 0);

    const qLower = parsed.data.question.toLowerCase();
    const lines: string[] = [
      `Grounded Workspace Snapshot for ${context.activeTenant.name}:`,
      `• Active Employees: ${employeeCount ?? 0}`,
      `• Active / Planning Projects: ${activeProjects ?? 0}`,
      `• Open Tasks: ${pendingTasks ?? 0} (${overdueTasks ?? 0} overdue)`,
      `• Open CRM Pipeline: $${openPipeline.toLocaleString()}`,
      `• Unpaid / Overdue Invoices: $${fromCents(unpaidInvoicesCents).toFixed(2)}`,
      `• Open Support Tickets: ${openTickets ?? 0}`,
    ];

    if (qLower.includes("bottleneck") || qLower.includes("risk") || qLower.includes("overdue")) {
      lines.push(
        "",
        `Operational Focus: ${(overdueTasks ?? 0) > 0 ? `There are ${overdueTasks} overdue tasks requiring follow-up.` : "No overdue tasks detected."} ${(openTickets ?? 0) > 0 ? `${openTickets} support tickets are currently open.` : "Support queue is clear."}`
      );
    } else if (qLower.includes("sales") || qLower.includes("crm") || qLower.includes("revenue")) {
      lines.push(
        "",
        `Revenue & Pipeline Summary: Active CRM pipeline totals $${openPipeline.toLocaleString()}, with $${(unpaidInvoicesCents / 100).toFixed(2)} in outstanding receivables.`
      );
    } else {
      lines.push(
        "",
        "Note: All figures above are queried directly from your authorized tenant database under Row Level Security. No destructive actions are executed without explicit confirmation."
      );
    }

    const answer = lines.join("\n");

    await supabase.from("ai_messages").insert({
      tenant_id: context.activeTenant.id,
      conversation_id: conversationId,
      user_id: context.userId,
      role: "assistant",
      content: answer,
      grounding_summary: {
        employeeCount: employeeCount ?? 0,
        activeProjects: activeProjects ?? 0,
        pendingTasks: pendingTasks ?? 0,
        overdueTasks: overdueTasks ?? 0,
        openPipeline,
        unpaidInvoicesCents,
        openTickets: openTickets ?? 0,
      },
    });

    revalidatePath("/app/assistant");
    return { success: true, data: { conversationId: conversationId!, answer } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Assistant request failed" };
  }
}

const selectPlanSchema = z.object({
  planId: z.string().uuid(),
  billingCycle: z.enum(["monthly", "annual"]),
});

export async function selectTenantPlanAction(
  values: z.infer<typeof selectPlanSchema>
): Promise<ActionResult<{ requestId: string }>> {
  try {
    const context = await requireTenantPermission([PERMISSIONS.BILLING_MANAGE, PERMISSIONS.SETTINGS_MANAGE]);
    const parsed = selectPlanSchema.safeParse(values);
    if (!parsed.success) return { success: false, error: "Invalid subscription selection" };

    const supabase = await createClient();

    // Prevent duplicate pending requests for the same tenant
    const { data: existingPending } = await supabase
      .from("subscription_change_requests")
      .select("id")
      .eq("tenant_id", context.activeTenant.id)
      .eq("status", "pending")
      .maybeSingle();

    if (existingPending) {
      return {
        success: false,
        error: "A plan change request is already pending platform billing approval.",
      };
    }

    const { data, error } = await supabase
      .from("subscription_change_requests")
      .insert({
        tenant_id: context.activeTenant.id,
        requested_plan_id: parsed.data.planId,
        billing_cycle: parsed.data.billingCycle,
        status: "pending",
        requested_by: context.userId,
      })
      .select("id")
      .single();

    if (error || !data) return { success: false, error: error?.message ?? "Failed to submit plan request" };

    await logAuditEvent({
      tenantId: context.activeTenant.id,
      actorUserId: context.userId,
      actorEmail: context.email,
      scope: "tenant",
      action: "billing.plan_change_requested",
      targetType: "subscription_change_request",
      targetId: data.id,
      metadata: { planId: parsed.data.planId, billingCycle: parsed.data.billingCycle },
    });

    revalidatePath("/app/billing");
    revalidatePath("/platform/subscriptions");
    return { success: true, data: { requestId: data.id } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Failed to submit plan request" };
  }
}

export async function reviewPlanChangeRequestAction(values: {
  requestId: string;
  decision: "approved" | "rejected";
}): Promise<ActionResult> {
  try {
    const admin = await requirePlatformAdmin();
    const supabase = await createClient();

    const { data: reqRow, error: fetchErr } = await supabase
      .from("subscription_change_requests")
      .select("id, tenant_id, requested_plan_id, billing_cycle, status")
      .eq("id", values.requestId)
      .single();

    if (fetchErr || !reqRow) return { success: false, error: "Plan change request not found." };
    if (reqRow.status !== "pending") {
      return { success: false, error: "This plan change request has already been reviewed." };
    }

    const { error: updErr } = await supabase
      .from("subscription_change_requests")
      .update({
        status: values.decision,
        reviewed_by: admin.userId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", reqRow.id)
      .eq("status", "pending");

    if (updErr) return { success: false, error: updErr.message };

    if (values.decision === "approved") {
      const { error: subErr } = await supabase.from("tenant_subscriptions").upsert(
        {
          tenant_id: reqRow.tenant_id,
          plan_id: reqRow.requested_plan_id,
          billing_cycle: reqRow.billing_cycle,
          status: "active",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id" }
      );
      if (subErr) return { success: false, error: subErr.message };
    }

    await logAuditEvent({
      tenantId: reqRow.tenant_id,
      actorUserId: admin.userId,
      actorEmail: admin.email,
      scope: "platform",
      action: `billing.plan_change_${values.decision}`,
      targetType: "subscription_change_request",
      targetId: reqRow.id,
      metadata: { planId: reqRow.requested_plan_id, billingCycle: reqRow.billing_cycle },
    });

    revalidatePath("/platform/subscriptions");
    revalidatePath("/app/billing");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Failed to review request" };
  }
}

const createPlanSchema = z.object({
  key: z.string().min(2).max(40).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(80),
  description: z.string().min(4).max(300),
  monthlyPriceCents: z.number().int().min(0),
  annualPriceCents: z.number().int().min(0),
  maxUsers: z.number().int().min(1),
  maxProjects: z.number().int().min(1),
});

export async function upsertSubscriptionPlanAction(
  values: z.infer<typeof createPlanSchema>
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
    const parsed = createPlanSchema.safeParse(values);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid plan" };

    const supabase = await createClient();
    const { error } = await supabase.from("subscription_plans").upsert(
      {
        key: parsed.data.key,
        name: parsed.data.name,
        description: parsed.data.description,
        monthly_price_cents: parsed.data.monthlyPriceCents,
        annual_price_cents: parsed.data.annualPriceCents,
        max_users: parsed.data.maxUsers,
        max_projects: parsed.data.maxProjects,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (error) return { success: false, error: error.message };
    revalidatePath("/platform/plans");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Failed to save plan" };
  }
}

export async function assignTenantSubscriptionAction(values: {
  tenantId: string;
  planId: string;
  status: "trialing" | "active" | "past_due" | "canceled";
}): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
    const supabase = await createClient();
    const { error } = await supabase.from("tenant_subscriptions").upsert(
      {
        tenant_id: values.tenantId,
        plan_id: values.planId,
        status: values.status,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id" }
    );

    if (error) return { success: false, error: error.message };
    revalidatePath("/platform/subscriptions");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Failed to update subscription" };
  }
}
