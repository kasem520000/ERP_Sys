import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { ScimTokenService } from "../application/scim-token-service";
import type { ScimTokenRow } from "../infrastructure/scim.store";

/**
 * PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08): THE SCIM TOKEN
 * CONSOLE — the `/settings/scim` screen's own session-plane family (the
 * W-147 web plane's backend; the 055 api-keys console's class verbatim):
 *
 * - GET  /api/v1/identity/federation/scim/tokens — the register read (the
 *   hashed-at-rest discipline: NEVER the raw material — `tokenPrefix` is
 *   the only display fragment, plus the rotation lineage, the expiry, the
 *   throttled last-used stamp, and the revoked terminal);
 * - POST /api/v1/identity/federation/scim/tokens — the issuance (the raw
 *   token returns EXACTLY ONCE — `erp_scim_` + 256 bits base64url; the
 *   ONLY stored form is its SHA-256 hash);
 * - POST /api/v1/identity/federation/scim/tokens/:id/rotate — the
 *   rotation pair (the successor issued + the old token revoked with
 *   rotated_from linked, one transaction — the plaintext shown once);
 * - POST /api/v1/identity/federation/scim/tokens/:id/revoke — the honest
 *   terminal (the row survives as frozen evidence; every later
 *   resolution refuses typed).
 *
 * Every route is permission-guarded (`identity.scim` — the 0187-seeded
 * key, matrix §3.34) and feature-gated (`identity.enterprise_sso` — the
 * entitlement plane, business/enterprise per 0187 §2). The raw token
 * NEVER appears in logs (the log-scrub law — the 055 discipline). This
 * register has NO delete. ROUTE_PERMISSIONS 1,481 → 1,485.
 */

const issueSchema = z.object({
  name: z.string().min(1).max(120),
  expiresAt: z
    .string()
    .datetime()
    .refine((value) => Date.parse(value) > Date.now(), "the expiry must be in the future")
    .nullish(),
});

function sessionOf(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

function renderToken(row: ScimTokenRow): Record<string, unknown> {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.tokenPrefix,
    rotatedFrom: row.rotatedFrom,
    expiresAt: row.expiresAt,
    lastUsedAt: row.lastUsedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}

@Controller("api/v1/identity/federation/scim/tokens")
export class ScimTokensController {
  constructor(@Inject(ScimTokenService) private readonly tokens: ScimTokenService) {}

  /** GET /api/v1/identity/federation/scim/tokens — the register read (the
   * hashed-at-rest discipline: never the raw material). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.scim")
  async list(@Req() request: Request) {
    const session = sessionOf(request);
    const tenantId = session.activeTenantId ?? "";
    const rows = await this.tokens.list(tenantId);
    return envelope({ tokens: rows.map(renderToken) });
  }

  /** POST /api/v1/identity/federation/scim/tokens — the issuance (the raw
   * token returns EXACTLY ONCE; the stored form is the SHA-256 hash). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.scim")
  async issue(@Req() request: Request, @Body() body: unknown) {
    const session = sessionOf(request);
    const tenantId = session.activeTenantId ?? "";
    const input = issueSchema.parse(body);
    const issued = await this.tokens.issue(session.userId, tenantId, {
      name: input.name,
      expiresAt: input.expiresAt ?? null,
    });
    return envelope({ token: renderToken(issued.row), rawToken: issued.rawToken });
  }

  /** POST /api/v1/identity/federation/scim/tokens/:id/rotate — the
   * rotation pair (the successor + the old token revoked, one
   * transaction; the plaintext shown once). */
  @Post(":id/rotate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.scim")
  async rotate(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const session = sessionOf(request);
    const tenantId = session.activeTenantId ?? "";
    const input = issueSchema.parse(body);
    const rotated = await this.tokens.rotate(session.userId, tenantId, id, {
      name: input.name,
      expiresAt: input.expiresAt ?? null,
    });
    return envelope({ token: renderToken(rotated.row), rawToken: rotated.rawToken });
  }

  /** POST /api/v1/identity/federation/scim/tokens/:id/revoke — the honest
   * terminal (frozen evidence; every later resolution refuses typed). */
  @Post(":id/revoke")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.scim")
  async revoke(@Req() request: Request, @Param("id") id: string) {
    const session = sessionOf(request);
    const tenantId = session.activeTenantId ?? "";
    await this.tokens.revoke(session.userId, tenantId, id);
    return envelope({ revoked: true });
  }
}
