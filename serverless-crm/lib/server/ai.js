import "server-only";
import { db } from "./db.js";
import { rateLimit } from "./auth.js";
import { metricsFor } from "./metrics.js";
import { buildBrief } from "./openrouter.js";

export async function summaryFor(user, generate = false) {
  const metrics = await metricsFor(user);
  const summaries = (await db()).collection("summaries");
  const brief = await buildBrief({
    user,
    metrics,
    generate,
    summaries,
    rateLimit,
    env: process.env,
  });
  return { metrics, ...brief };
}
