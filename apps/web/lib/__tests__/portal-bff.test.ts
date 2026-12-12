/**
 * PHASE-060 (W-186 — T-13, D-14) — the customer portal's DEDICATED BFF
 * pair's own proof (the bff-204 spec's class — the REAL implementations
 * at the seams under test, stubbed upstream fetch only):
 *
 * - THE SHOW-ONCE SESSION LAW at the BFF: the login route STRIPS the raw
 *   `sessionToken` from the JSON the browser receives (the httpOnly
 *   `erp_portal_session` cookie carries it — the browser NEVER holds the
 *   portal credential in JS-readable space) and issues the portal CSRF
 *   twin;
 * - THE ISOLATION LAW at the BFF: the proxy forwards the portal cookie
 *   as `Authorization: Bearer …` — NEVER `X-Session-Token` (a portal
 *   request can NEVER mint a staff identity at the API's session
 *   middleware);
 * - THE CSRF GATE on the portal pair: an unsafe portal request without
 *   the `erp_portal_csrf` double-submit echo renders 403 and NEVER
 *   reaches the upstream;
 * - THE 401 LAW: an upstream 401 clears the portal cookie pair (the next
 *   visit renders the login view, never a stuck cookie).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

import { PORTAL_CSRF_COOKIE, PORTAL_SESSION_COOKIE } from "../api-types";
import { POST as portalSessionPost } from "../../app/api/bff/portal/session/route";
import { GET as portalProxyGet, POST as portalProxyPost } from "../../app/api/bff/portal/[...path]/route";

const SESSION = "v1.018f1234-5678-7000-8000-00000000abcd.1800000000.".padEnd(120, "a");

function portalCookieRequest(path: string, init: { method?: string; csrf?: string } = {}): NextRequest {
  const cookieParts = [`${PORTAL_SESSION_COOKIE}=${SESSION}`];
  if (init.csrf !== undefined) {
    cookieParts.push(`${PORTAL_CSRF_COOKIE}=${init.csrf}`);
  }
  return new NextRequest(`http://localhost:3000${path}`, {
    method: init.method ?? "GET",
    headers: {
      cookie: cookieParts.join("; "),
      ...(init.csrf !== undefined ? { "x-csrf-token": init.csrf } : {}),
    },
  });
}

describe("PHASE-060 W-186 — the customer portal's dedicated BFF pair", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("the login route STRIPS the raw session token from the browser JSON and issues the portal cookie pair", async () => {
    const upstream = new Response(
      JSON.stringify({
        data: {
          sessionToken: SESSION,
          account: { displayName: "Contact", locale: "ar", email: "x@y.z" },
          partner: { id: "p1", code: "P-1", name: "Partner", nameAr: null },
        },
        meta: { requestId: "r" },
      }),
      { status: 200 },
    );
    const fetchMock = vi.fn().mockResolvedValue(upstream);
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest("http://localhost:3000/api/bff/portal/session", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "k-1" },
      body: JSON.stringify({ credential: "deadbeefdeadbeefdeadbeefdeadbeef.AAAA" }),
    });
    const response = await portalSessionPost(request);
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(SESSION);
    const payload = JSON.parse(text) as { data: { account: unknown; partner: unknown } };
    expect(payload.data.account).toBeDefined();
    expect(payload.data.partner).toBeDefined();

    const setCookie = response.headers.getSetCookie().join("\n");
    expect(setCookie).toContain(`${PORTAL_SESSION_COOKIE}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain(`${PORTAL_CSRF_COOKIE}=`);
  });

  it("the proxy forwards the portal cookie as Authorization: Bearer — NEVER X-Session-Token (the isolation law)", async () => {
    const upstream = new Response(
      JSON.stringify({ data: { accountId: "a1" }, meta: { requestId: "r" } }),
      { status: 200 },
    );
    const fetchMock = vi.fn().mockResolvedValue(upstream);
    vi.stubGlobal("fetch", fetchMock);

    const response = await portalProxyGet(portalCookieRequest("/api/bff/portal/me"), {
      params: Promise.resolve({ path: ["me"] }),
    });
    expect(response.status).toBe(200);

    const call = fetchMock.mock.calls[0] as unknown as [string | URL | Request, RequestInit];
    const url = String(call[0]);
    expect(url).toContain("/api/v1/portal/me");
    const headers = new Headers(call[1].headers);
    expect(headers.get("authorization")).toBe(`Bearer ${SESSION}`);
    expect(headers.get("x-session-token")).toBeNull();
  });

  it("the CSRF gate: an unsafe portal request WITHOUT the double-submit echo renders 403 and never reaches the upstream", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await portalProxyPost(portalCookieRequest("/api/bff/portal/disputes", { method: "POST" }), {
      params: Promise.resolve({ path: ["disputes"] }),
    });
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("the CSRF gate honors the echoed double-submit on the portal pair", async () => {
    const upstream = new Response(
      JSON.stringify({ data: { ticketNo: "TCK-2026-000001" }, meta: { requestId: "r" } }),
      { status: 201 },
    );
    const fetchMock = vi.fn().mockResolvedValue(upstream);
    vi.stubGlobal("fetch", fetchMock);

    const response = await portalProxyPost(
      portalCookieRequest("/api/bff/portal/disputes", { method: "POST", csrf: "csrf-token-1" }),
      { params: Promise.resolve({ path: ["disputes"] }) },
    );
    expect(response.status).toBe(201);
    const call = fetchMock.mock.calls[0] as unknown as [string | URL | Request, RequestInit];
    expect(new Headers(call[1].headers).get("x-csrf-token")).toBeNull(); // the API plane is CSRF-exempt by construction
  });

  it("an upstream 401 clears the portal cookie pair (the next visit renders the login view)", async () => {
    const upstream = new Response(
      JSON.stringify({
        error: { code: "PORTAL_SESSION_INVALID", message: "expired", traceId: "t" },
      }),
      { status: 401 },
    );
    const fetchMock = vi.fn().mockResolvedValue(upstream);
    vi.stubGlobal("fetch", fetchMock);

    const response = await portalProxyGet(portalCookieRequest("/api/bff/portal/statement"), {
      params: Promise.resolve({ path: ["statement"] }),
    });
    expect(response.status).toBe(401);
    const setCookie = response.headers.getSetCookie().join("\n");
    expect(setCookie).toContain(`${PORTAL_SESSION_COOKIE}=;`);
    expect(setCookie).toContain(`${PORTAL_CSRF_COOKIE}=;`);
  });

  it("the proxy renders the typed 401 for a request WITHOUT the portal session (the honest early refusal)", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest("http://localhost:3000/api/bff/portal/me", { method: "GET" });
    const response = await portalProxyGet(request, {
      params: Promise.resolve({ path: ["me"] }),
    });
    expect(response.status).toBe(401);
    const payload = JSON.parse(await response.text()) as { error: { code: string } };
    expect(payload.error.code).toBe("PORTAL_SESSION_INVALID");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
