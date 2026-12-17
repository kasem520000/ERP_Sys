/**
 * PHASE-065 (W-271 — T-04, CR-35/D-09, dated 2026-12-17): THE PARTNER
 * PORTAL SERVICE — the reseller's own scoped plane (the 060
 * customer-portal precedent EXACTLY, mirrored onto the partner
 * registers): the ONE public pre-session LOGIN (the presented
 * "{salt}.{secret}" credential — W-270's verifyCredential, the typed
 * shape-uniform PartnerLoginError refusal) minting the stateless 12h
 * HMAC session token, then the READ-ONLY views resolving their OWN
 * Bearer plane through the per-request re-read.
 *
 * THE ISOLATION LAW (D-09): the partner session is a SCOPED token
 * plane — NEVER a staff session, NEVER identity-inheritance, NEVER a
 * customer-portal session (its own HMAC domain — "partner-session:",
 * the cross-plane contamination structurally impossible). The token
 * carries ONLY the partner pointer; EVERY later view re-reads the
 * partner row by PK on the platform UoW (partner_accounts is a
 * platform-scoped register — the 0193 law — so the platform UoW IS
 * the plane's own legitimate read path, disclosed here as the binding:
 * the 060 portal needed a definer probe because its register is a
 * TENANT table resolved pre-GUC; the partner register needs no tenant
 * resolution at all) and enforces the ACTIVE floor — a suspended or
 * retired partner's live session dies at its NEXT request (the
 * register IS the revocation list, the portal's own floor).
 *
 * THE READS (all read-only — NO write route exists on the partner
 * plane by law; the writes live on the console plane):
 * - `me` — the partner's own identity tuple (name, code, contact
 *   email, margin %, brand — never the credential hash);
 * - `tenantsBoard` — THE CONSENT-GATED BOARD: the 0241 definer
 *   projection erp.growth_partner_portal_tenants (name/plan/stage/
 *   health ONLY — the consent join INSIDE the function is the
 *   acceptance-#3 floor) + THE UNCONSENTED COUNT (a single number of
 *   links whose consent_granted_at IS NULL — the partner sees THAT
 *   there are N unconsented tenants without ANY data about them, the
 *   honest reseller UX);
 * - `statements` — the partner's own commission statements (the
 *   store's listStatements; statements are STATEMENTS, never payouts —
 *   CR-29 held).
 */
import { Inject, Injectable } from "@nestjs/common";

import { childLogger } from "../../../infra/observability/logger";
import * as store from "../infrastructure/growth.store";
import { PartnerSessionInvalidError } from "../domain/growth-errors";
import {
  acceptedPartnerSessionSecrets,
  partnerSessionSecret,
  signPartnerSession,
  verifyPartnerSession,
} from "../domain/partner-session";
import { PartnerService } from "./partner-service";

const log = childLogger({ module: "growth-partner-portal" });

/** The partner plane's resolved session (the scoped plane's whole
 * identity tuple — re-read per request, never carried by the token). */
export interface PartnerSession {
  partnerId: string;
  code: string;
  name: string;
  contactName: string | null;
  contactEmail: string;
  marginPercent: string;
  status: store.PartnerStatus;
  brand: store.PartnerBrand | null;
}

/** The login's stripped payload (the raw session token rides the
 * envelope to the BFF, which strips it into the httpOnly cookie — the
 * 060 portal BFF law). */
export interface PartnerLoginResult {
  sessionToken: string;
  partner: {
    id: string;
    code: string;
    name: string;
    contactName: string | null;
    contactEmail: string;
    marginPercent: string;
    status: store.PartnerStatus;
    brand: store.PartnerBrand | null;
  };
}

/** The me view's wire (the identity tuple). */
export type PartnerMeView = PartnerLoginResult["partner"];

/** The tenants board's wire: the consented rows + the unconsented
 * count (a NUMBER ONLY — no names, no stages, no bands for the
 * unconsented side, by construction). */
export interface PartnerTenantsBoard {
  tenants: store.PartnerPortalTenantRow[];
  unconsentedCount: number;
}

@Injectable()
export class PartnerPortalService {
  constructor(
    @Inject(PartnerService) private readonly partners: PartnerService,
  ) {}

  /**
   * THE LOGIN (the ONE public pre-session route): the presented
   * "{salt}.{secret}" credential resolves through W-270's
   * verifyCredential (the shape-uniform typed refusal — malformed,
   * unknown, and suspended/retired render the IDENTICAL
   * PartnerLoginError, no oracle), then the stateless 12h session
   * token mints over the partner's OWN row (its own HMAC domain).
   */
  async login(input: { credential: string }): Promise<PartnerLoginResult> {
    // verifyCredential throws the typed PartnerLoginError on every
    // failure class — the uniform refusal (never re-wrapped: the
    // caller renders the same shape for every floor).
    const partner = await this.partners.verifyCredential(input.credential.trim());
    const sessionToken = signPartnerSession(
      partner.id,
      (Date.now() / 1000) | 0,
      partnerSessionSecret(),
    );
    log.info({ partner: partner.id }, "partner portal login");
    return {
      sessionToken,
      partner: {
        id: partner.id,
        code: partner.code,
        name: partner.name,
        contactName: partner.contactName,
        contactEmail: partner.contactEmail,
        marginPercent: partner.marginPercent,
        status: partner.status,
        brand: partner.brand,
      },
    };
  }

  /**
   * THE SESSION RESOLUTION (every partner route's first act): verify
   * the HMAC + the 12h window, then re-read the partner row by PK —
   * the suspended/retired floor: a suspended partner's live session
   * dies at its NEXT request (the register IS the revocation list;
   * the token carries none). Missing, malformed, tampered, expired,
   * and post-issuance-suspended render the IDENTICAL typed refusal
   * (no oracle).
   */
  async resolveSession(sessionToken: string): Promise<PartnerSession> {
    const verdict = verifyPartnerSession(
      sessionToken,
      (Date.now() / 1000) | 0,
      acceptedPartnerSessionSecrets(),
    );
    if (!verdict.ok) {
      // Shape-uniform: the same typed rejection for every failure
      // class (the SCIM bearer class, the 060 portal twin).
      throw new PartnerSessionInvalidError();
    }
    const partner = await store.findPartnerById(verdict.partnerId);
    if (partner === undefined || partner.status !== "ACTIVE") {
      // Suspended (or retired, or deleted) since issuance — the same
      // shape (no oracle).
      throw new PartnerSessionInvalidError();
    }
    return {
      partnerId: partner.id,
      code: partner.code,
      name: partner.name,
      contactName: partner.contactName,
      contactEmail: partner.contactEmail,
      marginPercent: partner.marginPercent,
      status: partner.status,
      brand: partner.brand,
    };
  }

  /** THE ME VIEW — the partner's own identity tuple (read-only). */
  async me(session: PartnerSession): Promise<PartnerMeView> {
    return {
      id: session.partnerId,
      code: session.code,
      name: session.name,
      contactName: session.contactName,
      contactEmail: session.contactEmail,
      marginPercent: session.marginPercent,
      status: session.status,
      brand: session.brand,
    };
  }

  /**
   * THE CONSENT-GATED BOARD (the acceptance #3 read-side floor): the
   * 0241 definer projection's consented rows (name/plan/stage/health
   * ONLY — the consent join lives INSIDE the function) + the
   * unconsented count (a number, nothing else).
   */
  async tenantsBoard(session: PartnerSession): Promise<PartnerTenantsBoard> {
    const [tenants, unconsentedCount] = await Promise.all([
      store.readPartnerPortalTenants(session.partnerId),
      store.countPartnerUnconsentedLinks(session.partnerId),
    ]);
    return { tenants, unconsentedCount };
  }

  /** THE STATEMENTS VIEW — the partner's own commission statements
   * (read-only; statements are statements, never payouts — CR-29). */
  async statements(
    session: PartnerSession,
  ): Promise<store.PartnerCommissionStatementRow[]> {
    return store.listStatements(session.partnerId);
  }
}
