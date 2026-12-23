"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatformAdmin, requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { createClient } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/audit/logger";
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
      supabase.from("employees").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).eq("employment_status", "active"),
      supabase.from("projects").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).in("status", ["planning", "active"]),
      supabase.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).neq("status", "done"),
      supabase.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).neq("status", "done").lt("due_date", today),
      supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("tenant_id", context.activeTenant.id).in("status", ["open", "in_progress"]),
      supabase.from("crm_opportunities").select("expected_revenue, status").eq("tenant_id", context.activeTenant.id),
      supabase.from("invoices").select("total_cents, status").eq("tenant_id", context.activeTenant.id),
    ]);

    const openPipeline = (opportunities ?? [])
      .filter((o) => o.status === "open")
      .reduce((acc, o) => acc + Number(o.expected_revenue ?? 0), 0);

    const unpaidInvoicesCents = (invoices ?? [])
      .filter((inv) => inv.status === "sent" || inv.status === "overdue")
      .reduce((acc, inv) => acc + Number(inv.total_cents ?? 0), 0);

    const qLower = parsed.data.question.toLowerCase();
    const lines: string[] = [
      `Grounded Workspace Snapshot for ${context.activeTenant.name}:`,
      `• Active Employees: ${employeeCount ?? 0}`,
      `• Active / Planning Projects: ${activeProjects ?? 0}`,
      `• Open Tasks: ${pendingTasks ?? 0} (${overdueTasks ?? 0} overdue)`,
      `• Open CRM Pipeline: $${openPipeline.toLocaleString()}`,
      `• Unpaid / Overdue Invoices: $${(unpaidInvoicesCents / 100).toFixed(2)}`,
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
): Promise<ActionResult> {
  try {
    const context = await requireTenantPermission([PERMISSIONS.BILLING_MANAGE, PERMISSIONS.SETTINGS_MANAGE]);
    const parsed = selectPlanSchema.safeParse(values);
    if (!parsed.success) return { success: false, error: "Invalid subscription selection" };

    const supabase = await createClient();
    const { error } = await supabase
      .from("tenant_subscriptions")
      .upsert(
        {
          tenant_id: context.activeTenant.id,
          plan_id: parsed.data.planId,
          billing_cycle: parsed.data.billingCycle,
          status: "active",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id" }
      );

    if (error) return { success: false, error: error.message };

    await logAuditEvent({
      tenantId: context.activeTenant.id,
      actorUserId: context.userId,
      actorEmail: context.email,
      scope: "tenant",
      action: "billing.plan_updated",
      targetType: "tenant_subscription",
      targetId: parsed.data.planId,
      metadata: { billingCycle: parsed.data.billingCycle },
    });

    revalidatePath("/app/billing");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Failed to update plan" };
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
