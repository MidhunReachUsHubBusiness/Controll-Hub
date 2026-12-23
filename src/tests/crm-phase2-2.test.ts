import { describe, expect, it } from "vitest";
import {
  calculateConversionRate,
  calculateLeadScore,
  calculateWeightedRevenue,
} from "@/lib/crm/metrics";
import {
  contactSchema,
  crmFollowupSchema,
  customerSchema,
  opportunitySchema,
  pipelineStageSchema,
} from "@/lib/validations/crm";
import { hasPermission } from "@/lib/auth/rbac";
import { PERMISSIONS } from "@/lib/auth/constants";

describe("Phase 2.2 Complete CRM Module", () => {
  it("calculates lead score, weighted revenue, and conversion rate accurately", () => {
    const highScore = calculateLeadScore({
      hasWebsite: true,
      hasPhone: true,
      source: "referral",
      estimatedValue: 60000,
      priority: "urgent",
    });
    expect(highScore).toBe(100);

    const lowScore = calculateLeadScore({
      hasWebsite: false,
      hasPhone: false,
      source: "other",
      estimatedValue: 0,
      priority: "low",
    });
    expect(lowScore).toBe(15);

    expect(calculateWeightedRevenue(40000, 25)).toBe(10000);
    expect(calculateWeightedRevenue(10000, 150)).toBe(10000);
    expect(calculateWeightedRevenue(-500, 50)).toBe(0);

    expect(calculateConversionRate(3, 12)).toBe(25);
    expect(calculateConversionRate(0, 0)).toBe(0);
  });

  it("validates customer, contact, opportunity, pipeline stage, and follow-up schemas", () => {
    expect(
      customerSchema.safeParse({
        name: "Acme Cloud",
        customerType: "company",
        status: "active",
      }).success
    ).toBe(true);

    expect(
      contactSchema.safeParse({
        customerId: "550e8400-e29b-41d4-a716-446655440000",
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@acme.io",
        isPrimary: true,
      }).success
    ).toBe(true);

    expect(
      opportunitySchema.safeParse({
        title: "Enterprise License",
        customerId: "550e8400-e29b-41d4-a716-446655440000",
        stageId: "550e8400-e29b-41d4-a716-446655440001",
        amount: 50000,
        currency: "USD",
        probability: 60,
      }).success
    ).toBe(true);

    expect(
      pipelineStageSchema.safeParse({
        name: "Security Review",
        key: "security_review",
        position: 4,
        defaultProbability: 70,
        isWon: false,
        isLost: false,
      }).success
    ).toBe(true);

    expect(
      crmFollowupSchema.safeParse({
        entityType: "lead",
        entityId: "550e8400-e29b-41d4-a716-446655440000",
        title: "Send proposal deck",
        dueAt: "2026-12-30T10:00",
      }).success
    ).toBe(true);
  });

  it("enforces granular CRM RBAC permissions", () => {
    const salesRepPerms = [
      PERMISSIONS.CRM_DASHBOARD_VIEW,
      PERMISSIONS.CRM_LEADS_VIEW,
      PERMISSIONS.CRM_LEADS_CREATE,
      PERMISSIONS.CRM_OPPORTUNITIES_VIEW,
    ];

    expect(hasPermission(salesRepPerms, PERMISSIONS.CRM_LEADS_VIEW)).toBe(true);
    expect(hasPermission(salesRepPerms, PERMISSIONS.CRM_LEADS_CONVERT)).toBe(false);
    expect(hasPermission(salesRepPerms, PERMISSIONS.CRM_PIPELINE_MANAGE)).toBe(false);
    expect(hasPermission(salesRepPerms, PERMISSIONS.CRM_SETTINGS_MANAGE)).toBe(false);
  });
});
