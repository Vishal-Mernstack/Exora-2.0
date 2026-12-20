import "server-only";
import { allowPlan, check, allowed } from "../features.mjs";
import { isDeepStrictEqual } from "node:util";
import { scope, canManage, canAssign, validDay, textField } from "../policy.mjs";
import { oid } from "./db.js";
import { punch, punchPlan } from "./attendance.js";
import { openReferral, referralPlan } from "./referrals.js";
import { refuse } from "./commands.js";

const matching = { collation: { locale: "en", strength: 2 }, maxTimeMS: 1800 };

async function taskPlan(d, user, input) {
  if (!canManage(user)) refuse("forbidden");
  const { kind } = input;
  const name = input.ownerId ? null : textField(input.owner, 254);
  const lookup = input.ownerId
    ? { _id: oid(input.ownerId) }
    : name.includes("@")
      ? { email: name.toLowerCase() }
      : { name };
  const targets = await d
    .collection("users")
    .find(
      { ...scope(user), active: true, ...lookup, ...(input.student ? { role: "student" } : {}) },
      { ...matching, projection: { name: 1, email: 1, active: 1, departmentId: 1, role: 1 } },
    )
    .limit(2)
    .toArray();
  if (targets.length !== 1) refuse(targets.length ? "ambiguous" : "person");
  const target = targets[0];
  if (!canAssign(user, target)) refuse("forbidden");
  const ownerId = String(target._id);
  const base = {
    kind,
    ownerId,
    owner: target.name,
    ownerEmail: target.email,
    ownerRole: target.role,
    departmentId: target.departmentId,
  };
  if (kind === "assign")
    return { ...base, title: textField(input.title, 160), dueDate: validDay(input.dueDate) };
  const filter = input.taskId ? { _id: oid(input.taskId) } : { title: textField(input.work, 160) };
  const matches = await d
    .collection("tasks")
    .find(
      { ...scope(user), ...filter, status: { $ne: "completed" } },
      {
        ...matching,
        projection: { title: 1, version: 1, dueDate: 1, ownerId: 1, departmentId: 1 },
      },
    )
    .limit(2)
    .toArray();
  if (matches.length !== 1) refuse(matches.length ? "ambiguousTask" : "task");
  const row = matches[0];
  if (input.version != null && row.version !== input.version) refuse("stale");
  if (ownerId === row.ownerId) refuse("same");
  const old = await d
    .collection("users")
    .findOne({ _id: oid(row.ownerId), ...scope(user) }, { projection: { name: 1 } });
  return {
    ...base,
    taskId: String(row._id),
    title: row.title,
    dueDate: row.dueDate,
    version: row.version,
    fromOwnerId: row.ownerId,
    fromDepartmentId: row.departmentId,
    fromOwner: old?.name || "Previous owner",
  };
}

async function planFor(d, user, input, now) {
  allowPlan(user, input.kind);
  switch (input.kind) {
    case "assign":
    case "transfer":
      return taskPlan(d, user, input);
    case "refer":
    case "newCandidate":
      return referralPlan(d, user, input);
    case "in":
    case "out":
      return punchPlan(d, user, input, now);
    default:
      refuse();
  }
}
function draftFilter(user, now) {
  scope(user);
  return {
    ...(!allowed(user, "commands") ? { manual: true } : {}),
    ownerId: user.id,
    authVersion: user.authVersion,
    role: user.role,
    departmentId: user.departmentId,
    expiresAt: { $gt: now },
  };
}

export async function prepare(d, user, input, now = new Date(), manual = false) {
  if (!manual) check(user, "commands");
  else if (!["transfer", "refer", "newCandidate"].includes(input.kind)) refuse("forbidden");
  const plan = await planFor(d, user, input, now);
  const result = await d
    .collection("commandDrafts")
    .insertOne({
      ...draftFilter(user, now),
      ...(manual ? { manual: true } : {}),
      plan,
      expiresAt: new Date(now.getTime() + 5 * 60000),
    });
  return String(result.insertedId);
}
export async function readDraft(d, user, id, now = new Date()) {
  const draft = await d
    .collection("commandDrafts")
    .findOne({ _id: oid(id), ...draftFilter(user, now) }, { projection: { plan: 1 } });
  if (draft) {
    try {
      allowPlan(user, draft.plan.kind);
    } catch {
      return null;
    }
  }
  return draft;
}

async function saveTask(d, user, plan, now) {
  const { ownerId, departmentId, title, dueDate } = plan;
  await d.collection("tasks").insertOne({
    title,
    dueDate,
    ownerId,
    departmentId,
    status: "open",
    version: 1,
    createdAt: now,
    updatedAt: now,
    history: [{ at: now, actorId: user.id, kind: "created", ownerId, status: "open" }],
  });
}

export async function assignTask(d, user, input) {
  allowPlan(user, "assign");
  const plan = await taskPlan(d, user, {
    kind: "assign",
    ownerId: input.ownerId,
    title: input.title,
    dueDate: input.dueDate,
  });
  await saveTask(d, user, plan, new Date());
}
async function transferTask(d, user, plan, now) {
  const { taskId, version, fromOwnerId, fromDepartmentId, ownerId, departmentId } = plan;
  const history = {
    at: now,
    kind: "reassigned",
    actorId: user.id,
    fromOwnerId,
    fromDepartmentId,
    toOwnerId: ownerId,
    toDepartmentId: departmentId,
  };
  const result = await d.collection("tasks").updateOne(
    {
      _id: oid(taskId),
      ...scope(user),
      version,
      ownerId: fromOwnerId,
      status: { $ne: "completed" },
    },
    {
      $set: { ownerId, departmentId, updatedAt: now },
      $inc: { version: 1 },
      $push: { history: { $each: [history], $slice: -100 } },
    },
  );
  if (result.modifiedCount !== 1) refuse("stale");
}

// Consume a preview once, even on parallel POSTs. Resolve every relationship again
// with the current session. The browser supplies no writable fields at confirmation.
export async function consume(d, user, id, confirm, now = new Date()) {
  const draft = await d
    .collection("commandDrafts")
    .findOneAndDelete({ _id: oid(id), ...draftFilter(user, now) });
  if (!draft) refuse("expired");
  if (confirm !== true) return "cancelled";
  const plan = await planFor(d, user, draft.plan, now);
  if (!isDeepStrictEqual(plan, draft.plan)) refuse("stale");
  switch (plan.kind) {
    case "assign":
      await saveTask(d, user, plan, now);
      break;
    case "transfer":
      await transferTask(d, user, plan, now);
      break;
    case "refer":
    case "newCandidate":
      await openReferral(d, user, plan, now);
      break;
    case "in":
    case "out":
      await punch(d, user, plan, now);
      break;
    default:
      refuse();
  }
  return plan.kind;
}
