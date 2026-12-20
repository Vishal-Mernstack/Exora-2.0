import "server-only";
import { check } from "../features.mjs";
import { canManage, scope, dayKey, enumField, validDay, textField } from "../policy.mjs";
import { oid } from "./db.js";
import { refuse } from "./commands.js";

export const attendanceStates = ["present", "absent", "leave", "unmarked"];
const own = (user, day) => ({ ownerId: user.id, departmentId: user.departmentId, day });
const punchable = (row, kind) =>
  kind === "in"
    ? !row || row.status === "unmarked"
    : row?.status === "present" && !!row.checkIn && !row.checkOut;

export async function punchPlan(d, user, { kind, day }, now = new Date()) {
  check(user, "attendance");
  enumField(kind, ["in", "out"]);
  if (validDay(day) !== dayKey(now)) refuse("expired");
  const row = await d.collection("attendance").findOne(own(user, day));
  if (!punchable(row, kind)) refuse("punch");
  return { kind, day, version: row?.version || 0 };
}

async function save(d, user, filter, version, fields, now, note) {
  const history = { at: now, actorId: user.id, status: fields.status, note };
  const records = d.collection("attendance");
  if (version === 0) {
    try {
      await records.insertOne({ ...filter, ...fields, version: 1, history: [history] });
    } catch (e) {
      if (e.code === 11000) refuse("stale");
      throw e;
    }
  } else {
    const result = await records.updateOne(
      { ...filter, version },
      { $set: fields, $inc: { version: 1 }, $push: { history: { $each: [history], $slice: -50 } } },
    );
    if (result.modifiedCount !== 1) refuse("stale");
  }
}

// Server clock only. Never use a posted user ID or browser time for punches.
export async function punch(d, user, request, now = new Date()) {
  const { kind, day, version } = await punchPlan(d, user, request, now);
  if (request.version !== version) refuse("stale");
  await save(
    d,
    user,
    own(user, day),
    version,
    kind === "in" ? { status: "present", checkIn: now } : { status: "present", checkOut: now },
    now,
    kind === "in" ? "Check in" : "Check out",
  );
}

export async function markDay(d, user, { ownerId, day, status, version, note }, now = new Date()) {
  check(user, "attendance");
  if (!canManage(user) || ownerId === user.id) refuse("forbidden");
  enumField(status, ["absent", "leave", "unmarked"]);
  if (validDay(day) > dayKey(now) || !Number.isSafeInteger(version) || version < 0) refuse("date");
  const member = await d
    .collection("users")
    .findOne(
      { _id: oid(ownerId), active: true, ...scope(user) },
      { projection: { departmentId: 1, createdAt: 1, role: 1 } },
    );
  if (
    !member ||
    day < dayKey(member.createdAt) ||
    (user.role !== "admin" && ["admin", "manager"].includes(member.role))
  )
    refuse("forbidden");
  const filter = { ownerId, departmentId: member.departmentId, day };
  const row = await d.collection("attendance").findOne(filter);
  if (
    row?.status === "present" ||
    (row?.status || "unmarked") === status ||
    (row?.version || 0) !== version
  )
    refuse("stale");
  await save(d, user, filter, version, { status }, now, textField(note, 180));
}

export async function register(d, user, day) {
  check(user, "attendance");
  validDay(day);
  const managed = canManage(user);
  const filter = scope(user);
  const [people, entries, recent] = await Promise.all([
    d
      .collection("users")
      .find(managed ? { active: true, ...filter } : { _id: oid(user.id), active: true }, {
        projection: { name: 1, email: 1, role: 1, departmentId: 1, createdAt: 1 },
      })
      .sort({ name: 1, _id: 1 })
      .limit(301)
      .toArray(),
    d
      .collection("attendance")
      .find({ ...filter, day }, { projection: { history: { $slice: -5 } } })
      .toArray(),
    d
      .collection("attendance")
      .find({ ownerId: user.id, departmentId: user.departmentId }, { projection: { history: 0 } })
      .sort({ day: -1 })
      .limit(30)
      .toArray(),
  ]);
  if (people.length > 300) throw new Error("Register size exceeded");
  const byId = new Map(entries.map((r) => [r.ownerId, r]));
  const rows = people
    .filter((p) => dayKey(p.createdAt) <= day)
    .map((person) => {
      const id = String(person._id),
        record = byId.get(id);
      return {
        id,
        name: person.name,
        email: person.email,
        role: person.role,
        record,
        status: record?.status || "unmarked",
        editable:
          managed &&
          id !== user.id &&
          record?.status !== "present" &&
          (user.role === "admin" || !["manager", "admin"].includes(person.role)),
      };
    });
  return { rows, recent };
}
