import test from "node:test";
import assert from "node:assert/strict";
import { databaseClient, databaseName } from "../lib/database.mjs";
import { installSchemas, collections } from "../scripts/schema.mjs";

test("database guard rejects system names and insecure remote or production connections", async () => {
  for (const name of ["local", "admin", "Config", "a.b", "x/y"])
    assert.throws(() => databaseName({ MONGODB_DB: name }));
  for (const uri of [
    "mongodb://remote.example/",
    "mongodb+srv://example.invalid/?tls=false",
    "mongodb://localhost/?tls=true&tlsInsecure=true",
    "mongodb+srv://example.invalid/?tlsAllowInvalidHostnames=true",
    "mongodb://localhost/?tls=true&tlsallowinvalidcertificates=true",
  ]) {
    assert.throws(() => databaseClient(uri));
  }
  assert.throws(() => databaseClient("mongodb://localhost/", { production: true }));
  await databaseClient("mongodb://127.0.0.1/", { production: false }).close();
  await databaseClient("mongodb+srv://example.invalid/", { production: true }).close();
});
test("eleven strict schemas, hashed session keys and bounded history", async () => {
  const added = [];
  await installSchemas({
    listCollections: () => ({ toArray: async () => [] }),
    createCollection: async (name, settings) => added.push({ name, ...settings }),
  });
  assert.equal(added.length, 11);
  for (const row of added) {
    assert.equal(row.validationLevel, "strict");
    assert.equal(row.validationAction, "error");
    assert.equal(row.validator.$jsonSchema.additionalProperties, false);
  }
  assert.equal(collections.tasks.properties.history.maxItems, 100);
  assert.equal(new RegExp(collections.sessions.properties._id.pattern).test("raw"), false);
});
test("preflight protects custom validation and existing data before any schema writes", async () => {
  let changed = false;
  for (const validator of [{}, { custom: 1 }]) {
    await assert.rejects(
      installSchemas({
        listCollections: () => ({
          toArray: async () => [{ name: "leads", type: "collection", options: { validator } }],
        }),
        collection: () => ({ findOne: async () => ({ _id: "invalid-record" }) }),
        command: async () => {
          changed = true;
        },
        createCollection: async () => {
          changed = true;
        },
      }),
      /Review existing|Incompatible records/,
    );
  }
  assert.equal(changed, false);
});
