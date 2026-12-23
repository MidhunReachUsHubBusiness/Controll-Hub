# Control Hub — Feature Completion Matrix

Classification Legend:
- **Not Started** | **In Progress** | **Implemented** | **Locally Tested** | **Remote Database Verified** | **Production Verified** | **Blocked**

| Module | Feature / Capability | Status | Evidence / Blocker |
|---|---|---|---|
| **Auth & Sessions** | Sign-up, Sign-in, Password Reset, SSR `proxy.ts` | **Remote Database Verified** | `0001`–`0003` live on `vsuhpriivhvaniuuyefw`; SSR `cookies()` verified |
| **Auth & Invitations** | User Invitations (`inviteUserAction`) | **Blocked** | Requires `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` / Vercel |
| **Multi-Tenancy & RBAC** | Tenants, Switcher, Roles, Permissions, Audit Logs | **Remote Database Verified** | Live on `vsuhpriivhvaniuuyefw`; `rbac.test.ts` & `security-isolation.test.ts` pass |
| **Platform Admin** | Platform Dashboard, Companies, Users, Audit | **Remote Database Verified** | Server-guarded by `requirePlatformAdmin()`, tables live |
| **Employees & HR** | Directory, Profiles, Hierarchy, Self-Service | **Remote Database Verified** | `0004`/`0008` live; `employees-phase2-1.test.ts` passes |
| **Departments** | Department CRUD & Manager Assignment | **Remote Database Verified** | Live on `vsuhpriivhvaniuuyefw` |
| **CRM & Sales** | Leads, Customers, Contacts, Pipeline, Conversion, Reports | **Remote Database Verified** | `0005`/`0009`/`0011` live; `crm-phase2-2.test.ts` passes |
| **Projects** | Projects, Members, Milestones, CRM Linking, Reports | **Remote Database Verified** | `0006`/`0010` live; `projects-phase2-3.test.ts` passes |
| **Tasks** | Kanban/List, Assignees, Comments, Checklists | **Blocked** | Build fails (duplicate actions in `projects.ts`); `task_checklists` missing on remote DB (`0012`) |
| **Attendance & Leave** | Check-in/out, Timesheets, Leave Requests, Holidays | **Blocked** | Build fails (duplicate actions in `attendance.ts`); `0012` missing on remote DB |
| **Payroll** | Compensation, Payroll Runs, Payslips (cents math) | **Implemented** | Code & unit math tests pass, but `0013` not on remote DB and `PAYROLL_SELF` bug in sidebar |
| **Finance & Accounting** | Chart of Accounts, Invoices, Expenses | **Implemented** | Code & unit math tests pass, but `0013` not on remote DB |
| **Software Dev & DevOps** | Repositories, Sprints, Deployments | **Implemented** | Code implemented, `0014` not on remote DB |
| **Support, Assets & Docs** | Support Tickets, Assets, Knowledge Base | **Implemented** | Code implemented, `0014` not on remote DB |
| **Integrations Hub** | Provider Catalog, Config Redaction, Sync Logs | **Blocked** | `automation.ts` & `/app/integrations` fail typecheck/build; `0015` not on remote DB; no live OAuth |
| **Workflow Automation** | Declarative Rules & Dry-Run Execution | **Blocked** | `automation.ts` & `/app/workflows` fail typecheck/build; `0015` not on remote DB; event triggers not wired |
| **Notifications** | Personal Notifications & Announcements | **Blocked** | `automation.ts` & `/app/notifications` fail typecheck/build; `0015` not on remote DB |
| **Executive BI & AI** | Cross-Module Analytics & Grounded AI Assistant | **Blocked** | `intelligence.ts`, `/app/analytics`, `/app/assistant` fail typecheck/build; `0016` not on remote DB |
| **SaaS Plans & Billing** | Tenant Billing UI & Platform Plans/Subscriptions | **Blocked** | `intelligence.ts`, `/app/billing` fail typecheck/build; `0016` not on remote DB; RLS self-activation risk |
| **Deployment Readiness** | Health Endpoint `/api/health`, Production Build | **Blocked** | `npm run build` fails with 6 Turbopack errors |
