/**
 * PHASE-060 (W-186 — T-13, D-14) — the customer portal's DEDICATED BFF
 * proxy: /api/bff/portal/<path> → ${ERP_API_URL}/api/v1/portal/<path>.
 *
 * - forwards the httpOnly `erp_portal_session` cookie value as the
 *   `Authorization: Bearer` header (the portal's OWN credential plane —
 *   NEVER `X-Session-Token`, so a portal request NEVER mints a staff
 *   identity at the API's session middleware);
 * - unsafe methods from a portal-session-holding browser must echo the
 *   readable `erp_portal_csrf` cookie in `X-CSRF-Token` (double-submit —
 *   the staff M-03 law mirrored onto the portal pair), otherwise 403;
 * - unsafe requests get an `Idempotency-Key` + a generated
 *   `X-Request-Id`; `X-Forwarded-For` is forwarded (the dispute's
 *   submitted-ip axis);
 * - the upstream envelope + status (+ Retry-After) pass through as-is;
 * - a missing portal session renders the typed 401 envelope (the API
 *   would render the same shape — the BFF's honest early refusal).
 */
import { randomUUID } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { PORTAL_CSRF_COOKIE, PORTAL_SESSION_COOKIE, SAFE_METHODS } from "@/lib/api-types";
import { API_BASE_URL, clearPortalCookies, csrfFailure, isSafePathSegment } from "@/lib/bff";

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
      { error: { code: "NOT_FOUND", message: "unknown portal bff route", traceId: randomUUID() } },
      { status: 404 },
    );
  }
  const path = segments.join("/");

  const method = request.method.toUpperCase();
  const portalSession = request.cookies.get(PORTAL_SESSION_COOKIE)?.value ?? "";
  if (portalSession === "") {
    return NextResponse.json(
      { error: { code: "PORTAL_SESSION_INVALID", message: "the portal session token is missing, invalid, or expired", traceId: randomUUID() } },
      { status: 401 },
    );
  }

  // The CSRF double-submit on the portal pair (the staff M-03 law mirrored).
  if (
    !SAFE_METHODS.has(method) &&
    !(request.cookies.get(PORTAL_CSRF_COOKIE)?.value !== undefined &&
      request.cookies.get(PORTAL_CSRF_COOKIE)?.value !== "" &&
      request.headers.get("x-csrf-token") !== null &&
      request.headers.get("x-csrf-token") === request.cookies.get(PORTAL_CSRF_COOKIE)?.value)
  ) {
    return csrfFailure();
  }

  const search = new URL(request.url).search;
  const headers: Record<string, string> = {
    "x-request-id": request.headers.get("x-request-id") ?? randomUUID(),
    authorization: `Bearer ${portalSession}`,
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
    upstream = await fetch(`${API_BASE_URL}/api/v1/portal/${path}${search}`, {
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
  // A dead portal session clears the pair client-side (the 401 class) —
  // the next visit renders the login view instead of a stuck cookie.
  if (upstream.status === 401) {
    clearPortalCookies(response);
  }
  return response;
}
