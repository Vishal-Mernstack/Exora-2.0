import { scope, ROLES, enumField } from "./policy.mjs";

// Routes are registered in code. Stored policies can narrow their role ceilings.
const staff = ["manager", "employee"],
  everyone = [...staff, "student"];
export const modules = [
  { id: "tasks", title: "Tasks", roles: everyone, group: "Workspace", standard: true },
  { id: "leads", title: "Leads", roles: staff, group: "Workspace", standard: true },
  { id: "chat", title: "AI chat", roles: ["manager"], group: "Workspace", standard: true },
  { id: "commands", title: "Assistant", roles: everyone, group: "Workspace", standard: true },
  { id: "referrals", title: "HR referrals", roles: staff, group: "People", standard: true },
  { id: "attendance", title: "Attendance", roles: everyone, group: "People", standard: true },
  { id: "team", title: "Team", roles: ["manager"], group: "People", standard: true },
];
export const configurableRoles = ROLES.filter((r) => r !== "admin");
export function ceiling(role) {
  return modules.filter((m) => role === "admin" || m.roles.includes(role)).map((m) => m.id);
}
export function isHR(user) {
  return (
    user.role !== "admin" && user.role !== "student" && user.departmentKey === "human resources"
  );
}
export function defaults(role, key) {
  return modules
    .filter(
      (m) =>
        m.standard && m.roles.includes(role) && !(m.id === "leads" && key === "human resources"),
    )
    .map((m) => m.id);
}
export function validateGrant(role, ids) {
  enumField(role, configurableRoles);
  const allowed = ceiling(role);
  if (
    !Array.isArray(ids) ||
    ids.length > allowed.length ||
    new Set(ids).size !== ids.length ||
    ids.some((k) => !allowed.includes(k))
  )
    throw Error("Invalid feature grant");
  return allowed.filter((k) => ids.includes(k));
}
export function profile(user, dept) {
  scope(user);
  if (!dept || String(dept._id) !== user.departmentId || !dept.key)
    throw Error("Invalid department");
  const policy = dept.features?.[user.role];
  if (
    Object.hasOwn(dept, "features") &&
    (!dept.features || typeof dept.features !== "object" || Array.isArray(dept.features))
  )
    throw Error("Invalid policy");
  const enabled =
    policy === undefined
      ? defaults(user.role, dept.key)
      : validateGrant(user.role, policy?.enabled);
  return { ...user, departmentKey: dept.key, departmentName: dept.name, enabled };
}
export function allowed(user, id) {
  scope(user);
  if (id === "dashboard") return true;
  if (id === "access") return user.role === "admin";
  if (!ceiling(user.role).includes(id)) return false;
  if (user.role === "admin") return true;
  const enabled = Object.hasOwn(user, "enabled")
    ? user.enabled
    : defaults(user.role, user.departmentKey);
  return Array.isArray(enabled) && enabled.includes(id);
}
export function check(user, ...ids) {
  if (!ids.length || !ids.every((id) => allowed(user, id))) throw Error("Forbidden");
}
export function allowPlan(user, kind) {
  const required = {
    assign: ["tasks"],
    transfer: ["tasks"],
    refer: ["leads", "referrals"],
    newCandidate: ["referrals"],
    in: ["attendance"],
    out: ["attendance"],
  };
  if (!Object.hasOwn(required, kind)) throw Error("Forbidden");
  check(user, ...required[kind]);
}
export function dashboardFor(user) {
  scope(user);
  if (user.role === "admin")
    return { kind: "admin", title: "Organization dashboard", subtitle: "All departments" };
  if (user.role === "student")
    return {
      kind: "student",
      title: "Student dashboard",
      subtitle: "My assignments and attendance",
    };
  if (isHR(user))
    return user.role === "manager"
      ? { kind: "hr", title: "HR dashboard", subtitle: "Human Resources · Manager" }
      : { kind: "recruiter", title: "HR workspace", subtitle: "My work and the HR inbox" };
  if (user.role === "employee")
    return { kind: "employee", title: "My dashboard", subtitle: user.departmentName };
  return {
    kind: user.departmentKey === "sales" ? "sales" : "manager",
    title: user.departmentName + " dashboard",
    subtitle: "Department manager",
  };
}
