import { CommandBox } from "../command-box.js";
import { requireUser } from "../../lib/server/auth.js";
import { summaryFor } from "../../lib/server/ai.js";
import { generateSummary } from "../actions.js";
import { Shell, Header, Notice } from "../ui.js";
export const dynamic = "force-dynamic";
import { Suspense } from "react";
import { dayKey } from "../../lib/policy.mjs";
import { bounded } from "../../lib/server/panel-runtime.js";

const panels = [
  { id: "sales", title: "Sales pipeline", link: "/leads", action: "View leads" },
  { id: "tasks", title: "Task progress", link: "/tasks", action: "View tasks" },
  { id: "hr", title: "Human resources", link: "/team", action: "View team" },
];

function Panel({ item }) {
  const { id, title, action, link } = item;
  return (
    <section className={"panel domain-panel " + id} aria-labelledby={id + "-title"}>
      <div className="panel-top">
        <h2 id={id + "-title"}>{title}</h2>
        <a
          className="refresh"
          href={"/panels/" + id}
          target={"exora-" + id}
          aria-label={"Refresh " + title}
        >
          ↻ Refresh
        </a>
      </div>
      <iframe
        sandbox=""
        title={title}
        name={"exora-" + id}
        src={"/panels/" + id}
        referrerPolicy="no-referrer"
      />
      <a className="link" href={link}>
        {action} →
      </a>
    </section>
  );
}

export default async function Dashboard({ searchParams }) {
  const user = await requireUser(),
    { notice } = await searchParams;
  const label =
    user.role === "admin"
      ? "Organization"
      : user.role === "manager"
        ? "Department"
        : "Your workspace";
  return (
    <Shell user={user} active="dashboard">
      <Header title="Overview" sub={label + " · " + dayKey() + " (IST)"} />
      <Notice notice={notice} />
      <CommandBox user={user} />
      <div className="domain-grid">
        {panels
          .filter((item) =>
            user.role === "student"
              ? item.id === "tasks"
              : item.id !== "hr" || user.role !== "employee",
          )
          .map((item) => (
            <Panel key={item.id} item={item} />
          ))}
      </div>
      {user.role !== "student" && (
        <Suspense
          fallback={
            <section className="panel intelligence" aria-busy="true">
              Loading executive brief…
            </section>
          }
        >
          <Brief user={user} notice={notice} />
        </Suspense>
      )}
    </Shell>
  );
}

async function Brief({ user, notice }) {
  let view;
  try {
    view = await bounded(() => summaryFor(user), 3200);
  } catch {
    return (
      <section className="panel intelligence">
        <h2>Executive brief unavailable</h2>
        <p>Sales or task totals could not be verified. No summary was generated.</p>
        <a className="link" href="/dashboard">
          Refresh overview
        </a>
      </section>
    );
  }
  return (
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
  );
}
