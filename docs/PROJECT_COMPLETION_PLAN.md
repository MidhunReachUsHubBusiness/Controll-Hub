# Control Hub — Master Implementation Plan

## Execution Sequence (Dependency-Ordered Batches)

1. **Batch 1 — Complete Phase 2.4 (Tasks) & Phase 2.5 (Attendance/Leave Enhancements)**
   - Migration `0012_tasks_attendance_leave_complete.sql`: `task_checklists`, `company_holidays`, `attendance_breaks`, `attendance_corrections`, `leave_balances`
   - Routes: `/app/tasks/[id]`, `/app/holidays`, enhanced `/app/tasks`, `/app/attendance`, `/app/leave`
2. **Batch 2 — Phase 3: Payroll & Compensation + Phase 4: Finance & Accounting**
   - Migration `0013_payroll_and_finance.sql`: `salary_structures`, `employee_compensations`, `payroll_runs`, `payslips`, `chart_of_accounts`, `tax_rates`, `invoices`, `invoice_items`, `expenses`, `payments`
   - Routes: `/app/payroll`, `/app/finance`, `/app/finance/invoices`, `/app/finance/expenses`, `/app/finance/accounts`, `/app/finance/reports`
3. **Batch 3 — Phase 5: Software Dev & DevOps + Phase 6: Support, Assets & Knowledge**
   - Migration `0014_dev_devops_support_assets_docs.sql`: `dev_repositories`, `dev_sprints`, `dev_deployments`, `support_tickets`, `ticket_comments`, `company_assets`, `asset_assignments`, `knowledge_articles`
   - Routes: `/app/dev`, `/app/devops`, `/app/support`, `/app/assets`, `/app/knowledge`
4. **Batch 4 — Phase 7: Integrations + Phase 8: Workflow Automation + Module O: Notifications**
   - Migration `0015_integrations_workflows_notifications.sql`: `integration_providers`, `tenant_integrations`, `integration_sync_logs`, `workflows`, `workflow_executions`, `notifications`, `announcements`
   - Routes: `/app/integrations`, `/app/workflows`, `/app/notifications`, `/app/announcements`
5. **Batch 5 — Phase 9: BI Analytics & AI Assistant + Phase 10: SaaS Commercialization**
   - Migration `0016_bi_ai_saas_plans.sql`: `subscription_plans`, `tenant_subscriptions`, `ai_conversations`, `ai_messages`
   - Routes: `/app/analytics`, `/app/assistant`, `/app/billing`, `/platform/plans`, `/platform/subscriptions`, `/api/health`, `/api/search`
   - Global search (`Cmd+K`/header search), live notification bell count, light/dark theme toggle
6. **Batch 6 — Supabase Migration Push, Security/Unit Tests, Build & Documentation**
   - Push `0012`–`0016` to remote Supabase `vsuhpriivhvaniuuyefw`
   - Verify all tables & RPCs live
   - Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`
   - Update `docs/PROJECT_COMPLETION_STATUS.md`, `docs/DATABASE_SCHEMA.md`, and `README.md`
