import { z } from "zod";

export const tenantSettingsSchema = z.object({
  defaultTimezone: z.string().trim().min(2).max(80),
  dateFormat: z.enum(["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY"]),
  weekStartsOn: z.enum(["monday", "sunday", "saturday"]),
  allowMemberInvites: z.boolean(),
  requireMfaForAdmins: z.boolean(),
  auditRetentionDays: z.number().int().min(30).max(3650),
  sessionTimeoutMinutes: z.number().int().min(15).max(10080),
});

export type TenantSettingsInput = z.infer<typeof tenantSettingsSchema>;
