// Shared v1 transport for three stateless, independently callable UI functions.
// The renderers never receive a session, user ID, business record or database key.
import { timingSafeEqual } from "node:crypto";

export function definePanel(name, fields, template) {
  function render(counts) {
    if (
      !counts ||
      typeof counts !== "object" ||
      Array.isArray(counts) ||
      Object.keys(counts).length !== fields.length ||
      !fields.every((field) => Number.isSafeInteger(counts[field]) && counts[field] >= 0)
    )
      throw new Error("Invalid panel counts");
    return { version: 1, panel: name, html: template(counts) };
  }
  return {
    render,
    async fetch(request) {
      const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
      const fail = (status) => new Response(null, { status, headers });
      if (request.method !== "POST") return fail(405);
      if (process.env.PANEL_ID && process.env.PANEL_ID !== name) return fail(404);
      const token = process.env[name.toUpperCase() + "_PANEL_TOKEN"];
      if (!token || token.length < 32) return fail(503);
      const expected = Buffer.from("Bearer " + token);
      const actual = Buffer.from(request.headers.get("authorization") || "");
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return fail(401);
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
        return fail(415);
      try {
        const raw = await request.text();
        if (raw.length > 1024) return fail(413);
        const payload = JSON.parse(raw);
        if (payload.version !== 1 || payload.panel !== name) return fail(400);
        return Response.json(render(payload.counts), { headers });
      } catch {
        return fail(400);
      }
    },
  };
}

export const row = (label, n, total) =>
  `<div class="row"><span>${label}</span><b>${n}</b><progress max="${Math.max(1, total)}" value="${n}"></progress></div>`;
export const headline = (count, label) =>
  `<div class="headline"><strong>${count}</strong><span>${label}</span></div>`;
