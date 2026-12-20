"use server";
import { securityEvent } from "../lib/server/security.js";
import { listUrl, listOptions } from "../lib/listing.mjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  requireUser,
  requireFeature,
  createSession,
  destroySession,
  rateLimit,
  loginFingerprint,
} from "../lib/server/auth.js";
import { db, oid, safeUser, audit } from "../lib/server/db.js";
import { hashPassword, verifyPassword } from "../lib/crypto.mjs";
import {
  scope,
  canManage,
  canAssign,
  assertRole,
  textField,
  emailField,
  passwordField,
  validId,
  validDay,
  enumField,
  versionField,
  LEAD_STATES,
  TASK_STATES,
} from "../lib/policy.mjs";
import { assignTask } from "../lib/server/workflows.js";
import { summaryFor } from "../lib/server/ai.js";

function go(path, status) {
  revalidatePath(path);
  redirect(path + "?notice=" + status);
}
async function change(user, path, handler, form) {
  let status = "saved";
  try {
    if (!(await rateLimit("writes:" + user.id, 60, 60000))) throw Error("Limit");
    await handler();
  } catch {
    securityEvent("write.failed", user);
    status = "failed";
  }
  if (form) {
    const collection = path.slice(1);
    const source = new URLSearchParams(String(form.get("returnList") || "").slice(0, 1400));
    revalidatePath(path);
    redirect(
      listUrl(collection, listOptions(collection, Object.fromEntries(source)), { notice: status }),
    );
  }
  go(path, status);
}
export async function login(form) {
  let user;
  try {
    const email = emailField(form.get("email")),
      password = passwordField(form.get("password"));
    const ip = await loginFingerprint();
    if (
      !(await rateLimit("login-ip:" + ip, 300, 15 * 60000)) ||
      !(await rateLimit("login-account:" + email, 8, 15 * 60000))
    )
      throw new Error("Limit");
    const doc = await (await db()).collection("users").findOne({ email });
    const verified = await verifyPassword(password, doc?.passwordHash);
    if (!doc?.active || !verified) throw new Error("Invalid");
    user = safeUser(doc);
    await destroySession();
    await createSession(user);
    securityEvent("login.success", user);
  } catch {
    securityEvent("login.failed");
    redirect("/login?notice=invalid");
  }
  redirect(user.needsPasswordChange ? "/password" : "/dashboard");
}
export async function logout() {
  await destroySession();
  redirect("/login");
}
export async function changePassword(form) {
  const user = await requireUser(true);
  let changed = false;
  try {
    if (!(await rateLimit("password:" + user.id, 5, 3600000))) throw new Error("Limit");
    const current = passwordField(form.get("current")),
      next = passwordField(form.get("next"));
    const d = await db(),
      doc = await d
        .collection("users")
        .findOne({ _id: oid(user.id), active: true, authVersion: user.authVersion });
    if (!doc || !(await verifyPassword(current, doc.passwordHash)) || current === next)
      throw new Error("Invalid");
    const r = await d.collection("users").updateOne(
      { _id: doc._id, active: true, authVersion: user.authVersion },
      {
        $set: { passwordHash: await hashPassword(next), needsPasswordChange: false },
        $inc: { authVersion: 1 },
      },
    );
    if (r.modifiedCount !== 1) throw new Error("Conflict");
    await d.collection("sessions").deleteMany({ userId: user.id });
    await destroySession();
    changed = true;
  } catch {
    securityEvent("password.failed", user);
  }
  if (!changed) redirect("/password?notice=failed");
  redirect("/login?notice=password");
}
export async function addDepartment(form) {
  const user = await requireFeature("team");
  await change(user, "/team", async () => {
    assertRole(user, "admin");
    const name = textField(form.get("name"), 60),
      key = name.toLowerCase();
    const d = await db(),
      r = await d.collection("departments").insertOne({ name, key, createdAt: new Date() });
    await audit(d, user, "department.created", r.insertedId);
  });
}
export async function addUser(form) {
  const user = await requireFeature("team");
  await change(user, "/team", async () => {
    assertRole(user, "admin");
    const name = textField(form.get("name"), 80),
      email = emailField(form.get("email")),
      password = passwordField(form.get("password")),
      role = enumField(form.get("role"), ["manager", "employee", "student"]),
      departmentId = validId(form.get("departmentId"));
    const d = await db();
    if (!(await d.collection("departments").findOne({ _id: oid(departmentId) })))
      throw new Error("Department missing");
    const result = await d.collection("users").insertOne({
      name,
      email,
      passwordHash: await hashPassword(password),
      role,
      departmentId,
      active: true,
      needsPasswordChange: true,
      authVersion: 1,
      createdAt: new Date(),
    });
    await audit(d, user, "user.created", result.insertedId);
  });
}
export async function deactivateUser(form) {
  const user = await requireFeature("team");
  await change(user, "/team", async () => {
    assertRole(user, "admin");
    const id = validId(form.get("id")),
      d = await db();
    if (id === user.id) throw new Error("Forbidden");
    const r = await d
      .collection("users")
      .updateOne(
        { _id: oid(id), role: { $in: ["manager", "employee", "student"] }, active: true },
        { $set: { active: false }, $inc: { authVersion: 1 } },
      );
    if (r.modifiedCount !== 1) throw new Error("Missing");
    await d.collection("sessions").deleteMany({ userId: id });
    await audit(d, user, "user.deactivated", id);
  });
}
async function targetUser(user, d, value) {
  const doc = await d
    .collection("users")
    .findOne(
      { _id: oid(value), active: true },
      { projection: { role: 1, active: 1, departmentId: 1, name: 1 } },
    );
  if (!doc || doc.role === "student" || !canAssign(user, safeUser(doc)))
    throw new Error("Forbidden");
  return doc;
}
function history(user, kind, detail) {
  return { at: new Date(), actorId: user.id, kind, ...detail };
}
export async function createLead(form) {
  const user = await requireFeature("leads");
  await change(
    user,
    "/leads",
    async () => {
      if (!canManage(user)) throw new Error("Forbidden");
      const d = await db(),
        target = await targetUser(user, d, form.get("ownerId"));
      const name = textField(form.get("name"), 120),
        company = textField(form.get("company"), 120, 0),
        email = textField(form.get("email"), 254, 0),
        phone = textField(form.get("phone"), 30, 0);
      if (email) emailField(email);
      const now = new Date(),
        ownerId = String(target._id);
      await d.collection("leads").insertOne({
        name,
        company,
        email,
        phone,
        ownerId,
        departmentId: target.departmentId,
        status: "untouched",
        version: 1,
        createdAt: now,
        updatedAt: now,
        history: [history(user, "created", { ownerId, status: "untouched" })],
      });
    },
    form,
  );
}
export async function updateLead(form) {
  const user = await requireFeature("leads");
  await change(
    user,
    "/leads",
    async () => {
      assertRole(user, "admin", "manager", "employee");
      const d = await db(),
        id = oid(form.get("id")),
        version = versionField(form.get("version")),
        status = enumField(form.get("status"), LEAD_STATES);
      const before = await d
        .collection("leads")
        .findOne({ _id: id, ...scope(user), version }, { projection: { status: 1 } });
      if (!before) throw new Error("Conflict or forbidden");
      const result = await d.collection("leads").updateOne(
        { _id: id, ...scope(user), version },
        {
          $set: { status, updatedAt: new Date() },
          $inc: { version: 1 },
          $push: {
            history: {
              $each: [history(user, "status", { from: before.status, to: status })],
              $slice: -100,
            },
          },
        },
      );
      if (result.modifiedCount !== 1) throw new Error("Conflict or forbidden");
    },
    form,
  );
}
export async function reassignLead(form) {
  const user = await requireFeature("leads");
  await change(
    user,
    "/leads",
    async () => {
      if (!canManage(user)) throw new Error("Forbidden");
      const d = await db(),
        id = oid(form.get("id")),
        version = versionField(form.get("version")),
        target = await targetUser(user, d, form.get("ownerId")),
        ownerId = String(target._id);
      const before = await d
        .collection("leads")
        .findOne(
          { _id: id, ...scope(user), version },
          { projection: { ownerId: 1, status: 1, departmentId: 1 } },
        );
      if (!before || before.ownerId === ownerId) throw new Error("Conflict or unchanged");
      const result = await d.collection("leads").updateOne(
        { _id: id, ...scope(user), version },
        {
          $set: {
            ownerId,
            departmentId: target.departmentId,
            status: "untouched",
            updatedAt: new Date(),
          },
          $inc: { version: 1 },
          $push: {
            history: {
              $each: [
                history(user, "reassigned", {
                  fromOwnerId: before.ownerId,
                  toOwnerId: ownerId,
                  fromDepartmentId: before.departmentId,
                  toDepartmentId: target.departmentId,
                  from: before.status,
                  to: "untouched",
                }),
              ],
              $slice: -100,
            },
          },
        },
      );
      if (result.modifiedCount !== 1) throw new Error("Conflict or forbidden");
    },
    form,
  );
}
export async function createTask(form) {
  const user = await requireFeature("tasks");
  await change(
    user,
    "/tasks",
    async () => {
      await assignTask(await db(), user, {
        ownerId: form.get("ownerId"),
        title: form.get("title"),
        dueDate: form.get("dueDate"),
      });
    },
    form,
  );
}
export async function updateTask(form) {
  const user = await requireFeature("tasks");
  await change(
    user,
    "/tasks",
    async () => {
      const d = await db(),
        id = oid(form.get("id")),
        version = versionField(form.get("version")),
        status = enumField(form.get("status"), TASK_STATES);
      const before = await d
        .collection("tasks")
        .findOne({ _id: id, ...scope(user), version }, { projection: { status: 1 } });
      if (!before) throw new Error("Conflict or forbidden");
      const r = await d.collection("tasks").updateOne(
        { _id: id, ...scope(user), version },
        {
          $set: { status, updatedAt: new Date() },
          $inc: { version: 1 },
          $push: {
            history: {
              $each: [history(user, "status", { from: before.status, to: status })],
              $slice: -100,
            },
          },
        },
      );
      if (r.modifiedCount !== 1) throw new Error("Conflict or forbidden");
    },
    form,
  );
}
export async function generateSummary() {
  const user = await requireFeature("leads", "tasks");
  let notice = "unavailable";
  try {
    assertRole(user, "admin", "manager");
    const result = await summaryFor(user, true);
    notice = result.status;
  } catch {
    /* The dashboard keeps its local summary. */
  }
  go("/dashboard", notice);
}
