import "server-only";
import { ObjectId } from "mongodb";
import { databaseClient, databaseName } from "../database.mjs";
import { validId } from "../policy.mjs";
let promise;
export async function db() {
  const name = databaseName(process.env);
  if (!promise) {
    const client = databaseClient(process.env.MONGODB_URI);
    promise = client.connect().catch(async (err) => {
      promise = undefined;
      await client.close().catch(() => {});
      throw err;
    });
  }
  return (await promise).db(name);
}
export const oid = (value) => new ObjectId(validId(value));
export function safeUser(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    departmentId: doc.departmentId,
    role: doc.role,
    active: doc.active,
    needsPasswordChange: doc.needsPasswordChange,
    authVersion: doc.authVersion,
  };
}
export async function audit(d, user, action, target) {
  await d
    .collection("audit")
    .insertOne({ at: new Date(), actorId: user.id, action, target: String(target).slice(0, 100) });
}
