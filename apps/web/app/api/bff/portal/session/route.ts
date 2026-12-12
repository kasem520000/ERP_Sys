/**
 * PHASE-060 (W-186 — T-13, D-14) — the customer portal's DEDICATED BFF
 * session route (the staff session route's own law, mirrored onto the
 * portal's OWN cookie names — the isolation law): POST = the portal
 * login (public, CSRF-exempt — the presented "{salt}.{secret}" credential
 * IS the authentication), DELETE = the portal logout.
 *
 * On login success the httpOnly `erp_portal_session` cookie is issued
 * with a fresh readable `erp_portal_csrf` double-submit token and the
 * RAW session token is stripped from the JSON the browser receives
 * (the browser NEVER holds the portal credential in JS-readable space);
 * logout clears both. The portal cookie pair NEVER intersects the staff
 * `erp_session`/`erp_csrf` pair — the generic BFF's `hasToken` strip
 * only ever touches the staff cookie (the API returns `sessionToken`,
 * never `token`, on the portal login — the cross-plane contamination is
 * structurally impossible).
 */
import { randomUUID } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { isSuccessEnvelope } from "@/lib/api-types";
import {
  applyPortalCookies,
  badRequest,
  callApi,
  clearPortalCookies,
  errorPassthrough,
  readJsonBody,
  readRawString,
} from "@/lib/bff";

type PortalLoginData = {
  sessionToken: string;
  account: Record<string, unknown>;
  partner: Record<string, unknown>;
};

/** POST /api/bff/portal/session — the portal login (public; the credential is the auth). */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await readJsonBody(request);
  if (body === null) {
    return badRequest("a JSON object body is required");
  }
  const credential = readRawString(body, "credential");
  if (credential === undefined) {
    return badRequest("credential is required");
  }

  const upstream = await callApi("portal/login", {
    method: "POST",
    body: { credential },
    requestId: randomUUID(),
    forwardedFor: request.headers.get("x-forwarded-for"),
  });

  if (
    upstream.status === 200 &&
    isSuccessEnvelope(upstream.json) &&
    typeof (upstream.json.data as PortalLoginData | null)?.sessionToken === "string"
  ) {
    const data = upstream.json.data as PortalLoginData;
    // The raw session token NEVER reaches the browser JSON — the httpOnly
    // portal cookie carries it; the payload strips it.
    const stripped = {
      account: data.account,
      partner: data.partner,
    };
    const response = NextResponse.json(
      { data: stripped, meta: { requestId: randomUUID() } },
      { status: 200 },
    );
    applyPortalCookies(response, data.sessionToken);
    return response;
  }
  return errorPassthrough(upstream);
}

/** DELETE /api/bff/portal/session — the portal logout (always clears the pair). */
export async function DELETE(): Promise<NextResponse> {
  // The portal session is STATELESS (the 12h HMAC window + the register's
  // own suspension floor — there is no server-side session row to
  // revoke); the logout is the cookie clear.
  const response = NextResponse.json({ data: { revoked: true }, meta: { requestId: randomUUID() } });
  clearPortalCookies(response);
  return response;
}
