/**
 * PHASE-065 (W-271 — T-04, D-09) — the partner portal's DEDICATED BFF
 * proxy: /api/bff/partner/<path> → ${ERP_API_URL}/api/v1/partner/<path>
 * (the customer portal's proxy law, mirrored onto the partner's OWN
 * cookie pair — the third plane; the read-only views only: me ·
 * tenants · statements — the API plane carries NO partner write
 * route by law).
 *
 * - forwards the httpOnly `erp_partner_session` cookie value as the
 *   `Authorization: Bearer` header (the partner's OWN credential plane
 *   — NEVER `X-Session-Token`, so a partner request NEVER mints a
 *   staff identity at the API's session middleware);
 * - unsafe methods from a partner-session-holding browser must echo
 *   the readable `erp_partner_csrf` cookie in `X-CSRF-Token`
 *   (double-submit — the staff M-03 law mirrored onto the partner
 *   pair), otherwise 403;
 * - unsafe requests get an `Idempotency-Key` + a generated
 *   `X-Request-Id`; `X-Forwarded-For` is forwarded (the login limiter's
 *   per-IP axis);
 * - the upstream envelope + status (+ Retry-After) pass through as-is;
 * - a missing partner session renders the typed 401 envelope (the API
 *   would render the same shape — the BFF's honest early refusal).
 */
import { randomUUID } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { PARTNER_CSRF_COOKIE, PARTNER_SESSION_COOKIE, SAFE_METHODS } from "@/lib/api-types";
import { API_BASE_URL, clearPartnerCookies, csrfFailure, isSafePathSegment } from "@/lib/bff";

type RouteContext = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  return proxy(request, await context.params);
}

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  return proxy(request, await context.params);
}

async function proxy(request: NextRequest, params: { path: string[] }): Promise<NextResponse> {
  const segments = params.path;
  if (segments.length === 0 || !segments.every(isSafePathSegment)) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "unknown partner bff route", traceId: randomUUID() } },
      { status: 404 },
    );
  }
  const path = segments.join("/");

  const method = request.method.toUpperCase();
  const partnerSession = request.cookies.get(PARTNER_SESSION_COOKIE)?.value ?? "";
  if (partnerSession === "") {
    return NextResponse.json(
      { error: { code: "PARTNER_SESSION_INVALID", message: "the partner portal session token is missing, invalid, or expired", traceId: randomUUID() } },
      { status: 401 },
    );
  }

  // The CSRF double-submit on the partner pair (the staff M-03 law mirrored).
  if (
    !SAFE_METHODS.has(method) &&
    !(request.cookies.get(PARTNER_CSRF_COOKIE)?.value !== undefined &&
      request.cookies.get(PARTNER_CSRF_COOKIE)?.value !== "" &&
      request.headers.get("x-csrf-token") !== null &&
      request.headers.get("x-csrf-token") === request.cookies.get(PARTNER_CSRF_COOKIE)?.value)
  ) {
    return csrfFailure();
  }

  const search = new URL(request.url).search;
  const headers: Record<string, string> = {
    "x-request-id": request.headers.get("x-request-id") ?? randomUUID(),
    authorization: `Bearer ${partnerSession}`,
  };
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor !== null) {
    headers["x-forwarded-for"] = forwardedFor;
  }
  if (!SAFE_METHODS.has(method)) {
    headers["idempotency-key"] = request.headers.get("idempotency-key") ?? randomUUID();
  }
  let body: string | undefined;
  if (!SAFE_METHODS.has(method)) {
    body = await request.text();
    if (body !== "") {
      headers["content-type"] = request.headers.get("content-type") ?? "application/json";
    } else {
      body = undefined;
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE_URL}/api/v1/partner/${path}${search}`, {
      method,
      headers,
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { error: { code: "NETWORK_ERROR", message: `identity API at ${API_BASE_URL} is unreachable`, traceId: randomUUID() } },
      { status: 502 },
    );
  }

  if (upstream.status === 204 || upstream.status === 205 || upstream.status === 304) {
    return new NextResponse(null, { status: upstream.status });
  }
  const text = await upstream.text();
  const response =
    text === ""
      ? NextResponse.json(
          { error: { code: "INTERNAL", message: "empty upstream response", traceId: randomUUID() } },
          { status: 500 },
        )
      : NextResponse.json(JSON.parse(text) as unknown as Record<string, unknown>, { status: upstream.status });
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter !== null) {
    response.headers.set("retry-after", retryAfter);
  }
  // A dead partner session clears the pair client-side (the 401 class)
  // — the next visit renders the login view instead of a stuck cookie.
  if (upstream.status === 401) {
    clearPartnerCookies(response);
  }
  return response;
}
