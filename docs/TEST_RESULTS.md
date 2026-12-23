# Control Hub — Executed Test & Check Results

All checks below were executed on **2026-12-23** against the current repository state without modifying source code.

---

## 1. Command Summary

| Check | Command | Exit Code | Result | Details |
|---|---|---|---|---|
| **ESLint** | `npm run lint` | `0` | **PASS (with warnings)** | 0 errors, 5 warnings (`lead-detail-client.tsx` unused `CardDescription`, 4 React Hook Form `watch()` memoization warnings) |
| **TypeScript** | `npm run typecheck` | `2` | **FAIL** | 57 TypeScript errors across 12 files (`TS2323`, `TS2393`, `TS2307`, `TS2339`) |
| **Unit Tests** | `npm run test` (`vitest run`) | `1` | **FAIL** | 7 files passed, 1 failed (`31 passed | 1 failed` out of `32` tests) |
| **Production Build** | `npm run build` (`next build`) | `1` | **FAIL** | Turbopack build failed with 6 errors |

---

## 2. Vitest Suite Breakdown

| Test File | Passed | Failed | Notes |
|---|---|---|---|
| `src/tests/rbac.test.ts` | 4 | 0 | Role priority, owner protection, role assignment rules |
| `src/tests/security-isolation.test.ts` | 4 | 0 | Client `createAdminClient` / `SUPABASE_SERVICE_ROLE_KEY` exclusion, `USING (true)` policy check |
| `src/tests/validations.test.ts` | 4 | 0 | Zod validation schemas |
| `src/tests/employees-phase2-1.test.ts` | 3 | 0 | Hierarchy cycle detection & employee validations |
| `src/tests/crm-phase2-2.test.ts` | 3 | 0 | CRM metrics & validations |
| `src/tests/projects-phase2-3.test.ts` | 3 | 0 | Project metrics & validations |
| `src/tests/phase2.test.ts` | 3 | 0 | Phase 2 helpers |
| `src/tests/enterprise-modules.test.ts` | 7 | 1 | `prevents employees without finance or payroll permissions...` failed with `TypeError: Cannot read properties of undefined (reading 'some')` at `src/lib/auth/rbac.ts:19` because `PERMISSIONS.PAYROLL_SELF` is `undefined` |

---

## 3. Missing Test Coverage

1. **No End-to-End (E2E) Browser Tests:** No Playwright or Cypress suite exists to test live two-company tenant isolation, login, onboarding, or UI forms end-to-end.
2. **No Automated Live RLS Integration Tests Against Supabase:** Existing RLS checks in `security-isolation.test.ts` are static file checks plus our manual PostgREST probe; authenticated cross-tenant JWT integration tests (Company A user attempting `SELECT`/`UPDATE`/`DELETE` on Company B rows) are not automated yet.
3. **No Server Action Integration Tests:** Actions in `src/actions/*.ts` are not yet covered by mocked or live integration tests.
