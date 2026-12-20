import "server-only";
import { allowed, check } from "../features.mjs";
import { scope, dayKey, textField } from "../policy.mjs";
import { panelMetrics } from "./metrics.js";
import { bounded } from "./panel-runtime.js";
import { hiring, attendanceToday, workload } from "./insights.js";
import { rankChat } from "./openrouter.js";
import { securityEvent } from "./security.js";

const topics = [
  [
    "tasks",
    /\b(task[s]?|work|deadlines?|overdue|late|assignments?|unfinished|pending work|due|completed)\b/i,
  ],
  [
    "leads",
    /\b(sales|pipeline|leads?|converted|conversions?|customers?|call ?backs?|follow[- ]?ups?)\b/i,
  ],
  [
    "attendance",
    /\b(attendance|absen\w*|present|unmarked|leave|check(?:ed)?[- ]?(in|out)|punch\w*)\b/i,
  ],
  ["referrals", /\b(hr|referrals?|interviews?|recruit\w*|candidates?|hiring)\b/i],
  ["team", /\b(headcount|team|staff|members?|students?|employees?|managers?|people)\b/i],
];
export function questionPlan(user, input) {
  check(user, "chat");
  const q = textField(input, 320);
  const rank =
    /\b(prioriti\w*|priority|recommend\w*|focus|urgent|suggest\w*|next steps?|do first|do next)\b/i.test(
      q,
    );
  const owners = /\b(workload|busiest|owners?|overloaded)\b/i.test(q);
  const areas = topics.filter(([, test]) => test.test(q)).map(([k]) => k);
  if (owners && !areas.length) areas.push("tasks");
  if (
    !areas.length &&
    (rank ||
      /\b(summari[sz]e|summary|everything|overview|brief|dashboard|update|report)\b/i.test(q))
  )
    areas.push(...topics.map(([k]) => k));
  const enabled = areas.filter((k) => allowed(user, k));
  const details = /\b(who|show|list|which|names?)\b/i.test(q);
  const attendance =
    details && allowed(user, "team")
      ? /\babsen/i.test(q)
        ? "absent"
        : /\bleave/i.test(q)
          ? "leave"
          : /\b(present|checked in)/i.test(q)
            ? "present"
            : "unmarked"
      : null;
  const list = details && enabled.includes("tasks") && !owners;
  const due = /\b(late|overdue|past due)\b/i.test(q)
    ? "overdue"
    : /\bdue today\b/i.test(q)
      ? "today"
      : /\b(done|completed)\b/i.test(q)
        ? "completed"
        : "unfinished";
  return {
    rank,
    enabled,
    attendance,
    list,
    due,
    owners: owners && enabled.includes("tasks") && allowed(user, "team"),
  };
}

async function readArea(d, user, area, signal, date, plan) {
  switch (area) {
    case "attendance":
      return attendanceToday(d, user, signal, date, !!plan.attendance);
    case "items": {
      check(user, "tasks");
      const match = {
        ...scope(user),
        status: plan.due === "completed" ? "completed" : { $in: ["open", "in_progress"] },
      };
      if (plan.due === "today") match.dueDate = date;
      if (plan.due === "overdue") match.dueDate = { $lt: date };
      return d
        .collection("tasks")
        .find(match, { projection: { title: 1, dueDate: 1 }, maxTimeMS: 1800, signal })
        .sort({ dueDate: 1, _id: 1 })
        .limit(5)
        .toArray();
    }
    case "referrals":
      return (await hiring(d, user, signal)).counts;
    case "owners":
      return workload(d, user, signal, date);
    case "team": {
      check(user, "team");
      const rows = await d
        .collection("users")
        .aggregate(
          [
            { $match: { ...scope(user), active: true } },
            { $group: { _id: "$role", count: { $sum: 1 } } },
          ],
          { maxTimeMS: 1800, signal },
        )
        .toArray();
      return Object.fromEntries(
        ["admin", "manager", "employee", "student"].map((r) => [
          r,
          rows.find((x) => x._id === r)?.count ?? 0,
        ]),
      );
    }
    case "tasks":
    case "leads":
      return panelMetrics(
        { tasks: "tasks", leads: "sales" }[area],
        user,
        signal,
        date,
        async () => d,
      );
    default:
      throw Error("Unknown topic");
  }
}
const messages = {
  tasks: (s) =>
    "Tasks · " +
    (s.completed + s.open + s.in_progress) +
    " total, " +
    s.open +
    " to do, " +
    s.in_progress +
    " in progress and " +
    s.completed +
    " done. " +
    s.overdue +
    " overdue.",
  leads: (s) =>
    "Leads · " +
    (s.untouched + s.callback + s.interested + s.not_interested + s.converted) +
    " total, " +
    s.untouched +
    " new, " +
    s.callback +
    " callbacks, " +
    s.interested +
    " interested, " +
    s.not_interested +
    " not interested and " +
    s.converted +
    " converted.",
  attendance: (s) =>
    "Attendance today · " +
    s.present +
    " present, " +
    s.absent +
    " absent, " +
    s.leave +
    " on leave and " +
    s.unmarked +
    " unmarked.",
  referrals: (s) =>
    "Referrals · " +
    s.pending +
    " pending, " +
    s.contacted +
    " contacted, " +
    s.interview_scheduled +
    (s.interview_scheduled === 1 ? " interview" : " interviews") +
    " scheduled and " +
    s.closed +
    " closed.",
  team: (s) =>
    "Active accounts · " +
    (s.admin + s.manager + s.employee + s.student) +
    " total. Admins " +
    s.admin +
    ", managers " +
    s.manager +
    ", employees " +
    s.employee +
    ", students " +
    s.student +
    ".",
  owners: (rows) =>
    rows.length
      ? "Workload by owner, up to five with overdue work first\n" +
        rows
          .map((r) => r.name + " · " + r.count + " unfinished, " + r.overdue + " overdue")
          .join("\n")
      : "No unfinished tasks.",
};
export async function answerQuestion({ d, user, input, rateLimit, env, request }) {
  const plan = questionPlan(user, input),
    date = dayKey(),
    stats = {},
    links = [];
  const local = { source: "CRM · " + date + " IST", links };
  if (!plan.enabled.length)
    return {
      ...local,
      text: "Ask for a current summary, an enabled dashboard metric or recommended priorities. I can only read data available to your account.",
    };
  const keys = [
    ...plan.enabled,
    ...(plan.list ? ["items"] : []),
    ...(plan.owners ? ["owners"] : []),
  ];
  const results = await Promise.allSettled(
    keys.map((area) => bounded((signal) => readArea(d, user, area, signal, date, plan), 2600)),
  );
  const lines = results.map((result, i) => {
    const area = keys[i];
    if (result.status === "rejected") {
      securityEvent("chat.data_unavailable", user);
      return "Could not load " + area + " right now.";
    }
    const data = result.value;
    if (area === "items")
      return data.length
        ? "Tasks · " +
            plan.due +
            " (up to five)\n" +
            data.map((r) => r.title + " · " + r.dueDate).join("\n")
        : "No matching tasks.";
    if (area !== "owners") {
      stats[area] = area === "attendance" ? data.counts : data;
      links.push({
        href: "/" + area,
        label: area === "referrals" ? "HR referrals" : area[0].toUpperCase() + area.slice(1),
      });
    }
    if (area === "attendance") {
      const names = data.names[plan.attendance];
      return (
        messages.attendance(data.counts) +
        (names?.length ? "\n" + plan.attendance + " (up to five) · " + names.join(", ") : "")
      );
    }
    return messages[area](data);
  });
  if (plan.rank) {
    const result = await rankChat({
      user,
      stats,
      date,
      summaries: d.collection("summaries"),
      rateLimit,
      env,
      request,
    });
    local.source = result.source + " · " + date + " IST";
    if (result.picks.length) lines.unshift(result.picks.map((s, i) => i + 1 + ". " + s).join("\n"));
  }
  return { ...local, text: lines.join("\n\n") };
}
