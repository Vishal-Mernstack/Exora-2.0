import { requireUser } from "../../lib/server/auth.js";
import { summaryFor } from "../../lib/server/ai.js";
import { generateSummary } from "../actions.js";
import { Shell, Header, Notice } from "../ui.js";
export const dynamic = "force-dynamic";
export default async function Dashboard({ searchParams }) {
  const user = await requireUser(),
    { notice } = await searchParams;
  const view = await summaryFor(user),
    m = view.metrics,
    totalLeads = Object.values(m.leads).reduce((a, b) => a + b, 0),
    totalTasks = Object.values(m.tasks).reduce((a, b) => a + b, 0);
  return (
    <Shell user={user} active="dashboard">
      <Header
        title="Overview"
        sub={
          (user.role === "admin"
            ? "Organization"
            : user.role === "manager"
              ? "Department"
              : "Your workspace") +
          " · " +
          m.date +
          " (IST)"
        }
      />
      <Notice notice={notice} />
      <div className="stat-grid">
        {[
          ["Team members", m.employees],
          ["Total leads", totalLeads],
          ["Tasks completed", m.tasks.completed],
          ["Overdue tasks", m.overdue],
        ].map(([label, value]) => (
          <section className="stat" key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </section>
        ))}
      </div>
      <div className="two-cols">
        <section className="panel">
          <h2>Sales pipeline</h2>
          {Object.entries(m.leads).map(([name, n]) => (
            <div className="barline" key={name}>
              <div>
                <span>{name.replaceAll("_", " ")}</span>
                <b>{n}</b>
              </div>
              <progress value={n} max={Math.max(1, totalLeads)} />
            </div>
          ))}
          <a href="/leads" className="link">
            View leads →
          </a>
        </section>
        <section className="panel">
          <h2>Task progress</h2>
          {Object.entries(m.tasks).map(([name, n]) => (
            <div className="barline" key={name}>
              <div>
                <span>{name.replaceAll("_", " ")}</span>
                <b>{n}</b>
              </div>
              <progress value={n} max={Math.max(1, totalTasks)} />
            </div>
          ))}
          <a href="/tasks" className="link">
            View tasks →
          </a>
        </section>
      </div>
      <section className="panel intelligence">
        <div className="panel-top">
          <div>
            <small className="ai-tag">{view.source}</small>
            <h2>Executive brief</h2>
          </div>
          {view.canGenerate && (
            <form action={generateSummary}>
              <button>Prioritize with AI</button>
            </form>
          )}
        </div>
        <p className="brief">{view.text}</p>
        {view.status === "cached" && (
          <p className="muted">
            AI ranked the next steps. Totals come from your dashboard. Priorities refresh on request
            after 15 minutes or when counts change.
          </p>
        )}
        {view.status === "busy" && notice !== "busy" && (
          <p className="muted">Generating priorities. Refresh shortly.</p>
        )}
        {view.status === "ready" && (
          <p className="muted">
            Share only your workspace counts with OpenRouter to rank two next steps.
          </p>
        )}
        {view.status === "disabled" && user.role === "admin" && (
          <p className="muted">
            AI is off. Configure the OpenRouter key on the server to enable priorities.
          </p>
        )}
        {view.status === "simple" && (
          <p className="muted">Fewer than two actions need ranking. No AI request is needed.</p>
        )}
      </section>
    </Shell>
  );
}
