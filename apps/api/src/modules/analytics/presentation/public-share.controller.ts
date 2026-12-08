/**
 * PHASE-057 (W-126 — T-11, CR-27; D-11 — the acceptance #7 public
 * resolve): THE PUBLIC SHARE RESOLUTION — the anonymous reader's GET:
 * the presented token IS the credential (the invitation-token /
 * hosted-checkout pattern — the reader holds no session and no key). The
 * service hashes the token, resolves it through the 0181 pre-GUC
 * SECURITY DEFINER projection (one presented token resolves to exactly
 * one row), applies the floors (revoked/expired/unknown/malformed → the
 * IDENTICAL 404 — no existence oracle, A7 parity), and renders the
 * definition's READ-ONLY snapshot under the share's own tenant (RLS)
 * with the FROZEN params. NO share ever mutates anything (read-only by
 * construction).
 *
 * The route is PUBLIC (PUBLIC_ROUTES 18 → 19 — the registry-declared
 * surface, never an implicit exemption).
 */
import { Controller, Get, Inject, Param } from "@nestjs/common";

import { envelope } from "../../../infra/http/envelope";
import { ShareService } from "../application/share-service";

@Controller("/api/v1/public/analytics/shares")
export class PublicShareController {
  constructor(@Inject(ShareService) private readonly shares: ShareService) {}

  @Get(":token")
  async resolve(@Param("token") token: string) {
    // THE ONE FLOOR (never a second shape check at the controller — the
    // service's own malformed/unknown/revoked/expired classes ALL render
    // the identical 404 through the standing error filter; the shape
    // floor lives with the service, one place, never duplicated).
    return envelope(await this.shares.resolveSharedSnapshot(token));
  }
}
