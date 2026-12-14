import { Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from "@nestjs/common";
import type { Request } from "express";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { env } from "../../../config/env";
import { UnauthenticatedError } from "../../identity/api/identity";
import { DigestService } from "../../communication/application/digest-service";
import {
  getRealtimeTicketStore,
  realtimeDigest,
} from "../application/realtime-service";

/**
 * PHASE-062 (W-220 — T-12, D-11): THE REALTIME PLANE'S HTTP SURFACE —
 * two SESSION routes (the self-plane law: the session's own user id,
 * never a body claim — the preferences precedent):
 *
 * - POST /api/v1/ux/realtime/ticket — the browser's ONE-TIME
 *   handshake ticket (60 s, single-use, derived from the caller's own
 *   session — the same session plane as HTTP, never a second auth).
 *   The response's `url` comes from REALTIME_PUBLIC_URL — unset means
 *   the deployment exposes no browser-reachable WS origin and the
 *   client stays on the polling fallback HONESTLY (never a fabricated
 *   URL; the phase doc's own restrictive-proxy law).
 *
 * - GET /api/v1/ux/realtime/digest — the attention-today composition
 *   (PP-13): the caller's unread notifications count + the 041
 *   DigestService's own attention aggregates (the daily digest email
 *   renders the same counts — riding the 041 channel substrate, the
 *   plan's own law).
 *
 * ROUTE_PERMISSIONS: both rows join SESSION_ROUTES (the plan's own
 * disclosure — the WS handshake itself rides the session plane inside
 * the gateway, never a route row; these are the plane's HTTP helpers).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@Controller("api/v1/ux/realtime")
export class RealtimeController {
  constructor(
    @Inject(DigestService) private readonly digestService: DigestService,
  ) {}

  /** The browser's one-time handshake ticket (the same session plane). */
  @Post("ticket")
  @HttpCode(HttpStatus.OK)
  async ticket(@Req() request: Request): Promise<unknown> {
    const identity = requireIdentity(request);
    const tenantId = identity.activeTenantId;
    if (tenantId === null) {
      // No active tenant → no room to join; the client stays polling.
      return envelope({ ticket: null, url: null });
    }
    const issued = getRealtimeTicketStore().issue({
      sessionId: identity.sessionId,
      userId: identity.userId,
      tenantId,
    });
    const url = env.REALTIME_PUBLIC_URL === "" ? null : env.REALTIME_PUBLIC_URL;
    return envelope({
      ticket: issued.ticket,
      url,
      expiresAt: new Date(issued.expiresAt).toISOString(),
    });
  }

  /** The attention-today composition (PP-13 — the 041 substrate). */
  @Get("digest")
  async attentionDigest(@Req() request: Request): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(
      await realtimeDigest(identity.userId, () => this.digestService.attentionCounts()),
    );
  }
}
