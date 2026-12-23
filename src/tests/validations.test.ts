import { describe, expect, it } from "vitest";
import { signUpSchema } from "@/lib/validations/auth";
import { createCompanySchema } from "@/lib/validations/company";
import { createRoleSchema } from "@/lib/validations/roles";
import { tenantSettingsSchema } from "@/lib/validations/settings";

describe("Input validation schemas", () => {
  it("enforces strong password rules on sign-up", () => {
    const weak = signUpSchema.safeParse({
      fullName: "Alex Morgan",
      email: "alex@acme.io",
      password: "password",
      confirmPassword: "password",
    });
    expect(weak.success).toBe(false);

    const strong = signUpSchema.safeParse({
      fullName: "Alex Morgan",
      email: "alex@acme.io",
      password: "Password123",
      confirmPassword: "Password123",
    });
    expect(strong.success).toBe(true);
  });

  it("validates company onboarding slugs", () => {
    const invalidSlug = createCompanySchema.safeParse({
      name: "Acme Corp",
      slug: "Acme Corp!",
      industry: "Software & IT",
      businessEmail: "ops@acme.io",
      country: "United States",
      timezone: "UTC",
    });
    expect(invalidSlug.success).toBe(false);

    const valid = createCompanySchema.safeParse({
      name: "Acme Corp",
      slug: "acme-corp",
      industry: "Software & IT",
      businessEmail: "ops@acme.io",
      country: "United States",
      timezone: "UTC",
    });
    expect(valid.success).toBe(true);
  });

  it("requires at least one permission and valid key for custom roles", () => {
    const emptyPerms = createRoleSchema.safeParse({
      name: "Auditor",
      key: "auditor",
      permissionIds: [],
    });
    expect(emptyPerms.success).toBe(false);

    const valid = createRoleSchema.safeParse({
      name: "Auditor",
      key: "auditor",
      permissionIds: ["550e8400-e29b-41d4-a716-446655440000"],
    });
    expect(valid.success).toBe(true);
  });

  it("bounds audit retention days and session timeout", () => {
    const outOfRange = tenantSettingsSchema.safeParse({
      defaultTimezone: "UTC",
      dateFormat: "YYYY-MM-DD",
      weekStartsOn: "monday",
      allowMemberInvites: false,
      requireMfaForAdmins: true,
      auditRetentionDays: 5,
      sessionTimeoutMinutes: 480,
    });
    expect(outOfRange.success).toBe(false);
  });
});
