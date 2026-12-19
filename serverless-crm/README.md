# EXORA — Serverless CRM (lean MVP)

This directory contains a separate Next.js app for shared sales and task management. The repository root runs the original Exora ERP demo. The CRM starts with a new database and does not import browser demo records. Run the commands below from `serverless-crm/`.

## Scope
- Next.js 16 App Router, React server-rendered UI, Server Actions, Node runtime, MongoDB Atlas.
- Admin: company overview, add departments, create manager/employee accounts, deactivate accounts; all leads/tasks.
- Manager: department overview, team roster, create/transfer leads only to own department, assign tasks within department.
- Employee: only assigned records within own department; change lead/task statuses and request personal aggregate summaries.
- Leads: untouched → callback/interested/not interested/converted; transfer resets status to untouched.
- Tasks: open/in progress/completed, due dates and overdue counts.
- Dashboard: computed metrics from MongoDB, not sample figures.
- AI: optional OpenRouter free model; scoped numeric aggregates only, no emails/names/notes; no autonomous writes. Rule-based summaries need only the database. AI disabled by default.
- One organization per deployment; no payroll, recruitment, marketing, file storage, automated email or scheduled jobs included.

## Local development

Requirements: Node.js 22 or newer, npm, MongoDB Atlas account or a local MongoDB instance. Copy and edit environment file:

```sh
npm ci
cp .env.example .env.local
```

Windows PowerShell: `Copy-Item .env.example .env.local`.

Set the MongoDB connection string, database name, one-time admin email and a strong temporary password in .env.local. Use a restricted database user for this database; do not use a MongoDB cluster admin credential. Set Atlas network access appropriately (never assume a publicly reachable DB is safe just because the app is serverless).

```sh
npm run setup
npm run dev
```

Open http://localhost:3000. Sign in with your bootstrap admin credentials, change your password, sign in again, then create employees and managers from Team. Remove BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD from .env.local after success. Never upload them to Vercel. The setup script creates indexes/departments and will not overwrite an existing admin.

## Optional external AI

The existing standalone adapter targets OpenRouter. Keep it disabled while the repository uses the Lovable gateway policy in [AGENTS.md](../AGENTS.md). Before enabling an external provider, align the adapter and the project policy. No external AI service is required for normal use.
By default the deterministic report is enabled with zero LLM calls. Only after the organization approves sending aggregate operational counts externally:
- Create an OpenRouter API key with an appropriate spending limit.
- Set AI_ENABLED=true, OPENROUTER_API_KEY, AI_MODEL=openrouter/free (or an available chat model whose exact ID ends in :free), AI_DAILY_LIMIT=10.
- The application rejects paid model IDs; no paid fallback is configured. Provider free availability, quota, terms and data handling may change. Review privacy/retention before enabling.
- Cached summaries are scoped and keyed by metrics/model and expire after 15 minutes. No automatic polling or background jobs. Max 3 generation attempts per user per hour and configurable global cap per UTC day (default 10). If unavailable, the deterministic report remains.

## Vercel deployment

1. Select the Git branch containing the CRM. Set the Vercel **Root Directory** to `serverless-crm`. The root app is the original demo. Keep `.env.local` and dependencies out of Git.
2. Select the Next.js preset and Node 22 or newer. Use the included npm lockfile. This app needs no separate API server, Redis instance or scheduled job.
3. Run npm run setup **locally** against the intended Atlas database. Use a separate test database for preview deployment. Store only MONGODB_URI, MONGODB_DB and optional AI settings in Vercel Environment Variables (Production). Do not expose keys via NEXT_PUBLIC_.
4. Deploy. Sign in on HTTPS, verify first-login password change, check role isolation with three test accounts.
5. Confirm Atlas network rules and connection capacity, Vercel security/spend protection, backups, logs and operational policies before using real data.

Vercel Hobby is personal/non-commercial only; use it strictly for eligible personal testing. Review current commercial terms and usage rates before rolling out to a business. CRM staff accounts are not Vercel deploy seats. Atlas free tier has storage/throughput limits, no automatic production backup guarantee. Free models have quotas. Do not promise zero cost in production.

## Security implementation
- Passwords salted with scrypt (N=32768, r=8, p=3 per OWASP alternatives); temporary credentials must be changed.
- 256-bit opaque session tokens, hashed in MongoDB, 8-hour expiry, HTTP-only secure production cookies with SameSite=Lax, auth version checks and account deactivation.
- No public registration. Accounts are created by admin only. Bootstrap admin is deliberately not editable/deactivatable through UI.
- Every privileged mutation checks current role and scope from database, not browser fields. Object IDs and field enums validated; fixed query shapes.
- Version-based atomic lead/task changes with inline history. Retain newest 100 events per record; managers/admins see latest 10 in UI. This is not a permanent tamper-proof audit store. Account/department operations write separate audit events (not transactional).
- Distributed fixed-window login throttling (per account and per trusted Vercel IP; local environment uses a shared fingerprint). Enable edge/WAF protections for production.
- CSP nonce generated per request; frame denial, no-sniff, no-referrer, restricted permissions, private/no-store, browser source maps disabled. Next.js Server Actions default same-origin checks retained, no broad allowed origins.
- No browser localStorage, no sensitive server modules in client imports; client framework JS remains necessary.
- Bounded paging and reused MongoClient per warm instance.

## Verification and limits

```sh
npm test
npm run build
npm run smoke
npm audit --omit=dev
```

14 pure-unit assertions check role scopes, cross-department assignments, invalid inputs, aggregate summaries, password hashing and opaque token generation. Production build and unauthenticated HTTP redirects/CSP/login page were smoke-tested. There is no live Atlas credential, so authenticated integration, concurrency, backup/restore and real external LLM output are not verified. Do not use confidential customer/HR data before completing those checks.

MVP intentionally uses custom minimal DB sessions to avoid an additional identity bill. For production review, add MFA, secure password reset/recovery and administrative account recovery, central audit/alerting, immutable audit retention, DB least-privilege and backups. Task reassignment and lost-account recovery are not exposed; handle through authorized admin ops until implemented. Manager accounts cannot alter other user roles. Lead/task lists paginate up to 30 records, team/assignee selectors cover up to 300 accounts. No load test has yet established capacity for 200 simultaneous users.

Read:
- https://vercel.com/legal/terms
- https://vercel.com/pricing
- https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/
- https://openrouter.ai/collections/free-models/
- https://nextjs.org/docs/app/guides/authentication
- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
