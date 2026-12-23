import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import {
  computeInvoiceTotals,
  computePayslipNumbers,
  fromCents,
  toCents,
} from "@/lib/finance/calculations";
import { redactIntegrationConfig, verifyProviderConfiguration } from "@/lib/integrations/adapter";
import { evaluateWorkflowCondition } from "@/lib/workflows/engine";

describe("Finance & Payroll integer-cents calculations", () => {
  it("converts decimal currency amounts without floating-point drift", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(fromCents(1999)).toBe(19.99);
    expect(toCents(Number.NaN)).toBe(0);
  });

  it("computes payslip gross, tax, and net pay deterministically", () => {
    const result = computePayslipNumbers({
      baseSalary: 5000,
      allowances: 500,
      deductions: 200,
      taxRatePercent: 20,
    });
    expect(result.grossPay).toBe(5500);
    expect(result.taxAmount).toBe(1100);
    expect(result.netPay).toBe(4200);
  });

  it("never produces negative net pay when deductions exceed gross", () => {
    const result = computePayslipNumbers({
      baseSalary: 1000,
      allowances: 0,
      deductions: 2500,
      taxRatePercent: 10,
    });
    expect(result.netPay).toBe(0);
  });

  it("computes invoice subtotal, tax, and total accurately", () => {
    const totals = computeInvoiceTotals(1234.56, 18);
    expect(totals.subtotal).toBe(1234.56);
    expect(totals.taxAmount).toBe(222.22);
    expect(totals.totalAmount).toBe(1456.78);
  });
});

describe("Integrations adapter security", () => {
  it("redacts API keys, tokens, and secrets before persistence", () => {
    const sanitized = redactIntegrationConfig({
      workspaceSlug: "acme-org",
      api_key: "sk-live-secret",
      webhook_secret: "whsec_12345",
      access_token: "gho_abc",
      enabled: true,
    });

    expect(sanitized.workspaceSlug).toBe("acme-org");
    expect(sanitized.enabled).toBe(true);
    expect(sanitized.api_key).toBe("••••••••");
    expect(sanitized.webhook_secret).toBe("••••••••");
    expect(sanitized.access_token).toBe("••••••••");
  });

  it("does not fabricate verified status without workspace/endpoint config", () => {
    const failed = verifyProviderConfiguration("github", {});
    expect(failed.ok).toBe(false);
    expect(failed.status).toBe("error");

    const configured = verifyProviderConfiguration("github", { workspaceSlug: "acme-dev" });
    expect(configured.ok).toBe(true);
    expect(configured.status).toBe("configured");
  });
});

describe("Declarative workflow condition evaluator", () => {
  it("evaluates equals, contains, and gt operators safely", () => {
    expect(
      evaluateWorkflowCondition(
        { field: "priority", operator: "equals", value: "HIGH" },
        { priority: "high" }
      )
    ).toBe(true);

    expect(
      evaluateWorkflowCondition(
        { field: "event", operator: "contains", value: "deploy" },
        { event: "deployment.failed" }
      )
    ).toBe(true);

    expect(
      evaluateWorkflowCondition(
        { field: "amount", operator: "gt", value: "500" },
        { amount: 1200 }
      )
    ).toBe(true);

    expect(
      evaluateWorkflowCondition(
        { field: "amount", operator: "gt", value: "500" },
        { amount: 250 }
      )
    ).toBe(false);
  });
});

describe("Enterprise RBAC permission isolation", () => {
  it("prevents employees without finance or payroll permissions from accessing sensitive modules", () => {
    const employeePerms = [
      PERMISSIONS.TENANT_READ,
      PERMISSIONS.TASKS_VIEW_SELF,
      PERMISSIONS.PAYROLL_VIEW_SELF,
      PERMISSIONS.AI_USE,
    ];
    expect(hasPermission(employeePerms, PERMISSIONS.PAYROLL_MANAGE)).toBe(false);
    expect(hasPermission(employeePerms, PERMISSIONS.FINANCE_INVOICES_MANAGE)).toBe(false);
    expect(hasPermission(employeePerms, PERMISSIONS.INTEGRATIONS_MANAGE)).toBe(false);
    expect(hasPermission(employeePerms, PERMISSIONS.WORKFLOWS_MANAGE)).toBe(false);
    expect(hasPermission(employeePerms, PERMISSIONS.PAYROLL_VIEW_SELF)).toBe(true);
    expect(hasPermission(employeePerms, undefined as unknown as string)).toBe(false);
  });

  it("hardens billing RLS in 0018 so tenants cannot self-activate paid subscriptions", () => {
    const sqlPath = path.join(
      process.cwd(),
      "supabase",
      "migrations",
      "0018_harden_billing_subscriptions.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("DROP POLICY IF EXISTS tenant_subs_write ON public.tenant_subscriptions");
    expect(sql).toContain("CREATE POLICY tenant_subs_platform_admin_write");
    expect(sql).toContain("USING (public.is_platform_admin())");
    expect(sql).toContain("AND status = 'pending'");
    expect(sql).toContain("AND requested_by = auth.uid()");
  });
});
