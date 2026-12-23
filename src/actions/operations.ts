"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenantPermission } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { getErrorMessage } from "@/lib/utils";
import type { ActionResult } from "./tenant";

export async function createRepositoryAction(input: {
  name: string;
  provider: "github" | "gitlab" | "bitbucket" | "manual";
  repoUrl?: string;
  projectId?: string;
}): Promise<ActionResult> {
  if (!input.name.trim()) return { success: false, error: "Repository name is required." };
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.DEV_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase.from("dev_repositories").insert({
      tenant_id: ctx.activeTenant.id,
      name: input.name.trim(),
      provider: input.provider,
      repo_url: input.repoUrl?.trim() || null,
      project_id: input.projectId || null,
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/dev");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createSprintAction(input: {
  projectId: string;
  name: string;
  startDate: string;
  endDate: string;
}): Promise<ActionResult> {
  if (!input.projectId || !input.name.trim()) return { success: false, error: "Project and sprint name required." };
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.DEV_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase.from("dev_sprints").insert({
      tenant_id: ctx.activeTenant.id,
      project_id: input.projectId,
      name: input.name.trim(),
      start_date: input.startDate,
      end_date: input.endDate,
      status: "active",
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/dev");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function recordDeploymentAction(input: {
  repositoryId: string;
  environment: "development" | "staging" | "production";
  versionTag: string;
  status: "succeeded" | "failed" | "running";
}): Promise<ActionResult> {
  if (!input.repositoryId || !input.versionTag.trim()) return { success: false, error: "Repository and version tag required." };
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.DEVOPS_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase.from("dev_deployments").insert({
      tenant_id: ctx.activeTenant.id,
      repository_id: input.repositoryId,
      environment: input.environment,
      version_tag: input.versionTag.trim(),
      status: input.status,
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/devops");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createTicketAction(input: {
  ticketNumber: string;
  subject: string;
  customerId?: string;
  priority: "low" | "medium" | "high" | "urgent";
}): Promise<ActionResult> {
  if (!input.subject.trim() || !input.ticketNumber.trim()) return { success: false, error: "Ticket number and subject required." };
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.SUPPORT_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase.from("support_tickets").insert({
      tenant_id: ctx.activeTenant.id,
      ticket_number: input.ticketNumber.trim(),
      subject: input.subject.trim(),
      customer_id: input.customerId || null,
      priority: input.priority,
      status: "open",
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/support");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateTicketStatusAction(
  ticketId: string,
  status: "open" | "in_progress" | "waiting_customer" | "resolved" | "closed"
): Promise<ActionResult> {
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.SUPPORT_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase
      .from("support_tickets")
      .update({ status })
      .eq("id", ticketId)
      .eq("tenant_id", ctx.activeTenant.id);
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/support");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createAssetAction(input: {
  assetTag: string;
  name: string;
  category: "laptop" | "monitor" | "license" | "server" | "mobile" | "other";
  assignedEmployeeId?: string;
}): Promise<ActionResult> {
  if (!input.assetTag.trim() || !input.name.trim()) return { success: false, error: "Asset tag and name required." };
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.ASSETS_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase.from("company_assets").insert({
      tenant_id: ctx.activeTenant.id,
      asset_tag: input.assetTag.trim(),
      name: input.name.trim(),
      category: input.category,
      assigned_employee_id: input.assignedEmployeeId || null,
      status: input.assignedEmployeeId ? "assigned" : "available",
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/assets");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function createKnowledgeArticleAction(input: {
  title: string;
  category: "sop" | "policy" | "engineering" | "hr" | "onboarding";
  content: string;
}): Promise<ActionResult> {
  if (!input.title.trim() || !input.content.trim()) return { success: false, error: "Title and content required." };
  try {
    const ctx = await requireTenantPermission(PERMISSIONS.KNOWLEDGE_MANAGE);
    const supabase = await createClient();
    const { error } = await supabase.from("knowledge_articles").insert({
      tenant_id: ctx.activeTenant.id,
      title: input.title.trim(),
      category: input.category,
      content: input.content.trim(),
      author_membership_id: ctx.membershipId,
    });
    if (error) return { success: false, error: error.message };
    revalidatePath("/app/knowledge");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}
