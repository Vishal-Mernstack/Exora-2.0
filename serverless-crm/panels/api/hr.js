import { definePanel, headline, row } from "../contract.js";

const hr = definePanel("hr", ["admin", "manager", "employee"], (m) => {
  const total = m.admin + m.manager + m.employee;
  return (
    headline(total, "Active team members") +
    row("Employees", m.employee, total) +
    row("Managers", m.manager, total) +
    row("Admins", m.admin, total)
  );
});
export const render = hr.render;
export default { fetch: hr.fetch };
