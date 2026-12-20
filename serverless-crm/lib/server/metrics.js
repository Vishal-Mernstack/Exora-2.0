import "server-only";
import { check } from "../features.mjs";
import { db } from "./db.js";
import { scope, dayKey, LEAD_STATES, TASK_STATES, STAFF } from "../policy.mjs";

const counts = (rows, fields) =>
  Object.fromEntries(fields.map((key) => [key, rows.find((r) => r._id === key)?.count ?? 0]));
const group = { _id: "$status", count: { $sum: 1 } };

// Each domain uses a single bounded query. A task's status and overdue flag come from the same read.
export async function panelMetrics(panel, user, signal, today = dayKey(), connect = db) {
  if (["hr", "sales", "tasks"].includes(panel))
    check(user, { hr: "team", sales: "leads", tasks: "tasks" }[panel]);
  const filter = scope(user);
  if (user.role === "student" && panel !== "tasks") throw new Error("Forbidden");
  const options = { maxTimeMS: 1800, signal };
  if (panel === "hr") {
    if (user.role === "employee") throw new Error("Forbidden");
    const d = await connect();
    const rows = await d
      .collection("users")
      .aggregate(
        [{ $match: { ...filter, active: true } }, { $group: { _id: "$role", count: { $sum: 1 } } }],
        options,
      )
      .toArray();
    return counts(rows, STAFF);
  }
  if (panel === "sales") {
    const d = await connect();
    const rows = await d
      .collection("leads")
      .aggregate([{ $match: filter }, { $group: group }], options)
      .toArray();
    return counts(rows, LEAD_STATES);
  }
  if (panel === "tasks") {
    const d = await connect();
    const rows = await d
      .collection("tasks")
      .aggregate(
        [
          { $match: filter },
          {
            $group: {
              ...group,
              overdue: {
                $sum: {
                  $cond: [
                    { $and: [{ $ne: ["$status", "completed"] }, { $lt: ["$dueDate", today] }] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        options,
      )
      .toArray();
    return {
      ...counts(rows, TASK_STATES),
      overdue: rows.reduce((total, row) => total + row.overdue, 0),
    };
  }
  throw new Error("Unknown panel");
}

// The executive brief uses sales and work only. It never depends on HR availability.
export async function metricsFor(user) {
  const date = dayKey(),
    signal = AbortSignal.timeout(2400);
  const [leads, work] = await Promise.all([
    panelMetrics("sales", user, signal, date),
    panelMetrics("tasks", user, signal, date),
  ]);
  const { overdue, ...tasks } = work;
  return { leads, tasks, overdue, date };
}
