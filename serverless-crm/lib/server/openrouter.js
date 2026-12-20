import "server-only";
import { check } from "../features.mjs";
import { digest } from "../crypto.mjs";
import { scope, briefFacts, deterministicBrief, LEAD_STATES, TASK_STATES } from "../policy.mjs";

const endpoint = "https://openrouter.ai/api/v1/chat/completions";
const model = "openai/gpt-oss-20b:free";
const instructions = [
  "Prioritize CRM work using the provided counts. Overdue tasks are a subset of unfinished work.",
  "Choose the most useful actions in order of urgency and volume. Avoid duplicate actions.",
  'Return only a JSON object with one key "priorities", containing the requested number of unique action IDs from eligible.',
  "Use exactly the supplied IDs. No prose or markdown.",
].join(" ");

function getBudget(env) {
  if (!env.OPENROUTER_API_KEY?.trim() || (env.AI_ENABLED != null && env.AI_ENABLED !== "true"))
    return 0;
  const raw = env.AI_DAILY_LIMIT ?? "20";
  return /^[1-9]\d{0,2}$/.test(raw) ? Math.min(50, Number(raw)) : 0;
}

// Only these numerical fields are sent. Never spread a dashboard or user object into a prompt.
function aggregates(metrics) {
  function count(value) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid count");
    return value;
  }
  const pick = (data, keys) => Object.fromEntries(keys.map((k) => [k, count(data[k])]));
  return {
    leads: pick(metrics.leads, LEAD_STATES),
    tasks: pick(metrics.tasks, TASK_STATES),
    overdue: count(metrics.overdue),
  };
}

function actionsFor({ leads, tasks, overdue }) {
  const actions = new Map();
  if (overdue)
    actions.set("overdue", "Review overdue tasks and confirm a recovery date with each owner.");
  if (leads.callback)
    actions.set("callbacks", "Schedule the pending callbacks and record each outcome.");
  if (leads.interested) actions.set("interested", "Agree on a next step with interested leads.");
  if (leads.untouched) actions.set("first_contact", "Arrange first contact for untouched leads.");
  if (tasks.in_progress) actions.set("blockers", "Check work in progress for blockers.");
  if (tasks.open) actions.set("open_work", "Review due dates and owners for open tasks.");
  return actions;
}

function validOrder(ids, actions) {
  return (
    Array.isArray(ids) &&
    ids.length === Math.min(2, actions.size) &&
    new Set(ids).size === ids.length &&
    ids.every((id) => actions.has(id))
  );
}

async function rank(counts, actions, apiKey, request) {
  const payload = { counts, eligible: [...actions.keys()], take: Math.min(2, actions.size) };
  const response = await request(endpoint, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: JSON.stringify(payload) },
      ],
      max_tokens: 750,
      reasoning: { effort: "low", exclude: true },
      provider: {
        allow_fallbacks: false,
        data_collection: "deny",
        max_price: { prompt: 0, completion: 0, request: 0 },
      },
    }),
  });
  if (!response.ok) {
    if (response.status === 429) return { status: "limited" };
    if ([401, 402, 403].includes(response.status)) return { status: "access" };
    return { status: "unavailable" };
  }
  if (!response.body || !response.headers.get("content-type")?.startsWith("application/json"))
    return { status: "ai_invalid" };
  const chunks = [];
  let length = 0;
  for await (const part of response.body) {
    length += part.length;
    if (length > 65536) return { status: "ai_invalid" };
    chunks.push(part);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const choice = data?.choices?.[0],
    text = choice?.message?.content;
  if (
    data?.error ||
    choice?.finish_reason !== "stop" ||
    typeof text !== "string" ||
    text.length > 512
  )
    return { status: "ai_invalid" };
  try {
    const answer = JSON.parse(text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1"));
    if (Object.keys(answer).length === 1 && validOrder(answer.priorities, actions))
      return { ids: answer.priorities };
  } catch {
    /* Invalid provider output is never displayed. */
  }
  return { status: "ai_invalid" };
}

// The API key and request adapter stay inside the server. The dashboard receives safe display fields only.
export async function buildBrief({
  user,
  metrics,
  generate = false,
  summaries,
  rateLimit,
  env,
  request = fetch,
}) {
  const permitted = scope(user);
  const local = {
    source: "Workspace summary",
    text: deterministicBrief(metrics),
    canGenerate: false,
  };
  if (["employee", "student"].includes(user.role)) return { ...local, status: "personal" };
  const budget = getBudget(env);
  if (!budget) return { ...local, status: "disabled" };
  try {
    const counts = aggregates(metrics),
      actions = actionsFor(counts);
    if (actions.size < 2) return { ...local, status: "simple" };
    const key = digest(
      JSON.stringify({ version: 2, permitted, date: metrics.date, counts, model, instructions }),
    );
    function ranked(ids, status) {
      return {
        ...local,
        status,
        source: "OpenRouter · GPT-OSS 20B",
        text:
          briefFacts(counts) +
          "\n\nRecommended priorities\n" +
          ids.map((id, i) => i + 1 + ". " + actions.get(id)).join("\n"),
      };
    }
    const result = await cachedRank({
      user,
      key,
      counts,
      actions,
      generate,
      summaries,
      rateLimit,
      budget,
      env,
      request,
    });
    return result.ids ? ranked(result.ids, result.status) : { ...local, ...result };
  } catch {
    return { ...local, status: "unavailable" };
  }
}

async function cachedRank({
  user,
  key,
  counts,
  actions,
  generate,
  summaries,
  rateLimit,
  budget,
  env,
  request,
}) {
  const existing = await summaries.findOne({ _id: key, expiresAt: { $gt: new Date() } });
  if (existing && !existing.text) return { status: "busy" };
  if (existing) {
    const ids = JSON.parse(existing.text);
    return validOrder(ids, actions) ? { ids, status: "cached" } : { status: "ai_invalid" };
  }
  if (!generate) return { status: "ready", canGenerate: true };

  // A unique _id plus a short lease prevents duplicate calls across serverless instances.
  const now = new Date(),
    lease = new Date(now.getTime() + 30000);
  try {
    await summaries.updateOne(
      { _id: key, expiresAt: { $lte: now } },
      { $set: { expiresAt: lease }, $unset: { text: "" } },
      { upsert: true },
    );
  } catch (e) {
    if (e?.code === 11000) return { status: "busy" };
    throw e;
  }
  const reservation = { _id: key, expiresAt: lease };
  let saved = false;
  try {
    if (
      !(await rateLimit("ai-user:" + user.id, 3, 3600000)) ||
      !(await rateLimit("ai-global", budget, 86400000))
    )
      return { status: "limited" };
    const result = await rank(counts, actions, env.OPENROUTER_API_KEY.trim(), request);
    if (!result.ids) return { status: result.status };
    const receipt = await summaries.updateOne(reservation, {
      $set: { text: JSON.stringify(result.ids), expiresAt: new Date(Date.now() + 900000) },
    });
    saved = receipt.modifiedCount === 1;
    return saved ? { ids: result.ids, status: "generated" } : { status: "unavailable" };
  } finally {
    if (!saved) await summaries.deleteOne(reservation);
  }
}

// Chat shares the brief's lease, spend limits and output validator. Only fixed
// identifiers and non-negative counts may cross the provider boundary.
export async function rankChat({
  user,
  stats,
  date,
  summaries,
  rateLimit,
  env = process.env,
  request = fetch,
}) {
  check(user, "chat");
  const counts = {},
    actions = new Map();
  const rules = [
    ["tasks", "overdue", "Confirm a recovery date for overdue tasks."],
    ["referrals", "pending", "Review pending referrals and arrange first contact."],
    ["leads", "callback", "Schedule callbacks and record their outcomes."],
    ["attendance", "unmarked", "Verify unmarked attendance before recording any absence."],
    ["referrals", "interview_scheduled", "Confirm interview arrangements with candidates."],
    ["leads", "interested", "Agree on a next step with interested leads."],
    ["leads", "untouched", "Assign a first contact for new leads."],
    ["tasks", "in_progress", "Check ongoing work for blockers."],
    ["tasks", "open", "Review owners and deadlines for open tasks."],
    ["attendance", "absent", "Review coverage for absent team members."],
    ["referrals", "contacted", "Follow up with candidates already contacted."],
  ];
  for (const [area, id, action] of rules) {
    if (!Object.hasOwn(stats, area)) continue;
    check(user, area);
    const n = stats[area][id];
    if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid count");
    counts[id] = n;
    if (n) actions.set(id, action);
  }
  const fallback = [...actions.values()].slice(0, 2);
  const budget = getBudget(env);
  if (actions.size < 2 || !budget) return { picks: fallback, source: "Local priorities" };
  try {
    const key = digest(
      JSON.stringify({ chat: 1, scope: scope(user), date, counts, model, instructions }),
    );
    const result = await cachedRank({
      user,
      key,
      counts,
      actions,
      generate: true,
      summaries,
      rateLimit,
      budget,
      env,
      request,
    });
    if (result.ids)
      return {
        picks: result.ids.map((id) => actions.get(id)),
        source: result.status === "cached" ? "OpenRouter · cached" : "OpenRouter · AI ranked",
      };
    return {
      picks: fallback,
      source:
        result.status === "limited"
          ? "Local priorities · AI limit reached"
          : "Local priorities · AI unavailable",
    };
  } catch {
    return { picks: fallback, source: "Local priorities · AI unavailable" };
  }
}
