import { Controller, Get, HttpCode, HttpStatus, Query, Req } from "@nestjs/common";
import type { Request } from "express";

import { envelope } from "../../../infra/http/envelope";
import { RateLimiter, systemClock } from "../../identity/api/identity";
import { TrustChangelogService } from "../application/trust-changelog-service";

/**
 * PHASE-065 (W-278 — T-11, D-17/D-18 — dated 2026-12-18): THE PUBLIC
 * CHANGELOG FEED — the anonymous read over the platform tenant's own
 * published 062 changelog_entries rows (the pricing/status/kb public
 * page pattern: public, bilingual, NO session):
 *
 * - `GET /api/v1/public/changelog?limit=50` → the published entries
 *   newest-first (the 0246 SECURITY DEFINER projection — PUBLISHED rows
 *   only: a DRAFT or UNPUBLISHED entry NEVER renders; another tenant's
 *   rows are structurally invisible; the limit clamped 1–100 at the
 *   seam and re-clamped IN-FUNCTION — the honest double floor).
 *
 * PUBLIC_ROUTES 35 → 36 (this controller's ONE row — the D-17 five's
 * first landing; the registry-declared surface, the dated block in
 * route-permissions.ts). Rate-limited per-IP (the kb-list precedent's
 * own window).
 */
const FEED_LIMITER = new RateLimiter(systemClock, 60, 60 * 1000);

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

@Controller("api/v1/public")
export class PublicChangelogController {
  constructor(private readonly trust: TrustChangelogService) {}

  /** The published bilingual entries newest-first. */
  @Get("changelog")
  @HttpCode(HttpStatus.OK)
  async feed(
    @Req() request: Request,
    @Query("limit") limit: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    FEED_LIMITER.consume(`public-changelog:${clientIp(request)}`);
    return envelope(await this.trust.feed(limit));
  }
}
