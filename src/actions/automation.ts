"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActiveTenantContext, requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { createClient } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/audit/logger";
import type { ActionResult } from "@/actions/tenant";
import { redactIntegrationConfig, verifyProviderConfiguration } from "@/lib/integrations/adapter";
import { evaluateWorkflowCondition } from "@/lib/workflows/engine";

const configureIntegrationSchema = z.object({
  providerKey: z.string().min(2).max(60),
  displayLabel: z.string().max(120).optional().or(z.literal("")),
  workspaceSlug: z.string().max(120).optional().or(z.literal("")),
  endpointUrl: z.string().max(300).optional().or(z.literal("")),
});

export async function configureIntegrationAction(
  values: z.infer<typeof configureIntegrationSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireTenantPermission(PERMISSIONS.INTEGRATIONS_MANAGE);
    const parsed = configureIntegrationSchema.safeParse(values);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid integration config" };

    const check = verifyProviderConfiguration(parsed.data.providerKey, {
      workspaceSlug: parsed.data.workspaceSlug || undefined,
      endpointUrl: parsed.data.endpointUrl || undefined,
    });

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("tenant_integrations")
      .upsert(
        {
          tenant_id: context.activeTenant.id,
          provider_key: parsed.data.providerKey,
          status: check.status,
          display_label: parsed.data.displayLabel || parsed.data.providerKey,
          config_metadata: redactIntegrationConfig({
            workspaceSlug: parsed.data.workspaceSlug || null,
            endpointUrl: parsed.data.endpointUrl || null,
          }),
          last_error: check.ok ? null : check.message,
          updated_by: context.userId,
        },
        { onConflict: "tenant_id,provider_key" }
      )
      .select("id")
      .single();

    if (error || !data) return { success: false, error: error?.message ?? "Failed to save integration" };

    await supabase.from("integration_sync_logs").insert({
      tenant_id: context.activeTenant.id,
      tenant_integration_id: data.id,
      event_type: "configuration.updated",
      status: check.ok ? "success" : "warning",
      message: check.message,
    });

    await logAuditEvent({
      tenantId: context.activeTenant.id,
      actorUserId: context.userId,
      actorEmail: context.email,
      scope: "tenant",
      action: "integration.configured",
      targetType: "tenant_integration",
      targetId: data.id,
      metadata: { providerKey: parsed.data.providerKey, status: check.status },
    });

    revalidatePath("/app/integrations");
    return { success: true, data: { id: data.id } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Action failed" };
  }
}

export async function disconnectIntegrationAction(integrationId: string): Promise<ActionResult> {
  try {
    const context = await requireTenantPermission(PERMISSIONS.INTEGRATIONS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("tenant_integrations")
      .update({ status: "disconnected", config_metadata: {}, last_error: null, updated_by: context.userId })
      .eq("id", integrationId)
      .eq("tenant_id", context.activeTenant.id);

    if (error) return { success: false, error: error.message };

    await logAuditEvent({
      tenantId: context.activeTenant.id,
      actorUserId: context.userId,
      actorEmail: context.email,
      scope: "tenant",
      action: "integration.disconnected",
      targetType: "tenant_integration",
      targetId: integrationId,
    });

    revalidatePath("/app/integrations");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Action failed" };
  }
}

const createWorkflowSchema = z.object({
  name: z.string().min(2).max(140),
  description: z.string().max(400).optional().or(z.literal("")),
  triggerEvent: z.enum([
    "employee.created",
    "lead.converted",
    "project.created",
    "task.overdue",
    "leave.requested",
    "invoice.overdue",
    "deployment.failed",
  ]),
  conditionField: z.string().max(80).optional().or(z.literal("")),
  conditionOperator: z.enum(["equals", "not_equals", "contains", "gt"]).optional(),
  conditionValue: z.string().max(120).optional().or(z.literal("")),
  actionType: z.enum(["create_notification", "create_task", "record_audit"]),
  notificationTitle: z.string().max(160).optional().or(z.literal("")),
});

export async function createWorkflowAction(
  values: z.infer<typeof createWorkflowSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireTenantPermission(PERMISSIONS.WORKFLOWS_MANAGE);
    const parsed = createWorkflowSchema.safeParse(values);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid workflow" };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("workflows")
      .insert({
        tenant_id: context.activeTenant.id,
        name: parsed.data.name,
        description: parsed.data.description || null,
        trigger_event: parsed.data.triggerEvent,
        condition_field: parsed.data.conditionField || null,
        condition_operator: parsed.data.conditionField ? parsed.data.conditionOperator ?? "equals" : null,
        condition_value: parsed.data.conditionValue || null,
        action_type: parsed.data.actionType,
        action_config: { title: parsed.data.notificationTitle || parsed.data.name },
        created_by: context.userId,
      })
      .select("id")
      .single();

    if (error || !data) return { success: false, error: error?.message ?? "Failed to create workflow" };

    await logAuditEvent({
      tenantId: context.activeTenant.id,
      actorUserId: context.userId,
      actorEmail: context.email,
      scope: "tenant",
      action: "workflow.created",
      targetType: "workflow",
      targetId: data.id,
      metadata: { name: parsed.data.name, triggerEvent: parsed.data.triggerEvent },
    });

    revalidatePath("/app/workflows");
    return { success: true, data: { id: data.id } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Action failed" };
  }
}

export async function toggleWorkflowAction(workflowId: string, isActive: boolean): Promise<ActionResult> {
  try {
    const context = await requireTenantPermission(PERMISSIONS.WORKFLOWS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("workflows")
      .update({ is_active: isActive })
      .eq("id", workflowId)
      .eq("tenant_id", context.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/workflows");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Action failed" };
  }
}

export async function runWorkflowTestAction(workflowId: string): Promise<ActionResult<{ matched: boolean }>> {
  try {
    const context = await requireTenantPermission(PERMISSIONS.WORKFLOWS_MANAGE);
    const supabase = await createClient();

    const { data: wf, error: fetchError } = await supabase
      .from("workflows")
      .select("*")
      .eq("id", workflowId)
      .eq("tenant_id", context.activeTenant.id)
      .single();

    if (fetchError || !wf) return { success: false, error: "Workflow not found" };

    const samplePayload: Record<string, unknown> = {
      event: wf.trigger_event,
      tenantId: context.activeTenant.id,
      priority: "high",
      amount: 1000,
    };

    const matched = evaluateWorkflowCondition(
      {
        field: wf.condition_field,
        operator: wf.condition_operator,
        value: wf.condition_value,
      },
      samplePayload
    );

    if (matched && wf.action_type === "create_notification") {
      await supabase.from("notifications").insert({
        tenant_id: context.activeTenant.id,
        user_id: context.userId,
        title: (wf.action_config as { title?: string } | null)?.title || `Workflow: ${wf.name}`,
        body: `Executed dry-run test for trigger ${wf.trigger_event}.`,
        category: "workflow",
        link_href: "/app/workflows",
      });
    }

    await supabase.from("workflow_executions").insert({
      tenant_id: context.activeTenant.id,
      workflow_id: wf.id,
      status: matched ? "success" : "skipped",
      trigger_payload: samplePayload,
      result_summary: matched ? `Condition matched; executed ${wf.action_type}` : "Condition did not match sample payload",
    });

    revalidatePath("/app/workflows");
    revalidatePath("/app/notifications");
    return { success: true, data: { matched } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Action failed" };
  }
}

export async function markNotificationReadAction(notificationId: string): Promise<ActionResult> {
  try {
    const context = await requireActiveTenantContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("tenant_id", context.activeTenant.id)
      .eq("user_id", context.userId);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/notifications");
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Action failed" };
  }
}

const createAnnouncementSchema = z.object({
  title: z.string().min(2).max(160),
  body: z.string().min(5).max(4000),
  priority: z.enum(["normal", "important", "urgent"]),
});

export async function createAnnouncementAction(
  values: z.infer<typeof createAnnouncementSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireTenantPermission(PERMISSIONS.NOTIFICATIONS_MANAGE);
    const parsed = createAnnouncementSchema.safeParse(values);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid announcement" };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("announcements")
      .insert({
        tenant_id: context.activeTenant.id,
        title: parsed.data.title,
        body: parsed.data.body,
        priority: parsed.data.priority,
        published_by: context.userId,
      })
      .select("id")
      .single();

    if (error || !data) return { success: false, error: error?.message ?? "Failed to publish announcement" };

    await logAuditEvent({
      tenantId: context.activeTenant.id,
      actorUserId: context.userId,
      actorEmail: context.email,
      scope: "tenant",
      action: "announcement.published",
      targetType: "announcement",
      targetId: data.id,
      metadata: { title: parsed.data.title, priority: parsed.data.priority },
    });

    revalidatePath("/app/notifications");
    return { success: true, data: { id: data.id } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Action failed" };
  }
}
