/* eslint-disable erp-ui/no-raw-design-values -- the brand-shape fixtures (service-layer payload values, never rendered design tokens; the tenant-branding-service.spec precedent). */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  signPartnerSession,
  verifyPartnerSession,
} from "../domain/partner-session";
import {
  PartnerLoginError,
  PartnerSessionInvalidError,
} from "../domain/growth-errors";
import { PartnerService } from "../application/partner-service";
import { PartnerPortalService } from "../application/partner-portal-service";
import { resolvePublicSummary } from "../../ux/application/tenant-branding-service";

/**
 * PHASE-065 (W-271 — T-04) · `partner-portal-service.spec` — THE
 * PARTNER PORTAL's unit battery (the partner-service.spec precedent
 * verbatim: the store plane faked, the portal service constructed
 * bare over a REAL PartnerService — the login's verifyCredential path
 * is the production path, not a stub):
 *
 * - (i) THE LOGIN: the credential verify (malformed, unknown, and
 *   SUSPENDED/RETIRED render the IDENTICAL typed refusal — no oracle)
 *   + the minted 12h session token's shape + its OWN HMAC domain
 *   (a partner token never verifies as a customer-portal session);
 * - (ii) THE RE-READ RESOLUTION: the token resolves ONLY through the
 *   fresh partner row — a suspended/retired/missing partner's live
 *   session dies at the NEXT request (the register IS the revocation
 *   list); the malformed/expired shapes render the same refusal;
 * - (iii) THE TENANTS BOARD: the 0241 projection call + the
 *   unconsented count composition;
 * - (iv) THE STATEMENTS READ: the store's listStatements filtered by
 *   the session's own partner id;
 * - (v) THE WHITE-LABEL FALLBACK RESOLUTION (D-10's three-way): the
 *   tenant's own branding ALWAYS wins / the partner fallback when
 *   none + the plan allows / nothing when the plan forbids or no
 *   partner brand exists.
 */

vi.mock("../infrastructure/growth.store", () => ({
  listPartners: vi.fn(),
  findPartnerById: vi.fn(),
  findPartnerByCode: vi.fn(),
  findPartnerByLoginHash: vi.fn(),
  insertPartner: vi.fn(),
  updatePartner: vi.fn(),
  listPartnerLinks: vi.fn(),
  findLinkByPair: vi.fn(),
  insertLink: vi.fn(),
  updateLinkConsent: vi.fn(),
  findStatementByPeriod: vi.fn(),
  listStatements: vi.fn(),
  upsertDraftStatement: vi.fn(),
  markStatementFinal: vi.fn(),
  readPartnerRevenueFold: vi.fn(),
  readPartnerPortalTenants: vi.fn(),
  countPartnerUnconsentedLinks: vi.fn(),
}));

import * as store from "../infrastructure/growth.store";

const findPartnerByIdMock = vi.mocked(store.findPartnerById);
const findPartnerByLoginHashMock = vi.mocked(store.findPartnerByLoginHash);
const readPartnerPortalTenantsMock = vi.mocked(store.readPartnerPortalTenants);
const countPartnerUnconsentedLinksMock = vi.mocked(store.countPartnerUnconsentedLinks);
const listStatementsMock = vi.mocked(store.listStatements);

const PARTNER_ID = "66271000-0000-4000-8000-0000000000a1";
const CREDENTIAL = `${"0".repeat(32)}.${"A".repeat(43)}`;

function partnerRow(
  overrides?: Partial<store.PartnerAccountRow>,
): store.PartnerAccountRow {
  return {
    id: PARTNER_ID,
    code: "RESELL271",
    name: "W-271 Reseller",
    contactName: "The Reseller Contact",
    contactEmail: "reseller@w271.test",
    marginPercent: "12.50",
    status: "ACTIVE",
    loginSecretHash: "b".repeat(64),
    brand: { primaryColor: "#345C31", logoUrl: null, tagline: "Growth together" },
    createdAt: "2026-12-17T00:00:00.000Z",
    updatedAt: "2026-12-17T00:00:00.000Z",
    ...overrides,
  };
}

function portal(): PartnerPortalService {
  return new PartnerPortalService(new PartnerService());
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-065 W-271 (i) — the login (the credential verify + the token shape)", () => {
  it("the ACTIVE partner's credential logs in: the 12h session token's own shape v1.{uuid}.{unix}.{hmac}", async () => {
    findPartnerByLoginHashMock.mockResolvedValue(partnerRow());
    const result = await portal().login({ credential: CREDENTIAL });
    // The token's documented shape (the portal scheme's partner twin).
    expect(result.sessionToken).toMatch(
      /^v1\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.\d+\.[0-9a-f]{64}$/,
    );
    expect(result.sessionToken.startsWith(`v1.${PARTNER_ID}.`)).toBe(true);
    expect(result.partner.id).toBe(PARTNER_ID);
    expect(result.partner.code).toBe("RESELL271");
    expect(result.partner.marginPercent).toBe("12.50");
    expect(result.partner.brand?.primaryColor).toBe("#345C31");
  });

  it("SHAPE-UNIFORM: malformed, unknown, SUSPENDED, and RETIRED render the IDENTICAL typed refusal (no oracle)", async () => {
    // Malformed — never reaches the store.
    await expect(portal().login({ credential: "no-dot-shape" })).rejects.toBeInstanceOf(
      PartnerLoginError,
    );
    expect(findPartnerByLoginHashMock).not.toHaveBeenCalled();

    // Unknown hash.
    findPartnerByLoginHashMock.mockResolvedValue(undefined);
    await expect(portal().login({ credential: CREDENTIAL })).rejects.toBeInstanceOf(
      PartnerLoginError,
    );

    // Suspended.
    findPartnerByLoginHashMock.mockResolvedValue(partnerRow({ status: "SUSPENDED" }));
    await expect(portal().login({ credential: CREDENTIAL })).rejects.toBeInstanceOf(
      PartnerLoginError,
    );

    // Retired.
    findPartnerByLoginHashMock.mockResolvedValue(partnerRow({ status: "RETIRED" }));
    await expect(portal().login({ credential: CREDENTIAL })).rejects.toBeInstanceOf(
      PartnerLoginError,
    );
  });

  it("the token carries its OWN HMAC domain — a partner session never verifies as a customer-portal session (and vice versa)", async () => {
    findPartnerByLoginHashMock.mockResolvedValue(partnerRow());
    const { sessionToken } = await portal().login({ credential: CREDENTIAL });
    // The partner token through the PORTAL verifier: refused.
    const { verifyPortalSession } = await import("../../sales/domain/portal-session");
    expect(verifyPortalSession(sessionToken, (Date.now() / 1000) | 0).ok).toBe(false);
    // And the partner verifier refuses a portal-shaped token.
    expect(verifyPartnerSession("v1.not-a-uuid.1.deadbeef", (Date.now() / 1000) | 0).ok).toBe(false);
  });
});

describe("PHASE-065 W-271 (ii) — the re-read resolution (the live-session death)", () => {
  it("the token resolves through the FRESH partner row — the identity tuple re-read per request", async () => {
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findPartnerByLoginHashMock.mockResolvedValue(partnerRow());
    const { sessionToken } = await portal().login({ credential: CREDENTIAL });
    const session = await portal().resolveSession(sessionToken);
    expect(session.partnerId).toBe(PARTNER_ID);
    expect(session.code).toBe("RESELL271");
    expect(session.brand?.tagline).toBe("Growth together");
    // The re-read is the store's by-PK probe — the register IS the
    // revocation list.
    expect(findPartnerByIdMock).toHaveBeenCalledWith(PARTNER_ID);
  });

  it("a SUSPENDED partner's live session dies at the NEXT request (the portal's own floor)", async () => {
    findPartnerByIdMock.mockResolvedValue(partnerRow({ status: "SUSPENDED" }));
    const token = signPartnerSession(PARTNER_ID, (Date.now() / 1000) | 0, "local-dev-partner-portal-session-secret");
    await expect(portal().resolveSession(token)).rejects.toBeInstanceOf(
      PartnerSessionInvalidError,
    );
  });

  it("a RETIRED or MISSING partner row renders the SAME typed refusal (no oracle)", async () => {
    findPartnerByIdMock.mockResolvedValue(partnerRow({ status: "RETIRED" }));
    const token = signPartnerSession(PARTNER_ID, (Date.now() / 1000) | 0, "local-dev-partner-portal-session-secret");
    await expect(portal().resolveSession(token)).rejects.toBeInstanceOf(
      PartnerSessionInvalidError,
    );

    findPartnerByIdMock.mockResolvedValue(undefined);
    await expect(portal().resolveSession(token)).rejects.toBeInstanceOf(
      PartnerSessionInvalidError,
    );
  });

  it("missing, malformed, and STALE tokens render the IDENTICAL typed refusal", async () => {
    const service = portal();
    await expect(service.resolveSession("")).rejects.toBeInstanceOf(PartnerSessionInvalidError);
    await expect(service.resolveSession("garbage")).rejects.toBeInstanceOf(
      PartnerSessionInvalidError,
    );
    // A token issued 13h ago — beyond the 12h window — is stale.
    const stale = signPartnerSession(
      PARTNER_ID,
      ((Date.now() / 1000) | 0) - 13 * 60 * 60,
      "local-dev-partner-portal-session-secret",
    );
    await expect(service.resolveSession(stale)).rejects.toBeInstanceOf(
      PartnerSessionInvalidError,
    );
  });
});

describe("PHASE-065 W-271 (iii) — the tenants board (the projection call + the unconsented count)", () => {
  it("the board composes the 0241 projection's consented rows + the unconsented COUNT", async () => {
    readPartnerPortalTenantsMock.mockResolvedValue([
      {
        tenantName: "Tenant A (test)",
        planKey: "business",
        lifecycleStage: "ACTIVE",
        healthBand: "HEALTHY",
        consentGrantedAt: "2026-12-17T00:00:00.000Z",
      },
    ]);
    countPartnerUnconsentedLinksMock.mockResolvedValue(2);
    const session = {
      partnerId: PARTNER_ID,
      code: "RESELL271",
      name: "W-271 Reseller",
      contactName: null,
      contactEmail: "reseller@w271.test",
      marginPercent: "12.50",
      status: "ACTIVE" as const,
      brand: null,
    };
    const board = await portal().tenantsBoard(session);
    // The projection call rides the partner's own id.
    expect(readPartnerPortalTenantsMock).toHaveBeenCalledWith(PARTNER_ID);
    expect(countPartnerUnconsentedLinksMock).toHaveBeenCalledWith(PARTNER_ID);
    expect(board.tenants).toHaveLength(1);
    expect(board.tenants[0]!.tenantName).toBe("Tenant A (test)");
    // The count is a NUMBER ONLY — no tenant data rides it.
    expect(board.unconsentedCount).toBe(2);
    expect(JSON.stringify(board.unconsentedCount)).toBe("2");
  });
});

describe("PHASE-065 W-271 (iv) — the statements read", () => {
  it("the partner's own statements list — filtered by the session's partner id (read-only)", async () => {
    listStatementsMock.mockResolvedValue([
      {
        id: "66271000-0000-4000-8000-0000000000s1",
        partnerId: PARTNER_ID,
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
        attributedRevenue: "500.0000",
        marginPercent: "12.50",
        commissionAmount: "62.5000",
        currencyCode: "SAR",
        status: "DRAFT",
        computedAt: "2026-12-17T00:00:00.000Z",
        computedBy: "w271-spec-operator",
        createdAt: "2026-12-17T00:00:00.000Z",
        updatedAt: "2026-12-17T00:00:00.000Z",
      },
    ]);
    const session = {
      partnerId: PARTNER_ID,
      code: "RESELL271",
      name: "W-271 Reseller",
      contactName: null,
      contactEmail: "reseller@w271.test",
      marginPercent: "12.50",
      status: "ACTIVE" as const,
      brand: null,
    };
    const statements = await portal().statements(session);
    expect(listStatementsMock).toHaveBeenCalledWith(PARTNER_ID);
    expect(statements).toHaveLength(1);
    expect(statements[0]!.commissionAmount).toBe("62.5000");
  });
});

describe("PHASE-065 W-271 (v) — the white-label fallback resolution (D-10's three-way)", () => {
  const own = {
    logoStorageKey: null,
    accentPrimary: "#1A7F37",
    accentSecondary: null,
    tagline: "Tenant own tagline",
  };
  const partnerBrand = {
    primaryColor: "#345C31",
    logoUrl: "https://brand.example/logo.png",
    tagline: "Partner tagline",
  };

  it("THE TENANT'S OWN BRANDING ALWAYS WINS (the fallback never overrides a tenant choice)", () => {
    const summary = resolvePublicSummary({ own, partnerBrand, planAllows: false });
    expect(summary).not.toBeNull();
    expect(summary!.source).toBe("tenant");
    expect(summary!.accentPrimary).toBe("#1A7F37");
    expect(summary!.tagline).toBe("Tenant own tagline");
  });

  it("THE PARTNER FALLBACK when no own branding + the plan allows (the additive source marker)", () => {
    const summary = resolvePublicSummary({ own: null, partnerBrand, planAllows: true });
    expect(summary).not.toBeNull();
    expect(summary!.source).toBe("partner");
    // The partner's brand mapped onto the SAME 062 slots.
    expect(summary!.accentPrimary).toBe("#345C31");
    expect(summary!.logoStorageKey).toBe("https://brand.example/logo.png");
    expect(summary!.tagline).toBe("Partner tagline");
    expect(summary!.enabled).toBe(true);
  });

  it("NOTHING when the plan forbids — even with a partner brand present", () => {
    expect(resolvePublicSummary({ own: null, partnerBrand, planAllows: false })).toBeNull();
  });

  it("NOTHING when no partner brand exists (the default brand renders — the 062 behavior)", () => {
    expect(resolvePublicSummary({ own: null, partnerBrand: null, planAllows: true })).toBeNull();
  });

  it("an unknown tenant (null materials) renders the honest null (no existence oracle)", () => {
    expect(resolvePublicSummary(null)).toBeNull();
  });
});
