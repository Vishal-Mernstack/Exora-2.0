"use server";
import { requireFeature, rateLimit } from "../../lib/server/auth.js";
import { db } from "../../lib/server/db.js";
import { validId, enumField, versionField } from "../../lib/policy.mjs";
import { configurableRoles } from "../../lib/features.mjs";
import { setFeatures } from "../../lib/server/access.js";
import { securityEvent } from "../../lib/server/security.js";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
export async function saveAccess(form) {
  const user = await requireFeature("access");
  const params = new URLSearchParams();
  try {
    if (!(await rateLimit("settings:" + user.id, 15, 60000))) throw Error("Limit");
    const departmentId = validId(form.get("department")),
      role = enumField(form.get("role"), configurableRoles);
    params.set("department", departmentId);
    params.set("role", role);
    await setFeatures(await db(), user, {
      departmentId,
      role,
      enabled: form.getAll("enabled"),
      version: versionField(form.get("version")),
    });
    securityEvent("features.changed", user);
    params.set("notice", "saved");
  } catch (e) {
    securityEvent("features.rejected", user);
    params.set("notice", e?.message === "Stale policy" ? "outdated" : "failed");
  }
  revalidatePath("/", "layout");
  redirect("/access?" + params);
}
