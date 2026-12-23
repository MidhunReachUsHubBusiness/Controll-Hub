# Control Hub — Bugs & Security Issues Register

Every issue listed below was directly observed in source files, SQL migrations, or command outputs during the 2026-12-23 audit.

---

## Critical Severity

### BUG-001: Duplicate Exported Server Actions Break Production Build & TypeScript
- **Severity:** Critical
- **Files:** `src/actions/attendance.ts` (lines 335–385 & 421–467), `src/actions/projects.ts` (lines 630–675 & 708–757)
- **Description:** `createHolidayAction` and `deleteHolidayAction` are declared twice in `src/actions/attendance.ts`, and `addTaskChecklistItemAction` and `toggleTaskChecklistItemAction` are declared twice in `src/actions/projects.ts`.
- **Evidence:** `tsc --noEmit` fails with `TS2323` / `TS2393`, and `next build` (Turbopack) fails with `Error: the name ... is defined multiple times`.
- **Reproduced:** Yes (`npm run typecheck` and `npm run build`).
- **Recommended Solution:** Remove the duplicate function definitions in both files, keeping one clean implementation per action.

### BUG-002: Broken Module Import & Wrong Context Shape in Automation and Intelligence Modules
- **Severity:** Critical
- **Files:** `src/actions/automation.ts`, `src/actions/intelligence.ts`, `src/app/app/analytics/page.tsx`, `src/app/app/assistant/page.tsx`, `src/app/app/billing/page.tsx`, `src/app/app/integrations/page.tsx`, `src/app/app/notifications/page.tsx`, `src/app/app/workflows/page.tsx`
- **Description:**
  1. `src/actions/automation.ts` and `src/actions/intelligence.ts` import `recordAuditLog` from `@/lib/audit`, which does not exist (actual module is `@/lib/audit/logger` exporting `logAuditEvent`).
  2. Those 2 action files and 6 page files access `context.tenantId`, `context.user.id`, and `context.tenantName`, whereas `ActiveTenantContext` in `src/lib/auth/context.ts` defines `activeTenant.id`, `userId`, `email`, and `activeTenant.name`.
- **Evidence:** `next build` fails with `Module not found: Can't resolve '@/lib/audit'`, and `tsc --noEmit` reports 44 `TS2339` / `TS2307` errors across these 8 files.
- **Reproduced:** Yes (`npm run typecheck` and `npm run build`).
- **Recommended Solution:** Update imports to `logAuditEvent` from `@/lib/audit/logger` (passing `actorEmail: context.email` and `scope: "tenant"`) and replace `context.tenantId` → `context.activeTenant.id`, `context.user.id` → `context.userId`, `context.tenantName` → `context.activeTenant.name`.

### DB-001: 27 Database Tables from Migrations `0012`–`0016` Missing on Remote Supabase
- **Severity:** Critical
- **Files:** `supabase/migrations/0012_tasks_attendance_leave_complete.sql` through `supabase/migrations/0016_bi_ai_saas_plans.sql`
- **Description:** Migrations `0012`–`0016` exist in the repository but have not been applied to remote Supabase project `vsuhpriivhvaniuuyefw`.
- **Evidence:** Live PostgREST probe against `vsuhpriivhvaniuuyefw` returned `PGRST205` (table not found) for all 27 new tables (`task_checklists`, `attendance_corrections`, `company_holidays`, `employee_compensations`, `payroll_runs`, `payslips`, `chart_of_accounts`, `invoices`, `payments`, `expenses`, `dev_repositories`, `dev_sprints`, `dev_deployments`, `support_tickets`, `company_assets`, `knowledge_articles`, `integration_providers`, `tenant_integrations`, `integration_sync_logs`, `workflows`, `workflow_executions`, `notifications`, `announcements`, `subscription_plans`, `tenant_subscriptions`, `ai_conversations`, `ai_messages`).
- **Reproduced:** Yes (live Node `@supabase/supabase-js` PostgREST check).
- **Recommended Solution:** Apply migrations `0012`–`0016` to `vsuhpriivhvaniuuyefw` via `supabase db push` or Supabase SQL Editor (in strict numerical order), then re-verify all 65 tables.

---

## High Severity

### SEC-001: Tenant Can Self-Activate Paid Subscription Plans Without Payment Verification
- **Severity:** High
- **Files:** `supabase/migrations/0016_bi_ai_saas_plans.sql` (lines 148–150), `src/actions/intelligence.ts` (`selectTenantPlanAction`)
- **Description:** The `tenant_subs_write` RLS policy allows any tenant user with `billing.manage` to write directly to `tenant_subscriptions` (including setting `status = 'active'` and switching to `enterprise`), and `selectTenantPlanAction` upserts `status: "active"` directly without payment processor or Platform Admin verification.
- **Evidence:** Direct code inspection of `0016_bi_ai_saas_plans.sql` and `src/actions/intelligence.ts`.
- **Reproduced:** Verified by policy/action inspection.
- **Recommended Solution:** Restrict `tenant_subscriptions` writes in RLS to `public.is_platform_admin()` (or `service_role` webhook handler) and treat tenant-initiated plan changes as pending upgrade requests or Stripe Checkout sessions.

### BUG-003: Undefined Permission Key `PERMISSIONS.PAYROLL_SELF` & Unchecked `hasPermission` Input
- **Severity:** High
- **Files:** `src/components/layout/workspace-shell.tsx` (line 258), `src/tests/enterprise-modules.test.ts` (lines 115, 122), `src/lib/auth/rbac.ts` (lines 11–20)
- **Description:** `src/lib/auth/constants.ts` defines `PAYROLL_VIEW_SELF: "payroll.view_self"`, not `PAYROLL_SELF`. Passing `undefined` inside `requiredPermission` array causes `hasPermission()` to pass `undefined` to `permSet.has(undefined)` or throw `TypeError: Cannot read properties of undefined (reading 'some')` when passed directly.
- **Evidence:** `vitest run` failed in `src/tests/enterprise-modules.test.ts:122` with `TypeError: Cannot read properties of undefined (reading 'some')`, and `tsc --noEmit` flagged `TS2339` on `workspace-shell.tsx:258` and `enterprise-modules.test.ts`.
- **Reproduced:** Yes (`npm run test` and `npm run typecheck`).
- **Recommended Solution:** Replace `PERMISSIONS.PAYROLL_SELF` with `PERMISSIONS.PAYROLL_VIEW_SELF` and guard `if (!required) return false;` in `hasPermission()`.

---

## Medium Severity

### ENV-001: `SUPABASE_SERVICE_ROLE_KEY` Missing in `.env.local`
- **Severity:** Medium
- **Files:** `.env.local`, `src/actions/users.ts` (`inviteUserAction`), `src/lib/env.ts`
- **Description:** `.env.local` only contains `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_APP_URL`. `inviteUserAction` calls `createAdminClient()` which requires `SUPABASE_SERVICE_ROLE_KEY`.
- **Evidence:** Key listing of `.env.local` and inspection of `src/actions/users.ts:92`.
- **Reproduced:** Verified via `.env.local` key inspection.
- **Recommended Solution:** Add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` (never commit) and Vercel server environment variables before testing user invitations.

### FUNC-001: Workflow Engine Only Runs Manual Dry-Run Tests; Event Triggers Not Wired
- **Severity:** Medium
- **Files:** `src/actions/automation.ts` (`runWorkflowTestAction`)
- **Description:** Workflows can be created, toggled, and dry-run tested for `create_notification`, but business mutations (employee creation, lead conversion, project creation, etc.) do not yet dispatch events to the workflow engine, and `create_task` action is not implemented in `runWorkflowTestAction`.
- **Evidence:** Inspection of `src/actions/automation.ts`.
- **Recommended Solution:** Add a centralized `dispatchWorkflowEvent()` helper and call it from key server actions after successful DB writes.

---

## Low Severity

### CODE-001: ESLint Warnings Across 5 Files
- **Severity:** Low
- **Files:** `src/components/crm/lead-detail-client.tsx` (unused `CardDescription`), `src/components/company/company-settings-form.tsx`, `src/components/onboarding/company-onboarding-form.tsx`, `src/components/projects/project-form.tsx`, `src/components/roles/roles-client.tsx` (React Compiler `watch()` memoization warning)
- **Evidence:** `npm run lint` output (0 errors, 5 warnings).
- **Recommended Solution:** Remove unused `CardDescription` import in `lead-detail-client.tsx`.
