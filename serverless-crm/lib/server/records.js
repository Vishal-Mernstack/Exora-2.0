import "server-only";
import { check } from "../features.mjs";
import { db, oid } from "./db.js";
import { scope, canManage, TASK_STATES } from "../policy.mjs";
import { listOptions, recordFilter } from "../listing.mjs";

// Fetch each stage independently so a long backlog cannot hide other columns.
async function taskLanes(d, filter, projection, opts) {
  return Promise.all(
    TASK_STATES.map(async (status) => {
      const page = Number(opts[status + "Page"] || 1);
      const included =
        !filter.status || filter.status === status || filter.status.$in?.includes(status);
      if (!included) return { status, items: [], page: 1, filtered: true };
      const rows = await d
        .collection("tasks")
        .find({ ...filter, status }, { projection, maxTimeMS: 2200 })
        .sort(status === "completed" ? { updatedAt: -1, _id: -1 } : { dueDate: 1, _id: 1 })
        .skip((page - 1) * 20)
        .limit(21)
        .toArray();
      return { status, items: rows.slice(0, 20), page, more: rows.length > 20 };
    }),
  );
}
export async function records(user, collection, query, connect = db, board = false) {
  check(user, collection);
  const opts = listOptions(collection, query),
    manager = canManage(user),
    leads = collection === "leads";
  if (!manager) opts.owner = "";
  const filter = recordFilter(user, collection, opts);
  const d = await connect();
  const projection = leads
    ? { name: 1, company: 1, email: 1, phone: 1, ownerId: 1, status: 1, version: 1, updatedAt: 1 }
    : { title: 1, dueDate: 1, ownerId: 1, status: 1, version: 1, updatedAt: 1 };
  const edit = typeof query.edit === "string" && /^[a-f0-9]{24}$/.test(query.edit);
  if (board && leads) throw Error("Invalid view");
  const [rows, people, selected] = await Promise.all([
    board
      ? taskLanes(d, filter, projection, opts)
      : d
          .collection(collection)
          .find(filter, { projection, maxTimeMS: 2200 })
          .sort(
            !leads && ["overdue", "unfinished"].includes(opts.status)
              ? { dueDate: 1, _id: 1 }
              : { updatedAt: -1, _id: -1 },
          )
          .skip((opts.page - 1) * 30)
          .limit(31)
          .toArray(),
    manager
      ? d
          .collection("users")
          .find(
            { active: true, ...(leads ? { role: { $ne: "student" } } : {}), ...scope(user) },
            { projection: { name: 1, email: 1, role: 1 }, maxTimeMS: 1800 },
          )
          .sort({ name: 1, _id: 1 })
          .limit(300)
          .toArray()
      : [],
    edit
      ? d.collection(collection).findOne(
          { ...scope(user), _id: oid(query.edit) },
          {
            projection: { ...projection, ...(manager ? { history: { $slice: -10 } } : {}) },
            maxTimeMS: 1800,
          },
        )
      : null,
  ]);
  const targets = people.map((p) => ({
    value: String(p._id),
    name: p.name,
    role: p.role,
    email: p.email,
    label: p.name + " · " + p.role + " · " + p.email,
  }));
  return {
    lanes: board ? rows : null,
    rows: board ? [] : rows.slice(0, 30),
    targets,
    hasNext: rows.length > 30,
    opts,
    selected,
  };
}
export async function upcoming(user, signal, connect = db) {
  check(user, "tasks");
  const d = await connect();
  return d
    .collection("tasks")
    .find(recordFilter(user, "tasks", { status: "unfinished" }), {
      projection: { title: 1, dueDate: 1, status: 1 },
      maxTimeMS: 1600,
      signal,
    })
    .sort({ dueDate: 1, _id: 1 })
    .limit(5)
    .toArray();
}
