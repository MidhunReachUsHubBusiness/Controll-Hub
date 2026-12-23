# Batch 1 — Critical Code Repair Report

**Date:** 2026-12-23

---

## 1. Problems Fixed & Files Changed

1. **Duplicate Server Actions Removed:**
   - [src/actions/attendance.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/attendance.ts): Kept single implementation of `createHolidayAction` and `deleteHolidayAction`.
   - [src/actions/projects.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/projects.ts): Kept single implementation of `addTaskChecklistItemAction` and `toggleTaskChecklistItemAction`.
2. **Broken Audit Imports & `ActiveTenantContext` Mismatches Fixed:**
   - [src/actions/automation.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/automation.ts), [src/actions/intelligence.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/intelligence.ts): Updated to `logAuditEvent` from `@/lib/audit/logger` and replaced `context.tenantId` / `context.user.id` / `context.tenantName` with `context.activeTenant.id` / `context.userId` / `context.activeTenant.name`.
   - [src/app/app/analytics/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/analytics/page.tsx), [src/app/app/assistant/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/assistant/page.tsx), [src/app/app/billing/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/billing/page.tsx), [src/app/app/integrations/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/integrations/page.tsx), [src/app/app/notifications/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/notifications/page.tsx), [src/app/app/workflows/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/app/workflows/page.tsx): Updated to `context.activeTenant.id`, `context.userId`, and `context.activeTenant.name`.
3. **Payroll Permission & RBAC Guard Fixed:**
   - [src/components/layout/workspace-shell.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/components/layout/workspace-shell.tsx) & [src/tests/enterprise-modules.test.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/tests/enterprise-modules.test.ts): Replaced `PERMISSIONS.PAYROLL_SELF` with `PERMISSIONS.PAYROLL_VIEW_SELF`.
   - [src/lib/auth/rbac.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/lib/auth/rbac.ts): Hardened `hasPermission()` to return `false` for falsy/non-string/empty inputs instead of throwing.
4. **Company Onboarding Profile & Redirect Fixes:**
   - See [COMPANY_ONBOARDING_REDIRECT_FIX.md](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/docs/COMPANY_ONBOARDING_REDIRECT_FIX.md) and migration `0017_fix_profile_recovery_and_onboarding.sql` (already applied to `vsuhpriivhvaniuuyefw` prior to Batch 1).

---

## 2. Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---|---|
| `npm run lint` | `0` | Passed (0 errors, 5 pre-existing warnings) |
| `npm run typecheck` | `0` | Passed (0 errors) |
| `npm run test` | `0` | Passed (8 test files, 32/32 tests passed) |
| `npm run build` | `0` | Passed (Next.js 16.5.3 Turbopack build succeeded) |

---

## 3. Remaining Work (Not Part of Batch 1)

- Harden `tenant_subs_write` RLS policy (`SEC-001`) in a future migration so tenants cannot self-activate paid subscriptions without payment verification.
- Add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` and Vercel env for `inviteUserAction`.
- Wire event-driven workflow triggers (`FUNC-001`) and live OAuth/Stripe integrations.
