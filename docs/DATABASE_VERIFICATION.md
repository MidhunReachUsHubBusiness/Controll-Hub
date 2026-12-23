# Control Hub — Database Verification Report

**Last Verified:** 2026-12-23  
**Target Supabase Project:** `vsuhpriivhvaniuuyefw` (`https://vsuhpriivhvaniuuyefw.supabase.co`)

---

## 1. Migration Status Summary

| Migration Range | Scope | Local Files | Remote DB Status |
|---|---|---|---|
| `0001` – `0011` | Core Multi-Tenancy, RBAC, Employees, CRM, Projects/Tasks, Attendance/Leave | 11 files | **Applied & Verified** |
| `0012` – `0016` | Task Checklists, Holidays, Payroll, Finance, Dev/DevOps, Support/Assets/Knowledge, Integrations, Workflows, Notifications, BI/AI, SaaS Plans | 5 files | **Applied (`db push`)** |
| `0017` | Profile Backfill, `profiles_insert_own_policy`, `ensure_current_user_profile()`, `create_company_with_owner` recovery | 1 file | **Applied & Verified** (`missing_profiles_count = 0`) |
| `0018` | Billing RLS Hardening (`tenant_subs_platform_admin_write`, `subscription_change_requests`) | 1 file | **Applied & Verified** |
| `0019` | Restore `authenticated` table privileges (`SELECT, INSERT, UPDATE, DELETE`) while keeping `audit_logs` append-only and `platform_admins` / catalogs read-only | 1 file | **Applied & Verified** (`role_table_grants`) |
| `0020` | Atomic `review_subscription_change_request(uuid, text)` Platform Admin RPC | 1 file | **LOCAL ONLY — Not yet applied remotely** |

---

## 2. Authenticated Role Table Grants & RLS Verification

- Verified `information_schema.role_table_grants` on `vsuhpriivhvaniuuyefw` for `grantee = 'authenticated'`:
  - `audit_logs`: `INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE` (immutable: no `UPDATE`/`DELETE`)
  - `platform_admins`, `permissions`: `REFERENCES, SELECT, TRIGGER, TRUNCATE` (read-only)
  - `tenant_memberships`, `tenants`, `profiles`, `membership_roles`, `roles`, `role_permissions`, `tenant_subscriptions`, `subscription_change_requests`: `SELECT, INSERT, UPDATE, DELETE` governed by strict RLS policies.
- Confirmed `Metro Mart Superstore Pvt Ltd` (`8b96311b-8f5e-49c5-93b9-9c76fecac6e4`) exists with active `company_owner` membership (`bcd6fe06-6df3-443b-bf36-57c2bf746e48`) and profile for user `2948c3e3-1907-4fb9-8e0e-b3b1fbb398ab`.
