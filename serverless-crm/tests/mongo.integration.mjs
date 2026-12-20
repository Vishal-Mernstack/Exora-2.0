import { checkOperations } from "./operations.integration.mjs";
// Runs only on a disposable MongoDB bound to this runner's loopback interface.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { databaseClient } from "../lib/database.mjs";
import { installSchemas, collections } from "../scripts/schema.mjs";
import { buildBrief } from "../lib/server/openrouter.js";
import { panelMetrics } from "../lib/server/metrics.js";
import { scope } from "../lib/policy.mjs";
import { ObjectId } from "mongodb";

const uri = "mongodb://127.0.0.1:27017/";
const name = "exora_isolated_" + randomBytes(8).toString("hex");
const client = databaseClient(uri);
const db = client.db(name);
const env = {
  ...process.env,
  MONGODB_URI: uri,
  MONGODB_SETUP_URI: uri,
  MONGODB_DB: name,
  BOOTSTRAP_ADMIN_EMAIL: "admin@example.invalid",
  BOOTSTRAP_ADMIN_PASSWORD: randomBytes(24).toString("hex"),
};
const setup = () =>
  execFileSync(process.execPath, ["scripts/setup.mjs"], {
    env,
    stdio: ["ignore", "inherit", "inherit"],
  });
const id = () => new ObjectId().toString();
const invalid = (e) => e.code === 121;
try {
  await client.connect();
  setup();
  setup();
  const admin = await db.collection("users").findOne({ role: "admin" });
  assert.equal(await db.collection("users").countDocuments(), 1);
  assert.equal(await db.collection("departments").countDocuments(), 6);
  assert.equal((await db.listCollections().toArray()).length, 11);
  await assert.rejects(
    db.collection("users").updateOne({ _id: admin._id }, { $set: { role: "superuser" } }),
    invalid,
  );
  await assert.rejects(
    db.collection("users").updateOne({ _id: admin._id }, { $set: { password: "no plaintext" } }),
    invalid,
  );
  const sessions = db.collection("sessions");
  await assert.rejects(
    sessions.insertOne({
      _id: "raw",
      userId: String(admin._id),
      authVersion: 1,
      expiresAt: new Date(),
    }),
    invalid,
  );
  assert.ok(
    (await sessions.indexes()).some((i) => i.key.expiresAt === 1 && i.expireAfterSeconds === 0),
  );
  const tasks = db.collection("tasks"),
    manager = { role: "manager", departmentId: admin.departmentId, id: id(), active: true };
  const ownerId = id(),
    at = new Date();
  const task = {
    title: "Follow up",
    departmentId: admin.departmentId,
    ownerId,
    status: "open",
    version: 1,
    dueDate: "2026-12-19",
    createdAt: at,
    updatedAt: at,
    history: [{ at, kind: "created", actorId: manager.id, ownerId, status: "open" }],
  };
  await tasks.insertMany([
    { ...task },
    { ...task, departmentId: id() },
    { ...task, ownerId: id() },
  ]);
  assert.equal(await tasks.countDocuments(scope(manager)), 2);
  assert.equal(await tasks.countDocuments(scope({ ...manager, id: ownerId, role: "employee" })), 1);
  await assert.rejects(tasks.insertOne({ ...task, status: "unknown" }), invalid);
  const read = (panel, user) =>
    panelMetrics(panel, user, AbortSignal.timeout(2500), "2026-12-20", async () => db);
  const employee = { ...manager, id: ownerId, role: "employee" };
  assert.deepEqual(await read("tasks", manager), {
    open: 2,
    in_progress: 0,
    completed: 0,
    overdue: 2,
  });
  assert.equal((await read("tasks", employee)).open, 1);
  assert.equal((await read("tasks", { ...manager, role: "admin" })).open, 3);
  assert.equal((await read("hr", manager)).admin, 1);
  assert.equal((await read("hr", { ...manager, departmentId: id() })).admin, 0);
  await assert.rejects(read("hr", employee), /Forbidden/);
  assert.equal((await read("sales", employee)).converted, 0);
  const metrics = {
    leads: { callback: 3, untouched: 0, interested: 1, converted: 0, not_interested: 0 },
    tasks: { open: 2, in_progress: 0, completed: 0 },
    employees: 2,
    overdue: 1,
    date: "2026-12-19",
  };
  let calls = 0;
  const run = () =>
    buildBrief({
      user: manager,
      metrics,
      generate: true,
      summaries: db.collection("summaries"),
      rateLimit: async () => true,
      env: { OPENROUTER_API_KEY: "test-only" },
      request: async () => {
        calls++;
        return Response.json({
          choices: [
            {
              finish_reason: "stop",
              message: { content: '{"priorities":["overdue","callbacks"]}' },
            },
          ],
        });
      },
    });
  await Promise.all([run(), run(), run()]);
  assert.equal(calls, 1);
  assert.equal((await run()).status, "cached");
  await checkOperations(db, admin);
  const preflight = client.db(name + "_existing");
  try {
    await preflight.collection("leads").insertOne({ bad: true });
    await assert.rejects(installSchemas(preflight), /Incompatible records in leads/);
    assert.equal((await preflight.listCollections().toArray()).length, 1);
    await preflight.collection("leads").deleteOne({ bad: true });
    // Simulate the last released schemas and ensure the exact upgrade works in place.
    for (const [name, extra] of [
      ["departments", "features"],
      ["commandDrafts", "manual"],
    ]) {
      const prior = structuredClone(collections[name]);
      delete prior.properties[extra];
      await preflight.createCollection(name, { validator: { $jsonSchema: prior } });
    }
    const priorUsers = structuredClone(collections.users);
    priorUsers.properties.role.enum = ["admin", "manager", "employee"];
    const priorTasks = structuredClone(collections.tasks);
    const oldHistory = priorTasks.properties.history.items.properties;
    oldHistory.kind.enum = ["created", "status"];
    for (const field of ["fromOwnerId", "toOwnerId", "fromDepartmentId", "toDepartmentId"])
      delete oldHistory[field];
    await preflight.createCollection("users", { validator: { $jsonSchema: priorUsers } });
    await preflight.createCollection("tasks", { validator: { $jsonSchema: priorTasks } });
    await preflight.collection("users").insertOne(admin);
    await preflight.collection("tasks").insertOne({ ...task });
    await installSchemas(preflight);
    assert.equal((await preflight.collection("users").findOne({ _id: admin._id })).role, "admin");
    assert.equal(await preflight.collection("tasks").countDocuments({ title: task.title }), 1);
    for (const item of await preflight.listCollections().toArray()) {
      assert.deepEqual(item.options.validator.$jsonSchema, collections[item.name]);
    }
    await assert.rejects(preflight.collection("leads").insertOne({ bad: true }), invalid);
  } finally {
    await preflight.dropDatabase();
  }
  console.log(
    "PASS setup twice, validators, scope, TTL, cache concurrency and migration preflight",
  );
} finally {
  try {
    await db.dropDatabase();
  } finally {
    await client.close();
  }
}
