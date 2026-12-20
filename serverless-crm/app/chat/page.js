import { requireFeature } from "../../lib/server/auth.js";
import { allowed, isHR } from "../../lib/features.mjs";
import { Shell, Header } from "../ui.js";
import { Chat } from "./thread.js";
export const dynamic = "force-dynamic";
export default async function Page() {
  const user = await requireFeature("chat");
  const prompts = [
    "What should I prioritize today?",
    ...(allowed(user, "tasks")
      ? [allowed(user, "team") ? "Show workload by owner" : "How many tasks are overdue?"]
      : []),
    ...(allowed(user, "attendance") ? ["Summarize attendance"] : []),
    ...(allowed(user, "referrals")
      ? [
          isHR(user) || user.role === "admin"
            ? "How many interviews are scheduled?"
            : "Summarize my referrals",
        ]
      : []),
    ...(allowed(user, "leads") ? ["How many leads need callbacks?"] : []),
  ];
  return (
    <Shell user={user} active="chat">
      <Header
        title="AI chat"
        sub={
          (user.role === "admin" ? "All departments" : user.departmentName + " · My department") +
          " · Read only"
        }
      />
      <Chat prompts={prompts} />
    </Shell>
  );
}
