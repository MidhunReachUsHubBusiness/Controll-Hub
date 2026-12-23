"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  requireAuthSession,
  requireTenantPermission,
} from "@/lib/auth/context";
import { ACTIVE_TENANT_COOKIE, PERMISSIONS } from "@/lib/auth/constants";
import { logAuditEvent } from "@/lib/audit/logger";
import {
  createCompanySchema,
  updateCompanyProfileSchema,
  type CreateCompanyInput,
  type UpdateCompanyProfileInput,
} from "@/lib/validations/company";
import { tenantSettingsSchema, type TenantSettingsInput } from "@/lib/validations/settings";
import { getErrorMessage } from "@/lib/utils";

export interface ActionResult<T = undefined> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function createCompanyAction(
  input: CreateCompanyInput
): Promise<ActionResult<{ tenantId: string }>> {
  const parsed = createCompanySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid company details." };
  }

  try {
    const session = await requireAuthSession();
    const supabase = await createClient();

    // Ensure the authenticated user's profile exists before onboarding RPC
    await supabase.rpc("ensure_current_user_profile");

    const { data: tenantId, error } = await supabase.rpc("create_company_with_owner", {
      p_name: parsed.data.name,
      p_slug: parsed.data.slug,
      p_legal_name: parsed.data.legalName || null,
      p_industry: parsed.data.industry,
      p_business_email: parsed.data.businessEmail || session.email,
      p_country: parsed.data.country,
      p_timezone: parsed.data.timezone,
      p_website: parsed.data.website || null,
      p_company_size: parsed.data.companySize || null,
    });

    if (error || !tenantId) {
      return { success: false, error: error?.message ?? "Unable to create company workspace." };
    }

    const createdTenantId = tenantId as string;

    // Verify server-side that the authenticated user's active membership exists for the new tenant
    const { data: verifiedMembership, error: memVerifyErr } = await supabase
      .from("tenant_memberships")
      .select("id")
      .eq("tenant_id", createdTenantId)
      .eq("user_id", session.userId)
      .eq("status", "active")
      .maybeSingle();

    if (memVerifyErr || !verifiedMembership) {
      return {
        success: false,
        error:
          "Company was created, but active owner membership could not be verified. Please refresh or contact support without re-submitting.",
      };
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_TENANT_COOKIE, createdTenantId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    revalidatePath("/", "layout");
    revalidatePath("/app", "layout");
    revalidatePath("/app/dashboard");
    return { success: true, data: { tenantId: createdTenantId } };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function switchActiveTenantAction(tenantId: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const supabase = await createClient();

    const { data: membership, error } = await supabase
      .from("tenant_memberships")
      .select("id, tenant_id, tenants!inner(status)")
      .eq("user_id", session.userId)
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .maybeSingle();

    if (error || !membership) {
      return { success: false, error: "You do not have active access to that company." };
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_TENANT_COOKIE, tenantId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    revalidatePath("/app", "layout");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateCompanyProfileAction(
  input: UpdateCompanyProfileInput
): Promise<ActionResult> {
  const parsed = updateCompanyProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid company profile." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.TENANT_UPDATE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("tenants")
      .update({
        name: parsed.data.name,
        legal_name: parsed.data.legalName || null,
        industry: parsed.data.industry,
        business_email: parsed.data.businessEmail,
        country: parsed.data.country,
        timezone: parsed.data.timezone,
        website: parsed.data.website || null,
        company_size: parsed.data.companySize || null,
      })
      .eq("id", ctx.activeTenant.id);

    if (error) {
      return { success: false, error: error.message };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "tenant.updated",
      targetType: "tenant",
      targetId: ctx.activeTenant.id,
      metadata: { name: parsed.data.name, industry: parsed.data.industry },
    });

    revalidatePath("/app", "layout");
    revalidatePath("/app/company/profile");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function updateTenantSettingsAction(
  input: TenantSettingsInput
): Promise<ActionResult> {
  const parsed = tenantSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid settings." };
  }

  try {
    const ctx = await requireTenantPermission(PERMISSIONS.SETTINGS_MANAGE);
    const supabase = await createClient();

    const { error } = await supabase
      .from("tenant_settings")
      .update({
        default_timezone: parsed.data.defaultTimezone,
        date_format: parsed.data.dateFormat,
        week_starts_on: parsed.data.weekStartsOn,
        allow_member_invites: parsed.data.allowMemberInvites,
        require_mfa_for_admins: parsed.data.requireMfaForAdmins,
        audit_retention_days: parsed.data.auditRetentionDays,
        session_timeout_minutes: parsed.data.sessionTimeoutMinutes,
      })
      .eq("tenant_id", ctx.activeTenant.id);

    if (error) {
      return { success: false, error: error.message };
    }

    await logAuditEvent({
      tenantId: ctx.activeTenant.id,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      scope: "tenant",
      action: "settings.updated",
      targetType: "tenant_settings",
      targetId: ctx.activeTenant.id,
      metadata: {
        defaultTimezone: parsed.data.defaultTimezone,
        allowMemberInvites: parsed.data.allowMemberInvites,
        requireMfaForAdmins: parsed.data.requireMfaForAdmins,
        auditRetentionDays: parsed.data.auditRetentionDays,
      },
    });

    revalidatePath("/app/company/settings");
    return { success: true };
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_TENANT_COOKIE);
  redirect("/auth/sign-in");
}
