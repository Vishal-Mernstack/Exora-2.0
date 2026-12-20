import { userFromSession } from "../../../lib/server/auth.js";
import { panelMetrics } from "../../../lib/server/metrics.js";
import { servePanel } from "../../../lib/server/panel-runtime.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export function GET() {
  return servePanel("sales", {
    authenticate: userFromSession,
    read: panelMetrics,
    load: () => import("../../../panels/api/sales.js"),
  });
}
