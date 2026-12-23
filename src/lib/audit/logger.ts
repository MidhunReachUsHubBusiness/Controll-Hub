import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { AuditScope } from "@/types/database";

const SENSITIVE_KEY_PATTERN = /(password|token|secret|api_?key|service_role|authorization|cookie|credential)/i;

export function sanitizeAuditMetadata(
  input: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!input) return {};

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = "[REDACTED]";
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export interface LogAuditEventInput {
  tenantId: string | null;
  actorUserId: string;
  actorEmail: string;
  scope: AuditScope;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}

export async function logAuditEvent(input: LogAuditEventInput): Promise<void> {
  try {
    const supabase = await createClient();
    const headerStore = await headers();
    const forwardedFor = headerStore.get("x-forwarded-for");
    const ipAddress = forwardedFor ? forwardedFor.split(",")[0].trim() : null;
    const userAgent = headerStore.get("user-agent") ?? null;

    await supabase.from("audit_logs").insert({
      tenant_id: input.tenantId,
      actor_user_id: input.actorUserId,
      actor_email: input.actorEmail,
      scope: input.scope,
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId ?? null,
      metadata: sanitizeAuditMetadata(input.metadata),
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch (err) {
    // Audit logging should not crash the primary operation if metadata serialization fails,
    // but we log to server stderr for observability.
    console.error("[audit_log_error]", err);
  }
}
