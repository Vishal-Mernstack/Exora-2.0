import { isDeepStrictEqual } from "node:util";
import { ROLES, LEAD_STATES, TASK_STATES } from "../lib/policy.mjs";

const oid = { bsonType: "objectId" };
const date = { bsonType: "date" };
const bool = { bsonType: "bool" };
const positive = { bsonType: ["int", "long"], minimum: 1 };
const id = { bsonType: "string", pattern: "^[a-f0-9]{24}$" };
const hash = { bsonType: "string", pattern: "^[a-f0-9]{64}$" };
const str = (maxLength, minLength = 1) => ({ bsonType: "string", minLength, maxLength });
const schema = (properties, required = Object.keys(properties)) => ({
  bsonType: "object",
  required,
  properties,
  additionalProperties: false,
});

function workRecord(states, fields, transferable = false) {
  const status = { enum: states };
  const properties = {
    at: date,
    actorId: id,
    kind: { enum: transferable ? ["created", "status", "reassigned"] : ["created", "status"] },
    status,
    ownerId: id,
    from: status,
    to: status,
  };
  if (transferable)
    Object.assign(properties, {
      fromOwnerId: id,
      toOwnerId: id,
      fromDepartmentId: id,
      toDepartmentId: id,
    });
  const history = {
    bsonType: "array",
    minItems: 1,
    maxItems: 100,
    items: schema(properties, ["at", "actorId", "kind"]),
  };
  return schema({
    _id: oid,
    ownerId: id,
    departmentId: id,
    status,
    version: positive,
    createdAt: date,
    updatedAt: date,
    history,
    ...fields,
  });
}

export const collections = {
  departments: schema({ _id: oid, key: str(180), name: str(60), createdAt: date }),
  users: schema({
    _id: oid,
    name: str(80),
    email: { ...str(254), pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$" },
    passwordHash: { bsonType: "string", pattern: "^scrypt-v1\\$[a-f0-9]{32}\\$[a-f0-9]{128}$" },
    role: { enum: ROLES },
    departmentId: id,
    active: bool,
    needsPasswordChange: bool,
    authVersion: positive,
    createdAt: date,
  }),
  leads: workRecord(
    LEAD_STATES,
    { name: str(120), company: str(120, 0), email: str(254, 0), phone: str(30, 0) },
    true,
  ),
  tasks: workRecord(TASK_STATES, {
    title: str(160),
    dueDate: { bsonType: "string", pattern: "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$" },
  }),
  sessions: schema({ _id: hash, userId: id, authVersion: positive, expiresAt: date }),
  limits: schema({ _id: hash, count: positive, expiresAt: date }),
  summaries: schema({ _id: hash, text: str(2000), expiresAt: date }, ["_id", "expiresAt"]),
  audit: schema({
    _id: oid,
    at: date,
    actorId: id,
    action: { enum: ["department.created", "user.created", "user.deactivated"] },
    target: id,
  }),
};

export async function installSchemas(db) {
  const existing = new Map((await db.listCollections().toArray()).map((c) => [c.name, c]));
  // Preflight every existing collection before making changes. Never overwrite custom validation.
  const steps = [];
  for (const [name, spec] of Object.entries(collections)) {
    const validator = { $jsonSchema: spec };
    const options = { validator, validationLevel: "strict", validationAction: "error" };
    const info = existing.get(name);
    if (!info) {
      steps.push(() => db.createCollection(name, options));
      continue;
    }
    const prior = info.options?.validator;
    if (
      info.type !== "collection" ||
      (prior && Object.keys(prior).length && !isDeepStrictEqual(validator, prior))
    ) {
      throw new Error("Review existing schema before upgrading " + name);
    }
    const invalid = await db
      .collection(name)
      .findOne({ $nor: [validator] }, { projection: { _id: 1 } });
    if (invalid)
      throw new Error("Incompatible records in " + name + ". Back up and migrate before setup.");
    if (
      !prior ||
      !Object.keys(prior).length ||
      info.options.validationLevel !== "strict" ||
      info.options.validationAction !== "error"
    ) {
      steps.push(() => db.command({ collMod: name, ...options }));
    }
  }
  for (const apply of steps) await apply();
}
