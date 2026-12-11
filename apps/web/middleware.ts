/**
 * Secure-headers middleware (PHASE-005 T11; SECURITY_TEST_PLAN §8):
 * per-request CSP nonce (no `unsafe-inline` scripts, ever), HSTS, nosniff,
 * frame-ancestors 'none', Referrer-Policy, object-src 'none'.
 *
 * PHASE-024 T9: the BFF's own JSON routes now carry a FIXED header set too
 * (no nonce logic — they serve JSON, not documents): nosniff, DENY,
 * Referrer-Policy, and the API-grade `default-src 'none'` CSP. Staging can
 * shadow the enforced CSP with a Report-Only variant (CSP_REPORT_ONLY=1)
 * that adds `report-uri /csp-report` (deprecated directive, universally
 * supported — `report-to` needs a Reporting-Endpoints header, not worth the
 * surface here); the capture route logs reports, never stores them.
 *
 * PHASE-059 (W-168 — T-16, D-19): THE HEADER COMPLETION against the
 * current best practice — every decision RECORDED in
 * docs/operations/EDGE_SECURITY.md §1 (the web-origin column):
 *
 * - HSTS gains `preload` — the preload-READY value; the submission is the
 *   hosted edge's deployment act (runbook), inert without the list entry.
 * - COOP `same-origin` — the document plane's windows isolate from
 *   cross-origin openers (the login surface's own defense).
 * - CORP `same-origin` — this origin's documents are never a third
 *   party's embed datasource.
 * - THE WEB-DOCUMENT COEP DECISION, RECORDED (deliberately NOT shipped):
 *   `require-corp` on the DOCUMENT plane would force CORP/crossorigin
 *   onto every subresource the SPA embeds — the desktop webview bridge
 *   and the presigned file-preview embeds ride this origin's document
 *   tree, and a blanket require-corp risks breaking both for zero
 *   isolation gain the nonce CSP + COOP don't already carry. The API +
 *   BFF JSON planes DO ship require-corp (zero subresources by
 *   construction). Revisit recorded: the hosted-edge posture review.
 * - The BFF JSON plane now mirrors the API origin's FULL set (the HSTS
 *   preload value + Permissions-Policy + the COOP/COEP/CORP trio — it
 *   served the short-form set since PHASE-024; the JSON plane's parity
 *   with the API origin is the honest completion, never a divergence).
 */
import { NextResponse, type NextRequest } from "next/server";

/**
 * Fixed headers for BFF JSON responses (T9; W-168 completion) — mirrors
 * the API origin's FULL set (apps/api security-headers.middleware.ts),
 * including the preload-ready HSTS + the cross-origin trio: the BFF's
 * responses are API-grade JSON, never documents.
 */
function withBffHeaders(response: NextResponse): NextResponse {
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return response;
}

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (pathname === "/api/bff" || pathname.startsWith("/api/bff/")) {
    // BFF plane: fixed headers, no per-request nonce (no documents here).
    return withBffHeaders(NextResponse.next());
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'unsafe-inline'`,
    `font-src 'self'`,
    `img-src 'self' data: blob:`,
    `connect-src 'self'`,
    `object-src 'none'`,
    `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  if (process.env.CSP_REPORT_ONLY === "1") {
    // Staging shadow: the SAME policy in report-only mode, plus the
    // deprecated-but-universal report-uri pointing at the capture route.
    response.headers.set("Content-Security-Policy-Report-Only", `${csp}; report-uri /csp-report`);
  }
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // W-168 — the cross-origin pair on the DOCUMENT plane (the COEP
  // decision recorded above: require-corp deliberately NOT shipped
  // here; the JSON planes carry it).
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return response;
}

export const config = {
  matcher: ["/((?!api/bff|_next/static|_next/image|favicon.ico).*)", "/api/bff/:path*"],
};
