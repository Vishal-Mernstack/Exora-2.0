import { redirect } from "next/navigation";
import { requireUser } from "../../lib/server/auth.js";
import { records } from "../../lib/server/records.js";
import { LEAD_STATES, canManage } from "../../lib/policy.mjs";
import { createLead, updateLead, reassignLead } from "../actions.js";
import { Shell, Header, Notice, Input, Select, State, PageNav, pageNumber } from "../ui.js";
export const dynamic = "force-dynamic";
const options = LEAD_STATES.map((s) => ({ value: s, label: s.replaceAll("_", " ") }));
export default async function Leads({ searchParams }) {
  const user = await requireUser();
  if (user.role === "student") redirect("/tasks");
  const q = await searchParams,
    page = pageNumber(q.page),
    { rows, targets, hasNext } = await records(user, "leads", page),
    manager = canManage(user);
  return (
    <Shell user={user} active="leads">
      <Header title="Leads" sub="Track your authorized sales pipeline." />
      <Notice notice={q.notice} />
      {manager && (
        <details className="panel">
          <summary>Add lead</summary>
          <form action={createLead} className="form-grid">
            <Input name="name" label="Contact name" maxLength={120} />
            <Input name="company" label="Company" required={false} maxLength={120} />
            <Input name="email" label="Email" type="email" required={false} maxLength={254} />
            <Input name="phone" label="Phone" required={false} maxLength={30} />
            <Select name="ownerId" label="Assigned to" options={targets} />
            <button disabled={!targets.length}>Add lead</button>
          </form>
        </details>
      )}
      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Contact</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Update</th>
              {manager && <th>Reassign</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={String(l._id)}>
                <td>
                  <b>{l.name}</b>
                  <small>{l.company}</small>
                  <small>{l.email}</small>
                  <small>{l.phone}</small>
                  <a className="link" href={"/referrals?lead=" + l._id}>
                    Refer to HR →
                  </a>
                  {manager && l.history?.length > 0 && (
                    <details>
                      <summary>Recent history</summary>
                      {l.history.map((e, i) => (
                        <p key={i} className="history">
                          {e.at.toISOString()} · {e.kind} · {e.from || ""} →{" "}
                          {e.to || e.status || ""} · actor {e.actorId}
                          {e.toOwnerId ? " · owner " + e.toOwnerId : ""}
                        </p>
                      ))}
                    </details>
                  )}
                </td>
                <td>
                  {targets.find((t) => t.value === l.ownerId)?.label ||
                    (l.ownerId === user.id ? "You" : "Inactive / hidden")}
                </td>
                <td>
                  <State status={l.status} />
                </td>
                <td>
                  <form action={updateLead} className="inline-form">
                    <input type="hidden" name="id" value={String(l._id)} />
                    <input type="hidden" name="version" value={l.version} />
                    <Select
                      name="status"
                      label="Status"
                      options={options}
                      defaultValue={l.status}
                    />
                    <button>Save</button>
                  </form>
                </td>
                {manager && (
                  <td>
                    <form action={reassignLead} className="inline-form">
                      <input type="hidden" name="id" value={String(l._id)} />
                      <input type="hidden" name="version" value={l.version} />
                      <Select
                        name="ownerId"
                        label="New owner"
                        options={targets.filter((t) => t.value !== l.ownerId)}
                      />
                      <button disabled={targets.filter((t) => t.value !== l.ownerId).length === 0}>
                        Transfer
                      </button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty">No leads assigned in this workspace.</p>}
        <PageNav page={page} hasNext={hasNext} path="/leads" />
      </section>
    </Shell>
  );
}
