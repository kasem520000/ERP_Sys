import { Controller, Get, Param, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { withTenant } from "../../../infra/db/tenant-context";
import * as store from "../infrastructure/webhook.store";
import {
  StreamEndpointNotFoundError,
  StreamEndpointRequiredError,
  StreamEntityUnknownError,
} from "../domain/api-platform-errors";

/**
 * PHASE-055 (W-89 — T-09, D-13, dated 2026-12-05): THE CDC CHANGE
 * STREAMS — the delivery ledger's own replay endpoint, the session twin
 * `GET /api/v1/streams/:entity` (the public twin
 * `/api/public/v1/streams/:entity` rides the SAME handler through the
 * public auth guard — the subscriber replays with an API key holding
 * the `api.deliveries.view` scope, the delivery ledger's own read
 * class).
 *
 * THE REPLAY SOURCE (0157's own design): an ENDPOINT's own per-entity
 * sequence — the per-endpoint monotonic `seq` assigned gap-free at the
 * delivery row's creation (the W-88 endpoint-row lock + the uq
 * backstop). The `endpoint` query parameter names the subscriber's own
 * endpoint (the console/recipe's own configuration); the `cursor` is
 * the last-seen per-endpoint seq (default 0 — from the start); the
 * events after the cursor ride in seq order — **no gaps and no
 * duplicates by construction** (acceptance #8's arm).
 *
 * THE WHITELIST (D-13's own three — the iPaaS recipe set): `invoice` ·
 * `payment` · `partner` — the CDC entity events' own axes. The
 * workflow.* topics never ride the streams (they are the bus feed, not
 * the CDC export — the entityType axis filters them out structurally).
 *
 * EVENT-CARRIED STATE EXPORT ONLY — never bidirectional sync (the
 * phase doc's own boundary): the response carries the payload exactly
 * as the ledger stored it; the consumer reconciles by the entity id.
 */

/** D-13's three-entity whitelist (the stored entityType axis). */
const STREAM_ENTITIES = new Set(["invoice", "payment", "partner"]);

const querySchema = z.object({
  // Optional at the zod layer ONLY so the typed refusal (the stable
  // code) names the requirement — the generic zod shape never ships.
  endpoint: z.string().uuid().optional(),
  cursor: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** The active-tenant-narrowed session (the module twins' own floor). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/streams")
export class StreamsController {
  @Get(":entity")
  @RequirePermissions("api.deliveries.view")
  async replay(
    @Req() request: Request,
    @Param("entity") entity: string,
    @Query() query: Record<string, string>,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    if (!STREAM_ENTITIES.has(entity)) {
      throw new StreamEntityUnknownError(entity);
    }
    const input = querySchema.parse(query);
    if (input.endpoint === undefined) {
      throw new StreamEndpointRequiredError();
    }
    // The narrowed value (TS control-flow narrowing never crosses the
    // closure boundary — extracted before the UoW).
    const endpoint = input.endpoint;
    return envelope(
      await withTenant(identity.activeTenantId, async () => {
        // THE A7 FLOOR — unknown == foreign (RLS renders both
        // invisible; the message never distinguishes).
        if ((await store.streamEndpointExists(endpoint)) === false) {
          throw new StreamEndpointNotFoundError(endpoint);
        }
        const events = await store.listStreamEvents(endpoint, entity, input.cursor, input.limit);
        return {
          entity,
          endpoint,
          cursor: input.cursor,
          // THE NEXT CURSOR — the last event's own seq (the consumer
          // resumes exactly here; an exhausted stream returns the same
          // cursor with no events).
          nextCursor: events.at(-1)?.seq ?? input.cursor,
          hasMore: events.length === input.limit,
          events,
        };
      }),
    );
  }
}
