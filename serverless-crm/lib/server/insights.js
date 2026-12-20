import "server-only";
import { allowed, check } from "../features.mjs";
import { canManage, dayKey, scope } from "../policy.mjs";
import { oid } from "./db.js";
import { referralAccess, stages } from "./referrals.js";
import { attendanceStates } from "./attendance.js";

export async function hiring(d, user, signal) {
  check(user, "referrals");
  const { filter, review } = await referralAccess(d, user);
  const options = { maxTimeMS: 1700, signal };
  const ref = d.collection("referrals");
  const [counts, items] = await Promise.all([
    ref
      .aggregate([{ $match: filter }, { $group: { _id: "$status", count: { $sum: 1 } } }], options)
      .toArray(),
    ref
      .find({ ...filter, active: true }, { ...options, projection: { name: 1, status: 1 } })
      .sort({ updatedAt: -1, _id: -1 })
      .limit(4)
      .toArray(),
  ]);
  return {
    review,
    counts: Object.fromEntries(stages.map((s) => [s, counts.find((r) => r._id === s)?.count ?? 0])),
    items,
  };
}

// Count active people exactly as the register does. Do not load notes or contact details.
export async function attendanceToday(d, user, signal, day = dayKey(), details = false) {
  check(user, "attendance");
  const filter = scope(user),
    managed = canManage(user);
  const withNames = details && managed && allowed(user, "team");
  const options = { maxTimeMS: 1800, signal };
  const [people, punches] = await Promise.all([
    d
      .collection("users")
      .find(
        managed
          ? { ...filter, active: true }
          : { _id: oid(user.id), departmentId: user.departmentId, active: true },
        { ...options, projection: { createdAt: 1, ...(withNames ? { name: 1 } : {}) } },
      )
      .sort({ name: 1, _id: 1 })
      .limit(301)
      .toArray(),
    d
      .collection("attendance")
      .find(
        { ...filter, day },
        { ...options, projection: { ownerId: 1, status: 1, checkIn: 1, checkOut: 1 } },
      )
      .toArray(),
  ]);
  if (people.length > 300) throw Error("Register size exceeded");
  const map = new Map(punches.map((r) => [r.ownerId, r]));
  const counts = Object.fromEntries(attendanceStates.map((k) => [k, 0]));
  const names = Object.fromEntries(attendanceStates.map((k) => [k, []]));
  for (const p of people) {
    if (dayKey(p.createdAt) > day) continue;
    const state = map.get(String(p._id))?.status ?? "unmarked";
    counts[state]++;
    if (withNames && names[state].length < 5) names[state].push(p.name);
  }
  const own = map.get(user.id);
  return {
    counts,
    managed,
    names,
    status: own?.status ?? "unmarked",
    start: own?.checkIn,
    end: own?.checkOut,
  };
}
export async function workload(d, user, signal, today = dayKey()) {
  check(user, "team", "tasks");
  const options = { maxTimeMS: 1800, signal };
  const items = await d
    .collection("tasks")
    .aggregate(
      [
        { $match: { ...scope(user), status: { $in: ["open", "in_progress"] } } },
        {
          $group: {
            _id: "$ownerId",
            count: { $sum: 1 },
            overdue: { $sum: { $cond: [{ $lt: ["$dueDate", today] }, 1, 0] } },
          },
        },
        { $sort: { overdue: -1, count: -1, _id: 1 } },
        { $limit: 5 },
      ],
      options,
    )
    .toArray();
  if (!items.length) return [];
  const people = await d
    .collection("users")
    .find(
      { ...scope(user), _id: { $in: items.map((r) => oid(r._id)) } },
      { ...options, projection: { name: 1 } },
    )
    .toArray();
  const names = new Map(people.map((r) => [String(r._id), r.name]));
  return items.map((r) => ({
    id: r._id,
    name: names.get(r._id) || "Former member",
    count: r.count,
    overdue: r.overdue,
  }));
}
