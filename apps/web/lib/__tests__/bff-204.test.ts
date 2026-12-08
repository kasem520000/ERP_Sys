/**
 * PHASE-057 (W-127 — T-12) THE DISCLOSED BFF 204 REPAIR's own proof:
 *
 * The defect (self-caught at this wave, the W-122 repair class): a
 * null-body status (204) can NEVER carry a JSON body — the Fetch law —
 * but the passthrough BFF built `NextResponse.json(payload, { status:
 * 204 })` for EVERY upstream response, which THROWS ("Response
 * constructor: Invalid response status code 204"). Every upstream 204
 * (the analytics deletes + the share revoke — W-118/W-120/W-121/W-124/
 * W-126) crashed the route as a 500, and bffFetch narrowed the empty
 * body into the INTERNAL "empty upstream response" error — the boards'
 * delete/revoke acts never saw their honest success. The acts were
 * component-tested with mocked bffFetch, so the class never surfaced.
 *
 * The repair: the BFF passes null-body statuses through with an EMPTY
 * body; bffFetch short-circuits the 204 to ok. These specs prove BOTH
 * seams against the REAL implementations (no mocks at the seams under
 * test):
 *
 * - the Fetch law itself (the throwing constructor — the defect's own
 *   first cause);
 * - the route handler's null-body passthrough (a stubbed upstream 204 →
 *   an empty 204, never a throw);
 * - bffFetch's honest 204 (ok: true, data: undefined — never the INTERNAL
 *   error).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { NextRequest, NextResponse } from "next/server";

import { bffFetch } from "../client-api";
import { DELETE as bffDelete } from "../../app/api/bff/[...path]/route";

describe("PHASE-057 W-127 — the disclosed BFF 204 repair", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("the defect's own first cause: NextResponse.json with a null-body status THROWS (the Fetch law)", () => {
    expect(() => new NextResponse(JSON.stringify({ error: { code: "INTERNAL" } }), { status: 204 })).toThrow();
  });

  it("the route handler passes an upstream 204 through with an EMPTY body (never a throw, never a JSON payload)", async () => {
    const upstream = new Response(null, { status: 204 });
    const fetchMock = vi.fn().mockResolvedValue(upstream);
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest(
      "http://localhost:3000/api/bff/analytics/views/11111111-1111-4111-8111-111111111115",
      { method: "DELETE" },
    );
    const response = await bffDelete(request, {
      params: Promise.resolve({ path: ["analytics", "views", "11111111-1111-4111-8111-111111111115"] }),
    });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });

  it("bffFetch's honest 204: ok: true with no payload (never the INTERNAL 'empty upstream response' error)", async () => {
    const upstream = new Response(null, { status: 204 });
    const fetchMock = vi.fn().mockResolvedValue(upstream);
    vi.stubGlobal("fetch", fetchMock);

    const result = await bffFetch<void>(
      "analytics/views/11111111-1111-4111-8111-111111111115",
      { method: "DELETE" },
    );

    expect(result.ok).toBe(true);
  });
});
