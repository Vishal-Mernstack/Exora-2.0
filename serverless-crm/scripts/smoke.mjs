import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const port = process.env.SMOKE_PORT || "4317",
  base = "http://127.0.0.1:" + port;
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port],
  { stdio: "ignore", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } },
);
try {
  let started = false;
  for (let i = 0; i < 25; i++) {
    try {
      const r = await fetch(base + "/login", { redirect: "manual" });
      if (r.ok) {
        started = true;
        break;
      }
    } catch {}
    await delay(250);
  }
  assert.ok(started, "Server did not start; run npm run build first.");
  for (const page of [
    "/dashboard",
    "/leads",
    "/tasks",
    "/team",
    "/password",
    "/commands",
    "/review",
    "/access",
    "/chat",
    "/referrals",
    "/attendance",
  ]) {
    const r = await fetch(base + page, { redirect: "manual" });
    assert.equal(r.status, 307);
    assert.equal(r.headers.get("location"), "/login");
    assert.match(r.headers.get("content-security-policy") || "", /'nonce-[^']+'/);
    console.log("PASS", page, "unauthenticated redirect");
  }
  for (const origin of ["https://example.invalid", null]) {
    const r = await fetch(base + "/tasks", {
      method: "POST",
      headers: origin ? { origin } : {},
      redirect: "manual",
    });
    assert.equal(r.status, 403);
  }
  console.log("PASS missing and mismatched write origins rejected");
  for (const id of ["hr", "sales", "tasks"]) {
    const frame = await fetch(base + "/panels/" + id, { redirect: "manual" });
    assert.equal(frame.status, 401);
    assert.equal(frame.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.match(frame.headers.get("content-security-policy"), /sandbox/);
    assert.match(frame.headers.get("cache-control"), /no-store/);
    console.log("PASS", id, "isolated frame refuses anonymous access");
  }
  const r = await fetch(base + "/login", { redirect: "manual" });
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal(r.status, 200);
  const csp = r.headers.get("content-security-policy") || "",
    nonce = /'nonce-([^']+)'/.exec(csp)?.[1],
    html = await r.text();
  assert.ok(nonce && html.includes('nonce="' + nonce + '"'));
  assert.match(html, /Welcome back/);
  assert.match(r.headers.get("cache-control") || "", /no-store/);
  console.log("PASS /login CSP nonce and no-store");
} finally {
  child.kill();
}
