import test from "node:test";
import assert from "node:assert/strict";
import { buildBrief } from "../lib/server/openrouter.js";

const user = { active: true, role: "manager", id: "private-owner", departmentId: "private-team" };
const metrics = {
  leads: { untouched: 2, callback: 1, interested: 1, not_interested: 0, converted: 2 },
  tasks: { open: 2, in_progress: 1, completed: 3 },
  overdue: 1,
  employees: 4,
  date: "2026-12-19",
};
const env = { OPENROUTER_API_KEY: "test-only" };
const reply = (content = '{"priorities":["overdue","callbacks"]}', finish_reason = "stop") =>
  Response.json({ choices: [{ message: { content }, finish_reason }] });

function fixture() {
  const cache = new Map(),
    requests = [],
    limits = [];
  const summaries = {
    async findOne({ _id, expiresAt }) {
      const row = cache.get(_id);
      return row?.expiresAt > expiresAt.$gt ? row : null;
    },
    async updateOne({ _id, expiresAt }, change, options) {
      const row = cache.get(_id);
      if (options?.upsert) {
        if (row && row.expiresAt > expiresAt.$lte)
          throw Object.assign(new Error("duplicate"), { code: 11000 });
      } else if (+row?.expiresAt !== +expiresAt) return { modifiedCount: 0 };
      cache.set(_id, change.$set);
      return { modifiedCount: 1 };
    },
    async deleteOne({ _id, expiresAt }) {
      if (+cache.get(_id)?.expiresAt === +expiresAt) cache.delete(_id);
    },
  };
  const run = (overrides = {}) =>
    buildBrief({
      user,
      metrics,
      env,
      summaries,
      generate: true,
      request: async (...args) => {
        requests.push(args);
        return reply();
      },
      rateLimit: async (...args) => {
        limits.push(args);
        return true;
      },
      ...overrides,
    });
  return { cache, requests, limits, run };
}
test("no key, explicit opt-out, invalid budget, employee and page views never call AI", async () => {
  const { run, requests, limits, cache } = fixture();
  for (const change of [
    { OPENROUTER_API_KEY: " " },
    { AI_ENABLED: "false" },
    { AI_DAILY_LIMIT: "0" },
    { AI_DAILY_LIMIT: "bad" },
  ]) {
    assert.equal((await run({ env: { ...env, ...change } })).status, "disabled");
  }
  assert.equal((await run({ user: { ...user, role: "employee" } })).status, "personal");
  assert.equal((await run({ generate: false })).status, "ready");
  assert.equal(requests.length + limits.length + cache.size, 0);
});
test("single-key setup pins the free endpoint and sends only counts and allowed action IDs", async () => {
  const { run, requests, limits } = fixture();
  const result = await run({
    metrics: {
      ...metrics,
      email: "private@example.invalid",
      leads: { ...metrics.leads, notes: "private-note" },
    },
  });
  assert.equal(result.status, "generated");
  assert.match(result.text, /3 completed \(50%\)/);
  assert.match(result.text, /1\. Review overdue tasks/);
  const [url, init] = requests[0],
    body = JSON.parse(init.body);
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, "Bearer test-only");
  assert.equal(init.redirect, "error");
  assert.equal(init.cache, "no-store");
  assert.ok(init.signal instanceof AbortSignal);
  assert.equal(body.model, "openai/gpt-oss-20b:free");
  assert.deepEqual(body.provider, {
    allow_fallbacks: false,
    data_collection: "deny",
    max_price: { prompt: 0, completion: 0, request: 0 },
  });
  assert.doesNotMatch(init.body, /private|test-only|2026-12-19/);
  assert.deepEqual(JSON.parse(body.messages[1].content).counts, {
    leads: metrics.leads,
    tasks: metrics.tasks,
    employees: 4,
    overdue: 1,
  });
  assert.deepEqual(limits, [
    ["ai-user:" + user.id, 3, 3600000],
    ["ai-global", 20, 86400000],
  ]);
});
test("reject invalid aggregates and unauthorized users", async () => {
  const { requests, run } = fixture();
  assert.equal(
    (await run({ metrics: { ...metrics, employees: "private" } })).status,
    "unavailable",
  );
  await assert.rejects(run({ user: { ...user, active: false } }), /Forbidden/);
  assert.equal(requests.length, 0);
});
test("scope, day, count and expiry determine cache hits", async () => {
  const { run, requests, cache } = fixture();
  await run();
  assert.equal((await run({ generate: false })).status, "cached");
  assert.equal((await run()).status, "cached");
  for (const change of [
    { user: { ...user, departmentId: "other" } },
    { user: { ...user, role: "admin" } },
    { metrics: { ...metrics, date: "2026-12-20" } },
    { metrics: { ...metrics, overdue: 0 } },
  ]) {
    assert.equal((await run({ ...change, generate: false })).status, "ready");
  }
  assert.equal(requests.length, 1);
  cache.values().next().value.expiresAt = new Date(0);
  assert.equal((await run()).status, "generated");
  assert.equal(requests.length, 2);
});
test("simultaneous requests share one generation", async () => {
  const { run, requests, limits } = fixture();
  const results = await Promise.all([run(), run(), run()]);
  assert.equal(results.filter((r) => r.status === "generated").length, 1);
  assert.equal(requests.length, 1);
  assert.equal(limits.length, 2);
});
test("per-user and global limits release reservations", async () => {
  const { run, requests, cache } = fixture();
  for (const denied of ["ai-user:" + user.id, "ai-global"]) {
    assert.equal((await run({ rateLimit: async (key) => key !== denied })).status, "limited");
    assert.equal(cache.size, 0);
  }
  assert.equal(requests.length, 0);
});
test("invalid, ungrounded or truncated results never appear or poison the cache", async () => {
  const { run, cache } = fixture();
  for (const request of [
    async () => {
      throw Error("secret-provider-error");
    },
    async () => new Response("secret-provider-error", { status: 429 }),
    async () => new Response("invalid"),
    async () => reply(" "),
    async () => reply("secret-provider-error", "length"),
    async () => reply('{"priorities":["overdue","overdue"]}'),
    async () => reply('{"priorities":["overdue","stolen"]}'),
    async () => reply('{"priorities":["callbacks","interested"],"total":12345}'),
    async () => reply("unsafe", "content_filter"),
  ]) {
    const result = await run({ request });
    assert.equal(result.source, "Workspace summary");
    assert.doesNotMatch(JSON.stringify(result), /secret-provider-error|test-only|12345/);
    assert.equal(cache.size, 0);
  }
  assert.equal((await run()).status, "generated");
});
test("unavailable action cannot be suggested even when the ID is valid", async () => {
  const { run } = fixture();
  assert.equal((await run({ metrics: { ...metrics, overdue: 0 } })).status, "ai_invalid");
});
