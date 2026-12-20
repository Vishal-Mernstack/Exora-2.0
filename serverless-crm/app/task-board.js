import { BoardDrag } from "./board-drag.js";
import { Avatar, displayDay } from "./ui.js";
import { Icon } from "./icons.js";
import { listUrl } from "../lib/listing.mjs";
import { TASK_STATES } from "../lib/policy.mjs";
import { updateTask } from "./actions.js";
const names = { open: "To do", in_progress: "In progress", completed: "Done" };
function Card({ item, owner, today, opts, back }) {
  const id = String(item._id),
    done = item.status === "completed",
    late = !done && item.dueDate < today;
  const due =
    item.dueDate === today
      ? "Today"
      : displayDay(item.dueDate, item.dueDate.slice(0, 4) !== today.slice(0, 4));
  return (
    <article className="task-card" data-card={item.status} draggable="true">
      <a href={listUrl("tasks", opts, { edit: id })} draggable="false">
        {item.title}
      </a>
      <div className="card-meta">
        <time dateTime={item.dueDate} className={late ? "late" : ""}>
          <Icon name="calendar" size={14} />
          {late ? "Overdue · " : ""}
          {due}
        </time>
        <details>
          <summary aria-label={"Move " + item.title}>
            Move <Icon name="chevron" size={13} />
          </summary>
          <form action={updateTask}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="version" value={item.version} />
            <input type="hidden" name="returnList" value={back.split("?")[1] || ""} />
            {TASK_STATES.filter((s) => s !== item.status).map((s) => (
              <button key={s} name="status" value={s}>
                Move to {names[s]}
              </button>
            ))}
          </form>
        </details>
      </div>
      <div className="card-foot">
        <span className="ticket">
          <Icon name="check" size={14} />
          EX-{id.slice(-6).toUpperCase()}
        </span>
        <span className="owner" title={owner}>
          <span>{owner}</span>
          <Avatar name={owner} />
        </span>
      </div>
    </article>
  );
}
export function TaskBoard({ lanes, user, people, opts, back, today }) {
  return (
    <BoardDrag>
      {lanes.map(({ status, items, page, more, filtered }) => {
        const link = (n) => listUrl("tasks", opts, { [status + "Page"]: n === 1 ? "" : n });
        return (
          <section className="lane" key={status} data-lane={status} aria-label={names[status]}>
            <h2>
              {names[status]}{" "}
              <span>
                {items.length}
                {more ? "+" : ""}
              </span>
            </h2>
            {items.map((item) => (
              <Card
                key={String(item._id)}
                {...{ item, today, opts, back }}
                owner={
                  item.ownerId === user.id
                    ? user.name
                    : people.get(item.ownerId)?.name || "Inactive member"
                }
              />
            ))}
            {!items.length && (
              <p className="lane-empty">
                {filtered ? "Hidden by filter" : page > 1 ? "No more tasks" : "No tasks"}
              </p>
            )}
            {(more || page > 1) && (
              <div className="lane-pages">
                {page > 1 && <a href={link(page - 1)}>Previous</a>} Page {page}{" "}
                {more && <a href={link(page + 1)}>Next →</a>}
              </div>
            )}
          </section>
        );
      })}
    </BoardDrag>
  );
}
