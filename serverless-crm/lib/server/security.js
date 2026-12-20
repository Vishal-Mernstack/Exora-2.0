import "server-only";
import { digest } from "../crypto.mjs";

// Only fixed event codes and a pseudonymous actor reference. No form values or exception text.
export function securityEvent(code, user) {
  const event = { event: code, at: new Date().toISOString() };
  if (user?.id) event.actor = digest("actor:" + user.id).slice(0, 16);
  console.warn(JSON.stringify(event));
}
export function sameOriginWrite(origin, host, site) {
  if (!host || !origin || (site && site !== "same-origin" && site !== "none")) return false;
  try {
    const parsed = new URL(origin);
    if (
      process.env.NODE_ENV === "production" &&
      parsed.protocol !== "https:" &&
      !["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)
    )
      return false;
    return (
      ["http:", "https:"].includes(parsed.protocol) &&
      parsed.host === host.toLowerCase() &&
      parsed.origin === origin &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}
