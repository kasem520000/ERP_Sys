import { Controller, Get, Header, Param, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { withTenant } from "../../../infra/db/tenant-context";
import { envelope } from "../../../infra/http/envelope";
import { feedToCsv, parseFeedQuery, readFeed, type FeedResult } from "../application/bi-feed";

/**
 * PHASE-055 (W-90 — T-10, D-14, dated 2026-12-05): THE BI FEED SURFACE
 * — the session twin `GET /api/v1/bi/:entity` (the public twin
 * `/api/public/v1/bi/:entity` rides the SAME handler through the
 * public auth guard; a Power BI / Tableau-style extract client
 * presents a scoped key holding `bi.read` — the feed surface's OWN
 * matrix class, migration 0163).
 *
 * THE DUAL FACE: `$format=json` (the default — the envelope face) or
 * `$format=csv` (the extract face — text/csv, RFC 4180's honest core,
 * the @Res() streaming precedent: bytes not envelope). The subset:
 * `$filter` · `$select` · `$orderby` · `$top` · `$skip` — honestly
 * documented as a subset, never a full OData conformance claim (the
 * parser's own refusal names it).
 *
 * THE NO-WRITE FLOOR (acceptance #7's arm): this controller registers
 * EXACTLY ONE `@Get` — the write verbs are absent from the surface by
 * construction (the registry carries one row; the mirror carries its
 * public twin; every non-GET on the feed plane refuses typed
 * API_KEY_ROUTE_NOT_PUBLIC — the spec proves it at the HTTP level).
 */

function requireSession(request: Request): string {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity.activeTenantId;
}

@Controller("api/v1/bi")
export class BiFeedsController {
  @Get(":entity")
  @RequirePermissions("bi.read")
  @Header("Cache-Control", "no-store")
  async feed(
    @Req() request: Request,
    @Res() response: Response,
    @Param("entity") entity: string,
    @Query() query: Record<string, string>,
  ): Promise<void> {
    const tenantId = requireSession(request);
    const parsed = parseFeedQuery(entity, query);
    const result: FeedResult = await withTenant(tenantId, async () => readFeed(parsed));
    if (parsed.format === "csv") {
      // THE EXTRACT FACE — text/csv, bytes not envelope (the @Res()
      // streaming precedent).
      response.header("Content-Type", "text/csv; charset=utf-8");
      response.header("Content-Disposition", `attachment; filename="bi-${parsed.entity}.csv"`);
      response.status(200).send(feedToCsv(result));
      return;
    }
    response
      .status(200)
      .json(envelope({ entity: result.entity, fields: result.fields, count: result.rows.length, rows: result.rows }));
  }
}
