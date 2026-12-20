import { definePanel, headline, row } from "../contract.js";

const tasks = definePanel("tasks", ["open", "in_progress", "completed", "overdue"], (m) => {
  const total = m.open + m.in_progress + m.completed;
  if (m.overdue > m.open + m.in_progress) throw new Error("Invalid overdue count");
  return (
    headline(total, "Total tasks") +
    row("Open", m.open, total) +
    row("In progress", m.in_progress, total) +
    row("Completed", m.completed, total) +
    `<div class="due"><span>Overdue tasks</span><b>${m.overdue}</b></div>`
  );
});
export const render = tasks.render;
export default { fetch: tasks.fetch };
