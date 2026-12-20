import { preview } from "../operations.js";
import { requireUser } from "../../lib/server/auth.js";
import { records } from "../../lib/server/records.js";
import { TASK_STATES, canManage, dayKey } from "../../lib/policy.mjs";
import { createTask, updateTask } from "../actions.js";
import { Shell, Header, Notice, Input, Select, State, PageNav, pageNumber } from "../ui.js";
export const dynamic = "force-dynamic";
const options = TASK_STATES.map((s) => ({ value: s, label: s.replaceAll("_", " ") }));
export default async function Tasks({ searchParams }) {
  const user = await requireUser(),
    q = await searchParams,
    page = pageNumber(q.page),
    { rows, targets, hasNext } = await records(user, "tasks", page),
    manager = canManage(user);
  return (
    <Shell user={user} active="tasks">
      <Header title="Tasks" sub="Assignments, deadlines and progress." />
      <Notice notice={q.notice} />
      {manager && (
        <details className="panel">
          <summary>Assign task</summary>
          <form action={createTask} className="form-grid">
            <Input name="title" label="Task name" maxLength={160} />
            <Input name="dueDate" label="Deadline" type="date" />
            <Select name="ownerId" label="Owner" options={targets} />
            <button disabled={!targets.length}>Assign</button>
          </form>
        </details>
      )}
      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Task</th>
              <th>Owner</th>
              <th>Due</th>
              <th>Status</th>
              <th>Update</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={String(t._id)}>
                <td>
                  <b>{t.title}</b>
                  {manager && t.history?.length > 0 && (
                    <details>
                      <summary>Recent history</summary>
                      {t.history.map((e, i) => (
                        <p className="history" key={i}>
                          {e.at.toISOString()} · {e.kind} · {e.from || ""} →{" "}
                          {e.to || e.status || ""}
                          {e.toOwnerId
                            ? " · to " +
                              (targets.find((o) => o.value === e.toOwnerId)?.label || e.toOwnerId)
                            : ""}{" "}
                          · actor {e.actorId}
                        </p>
                      ))}
                    </details>
                  )}
                </td>
                <td>
                  {targets.find((o) => o.value === t.ownerId)?.label ||
                    (t.ownerId === user.id ? "You" : "Inactive / hidden")}
                </td>
                <td>
                  {t.dueDate}
                  {t.status !== "completed" && t.dueDate < dayKey() && (
                    <small className="overdue">Overdue</small>
                  )}
                </td>
                <td>
                  <State status={t.status} />
                </td>
                <td>
                  <form action={updateTask} className="inline-form">
                    <input type="hidden" name="id" value={String(t._id)} />
                    <input type="hidden" name="version" value={t.version} />
                    <Select
                      label="Status"
                      name="status"
                      options={options}
                      defaultValue={t.status}
                    />
                    <button>Save</button>
                  </form>
                  {manager && t.status !== "completed" && (
                    <details>
                      <summary>Reassign</summary>
                      <form className="stack" action={preview}>
                        <input type="hidden" name="source" value="task" />
                        <input type="hidden" name="id" value={String(t._id)} />
                        <input type="hidden" name="version" value={t.version} />
                        <Select
                          label="New owner"
                          name="ownerId"
                          options={targets.filter((o) => o.value !== t.ownerId)}
                        />
                        <button disabled={!targets.some((o) => o.value !== t.ownerId)}>
                          Review transfer
                        </button>
                      </form>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty">No tasks assigned in this workspace.</p>}
        <PageNav page={page} hasNext={hasNext} path="/tasks" />
      </section>
    </Shell>
  );
}
