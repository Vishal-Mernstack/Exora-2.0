import "server-only";
import { oid } from "./db.js";
import { check, configurableRoles, validateGrant } from "../features.mjs";
import { enumField } from "../policy.mjs";

export async function setFeatures(d, user, { role, departmentId, version, enabled }) {
  check(user, "access");
  enumField(role, configurableRoles);
  if (!Number.isSafeInteger(version) || version < 0) throw Error("Invalid version");
  const grants = validateGrant(role, enabled);
  const key = "features." + role;
  const event = { at: new Date(), actorId: user.id, enabled: grants };
  const result = await d
    .collection("departments")
    .updateOne(
      { _id: oid(departmentId), [version ? key + ".version" : key]: version || { $exists: false } },
      {
        $set: { [key + ".enabled"]: grants },
        $inc: { [key + ".version"]: 1 },
        $push: { [key + ".history"]: { $each: [event], $slice: -50 } },
      },
    );
  if (result.modifiedCount !== 1) throw Error("Stale policy");
}
