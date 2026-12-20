import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { allowed, allowPlan, profile, validateGrant, dashboardFor } from "../lib/features.mjs";
import { questionPlan, answerQuestion } from "../lib/server/chat.js";
import { rankChat } from "../lib/server/openrouter.js";
import { setFeatures } from "../lib/server/access.js";
import { sameOriginWrite } from "../lib/server/security.js";
import { servePanel } from "../lib/server/panel-runtime.js";
import { listOptions, listUrl } from "../lib/listing.mjs";
const manager = { id: "a".repeat(24), active: true, departmentId: "b".repeat(24), role: "manager" };
const dept = { _id: manager.departmentId, key: "human resources", name: "Human Resources" };
const hr = profile(manager, dept);
const admin = { ...manager, role: "admin" };
test("dashboard identity comes from department and role, never the display name", () => {
  assert.equal(dashboardFor(hr).kind, "hr");
  assert.equal(dashboardFor({ ...hr, role: "employee" }).kind, "recruiter");
  assert.equal(dashboardFor({ ...hr, role: "student" }).kind, "student");
  assert.equal(
    dashboardFor({ ...manager, name: "HR Manager", departmentName: "Operations" }).kind,
    "manager",
  );
  assert.equal(dashboardFor(admin).kind, "admin");
  assert.equal(allowed(hr, "leads"), false);
  assert.equal(allowed(hr, "chat"), true);
  assert.equal(allowed(hr, "access"), false);
  assert.equal(allowed(admin, "access"), true);
  assert.equal(allowed(admin, "unknown"), false);
  assert.throws(() => profile(manager, { ...dept, _id: "wrong" }));
  assert.throws(() => profile(manager, { ...dept, features: { manager: { enabled: null } } }));
});
test("role ceilings and command dependencies cannot be bypassed with a custom grant", () => {
  for (const grant of [["chat"], ["team"], ["access"], ["tasks", "tasks"], ["/leads"], [{}]])
    assert.throws(() => validateGrant("employee", grant));
  assert.throws(() => validateGrant("admin", []));
  const limited = profile(manager, {
    ...dept,
    features: { manager: { enabled: ["commands", "referrals"] } },
  });
  assert.throws(() => allowPlan(limited, "transfer"));
  assert.throws(() => allowPlan(limited, "refer"));
  assert.throws(() => allowPlan(limited, "in"));
  assert.throws(() => allowPlan(limited, "constructor"));
  allowPlan(limited, "newCandidate");
  assert.throws(() => allowed({ ...limited, active: false }, "tasks"));
  assert.equal(allowed({ ...hr, enabled: [] }, "tasks"), false);
});
test("access changes require admin, valid grants and a current revision", async () => {
  let calls = 0;
  const db = {
    collection: () => ({
      updateOne: async (filter, change) => {
        calls++;
        assert.equal(filter["features.manager.version"], 5);
        assert.equal(change.$push["features.manager.history"].$slice, -50);
        assert.equal(change.$inc["features.manager.version"], 1);
        return { modifiedCount: 0 };
      },
    }),
  };
  const settings = { role: "manager", departmentId: dept._id, enabled: ["tasks"], version: 5 };
  await assert.rejects(setFeatures(db, manager, settings), /Forbidden/);
  await assert.rejects(setFeatures(db, admin, { ...settings, role: "admin" }));
  await assert.rejects(setFeatures(db, admin, { ...settings, enabled: ["../admin"] }));
  await assert.rejects(setFeatures(db, admin, settings), /Stale/);
  assert.equal(calls, 1);
});
test("a disabled frame cannot issue queries even through a direct URL", async () => {
  for (const id of ["sales", "tasks", "hr"]) {
    let called = false;
    const response = await servePanel(id, {
      authenticate: async () => ({ ...manager, enabled: [] }),
      read: async () => {
        called = true;
      },
    });
    assert.equal(response.status, 403);
    assert.equal(called, false);
  }
});
test("chat honors feature restrictions and never treats a question as a database instruction", async () => {
  for (const role of ["student", "employee"])
    assert.throws(() => questionPlan({ ...manager, role }, "Summary"));
  assert.throws(() => questionPlan({ ...manager, enabled: ["tasks"] }, "Summary"));
  assert.throws(() => questionPlan(manager, "x".repeat(321)));
  const noSales = questionPlan(hr, "Show my sales leads");
  assert.deepEqual(noSales.enabled, []);
  const user = { ...manager, enabled: ["tasks", "chat"] };
  const answer = await answerQuestion({
    user,
    input: "Summary of team and tasks",
    d: {
      collection(name) {
        assert.equal(name, "tasks");
        return {
          aggregate(p) {
            assert.deepEqual(p[0].$match, { departmentId: user.departmentId });
            return { toArray: async () => [{ _id: "open", count: 4, overdue: 2 }] };
          },
        };
      },
    },
  });
  assert.deepEqual(answer.links, [{ href: "/tasks", label: "Tasks" }]);
  assert.match(answer.text, /2 overdue/);
  assert.equal(questionPlan(user, "Who is absent?").attendance, null);
  assert.equal(questionPlan(manager, "List overdue tasks").due, "overdue");
});
test("AI chat shares caps, sends fixed count keys only and rejects untrusted output", async () => {
  const limits = [],
    requests = [];
  let cached = null;
  const args = {
    user: hr,
    stats: {
      tasks: { overdue: 4, in_progress: 2, open: 1, title: "private" },
      attendance: { absent: 2, unmarked: 0, name: "private" },
    },
    date: "2026-12-20",
    env: { OPENROUTER_API_KEY: "fixture" },
    rateLimit: async (...a) => {
      limits.push(a);
      return true;
    },
    summaries: {
      async findOne() {
        return cached;
      },
      async updateOne(_, change) {
        if (change.$set.text) cached = change.$set;
        return { modifiedCount: 1 };
      },
      async deleteOne() {},
    },
    request: async (url, init) => {
      requests.push(init.body);
      return Response.json({
        choices: [
          { finish_reason: "stop", message: { content: '{"priorities":["absent","overdue"]}' } },
        ],
      });
    },
  };
  const first = await rankChat(args);
  assert.equal(first.picks.length, 2);
  assert.match(first.picks[0], /absent/);
  assert.doesNotMatch(requests[0], /private|fixture|aaaaaaaaaaaa|bbbbbbbbbbbb/);
  assert.deepEqual(limits, [
    ["ai-user:" + hr.id, 3, 3600000],
    ["ai-global", 20, 86400000],
  ]);
  assert.match((await rankChat(args)).source, /cached/);
  assert.equal(requests.length, 1);
  cached = null;
  const result = await rankChat({
    ...args,
    request: async () =>
      Response.json({
        choices: [
          { finish_reason: "stop", message: { content: '{"priorities":["unknown","overdue"]}' } },
        ],
      }),
  });
  assert.match(result.source, /Local/);
  assert.doesNotMatch(result.picks.join(" "), /unknown/);
  await assert.rejects(rankChat({ ...args, user: { ...hr, enabled: ["chat"] } }), /Forbidden/);
  assert.match((await rankChat({ ...args, rateLimit: async () => false })).source, /limit/);
  assert.equal(requests.length, 1);
});
test("same-origin writes require a matching origin and host", () => {
  assert.equal(sameOriginWrite("https://example.org", "example.org", "same-origin"), true);
  for (const origin of [
    null,
    "null",
    "https://other.invalid",
    "https://example.org:8181",
    "https://example.org/path",
  ])
    assert.equal(sameOriginWrite(origin, "example.org"), false);
  assert.equal(sameOriginWrite("https://example.org", "example.org", "cross-site"), false);
});
test("task view and lane paging preserve validated filters", () => {
  const opts = listOptions("tasks", {
    openPage: "2",
    in_progressPage: "-1",
    completedPage: "0",
    q: " review ",
    owner: manager.id,
  });
  assert.equal(listUrl("tasks", opts), "/tasks?q=review&owner=" + manager.id + "&openPage=2");
  assert.equal(
    listUrl("tasks", listOptions("tasks", { view: "list", openPage: "2" })),
    "/tasks?view=list",
  );
  assert.equal(listUrl("leads", listOptions("leads", { view: "list", openPage: "2" })), "/leads");
});
test("locked runtime packages use the npm registry and SHA-512 integrity", () => {
  const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url)));
  for (const [path, row] of Object.entries(lock.packages)) {
    if (!path) continue;
    assert.equal(new URL(row.resolved).origin, "https://registry.npmjs.org", path);
    assert.match(row.integrity, /^sha512-[a-zA-Z0-9+/]{86}==$/, path);
  }
});
