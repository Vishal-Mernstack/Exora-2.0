import "server-only";
import { randomBytes } from "node:crypto";
import { canManage } from "../policy.mjs";

const names = { hr: "Human resources", sales: "Sales pipeline", tasks: "Task progress" };

export async function bounded(work, ms) {
  const controller = new AbortController();
  let timer;
  const expiry = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Panel deadline"));
    }, ms);
  });
  try {
    return await Promise.race([Promise.resolve().then(() => work(controller.signal)), expiry]);
  } finally {
    clearTimeout(timer);
  }
}

// Remote UI protocol accepts only passive markup, never scripts, links, URLs or event attributes.
function safeFragment(name, view) {
  const html = view?.html;
  if (
    view?.version !== 1 ||
    view.panel !== name ||
    typeof html !== "string" ||
    !html.trim() ||
    html.length > 8192 ||
    !html.startsWith('<div class="headline">')
  )
    throw new Error("Invalid fragment");
  const text = html.replace(
    /<div class="(?:headline|row|due)">|<\/div>|<\/?(?:span|strong|b)>|<progress max="[0-9]{1,16}" value="[0-9]{1,16}"><\/progress>/g,
    "",
  );
  if (!/^[A-Za-z0-9 .,%-]+$/.test(text)) throw new Error("Unsafe fragment");
  return html;
}

async function remotePanel(url, token, panel, counts, signal, request) {
  const target = new URL(url);
  const local =
    process.env.NODE_ENV !== "production" && ["127.0.0.1", "localhost"].includes(target.hostname);
  if (
    (target.protocol !== "https:" && !(local && target.protocol === "http:")) ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    !token ||
    token.length < 32
  )
    throw new Error("Invalid panel endpoint");
  const response = await request(target, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ version: 1, panel, counts }),
  });
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("application/json") ||
    !response.body
  )
    throw new Error("Panel unavailable");
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > 16384) throw new Error("Oversize response");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function frame(panel, html, status, counts) {
  // Use the trusted, scoped counts. Never interpolate a remote fragment into styles.
  let ring = "#ebeff6",
    late = false;
  if (panel === "tasks" && status === 200) {
    const { open, in_progress, completed, overdue } = counts;
    const total = open + in_progress + completed;
    if ([open, in_progress, completed].every((n) => Number.isSafeInteger(n) && n >= 0) && total) {
      const a = ((open / total) * 100).toFixed(3),
        b = (((open + in_progress) / total) * 100).toFixed(3);
      ring =
        "conic-gradient(#7c8da9 0 " +
        a +
        "%,#5169e5 " +
        a +
        "% " +
        b +
        "%,#0da786 " +
        b +
        "% 100%)";
    }
    late = overdue > 0;
  }
  const nonce = randomBytes(18).toString("base64");
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Frame-Options": "SAMEORIGIN",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'nonce-" +
      nonce +
      "'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'; sandbox",
  };
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${names[panel]}</title>
  <style nonce="${nonce}">
  *{box-sizing:border-box}
  body{margin:0;background:white;color:#45536b;font:13px/1.4 system-ui,sans-serif;font-variant-numeric:tabular-nums}
  .headline{display:flex;gap:9px;align-items:baseline;margin-bottom:11px}
  .headline strong{color:#142238;font-size:32px;letter-spacing:-1px;line-height:39px;font-weight:650}
  .row,.due{display:grid;grid-template-columns:minmax(88px,1.2fr) 1.4fr minmax(22px,auto);gap:10px;align-items:center;min-height:28px}
  .row b,.due b{color:#253652;font-weight:650;text-align:right}
  progress{grid-area:1/2;appearance:none;width:100%;height:7px;border:0;overflow:hidden;border-radius:5px;background:#edf1f7}
  progress::-webkit-progress-bar{background:#edf1f7}progress::-webkit-progress-value{background:var(--accent,#426ee8);border-radius:inherit}progress::-moz-progress-bar{background:var(--accent,#426ee8);border-radius:inherit}
  .sales .row:nth-of-type(3){--accent:#f0a644}
  .sales .row:nth-of-type(4){--accent:#8569e0}
  .sales .row:nth-of-type(5){--accent:#97a6bc}
  .sales .row:nth-of-type(6){--accent:#0da786}
  .hr .row{grid-template-columns:1fr auto;padding:4px 0;gap:5px;--accent:#0da786}
  .hr .row:nth-of-type(3){--accent:#468bdf}
  .hr .row:nth-of-type(4){--accent:#8972d7}
  .hr progress{grid-area:2/1/3/3}
  .tasks:has(.headline){display:grid;grid-template-columns:minmax(80px,44%) 1fr;column-gap:clamp(10px,5vw,24px);padding-top:8px;align-items:center}
  .tasks .headline{grid-area:1/1/4/2;position:relative;aspect-ratio:1;width:min(100%,122px);border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;margin:0 auto;background:radial-gradient(circle at center,white 56%,transparent 57%),${ring}}
  .tasks strong{font-size:clamp(19px,9vw,27px);line-height:1.15}
  .tasks .headline span{font-size:11px}
  .tasks .row{grid-template-columns:auto 1fr auto;gap:7px;min-height:36px}
  .tasks .row::before{content:"";width:8px;height:8px;background:#7c8da9;border-radius:50%}
  .tasks .row:nth-of-type(3)::before{background:#5169e5}
  .tasks .row:nth-of-type(4)::before{background:#0da786}
  .tasks progress{display:none}
  .due{grid-column:1/-1;margin-top:18px;grid-template-columns:auto 1fr;border-radius:8px;padding:9px 12px;background:${late ? "#fff1ef" : "#f1f5fa"};color:${late ? "#b6322a" : "#45536b"};font-weight:500}
  .due b{color:inherit}
  .fallback{padding:15px;background:#fff6eb;border-radius:8px;color:#814617;line-height:1.6}p{margin:5px 0}
  @media(max-width:254px){body{font-size:12px}.row{gap:5px}.tasks .row{gap:4px}.tasks .headline span{font-size:10px}}
  </style></head><body class="${panel}">${html}</body></html>`,
    { status, headers },
  );
}

export async function servePanel(
  panel,
  { authenticate, read, load, env = process.env, request = fetch, timeout = 3200 },
) {
  if (!Object.hasOwn(names, panel)) return new Response(null, { status: 404 });
  try {
    return await bounded(async (signal) => {
      const user = await authenticate();
      if (!user || user.needsPasswordChange)
        return frame(panel, "<p>Sign in again to view this panel.</p>", 401);
      if ((panel === "hr" && !canManage(user)) || (user.role === "student" && panel !== "tasks"))
        return frame(panel, "<p>Access restricted.</p>", 403);
      const key = panel.toUpperCase() + "_PANEL_";
      if (env[key + "DISABLED"] === "true") throw new Error("Disabled");
      const counts = await read(panel, user, signal);
      signal.throwIfAborted();
      const url = env[key + "URL"];
      const view = url
        ? await remotePanel(url, env[key + "TOKEN"], panel, counts, signal, request)
        : (await load()).render(counts);
      return frame(panel, safeFragment(panel, view), 200, counts);
    }, timeout);
  } catch {
    return frame(
      panel,
      `<div class="fallback" role="status"><b>${names[panel]} unavailable</b><p>Use Refresh on this panel to try again. Other workspaces remain accessible.</p></div>`,
      503,
    );
  }
}
