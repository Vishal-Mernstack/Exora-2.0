import { Suspense } from "react";
import { Icon } from "../icons.js";
import { Avatar, labelFor, State } from "../ui.js";
import { db } from "../../lib/server/db.js";
import { bounded } from "../../lib/server/panel-runtime.js";
import { attendanceToday, hiring, workload } from "../../lib/server/insights.js";
import { securityEvent } from "../../lib/server/security.js";

function Stats({ counts, labels }) {
  return (
    <div className="widget-stats">
      {Object.entries(labels).map(([k, v]) => (
        <div key={k} className={"stat-" + k}>
          <strong>{counts[k]}</strong>
          <small>{v}</small>
        </div>
      ))}
    </div>
  );
}
function Attendance({ data }) {
  const time = (t) =>
    t?.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
    });
  return (
    <>
      {data.managed ? (
        <Stats
          counts={data.counts}
          labels={{ present: "Present", absent: "Absent", leave: "On leave", unmarked: "Unmarked" }}
        />
      ) : (
        <div className="my-time">
          <State status={data.status} />
          <p>
            {data.start
              ? "In " + time(data.start) + (data.end ? " · Out " + time(data.end) : "")
              : "No check-in recorded today."}
          </p>
        </div>
      )}
      {data.managed && data.names.unmarked.length > 0 && (
        <>
          <h3>Waiting for check-in</h3>
          <div className="waiting">
            {data.names.unmarked.map((name, i) => (
              <span key={i}>
                <Avatar name={name} />
                {name}
              </span>
            ))}
            {data.counts.unmarked > 5 && <small>+{data.counts.unmarked - 5} more</small>}
          </div>
        </>
      )}
      <a href="/attendance" className="panel-footer">
        {data.managed
          ? "Open register"
          : data.end
            ? "View history"
            : data.start
              ? "Go to check out"
              : "Open attendance"}
        <Icon name="arrow" size={16} />
      </a>
    </>
  );
}
function Hiring({ data }) {
  return (
    <>
      <Stats
        counts={data.counts}
        labels={{
          pending: "Pending",
          contacted: "Contacted",
          interview_scheduled: "Interviews",
          closed: "Closed",
        }}
      />
      <h3>Recent open referrals</h3>
      {data.items.map((r) => (
        <a key={String(r._id)} className="widget-row" href={"/referrals#ref-" + r._id}>
          <Avatar name={r.name} />
          <b>{r.name}</b>
          <State status={r.status} />
        </a>
      ))}
      {!data.items.length && <p className="muted">No open referrals.</p>}
      <a href="/referrals" className="panel-footer">
        Open HR inbox <Icon name="arrow" size={16} />
      </a>
    </>
  );
}
function Load({ data }) {
  return (
    <>
      <small>Up to five owners, sorted by overdue work</small>
      {data.map((r) => (
        <a key={r.id} className="widget-row" href={"/tasks?owner=" + r.id + "&status=unfinished"}>
          <Avatar name={r.name} />
          <b>{r.name}</b>
          <span>{r.count} unfinished</span>
          <small className={r.overdue ? "overdue" : ""}>{r.overdue} overdue</small>
        </a>
      ))}
      {!data.length && <p className="muted">No unfinished tasks.</p>}
      <a href="/tasks" className="panel-footer">
        Open board <Icon name="arrow" size={16} />
      </a>
    </>
  );
}
const widgets = {
  attendance: {
    read: (d, u, s) => attendanceToday(d, u, s, undefined, true),
    View: Attendance,
    title: "Attendance today",
    icon: "attendance",
  },
  hiring: { read: hiring, View: Hiring, title: "Recruitment pipeline", icon: "referrals" },
  load: { read: workload, View: Load, title: "Team workload", icon: "team" },
};
async function Data({ type, user }) {
  const { read, View } = widgets[type];
  let data;
  try {
    data = await bounded(async (signal) => read(await db(), user, signal), 2600);
  } catch {
    securityEvent("widget.unavailable", user);
    return (
      <p>
        Temporarily unavailable.{" "}
        <a className="link" href="/dashboard">
          Retry
        </a>
      </p>
    );
  }
  return <View data={data} />;
}
export function Widget({ type, user }) {
  const { title, icon } = widgets[type];
  return (
    <section className={"panel widget " + type}>
      <div className="panel-top">
        <h2>
          <span className="tile">
            <Icon name={icon} size={17} />
          </span>
          {title}
        </h2>
      </div>
      <Suspense fallback={<p aria-busy="true">Loading…</p>}>
        <Data type={type} user={user} />
      </Suspense>
    </section>
  );
}
