import { createClient } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/audit/logger";
import { evaluateWorkflowCondition, type ConditionOperator } from "@/lib/workflows/engine";

export type WorkflowTriggerEvent =
  | "employee.created"
  | "lead.converted"
  | "project.created"
  | "task.overdue"
  | "leave.requested"
  | "invoice.overdue"
  | "deployment.failed";

export async function executeWorkflowRule(params: {
  tenantId: string;
  actorUserId: string;
  actorEmail: string;
  workflow: {
    id: string;
    name: string;
    trigger_event: string;
    condition_field: string | null;
    condition_operator: string | null;
    condition_value: string | null;
    action_type: string;
    action_config: Record<string, unknown> | null;
  };
  payload: Record<string, unknown>;
}): Promise<{ matched: boolean; summary: string }> {
  const supabase = await createClient();
  const matched = evaluateWorkflowCondition(
    {
      field: params.workflow.condition_field,
      operator: params.workflow.condition_operator as ConditionOperator | null,
      value: params.workflow.condition_value,
    },
    params.payload
  );

  if (!matched) {
    await supabase.from("workflow_executions").insert({
      tenant_id: params.tenantId,
      workflow_id: params.workflow.id,
      status: "skipped",
      trigger_payload: params.payload,
      result_summary: "Condition did not match event payload",
    });
    return { matched: false, summary: "Condition skipped" };
  }

  const title =
    (typeof params.workflow.action_config?.title === "string" &&
      params.workflow.action_config.title.trim()) ||
    `Workflow: ${params.workflow.name}`;

  let summary = `Executed ${params.workflow.action_type}`;

  if (params.workflow.action_type === "create_notification") {
    await supabase.from("notifications").insert({
      tenant_id: params.tenantId,
      user_id: params.actorUserId,
      title,
      body: `Triggered by ${params.workflow.trigger_event}.`,
      category: "workflow",
      link_href: "/app/workflows",
    });
    summary = `Notification created: ${title}`;
  } else if (params.workflow.action_type === "record_audit") {
    await logAuditEvent({
      tenantId: params.tenantId,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      scope: "tenant",
      action: `workflow.${params.workflow.trigger_event}`,
      targetType: "workflow",
      targetId: params.workflow.id,
      metadata: { workflowName: params.workflow.name, payload: params.payload },
    });
    summary = `Audit event recorded for ${params.workflow.trigger_event}`;
  } else if (params.workflow.action_type === "create_task") {
    const projectId =
      typeof params.payload.projectId === "string" ? params.payload.projectId : null;
    if (projectId) {
      await supabase.from("tasks").insert({
        tenant_id: params.tenantId,
        project_id: projectId,
        title,
        description: `Automatically created by workflow "${params.workflow.name}" on ${params.workflow.trigger_event}.`,
        status: "todo",
        priority: "medium",
      });
      summary = `Follow-up task created in project ${projectId}`;
    } else {
      await supabase.from("notifications").insert({
        tenant_id: params.tenantId,
        user_id: params.actorUserId,
        title,
        body: `Workflow "${params.workflow.name}" triggered (${params.workflow.trigger_event}); no projectId in payload so notification sent instead.`,
        category: "workflow",
        link_href: "/app/tasks",
      });
      summary = "No projectId in payload; sent notification fallback";
    }
  }

  await supabase.from("workflow_executions").insert({
    tenant_id: params.tenantId,
    workflow_id: params.workflow.id,
    status: "success",
    trigger_payload: params.payload,
    result_summary: summary,
  });

  return { matched: true, summary };
}

/**
 * Dispatches active tenant workflows matching a trigger event. Non-blocking on errors.
 */
export async function dispatchWorkflowEvent(params: {
  tenantId: string;
  actorUserId: string;
  actorEmail: string;
  event: WorkflowTriggerEvent;
  payload: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = await createClient();
    const { data: workflows } = await supabase
      .from("workflows")
      .select(
        "id, name, trigger_event, condition_field, condition_operator, condition_value, action_type, action_config"
      )
      .eq("tenant_id", params.tenantId)
      .eq("trigger_event", params.event)
      .eq("is_active", true);

    for (const wf of workflows ?? []) {
      await executeWorkflowRule({
        tenantId: params.tenantId,
        actorUserId: params.actorUserId,
        actorEmail: params.actorEmail,
        workflow: {
          ...wf,
          action_config: (wf.action_config as Record<string, unknown> | null) ?? null,
        },
        payload: { event: params.event, ...params.payload },
      });
    }
  } catch {
    // Workflow dispatch must not break primary business mutations
  }
}
