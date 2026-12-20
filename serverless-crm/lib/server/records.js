import "server-only";
import { db } from "./db.js";
import { scope, canManage } from "../policy.mjs";
export async function records(user, collection, page) {
  if (!["leads", "tasks"].includes(collection)) throw new Error("Invalid collection");
  if (collection === "leads" && user.role === "student") throw new Error("Forbidden");
  const d = await db(),
    filter = scope(user);
  // Do not return raw user records or password hashes. Scope histories to managers/admins.
  const projection =
    collection === "leads"
      ? { name: 1, company: 1, email: 1, phone: 1, ownerId: 1, status: 1, version: 1, updatedAt: 1 }
      : { title: 1, dueDate: 1, ownerId: 1, status: 1, version: 1, updatedAt: 1 };
  if (canManage(user)) projection.history = { $slice: -10 };
  const rows = await d
    .collection(collection)
    .find(filter, { projection })
    .sort({ updatedAt: -1, _id: -1 })
    .skip((page - 1) * 30)
    .limit(31)
    .toArray();
  const targets = canManage(user)
    ? await d
        .collection("users")
        .find(
          {
            active: true,
            ...(collection === "leads" ? { role: { $ne: "student" } } : {}),
            ...(user.role === "admin" ? {} : { departmentId: user.departmentId }),
          },
          { projection: { name: 1, role: 1, email: 1 } },
        )
        .sort({ name: 1 })
        .limit(300)
        .toArray()
    : [];
  return {
    rows: rows.slice(0, 30),
    hasNext: rows.length > 30,
    targets: targets.map((u) => ({
      value: String(u._id),
      label: u.name + " · " + u.role + " · " + u.email,
    })),
  };
}
