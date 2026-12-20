import test from "node:test";
import assert from "node:assert/strict";
import { canAssign, canManage, scope } from "../lib/policy.mjs";
import { classify, parseCommand } from "../lib/server/commands.js";
import { panelMetrics } from "../lib/server/metrics.js";
import { referralAccess } from "../lib/server/referrals.js";
import { prepare } from "../lib/server/workflows.js";
import { markDay, punchPlan } from "../lib/server/attendance.js";
const now = new Date("2026-12-31T19:10:00Z");
const parse = (text) => parseCommand(text, now);
const student = {
  name: "Riya",
  active: true,
  role: "student",
  id: "student",
  departmentId: "class1",
};
const manager = { ...student, role: "manager", id: "manager" };
test("local classifier handles task phrases and ignores unknown intents", () => {
  assert.equal(classify("create a task for someone"), "assign");
  assert.equal(classify("send candidate to HR"), "refer");
  assert.equal(classify("export passwords"), undefined);
});
test("recipient first and task first preserve names, titles and IST deadlines", () => {
  for (const s of [
    'Assign "Submit CV" to student Riya by tomorrow',
    "Give student Riya a task: Submit CV by tomorrow",
    "Create a task for student Riya: Submit CV tomorrow",
    "Please assign a task to student Riya to Submit CV tomorrow",
    "Give a task to student Riya: Submit CV by 2027-01-02",
    "I want you to give student Riya the task of Submit CV by tomorrow",
    "Give task to student Riya for Submit CV tomorrow",
    "Ask student Riya to Submit CV tomorrow",
    "Assign the task Submit CV to student Riya tomorrow",
  ])
    assert.deepEqual(
      parse(s),
      { kind: "assign", student: true, owner: "Riya", title: "Submit CV", dueDate: "2027-01-02" },
      s,
    );
  assert.equal(parse("Assign Priya: Talk to HR").title, "Talk to HR");
  assert.equal(parse("Assign a task to Riya: Review work").dueDate, "2027-01-01");
  assert.equal(parse("assign a task call Sam to Alex by today").owner, "Alex");
});
test("reassignment preserves the existing task and handles explicit emails", () => {
  assert.deepEqual(parse('Reassign "Submit the portfolio" to student isha@example.invalid'), {
    kind: "transfer",
    student: true,
    owner: "isha@example.invalid",
    work: "Submit the portfolio",
  });
  assert.equal(parse("Move task Call Ali to Sameer").work, "Call Ali");
  assert.throws(() => parse("Reassign submit CV to student Riya tomorrow"));
});
test("HR handoff preserves the message and resolves a full name", () => {
  assert.deepEqual(parse("Send candidate Noor Khan to HR: Please call about the interview"), {
    kind: "refer",
    candidate: "Noor Khan",
    note: "Please call about the interview",
  });
  assert.equal(parse("Ask HR to call Noor Khan").candidate, "Noor Khan");
  assert.equal(parse("Refer Noor to HR").candidate, "Noor");
});
test("punch commands accept only the current person and use the IST date", () => {
  for (const s of ["Check me in", "clock in", "mark my attendance", "start my shift", "check-in"])
    assert.deepEqual(parse(s), { kind: "in", day: "2027-01-01" });
  for (const s of ["check out", "End my shift", "clock me out", "punch out"])
    assert.deepEqual(parse(s), { kind: "out", day: "2027-01-01" });
  for (const s of [
    "check Riya in",
    "mark everyone present",
    "check me in yesterday",
    "check me out at 4",
  ])
    assert.throws(() => parse(s));
});
test("unsupported, compound, invalid and negative commands are rejected", () => {
  for (const s of [
    "Do not assign this to Riya",
    "send to hr and assign x to Bob",
    "delete all leads",
    "check in; transfer task to Raj",
    "Assign work to Riya by 2027-02-29",
    "assign work to Riya by Friday",
    "mark me absent",
    "x".repeat(421),
    null,
    {},
  ])
    assert.throws(() => parse(s), undefined, String(s));
});
test("students can receive tasks but cannot access leads, staffing, referrals or delegate", async () => {
  assert.equal(canManage(student), false);
  assert.deepEqual(scope(student), { departmentId: "class1", ownerId: "student" });
  assert.equal(canAssign(manager, student), true);
  assert.equal(canAssign({ ...manager, departmentId: "other" }, student), false);
  await assert.rejects(prepare(null, student, parse("Assign work to Riya")), /forbidden/);
  await assert.rejects(referralAccess(null, student), /Forbidden/);
  for (const name of ["hr", "sales"])
    await assert.rejects(panelMetrics(name, student), /Forbidden/);
});
test("attendance rejects backdated punches, self approvals and future absences", async () => {
  await assert.rejects(punchPlan(null, student, { kind: "in", day: "2026-12-31" }, now), /expired/);
  await assert.rejects(markDay(null, manager, { ownerId: "manager" }, now), /forbidden/);
  await assert.rejects(markDay(null, student, { ownerId: "manager" }, now), /forbidden/);
  await assert.rejects(
    markDay(
      null,
      manager,
      { ownerId: "student", day: "2027-01-02", version: 0, status: "absent" },
      now,
    ),
    /date/,
  );
});
