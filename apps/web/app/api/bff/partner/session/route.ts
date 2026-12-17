/**
 * PHASE-065 (W-271 — T-04, D-09) — the partner portal's DEDICATED BFF
 * session route (the customer portal's session route's own law,
 * mirrored onto the partner's OWN cookie names — the third plane):
 * POST = the partner login (public, CSRF-exempt — the presented
 * "{salt}.{secret}" credential IS the authentication), DELETE = the
 * partner logout.
 *
 * On login success the httpOnly `erp_partner_session` cookie is issued
 * with a fresh readable `erp_partner_csrf` double-submit token and the
 * RAW session token is stripped from the JSON the browser receives
 * (the browser NEVER holds the partner credential in JS-readable
 * space); logout clears both. The partner cookie pair NEVER
 * intersects the staff `erp_session`/`erp_csrf` pair NOR the customer
 * `erp_portal_session`/`erp_portal_csrf` pair (the cross-plane
 * contamination is structurally impossible — the API returns
 * `sessionToken`, never `token`, and each dedicated proxy forwards
 * only its own cookie).
 */
import { randomUUID } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { isSuccessEnvelope } from "@/lib/api-types";
import {
  applyPartnerCookies,
  badRequest,
  callApi,
  clearPartnerCookies,
  errorPassthrough,
  readJsonBody,
  readRawString,
} from "@/lib/bff";

type PartnerLoginData = {
  sessionToken: string;
  partner: Record<string, unknown>;
};

/** POST /api/bff/partner/session — the partner login (public; the credential is the auth). */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await readJsonBody(request);
  if (body === null) {
    return badRequest("a JSON object body is required");
  }
  const credential = readRawString(body, "credential");
  if (credential === undefined) {
    return badRequest("credential is required");
  }

  const upstream = await callApi("partner/login", {
    method: "POST",
    body: { credential },
    requestId: randomUUID(),
    forwardedFor: request.headers.get("x-forwarded-for"),
  });

  if (
    upstream.status === 200 &&
    isSuccessEnvelope(upstream.json) &&
    typeof (upstream.json.data as PartnerLoginData | null)?.sessionToken === "string"
  ) {
    const data = upstream.json.data as PartnerLoginData;
    // The raw session token NEVER reaches the browser JSON — the
    // httpOnly partner cookie carries it; the payload strips it.
    const stripped = {
      partner: data.partner,
    };
    const response = NextResponse.json(
      { data: stripped, meta: { requestId: randomUUID() } },
      { status: 200 },
    );
    applyPartnerCookies(response, data.sessionToken);
    return response;
  }
  return errorPassthrough(upstream);
}

/** DELETE /api/bff/partner/session — the partner logout (always clears the pair). */
export async function DELETE(): Promise<NextResponse> {
  // The partner session is STATELESS (the 12h HMAC window + the
  // register's own suspension floor — there is no server-side session
  // row to revoke); the logout is the cookie clear.
  const response = NextResponse.json({ data: { revoked: true }, meta: { requestId: randomUUID() } });
  clearPartnerCookies(response);
  return response;
}
