// Invoked by mongo.integration.mjs using its disposable loopback MongoDB only.
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { parseCommand } from "../lib/server/commands.js";
import { prepare, consume, readDraft } from "../lib/server/workflows.js";
import { register, markDay, punch } from "../lib/server/attendance.js";
import { referralAccess, replyToReferral } from "../lib/server/referrals.js";
import { dayKey, scope } from "../lib/policy.mjs";
import { records, upcoming } from "../lib/server/records.js";
import { setFeatures } from "../lib/server/access.js";
import { profile } from "../lib/features.mjs";
import { hiring, workload, attendanceToday } from "../lib/server/insights.js";
import { safeUser } from "../lib/server/db.js";

export async function checkOperations(db, admin) {
  const now = new Date("2026-12-30T04:00:00Z"),
    day = dayKey(now);
  const hr = String((await db.collection("departments").findOne({ key: "human resources" }))._id);
  async function add(name, role, departmentId = admin.departmentId) {
    const _id = new ObjectId(),
      row = {
        ...admin,
        _id,
        name,
        role,
        departmentId,
        createdAt: now,
        needsPasswordChange: false,
        email: String(_id) + "@example.invalid",
      };
    await db.collection("users").insertOne(row);
    return safeUser(row);
  }
  const manager = await add("Manager", "manager"),
    staff = await add("Neha", "employee"),
    student = await add("Riya", "student"),
    other = await add("Other", "student", hr),
    recruiter = await add("Sam", "employee", hr);
  const plan = (user, command) => prepare(db, user, parseCommand(command, now), now);
  const yes = (user, id) => consume(db, user, id, true, now);
  await assert.rejects(plan(manager, "Assign test to Other"), /person/);
  await assert.rejects(plan(manager, "Assign test to student Neha"), /person/);
  const task = await plan(manager, "Assign submit CV to Neha tomorrow");
  assert.equal(await db.collection("tasks").countDocuments({ title: "submit CV" }), 0);
  assert.equal(await readDraft(db, staff, task, now), null);
  assert.equal(await readDraft(db, manager, task, new Date(+now + 300001)), null);
  await assert.rejects(yes(staff, task), /expired/);
  await assert.rejects(yes({ ...manager, authVersion: 2 }, task), /expired/);
  const duplicate = await Promise.allSettled([yes(manager, task), yes(manager, task)]);
  assert.equal(duplicate.filter((r) => r.status === "fulfilled").length, 1);
  const jobs = db.collection("tasks");
  assert.equal(await jobs.countDocuments({ title: "submit CV", ...scope(staff) }), 1);
  const transfer = await plan(manager, "Reassign submit CV to student Riya");
  await yes(manager, transfer);
  const row = await jobs.findOne({ title: "submit CV", ...scope(student) });
  const findTasks = (actor, params) => records(actor, "tasks", params, async () => db);
  const edit = String(row._id);
  const owned = await findTasks(student, { edit, owner: staff.id, q: "Submit" });
  assert.equal(owned.rows.length, 1);
  assert.equal(owned.selected.title, "submit CV");
  assert.equal(owned.selected.history, undefined);
  assert.equal(owned.targets.length, 0);
  const denied = await findTasks(staff, { edit, owner: student.id, q: "Submit" });
  assert.equal(denied.rows.length, 0);
  assert.equal(denied.selected, null);
  const scoped = await findTasks(manager, { owner: student.id, q: "submit CV", status: "open" });
  assert.equal(scoped.rows.length, 1);
  assert.equal((await findTasks(manager, { q: ".*" })).rows.length, 0);
  assert.equal(
    (await upcoming(student, AbortSignal.timeout(2500), async () => db))[0].title,
    "submit CV",
  );
  assert.equal((await upcoming(other, AbortSignal.timeout(2500), async () => db)).length, 0);
  await assert.rejects(
    records(student, "leads", {}, async () => db),
    /Forbidden/,
  );
  assert.equal(row.history.at(-1).fromOwnerId, staff.id);
  assert.equal(row.dueDate, "2026-12-31");
  assert.equal(await jobs.countDocuments({ title: "submit CV", ...scope(staff) }), 0);
  const stale = await plan(manager, "Reassign submit CV to Neha");
  await jobs.updateOne({ _id: row._id }, { $inc: { version: 1 } });
  await assert.rejects(yes(manager, stale), /stale/);
  const cancelled = await plan(manager, "Assign call to Riya");
  assert.equal(await consume(db, manager, cancelled, false, now), "cancelled");
  await assert.rejects(yes(manager, cancelled), /expired/);
  const off = await plan(manager, "Assign call to Riya");
  await db
    .collection("users")
    .updateOne({ _id: new ObjectId(student.id) }, { $set: { active: false } });
  await assert.rejects(yes(manager, off), /person/);
  await db
    .collection("users")
    .updateOne({ _id: new ObjectId(student.id) }, { $set: { active: true } });
  await add("Riya", "student");
  await assert.rejects(plan(manager, "Assign call to Riya"), /ambiguous/);
  const exact = await plan(manager, "Assign call to " + student.email);
  assert.equal((await readDraft(db, manager, exact, now)).plan.ownerId, student.id);

  await db.collection("leads").insertOne({
    name: "Noor Khan",
    email: "n@example.invalid",
    phone: "",
    company: "Private",
    ownerId: staff.id,
    departmentId: staff.departmentId,
    status: "callback",
    version: 1,
    createdAt: now,
    updatedAt: now,
    history: [{ at: now, actorId: manager.id, kind: "created" }],
  });
  const request = "Send candidate Noor Khan to HR: Call today";
  await assert.rejects(plan(recruiter, request), /lead/);
  const referral = await plan(staff, request);
  assert.equal(await yes(staff, referral), "refer");
  await assert.rejects(yes(staff, await plan(staff, request)), /duplicate/);
  const inbox = db.collection("referrals");
  const ticket = await inbox.findOne((await referralAccess(db, recruiter)).filter);
  assert.equal(ticket.messages[0].text, "Call today");
  assert.equal(ticket.company, undefined);
  assert.equal(await inbox.countDocuments((await referralAccess(db, manager)).filter), 0);
  const reply = { id: String(ticket._id), version: 1, note: "Spoke today", status: "contacted" };
  await assert.rejects(replyToReferral(db, staff, reply), /forbidden/);
  await assert.rejects(replyToReferral(db, manager, reply), /stale/);
  await replyToReferral(db, recruiter, reply, now);
  await assert.rejects(replyToReferral(db, recruiter, reply), /stale/);
  await replyToReferral(db, staff, { ...reply, version: 2, status: null, note: "Thank you" }, now);
  await replyToReferral(db, recruiter, { ...reply, version: 3, status: "closed" }, now);
  assert.equal((await inbox.findOne({ _id: ticket._id })).messages.length, 4);
  await assert.rejects(replyToReferral(db, staff, { ...reply, version: 4 }), /stale/);
  const manual = await prepare(
    db,
    staff,
    {
      kind: "newCandidate",
      note: "Interview",
      name: "New contact",
      phone: "",
      email: "member@example.invalid",
    },
    now,
  );
  await yes(staff, manual);
  assert.equal(await inbox.countDocuments({ active: true }), 1);
  const in1 = await plan(student, "Check me in"),
    in2 = await plan(student, "Clock in");
  const punches = await Promise.allSettled([yes(student, in1), yes(student, in2)]);
  assert.equal(punches.filter((p) => p.status === "fulfilled").length, 1);
  assert.equal(await db.collection("attendance").countDocuments({ ownerId: student.id, day }), 1);
  const finish = new Date(+now + 3600000);
  await punch(db, student, { kind: "out", day, version: 1 }, finish);
  await assert.rejects(punch(db, student, { kind: "out", day, version: 2 }, finish), /punch/);
  const leave = { ownerId: staff.id, day, version: 0, status: "leave", note: "Approved" };
  await markDay(db, manager, leave, now);
  await assert.rejects(markDay(db, manager, { ...leave, ownerId: other.id }, now), /forbidden/);
  await assert.rejects(
    markDay(db, manager, { ...leave, ownerId: student.id, version: 2 }, now),
    /stale/,
  );
  await assert.rejects(plan(staff, "Check in"), /punch/);
  await markDay(db, manager, { ...leave, status: "unmarked", version: 1 }, now);
  await yes(staff, await plan(staff, "mark my attendance"));
  const mine = await register(db, student, day);
  assert.equal(mine.rows.length, 1);
  assert.equal(+mine.recent[0].checkOut, +finish);
  assert.ok((await register(db, manager, day)).rows.every((r) => r.id !== other.id));
  assert.ok((await register(db, safeUser(admin), day)).rows.some((r) => r.id === other.id));
  const board = await records(
    student,
    "tasks",
    { owner: staff.id, q: "submit CV" },
    async () => db,
    true,
  );
  assert.equal(board.lanes.flatMap((l) => l.items).length, 1);
  assert.equal(board.lanes[0].items[0].ownerId, student.id);
  const signal = AbortSignal.timeout(3500);
  assert.equal((await hiring(db, recruiter, signal)).counts.pending, 1);
  assert.equal((await hiring(db, manager, signal)).counts.pending, 0);
  assert.equal((await attendanceToday(db, manager, signal, day)).counts.present, 2);
  assert.ok((await workload(db, manager, signal, day)).every((item) => item.id !== other.id));
  const pending = await plan(manager, "Assign review to Neha");
  const settings = {
    departmentId: manager.departmentId,
    role: "manager",
    version: 0,
    enabled: ["chat", "commands"],
  };
  const current = async () =>
    profile(
      manager,
      await db.collection("departments").findOne({ _id: new ObjectId(manager.departmentId) }),
    );
  await setFeatures(db, safeUser(admin), settings);
  await assert.rejects(setFeatures(db, safeUser(admin), settings), /Stale/);
  const restricted = await current();
  assert.equal(await readDraft(db, restricted, pending, now), null);
  await assert.rejects(yes(restricted, pending), /Forbidden/);
  await assert.rejects(findTasks(restricted, {}), /Forbidden/);
  await setFeatures(db, safeUser(admin), {
    ...settings,
    enabled: ["tasks", "referrals"],
    version: 1,
  });
  const manualUser = await current();
  assert.equal(await readDraft(db, manualUser, exact, now), null);
  await assert.rejects(yes(manualUser, exact), /expired/);
  const manualDraft = await prepare(
    db,
    manualUser,
    { kind: "newCandidate", name: "Candidate", phone: "123456", email: "", note: "Arrange call" },
    now,
    true,
  );
  assert.ok(await readDraft(db, manualUser, manualDraft, now));
  assert.equal(await yes(manualUser, manualDraft), "newCandidate");
  console.log("PASS board scope, role policy updates, pending commands and dashboard queries");
  console.log(
    "PASS command ownership, one-time confirmation, task transfer, HR updates and attendance concurrency",
  );
}
