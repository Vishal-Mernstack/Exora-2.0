import { scope, canManage, dayKey, TASK_STATES, LEAD_STATES } from "./policy.mjs";
export function listOptions(collection, query = {}) {
  if (!["tasks", "leads"].includes(collection)) throw Error("Unknown list");
  const states = collection === "tasks" ? [...TASK_STATES, "overdue", "unfinished"] : LEAD_STATES;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const status = states.includes(query.status) ? query.status : "";
  const owner =
    typeof query.owner === "string" && /^[0-9a-f]{24}$/.test(query.owner) ? query.owner : "";
  const page =
    typeof query.page === "string" &&
    /^[1-9]\d{0,3}$/.test(query.page) &&
    Number(query.page) <= 2000
      ? Number(query.page)
      : 1;
  const options = { q, status, owner, page };
  if (collection === "tasks") {
    if (query.view === "list") options.view = "list";
    else
      for (const state of TASK_STATES) {
        const key = state + "Page";
        if (
          typeof query[key] === "string" &&
          /^[1-9][0-9]{0,3}$/.test(query[key]) &&
          Number(query[key]) <= 2000
        )
          options[key] = query[key];
      }
  }
  return options;
}
export function listUrl(collection, opts, changes = {}) {
  const fields = { ...opts, ...changes };
  const params = new URLSearchParams();
  for (const k of [
    "q",
    "status",
    "owner",
    "page",
    "view",
    ...TASK_STATES.map((s) => s + "Page"),
    "edit",
    "new",
    "notice",
  ]) {
    if (fields[k] && !(k === "page" && fields.page === 1)) params.set(k, fields[k]);
  }
  return "/" + collection + (params.size ? "?" + params.toString() : "");
}
export function recordFilter(user, collection, query, today = dayKey()) {
  const filter = scope(user);
  if (collection === "leads" && user.role === "student") throw Error("Forbidden");
  const { q, status, owner } = listOptions(collection, query);
  if (owner && canManage(user)) filter.ownerId = owner;
  if (status === "overdue" || status === "unfinished") {
    filter.status = { $in: ["open", "in_progress"] };
    if (status === "overdue") filter.dueDate = { $lt: today };
  } else if (status) filter.status = status;
  if (q) {
    const literal = q.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&");
    const pattern = { $regex: literal, $options: "i" };
    if (collection === "leads") filter.$or = [{ name: pattern }, { company: pattern }];
    else filter.title = pattern;
  }
  return filter;
}
