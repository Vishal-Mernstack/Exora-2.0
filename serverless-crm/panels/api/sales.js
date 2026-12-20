import { definePanel, headline, row } from "../contract.js";

const sales = definePanel(
  "sales",
  ["untouched", "callback", "interested", "not_interested", "converted"],
  (m) => {
    const total = Object.values(m).reduce((a, b) => a + b, 0);
    return (
      headline(total, "Total leads") +
      row("Untouched", m.untouched, total) +
      row("Call back", m.callback, total) +
      row("Interested", m.interested, total) +
      row("Not interested", m.not_interested, total) +
      row("Converted", m.converted, total)
    );
  },
);
export const render = sales.render;
export default { fetch: sales.fetch };
