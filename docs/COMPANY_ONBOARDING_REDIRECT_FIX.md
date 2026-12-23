# Company Onboarding Redirect Fix Report

**Date:** 2026-12-23  
**Supabase Project:** `vsuhpriivhvaniuuyefw`

---

## 1. Exact Root Cause

1. **Stale App Router Prefetch + Client Redirect Race:**
   - In [src/app/onboarding/company/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/onboarding/company/page.tsx), `<Link href="/app/dashboard">` prefetched `/app/dashboard` before the user had any tenant membership, caching the server redirect back to `/onboarding/company` in the Next.js Client Router Cache.
   - In [src/actions/tenant.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/tenant.ts), `createCompanyAction` returned `{ success: true }` instead of issuing a server-side `redirect("/app/dashboard")`, while [src/components/onboarding/company-onboarding-form.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/components/onboarding/company-onboarding-form.tsx) called `router.push("/app/dashboard"); router.refresh();`, which hit the stale cached redirect / cancelled the client navigation.

---

## 2. Live Remote Database Verification (No Duplicate Company Created)

Read-only query against `vsuhpriivhvaniuuyefw` confirmed the existing company, owner membership, role, and profile are all intact:
- **Tenant ID:** `8b96311b-8f5e-49c5-93b9-9c76fecac6e4`
- **Tenant Name:** `Metro Mart Superstore Pvt Ltd` (`slug`: `metro-mart-superstore-pvt-ltd`, `status`: `active`)
- **Membership ID:** `bcd6fe06-6df3-443b-bf36-57c2bf746e48` (`status`: `active`)
- **User ID:** `2948c3e3-1907-4fb9-8e0e-b3b1fbb398ab`
- **Role:** `company_owner`
- **Profile Exists:** `1` (`missing_profiles_count = 0`)

---

## 3. Files Changed

- **[src/actions/tenant.ts](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/actions/tenant.ts)**:
  - Verified active owner membership in `tenant_memberships` for `session.userId` and `createdTenantId` before setting `ch_active_tenant`.
  - Added clear error message if membership verification fails without re-creating the company.
  - Revalidated `/`, `/app`, and `/app/dashboard`.
  - Moved `redirect("/app/dashboard")` **outside** the `try/catch` block so Next.js's `NEXT_REDIRECT` control-flow exception is never swallowed.
- **[src/components/onboarding/company-onboarding-form.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/components/onboarding/company-onboarding-form.tsx)**:
  - Removed conflicting `router.push("/app/dashboard"); router.refresh();` and `window.location.assign(...)`, allowing the Server Action's `redirect("/app/dashboard")` to drive navigation cleanly while still displaying `serverError` if `createCompanyAction` returns `{ success: false, error }`.
- **[src/app/onboarding/company/page.tsx](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/src/app/onboarding/company/page.tsx)**:
  - Added `prefetch={false}` on `<Link href="/app/dashboard" prefetch={false}>`.

---

## 4. Database Changes

None required for this redirect fix (existing schema and `create_company_with_owner` RPC in `0017` already create the tenant, `tenant_settings`, roles, `tenant_memberships`, `membership_roles`, and `audit_logs` atomically).

---

## 5. Tests & Build Verification

- `npm run lint`: **PASS** (exit `0`, 0 errors, 5 warnings)
- `npm run typecheck`: **PASS** (exit `0`)
- `npm run test`: **PASS** (exit `0`, 8 test files / 32 tests passed)
- `npm run build`: **PASS** (exit `0`, 60/60 static/dynamic routes built)
- **Note on Authenticated Browser Verification:** Automated CLI/unit/build checks and live remote database state (`Metro Mart Superstore Pvt Ltd`) are verified. Please sign in and open `/app/dashboard` in your browser to confirm your live session renders `Metro Mart Superstore Pvt Ltd` and persists across refresh.
