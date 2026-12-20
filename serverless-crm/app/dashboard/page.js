import { Widget } from "./widgets.js";
import { allowed, dashboardFor } from "../../lib/features.mjs";
import { Suspense } from "react";
import { CommandBox } from "../command-box.js";
import { requireUser } from "../../lib/server/auth.js";
import { summaryFor } from "../../lib/server/ai.js";
import { upcoming } from "../../lib/server/records.js";
import { generateSummary } from "../actions.js";
import { Shell, Header, Notice, NewLink, State, displayDay, Empty } from "../ui.js";
import { Icon } from "../icons.js";
import { dayKey, canManage } from "../../lib/policy.mjs";
import { bounded } from "../../lib/server/panel-runtime.js";
export const dynamic = "force-dynamic";

const panels = [
  { id: "sales", title: "Sales pipeline", url: "leads", action: "View leads" },
  { id: "tasks", title: "Task progress", url: "tasks", action: "View tasks" },
  { id: "hr", title: "Team overview", url: "team", action: "View team" },
];
function Panel({ item: { id, title, url, action } }) {
  return (
    <section className={"panel domain-panel " + id} aria-labelledby={id + "-title"}>
      <div className="panel-top">
        <h2 id={id + "-title"}>
          <span className="tile">
            <Icon name={url} size={17} />
          </span>
          {title}
        </h2>
        <a
          className="icon-link refresh"
          href={"/panels/" + id}
          target={"exora-" + id}
          aria-label={"Refresh " + title}
          title={"Refresh " + title}
        >
          <Icon name="refresh" size={16} />
        </a>
      </div>
      <iframe
        sandbox=""
        title={title}
        name={"exora-" + id}
        src={"/panels/" + id}
        referrerPolicy="no-referrer"
      />
      <a className="panel-footer" href={"/" + url}>
        {action}
        <Icon name="arrow" size={16} />
      </a>
    </section>
  );
}
export default async function Dashboard({ searchParams }) {
  const user = await requireUser(),
    { notice } = await searchParams;
  const manage = canManage(user),
    { kind, title, subtitle } = dashboardFor(user);
  const can = (id) => allowed(user, id);
  const hr = ["hr", "recruiter"].includes(kind),
    admin = kind === "admin",
    personal = !manage;
  const today = displayDay(dayKey(), true);
  const pipeline = can("referrals") && (hr || admin);
  const overview = panels.filter((item) => can(item.url));
  if (kind !== "sales" && !admin)
    overview.sort((a, b) => Number(a.id === "sales") - Number(b.id === "sales"));
  const work = can("tasks") && (
    <Suspense
      fallback={
        <section className="panel" aria-busy="true">
          Loading tasks…
        </section>
      }
    >
      <WorkList user={user} />
    </Suspense>
  );
  const attendance = can("attendance") && <Widget type="attendance" user={user} />;
  const load = can("tasks") && can("team") && <Widget type="load" user={user} />;
  const brief = manage && !hr && can("leads") && can("tasks") && (
    <Suspense
      fallback={
        <section className="panel" aria-busy="true">
          Loading priorities…
        </section>
      }
    >
      <Brief user={user} notice={notice} />
    </Suspense>
  );
  return (
    <Shell user={user} active="dashboard">
      <Header
        title={title}
        sub={
          <>
            {subtitle} <span className="divider">·</span>
            <Icon name="calendar" size={15} />
            {today} IST
          </>
        }
      >
        {admin && (
          <a className="button quiet" href="/access">
            <Icon name="access" size={16} />
            Feature access
          </a>
        )}
        {can("chat") && (
          <a className="button quiet" href="/chat">
            <Icon name="chat" size={16} />
            Ask AI
          </a>
        )}
        {hr && can("referrals") ? (
          <NewLink href="/referrals?new=1">Refer a candidate</NewLink>
        ) : manage && can("tasks") ? (
          <NewLink href="/tasks?new=1">Assign task</NewLink>
        ) : (
          can("tasks") && (
            <a className="button" href="/tasks">
              <Icon name="board" size={16} />
              My board
            </a>
          )
        )}
        {manage && can("leads") && (admin || kind === "sales") && (
          <NewLink href="/leads?new=1" secondary>
            Add lead
          </NewLink>
        )}
      </Header>
      <Notice notice={notice} />
      {hr && (pipeline || attendance) && (
        <div className="role-grid">
          {pipeline && <Widget type="hiring" user={user} />}
          {attendance}
        </div>
      )}
      {overview.length > 0 && (
        <div className="module-grid">
          {overview.map((item) => (
            <Panel key={item.id} item={item} />
          ))}
        </div>
      )}
      {(work || (personal && !hr && attendance)) && (
        <div className="role-grid">
          {work}
          {personal && !hr ? attendance : hr ? load : brief || load}
        </div>
      )}
      {!hr && manage && (attendance || (brief && load) || pipeline) && (
        <div className="role-grid extra">
          {brief && load}
          {attendance}
          {pipeline && <Widget type="hiring" user={user} />}
        </div>
      )}
      {can("commands") && <CommandBox user={user} />}
      {!overview.length && !attendance && !pipeline && !can("commands") && (
        <section className="panel">
          No dashboard panels are enabled. Your administrator can change feature access.
        </section>
      )}
    </Shell>
  );
}
async function WorkList({ user }) {
  let tasks;
  try {
    tasks = await bounded((signal) => upcoming(user, signal), 2600);
  } catch {
    return (
      <section className="panel">
        <h2>Tasks unavailable</h2>
        <a className="link" href="/tasks">
          Open tasks →
        </a>
      </section>
    );
  }
  const today = dayKey();
  return (
    <section className="panel work">
      <div className="panel-top">
        <h2>Tasks by due date</h2>
        <a className="link" href="/tasks?status=unfinished">
          View all <Icon name="arrow" size={15} />
        </a>
      </div>
      {!tasks.length ? (
        <Empty icon="check" title="You're all caught up">
          <small>No unfinished tasks in this view.</small>
        </Empty>
      ) : (
        <ul>
          {tasks.map((t) => (
            <li key={String(t._id)}>
              <a href={"/tasks?edit=" + t._id} className="work-item">
                <span className="task-name">
                  <Icon name="tasks" size={16} />
                  <b>{t.title}</b>
                </span>
                <State status={t.status} />
                <time dateTime={t.dueDate} className={t.dueDate < today ? "overdue" : undefined}>
                  {t.dueDate === today
                    ? "Today"
                    : displayDay(t.dueDate, t.dueDate.slice(0, 4) !== today.slice(0, 4))}
                </time>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
async function Brief({ user, notice }) {
  let view;
  try {
    view = await bounded(() => summaryFor(user), 3200);
  } catch {
    return (
      <section className="panel">
        <h2>Executive brief unavailable</h2>
        <p>Sales or task totals could not be verified.</p>
        <a href="/dashboard" className="link">
          Retry
        </a>
      </section>
    );
  }
  const { leads, overdue } = view.metrics;
  const next = view.text.split("\n\n").at(-1);
  return (
    <section className="panel intelligence">
      <div className="panel-top">
        <h2>
          <Icon name="commands" size={19} />
          Executive brief
        </h2>
      </div>
      <div className="priorities">
        <a href="/tasks?status=overdue">
          <span>Overdue tasks</span>
          <b>{overdue}</b>
          <Icon name="arrow" size={15} />
        </a>
        <a href="/leads?status=callback">
          <span>Pending callbacks</span>
          <b>{leads.callback}</b>
          <Icon name="arrow" size={15} />
        </a>
        <a href="/leads?status=untouched">
          <span>New leads</span>
          <b>{leads.untouched}</b>
          <Icon name="arrow" size={15} />
        </a>
      </div>
      {view.status === "cached" ? (
        <>
          <p className="brief">{next}</p>
          <small>
            {view.source} · Priorities refresh on request after 15 minutes or when counts change.
          </small>
        </>
      ) : (
        <p className="brief">{next}</p>
      )}
      {view.canGenerate && (
        <form action={generateSummary} className="prioritize">
          <button>
            <Icon name="commands" size={16} />
            Prioritize with AI
          </button>
          <small>Uses only totals from this workspace.</small>
        </form>
      )}
      {view.status === "busy" && notice !== "busy" && (
        <small>Preparing priorities. Refresh shortly.</small>
      )}
      <details className="details-note">
        <summary>Full summary</summary>
        <p className="brief">{view.text.split("\n\n").slice(0, -1).join("\n\n")}</p>
        {view.status === "disabled" && user.role === "admin" && (
          <small>
            Cloud priorities are off. Configure OpenRouter on the server to enable them.
          </small>
        )}
      </details>
    </section>
  );
}
