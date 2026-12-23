"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { logAuditEvent } from "@/lib/audit/logger";
import { dispatchWorkflowEvent } from "@/lib/workflows/dispatcher";
import { calculateLeadScore } from "@/lib/crm/metrics";
import {
  contactSchema,
  crmActivitySchema,
  crmFollowupSchema,
  customerSchema,
  leadSchema,
  opportunitySchema,
  pipelineStageSchema,
  type ContactInput,
  type CrmActivityInput,
  type CrmFollowupInput,
  type CustomerInput,
  type LeadInput,
  type OpportunityInput,
  type PipelineStageInput,
} from "@/lib/validations/crm";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createLeadAction(input: LeadInput): Promise<ActionResult<{ id: string }>> {
  const parsed = leadSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid lead data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_LEADS_CREATE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;
    const normalizedEmail = parsed.data.email.toLowerCase();

    // Duplicate lead check within tenant
    const { data: existingDup } = await supabase
      .from("crm_leads")
      .select("id, company_name")
      .eq("tenant_id", tenantId)
      .eq("is_archived", false)
      .ilike("email", normalizedEmail)
      .maybeSingle();

    if (existingDup) {
      if (!parsed.data.allowDuplicate || !parsed.data.duplicateOverrideReason?.trim()) {
        return {
          success: false,
          error: `A lead with email ${normalizedEmail} already exists (${existingDup.company_name}). Provide a duplicate override reason to create intentionally.`,
        };
      }
    }

    if (
      parsed.data.assignedEmployeeId &&
      !hasPermission(ctx.permissions, [
        PERMISSIONS.CRM_LEADS_ASSIGN_GRANULAR,
        PERMISSIONS.CRM_LEADS_ASSIGN,
        PERMISSIONS.CRM_MANAGE,
      ])
    ) {
      return { success: false, error: "You do not have permission to assign leads." };
    }

    const score = calculateLeadScore({
      hasWebsite: Boolean(parsed.data.website),
      hasPhone: Boolean(parsed.data.phone),
      source: parsed.data.source,
      estimatedValue: parsed.data.estimatedValue,
      priority: parsed.data.priority,
    });

    const { data, error } = await supabase
      .from("crm_leads")
      .insert({
        tenant_id: tenantId,
        company_name: parsed.data.companyName,
        contact_name: parsed.data.contactName,
        email: normalizedEmail,
        phone: parsed.data.phone || null,
        website: parsed.data.website || null,
        industry: parsed.data.industry || null,
        source: parsed.data.source,
        priority: parsed.data.priority,
        lead_score: score,
        estimated_value: parsed.data.estimatedValue,
        assigned_employee_id: parsed.data.assignedEmployeeId || null,
        notes: parsed.data.notes || null,
        duplicate_override_reason: parsed.data.duplicateOverrideReason || null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Failed to create lead." };
    }

    await supabase.from("crm_activities").insert({
      tenant_id: tenantId,
      entity_type: "lead",
      entity_id: data.id,
      activity_type: "note",
      summary: `Lead created (${parsed.data.companyName}, score ${score})`,
      actor_membership_id: ctx.membershipId,
    });

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "crm.lead_created",
      targetType: "crm_lead",
      targetId: data.id,
      metadata: { companyName: parsed.data.companyName, score },
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/leads");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateLeadAction(
  leadId: string,
  input: LeadInput & { status: "new" | "contacted" | "qualified" | "lost" }
): Promise<ActionResult> {
  const parsed = leadSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid lead data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_LEADS_UPDATE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const score = calculateLeadScore({
      hasWebsite: Boolean(parsed.data.website),
      hasPhone: Boolean(parsed.data.phone),
      source: parsed.data.source,
      estimatedValue: parsed.data.estimatedValue,
      priority: parsed.data.priority,
    });

    const { error } = await supabase
      .from("crm_leads")
      .update({
        company_name: parsed.data.companyName,
        contact_name: parsed.data.contactName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone || null,
        website: parsed.data.website || null,
        industry: parsed.data.industry || null,
        source: parsed.data.source,
        priority: parsed.data.priority,
        status: input.status,
        lead_score: score,
        estimated_value: parsed.data.estimatedValue,
        assigned_employee_id: parsed.data.assignedEmployeeId || null,
        notes: parsed.data.notes || null,
      })
      .eq("id", leadId)
      .eq("tenant_id", tenantId)
      .neq("status", "converted");

    if (error) return { success: false, error: error.message };

    revalidatePath("/app/crm/leads");
    revalidatePath(`/app/crm/leads/${leadId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function archiveLeadAction(leadId: string): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_LEADS_DELETE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("crm_leads")
      .update({ is_archived: true })
      .eq("id", leadId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "crm.lead_archived",
      targetType: "crm_lead",
      targetId: leadId,
    });

    revalidatePath("/app/crm/leads");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateLeadStatusAction(
  leadId: string,
  status: "new" | "contacted" | "qualified" | "lost"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_LEADS_UPDATE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("crm_leads")
      .update({ status })
      .eq("id", leadId)
      .eq("tenant_id", ctx.activeTenant.id)
      .neq("status", "converted");

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/crm");
    revalidatePath("/app/crm/leads");
    revalidatePath(`/app/crm/leads/${leadId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function convertLeadAction(
  leadId: string,
  createOpportunity = true,
  existingCustomerId?: string | null,
  opportunityTitle?: string | null
): Promise<ActionResult<{ customerId: string }>> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_LEADS_CONVERT,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { data: customerId, error } = await supabase.rpc("convert_crm_lead_to_customer", {
      p_tenant_id: ctx.activeTenant.id,
      p_lead_id: leadId,
      p_create_opportunity: createOpportunity,
      p_opportunity_title: opportunityTitle || null,
      p_existing_customer_id: existingCustomerId || null,
    });

    if (error || !customerId) {
      return { success: false, error: error?.message ?? "Could not convert lead." };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "crm.lead_converted",
      targetType: "crm_lead",
      targetId: leadId,
      metadata: { customerId, createOpportunity },
    });

    await dispatchWorkflowEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      event: "lead.converted",
      payload: {
        leadId,
        customerId: customerId as string,
        createOpportunity,
      },
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/leads");
    revalidatePath(`/app/crm/leads/${leadId}`);
    revalidatePath("/app/crm/customers");
    revalidatePath("/app/crm/contacts");
    revalidatePath("/app/crm/opportunities");
    revalidatePath("/app/crm/pipeline");
    return { success: true, data: { customerId: customerId as string } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createCustomerAction(
  input: CustomerInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid customer data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_CUSTOMERS_CREATE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    // Prevent accidental duplicate customer
    const { data: dup } = await supabase
      .from("crm_customers")
      .select("id")
      .eq("tenant_id", tenantId)
      .ilike("name", parsed.data.name)
      .maybeSingle();

    if (dup) {
      return { success: false, error: `Customer "${parsed.data.name}" already exists.` };
    }

    const { data, error } = await supabase
      .from("crm_customers")
      .insert({
        tenant_id: tenantId,
        name: parsed.data.name,
        legal_name: parsed.data.legalName || null,
        customer_type: parsed.data.customerType,
        industry: parsed.data.industry || null,
        website: parsed.data.website || null,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        address: parsed.data.address || null,
        country: parsed.data.country || null,
        status: parsed.data.status,
        owner_membership_id: ctx.membershipId,
        assigned_employee_id: parsed.data.assignedEmployeeId || null,
        notes: parsed.data.notes || null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Failed to create customer." };
    }

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "crm.customer_created",
      targetType: "crm_customer",
      targetId: data.id,
      metadata: { name: parsed.data.name, customerType: parsed.data.customerType },
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/customers");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateCustomerAction(
  customerId: string,
  input: CustomerInput
): Promise<ActionResult> {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid customer data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_CUSTOMERS_UPDATE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("crm_customers")
      .update({
        name: parsed.data.name,
        legal_name: parsed.data.legalName || null,
        customer_type: parsed.data.customerType,
        industry: parsed.data.industry || null,
        website: parsed.data.website || null,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        address: parsed.data.address || null,
        country: parsed.data.country || null,
        status: parsed.data.status,
        assigned_employee_id: parsed.data.assignedEmployeeId || null,
        notes: parsed.data.notes || null,
      })
      .eq("id", customerId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/crm/customers");
    revalidatePath(`/app/crm/customers/${customerId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createContactAction(input: ContactInput): Promise<ActionResult<{ id: string }>> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid contact data." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_CONTACTS_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    if (parsed.data.isPrimary) {
      await supabase
        .from("crm_contacts")
        .update({ is_primary: false })
        .eq("tenant_id", ctx.activeTenant.id)
        .eq("customer_id", parsed.data.customerId);
    }

    const { data, error } = await supabase
      .from("crm_contacts")
      .insert({
        tenant_id: ctx.activeTenant.id,
        customer_id: parsed.data.customerId,
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone || null,
        job_title: parsed.data.jobTitle || null,
        is_primary: parsed.data.isPrimary,
        notes: parsed.data.notes || null,
      })
      .select("id")
      .single();

    if (error || !data) return { success: false, error: error?.message ?? "Failed to create contact." };
    revalidatePath("/app/crm/contacts");
    revalidatePath(`/app/crm/customers/${parsed.data.customerId}`);
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createOpportunityAction(
  input: OpportunityInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = opportunitySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid opportunity." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_OPPORTUNITIES_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { data: stage } = await supabase
      .from("crm_pipeline_stages")
      .select("is_won, is_lost")
      .eq("id", parsed.data.stageId)
      .eq("tenant_id", ctx.activeTenant.id)
      .maybeSingle();

    if (!stage) return { success: false, error: "Invalid pipeline stage." };

    const status = stage.is_won ? "won" : stage.is_lost ? "lost" : "open";

    const { data, error } = await supabase
      .from("crm_opportunities")
      .insert({
        tenant_id: ctx.activeTenant.id,
        title: parsed.data.title,
        customer_id: parsed.data.customerId,
        contact_id: parsed.data.contactId || null,
        stage_id: parsed.data.stageId,
        assigned_employee_id: parsed.data.assignedEmployeeId || null,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        probability: stage.is_won ? 100 : stage.is_lost ? 0 : parsed.data.probability,
        expected_close_date: parsed.data.expectedCloseDate || null,
        competitor_info: parsed.data.competitorInfo || null,
        description: parsed.data.description || null,
        status,
        loss_reason: stage.is_lost ? parsed.data.lossReason || null : null,
        closed_at: status !== "open" ? new Date().toISOString() : null,
        owner_membership_id: ctx.membershipId,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Failed to create opportunity." };
    }

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/opportunities");
    revalidatePath("/app/crm/pipeline");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateOpportunityStageAction(
  opportunityId: string,
  stageId: string,
  lossReason?: string
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_OPPORTUNITIES_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();
    const tenantId = ctx.activeTenant.id;

    const { data: stage } = await supabase
      .from("crm_pipeline_stages")
      .select("id, name, default_probability, is_won, is_lost")
      .eq("id", stageId)
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .maybeSingle();

    if (!stage) {
      return { success: false, error: "Target pipeline stage not found or archived." };
    }

    const nextStatus = stage.is_won ? "won" : stage.is_lost ? "lost" : "open";
    const nextProb = stage.is_won ? 100 : stage.is_lost ? 0 : stage.default_probability;

    const { error } = await supabase
      .from("crm_opportunities")
      .update({
        stage_id: stage.id,
        status: nextStatus,
        probability: nextProb,
        closed_at: nextStatus !== "open" ? new Date().toISOString() : null,
        loss_reason: stage.is_lost ? lossReason || "Marked lost" : null,
      })
      .eq("id", opportunityId)
      .eq("tenant_id", tenantId);

    if (error) return { success: false, error: error.message };

    await supabase.from("crm_activities").insert({
      tenant_id: tenantId,
      entity_type: "opportunity",
      entity_id: opportunityId,
      activity_type: "status_change",
      summary: `Opportunity moved to ${stage.name}`,
      actor_membership_id: ctx.membershipId,
    });

    await logAuditEvent({
      tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "crm.opportunity_stage_changed",
      targetType: "crm_opportunity",
      targetId: opportunityId,
      metadata: { stageName: stage.name, status: nextStatus },
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/opportunities");
    revalidatePath("/app/crm/pipeline");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createPipelineStageAction(input: PipelineStageInput): Promise<ActionResult> {
  const parsed = pipelineStageSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid stage." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_PIPELINE_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("crm_pipeline_stages").insert({
      tenant_id: ctx.activeTenant.id,
      name: parsed.data.name,
      key: parsed.data.key,
      position: parsed.data.position,
      default_probability: parsed.data.defaultProbability,
      is_won: parsed.data.isWon,
      is_lost: parsed.data.isLost,
    });

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/crm/pipeline");
    revalidatePath("/app/crm/settings");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function togglePipelineStageArchiveAction(
  stageId: string,
  isActive: boolean
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_PIPELINE_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("crm_pipeline_stages")
      .update({ is_active: isActive })
      .eq("id", stageId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/crm/pipeline");
    revalidatePath("/app/crm/settings");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function logCrmActivityAction(input: CrmActivityInput): Promise<ActionResult> {
  const parsed = crmActivitySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid activity." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_ACTIVITIES_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("crm_activities").insert({
      tenant_id: ctx.activeTenant.id,
      entity_type: parsed.data.entityType,
      entity_id: parsed.data.entityId,
      activity_type: parsed.data.activityType,
      summary: parsed.data.summary,
      details: parsed.data.details || null,
      outcome: parsed.data.outcome || null,
      actor_membership_id: ctx.membershipId,
    });

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/crm/activities");
    revalidatePath(`/app/crm/${parsed.data.entityType}s/${parsed.data.entityId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createCrmFollowupAction(input: CrmFollowupInput): Promise<ActionResult> {
  const parsed = crmFollowupSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid follow-up." };
  }

  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_ACTIVITIES_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase.from("crm_followups").insert({
      tenant_id: ctx.activeTenant.id,
      entity_type: parsed.data.entityType,
      entity_id: parsed.data.entityId,
      title: parsed.data.title,
      due_at: new Date(parsed.data.dueAt).toISOString(),
      reminder_at: parsed.data.reminderAt ? new Date(parsed.data.reminderAt).toISOString() : null,
      assigned_employee_id: parsed.data.assignedEmployeeId || null,
      created_by_membership_id: ctx.membershipId,
    });

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/crm");
    revalidatePath("/app/crm/activities");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function completeCrmFollowupAction(
  followupId: string,
  outcome?: string
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission([
      PERMISSIONS.CRM_ACTIVITIES_MANAGE,
      PERMISSIONS.CRM_MANAGE,
    ]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("crm_followups")
      .update({
        status: "completed",
        outcome: outcome || null,
        completed_at: new Date().toISOString(),
      })
      .eq("id", followupId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) return { success: false, error: error.message };
    revalidatePath("/app/crm");
    revalidatePath("/app/crm/activities");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
