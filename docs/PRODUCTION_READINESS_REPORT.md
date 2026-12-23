# Control Hub — Production Readiness Report

**Last Updated:** 2026-12-23  
**Local Build & Test Status:** `lint`, `typecheck`, `test`, and `build` all pass locally (exit `0`).  
**Production Deployment Readiness:** **Requires remaining configuration & remote migration `0020` before production launch.**

---

## 1. Remaining Items Before Production Launch

1. **Apply Local Migration `0020` Remotely:** [0020_atomic_subscription_review_rpc.sql](file:///e:/FILES/Documents/Reach%20Us/Controll-Hub/supabase/migrations/0020_atomic_subscription_review_rpc.sql) adds `review_subscription_change_request(uuid, text)` for atomic Platform Admin approval + subscription activation. It has not been pushed to remote Supabase yet.
2. **Configure Server-Only `SUPABASE_SERVICE_ROLE_KEY`:** Required in `.env.local` (for local testing) and Vercel server environment variables so `inviteUserAction` (`auth.admin.inviteUserByEmail`) can send real invitations.
3. **Configure Supabase Auth URL Allowlist & SMTP:** Set Site URL and Redirect URLs (`/auth/callback`) in Supabase Dashboard, plus production SMTP for email verification and password reset.
4. **External Integrations & Payment Provider (Future / Credential-Gated):**
   - Integrations Hub stores redacted non-secret metadata only; live OAuth 2.0 handshakes and webhook syncs require provider client IDs/secrets.
   - Billing uses Platform Admin approval of `subscription_change_requests`; automated self-serve checkout requires Stripe API keys and webhook secret verification.
5. **Remaining Workflow Event Triggers:** `project.created`, `employee.created`, and `lead.converted` dispatch active workflows; `task.overdue`, `leave.requested`, `invoice.overdue`, and `deployment.failed` still require scheduled/event wiring.
6. **End-to-End Browser Verification:** Run an authenticated two-company isolation test in a live browser session (User A in Company A cannot read/mutate Company B data).

