# Control Hub — Recommended Fix Plan

Do **not** deploy until Priorities 1–4 are completed and verified.

---

## Priority 1 — Fix Compilation, Duplicate Exports & Type Errors (Immediate)
1. **Remove duplicate exports:**
   - `src/actions/attendance.ts`: Remove the duplicate `createHolidayAction` and `deleteHolidayAction` definitions (lines 421–467).
   - `src/actions/projects.ts`: Remove the duplicate `addTaskChecklistItemAction` and `toggleTaskChecklistItemAction` definitions (lines 708–757).
2. **Fix `logAuditEvent` imports and `ActiveTenantContext` property names:**
   - Update `src/actions/automation.ts` and `src/actions/intelligence.ts` to import `logAuditEvent` from `@/lib/audit/logger` and pass `{ tenantId, actorUserId, actorEmail, scope: "tenant", ... }`.
   - Replace `context.tenantId` → `context.activeTenant.id`, `context.user.id` → `context.userId`, and `context.tenantName` → `context.activeTenant.name` in `src/actions/automation.ts`, `src/actions/intelligence.ts`, and the 6 pages (`/app/analytics`, `/app/assistant`, `/app/billing`, `/app/integrations`, `/app/notifications`, `/app/workflows`).
3. **Fix `PERMISSIONS.PAYROLL_VIEW_SELF` & `hasPermission` guard:**
   - Replace `PERMISSIONS.PAYROLL_SELF` with `PERMISSIONS.PAYROLL_VIEW_SELF` in `src/components/layout/workspace-shell.tsx` and `src/tests/enterprise-modules.test.ts`.
   - Add `if (!required) return false;` in `src/lib/auth/rbac.ts` `hasPermission()`.

## Priority 2 — Harden Billing RLS Before Applying Migrations
1. Update `supabase/migrations/0016_bi_ai_saas_plans.sql` (`tenant_subs_write` policy) so only `public.is_platform_admin()` (or server `service_role`) can mutate `tenant_subscriptions.status = 'active'` directly, preventing tenants from self-activating paid plans without payment verification.
2. Update `selectTenantPlanAction` in `src/actions/intelligence.ts` accordingly.

## Priority 3 — Apply & Verify Migrations `0012`–`0016` on Supabase (`vsuhpriivhvaniuuyefw`)
1. Push `0012`–`0016` in order to `vsuhpriivhvaniuuyefw` (via Supabase CLI outside sandbox or Supabase SQL Editor).
2. Re-run the PostgREST table probe across all **65 tables** and confirm `0` missing (`PGRST205`) tables.

## Priority 4 — Re-Run Full Verification Gate
1. Run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build` — require exit code `0` across all four.
2. Remove unused import warning in `src/components/crm/lead-detail-client.tsx`.

## Priority 5 — Environment, Workflow Wiring & E2E Testing
1. Add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` and Vercel server environment variables to enable `inviteUserAction`.
2. Wire `dispatchWorkflowEvent()` from business mutations (employee creation, lead conversion, project creation) and implement `create_task` workflow action.
3. Execute manual or Playwright two-company tenant isolation tests against the live Supabase database.
