# Control Hub — Bugs & Security Issues Register

**Last Updated:** 2026-12-23 (after Phase 2 fixes & verification)

---

## Resolved Locally

### BUG-001: Duplicate Exported Server Actions *(Resolved)*
- **Files:** [attendance.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/attendance.ts), [projects.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/projects.ts)
- **Fix:** Removed duplicate `createHolidayAction`, `deleteHolidayAction`, `addTaskChecklistItemAction`, and `toggleTaskChecklistItemAction` declarations. Verified via `npm run typecheck` and `npm run build` (exit `0`).

### BUG-002: Broken Audit Imports & `ActiveTenantContext` Mismatches *(Resolved)*
- **Files:** [automation.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/automation.ts), [intelligence.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/intelligence.ts), and 6 App Router pages (`/app/analytics`, `/app/assistant`, `/app/billing`, `/app/integrations`, `/app/notifications`, `/app/workflows`).
- **Fix:** Switched to `logAuditEvent` from `@/lib/audit/logger` and corrected references to `context.activeTenant.id`, `context.userId`, and `context.activeTenant.name`.

### BUG-003: Undefined `PERMISSIONS.PAYROLL_SELF` & Unguarded `hasPermission` *(Resolved)*
- **Files:** [workspace-shell.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/components/layout/workspace-shell.tsx), [enterprise-modules.test.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/tests/enterprise-modules.test.ts), [rbac.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/lib/auth/rbac.ts)
- **Fix:** Replaced `PERMISSIONS.PAYROLL_SELF` with `PERMISSIONS.PAYROLL_VIEW_SELF` and hardened `hasPermission()` to return `false` on falsy/invalid inputs.

### BUG-004: Wrong Column Names in Analytics & AI Assistant Queries *(Resolved)*
- **Files:** [analytics/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/analytics/page.tsx), [intelligence.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/intelligence.ts)
- **Fix:** Updated queries to match schema columns (`employees.status`, `crm_opportunities.amount`, `invoices.total_amount`, `expenses.amount`) and integer-cents summation (`toCents` / `fromCents`).

### SEC-001: Tenant Self-Activation of Paid Subscription Plans *(Resolved Locally — Pending Remote Migration `0018`)*
- **Files:** [0018_harden_billing_subscriptions.sql](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/supabase/migrations/0018_harden_billing_subscriptions.sql), [intelligence.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/intelligence.ts), [intelligence-clients.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/components/intelligence/intelligence-clients.tsx), [billing/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/billing/page.tsx), [subscriptions/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/platform/subscriptions/page.tsx)
- **Fix:** Migration `0018` drops `tenant_subs_write`, restricts `tenant_subscriptions` writes to `public.is_platform_admin()`, and introduces `subscription_change_requests` (`pending` requests only from tenants; approval/rejection by Platform Admin). **Note:** `0018` is local only and has **not** been pushed to remote Supabase.

---

## Remaining Open Items

### ENV-001 (Medium): `SUPABASE_SERVICE_ROLE_KEY` Missing in `.env.local`
- **Impact:** `inviteUserAction` in [users.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/users.ts) requires `SUPABASE_SERVICE_ROLE_KEY` on the server.

### FUNC-001 (Medium): Partial Workflow Event Wiring & External Integrations
- **Status:** `project.created` now dispatches real workflows via [dispatcher.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/lib/workflows/dispatcher.ts) (supporting `create_notification`, `record_audit`, and `create_task`), while other triggers (`employee.created`, `lead.converted`, `task.overdue`, `leave.requested`, `invoice.overdue`, `deployment.failed`) remain to be wired. Live OAuth 2.0 and Stripe Checkout require external provider credentials.

### CODE-001 (Low): 5 ESLint Warnings
- Unused `CardDescription` import in `lead-detail-client.tsx` and 4 React Compiler `watch()` memoization warnings from `react-hook-form`.
