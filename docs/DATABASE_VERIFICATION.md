# Control Hub — Database Verification Report

**Verification Date:** 2026-12-23  
**Target Supabase Project:** `vsuhpriivhvaniuuyefw` (`https://vsuhpriivhvaniuuyefw.supabase.co`)  
**Verification Method:** Read-only PostgREST table probe via `@supabase/supabase-js` (`SELECT id ... LIMIT 1`) using `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` + static inspection of all 16 local SQL migration files (`0001`–`0016`).

---

## 1. Migration Status Summary

| Migration Range | Scope | Local Files | Remote DB Status |
|---|---|---|---|
| `0001` – `0003` | Core Multi-Tenancy, RBAC, RLS Helpers, Seed RPCs | 3 files | **Applied (12 tables live, RLS active)** |
| `0004` – `0007` | Phase 2 Permissions, Employees, CRM, Projects/Tasks, Attendance/Leave | 4 files | **Applied (26 tables live, RLS active)** |
| `0008` – `0011` | Phase 2.1–2.3 Enhancements & `convert_crm_lead_to_customer` overload cleanup | 4 files | **Applied** |
| `0012` | Task Checklists, Company Holidays, Attendance Corrections | 1 file | **NOT APPLIED (`PGRST205`)** |
| `0013` | Payroll & Finance (`employee_compensations`, `payroll_runs`, `payslips`, `chart_of_accounts`, `invoices`, `payments`, `expenses`) | 1 file | **NOT APPLIED (`PGRST205`)** |
| `0014` | Dev, DevOps, Support, Assets & Knowledge Base | 1 file | **NOT APPLIED (`PGRST205`)** |
| `0015` | Integrations, Workflows, Notifications & Announcements | 1 file | **NOT APPLIED (`PGRST205`)** |
| `0016` | BI Analytics Permissions, AI Assistant & SaaS Subscription Plans | 1 file | **NOT APPLIED (`PGRST205`)** |

---

## 2. Remote Table Verification Results (65 Expected Tables)

### Live on Remote Database (38 / 65 Tables — All Return `42501 permission denied` to `anon`)
- **Core / Phase 1 (12):** `profiles`, `tenants`, `tenant_memberships`, `departments`, `roles`, `permissions`, `role_permissions`, `membership_roles`, `invitations`, `audit_logs`, `tenant_settings`, `platform_admins`
- **Employees (2):** `employees`, `employee_documents_metadata`
- **CRM (11):** `crm_leads`, `crm_customers`, `crm_contacts`, `crm_opportunities`, `crm_pipeline_stages`, `crm_activities`, `crm_lead_sources`, `crm_notes`, `crm_followups`, `crm_tags`, `crm_lead_tags`
- **Projects & Tasks (8):** `projects`, `project_members`, `project_milestones`, `project_activities`, `tasks`, `task_assignees`, `task_comments`, `task_dependencies`
- **Attendance & Leave (5):** `attendance_records`, `timesheets`, `time_entries`, `leave_types`, `leave_requests`

### Missing from Remote Database (27 / 65 Tables — Return `PGRST205`)
- **Migration 0012 (3):** `task_checklists`, `attendance_corrections`, `company_holidays`
- **Migration 0013 (7):** `employee_compensations`, `payroll_runs`, `payslips`, `chart_of_accounts`, `invoices`, `payments`, `expenses`
- **Migration 0014 (6):** `dev_repositories`, `dev_sprints`, `dev_deployments`, `support_tickets`, `company_assets`, `knowledge_articles`
- **Migration 0015 (7):** `integration_providers`, `tenant_integrations`, `integration_sync_logs`, `workflows`, `workflow_executions`, `notifications`, `announcements`
- **Migration 0016 (4):** `subscription_plans`, `tenant_subscriptions`, `ai_conversations`, `ai_messages`

---

## 3. RLS & Policy Audit Findings

- **Tenant Isolation Helpers (`0002`):** `is_platform_admin()`, `is_tenant_member()`, `has_tenant_permission()`, `share_active_tenant()` are `SECURITY DEFINER` with `SET search_path = public`.
- **`USING (true)` Audit:** Only 3 non-tenant catalog tables use `USING (true)` for authenticated `SELECT`: `permissions`, `integration_providers`, `subscription_plans`. All tenant-owned tables enforce `tenant_id` membership/permission checks.
- **Policy Defect Found in `0016`:** `tenant_subs_write` on `tenant_subscriptions` permits tenant `billing.manage` to write directly to `tenant_subscriptions`. Should be restricted to `is_platform_admin()` (or `service_role` webhook) so tenants cannot self-activate paid tiers without payment.
