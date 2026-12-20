"use server";
import { requireFeature, rateLimit } from "../../lib/server/auth.js";
import { db } from "../../lib/server/db.js";
import { answerQuestion } from "../../lib/server/chat.js";
import { securityEvent } from "../../lib/server/security.js";
export async function ask(input) {
  const user = await requireFeature("chat");
  try {
    if (!(await rateLimit("chat:" + user.id, 12, 60000))) {
      securityEvent("chat.limited", user);
      return { text: "Please wait a minute before asking more questions." };
    }
    return await answerQuestion({ d: await db(), user, input, rateLimit });
  } catch {
    securityEvent("chat.failed", user);
    return {
      text: "I couldn't verify that answer. Try a short question about your current dashboard.",
    };
  }
}
