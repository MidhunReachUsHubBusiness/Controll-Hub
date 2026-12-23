# Project Rules — Unified IT Integration & Control Hub (Frontend)

## Stack & Conventions
- React 19 + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + React Router v8 (ESM-only).
- Configure design tokens strictly via `@import "tailwindcss";` and `@theme {}` inside `src/index.css`. Do NOT create `tailwind.config.js` or PostCSS config files.
- Use JavaScript (JSX) with clean JSDoc types for API response shapes so it matches standard MERN/Django codebases cleanly.
- Icons: `lucide-react`. Charts: `recharts`. State/server caching: `@tanstack/react-query` + lightweight React Context for Auth/Tenant/Role session.
- HTTP client: `axios` wrapped inside `src/services/http.js` with `withCredentials: true` (cookie-first sessions).

## Architecture Invariants
- All data fetching goes through `src/services/*`. UI components never call `fetch`/`axios` directly.
- Support dual data mode via `VITE_USE_MOCK=true|false`:
  - `true` uses `src/services/mockAdapter.js` with realistic MongoDB-style `_id`, `tenant_id`, and ISO timestamps.
  - `false` calls `VITE_API_BASE_URL` (compatible with Node.js/Express + MongoDB Atlas OR Django REST Framework).
- Permissions MUST be checked with granular action strings via `can(permission)` (e.g., `admin:users`, `read:reports`, `connectors:manage`, `approvals:execute`, `console:tenants`). Never scatter hardcoded role-name checks inside UI components.
- Never read or write raw auth tokens to `localStorage` in API mode. Never render real secrets in UI inputs after initial save (display masked placeholders like `••••••••`).
- Never use `dangerouslySetInnerHTML`. Never commit real keys; put placeholders only in `.env.example`.

## UI & UX Quality
- Enterprise SaaS layout: dark navy left sidebar (`#0F172A`), crisp light canvas (`#F8FAFC`), white surface cards (`#FFFFFF`), 1px subtle borders (`#E2E8F0`), primary royal blue (`#2563EB`), semantic status tokens (emerald/amber/red/sky).
- Responsive across desktop, tablet, and mobile (collapsible drawer sidebar on small screens).
- Every data view MUST handle loading skeletons, empty states, and recoverable error states with retry buttons.
- Sensitive actions (promoting/demoting Admins, rotating connector secrets, org-wide user offboarding) require an explicit confirmation modal with step-up password confirmation UI.

## Verification Loop
- After finishing each milestone, run `npm run lint` and `npm run build` and fix all errors before summarizing.
- Inspect the rendered screens in the browser preview (desktop + mobile widths) for console errors, overflow, contrast, and broken role-gating.