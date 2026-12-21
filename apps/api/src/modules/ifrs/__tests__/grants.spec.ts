import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  GrantsService,
  GOV_GRANT_CODE_SHAPE,
  GRANT_RECOGNITION_METHODS,
  computeGrantReleaseSchedule,
  grantAddMonthsClamped,
  grantAmountFloor,
  grantConditionsFloor,
  grantEvidenceFloor,
  grantMethodFloor,
  grantVestingFloor,
} from "../application/grants-service";
import {
  GrantAmountInvalidError,
  GrantAssetLinkInvalidError,
  GrantAssetLinkRequiredError,
  GrantCodeConflictError,
  GrantCodeInvalidError,
  GrantConditionsInvalidError,
  GrantCurrencyUnsupportedError,
  GrantEvidenceRequiredError,
  GrantForfeitureFlipsRecognitionError,
  GrantInputInvalidError,
  GrantMethodInvalidError,
  GrantNotFoundError,
  GrantReleaseCompleteError,
  GrantReleaseSeqInvalidError,
  GrantStatusInvalidError,
  GrantVestingInvalidError,
} from "../domain/ifrs-errors";
import type { GovernmentGrantRow } from "../infrastructure/grants.store";

/**
 * PHASE-066 (W-288 — T-03, CR-42, L2-02/IAS 20) · `grants.spec` — THE
 * GOVERNMENT-GRANTS SERVICE's unit battery (the unit law: no DB, no
 * Nest container — the related-party.spec + islamic-finance.spec
 * precedents: the store plane + the base-currency reader faked, the
 * service constructed direct with the audit + posting mocks):
 *
 * - (i) THE METHOD ELECTION (the per-grant recognition-method
 *   vocabulary + the vesting-span law: a DEFERRED_INCOME grant carries
 *   its span, the DEDUCTION_FROM_ASSET election carries none — never a
 *   silently-ignored field);
 * - (ii) THE SCHEDULE COMPUTATION (the D-06 SCHEDULE CONTRACT: the
 *   straight-line monthly rows, the Decimal-exact remainder-on-the-last
 *   split — Σ rows = the amount EXACTLY, the month-anniversary due
 *   dates with day clamping, the contiguous period windows);
 * - (iii) THE D-05 EVIDENCE LAW (absent/blank evidence refuses typed
 *   with ZERO writes — no grant without its cited source);
 * - (iv) THE AUTHORING ACT (the valid shape lands DRAFT with created_by
 *   = the author + the audit row; the code conflict/shape, the amount
 *   floor, the conditions jsonb shape floors);
 * - (v) THE RECOGNITION ACT (BOTH methods' journal shapes through the
 *   engine seam: DEFERRED_INCOME the grant as the deferred-income
 *   liability; DEDUCTION_FROM_ASSET the netting at the asset link — the
 *   asset-link law + the base-currency law + the ladder refusal);
 * - (vi) THE RELEASE LADDER (the manual schedule step: the
 *   next-pending derivation, the explicit seq's idempotent key, the
 *   fully-released refusal, the DEDUCTION + DRAFT refusals, the seq
 *   floor, the journal shape — DR deferred / CR income at the row's
 *   own amount);
 * - (vii) THE FORFEITURE FLIP (BR-111: the DRAFT grant's flip is the
 *   typed zero-residue refusal; the ACTIVE grant's flip posts the
 *   posted pattern's TOTAL reversal — the clawback + the remainder vs
 *   the receivable at the full amount; the DEDUCTION netting restored;
 *   the terminal never re-enters);
 * - (viii) THE STATUS LADDER (the DRAFT-only metadata edit, the
 *   DRAFT-only retire terminal, the honest not-found, the filters'
 *   vocabulary floors);
 * - (ix) THE SCHEDULE VIEW (the disclosures plane: the posted/pending
 *   rows + the engine-derived totals);
 * - (x) THE ROUTES REGISTRY (the eight rows ride the 0253-seeded keys).
 */

// The mocked store plane (the related-party.spec shape): every function
// faked; the service's module-level import binds here.
vi.mock("../infrastructure/grants.store", () => ({
  insertGrant: vi.fn(),
  findGrantByCode: vi.fn(),
  findGrantById: vi.fn(),
  listGrants: vi.fn(),
  updateGrant: vi.fn(),
  markGrantRecognized: vi.fn(),
  markGrantForfeited: vi.fn(),
  markGrantRetired: vi.fn(),
  findGrantRecognitionJournal: vi.fn(),
  listPostedReleases: vi.fn(),
  sumReleasedGrantDebits: vi.fn(),
  findGrantLinkedAccount: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/grants.store";

const insertGrantMock = vi.mocked(store.insertGrant);
const findGrantByCodeMock = vi.mocked(store.findGrantByCode);
const findGrantByIdMock = vi.mocked(store.findGrantById);
const listGrantsMock = vi.mocked(store.listGrants);
const updateGrantMock = vi.mocked(store.updateGrant);
const markGrantRecognizedMock = vi.mocked(store.markGrantRecognized);
const markGrantForfeitedMock = vi.mocked(store.markGrantForfeited);
const markGrantRetiredMock = vi.mocked(store.markGrantRetired);
const findGrantRecognitionJournalMock = vi.mocked(store.findGrantRecognitionJournal);
const listPostedReleasesMock = vi.mocked(store.listPostedReleases);
const sumReleasedGrantDebitsMock = vi.mocked(store.sumReleasedGrantDebits);
const findGrantLinkedAccountMock = vi.mocked(store.findGrantLinkedAccount);

const AUTHOR = "28800000-0000-4000-8000-0000000000aa";
const APPROVER = "28800000-0000-4000-8000-0000000000bb";
const ASSET_ACCOUNT = "28800000-0000-4000-8000-0000000000c1";
const GRANT_ID = "28800000-0000-4000-8000-0000000000d1";

function grantRow(overrides?: Partial<GovernmentGrantRow>): GovernmentGrantRow {
  return {
    id: GRANT_ID,
    code: "GRANT-DEF-01",
    grantor: "Ministry of Industry",
    description: "the industrial-development program grant",
    amount: "12000.0000",
    currencyCode: "SAR",
    recognitionMethod: "DEFERRED_INCOME",
    vestingMonths: 12,
    conditions: { items: [{ code: "EMPLOY", description: "employ 50 workers", met: false }] },
    conditionStatus: "PENDING",
    forfeitureRisk: false,
    sourceEvidence: "the W-288 fixture: the program grant letter 2026/4417",
    status: "DRAFT",
    createdBy: AUTHOR,
    version: 1,
    createdAt: "2026-12-18T00:00:00.000Z",
    updatedAt: "2026-12-18T00:00:00.000Z",
    ...overrides,
  };
}

/** The fresh service with the audit + posting mocks (the
 * direct-construction shape — the engine seam faked, never re-run). */
function newService() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  return {
    audit,
    post,
    service: new GrantsService(audit as never, { post } as never),
  };
}

const VALID_CREATE = {
  code: "GRANT-DEF-01",
  grantor: "Ministry of Industry",
  description: "the industrial-development program grant",
  amount: "12000.0000",
  currencyCode: "SAR",
  recognitionMethod: "DEFERRED_INCOME",
  vestingMonths: 12,
  conditions: { items: [{ code: "EMPLOY", description: "employ 50 workers", met: false }] },
  forfeitureRisk: false,
  evidence: "the W-288 fixture: the program grant letter 2026/4417",
} as const;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-066 W-288 (i) — the method election (the per-grant vocabulary + the vesting law)", () => {
  it("the closed two-member vocabulary refuses typed at the seam, zero writes", async () => {
    const { service } = newService();
    await expect(
      service.createGrant({ ...VALID_CREATE, recognitionMethod: "NET_INCOME" }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantMethodInvalidError);
    expect(insertGrantMock).not.toHaveBeenCalled();
  });

  it("every vocabulary member passes the pure floor", () => {
    for (const method of GRANT_RECOGNITION_METHODS) {
      expect(() => grantMethodFloor(method)).not.toThrow();
    }
    expect(() => grantMethodFloor("DEFERRED")).toThrow(GrantMethodInvalidError);
  });

  it("a DEFERRED_INCOME grant REQUIRES its vesting span (1…600) — the DEDUCTION election carries none", () => {
    expect(grantVestingFloor("DEFERRED_INCOME", 12)).toBe(12);
    expect(grantVestingFloor("DEFERRED_INCOME", 600)).toBe(600);
    for (const bad of [null, undefined, 0, 601, 12.5]) {
      expect(() => grantVestingFloor("DEFERRED_INCOME", bad as never)).toThrow(
        GrantVestingInvalidError,
      );
    }
    expect(grantVestingFloor("DEDUCTION_FROM_ASSET", null)).toBeNull();
    expect(grantVestingFloor("DEDUCTION_FROM_ASSET", undefined)).toBeNull();
    // never a silently-ignored field: the DEDUCTION election REFUSES a span
    expect(() => grantVestingFloor("DEDUCTION_FROM_ASSET", 12)).toThrow(GrantVestingInvalidError);
  });

  it("the authoring act enforces the election's own shape (both arms, zero writes)", async () => {
    const { service } = newService();
    await expect(
      service.createGrant({ ...VALID_CREATE, vestingMonths: null }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantVestingInvalidError);
    await expect(
      service.createGrant({ ...VALID_CREATE, vestingMonths: 601 }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantVestingInvalidError);
    await expect(
      service.createGrant(
        { ...VALID_CREATE, recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: 12 },
        AUTHOR,
      ),
    ).rejects.toBeInstanceOf(GrantVestingInvalidError);
    expect(insertGrantMock).not.toHaveBeenCalled();
  });

  it("a DEDUCTION_FROM_ASSET grant authors cleanly with NO span", async () => {
    const { service } = newService();
    findGrantByCodeMock.mockResolvedValue(undefined);
    insertGrantMock.mockResolvedValue(
      grantRow({
        code: "GRANT-DED-01",
        recognitionMethod: "DEDUCTION_FROM_ASSET",
        vestingMonths: null,
        amount: "8000.0000",
      }),
    );
    const row = await service.createGrant(
      {
        ...VALID_CREATE,
        code: "GRANT-DED-01",
        recognitionMethod: "DEDUCTION_FROM_ASSET",
        vestingMonths: null,
        amount: "8000.0000",
      },
      AUTHOR,
    );
    expect(row.vestingMonths).toBeNull();
    expect(insertGrantMock).toHaveBeenCalledWith(
      expect.objectContaining({ recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: null }),
    );
  });
});

describe("PHASE-066 W-288 (ii) — the schedule computation (THE D-06 SCHEDULE CONTRACT)", () => {
  it("the straight-line split: Σ rows = the amount EXACTLY, the remainder on the LAST row", () => {
    // the even split: 12,000 over 12 months → 12 × 1,000.0000
    const even = computeGrantReleaseSchedule({
      amount: "12000.0000",
      vestingMonths: 12,
      recognitionDate: "2026-01-15",
    });
    expect(even).toHaveLength(12);
    expect(even.every((row) => row.amount === "1000.0000")).toBe(true);
    // the remainder law: 10,000 over 3 months → 3,333.3333 × 2 + 3,333.3334
    const odd = computeGrantReleaseSchedule({
      amount: "10000.0000",
      vestingMonths: 3,
      recognitionDate: "2026-03-10",
    });
    expect(odd.map((row) => row.amount)).toEqual(["3333.3333", "3333.3333", "3333.3334"]);
    const sum = odd.reduce((acc, row) => acc + Number.parseFloat(row.amount), 0);
    expect(sum).toBeCloseTo(10_000, 8);
  });

  it("the month-anniversary due dates with day clamping (the 31st never rolls over)", () => {
    expect(grantAddMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(grantAddMonthsClamped("2026-01-31", 2)).toBe("2026-03-31");
    expect(grantAddMonthsClamped("2024-01-29", 2)).toBe("2024-03-29"); // the leap-year belt
    const schedule = computeGrantReleaseSchedule({
      amount: "3000.0000",
      vestingMonths: 3,
      recognitionDate: "2026-01-31",
    });
    expect(schedule.map((row) => row.dueDate)).toEqual(["2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("the contiguous period windows: row 1 starts at the recognition date, row k where row k−1 ended", () => {
    const schedule = computeGrantReleaseSchedule({
      amount: "3000.0000",
      vestingMonths: 3,
      recognitionDate: "2026-01-15",
    });
    expect(schedule[0]!.periodStart).toBe("2026-01-15");
    expect(schedule[0]!.periodEnd).toBe("2026-02-15");
    expect(schedule[1]!.periodStart).toBe("2026-02-15");
    expect(schedule[1]!.periodEnd).toBe("2026-03-15");
    expect(schedule[2]!.periodStart).toBe("2026-03-15");
    expect(schedule[2]!.periodEnd).toBe("2026-04-15");
    expect(schedule.every((row) => row.dueDate === row.periodEnd)).toBe(true);
    // the seq axis is 1…N (the INV-013 source-key suffix — the 068 seam's own row identity)
    expect(schedule.map((row) => row.seq)).toEqual([1, 2, 3]);
  });

  it("a malformed input refuses typed at the pure floor (the contract's own guards)", () => {
    expect(() =>
      computeGrantReleaseSchedule({ amount: "1000.0000", vestingMonths: 0, recognitionDate: "2026-01-15" }),
    ).toThrow(GrantVestingInvalidError);
    expect(() =>
      computeGrantReleaseSchedule({ amount: "1000.0000", vestingMonths: 3, recognitionDate: "2026-13-01" }),
    ).toThrow(GrantInputInvalidError);
  });
});

describe("PHASE-066 W-288 (iii) — THE D-05 EVIDENCE LAW (REQUIRES_VERIFICATION)", () => {
  it("absent, blank, and whitespace-only evidence refuse typed with ZERO writes", () => {
    for (const bad of [undefined, null, "", "   "]) {
      expect(() => grantEvidenceFloor(bad, "GRANT-DEF-01")).toThrow(GrantEvidenceRequiredError);
    }
  });

  it("the authoring act refuses typed without the citation (never a DRAFT unaudited)", async () => {
    const { service } = newService();
    await expect(
      service.createGrant({ ...VALID_CREATE, evidence: "   " }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantEvidenceRequiredError);
    expect(insertGrantMock).not.toHaveBeenCalled();
    expect(findGrantByCodeMock).not.toHaveBeenCalled();
  });

  it("a cited source passes the floor verbatim (the documented citation)", () => {
    expect(grantEvidenceFloor("the program grant letter 2026/4417", "GRANT")).toBe(
      "the program grant letter 2026/4417",
    );
  });
});

describe("PHASE-066 W-288 (iv) — the authoring act (the register floors)", () => {
  it("the valid shape lands DRAFT with created_by = the author + the audit row", async () => {
    const { service, audit } = newService();
    findGrantByCodeMock.mockResolvedValue(undefined);
    insertGrantMock.mockResolvedValue(grantRow());
    const row = await service.createGrant({ ...VALID_CREATE }, AUTHOR);
    expect(row.status).toBe("DRAFT");
    expect(row.createdBy).toBe(AUTHOR);
    expect(insertGrantMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "GRANT-DEF-01",
        recognitionMethod: "DEFERRED_INCOME",
        vestingMonths: 12,
        amount: "12000.0000",
        currencyCode: "SAR",
        forfeitureRisk: false,
        sourceEvidence: "the W-288 fixture: the program grant letter 2026/4417",
        createdBy: AUTHOR,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.grant_created",
        entityType: "government_grant",
        entityId: GRANT_ID,
      }),
    );
  });

  it("a taken code refuses typed (the honest conflict — never a silent overwrite)", async () => {
    const { service } = newService();
    findGrantByCodeMock.mockResolvedValue(grantRow());
    await expect(service.createGrant({ ...VALID_CREATE }, AUTHOR)).rejects.toBeInstanceOf(
      GrantCodeConflictError,
    );
    expect(insertGrantMock).not.toHaveBeenCalled();
  });

  it("the code shape + the amount floor + the conditions shape refuse typed", async () => {
    const { service } = newService();
    await expect(
      service.createGrant({ ...VALID_CREATE, code: "bad code!" }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantCodeInvalidError);
    expect(GOV_GRANT_CODE_SHAPE.test("GRANT-DEF-01")).toBe(true);
    expect(GOV_GRANT_CODE_SHAPE.test("bad code!")).toBe(false);
    for (const bad of ["0", "0.0000", "-5", "abc", "1.00001", ""]) {
      await expect(
        service.createGrant({ ...VALID_CREATE, amount: bad }, AUTHOR),
      ).rejects.toBeInstanceOf(GrantAmountInvalidError);
    }
    // the in-band shapes pass the pure floor (the migration's own — a
    // positive decimal at most 4dp, never a narrowed threshold)
    expect(grantAmountFloor("12000.0000")).toBe("12000.0000");
    expect(grantAmountFloor("12.5")).toBe("12.5");
    await expect(
      service.createGrant(
        { ...VALID_CREATE, conditions: { items: [{ code: "X", description: "y", met: "yes" }] } },
        AUTHOR,
      ),
    ).rejects.toBeInstanceOf(GrantConditionsInvalidError);
    await expect(
      service.createGrant({ ...VALID_CREATE, conditions: ["not-an-object"] }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantConditionsInvalidError);
    expect(insertGrantMock).not.toHaveBeenCalled();
  });

  it("the conditions floor accepts the empty tracking object and shapes every row", () => {
    expect(grantConditionsFloor(undefined)).toEqual({ items: [] });
    expect(grantConditionsFloor({})).toEqual({ items: [] });
    expect(grantConditionsFloor({ items: [] })).toEqual({ items: [] });
    expect(
      grantConditionsFloor({ items: [{ code: "EMPLOY", description: "employ 50 workers", met: false }] }),
    ).toEqual({ items: [{ code: "EMPLOY", description: "employ 50 workers", met: false }] });
    expect(() => grantConditionsFloor({ items: [{ code: "", description: "x", met: true }] })).toThrow(
      GrantConditionsInvalidError,
    );
  });
});

describe("PHASE-066 W-288 (v) — THE RECOGNITION ACT (both methods through the engine seam)", () => {
  it("DEFERRED_INCOME posts the grant AS THE DEFERRED-INCOME LIABILITY (DR receivable · CR deferred)", async () => {
    const { service, post, audit } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow());
    markGrantRecognizedMock.mockResolvedValue(grantRow({ status: "ACTIVE", version: 2 }));
    post.mockResolvedValue({ journalEntryId: "je-1", entryNo: "JE-2026-000001", idempotentReplay: false, status: "POSTED" });
    const result = await service.recognizeGrant(GRANT_ID, { recognitionDate: "2026-01-15" }, APPROVER);
    expect(result.grant.status).toBe("ACTIVE");
    // THE JOURNAL SHAPE (the D-04 seam — the standing engine, the source key):
    expect(post).toHaveBeenCalledTimes(1);
    const spec = post.mock.calls[0]![0];
    expect(spec.source).toEqual({ docType: "government_grant", docId: GRANT_ID, operation: "recognize" });
    expect(spec.entryDate).toBe("2026-01-15");
    expect(spec.currency).toBe("SAR");
    expect(spec.lines).toEqual([
      expect.objectContaining({ purpose: "GRANT_RECEIVABLE", direction: "DEBIT", amount: "12000.0000" }),
      expect.objectContaining({ purpose: "GRANT_DEFERRED_INCOME", direction: "CREDIT", amount: "12000.0000" }),
    ]);
    expect(markGrantRecognizedMock).toHaveBeenCalledWith(GRANT_ID);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.grant_recognized" }),
    );
  });

  it("the base-currency law: a non-base-currency grant refuses typed, ZERO journal writes", async () => {
    const { service, post } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow({ currencyCode: "USD" }));
    await expect(
      service.recognizeGrant(GRANT_ID, { recognitionDate: "2026-01-15" }, APPROVER),
    ).rejects.toBeInstanceOf(GrantCurrencyUnsupportedError);
    expect(post).not.toHaveBeenCalled();
    expect(markGrantRecognizedMock).not.toHaveBeenCalled();
  });

  it("DEDUCTION_FROM_ASSET requires the asset link (the netting at the asset's own account)", async () => {
    const { service, post } = newService();
    findGrantByIdMock.mockResolvedValue(
      grantRow({ recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: null, amount: "8000.0000" }),
    );
    await expect(
      service.recognizeGrant(GRANT_ID, { recognitionDate: "2026-01-15" }, APPROVER),
    ).rejects.toBeInstanceOf(GrantAssetLinkRequiredError);
    expect(post).not.toHaveBeenCalled();
  });

  it("the asset-link floor: only an ACTIVE postable ASSET-type leaf nets the basis", async () => {
    const { service, post } = newService();
    findGrantByIdMock.mockResolvedValue(
      grantRow({ recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: null }),
    );
    // every bad link — the unknown account, the liability account, the
    // archived one, the non-postable group — refuses typed, zero writes
    for (const bad of [
      undefined,
      { id: ASSET_ACCOUNT, code: "2130", name: "Accrued expenses", type: "LIABILITY", status: "ACTIVE", isPostable: true },
      { id: ASSET_ACCOUNT, code: "1210", name: "Equipment", type: "ASSET", status: "ARCHIVED", isPostable: true },
      { id: ASSET_ACCOUNT, code: "1200", name: "Fixed assets", type: "ASSET", status: "ACTIVE", isPostable: false },
    ]) {
      findGrantLinkedAccountMock.mockResolvedValue(bad);
      await expect(
        service.recognizeGrant(
          GRANT_ID,
          { recognitionDate: "2026-01-15", assetAccountId: ASSET_ACCOUNT },
          APPROVER,
        ),
      ).rejects.toBeInstanceOf(GrantAssetLinkInvalidError);
    }
    expect(post).not.toHaveBeenCalled();
    expect(markGrantRecognizedMock).not.toHaveBeenCalled();
  });

  it("DEDUCTION_FROM_ASSET posts the netting at the asset link (DR receivable · CR the linked ASSET account)", async () => {
    const { service, post } = newService();
    findGrantByIdMock.mockResolvedValue(
      grantRow({ recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: null, amount: "8000.0000" }),
    );
    findGrantLinkedAccountMock.mockResolvedValue({
      id: ASSET_ACCOUNT,
      code: "1210",
      name: "Equipment",
      type: "ASSET",
      status: "ACTIVE",
      isPostable: true,
    });
    markGrantRecognizedMock.mockResolvedValue(grantRow({ status: "ACTIVE", version: 2 }));
    post.mockResolvedValue({ journalEntryId: "je-2", entryNo: "JE-2026-000002", idempotentReplay: false, status: "POSTED" });
    const result = await service.recognizeGrant(
      GRANT_ID,
      { recognitionDate: "2026-01-15", assetAccountId: ASSET_ACCOUNT },
      APPROVER,
    );
    expect(result.grant.status).toBe("ACTIVE");
    const spec = post.mock.calls[0]![0];
    expect(spec.source).toEqual({ docType: "government_grant", docId: GRANT_ID, operation: "recognize" });
    expect(spec.lines).toEqual([
      expect.objectContaining({ purpose: "GRANT_RECEIVABLE", direction: "DEBIT", amount: "8000.0000" }),
      expect.objectContaining({ accountId: ASSET_ACCOUNT, direction: "CREDIT", amount: "8000.0000" }),
    ]);
  });

  it("the ladder: only a DRAFT grant recognizes (an ACTIVE/FORFEITED grant refuses typed, zero writes)", async () => {
    const { service, post } = newService();
    for (const status of ["ACTIVE", "FORFEITED", "RETIRED"] as const) {
      findGrantByIdMock.mockResolvedValue(grantRow({ status }));
      await expect(
        service.recognizeGrant(GRANT_ID, {}, APPROVER),
      ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    }
    expect(post).not.toHaveBeenCalled();
    expect(markGrantRecognizedMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-288 (vi) — THE RELEASE LADDER (the manual schedule step, D-06)", () => {
  function activeDeferredGrant() {
    return grantRow({ status: "ACTIVE" });
  }

  function recognitionJournal() {
    return {
      entryId: "je-rec",
      entryNo: "JE-2026-000001",
      entryDate: "2026-01-15",
      lines: [
        { accountId: "acc-recv", direction: "DEBIT" as const, amount: "12000.0000" },
        { accountId: "acc-di", direction: "CREDIT" as const, amount: "12000.0000" },
      ],
    };
  }

  it("the NEXT PENDING ROW derivation: the posted rows skip, the first unposted row posts", async () => {
    const { service, post, audit } = newService();
    findGrantByIdMock.mockResolvedValue(activeDeferredGrant());
    findGrantRecognitionJournalMock.mockResolvedValue(recognitionJournal());
    listPostedReleasesMock.mockResolvedValue([{ seq: 1, entryNo: "JE-2026-000002" }]);
    sumReleasedGrantDebitsMock.mockResolvedValue("2000.0000");
    post.mockResolvedValue({ journalEntryId: "je-rel-2", entryNo: "JE-2026-000003", idempotentReplay: false, status: "POSTED" });
    const result = await service.releaseGrant(GRANT_ID, {}, AUTHOR);
    expect(result.row.seq).toBe(2);
    expect(result.row.amount).toBe("1000.0000");
    expect(result.journalEntryId).toBe("je-rel-2");
    // THE RELEASE JOURNAL SHAPE (the same shape every row):
    const spec = post.mock.calls[0]![0];
    expect(spec.source).toEqual({
      docType: "government_grant",
      docId: GRANT_ID,
      operation: "release_2",
    });
    expect(spec.entryDate).toBe("2026-03-15"); // the row's own due date (the month-anniversary)
    expect(spec.lines).toEqual([
      expect.objectContaining({ purpose: "GRANT_DEFERRED_INCOME", direction: "DEBIT", amount: "1000.0000" }),
      expect.objectContaining({ purpose: "GRANT_INCOME", direction: "CREDIT", amount: "1000.0000" }),
    ]);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.grant_released", after: expect.objectContaining({ seq: 2 }) }),
    );
  });

  it("the explicit seq pins the row (the INV-013 single-use key) and the releaseDate overrides the due date", async () => {
    const { service, post } = newService();
    findGrantByIdMock.mockResolvedValue(activeDeferredGrant());
    findGrantRecognitionJournalMock.mockResolvedValue(recognitionJournal());
    listPostedReleasesMock.mockResolvedValue([]);
    sumReleasedGrantDebitsMock.mockResolvedValue("1000.0000");
    post.mockResolvedValue({ journalEntryId: "je-rel-1", entryNo: "JE-2026-000009", idempotentReplay: false, status: "POSTED" });
    const result = await service.releaseGrant(GRANT_ID, { seq: 1, releaseDate: "2026-02-20" }, AUTHOR);
    expect(result.row.seq).toBe(1);
    const spec = post.mock.calls[0]![0];
    expect(spec.source.operation).toBe("release_1");
    expect(spec.entryDate).toBe("2026-02-20");
  });

  it("a seq outside the schedule refuses typed (the schedule's own band)", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(activeDeferredGrant());
    findGrantRecognitionJournalMock.mockResolvedValue(recognitionJournal());
    listPostedReleasesMock.mockResolvedValue([]);
    await expect(service.releaseGrant(GRANT_ID, { seq: 13 }, AUTHOR)).rejects.toBeInstanceOf(
      GrantReleaseSeqInvalidError,
    );
    await expect(service.releaseGrant(GRANT_ID, { seq: 0 }, AUTHOR)).rejects.toBeInstanceOf(
      GrantReleaseSeqInvalidError,
    );
  });

  it("the fully-released schedule refuses typed (the honest completion)", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(activeDeferredGrant());
    findGrantRecognitionJournalMock.mockResolvedValue(recognitionJournal());
    listPostedReleasesMock.mockResolvedValue(
      Array.from({ length: 12 }, (_, index) => ({ seq: index + 1, entryNo: "JE" })),
    );
    await expect(service.releaseGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      GrantReleaseCompleteError,
    );
  });

  it("the DEDUCTION election + the DRAFT ladder refuse typed (no ladder to release)", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(
      grantRow({ status: "ACTIVE", recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: null }),
    );
    await expect(service.releaseGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      GrantMethodInvalidError,
    );
    findGrantByIdMock.mockResolvedValue(grantRow({ status: "DRAFT" }));
    await expect(service.releaseGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      GrantStatusInvalidError,
    );
  });
});

describe("PHASE-066 W-288 (vii) — THE FORFEITURE FLIP (BR-111 — the posted pattern reversed)", () => {
  it("the DRAFT grant's flip is the typed zero-residue refusal — never a silent status move", async () => {
    const { service, post, audit } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow({ status: "DRAFT" }));
    await expect(service.forfeitGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      GrantForfeitureFlipsRecognitionError,
    );
    expect(post).not.toHaveBeenCalled();
    expect(markGrantForfeitedMock).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("the ACTIVE DEFERRED_INCOME flip posts the posted pattern's TOTAL reversal (the clawback + the remainder vs the full receivable)", async () => {
    const { service, post, audit } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow({ status: "ACTIVE" }));
    findGrantRecognitionJournalMock.mockResolvedValue({
      entryId: "je-rec",
      entryNo: "JE-2026-000001",
      entryDate: "2026-01-15",
      lines: [
        { accountId: "acc-recv", direction: "DEBIT" as const, amount: "12000.0000" },
        { accountId: "acc-di", direction: "CREDIT" as const, amount: "12000.0000" },
      ],
    });
    // 2 of 12 months released → the clawback 2,000 + the remainder 10,000
    sumReleasedGrantDebitsMock.mockResolvedValue("2000.0000");
    markGrantForfeitedMock.mockResolvedValue(grantRow({ status: "FORFEITED", version: 2 }));
    post.mockResolvedValue({ journalEntryId: "je-forf", entryNo: "JE-2026-000004", idempotentReplay: false, status: "POSTED" });
    const result = await service.forfeitGrant(GRANT_ID, { forfeitDate: "2026-06-01" }, AUTHOR);
    expect(result.grant.status).toBe("FORFEITED");
    const spec = post.mock.calls[0]![0];
    expect(spec.source).toEqual({ docType: "government_grant", docId: GRANT_ID, operation: "forfeit" });
    expect(spec.entryDate).toBe("2026-06-01");
    // IAS 20.32's own letter: the repayment applies FIRST against the
    // unamortised deferred credit, the excess against the income — here
    // the TOTAL reversal (the grant's net GL effect is ZERO).
    expect(spec.lines).toEqual([
      expect.objectContaining({ purpose: "GRANT_INCOME", direction: "DEBIT", amount: "2000.0000" }),
      expect.objectContaining({ purpose: "GRANT_DEFERRED_INCOME", direction: "DEBIT", amount: "10000.0000" }),
      expect.objectContaining({ purpose: "GRANT_RECEIVABLE", direction: "CREDIT", amount: "12000.0000" }),
    ]);
    expect(markGrantForfeitedMock).toHaveBeenCalledWith(GRANT_ID);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.grant_forfeited" }),
    );
  });

  it("the nothing-released arm posts ONLY the deferred remainder (the zero leg omitted, never a zero line)", async () => {
    const { service, post } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow({ status: "ACTIVE" }));
    findGrantRecognitionJournalMock.mockResolvedValue({
      entryId: "je-rec",
      entryNo: "JE-2026-000001",
      entryDate: "2026-01-15",
      lines: [
        { accountId: "acc-recv", direction: "DEBIT" as const, amount: "12000.0000" },
        { accountId: "acc-di", direction: "CREDIT" as const, amount: "12000.0000" },
      ],
    });
    sumReleasedGrantDebitsMock.mockResolvedValue("0");
    markGrantForfeitedMock.mockResolvedValue(grantRow({ status: "FORFEITED", version: 2 }));
    post.mockResolvedValue({ journalEntryId: "je-forf", entryNo: "JE-2026-000005", idempotentReplay: false, status: "POSTED" });
    await service.forfeitGrant(GRANT_ID, {}, AUTHOR);
    const spec = post.mock.calls[0]![0];
    expect(spec.lines).toEqual([
      expect.objectContaining({ purpose: "GRANT_DEFERRED_INCOME", direction: "DEBIT", amount: "12000.0000" }),
      expect.objectContaining({ purpose: "GRANT_RECEIVABLE", direction: "CREDIT", amount: "12000.0000" }),
    ]);
  });

  it("the ACTIVE DEDUCTION flip restores the netting at the asset link (the recognition journal's own CREDIT leg)", async () => {
    const { service, post } = newService();
    findGrantByIdMock.mockResolvedValue(
      grantRow({ status: "ACTIVE", recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: null, amount: "8000.0000" }),
    );
    findGrantRecognitionJournalMock.mockResolvedValue({
      entryId: "je-rec",
      entryNo: "JE-2026-000001",
      entryDate: "2026-01-15",
      lines: [
        { accountId: "acc-recv", direction: "DEBIT" as const, amount: "8000.0000" },
        { accountId: ASSET_ACCOUNT, direction: "CREDIT" as const, amount: "8000.0000" },
      ],
    });
    markGrantForfeitedMock.mockResolvedValue(
      grantRow({ status: "FORFEITED", version: 2, recognitionMethod: "DEDUCTION_FROM_ASSET" }),
    );
    post.mockResolvedValue({ journalEntryId: "je-forf", entryNo: "JE-2026-000006", idempotentReplay: false, status: "POSTED" });
    await service.forfeitGrant(GRANT_ID, {}, AUTHOR);
    const spec = post.mock.calls[0]![0];
    expect(spec.lines).toEqual([
      expect.objectContaining({ accountId: ASSET_ACCOUNT, direction: "DEBIT", amount: "8000.0000" }),
      expect.objectContaining({ purpose: "GRANT_RECEIVABLE", direction: "CREDIT", amount: "8000.0000" }),
    ]);
  });

  it("the terminal never re-enters (FORFEITED/RETIRED refuse typed)", async () => {
    const { service, post } = newService();
    for (const status of ["FORFEITED", "RETIRED"] as const) {
      findGrantByIdMock.mockResolvedValue(grantRow({ status }));
      await expect(service.forfeitGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
        GrantStatusInvalidError,
      );
    }
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-288 (viii) — the status ladder + the filters (the D-03 register law)", () => {
  it("the DRAFT-only metadata edit: an ACTIVE row's facts are frozen (the typed ladder refusal)", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow({ status: "ACTIVE" }));
    await expect(
      service.updateGrant(GRANT_ID, { description: "an edit" }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    expect(updateGrantMock).not.toHaveBeenCalled();
  });

  it("a DRAFT row's metadata edits (the floors re-proven: the evidence law + the vesting law)", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow());
    updateGrantMock.mockResolvedValue(grantRow({ description: "an edit", version: 2 }));
    const row = await service.updateGrant(GRANT_ID, { description: "an edit" }, AUTHOR);
    expect(row.description).toBe("an edit");
    await expect(
      service.updateGrant(GRANT_ID, { evidence: " " }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantEvidenceRequiredError);
    await expect(
      service.updateGrant(GRANT_ID, { vestingMonths: 601 }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantVestingInvalidError);
    await expect(
      service.updateGrant(GRANT_ID, { grantor: "  " }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantInputInvalidError);
  });

  it("the retire terminal: DRAFT retires (an UPDATE never a delete); the recognized grant refuses typed", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow());
    markGrantRetiredMock.mockResolvedValue(grantRow({ status: "RETIRED", version: 2 }));
    const retired = await service.retireGrant(GRANT_ID, AUTHOR);
    expect(retired.status).toBe("RETIRED");
    for (const status of ["ACTIVE", "FORFEITED", "RETIRED"] as const) {
      findGrantByIdMock.mockResolvedValue(grantRow({ status }));
      await expect(service.retireGrant(GRANT_ID, AUTHOR)).rejects.toBeInstanceOf(
        GrantStatusInvalidError,
      );
    }
  });

  it("an unknown id is the honest typed not-found (A7 parity)", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(undefined);
    await expect(service.getGrant(GRANT_ID)).rejects.toBeInstanceOf(GrantNotFoundError);
    await expect(
      service.updateGrant(GRANT_ID, { description: "x" }, AUTHOR),
    ).rejects.toBeInstanceOf(GrantNotFoundError);
    await expect(service.recognizeGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      GrantNotFoundError,
    );
    await expect(service.releaseGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      GrantNotFoundError,
    );
    await expect(service.forfeitGrant(GRANT_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      GrantNotFoundError,
    );
    await expect(service.retireGrant(GRANT_ID, AUTHOR)).rejects.toBeInstanceOf(GrantNotFoundError);
  });

  it("a bad board filter refuses typed (never an empty-board silent pass)", async () => {
    const { service } = newService();
    await expect(service.listGrants({ status: "ARCHIVED" })).rejects.toBeInstanceOf(
      GrantStatusInvalidError,
    );
    await expect(service.listGrants({ recognitionMethod: "NET_INCOME" })).rejects.toBeInstanceOf(
      GrantMethodInvalidError,
    );
    await expect(service.listGrants({ conditionStatus: "FAILED" })).rejects.toBeInstanceOf(
      GrantConditionsInvalidError,
    );
    expect(listGrantsMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-288 (ix) — THE SCHEDULE VIEW (the disclosures plane)", () => {
  it("the posted/pending rows + the engine-derived totals", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(grantRow({ status: "ACTIVE" }));
    findGrantRecognitionJournalMock.mockResolvedValue({
      entryId: "je-rec",
      entryNo: "JE-2026-000001",
      entryDate: "2026-01-15",
      lines: [
        { accountId: "acc-recv", direction: "DEBIT" as const, amount: "12000.0000" },
        { accountId: "acc-di", direction: "CREDIT" as const, amount: "12000.0000" },
      ],
    });
    listPostedReleasesMock.mockResolvedValue([{ seq: 1, entryNo: "JE-2026-000002" }]);
    sumReleasedGrantDebitsMock.mockResolvedValue("1000.0000");
    const view = await service.grantSchedule(GRANT_ID);
    expect(view.grantCode).toBe("GRANT-DEF-01");
    expect(view.recognitionDate).toBe("2026-01-15");
    expect(view.recognitionEntryNo).toBe("JE-2026-000001");
    expect(view.rows).toHaveLength(12);
    expect(view.rows[0]).toMatchObject({ seq: 1, posted: true, entryNo: "JE-2026-000002" });
    expect(view.rows[1]).toMatchObject({ seq: 2, posted: false, entryNo: null });
    expect(view.releasedTotal).toBe("1000.0000");
    expect(view.remainingTotal).toBe("11000.0000");
    expect(view.complete).toBe(false);
  });

  it("the DEDUCTION election + the DRAFT ladder refuse typed on the view", async () => {
    const { service } = newService();
    findGrantByIdMock.mockResolvedValue(
      grantRow({ status: "ACTIVE", recognitionMethod: "DEDUCTION_FROM_ASSET", vestingMonths: null }),
    );
    await expect(service.grantSchedule(GRANT_ID)).rejects.toBeInstanceOf(GrantMethodInvalidError);
    findGrantByIdMock.mockResolvedValue(grantRow({ status: "DRAFT" }));
    await expect(service.grantSchedule(GRANT_ID)).rejects.toBeInstanceOf(GrantStatusInvalidError);
  });
});

describe("PHASE-066 W-288 (x) — the routes registry (the ledger rows)", () => {
  it("ROUTE_PERMISSIONS carries the eight government-grants rows on the 0253-seeded keys", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/ifrs/grants"));
    expect(rows).toHaveLength(8);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/grants → ifrs.grants.manage",
      "GET /api/v1/ifrs/grants → ifrs.grants.manage",
      "PATCH /api/v1/ifrs/grants/:id → ifrs.grants.manage",
      "POST /api/v1/ifrs/grants/:id/recognize → ifrs.grants.manage",
      "POST /api/v1/ifrs/grants/:id/release → ifrs.grants.manage",
      "POST /api/v1/ifrs/grants/:id/forfeit → ifrs.grants.manage",
      "POST /api/v1/ifrs/grants/:id/retire → ifrs.grants.manage",
      "GET /api/v1/ifrs/grants/:id/schedule → ifrs.disclosures.read",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // jofotara.spec site carries the dated note — 1,828 → 1,836).
      // PHASE-066 (W-289 — T-04, dated 2026-12-18): the pin re-anchored
  // 1,836 → 1,845 — the IFRS family's THIRD route family (the IFRS 5
  // held-for-sale + IAS 40 investment-property asset extensions: the
  // HFS board + classify/remeasure/reverse/declassify acts on
  // ifrs.held-for-sale.manage + the IP board/elect/fair-value acts on
  // ifrs.investment-property.manage + the IAS 40 disclosure pack read
  // on ifrs.disclosures.read — the 0253-seeded keys' first route
  // consumers, keys-seed-first) — re-anchored in the SAME increment
  // that adds the rows (the standing discipline).
expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08, dated 2026-12-19): 1,890 → 1,898 — the going-concern assessment family's eight routes (the IAS 1 assessment template at period close with the completion gate + the D-16 material-uncertainty drafting surface + the 058 risk-register linkage + the close board probe; the ifrs.going-concern.manage key seeded at 0253, this wave its first consumer — the drafting surface + the close probe ride the 0253-seeded ifrs.disclosures.read) — re-anchored in the SAME increment that adds the rows. The W-292 re-anchor: 1,871 → 1,890 (+19, the provisions + contingencies family).
  });
});
