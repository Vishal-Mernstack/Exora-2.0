# Independently rendered dashboard panels

The production app is in `serverless-crm/`. The repository root still serves the sample ERP. Keep the CRM as the Vercel Root Directory for the authenticated dashboard.

## How the dashboard works

The Next.js shell checks the session and renders navigation, three independent sandboxed frames and a separate executive brief. The browser requests each frame from the CRM origin. Each route checks the session again, queries its own permitted counts and renders just one panel. Links and refresh controls belong to the shell, so they survive a failed renderer. Refresh targets only that frame.

| Dashboard frame | Authenticated CRM route | Data read | Eligible audience |
| --- | --- | --- | --- |
| HR | `/panels/hr` | Active user counts by role | Admins across the organization, managers in their own department |
| Sales | `/panels/sales` | Lead counts by stage | Admins, managers and employees within their permitted scope |
| Tasks | `/panels/tasks` | Status and overdue counts from one aggregation | Same access rules as sales |

Each frame is a separate serverless request. A database query has a 1.8 second server time limit. The whole panel handler has a 3.2 second deadline after invocation. A timeout, disabled panel, bad renderer reply or query failure returns a small HTTP 503 message inside that panel. An unauthenticated request returns 401. A signed-in employee requesting HR receives 403. A missing count is never presented as evidence of zero activity.

The executive brief reads sales and work only. It does not depend on HR. If the totals used for the brief cannot be verified, its own fallback replaces the brief. Dashboard panels and the brief capture independent snapshots. A concurrent edit can therefore produce short-lived differences between panels. Reload the overview to refresh every snapshot.

## Deployment options

**One project.** Existing deployments need no new settings. Each CRM endpoint loads its matching renderer from `panels/api/`. This keeps costs and latency down. The three panels have independent requests but share the Next.js build, authenticated server and hosting account. A bad build or a whole-site failure remains a shared risk.

**Separate releases.** To deploy HR independently, import this repository into another Vercel project with Root Directory `serverless-crm/panels`, framework preset Other and no custom build command. The Node functions in `api/` use only built-in packages. Set `PANEL_ID=hr` and a unique, random `HR_PANEL_TOKEN` of at least 32 characters on that project. Set the same server-side token and the full HTTPS function URL as `HR_PANEL_URL` on the CRM. Redeploy each changed project. No database, session or AI credentials belong on renderer projects.

Repeat only for panels that need separate releases. Each deployment can use a separate branch, rollout or rollback. Configure the project to build only the relevant sources when using a monorepo.

| Panel project | Allowed function | CRM URL variable | Matching private variable |
| --- | --- | --- | --- |
| `PANEL_ID=hr` | `/api/hr` | `HR_PANEL_URL` | `HR_PANEL_TOKEN` |
| `PANEL_ID=sales` | `/api/sales` | `SALES_PANEL_URL` | `SALES_PANEL_TOKEN` |
| `PANEL_ID=tasks` | `/api/tasks` | `TASKS_PANEL_URL` | `TASKS_PANEL_TOKEN` |

The CRM sends a version 1 POST containing the panel ID and aggregate counts. The renderer returns the matching ID, version and a restricted HTML fragment. The host validates the response, bounds its size and blocks scripts, forms, frame navigation and external resources using an iframe sandbox and a response policy. It never forwards browser cookies or redirects. Only use trusted renderer projects. A renderer controls how its data is displayed. A configured remote outage stays visible to the operator. Remove the corresponding URL and redeploy to return to local rendering.

## Outage drill

1. In a test deployment set `HR_PANEL_DISABLED=true` on the CRM and redeploy. Sign in as an administrator. Check that HR is unavailable while sales, tasks, navigation and the executive brief work. This flag disables the overview tile only. The Team page still works if its own data is available.
2. Restore the flag and redeploy. Click **Refresh** on the HR tile. Confirm in the browser network view that only `/panels/hr` refreshes. To reproduce a renderer outage without deploying the shell, stop a separately hosted test renderer, then restore it.
3. Test roles, timeouts, malformed responses and individual endpoint failures with `npm test`. Run `npm run build` and `npm run smoke` for production HTTP checks. CI checks department and owner queries against disposable MongoDB.

The dashboard panels are independently rendered. The full Leads, Tasks and Team editors still use the existing authenticated Next.js routes. A shared authentication or MongoDB outage can affect all workspaces. Access checks remain mandatory during outages. The sample ERP has a separate route error boundary to preserve its navigation.
