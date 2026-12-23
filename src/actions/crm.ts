"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { logAuditEvent } from "@/lib/audit/logger";
import {
  contactSchema,
  customerSchema,
  leadSchema,
  opportunitySchema,
  type ContactInput,
  type CustomerInput,
  type LeadInput,
  type OpportunityInput,
} from "@/lib/validations/crm";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createLeadAction(input: LeadInput): Promise<ActionResult<{ id: string }>> {
  const parsed = leadSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid lead data." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.CRM_MANAGE);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("crm_leads")
      .insert({
        tenant_id: ctx.activeTenant.id,
        company_name: parsed.data.companyName,
        contact_name: parsed.data.contactName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone || null,
        source: parsed.data.source,
        estimated_value: parsed.data.estimatedValue,
        assigned_membership_id: parsed.data.assignedMembershipId || null,
        notes: parsed.data.notes || null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Failed to create lead." };
    }

    await supabase.from("crm_activities").insert({
      tenant_id: ctx.activeTenant.id,
      entity_type: "lead",
      entity_id: data.id,
      activity_type: "note",
      summary: `Lead created (${parsed.data.companyName})`,
      actor_membership_id: ctx.membershipId,
    });

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "crm.lead_created",
      targetType: "crm_lead",
      targetId: data.id,
      metadata: { companyName: parsed.data.companyName },
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/leads");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateLeadStatusAction(
  leadId: string,
  status: "new" | "contacted" | "qualified" | "lost"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.CRM_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("crm_leads")
      .update({ status })
      .eq("id", leadId)
      .eq("tenant_id", ctx.activeTenant.id)
      .neq("status", "converted");

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/leads");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function convertLeadAction(
  leadId: string,
  createOpportunity = true
): Promise<ActionResult<{ customerId: string }>> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.CRM_MANAGE);
    const supabase = await createClient();

    const { data: customerId, error } = await supabase.rpc("convert_crm_lead_to_customer", {
      p_tenant_id: ctx.activeTenant.id,
      p_lead_id: leadId,
      p_create_opportunity: createOpportunity,
      p_opportunity_title: null,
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
      metadata: { customerId },
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/leads");
    revalidatePath("/app/crm/customers");
    revalidatePath("/app/crm/contacts");
    revalidatePath("/app/crm/opportunities");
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
    const ctx = await requireTenantPermission(PERMISSIONS.CRM_MANAGE);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("crm_customers")
      .insert({
        tenant_id: ctx.activeTenant.id,
        name: parsed.data.name,
        legal_name: parsed.data.legalName || null,
        industry: parsed.data.industry || null,
        website: parsed.data.website || null,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        country: parsed.data.country || null,
        status: parsed.data.status,
        owner_membership_id: ctx.membershipId,
        notes: parsed.data.notes || null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Failed to create customer." };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "crm.customer_created",
      targetType: "crm_customer",
      targetId: data.id,
      metadata: { name: parsed.data.name },
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/customers");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createContactAction(input: ContactInput): Promise<ActionResult> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid contact data." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.CRM_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase.from("crm_contacts").insert({
      tenant_id: ctx.activeTenant.id,
      customer_id: parsed.data.customerId,
      first_name: parsed.data.firstName,
      last_name: parsed.data.lastName,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone || null,
      job_title: parsed.data.jobTitle || null,
      is_primary: parsed.data.isPrimary,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/app/crm/contacts");
    return { success: true };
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
    const ctx = await requireTenantPermission(PERMISSIONS.CRM_MANAGE);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("crm_opportunities")
      .insert({
        tenant_id: ctx.activeTenant.id,
        title: parsed.data.title,
        customer_id: parsed.data.customerId,
        stage_id: parsed.data.stageId,
        amount: parsed.data.amount,
        probability: parsed.data.probability,
        expected_close_date: parsed.data.expectedCloseDate || null,
        owner_membership_id: ctx.membershipId,
        notes: parsed.data.notes || null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? "Failed to create opportunity." };
    }

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/opportunities");
    return { success: true, data: { id: data.id } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateOpportunityStageAction(
  opportunityId: string,
  stageId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.CRM_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("crm_opportunities")
      .update({ stage_id: stageId })
      .eq("id", opportunityId)
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) {
      return { success: false, error: error.message };
    }

    await supabase.from("crm_activities").insert({
      tenant_id: ctx.activeTenant.id,
      entity_type: "opportunity",
      entity_id: opportunityId,
      activity_type: "status_change",
      summary: "Opportunity pipeline stage updated",
      actor_membership_id: ctx.membershipId,
    });

    revalidatePath("/app/crm");
    revalidatePath("/app/crm/opportunities");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
