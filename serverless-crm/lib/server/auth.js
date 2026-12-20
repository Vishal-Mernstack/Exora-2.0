import "server-only";
import { allowed, profile } from "../features.mjs";
import { securityEvent } from "./security.js";
import { ROLES } from "../policy.mjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, oid, safeUser } from "./db.js";
import { digest, sessionToken } from "../crypto.mjs";
const name = process.env.NODE_ENV === "production" ? "__Host-exora_session" : "exora_session";
const ttl = 8 * 60 * 60 * 1000;
export async function userFromSession() {
  const token = (await cookies()).get(name)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const d = await db(),
    session = await d
      .collection("sessions")
      .findOne({ _id: digest(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const doc = await d.collection("users").findOne(
    { _id: oid(session.userId), active: true, authVersion: session.authVersion },
    {
      projection: {
        name: 1,
        email: 1,
        departmentId: 1,
        role: 1,
        active: 1,
        needsPasswordChange: 1,
        authVersion: 1,
      },
    },
  );
  if (
    !doc ||
    !ROLES.includes(doc.role) ||
    typeof doc.departmentId !== "string" ||
    !/^[a-f0-9]{24}$/.test(doc.departmentId)
  )
    return null;
  const user = safeUser(doc);
  if (user.role === "admin") return user;
  const dept = await d
    .collection("departments")
    .findOne(
      { _id: oid(user.departmentId) },
      {
        projection: { key: 1, name: 1, ["features." + user.role + ".enabled"]: 1 },
        maxTimeMS: 1600,
      },
    );
  try {
    return profile(user, dept);
  } catch {
    securityEvent("session.invalid_policy", user);
    return null;
  }
}
export async function requireFeature(...ids) {
  const user = await requireUser();
  if (!ids.length || !ids.every((id) => allowed(user, id))) {
    securityEvent("route.denied", user);
    redirect("/dashboard?notice=forbidden");
  }
  return user;
}
export async function requireUser(allowPasswordChange = false) {
  const user = await userFromSession();
  if (!user) redirect("/login");
  if (user.needsPasswordChange && !allowPasswordChange) redirect("/password");
  return user;
}
export async function createSession(user) {
  const d = await db(),
    token = sessionToken(),
    expiresAt = new Date(Date.now() + ttl);
  await d
    .collection("sessions")
    .insertOne({ _id: digest(token), userId: user.id, authVersion: user.authVersion, expiresAt });
  (await cookies()).set(name, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}
export async function destroySession() {
  const c = await cookies(),
    token = c.get(name)?.value;
  if (token && /^[a-f0-9]{64}$/.test(token))
    await (await db()).collection("sessions").deleteOne({ _id: digest(token) });
  c.set(name, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
export async function rateLimit(key, limit, windowMs) {
  const now = Date.now(),
    bucket = Math.floor(now / windowMs),
    d = await db();
  const id = digest(`${key}:${bucket}`),
    col = d.collection("limits");
  let result;
  try {
    result = await col.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * windowMs) } },
      { upsert: true, returnDocument: "after" },
    );
  } catch (e) {
    if (e?.code !== 11000) throw e;
    result = await col.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
  }
  return result?.count <= limit;
}
export async function loginFingerprint() {
  const h = await headers();
  // Vercel overwrites x-vercel-forwarded-for; don't accept arbitrary client IP headers.
  return process.env.VERCEL
    ? h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "unknown"
    : "local";
}
