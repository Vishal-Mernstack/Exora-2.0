import { allowed } from "../lib/features.mjs";
import { TaskBoard } from "./task-board.js";
import { requireFeature } from "../lib/server/auth.js";
import { records } from "../lib/server/records.js";
import { canManage, dayKey, TASK_STATES, LEAD_STATES } from "../lib/policy.mjs";
import { listUrl } from "../lib/listing.mjs";
import { createTask, createLead, updateTask, updateLead, reassignLead } from "./actions.js";
import { preview } from "./operations.js";
import {
  Shell,
  Header,
  Notice,
  Input,
  Select,
  State,
  Empty,
  NewLink,
  Avatar,
  displayDay,
  labelFor,
} from "./ui.js";
import { Icon } from "./icons.js";

function Filters({ collection, opts, targets, states, manager, filtered }) {
  const leads = collection === "leads";
  return (
    <form className="filters" role="search" action={"/" + collection}>
      {opts.view && <input type="hidden" name="view" value={opts.view} />}
      <label className="searchbox">
        <Icon name="search" size={17} />
        <input
          aria-label={leads ? "Search leads" : "Search tasks"}
          type="search"
          name="q"
          maxLength={80}
          defaultValue={opts.q}
          placeholder={leads ? "Search name or company" : "Search task name"}
        />
      </label>
      <select name="status" aria-label="Filter by status" defaultValue={opts.status}>
        <option value="">All statuses</option>
        {!leads && (
          <>
            <option value="unfinished">Unfinished</option>
            <option value="overdue">Overdue</option>
          </>
        )}
        {states.map((s) => (
          <option key={s} value={s}>
            {labelFor(s)}
          </option>
        ))}
      </select>
      {manager && (
        <select name="owner" aria-label="Filter by owner" defaultValue={opts.owner}>
          <option value="">All owners</option>
          {targets.map((p) => (
            <option key={p.value} value={p.value}>
              {p.name} · {p.email}
            </option>
          ))}
        </select>
      )}
      <button className="quiet">
        <Icon name="filter" size={16} />
        Apply
      </button>
      {filtered && (
        <a className="link" href={listUrl(collection, { view: opts.view })}>
          Clear
        </a>
      )}
    </form>
  );
}
function Create({ leads, targets, back }) {
  return (
    <section className="panel editor">
      <div className="panel-top">
        <h2>{leads ? "New lead" : "New task"}</h2>
        <a className="icon-link" href={back} aria-label="Close form">
          <Icon name="close" />
        </a>
      </div>
      <form action={leads ? createLead : createTask} className="form-grid">
        <input type="hidden" name="returnList" value={back.split("?")[1] || ""} />
        {leads ? (
          <>
            <Input name="name" label="Contact name" maxLength={120} />
            <Input name="company" label="Company" maxLength={120} required={false} />
            <Input name="email" label="Email" type="email" maxLength={254} required={false} />
            <Input name="phone" label="Phone" type="tel" maxLength={30} required={false} />
          </>
        ) : (
          <>
            <Input name="title" label="Task name" maxLength={160} />
            <Input name="dueDate" label="Due date" type="date" />
          </>
        )}
        <Select name="ownerId" label="Assign to" options={targets} placeholder="Choose a person" />
        <div className="inline-form">
          <button disabled={!targets.length}>{leads ? "Save lead" : "Assign task"}</button>
          <a className="link" href={back}>
            Cancel
          </a>
        </div>
      </form>
    </section>
  );
}
function History({ events, people }) {
  return (
    <details className="history">
      <summary>Recent activity</summary>
      <ol>
        {[...events].reverse().map((e, i) => (
          <li key={i}>
            <b>{people.get(e.actorId)?.name || "Team member"}</b>{" "}
            {e.kind === "reassigned"
              ? "reassigned to " + (people.get(e.toOwnerId)?.name || "another owner")
              : e.kind === "created"
                ? "created this record"
                : "changed " + labelFor(e.from) + " to " + labelFor(e.to)}
            <small>
              {e.at.toLocaleString("en-GB", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </small>
          </li>
        ))}
      </ol>
    </details>
  );
}
function Edit({ canRefer, item, leads, states, targets, people, manager, back }) {
  const others = targets.filter((p) => p.value !== item.ownerId);
  const fields = (
    <>
      <input type="hidden" name="id" value={String(item._id)} />
      <input type="hidden" name="version" value={item.version} />
      <input type="hidden" name="returnList" value={back.split("?")[1] || ""} />
    </>
  );
  return (
    <section className="panel editor">
      <div className="panel-top">
        <h2>{item.name || item.title}</h2>
        <a className="icon-link" href={back} aria-label="Close editor">
          <Icon name="close" />
        </a>
      </div>
      <p className="muted">
        {leads
          ? [item.company, item.email, item.phone].filter(Boolean).join(" · ")
          : "Due " + displayDay(item.dueDate, true)}
        {manager && " · Assigned to " + (people.get(item.ownerId)?.name || "inactive member")}
      </p>
      <div className="edit-actions">
        <form action={leads ? updateLead : updateTask} className="inline-form">
          {fields}
          <Select
            name="status"
            label="Status"
            options={states.map((value) => ({ value, label: labelFor(value) }))}
            defaultValue={item.status}
          />
          <button>Save status</button>
        </form>
        {manager && item.status !== "completed" && others.length > 0 && (
          <form className="inline-form" action={leads ? reassignLead : preview}>
            {fields}
            {!leads && <input type="hidden" name="source" value="task" />}
            <Select
              name="ownerId"
              label="Reassign to"
              options={others}
              placeholder="Choose a person"
            />
            <button className="quiet">{leads ? "Transfer lead" : "Review transfer"}</button>
          </form>
        )}
        {leads && canRefer && (
          <a href={"/referrals?lead=" + item._id} className="button quiet">
            <Icon name="referrals" size={16} />
            Refer to HR
          </a>
        )}
      </div>
      {manager && leads && others.length > 0 && (
        <small>Transferring this lead resets its status to New.</small>
      )}
      {manager && item.history?.length > 0 && <History events={item.history} people={people} />}
    </section>
  );
}

export async function RecordList({ collection, query }) {
  const user = await requireFeature(collection),
    leads = collection === "leads",
    manager = canManage(user);
  const board = !leads && query.view !== "list";
  const { opts, rows, targets, hasNext, selected, lanes } = await records(
    user,
    collection,
    query,
    undefined,
    board,
  );
  const people = new Map(targets.map((p) => [p.value, p]));
  const states = leads ? LEAD_STATES : TASK_STATES,
    today = dayKey();
  const back = listUrl(collection, opts),
    newPage = listUrl(collection, opts, { new: 1 });
  const filtered = !!(opts.status || opts.q || opts.owner);
  const adding = manager && query.new === "1";
  const label = leads ? "Leads" : board ? "Task board" : "Task list";
  const newLabel = leads ? "Add lead" : "Assign task";
  return (
    <Shell user={user} active={collection}>
      <Header
        title={label}
        sub={
          leads
            ? "Contacts, owners and sales progress."
            : board
              ? "Drag a card or choose Move to update its status."
              : "Assignments, deadlines and progress."
        }
      >
        {manager && !adding && <NewLink href={newPage}>{newLabel}</NewLink>}
      </Header>
      <Notice notice={query.edit && !selected ? "missing" : query.notice} />
      {adding ? (
        <Create leads={leads} targets={targets} back={back} />
      ) : (
        selected && (
          <Edit
            canRefer={allowed(user, "referrals")}
            {...{ item: selected, leads, targets, people, states, manager, back }}
          />
        )
      )}
      {!leads && (
        <nav className="tabs task-tabs" aria-label="Task views">
          <a
            href={listUrl(collection, opts, { view: "", page: 1 })}
            aria-current={board ? "page" : undefined}
          >
            <Icon name="board" size={16} />
            Board
          </a>
          <a
            href={listUrl(collection, {
              q: opts.q,
              status: opts.status,
              owner: opts.owner,
              view: "list",
            })}
            aria-current={!board ? "page" : undefined}
          >
            <Icon name="menu" size={16} />
            List
          </a>
        </nav>
      )}
      <section className={board ? "board-view" : "panel data-list"}>
        <Filters {...{ collection, opts, targets, states, manager, filtered }} />
        {board ? (
          <TaskBoard {...{ lanes, user, opts, people, back, today }} />
        ) : (
          <>
            {rows.length ? (
              <div className="table-wrap">
                <table className="responsive records">
                  <thead>
                    <tr>
                      <th>{leads ? "Lead" : "Task"}</th>
                      <th>{leads ? "Contact" : "Due date"}</th>
                      {manager && <th>Owner</th>}
                      <th>Status</th>
                      <th className="right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const href = listUrl(collection, opts, { edit: String(r._id) }),
                        person = people.get(r.ownerId),
                        name = leads ? r.name : r.title;
                      const late = !leads && r.status !== "completed" && r.dueDate < today;
                      return (
                        <tr
                          key={String(r._id)}
                          className={query.edit === String(r._id) ? "selected" : undefined}
                        >
                          <td>
                            <a className="identity" href={href}>
                              {leads && <Avatar name={name} />}
                              <span>
                                <b>{name}</b>
                                {leads && r.company && <small>{r.company}</small>}
                              </span>
                            </a>
                          </td>
                          {leads ? (
                            <td data-label="Contact">
                              {r.email && <span>{r.email}</span>}
                              {r.phone && <small>{r.phone}</small>}
                              {!r.email && !r.phone && "—"}
                            </td>
                          ) : (
                            <td data-label="Due date" className={late ? "overdue" : undefined}>
                              {displayDay(r.dueDate, true)}
                              {late && <small>Overdue</small>}
                            </td>
                          )}
                          {manager && (
                            <td data-label="Owner">
                              {person ? (
                                <span className="identity">
                                  <Avatar name={person.name} />
                                  <span>
                                    {person.name}
                                    <small>{labelFor(person.role)}</small>
                                  </span>
                                </span>
                              ) : (
                                "Inactive member"
                              )}
                            </td>
                          )}
                          <td data-label="Status">
                            <State status={r.status} />
                          </td>
                          <td className="right">
                            <a href={href} className="link edit" aria-label={"Edit " + name}>
                              <Icon name="edit" size={15} />
                              Edit
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                icon={collection}
                title={filtered ? "No matching " + collection : "No " + collection + " here yet"}
              >
                {filtered || opts.page > 1 ? (
                  <a href={listUrl(collection, { view: opts.view })} className="link">
                    Show all {collection}
                  </a>
                ) : manager && !adding ? (
                  <a className="link" href={newPage}>
                    {newLabel}
                  </a>
                ) : (
                  <small>New assignments will appear here.</small>
                )}
              </Empty>
            )}
            <div className="pagination">
              <span>
                {rows.length} {rows.length === 1 ? (leads ? "lead" : "task") : collection} on this
                page · Page {opts.page}
              </span>
              <div>
                {opts.page > 1 && (
                  <a className="link" href={listUrl(collection, opts, { page: opts.page - 1 })}>
                    Previous
                  </a>
                )}{" "}
                {hasNext && (
                  <a className="link" href={listUrl(collection, opts, { page: opts.page + 1 })}>
                    Next →
                  </a>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}
