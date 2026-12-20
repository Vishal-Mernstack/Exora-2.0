import { requireFeature } from "../../lib/server/auth.js";
import { db } from "../../lib/server/db.js";
import { configurableRoles, defaults, modules } from "../../lib/features.mjs";
import { Shell, Header, Notice, labelFor } from "../ui.js";
import { Icon } from "../icons.js";
import { saveAccess } from "./save.js";
export const dynamic = "force-dynamic";
export default async function Access({ searchParams }) {
  const user = await requireFeature("access"),
    q = await searchParams;
  const role = configurableRoles.includes(q.role) ? q.role : "manager";
  const key = "features." + role;
  const departments = await (
    await db()
  )
    .collection("departments")
    .find(
      {},
      {
        projection: { name: 1, key: 1, [key + ".enabled"]: 1, [key + ".version"]: 1 },
        maxTimeMS: 2000,
      },
    )
    .sort({ name: 1 })
    .toArray();
  const current =
    departments.find((d) => String(d._id) === q.department) || (!q.department && departments[0]);
  const policy = current?.features?.[role];
  const enabled = policy?.enabled ?? defaults(role, current?.key);
  return (
    <Shell user={user} active="access">
      <Header
        title="Feature access"
        sub="Choose which tools each department can use. Admins keep full access."
      />
      <Notice notice={q.notice} />
      <form action="/access" className="panel inline-form">
        <label>
          Department
          <select name="department" defaultValue={String(current?._id)}>
            {departments.map((d) => (
              <option key={String(d._id)} value={String(d._id)}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Role
          <select name="role" defaultValue={role}>
            {configurableRoles.map((r) => (
              <option key={r} value={r}>
                {labelFor(r)}
              </option>
            ))}
          </select>
        </label>
        <button className="quiet">Load settings</button>
      </form>
      {current ? (
        <form
          className="panel stack"
          key={String(current._id) + role + (policy?.version ?? 0)}
          action={saveAccess}
        >
          <div>
            <h2>
              {current.name} · {labelFor(role)}
            </h2>
            <p className="muted">
              Changes apply on the next request. Everyone keeps their dashboard and account menu.
            </p>
          </div>
          <input type="hidden" name="department" value={String(current._id)} />
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="version" value={policy?.version ?? 0} />
          <div className="access-grid">
            {modules
              .filter((m) => m.roles.includes(role))
              .map((m) => (
                <label key={m.id}>
                  <Icon name={m.id} />
                  <span>
                    {m.title}
                    <small>/{m.id}</small>
                  </span>
                  <input
                    name="enabled"
                    type="checkbox"
                    value={m.id}
                    defaultChecked={enabled.includes(m.id)}
                  />
                </label>
              ))}
          </div>
          <small>
            Assistant commands also require access to the relevant tool. Referring a lead requires
            both Leads and HR referrals.
          </small>
          <div className="inline-form">
            <button>Save access</button>
            <a className="link" href={"/access?department=" + current._id + "&role=" + role}>
              Discard changes
            </a>
          </div>
        </form>
      ) : (
        <section className="panel">Select an existing department to continue.</section>
      )}
    </Shell>
  );
}
