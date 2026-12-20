import "server-only";
import { check } from "../features.mjs";
import { oid } from "./db.js";
import { scope, assertRole, STAFF, textField, enumField, emailField } from "../policy.mjs";
import { refuse } from "./commands.js";

export const stages = ["pending", "contacted", "interview_scheduled", "closed"];
export async function referralAccess(d, user) {
  check(user, "referrals");
  assertRole(user, ...STAFF);
  const hr = await d
    .collection("departments")
    .findOne({ key: "human resources" }, { projection: { _id: 1 } });
  if (!hr) refuse("hr");
  const department = String(hr._id);
  const review = user.role === "admin" || user.departmentId === department;
  return {
    review,
    department,
    filter: review
      ? { hrDepartmentId: department }
      : { senderId: user.id, departmentId: user.departmentId },
  };
}

export async function referralPlan(d, user, input) {
  const { department } = await referralAccess(d, user);
  const note = textField(input.note, 300);
  const base = { kind: "refer", hrDepartmentId: department, note };
  if (input.kind === "newCandidate") {
    const email = textField(input.email, 254, 0),
      phone = textField(input.phone, 30, 0);
    if (!email && !phone) refuse("contact");
    if (email) emailField(email);
    if (phone && !/^[+\d() .-]{5,30}$/.test(phone)) refuse("contact");
    return { ...base, kind: "newCandidate", name: textField(input.name, 120), email, phone };
  }
  check(user, "leads");
  const lookup = input.leadId
    ? { _id: oid(input.leadId) }
    : { name: textField(input.candidate, 120) };
  const rows = await d
    .collection("leads")
    .find(
      { ...scope(user), ...lookup },
      {
        projection: { name: 1, email: 1, phone: 1, version: 1 },
        collation: { locale: "en", strength: 2 },
        maxTimeMS: 1800,
      },
    )
    .limit(2)
    .toArray();
  if (rows.length !== 1) refuse(rows.length ? "ambiguousLead" : "lead");
  const lead = rows[0];
  if (input.version != null && input.version !== lead.version) refuse("stale");
  return {
    ...base,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    leadId: String(lead._id),
    version: lead.version,
  };
}

function event(user, text, status, now) {
  return { authorId: user.id, author: user.name, text, status, at: now };
}

export async function openReferral(d, user, plan, now) {
  const { hrDepartmentId, name, email, phone, leadId, note } = await referralPlan(d, user, plan);
  try {
    await d.collection("referrals").insertOne({
      ...(leadId ? { leadId } : {}),
      senderId: user.id,
      sender: user.name,
      departmentId: user.departmentId,
      hrDepartmentId,
      name,
      email,
      phone,
      status: "pending",
      active: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
      messages: [event(user, note, "pending", now)],
    });
  } catch (e) {
    if (e.code === 11000) refuse("duplicate");
    throw e;
  }
}

export async function replyToReferral(d, user, { id, version, note, status }, now = new Date()) {
  const { review, filter } = await referralAccess(d, user);
  const where = { _id: oid(id), ...filter, version, active: true };
  const before = await d.collection("referrals").findOne(where, { projection: { status: 1 } });
  if (!before) refuse("stale");
  if (!review && status && status !== before.status) refuse("forbidden");
  const next = review ? enumField(status, stages) : before.status;
  const message = event(user, textField(note, 300), next, now);
  const result = await d.collection("referrals").updateOne(where, {
    $set: { status: next, active: next !== "closed", updatedAt: now },
    $inc: { version: 1 },
    $push: { messages: { $each: [message], $slice: -50 } },
  });
  if (result.modifiedCount !== 1) refuse("stale");
}
