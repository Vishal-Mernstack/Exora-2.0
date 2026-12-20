import { sameOriginWrite, securityEvent } from "./lib/server/security.js";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
export function proxy(request) {
  if (request.method === "POST") {
    const h = request.headers;
    if (!sameOriginWrite(h.get("origin"), h.get("host"), h.get("sec-fetch-site"))) {
      securityEvent("origin.denied");
      return new NextResponse("Forbidden", { status: 403 });
    }
  }
  // Panel handlers send their own script-free, same-origin frame policy.
  if (/^\/panels\/(hr|tasks|sales)\/?$/.test(request.nextUrl.pathname)) return NextResponse.next();
  const nonce = randomBytes(18).toString("base64"),
    dev = process.env.NODE_ENV === "development";
  const csp = `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}; style-src 'self' 'nonce-${nonce}'; img-src 'self' data:; font-src 'self'; connect-src 'self'${dev ? " ws:" : ""}; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self';`;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Frame-Options", "DENY");
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
