import test from "node:test";
import assert from "node:assert/strict";
import { listOptions, listUrl, recordFilter } from "../lib/listing.mjs";
const employee = {
  active: true,
  id: "a".repeat(24),
  role: "employee",
  departmentId: "c".repeat(24),
};
const manager = { ...employee, role: "manager" };
const other = "b".repeat(24);

test("owner filters cannot widen personal or department access", () => {
  for (const role of ["employee", "student"]) {
    assert.deepEqual(recordFilter({ ...employee, role }, "tasks", { owner: other }), {
      ownerId: employee.id,
      departmentId: employee.departmentId,
    });
  }
  assert.throws(() => recordFilter({ ...employee, role: "student" }, "leads", {}));
  assert.deepEqual(recordFilter(manager, "leads", { owner: other, status: "callback" }), {
    departmentId: manager.departmentId,
    ownerId: other,
    status: "callback",
  });
});
test("overdue and unfinished lists hide completed tasks", () => {
  const match = recordFilter(manager, "tasks", { status: "overdue" }, "2026-12-20");
  assert.deepEqual(match.dueDate, { $lt: "2026-12-20" });
  assert.deepEqual(match.status, { $in: ["open", "in_progress"] });
  assert.ok(!recordFilter(manager, "tasks", { status: "unfinished" }).dueDate);
  assert.deepEqual(recordFilter(manager, "leads", { status: "overdue" }), {
    departmentId: manager.departmentId,
  });
});
test("search is literal, length bounded and uses known fields", () => {
  const q = "ACME (East).*";
  const leads = recordFilter(employee, "leads", { q });
  const pattern = new RegExp(leads.$or[0].name.$regex);
  assert.equal(pattern.test(q), true);
  assert.equal(pattern.test("ACME East"), false);
  assert.equal(listOptions("tasks", { q: "s".repeat(400) }).q.length, 80);
  assert.deepEqual(
    listOptions("tasks", { q: {}, status: ["overdue"], owner: { $gt: 0 }, page: "-1" }),
    { q: "", status: "", owner: "", page: 1 },
  );
  assert.throws(() => listOptions("users", {}));
});
test("list links keep filters and use a local path for edits and pagination", () => {
  const clean = listOptions("leads", {
    q: "  a & b  ",
    status: "callback",
    page: "3",
    notice: "saved",
    next: "https://example.invalid",
  });
  assert.equal(listUrl("leads", clean, { page: 4 }), "/leads?q=a+%26+b&status=callback&page=4");
  assert.equal(
    listUrl("leads", clean, { page: 1, edit: other }),
    "/leads?q=a+%26+b&status=callback&edit=" + other,
  );
});
