import { Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { RateLimiter, systemClock } from "../../identity/api/identity";
import { KbService } from "../application/kb-service";

/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-12/D-01 — the acceptance #5's
 * KB arm; dated 2026-12-10): THE PUBLIC KNOWLEDGE BASE — the bilingual
 * published read (the pricing-page pattern: public, bilingual, NO
 * session; the 0199 definer projections — PUBLISHED rows only, a DRAFT
 * or ARCHIVED article NEVER renders; unknown slugs render the identical
 * empty result — no existence oracle):
 *
 * - `GET /api/v1/public/support/kb` → the published articles list.
 * - `GET /api/v1/public/support/kb/:slug` → one article (the view
 *   counter rides the read — the KB's own designed axis, the 0193
 *   comment's law).
 * - `POST /api/v1/public/support/kb/:slug/helpful` → the reader's own
 *   helpful vote (rate-limited per-IP; the unknown slug renders the
 *   identical no-op — A7 parity).
 *
 * PUBLIC_ROUTES 26 → 30 (this controller's three rows join the support
 * portal's — the same increment, the registry-declared surface).
 */
const LIST_LIMITER = new RateLimiter(systemClock, 60, 60 * 1000);
const HELPFUL_LIMITER = new RateLimiter(systemClock, 10, 60 * 60 * 1000);

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

const slugParamSchema = z.object({ slug: z.string().min(1).max(120) });

@Controller("api/v1/public")
export class PublicKbController {
  constructor(private readonly kb: KbService) {}

  /** The published bilingual articles list (the review ladder's public face). */
  @Get("support/kb")
  @HttpCode(HttpStatus.OK)
  async list(@Req() request: Request): Promise<{ data: unknown; meta: { requestId: string } }> {
    LIST_LIMITER.consume(`kb-list:${clientIp(request)}`);
    return envelope(await this.kb.publicArticles());
  }

  /** One published article (the view counter — the designed axis). */
  @Get("support/kb/:slug")
  @HttpCode(HttpStatus.OK)
  async article(@Param() params: unknown): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { slug } = slugParamSchema.parse(params);
    const article = await this.kb.publicArticle(slug);
    if (article === null) {
      // The A7 parity: the unknown/draft/archived slug renders the identical empty.
      return envelope(null);
    }
    return envelope(article);
  }

  /** The reader's own helpful vote (rate-limited; the A7 no-op parity). */
  @Post("support/kb/:slug/helpful")
  @HttpCode(HttpStatus.OK)
  async helpful(@Req() request: Request, @Param() params: unknown): Promise<{ data: unknown; meta: { requestId: string } }> {
    HELPFUL_LIMITER.consume(`kb-helpful:${clientIp(request)}`);
    const { slug } = slugParamSchema.parse(params);
    await this.kb.markHelpful(slug);
    return envelope({ ok: true });
  }
}
