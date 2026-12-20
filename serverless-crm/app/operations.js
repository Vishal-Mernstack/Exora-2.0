"use server";
import { check, allowed } from "../lib/features.mjs";
import { securityEvent } from "../lib/server/security.js";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser, rateLimit } from "../lib/server/auth.js";
import { db } from "../lib/server/db.js";
import { validId, versionField, validDay } from "../lib/policy.mjs";
import { CommandError, parseCommand, refuse } from "../lib/server/commands.js";
import { consume, prepare } from "../lib/server/workflows.js";
import { replyToReferral } from "../lib/server/referrals.js";
import { markDay, punch } from "../lib/server/attendance.js";

async function run(fallback, work) {
  const user = await requireUser();
  let to;
  try {
    if (!(await rateLimit("operations:" + user.id, 40, 60000))) refuse("slow");
    to = await work(await db(), user);
  } catch (e) {
    securityEvent("operation.failed", user);
    if (!allowed(user, fallback.slice(1))) fallback = "/dashboard";
    to =
      fallback +
      "?notice=" +
      (e instanceof CommandError ? encodeURIComponent(e.message) : "failed");
  }
  redirect(to);
}

export async function preview(form) {
  await run("/commands", async (d, user) => {
    let input;
    const manual = ["candidate", "task", "lead"].includes(form.get("source"));
    switch (form.get("source")) {
      case "task":
        input = {
          kind: "transfer",
          taskId: validId(form.get("id")),
          version: versionField(form.get("version")),
          ownerId: validId(form.get("ownerId")),
        };
        break;
      case "lead":
        input = {
          kind: "refer",
          leadId: validId(form.get("id")),
          version: versionField(form.get("version")),
          note: form.get("note"),
        };
        break;
      case "candidate":
        input = {
          kind: "newCandidate",
          name: form.get("name"),
          phone: form.get("phone"),
          email: form.get("email"),
          note: form.get("note"),
        };
        break;
      default:
        check(user, "commands");
        try {
          input = parseCommand(form.get("command"));
        } catch (e) {
          if (e instanceof CommandError) throw e;
          refuse();
        }
    }
    return (
      (allowed(user, "commands") ? "/commands?preview=" : "/review?preview=") +
      (await prepare(d, user, input, new Date(), manual))
    );
  });
}
export async function decide(form) {
  await run("/commands", async (d, user) => {
    const kind = await consume(
      d,
      user,
      validId(form.get("id")),
      form.get("decision") === "confirm",
    );
    const destination = {
      cancelled: allowed(user, "commands") ? "/commands" : "/dashboard",
      assign: "/tasks",
      transfer: "/tasks",
      refer: "/referrals",
      newCandidate: "/referrals",
      in: "/attendance",
      out: "/attendance",
    }[kind];
    revalidatePath(destination);
    return destination + "?notice=" + kind;
  });
}
export async function reply(form) {
  await run("/referrals", async (d, user) => {
    check(user, "referrals");
    await replyToReferral(d, user, {
      id: validId(form.get("id")),
      version: versionField(form.get("version")),
      note: form.get("note"),
      status: form.get("status"),
    });
    revalidatePath("/referrals");
    return "/referrals?notice=posted";
  });
}
export async function clock(form) {
  await run("/attendance", async (d, user) => {
    check(user, "attendance");
    const day = validDay(form.get("day"));
    await punch(d, user, {
      kind: form.get("kind"),
      day,
      version: versionField(form.get("version")),
    });
    revalidatePath("/attendance");
    return "/attendance?notice=" + form.get("kind");
  });
}
export async function recordAbsence(form) {
  await run("/attendance", async (d, user) => {
    check(user, "attendance");
    const day = validDay(form.get("day"));
    await markDay(d, user, {
      ownerId: validId(form.get("ownerId")),
      day,
      version: versionField(form.get("version")),
      status: form.get("status"),
      note: form.get("note"),
    });
    revalidatePath("/attendance");
    return "/attendance?notice=saved&day=" + day;
  });
}
