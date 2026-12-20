# Exora serverless CRM

## Upgrade for existing installations

Before rolling out this version, back up your database and test on a copy. From this directory, run `npm ci` and `npm run setup` with the temporary setup identity described in [DATABASE.md](DATABASE.md). This updates the validators for department policies and manual confirmations. Give the runtime identity update access on departments, remove setup credentials and deploy the updated app. Older validators reject new policy saves and manual previews.

## Dashboards and feature access

| Account | Default dashboard |
| --- | --- |
| Admin | Organization totals, workload, recruitment, attendance, AI and feature settings |
| Human Resources manager | Shared HR inbox, interview stages, department register, team and workload |
| Human Resources employee | Shared recruitment queue, personal tasks and attendance |
| Sales manager | Sales pipeline, department work, team and follow-ups |
| Other manager | Department tasks, workload, attendance and enabled CRM panels |
| Employee | Personal work, leads and attendance |
| Student | Personal assignments and attendance |

HR requires membership in the seeded **Human Resources** department. An account label such as HR Manager alone has no effect. HR referrals cross department boundaries for authorized HR staff and administrators. Other staff see only their own submissions. HR accounts start with Leads switched off.

Under **Feature access**, select a department and role, click **Load settings**, tick the tools to allow and click **Save access**. The next request uses the new policy, even for an existing session. Already displayed content remains visible until navigation or refresh. Admins always retain full access. Each selection controls a whole module. Assignment pickers still list eligible owners when the team directory is off. Turning off Tasks for a recipient hides their tasks, so keep that tool on for people expected to complete work.

To add a module, register its route ID, display name, allowed roles and group in `lib/features.mjs`. Leave standard false for opt-in tools. Add its icon, implement its page and guard the page and every server action with `requireFeature(id)`. Guard data reads with `check(user, id)` and the appropriate record scope. Add tests for disabled access, including any panels or commands. An admin can then grant it without storing arbitrary URLs or executable code. Existing custom policies keep their explicit selection.

**Tasks → Board** supports dragging cards across To do, In progress and Done. On a phone swipe sideways for more columns or choose **Move** on a card. Select its title for details and reassignment. Each lane pages independently in groups of 20. A plus sign means more matches. Switch to **List** for the table.

**AI chat** answers individual questions about current enabled modules. Try “List overdue tasks”, “Show workload by owner”, “Who is absent?”, “How many interviews are scheduled?” or “What should I prioritize today?”. Managers see their own department, with the referral exception described above. Current totals are calculated locally. A request for priorities may use OpenRouter. Chat and the executive brief share spend limits and cache ranked results separately. Cloud requests contain counts and action codes only. Local answers continue with AI switched off. Chat keeps up to ten exchanges in the current view. It has no general database query or write capability. Use **Assistant** to review and confirm supported changes.

See [the security and deployment checklist](SECURITY.md).

Read [Commands, HR referrals and attendance](OPERATIONS.md) for the new workflows and database upgrade.

See the [dashboard architecture and outage drill](PANELS.md) for HR, sales and task isolation.

This directory contains a separate Next.js app for shared sales and task management. The repository root runs the original Exora ERP demo. The CRM starts with a new database and does not import browser demo records. Run the commands below from `serverless-crm/`.

## Scope
- Next.js 16 App Router, React server-rendered UI, Server Actions, Node runtime, MongoDB Atlas.
- Admin: company overview, add departments, create manager, employee and student accounts, deactivate accounts; all leads/tasks.
- Manager: department overview, team roster, create/transfer leads only to own department, assign tasks within department.
- Employee: only assigned records within own department; change statuses and review personal work.
- Leads: untouched → callback/interested/not interested/converted; transfer resets status to untouched.
- Tasks: open/in progress/completed, due dates and overdue counts.
- Dashboard: computed metrics from MongoDB, not sample figures.
- AI: optional OpenRouter free model; scoped numeric aggregates only, no emails/names/notes; no autonomous writes. Rule-based summaries need only the database. AI disabled by default.
- One organization per deployment; internal candidate referrals only. No payroll, full recruiting suite, marketing, file storage, automated email or scheduled jobs included.

## Finding work

Use **Dashboard** to open unfinished tasks by due date, overdue work, callbacks and new leads. Open **Leads** or **Tasks** to search and filter. Choose **Edit** on a record to change status, review activity or reassign work if your role permits it. The **Assistant** opens example commands for editing. On a phone, open **Menu** for navigation and account controls. Search text is part of the page URL, so keep confidential notes and credentials out of searches.

## Local development

Requirements: Node.js 22 or newer, npm, MongoDB Atlas account or a local MongoDB instance. Copy and edit environment file:

```sh
npm ci
cp .env.example .env.local
```

Windows PowerShell: `Copy-Item .env.example .env.local`.

Set the MongoDB connection string, database name, one-time admin email and a strong temporary password in .env.local. See the [database guide](DATABASE.md) for setup and runtime permissions. Use a restricted database user for this database. Do not use a MongoDB cluster admin credential. Set Atlas network access appropriately (never assume a publicly reachable DB is safe just because the app is serverless).

```sh
npm run setup
npm run dev
```

Open http://localhost:3000. Sign in with your bootstrap admin credentials, change your password, sign in again, then create employees and managers from Team. Remove BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD from .env.local after success. Never upload them to Vercel. The setup script creates indexes/departments and will not overwrite an existing admin.

## OpenRouter cloud summaries

After the database and user account are ready, add one server variable to `.env.local` or `.env` in this directory. For Vercel, set it under Project Settings → Environment Variables. Use the [OpenRouter key page](https://openrouter.ai/keys). Never put a real key in the template or a public variable.

```dotenv
OPENROUTER_API_KEY=your_private_key_here
```

Restart the development server or redeploy. If upgrading from the older example, delete the old `AI_ENABLED=false` line to opt in. An explicit false disables requests even with a key. The old `AI_MODEL` value is ignored. Leave the key unset for local summaries only.

1. Sign in as an admin or a non-HR manager with Leads and Tasks enabled. Open **Dashboard → Executive brief**. HR managers can request priorities in **AI chat**.
2. When there are two or more action types, select **Prioritize with AI**. For a test workspace, create an overdue open task and a lead awaiting a callback. Loading a page never spends a request.
3. The server sends scoped numerical counts and fixed action codes. It sends no staff identifiers, customer fields, notes or credentials in the prompt. GPT-OSS chooses the order of two eligible actions. The server formats those actions alongside database totals, without exposing arbitrary generated text.
4. Only `openai/gpt-oss-20b:free` is requested. Price ceilings are zero, alternate providers are disabled, and the request excludes providers flagged for data collection. If a matching route is unavailable, or if generation fails, the local brief remains. Review provider terms before sharing even aggregate data.
5. The service reuses successful priorities for 15 minutes by scope, counts and date. It limits attempts to three per user per hour and 20 total per UTC day. Optional `AI_DAILY_LIMIT` accepts 1–50. Zero turns off generation. Provider quotas are separate. Repeated calls do not retry automatically.

The CRM uses its own OpenRouter integration. No changes are required to the original browser demo. For an access warning, check the project environment and key. A limit notice can indicate app or provider throttling. When a response cannot be verified, the next manual request can try again.

## Vercel deployment

1. Select the Git branch containing the CRM. Set the Vercel **Root Directory** to `serverless-crm`. The root app is the original demo. Keep `.env.local` and dependencies out of Git.
2. Select the Next.js preset and Node 22 or newer. Use the included npm lockfile. This app needs no separate API server, Redis instance or scheduled job.
3. Run npm run setup **locally** against the intended Atlas database. Use a separate test database for preview deployment. Store only MONGODB_URI, MONGODB_DB and optional AI settings in Vercel Environment Variables (Production). Do not expose keys via NEXT_PUBLIC_.
4. Deploy. Sign in on HTTPS, verify first-login password change, check role isolation with four test accounts including a student.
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
- Small browser components handle board dragging and chat. Database calls, authorization, provider keys and model requests stay on the server.
- Bounded paging and reused MongoClient per warm instance.

## Verification and limits

```sh
npm test
npm run build
npm run smoke
npm audit --omit=dev
```

The test suite checks authorization, database configuration, schema preflight and AI behavior with simulated provider responses. CI uses a disposable local MongoDB for migration and concurrency checks. The smoke test covers anonymous redirects, login and headers. Successful tests do not verify production Atlas permissions, live model availability, recovery or capacity.

MVP intentionally uses custom minimal DB sessions to avoid an additional identity bill. For production review, add MFA, secure password reset/recovery and administrative account recovery, central audit/alerting, immutable audit retention, DB least-privilege and backups. Use Tasks to reassign unfinished work. Lost-account recovery still requires authorized admin operations. Manager accounts cannot alter other user roles. Lead/task lists paginate up to 30 records, team/assignee selectors cover up to 300 accounts. No load test has yet established capacity for 200 simultaneous users.

Read:
- https://vercel.com/legal/terms
- https://vercel.com/pricing
- https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/
- https://openrouter.ai/openai/gpt-oss-20b:free
- https://nextjs.org/docs/app/guides/authentication
- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
