import test from "node:test";
import assert from "node:assert/strict";
import { servePanel } from "../lib/server/panel-runtime.js";
import * as hr from "../panels/api/hr.js";
import * as tasks from "../panels/api/tasks.js";
import * as sales from "../panels/api/sales.js";

const modules = { hr, tasks, sales };
const user = { active: true, id: "private-owner", departmentId: "private-team", role: "manager" };
const sample = {
  hr: { admin: 0, manager: 1, employee: 19 },
  sales: { untouched: 5, callback: 3, not_interested: 1, interested: 2, converted: 1 },
  tasks: { open: 1, in_progress: 2, completed: 6, overdue: 1 },
};
const run = (id, options = {}) =>
  servePanel(id, {
    authenticate: async () => user,
    read: async (name) => sample[name],
    load: async () => modules[id],
    env: {},
    ...options,
  });

test("a failed HR request leaves the sales and task responses intact", async () => {
  const read = async (name) => {
    if (name === "hr") throw Error("internal HR details");
    return sample[name];
  };
  const [people, leads, work] = await Promise.all(
    ["hr", "sales", "tasks"].map((id) => run(id, { read })),
  );
  assert.deepEqual([people.status, leads.status, work.status], [503, 200, 200]);
  const message = await people.text();
  assert.match(message, /Human resources unavailable/);
  assert.doesNotMatch(message, /internal HR details|private-team|<strong>0/);
  assert.match(await leads.text(), /<strong>12<\/strong>/);
  assert.match(await work.text(), /<strong>9<\/strong>/);
  assert.match(await (await run("hr")).text(), /<strong>20<\/strong>/);
});
test("time limit contains stalled reads and aborts work even if the dependency ignores the signal", async () => {
  let signal;
  const result = await run("hr", {
    timeout: 25,
    read: (_name, _user, s) => {
      signal = s;
      return new Promise(() => {});
    },
  });
  assert.equal(result.status, 503);
  assert.equal(signal.aborted, true);
  assert.equal((await run("tasks")).status, 200);
});
test("missing session, first-login user and employee HR access are denied before any query", async () => {
  let reads = 0;
  for (const [principal, status] of [
    [null, 401],
    [{ ...user, needsPasswordChange: true }, 401],
    [{ ...user, role: "employee" }, 403],
  ]) {
    assert.equal(
      (
        await run("hr", {
          authenticate: async () => principal,
          read: () => {
            reads++;
          },
        })
      ).status,
      status,
    );
  }
  assert.equal((await run("unknown")).status, 404);
  assert.equal(reads, 0);
});
test("all frames enforce the sandbox and data access is never publicly cached", async () => {
  for (const name of Object.keys(modules)) {
    const response = await run(name);
    assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.match(
      response.headers.get("content-security-policy"),
      /default-src 'none'.*frame-ancestors 'self'.*sandbox/,
    );
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.doesNotMatch(await response.text(), /<script|private-team|private-owner/);
    assert.equal(
      (await run(name, { env: { [name.toUpperCase() + "_PANEL_DISABLED"]: "true" } })).status,
      503,
    );
    assert.equal(
      (
        await run(name, {
          load: async () => {
            throw Error("renderer unavailable");
          },
        })
      ).status,
      503,
    );
  }
});
test("an independently deployed panel gets versioned counts only and requires its own token", async (t) => {
  const token = "a".repeat(40);
  const original = process.env.HR_PANEL_TOKEN;
  const appId = process.env.PANEL_ID;
  t.after(() => {
    if (original === undefined) delete process.env.HR_PANEL_TOKEN;
    else process.env.HR_PANEL_TOKEN = original;
    if (appId === undefined) delete process.env.PANEL_ID;
    else process.env.PANEL_ID = appId;
  });
  process.env.PANEL_ID = "hr";
  process.env.HR_PANEL_TOKEN = token;
  const env = { HR_PANEL_URL: "https://example.invalid/api/hr", HR_PANEL_TOKEN: token };
  let calls = 0;
  const result = await run("hr", {
    env,
    load: () => assert.fail("local renderer should not run"),
    request: async (url, init) => {
      calls++;
      const req = new Request(url, init);
      assert.equal(req.headers.get("cookie"), null);
      assert.equal(init.redirect, "error");
      assert.deepEqual(JSON.parse(init.body), { version: 1, panel: "hr", counts: sample.hr });
      return hr.default.fetch(req);
    },
  });
  assert.equal(result.status, 200);
  assert.equal(calls, 1);
  assert.doesNotMatch(await result.text(), new RegExp(token));
  const bad = await hr.default.fetch(new Request(env.HR_PANEL_URL, { method: "POST" }));
  assert.equal(bad.status, 401);
  assert.equal(
    (await tasks.default.fetch(new Request(env.HR_PANEL_URL, { method: "POST" }))).status,
    404,
  );
});
test("partial, unsafe, or mismatched remote replies fail inside their own frame", async () => {
  const env = { HR_PANEL_URL: "https://example.invalid/api/hr", HR_PANEL_TOKEN: "x".repeat(40) };
  const view = hr.render(sample.hr);
  for (const request of [
    async () => new Response(null, { status: 503 }),
    async () => Response.json({ ...view, panel: "sales" }),
    async () => Response.json({ ...view, html: view.html + "<script>bad()</script>" }),
    async () => Response.json({ ...view, html: "x".repeat(18000) }),
    async () => Response.json({ ...view, version: 2 }),
    async () => {
      throw Error("private error");
    },
  ]) {
    const response = await run("hr", { env, request });
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /bad\(\)|private error/);
  }
  assert.equal(
    (await run("hr", { env, request: () => new Promise(() => {}), timeout: 25 })).status,
    503,
  );
  assert.equal((await run("sales", { env })).status, 200);
});
test("renderers reject raw records, invalid counts and impossible totals", () => {
  assert.throws(() => hr.render({ ...sample.hr, email: "member@example.invalid" }));
  assert.throws(() => tasks.render({ ...sample.tasks, overdue: 6 }));
  assert.throws(() => sales.render({ ...sample.sales, callback: -2 }));
});
