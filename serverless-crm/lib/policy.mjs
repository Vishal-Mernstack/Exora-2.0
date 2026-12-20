export const STAFF = ["admin", "manager", "employee"];
export const ROLES = [...STAFF, "student"];
export const LEAD_STATES = ["untouched", "callback", "interested", "not_interested", "converted"];
export const TASK_STATES = ["open", "in_progress", "completed"];
export function scope(user) {
  if (!user?.active || !ROLES.includes(user.role) || !user.id) throw new Error("Forbidden");
  if (user.role === "admin") return {};
  if (!user.departmentId) throw new Error("Forbidden");
  return user.role === "manager"
    ? { departmentId: user.departmentId }
    : { departmentId: user.departmentId, ownerId: user.id };
}
export function canManage(user) {
  scope(user);
  return ["admin", "manager"].includes(user.role);
}
export function assertRole(user, ...roles) {
  scope(user);
  if (!roles.includes(user.role)) throw new Error("Forbidden");
}
export function canAssign(user, target) {
  return (
    canManage(user) &&
    target?.active &&
    ROLES.includes(target.role) &&
    (user.role === "admin" || user.departmentId === target.departmentId)
  );
}
export function textField(value, max, min = 1) {
  if (typeof value !== "string") throw new Error("Invalid input");
  const s = value.trim();
  if (s.length < min || s.length > max) throw new Error("Invalid input");
  return s;
}
export function enumField(value, values) {
  if (!values.includes(value)) throw new Error("Invalid option");
  return value;
}
export function validId(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/.test(value)) throw new Error("Invalid ID");
  return value;
}
export function versionField(value) {
  if (typeof value !== "string" || !/^\d{1,10}$/.test(value)) throw new Error("Invalid version");
  return Number(value);
}
export function emailField(value) {
  const s = textField(value, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new Error("Invalid email");
  return s;
}
export function passwordField(value) {
  if (typeof value !== "string" || Buffer.byteLength(value) < 12 || Buffer.byteLength(value) > 128)
    throw new Error("Password must be 12–128 bytes");
  return value;
}
export function dayKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function validDay(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    isNaN(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw new Error("Invalid date");
  return value;
}
export function briefFacts(m) {
  const tasks = m.tasks.open + m.tasks.in_progress + m.tasks.completed;
  const leads = LEAD_STATES.reduce((total, name) => total + m.leads[name], 0);
  const done = tasks ? Math.round((m.tasks.completed / tasks) * 100) : 0;
  const due = m.overdue === 1 ? "task is past its due date" : "tasks are past their due date";
  return [
    `Of ${tasks} total ${tasks === 1 ? "task" : "tasks"}, ${m.tasks.completed} completed (${done}%). ${m.overdue} open or in-progress ${due}.`,
    `The pipeline contains ${leads} ${leads === 1 ? "lead" : "leads"}, including ${m.leads.untouched} untouched, ${m.leads.callback} awaiting callbacks and ${m.leads.converted} converted.`,
  ].join("\n\n");
}
export function deterministicBrief(m) {
  const focus = m.overdue
    ? "Prioritize overdue work and review upcoming deadlines."
    : m.leads.callback
      ? "Review outstanding callbacks and schedule follow-ups."
      : "Review new assignments and keep statuses current.";
  return briefFacts(m) + "\n\n" + focus;
}
