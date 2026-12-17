import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Patch, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { envelope } from "../../../infra/http/envelope";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { TrustChangelogService } from "../application/trust-changelog-service";

/**
 * PHASE-065 (W-278 — T-11, D-18 — dated 2026-12-18): THE TRUST CHANGELOG
 * AUTHORING CONSOLE — the platform plane's authoring acts over the 062
 * changelog_entries register (the kb authoring console pattern verbatim:
 * @PlatformScope + the 0239-seeded platform.trust.manage key — matrix
 * §3.41's platform-staff law; the web face rides the platform trust
 * console at /platform/trust, the W-277 row's own extension seat):
 *
 * - `GET  /api/v1/platform/trust/changelog` — the authoring board (the
 *   platform tenant's own entries, every state, newest created-first);
 * - `POST /api/v1/platform/trust/changelog` — THE CREATE ACT (one DRAFT
 *   — the TRIM-AWARE bilingual pair, both locales required, a blank is
 *   not a body; the entry_version the 0224 shape);
 * - `PATCH /api/v1/platform/trust/changelog/:id` — THE TRANSITION ACT
 *   (PUBLISH stamps published_at; UNPUBLISH NULLs it — the 0224
 *   published-shape CHECK's own law). Every act audited on the
 *   platform ledger (platform.trust.changelog.*).
 *
 * ROUTE_PERMISSIONS 1,812 → 1,815 (+3: this console's family, the dated
 * block — the platform.trust.manage key was seeded at 0239, the
 * zero-drift law held).
 */
const createSchema = z.object({
  entryVersion: z.string().min(1).max(40),
  title: z.object({ ar: z.string().max(200), en: z.string().max(200) }),
  body: z.object({ ar: z.string().max(5000), en: z.string().max(5000) }),
  note: z.string().max(500).optional(),
});

const transitionSchema = z.object({
  action: z.enum(["PUBLISH", "UNPUBLISH"]),
});

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@Controller("api/v1/platform/trust")
@PlatformScope()
export class TrustChangelogConsoleController {
  constructor(
    @Inject(TrustChangelogService) private readonly trust: TrustChangelogService,
  ) {}

  /** The authoring board: the platform tenant's entries, every state. */
  @Get("changelog")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.trust.manage")
  async board(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.trust.board());
  }

  /** THE CREATE ACT: one DRAFT (the bilingual pair by construction). */
  @Post("changelog")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.trust.manage")
  async create(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(await this.trust.create(identity.userId, input));
  }

  /** THE TRANSITION ACT: the publish/unpublish ladder. */
  @Patch("changelog/:id")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.trust.manage")
  async transition(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(params);
    const { action } = transitionSchema.parse(body);
    return envelope(await this.trust.setPublished(identity.userId, id, action === "PUBLISH"));
  }
}
