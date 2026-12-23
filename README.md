# ControlHub — Multi-Tenant Business Operating System (Phase 1)

ControlHub is a production-minded, multi-tenant Business Operating System foundation for IT and software development companies, built with **Next.js App Router**, **TypeScript (strict mode)**, **Tailwind CSS**, and **Supabase (PostgreSQL + Auth + Row Level Security)**.

## Phase 1 Capabilities

- **Authentication & Session Management**: Sign-up, sign-in, sign-out, password reset, and email callback verification using `@supabase/ssr` cookie sessions and Next.js 16 `src/proxy.ts`.
- **Multi-Tenant Architecture**: Companies (`tenants`) and `tenant_memberships` with server-validated active workspace switching (`ch_active_tenant` HTTP-only cookie) and PostgreSQL Row Level Security (RLS).
- **Atomic Company Onboarding**: `create_company_with_owner` PostgreSQL RPC atomically creates the company, default settings, system roles (`company_owner`, `company_admin`, `department_manager`, `employee`), permission mappings, initial owner membership, and audit entry.
- **Role-Based Access Control (RBAC)**: Tenant-scoped `roles`, `permissions`, `role_permissions`, and `membership_roles` with custom role creation, permission matrix editing, privilege-escalation guards, and database-level **last active Company Owner protection**.
- **User & Invitation Management**: Real server-side Supabase Auth email invitations (`auth.admin.inviteUserByEmail`), invitation revocation, automatic pending-invitation acceptance, membership status management (`active` / `inactive` / `suspended`), and multi-role assignment.
- **Department Management**: Create, edit, assign same-tenant active managers (enforced via composite foreign key), and safely deactivate/reactivate departments.
- **Role-Specific Dashboards**: Distinct views backed by live database queries for Platform Super Admins, Company Owners / Admins, Department Managers, and Employees.
- **Immutable Audit Logging**: Append-only `audit_logs` table with automatic sensitive-key redaction (`password`, `token`, `secret`, `service_role`, etc.) and `REVOKE UPDATE, DELETE` from `anon` and `authenticated`.
- **Platform Super Admin Console**: Isolated `/platform/*` workspace for `platform_admins` showing platform-level tenant and user statistics without exposing private tenant business records.

## Tech Stack

- **Framework**: Next.js 16.5.3 (App Router, Turbopack, Cache Components)
- **Language**: React 19, TypeScript 5 (`strict: true`)
- **Styling & UI**: Tailwind CSS v4, Radix UI primitives, Lucide icons, Sonner toasts
- **Validation**: Zod + React Hook Form (`@hookform/resolvers`)
- **Backend & Auth**: Supabase PostgreSQL, Supabase Auth, `@supabase/ssr`, `@supabase/supabase-js`
- **Testing**: Vitest

## Project Structure

```text
├── supabase/
│   ├── migrations/
│   │   ├── 0001_initial_schema.sql      # Tables, composite FKs, indexes, updated_at triggers
│   │   ├── 0002_rls_and_helpers.sql     # SECURITY DEFINER helpers & strict RLS policies
│   │   └── 0003_functions_and_seed.sql  # Permission seed, auth trigger, last-owner triggers, RPCs
│   └── verify_rls.sql                   # Transactional RLS isolation verification script
├── src/
│   ├── actions/                         # Server Actions (tenant, users, departments, roles)
│   ├── app/                             # Next.js App Router pages & layouts
│   │   ├── auth/                        # Sign-in, sign-up, password reset, callback
│   │   ├── onboarding/company/          # New company creation
│   │   ├── app/                         # Tenant-scoped workspace routes
│   │   └── platform/                    # Platform Super Admin routes
│   ├── components/                      # Reusable UI primitives & feature client components
│   ├── lib/
│   │   ├── audit/                       # Audit logger & metadata sanitizer
│   │   ├── auth/                        # Server session/tenant context, RBAC helpers, constants
│   │   ├── supabase/                    # Browser, server, and server-only admin clients
│   │   └── validations/                 # Zod schemas
│   ├── proxy.ts                         # Next.js 16 request proxy for session refresh & route protection
│   ├── tests/                           # Vitest unit & security boundary tests
│   └── types/                           # Database TypeScript interfaces
└── .env.example                         # Environment variable template
```

## Setup Guide

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:

```bash
cp .env.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase Project URL (`https://<project-ref>.supabase.co`)
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Your Supabase publishable key
- `NEXT_PUBLIC_APP_URL`: Application base URL (e.g. `http://localhost:3000`)
- `SUPABASE_SERVICE_ROLE_KEY`: Server-only service-role key (used strictly on the server for `auth.admin.inviteUserByEmail`)

> **Security Note**: Never commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` to browser code.

### 3. Apply Database Migrations

Using the **Supabase CLI** (recommended):

```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

Or run the SQL files in order (`0001_initial_schema.sql`, `0002_rls_and_helpers.sql`, `0003_functions_and_seed.sql`) via the Supabase SQL Editor.

### 4. Configure Supabase Auth Redirect URLs

In your Supabase Dashboard under **Authentication → URL Configuration**:
- Set **Site URL** to `http://localhost:3000` (or your production domain).
- Add `http://localhost:3000/auth/callback` (and your production callback URL) to **Redirect URLs**.

### 5. Grant Initial Platform Super Admin (Optional)

Platform Super Admins are stored in `public.platform_admins` and cannot be self-assigned from the UI. After registering a user in Supabase Auth, promote them via SQL:

```sql
INSERT INTO public.platform_admins (user_id, role, is_active)
SELECT id, 'super_admin', true
FROM public.profiles
WHERE email = 'admin@yourplatform.com';
```

### 6. Run Locally

```bash
npm run dev
```

Visit `http://localhost:3000`.

## Verification, Linting & Tests

```bash
# Run unit & security boundary tests
npm test

# TypeScript strict check
npm run typecheck

# ESLint check
npm run lint

# Production build
npm run build
```

To verify PostgreSQL RLS isolation directly against your migrated database, execute `supabase/verify_rls.sql` in a SQL session (it runs inside `BEGIN; ... ROLLBACK;` so no test data persists).

## Deployment Guidance

1. Deploy to Vercel or any Node.js hosting supporting Next.js 16.
2. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_APP_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in your host's encrypted environment settings.
3. Ensure `NODE_ENV=production` so session and active-tenant cookies are set with `Secure`.
4. Configure custom SMTP in Supabase Auth for reliable production invitation and password-reset email delivery.

## Current Phase 1 Limitations

- **No External Integrations**: GitHub, GitLab, Jira, Slack, Google Workspace, and Tally integrations are intentionally deferred to future phases.
- **No File Storage**: Document uploads and S3/R2/Supabase Storage buckets are out of scope for Phase 1.
- **Notifications**: Top-bar notification bell is a Phase 1 UI placeholder.
- **Email Delivery**: User invitations require valid `SUPABASE_SERVICE_ROLE_KEY` and Supabase Auth SMTP configuration; if a user already has a ControlHub account, a pending workspace invitation is recorded for automatic acceptance on next sign-in.
