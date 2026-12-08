import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

import { setIdentity } from "../context/session-context";
import { ScimTokenService } from "../../modules/identity/application/scim-token-service";
import {
  ScimTenantRefusedError,
  ScimTokenRequiredError,
} from "../../modules/identity/domain/scim-errors";

/**
 * PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08): THE SCIM AUTH
 * MIDDLEWARE — the `/scim/v2` plane's OWN bearer guard (D-05/D-20: the
 * 055 public-api middleware's class, NOT PUBLIC_ROUTES — the presented
 * token IS the credential):
 *
 * 1. THE TOKEN PRESENTATION: `Authorization: Bearer erp_scim_…` — the
 *    SCIM plane's only form (RFC 7644 §2's own bearer discipline).
 * 2. THE RESOLUTION: the exact-hash projection (0189) resolves the row
 *    with its tenant state; the revoked/expired/unknown floors refuse
 *    typed (the service's own faces).
 * 3. THE TENANT FLOORS: the suspended tenant + the expired sandbox refuse
 *    typed (the same floors the session plane enforces).
 * 4. THE SYNTHETIC SCIM PRINCIPAL (the 055 key-principal class): the SAME
 *    SessionContext shape with the principalKind marker + the resolved
 *    tenant — the services open the tenant scope from the principal
 *    (RLS preserved; one tenant's token can never reach another's data).
 * 5. THE LAST-USED AUDIT STAMP: the throttled touch rides the resolution
 *    (the token's own audit axis — the provisioning plane's credential
 *    trail).
 */
@Injectable()
export class ScimAuthMiddleware implements NestMiddleware {
  constructor(@Inject(ScimTokenService) private readonly tokens: ScimTokenService) {}

  async use(request: Request, _response: Response, next: NextFunction): Promise<void> {
    const url = request.originalUrl.split("?")[0] ?? request.originalUrl;
    if (!url.startsWith("/scim/v2/")) {
      return next();
    }
    const authorization = request.header("authorization");
    if (authorization === undefined || !authorization.startsWith("Bearer erp_scim_")) {
      throw new ScimTokenRequiredError();
    }
    const raw = authorization.slice("Bearer ".length);
    // THE TENANT FLOORS (the middleware's own law — the service owns ONLY
    // the credential's faces: revoked/expired/unknown): a SUSPENDED tenant
    // and an expired sandbox window refuse typed (the same floors the
    // session plane enforces, at the bearer plane).
    const resolved = await this.tokens.resolveActive(raw);
    if (resolved.tenantStatus !== "ACTIVE") {
      throw new ScimTenantRefusedError("the tenant is suspended");
    }
    if (resolved.sandboxExpired) {
      throw new ScimTenantRefusedError("the sandbox window has expired");
    }
    setIdentity(request, {
      sessionId: `scim-token:${resolved.tokenId}`,
      userId: resolved.tokenId,
      principalKind: "api_key",
      user: {
        email: `scim-token@${resolved.tokenId.slice(0, 8)}.invalid`,
        fullName: `SCIM Token ${resolved.name}`,
        locale: "en",
        status: "ACTIVE",
      },
      activeTenantId: resolved.tenantId,
      activeTenant: {
        tenantId: resolved.tenantId,
        tenantName: "",
        tenantNameAr: null,
        membershipId: resolved.tokenId,
        roleId: "",
        roleKey: "scim_token",
        roleName: "SCIM Token",
        roleNameAr: null,
        branchScope: null,
        membershipStatus: "ACTIVE",
        tenantStatus: resolved.tenantStatus,
        tenantKind: resolved.tenantKind,
        sandboxExpired: resolved.sandboxExpired,
      },
      permissions: new Set(["identity.scim"]),
      memberships: undefined,
      entitlements: undefined,
    });
    next();
  }
}
