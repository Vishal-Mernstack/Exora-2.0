import "server-only";
import { db, oid } from "./db.js";
import { scope, canManage } from "../policy.mjs";
import { listOptions, recordFilter } from "../listing.mjs";

export async function records(user, collection, query, connect = db) {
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
  const [rows, people, selected] = await Promise.all([
    d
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
      ? d
          .collection(collection)
          .findOne(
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
  return { rows: rows.slice(0, 30), targets, hasNext: rows.length > 30, opts, selected };
}
export async function upcoming(user, signal, connect = db) {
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
