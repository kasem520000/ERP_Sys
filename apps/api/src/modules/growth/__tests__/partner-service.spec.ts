import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  PARTNER_CODE_LENGTH,
  PARTNER_STATEMENT_CURRENCY_FALLBACK,
} from "../application/growth-config";
import {
  computeCommissionAmount,
  generatePartnerCodeValue,
  hashPresentedCredential,
  mintPartnerCredential,
  normalizeMarginPercent,
  PARTNER_CODE_SHAPE,
  PartnerService,
} from "../application/partner-service";
import {
  PartnerCodeConflictError,
  PartnerCodeInvalidError,
  PartnerConsentInvalidError,
  PartnerLinkNotFoundError,
  PartnerLoginError,
  PartnerMarginInvalidError,
  PartnerNotFoundError,
  PartnerStatusInvalidError,
  StatementFinalizedError,
  StatementNotFoundError,
} from "../domain/growth-errors";

/**
 * PHASE-065 (W-270 — T-03) · `partner-service.spec` — THE PARTNER
 * PROGRAM's unit battery (the unit law: no DB, no Nest container — the
 * referral-service.spec precedent verbatim: the store plane faked, the
 * service constructed bare):
 *
 * - (i) THE CODE: the generated shape ^[A-Z0-9]{4,20}$ over the
 *   unambiguous alphabet + the bounded collision retry + the explicit
 *   code's typed floors (shape + conflict);
 * - (ii) THE ONE-TIME CREDENTIAL MINT (the 060 portal pattern): the
 *   "{salt}.{secret}" pair returns ONCE; the row stores ONLY the
 *   sha256 digest — the hash NEVER contains the raw, and the probe
 *   round-trips the minted digest;
 * - (iii) THE MARGIN FLOOR: the 0..100 band + the two-decimals scale,
 *   normalized to the canonical string;
 * - (iv) THE STATEMENT MATH (the 0236 tie CHECK's own arithmetic):
 *   commission = round(revenue × margin / 100, 4) — three cases incl.
 *   both rounding directions + the empty-window currency fallback;
 * - (v) THE STATEMENT LADDER: DRAFT on compute + the FINAL seal — a
 *   FINAL statement NEVER recomputes, never re-finalizes;
 * - (vi) THE CONSENT SHAPE (the review-pair law): the granted-by
 *   identity + the closed scope vocabulary + the attribution-first
 *   order;
 * - (vii) THE ATTRIBUTION IDEMPOTENCE: the uq pair returns the
 *   existing row; the consent lands on a consent-less existing link
 *   through the SAME act; a consented row returns verbatim.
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
}));

import * as store from "../infrastructure/growth.store";

const findPartnerByIdMock = vi.mocked(store.findPartnerById);
const findPartnerByCodeMock = vi.mocked(store.findPartnerByCode);
const findPartnerByLoginHashMock = vi.mocked(store.findPartnerByLoginHash);
const insertPartnerMock = vi.mocked(store.insertPartner);
const updatePartnerMock = vi.mocked(store.updatePartner);
const findLinkByPairMock = vi.mocked(store.findLinkByPair);
const insertLinkMock = vi.mocked(store.insertLink);
const updateLinkConsentMock = vi.mocked(store.updateLinkConsent);
const findStatementByPeriodMock = vi.mocked(store.findStatementByPeriod);
const upsertDraftStatementMock = vi.mocked(store.upsertDraftStatement);
const markStatementFinalMock = vi.mocked(store.markStatementFinal);
const readPartnerRevenueFoldMock = vi.mocked(store.readPartnerRevenueFold);

const PARTNER_ID = "66270000-0000-4000-8000-0000000000aa";
const TENANT_A = "11111111-1111-1111-1111-111111111111";
const TENANT_B = "22222222-2222-2222-2222-222222222222";

function partnerRow(
  overrides?: Partial<store.PartnerAccountRow>,
): store.PartnerAccountRow {
  return {
    id: PARTNER_ID,
    code: "RESELL01",
    name: "Reseller One",
    contactName: "Contact One",
    contactEmail: "reseller@partner.test",
    marginPercent: "15.00",
    status: "ACTIVE",
    // PHASE-065 (W-271 — 0242's brand column on the row shape; the W-270
    // factory extends in the same increment).
    brand: null,
    loginSecretHash: "a".repeat(64),
    createdAt: "2026-12-17T00:00:00.000Z",
    updatedAt: "2026-12-17T00:00:00.000Z",
    ...overrides,
  };
}

function linkRow(
  overrides?: Partial<store.PartnerTenantLinkRow>,
): store.PartnerTenantLinkRow {
  return {
    id: "66270000-0000-4000-8000-0000000000b1",
    partnerId: PARTNER_ID,
    tenantId: TENANT_A,
    attributedAt: "2026-12-17T00:00:00.000Z",
    consentGrantedAt: null,
    consentGrantedBy: null,
    consentScope: null,
    ...overrides,
  };
}

describe("PHASE-065 W-270 (i) — the partner code", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("every sampled code matches ^[A-Z0-9]{4,20}$ with the unambiguous alphabet (no 0/O/1/I)", () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generatePartnerCodeValue();
      expect(code).toMatch(PARTNER_CODE_SHAPE);
      expect(code).toHaveLength(PARTNER_CODE_LENGTH);
      expect(code).not.toMatch(/[01OI]/);
    }
  });

  it("an explicit code is shape-checked and conflict-checked (both typed)", async () => {
    const service = new PartnerService();
    await expect(
      service.createPartner({
        code: "bad code!",
        name: "Reseller",
        contactEmail: "r@p.test",
        marginPercent: 15,
      }),
    ).rejects.toBeInstanceOf(PartnerCodeInvalidError);
    expect(findPartnerByCodeMock).not.toHaveBeenCalled();

    findPartnerByCodeMock.mockResolvedValueOnce(partnerRow());
    await expect(
      service.createPartner({
        code: "TAKEN001",
        name: "Reseller",
        contactEmail: "r@p.test",
        marginPercent: 15,
      }),
    ).rejects.toBeInstanceOf(PartnerCodeConflictError);
    expect(insertPartnerMock).not.toHaveBeenCalled();
  });

  it("the generated path regenerates past a taken candidate; the bounded attempts surface an honest exhaustion", async () => {
    const service = new PartnerService();
    findPartnerByCodeMock
      .mockResolvedValueOnce(partnerRow()) // the first candidate is taken
      .mockResolvedValueOnce(undefined); // the second is free
    insertPartnerMock.mockResolvedValue(partnerRow({ code: "FREE270A" }));
    const created = await service.createPartner({
      name: "Reseller",
      contactEmail: "r@p.test",
      marginPercent: 15,
    });
    expect(created.account.code).toBe("FREE270A");
    expect(findPartnerByCodeMock).toHaveBeenCalledTimes(2);

    // The bounded exhaustion: every candidate taken (the ONCE queue
    // only — a persistent implementation would leak across the file's
    // describes, the clearAllMocks-only discipline).
    vi.clearAllMocks();
    for (let i = 0; i < 5; i += 1) {
      findPartnerByCodeMock.mockResolvedValueOnce(partnerRow());
    }
    await expect(
      service.createPartner({
        name: "Reseller",
        contactEmail: "r@p.test",
        marginPercent: 15,
      }),
    ).rejects.toThrow(/exhausted its bounded attempts/);
    expect(findPartnerByCodeMock).toHaveBeenCalledTimes(5);
    expect(insertPartnerMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-270 (ii) — THE ONE-TIME CREDENTIAL MINT", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("the raw \"{salt}.{secret}\" returns ONCE; the row stores ONLY the sha256 digest — the hash never contains the raw", async () => {
    const service = new PartnerService();
    insertPartnerMock.mockImplementation(async (input) =>
      partnerRow({
        code: input.code,
        loginSecretHash: input.loginSecretHash,
        marginPercent: input.marginPercent,
      }),
    );
    const created = await service.createPartner({
      name: "Reseller One",
      contactEmail: "reseller@partner.test",
      marginPercent: 15,
    });
    // The response's credential is the "{salt}.{secret}" pair.
    const [salt, secret] = created.credential.split(".");
    expect(salt).toMatch(/^[0-9a-f]{32}$/);
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // The stored side is the sha256 digest — 64 hex chars, NEVER the
    // raw credential, never containing any part of the secret.
    const stored = insertPartnerMock.mock.calls[0]![0].loginSecretHash;
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
    expect(stored).not.toBe(created.credential);
    expect(stored).not.toContain(secret);
    expect(created.account.loginSecretHash).toBe(stored);
  });

  it("the minted digest round-trips the probe (verifyCredential resolves the ACTIVE partner)", async () => {
    const service = new PartnerService();
    insertPartnerMock.mockImplementation(async (input) =>
      partnerRow({ loginSecretHash: input.loginSecretHash }),
    );
    const created = await service.createPartner({
      name: "Reseller One",
      contactEmail: "reseller@partner.test",
      marginPercent: 15,
    });
    const stored = insertPartnerMock.mock.calls[0]![0].loginSecretHash;
    findPartnerByLoginHashMock.mockResolvedValueOnce(
      partnerRow({ loginSecretHash: stored }),
    );
    const resolved = await service.verifyCredential(created.credential);
    expect(resolved.id).toBe(PARTNER_ID);
    expect(findPartnerByLoginHashMock).toHaveBeenCalledWith(stored);
  });

  it("the pure mint + probe arms: the digest never leaks the secret; a malformed shape never reaches the lookup", () => {
    for (let i = 0; i < 20; i += 1) {
      const minted = mintPartnerCredential();
      expect(minted.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(minted.hash).not.toContain(minted.secret);
      expect(minted.hash).not.toContain(minted.salt);
      expect(hashPresentedCredential(`${minted.salt}.${minted.secret}`)).toBe(
        minted.hash,
      );
    }
    expect(hashPresentedCredential("no-separator")).toBeNull();
    expect(hashPresentedCredential("zz-not-hex-32.secret")).toBeNull();
    expect(hashPresentedCredential(`${"a".repeat(32)}.short`)).toBeNull();
  });

  it("SHAPE-UNIFORM refusals: malformed, unknown, retired, suspended — the IDENTICAL typed PartnerLoginError", async () => {
    const service = new PartnerService();
    // malformed: the probe is never reached.
    await expect(service.verifyCredential("garbage")).rejects.toBeInstanceOf(
      PartnerLoginError,
    );
    expect(findPartnerByLoginHashMock).not.toHaveBeenCalled();
    // unknown digest.
    findPartnerByLoginHashMock.mockResolvedValueOnce(undefined);
    await expect(
      service.verifyCredential(`${"0".repeat(32)}.${"A".repeat(43)}`),
    ).rejects.toBeInstanceOf(PartnerLoginError);
    // a RETIRED partner's portal NEVER logs in (W-271's floor).
    findPartnerByLoginHashMock.mockResolvedValueOnce(partnerRow({ status: "RETIRED" }));
    await expect(
      service.verifyCredential(`${"0".repeat(32)}.${"A".repeat(43)}`),
    ).rejects.toBeInstanceOf(PartnerLoginError);
    // a SUSPENDED partner's plane refuses too (the 060 class).
    findPartnerByLoginHashMock.mockResolvedValueOnce(partnerRow({ status: "SUSPENDED" }));
    await expect(
      service.verifyCredential(`${"0".repeat(32)}.${"A".repeat(43)}`),
    ).rejects.toBeInstanceOf(PartnerLoginError);
  });
});

describe("PHASE-065 W-270 (iii) — the margin floor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes the canonical two-decimal string inside the 0..100 band", () => {
    expect(normalizeMarginPercent(15)).toBe("15.00");
    expect(normalizeMarginPercent(12.5)).toBe("12.50");
    expect(normalizeMarginPercent("15")).toBe("15.00");
    expect(normalizeMarginPercent("7.25")).toBe("7.25");
    expect(normalizeMarginPercent(0)).toBe("0.00");
    expect(normalizeMarginPercent(100)).toBe("100.00");
  });

  it("refuses the band + scale + finiteness violations typed", () => {
    for (const bad of [-1, 100.01, -0.01, 12.505, "15.001", "abc"]) {
      expect(() => normalizeMarginPercent(bad)).toThrow(PartnerMarginInvalidError);
    }
  });

  it("the create act carries the normalized margin to the insert", async () => {
    const service = new PartnerService();
    insertPartnerMock.mockResolvedValue(partnerRow());
    await service.createPartner({
      name: "Reseller",
      contactEmail: "r@p.test",
      marginPercent: 12.5,
    });
    expect(insertPartnerMock.mock.calls[0]![0].marginPercent).toBe("12.50");
  });
});

describe("PHASE-065 W-270 (iv) — THE STATEMENT MATH (the 0236 tie)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("commission = round(revenue × margin / 100, 4) — three cases incl. both rounding directions", () => {
    // exact product.
    expect(computeCommissionAmount("500.0000", "15.00")).toBe("75.0000");
    // rounds UP at the 5th decimal: 999.9999 × 10% = 99.99999 → 100.0000.
    expect(computeCommissionAmount("999.9999", "10.00")).toBe("100.0000");
    // rounds DOWN: 100.0001 × 12.5% = 12.50000125 → 12.5000.
    expect(computeCommissionAmount("100.0001", "12.50")).toBe("12.5000");
  });

  it("the compute act carries the fold + the partner's own margin to the DRAFT upsert", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow({ marginPercent: "15.00" }));
    findStatementByPeriodMock.mockResolvedValue(undefined);
    readPartnerRevenueFoldMock.mockResolvedValue({
      attributedRevenue: "500.0000",
      tenantCount: "2",
      currency: "SAR",
    });
    upsertDraftStatementMock.mockImplementation(async (input) => ({
      id: "66270000-0000-4000-8000-0000000000c1",
      partnerId: input.partnerId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      attributedRevenue: input.attributedRevenue,
      marginPercent: input.marginPercent,
      commissionAmount: input.commissionAmount,
      currencyCode: input.currencyCode,
      status: "DRAFT",
      computedAt: "2026-12-17T00:00:00.000Z",
      computedBy: input.computedBy,
      createdAt: "2026-12-17T00:00:00.000Z",
      updatedAt: "2026-12-17T00:00:00.000Z",
    }));
    const statement = await service.computeStatement({
      partnerId: PARTNER_ID,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      computedBy: "operator-1",
    });
    expect(statement.status).toBe("DRAFT");
    expect(upsertDraftStatementMock).toHaveBeenCalledWith({
      partnerId: PARTNER_ID,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      attributedRevenue: "500.0000",
      marginPercent: "15.00",
      commissionAmount: "75.0000",
      currencyCode: "SAR",
      computedBy: "operator-1",
    });
  });

  it("THE EMPTY-WINDOW FALLBACK: a zero-revenue fold carries the disclosed PLACEHOLDER currency", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findStatementByPeriodMock.mockResolvedValue(undefined);
    readPartnerRevenueFoldMock.mockResolvedValue({
      attributedRevenue: "0.0000",
      tenantCount: "0",
      currency: null,
    });
    upsertDraftStatementMock.mockResolvedValue({
      id: "66270000-0000-4000-8000-0000000000c2",
      partnerId: PARTNER_ID,
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      attributedRevenue: "0.0000",
      marginPercent: "15.00",
      commissionAmount: "0.0000",
      currencyCode: PARTNER_STATEMENT_CURRENCY_FALLBACK,
      status: "DRAFT",
      computedAt: null,
      computedBy: null,
      createdAt: "2026-12-17T00:00:00.000Z",
      updatedAt: "2026-12-17T00:00:00.000Z",
    });
    await service.computeStatement({
      partnerId: PARTNER_ID,
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
    });
    expect(upsertDraftStatementMock.mock.calls[0]![0].currencyCode).toBe(
      PARTNER_STATEMENT_CURRENCY_FALLBACK,
    );
    expect(upsertDraftStatementMock.mock.calls[0]![0].commissionAmount).toBe("0.0000");
  });
});

describe("PHASE-065 W-270 (v) — THE STATEMENT LADDER (the CR-29 seal)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("DRAFT on compute → FINAL on the finalize act", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    const draft = {
      id: "66270000-0000-4000-8000-0000000000c1",
      partnerId: PARTNER_ID,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      attributedRevenue: "500.0000",
      marginPercent: "15.00",
      commissionAmount: "75.0000",
      currencyCode: "SAR",
      status: "DRAFT" as const,
      computedAt: "2026-12-17T00:00:00.000Z",
      computedBy: "operator-1",
      createdAt: "2026-12-17T00:00:00.000Z",
      updatedAt: "2026-12-17T00:00:00.000Z",
    };
    findStatementByPeriodMock.mockResolvedValueOnce(draft);
    markStatementFinalMock.mockResolvedValueOnce({ ...draft, status: "FINAL" });
    const finalized = await service.finalizeStatement({
      partnerId: PARTNER_ID,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
    });
    expect(finalized.status).toBe("FINAL");
    expect(markStatementFinalMock).toHaveBeenCalledWith(draft.id);
  });

  it("a FINAL statement NEVER recomputes (the typed refusal — never a silent recompute)", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findStatementByPeriodMock.mockResolvedValue({
      id: "66270000-0000-4000-8000-0000000000c1",
      partnerId: PARTNER_ID,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      attributedRevenue: "500.0000",
      marginPercent: "15.00",
      commissionAmount: "75.0000",
      currencyCode: "SAR",
      status: "FINAL",
      computedAt: "2026-12-17T00:00:00.000Z",
      computedBy: "operator-1",
      createdAt: "2026-12-17T00:00:00.000Z",
      updatedAt: "2026-12-17T00:00:00.000Z",
    });
    await expect(
      service.computeStatement({
        partnerId: PARTNER_ID,
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
      }),
    ).rejects.toBeInstanceOf(StatementFinalizedError);
    expect(readPartnerRevenueFoldMock).not.toHaveBeenCalled();
    expect(upsertDraftStatementMock).not.toHaveBeenCalled();
  });

  it("a FINAL statement never re-finalizes; a missing statement is the honest not-found", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findStatementByPeriodMock.mockResolvedValueOnce({
      id: "66270000-0000-4000-8000-0000000000c1",
      partnerId: PARTNER_ID,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      attributedRevenue: "500.0000",
      marginPercent: "15.00",
      commissionAmount: "75.0000",
      currencyCode: "SAR",
      status: "FINAL",
      computedAt: "2026-12-17T00:00:00.000Z",
      computedBy: "operator-1",
      createdAt: "2026-12-17T00:00:00.000Z",
      updatedAt: "2026-12-17T00:00:00.000Z",
    });
    await expect(
      service.finalizeStatement({
        partnerId: PARTNER_ID,
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
      }),
    ).rejects.toBeInstanceOf(StatementFinalizedError);

    findStatementByPeriodMock.mockResolvedValueOnce(undefined);
    await expect(
      service.finalizeStatement({
        partnerId: PARTNER_ID,
        periodStart: "2027-01-01",
        periodEnd: "2027-01-31",
      }),
    ).rejects.toBeInstanceOf(StatementNotFoundError);
  });

  it("the raced seal (the upsert's WHERE guard skipped) surfaces the typed refusal, never a recompute", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    // The pre-check sees a DRAFT; a concurrent finalize seals it between
    // the pre-check and the upsert (the guard skips → undefined).
    findStatementByPeriodMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({
        id: "66270000-0000-4000-8000-0000000000c1",
        partnerId: PARTNER_ID,
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
        attributedRevenue: "500.0000",
        marginPercent: "15.00",
        commissionAmount: "75.0000",
        currencyCode: "SAR",
        status: "FINAL",
        computedAt: "2026-12-17T00:00:00.000Z",
        computedBy: "operator-1",
        createdAt: "2026-12-17T00:00:00.000Z",
        updatedAt: "2026-12-17T00:00:00.000Z",
      });
    readPartnerRevenueFoldMock.mockResolvedValue({
      attributedRevenue: "500.0000",
      tenantCount: "2",
      currency: "SAR",
    });
    upsertDraftStatementMock.mockResolvedValueOnce(undefined);
    await expect(
      service.computeStatement({
        partnerId: PARTNER_ID,
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
      }),
    ).rejects.toBeInstanceOf(StatementFinalizedError);
  });
});

describe("PHASE-065 W-270 (vi) — THE CONSENT SHAPE (the review-pair law)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("recordConsent lands the granted-by identity + the closed scope together on the EXISTING link", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findLinkByPairMock.mockResolvedValueOnce(linkRow());
    updateLinkConsentMock.mockResolvedValueOnce(
      linkRow({
        consentGrantedAt: "2026-12-17T00:00:00.000Z",
        consentGrantedBy: "operator-1",
        consentScope: "STATUS_ONLY",
      }),
    );
    const row = await service.recordConsent({
      partnerId: PARTNER_ID,
      tenantId: TENANT_A,
      grantedBy: "operator-1",
      scope: "STATUS_ONLY",
    });
    expect(row.consentGrantedBy).toBe("operator-1");
    expect(row.consentScope).toBe("STATUS_ONLY");
    // granted_at lands in the SAME statement as granted_by (the
    // review-pair CHECK's store-side floor — the DB spec re-proves the
    // pair at the SQL level).
    expect(updateLinkConsentMock).toHaveBeenCalledWith(
      "66270000-0000-4000-8000-0000000000b1",
      "operator-1",
      "STATUS_ONLY",
    );
  });

  it("the attribution-first order: consent on a missing link is the typed not-found", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findLinkByPairMock.mockResolvedValue(undefined);
    await expect(
      service.recordConsent({
        partnerId: PARTNER_ID,
        tenantId: TENANT_A,
        grantedBy: "operator-1",
        scope: "STATUS_ONLY",
      }),
    ).rejects.toBeInstanceOf(PartnerLinkNotFoundError);
    expect(updateLinkConsentMock).not.toHaveBeenCalled();
  });

  it("the input floor: an empty granted-by + an out-of-vocabulary scope refuse typed", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    await expect(
      service.attributeTenant({
        partnerId: PARTNER_ID,
        tenantId: TENANT_A,
        consent: { grantedBy: "   ", scope: "STATUS_ONLY" },
      }),
    ).rejects.toBeInstanceOf(PartnerConsentInvalidError);
    expect(insertLinkMock).not.toHaveBeenCalled();
    expect(updateLinkConsentMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-270 (vii) — THE ATTRIBUTION IDEMPOTENCE (the uq pair)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("the second call for the same pair returns the EXISTING row — never a second link", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findLinkByPairMock.mockResolvedValueOnce(linkRow());
    const outcome = await service.attributeTenant({
      partnerId: PARTNER_ID,
      tenantId: TENANT_A,
    });
    expect(outcome.created).toBe(false);
    expect(outcome.row.id).toBe("66270000-0000-4000-8000-0000000000b1");
    expect(insertLinkMock).not.toHaveBeenCalled();
  });

  it("a consent carried on a consent-less existing link lands through the SAME act", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findLinkByPairMock.mockResolvedValueOnce(linkRow());
    updateLinkConsentMock.mockResolvedValueOnce(
      linkRow({
        consentGrantedAt: "2026-12-17T00:00:00.000Z",
        consentGrantedBy: "operator-1",
        consentScope: "STATUS_ONLY",
      }),
    );
    const outcome = await service.attributeTenant({
      partnerId: PARTNER_ID,
      tenantId: TENANT_A,
      consent: { grantedBy: "operator-1", scope: "STATUS_ONLY" },
    });
    expect(outcome.created).toBe(false);
    expect(outcome.consentRecorded).toBe(true);
    expect(insertLinkMock).not.toHaveBeenCalled();
    expect(updateLinkConsentMock).toHaveBeenCalledWith(
      "66270000-0000-4000-8000-0000000000b1",
      "operator-1",
      "STATUS_ONLY",
    );
  });

  it("an already-consented link returns VERBATIM (the re-record act is recordConsent)", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findLinkByPairMock.mockResolvedValueOnce(
      linkRow({
        consentGrantedAt: "2026-12-16T00:00:00.000Z",
        consentGrantedBy: "operator-0",
        consentScope: "STATUS_ONLY",
      }),
    );
    const outcome = await service.attributeTenant({
      partnerId: PARTNER_ID,
      tenantId: TENANT_A,
      consent: { grantedBy: "operator-1", scope: "STATUS_ONLY" },
    });
    expect(outcome.created).toBe(false);
    expect(outcome.consentRecorded).toBe(false);
    expect(outcome.row.consentGrantedBy).toBe("operator-0");
    expect(updateLinkConsentMock).not.toHaveBeenCalled();
  });

  it("the fresh attribution carries the consent columns WITH the link (the single-act shape)", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow());
    findLinkByPairMock.mockResolvedValueOnce(undefined);
    insertLinkMock.mockImplementation(async (input) =>
      linkRow({
        tenantId: input.tenantId,
        consentGrantedAt: "2026-12-17T00:00:00.000Z",
        consentGrantedBy: input.consentGrantedBy,
        consentScope: input.consentScope,
      }),
    );
    const outcome = await service.attributeTenant({
      partnerId: PARTNER_ID,
      tenantId: TENANT_B,
      consent: { grantedBy: "operator-1", scope: "STATUS_ONLY" },
    });
    expect(outcome.created).toBe(true);
    expect(outcome.consentRecorded).toBe(true);
    expect(outcome.row.consentScope).toBe("STATUS_ONLY");
    expect(insertLinkMock).toHaveBeenCalledWith({
      partnerId: PARTNER_ID,
      tenantId: TENANT_B,
      // The review-pair law: granted_at + granted_by land together.
      consentGrantedAt: expect.any(String),
      consentGrantedBy: "operator-1",
      consentScope: "STATUS_ONLY",
    });
  });

  it("the partner not-found anchor (every partner-scoped act)", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(undefined);
    await expect(
      service.attributeTenant({ partnerId: PARTNER_ID, tenantId: TENANT_A }),
    ).rejects.toBeInstanceOf(PartnerNotFoundError);
    await expect(
      service.computeStatement({
        partnerId: PARTNER_ID,
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
      }),
    ).rejects.toBeInstanceOf(PartnerNotFoundError);
    expect(insertLinkMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-270 — the status ladder (the update act)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ACTIVE → SUSPENDED and either → RETIRED are legal; RETIRED is terminal", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValueOnce(partnerRow({ status: "ACTIVE" }));
    updatePartnerMock.mockResolvedValueOnce(partnerRow({ status: "RETIRED" }));
    const retired = await service.updatePartner(PARTNER_ID, { status: "RETIRED" });
    expect(retired.status).toBe("RETIRED");

    // RETIRED is terminal — BOTH moves refuse typed (the persistent
    // mock: every read resolves the retired row).
    findPartnerByIdMock.mockResolvedValue(partnerRow({ status: "RETIRED" }));
    await expect(service.updatePartner(PARTNER_ID, { status: "ACTIVE" })).rejects.toBeInstanceOf(
      PartnerStatusInvalidError,
    );
    await expect(
      service.updatePartner(PARTNER_ID, { status: "SUSPENDED" }),
    ).rejects.toBeInstanceOf(PartnerStatusInvalidError);
    expect(updatePartnerMock).toHaveBeenCalledTimes(1);
  });

  it("a same-status PATCH is the idempotent no-op; the margin patch re-validates", async () => {
    const service = new PartnerService();
    findPartnerByIdMock.mockResolvedValue(partnerRow({ status: "ACTIVE" }));
    updatePartnerMock.mockResolvedValue(partnerRow());
    await service.updatePartner(PARTNER_ID, { status: "ACTIVE" });
    expect(updatePartnerMock).toHaveBeenCalledWith(PARTNER_ID, {
      marginPercent: undefined,
      status: "ACTIVE",
      contactName: undefined,
      contactEmail: undefined,
    });
    await expect(service.updatePartner(PARTNER_ID, { marginPercent: 15.001 })).rejects.toBeInstanceOf(
      PartnerMarginInvalidError,
    );
    await service.updatePartner(PARTNER_ID, { marginPercent: 20 });
    expect(updatePartnerMock.mock.calls[1]![1].marginPercent).toBe("20.00");
  });
});
