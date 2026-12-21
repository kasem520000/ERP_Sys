import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  COMBINATION_CODE_SHAPE,
  CombinationService,
  combinationAmountFloor,
  combinationCodeFloor,
  combinationContingentFloor,
  combinationDateFloor,
  combinationEvidenceFloor,
  combinationNciFloor,
  ppaAmountFloor,
  ppaEvidenceFloor,
} from "../application/combination-service";
import {
  CombinationAmountInvalidError,
  CombinationCodeConflictError,
  CombinationCodeInvalidError,
  CombinationContingentInvalidError,
  CombinationDateInvalidError,
  CombinationEvidenceRequiredError,
  CombinationNciInvalidError,
  CombinationNotFoundError,
  CombinationPartiesInvalidError,
  CombinationSodRefusedError,
  CombinationStatusInvalidError,
  PpaAllocationEvidenceRequiredError,
  PpaAllocationInvalidError,
  PpaAllocationNotFoundError,
  PpaAllocationStatusError,
  PpaReversalInvalidError,
} from "../domain/ifrs-errors";
import type { CombinationRow, PpaAllocationRow } from "../infrastructure/combination.store";

/**
 * PHASE-067 (W-303 — T-02, CR-43, L2-06/IFRS 3) · `combination.spec` —
 * THE COMBINATION WORKFLOW SERVICE's unit battery (the unit law: no DB,
 * no Nest container — the related-party.spec precedent: the store plane
 * faked, the service constructed direct with the audit mock):
 *
 * - (i) THE TYPED HEADER FLOORS: the code shape, the parties' law
 *   (acquirer ≠ acquiree + both group entities of the tenant), the ISO
 *   acquisition date, the nonnegative ≤4dp consideration amounts, the
 *   IFRS 3.32 contingent shape, the NCI band + the goodwill-method
 *   election — every floor refuses typed at the seam, zero writes;
 * - (ii) THE D-05 EVIDENCE LAW: no combination without its cited
 *   acquisition agreement + no PPA line without its cited source (the
 *   ecl_rates class verbatim) — the typed refusals with ZERO writes;
 * - (iii) THE AUTHORING ACT: the valid shape lands DRAFT with
 *   created_by = the author (the SoD anchor) + the audit row; the code
 *   conflict; the non-member party refusal;
 * - (iv) THE SoD REFUSAL: the author approving their own combination
 *   is the typed CombinationSodRefusedError with ZERO residue (the
 *   guarded UPDATE never fires, the row stays DRAFT); a different
 *   actor approves it; a system-authored row approves for any actor;
 * - (v) THE STATUS LADDER: the DRAFT-only header edit (an approved
 *   row's facts are frozen), the retire terminal + never re-enter, the
 *   honest not-found (A7 parity), the board filter's vocabulary floor;
 * - (vi) THE PPA WORKSHEET: the line floors + the D-05 law at the line
 *   plane + the append window (the COMPLETED freeze + the RETIRED
 *   refusal) + the correction model (the foreign line A7 not-found,
 *   the reversal-of-a-reversal refusal, the one-reversal-per-line law)
 *   + the worksheet read's fold + the REQUIRES_VERIFICATION posture;
 * - (vii) THE ROUTES REGISTRY: the nine rows ride the 0265-seeded keys.
 */

// The mocked store plane (the related-party.spec shape): every
// function faked; the service's module-level import binds here.
vi.mock("../infrastructure/combination.store", () => ({
  insertCombination: vi.fn(),
  findCombinationByCode: vi.fn(),
  findCombinationById: vi.fn(),
  listCombinations: vi.fn(),
  updateCombination: vi.fn(),
  approveCombination: vi.fn(),
  retireCombination: vi.fn(),
  groupEntityExists: vi.fn(),
  insertPpaLine: vi.fn(),
  findPpaLineById: vi.fn(),
  listPpaLines: vi.fn(),
  listPpaLinesWithVerification: vi.fn(),
  findReversalForLine: vi.fn(),
  foldPpaTotals: vi.fn(),
}));

import * as store from "../infrastructure/combination.store";

const insertCombinationMock = vi.mocked(store.insertCombination);
const findCombinationByCodeMock = vi.mocked(store.findCombinationByCode);
const findCombinationByIdMock = vi.mocked(store.findCombinationById);
const listCombinationsMock = vi.mocked(store.listCombinations);
const updateCombinationMock = vi.mocked(store.updateCombination);
const approveCombinationMock = vi.mocked(store.approveCombination);
const retireCombinationMock = vi.mocked(store.retireCombination);
const groupEntityExistsMock = vi.mocked(store.groupEntityExists);
const insertPpaLineMock = vi.mocked(store.insertPpaLine);
const findPpaLineByIdMock = vi.mocked(store.findPpaLineById);
const listPpaLinesWithVerificationMock = vi.mocked(store.listPpaLinesWithVerification);
const findReversalForLineMock = vi.mocked(store.findReversalForLine);
const foldPpaTotalsMock = vi.mocked(store.foldPpaTotals);

const AUTHOR = "67030000-0000-4000-8000-0000000000aa";
const APPROVER = "67030000-0000-4000-8000-0000000000bb";
const ACQUIRER = "67030000-0000-4000-8000-0000000000c1";
const ACQUIREE = "67030000-0000-4000-8000-0000000000c2";
const COMBINATION_ID = "67030000-0000-4000-8000-0000000000d1";
const LINE_ID = "67030000-0000-4000-8000-0000000000e1";

function combinationRow(overrides?: Partial<CombinationRow>): CombinationRow {
  return {
    id: COMBINATION_ID,
    code: "BC-2026-01",
    acquirerEntityId: ACQUIRER,
    acquireeEntityId: ACQUIREE,
    acquisitionDate: "2026-07-01",
    description: "the acquisition of the acquiree",
    cashConsideration: "8000000.0000",
    equityConsideration: "2000000.0000",
    otherConsideration: "0.0000",
    contingentConsiderationFv: "500000.0000",
    contingentClass: "LIABILITY",
    contingentEvidence: "the earn-out agreement §4.2",
    currencyCode: "SAR",
    nciPercentageAtAcquisition: "20.00",
    goodwillMethod: "PARTIAL",
    sourceEvidence: "the SPA signed 2026-06-30",
    approvedBy: null,
    approvedAt: null,
    journalId: null,
    goodwillRecordId: null,
    status: "DRAFT",
    createdBy: AUTHOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

function ppaLineRow(
  overrides?: Partial<PpaAllocationRow & { requiresVerification?: boolean }>,
): PpaAllocationRow & { requiresVerification?: boolean } {
  return {
    id: LINE_ID,
    combinationId: COMBINATION_ID,
    lineKind: "ORIGINAL",
    reversesLineId: null,
    assetLiabilityType: "ASSET",
    description: "the acquiree's PPE at fair value",
    carryingAmount: "3000000.0000",
    fairValue: "4200000.0000",
    sourceEvidence: "the independent appraisal report 2026-06",
    createdBy: AUTHOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    requiresVerification: true,
    ...overrides,
  };
}

/** The fresh service with the audit mock (the direct-construction
 * shape). */
function newService() {
  const audit = { record: vi.fn() };
  return { audit, service: new CombinationService(audit as never) };
}

const VALID_CREATE = {
  code: "BC-2026-01",
  acquirerEntityId: ACQUIRER,
  acquireeEntityId: ACQUIREE,
  acquisitionDate: "2026-07-01",
  description: "the acquisition of the acquiree",
  cashConsideration: "8000000.0000",
  equityConsideration: "2000000.0000",
  otherConsideration: "0.0000",
  contingentConsiderationFv: "500000.0000",
  contingentClass: "LIABILITY",
  contingentEvidence: "the earn-out agreement §4.2",
  currencyCode: "SAR",
  nciPercentageAtAcquisition: "20.00",
  goodwillMethod: "PARTIAL",
  sourceEvidence: "the SPA signed 2026-06-30",
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  groupEntityExistsMock.mockResolvedValue(true);
});

describe("PHASE-067 W-303 (i) — the typed header floors (the IFRS 3 shape at the seam)", () => {
  it("a malformed code refuses typed at the shape floor", async () => {
    const { service } = newService();
    await expect(
      service.createCombination({ ...VALID_CREATE, code: "bad code!" }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationCodeInvalidError);
    expect(insertCombinationMock).not.toHaveBeenCalled();
    expect(COMBINATION_CODE_SHAPE.test("BC-2026-01")).toBe(true);
    expect(COMBINATION_CODE_SHAPE.test("bad code!")).toBe(false);
  });

  it("the parties' law: the acquirer ≠ the acquiree (0260 §1's own CHECK mirrored)", async () => {
    const { service } = newService();
    await expect(
      service.createCombination({ ...VALID_CREATE, acquireeEntityId: ACQUIRER }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationPartiesInvalidError);
    expect(insertCombinationMock).not.toHaveBeenCalled();
  });

  it("the parties' law: a non-member party (no group entity of this tenant) refuses typed, zero writes", async () => {
    const { service } = newService();
    groupEntityExistsMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(service.createCombination({ ...VALID_CREATE }, AUTHOR)).rejects.toBeInstanceOf(
      CombinationPartiesInvalidError,
    );
    expect(insertCombinationMock).not.toHaveBeenCalled();
  });

  it("the ISO acquisition date floor (the shape + the real-calendar round-trip)", () => {
    expect(combinationDateFloor("2026-07-01")).toBe("2026-07-01");
    for (const bad of ["2026-13-01", "2026-02-30", "01-07-2026", "2026/07/01", ""]) {
      expect(() => combinationDateFloor(bad)).toThrow(CombinationDateInvalidError);
    }
  });

  it("the consideration amounts' floor (nonnegative, at most four decimals)", () => {
    expect(combinationAmountFloor("0", "cash consideration")).toBe("0");
    expect(combinationAmountFloor("8000000.0000", "cash consideration")).toBe("8000000.0000");
    for (const bad of ["-1", "1.00001", "abc", "", "1,000"]) {
      expect(() => combinationAmountFloor(bad, "cash consideration")).toThrow(
        CombinationAmountInvalidError,
      );
    }
  });

  it("THE IFRS 3.32 CONTINGENT SHAPE: a nonzero contingent fair value carries its class + its evidence; a zero normalizes the pair", () => {
    const shaped = combinationContingentFloor({
      contingentConsiderationFv: "500000.0000",
      contingentClass: "LIABILITY",
      contingentEvidence: "the earn-out agreement §4.2",
      code: "BC-2026-01",
    });
    expect(shaped.contingentClass).toBe("LIABILITY");
    expect(shaped.contingentEvidence).toBe("the earn-out agreement §4.2");
    // the absent arm: a zero contingent is the null pair — never a
    // class without an amount
    const absent = combinationContingentFloor({
      contingentConsiderationFv: "0.0000",
      contingentClass: "LIABILITY",
      contingentEvidence: "leftover",
      code: "BC-2026-01",
    });
    expect(absent.contingentClass).toBeNull();
    expect(absent.contingentEvidence).toBeNull();
    // the nonzero arm without its class/evidence refuses typed
    expect(() =>
      combinationContingentFloor({
        contingentConsiderationFv: "500000.0000",
        contingentClass: null,
        contingentEvidence: null,
        code: "BC-2026-01",
      }),
    ).toThrow(CombinationContingentInvalidError);
    expect(() =>
      combinationContingentFloor({
        contingentConsiderationFv: "500000.0000",
        contingentClass: "EQUITY",
        contingentEvidence: "   ",
        code: "BC-2026-01",
      }),
    ).toThrow(CombinationContingentInvalidError);
    expect(() =>
      combinationContingentFloor({
        contingentConsiderationFv: "500000.0000",
        contingentClass: "MEZZANINE",
        contingentEvidence: "x",
        code: "BC-2026-01",
      }),
    ).toThrow(CombinationContingentInvalidError);
  });

  it("THE NCI BAND + THE GOODWILL-METHOD ELECTION (0260 §1's own CHECKs mirrored)", () => {
    const absent = combinationNciFloor({ nciPercentageAtAcquisition: null, goodwillMethod: null });
    expect(absent.nciPercentageAtAcquisition).toBeNull();
    expect(absent.goodwillMethod).toBeNull();
    const shaped = combinationNciFloor({
      nciPercentageAtAcquisition: "20.00",
      goodwillMethod: "PARTIAL",
    });
    expect(shaped.goodwillMethod).toBe("PARTIAL");
    // the out-of-band / over-scale shapes refuse typed
    for (const bad of ["-1.00", "100.01", "33.333", "abc", ""]) {
      expect(() =>
        combinationNciFloor({ nciPercentageAtAcquisition: bad, goodwillMethod: "PARTIAL" }),
      ).toThrow(CombinationNciInvalidError);
    }
    // a present NCI REQUIRES its method election — never a guessed one
    expect(() => combinationNciFloor({ nciPercentageAtAcquisition: "20.00", goodwillMethod: null })).toThrow(
      CombinationNciInvalidError,
    );
    expect(() =>
      combinationNciFloor({ nciPercentageAtAcquisition: "20.00", goodwillMethod: "WHOLE" }),
    ).toThrow(CombinationNciInvalidError);
    // a zero NCI carries no forced method (the CHECK's own letter)
    expect(combinationNciFloor({ nciPercentageAtAcquisition: "0", goodwillMethod: null })).toEqual({
      nciPercentageAtAcquisition: "0",
      goodwillMethod: null,
    });
  });

  it("a malformed currency code refuses typed at the shape floor", async () => {
    const { service } = newService();
    await expect(
      service.createCombination({ ...VALID_CREATE, currencyCode: "DOLLAR" }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationAmountInvalidError);
    expect(insertCombinationMock).not.toHaveBeenCalled();
  });

  it("the pure code floor trims before testing", () => {
    expect(combinationCodeFloor("  BC-2026-01  ")).toBe("BC-2026-01");
  });
});

describe("PHASE-067 W-303 (ii) — THE D-05 EVIDENCE LAW (REQUIRES_VERIFICATION)", () => {
  it("absent, blank, and whitespace-only acquisition evidence refuse typed with ZERO writes", async () => {
    const { service } = newService();
    for (const bad of [undefined, null, "", "   "]) {
      await expect(
        service.createCombination(
          { ...VALID_CREATE, sourceEvidence: bad as unknown as string },
          AUTHOR,
        ),
      ).rejects.toBeInstanceOf(CombinationEvidenceRequiredError);
    }
    expect(insertCombinationMock).not.toHaveBeenCalled();
    expect(findCombinationByCodeMock).not.toHaveBeenCalled();
  });

  it("the worksheet line's evidence law (the ecl_rates class verbatim — no fair value without its cited source)", () => {
    for (const bad of [undefined, null, "", "   "]) {
      expect(() => ppaEvidenceFloor(bad as unknown as string, COMBINATION_ID)).toThrow(
        PpaAllocationEvidenceRequiredError,
      );
    }
    expect(ppaEvidenceFloor("the independent appraisal report 2026-06", COMBINATION_ID)).toBe(
      "the independent appraisal report 2026-06",
    );
  });

  it("a cited acquisition agreement passes the floor verbatim", () => {
    expect(combinationEvidenceFloor("the SPA signed 2026-06-30", "BC-2026-01")).toBe(
      "the SPA signed 2026-06-30",
    );
  });
});

describe("PHASE-067 W-303 (iii) — THE AUTHORING ACT (the valid shape lands DRAFT)", () => {
  it("the row lands DRAFT with created_by = the author (the SoD anchor) + the audit row", async () => {
    const { service, audit } = newService();
    findCombinationByCodeMock.mockResolvedValue(undefined);
    insertCombinationMock.mockResolvedValue(combinationRow());
    const row = await service.createCombination({ ...VALID_CREATE }, AUTHOR);
    expect(row.status).toBe("DRAFT");
    expect(row.createdBy).toBe(AUTHOR);
    expect(insertCombinationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "BC-2026-01",
        acquirerEntityId: ACQUIRER,
        acquireeEntityId: ACQUIREE,
        acquisitionDate: "2026-07-01",
        cashConsideration: "8000000.0000",
        equityConsideration: "2000000.0000",
        contingentConsiderationFv: "500000.0000",
        contingentClass: "LIABILITY",
        nciPercentageAtAcquisition: "20.00",
        goodwillMethod: "PARTIAL",
        sourceEvidence: "the SPA signed 2026-06-30",
        createdBy: AUTHOR,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.combination_created",
        entityType: "business_combination",
        entityId: COMBINATION_ID,
      }),
    );
  });

  it("a taken code refuses typed (the honest conflict — never a silent overwrite)", async () => {
    const { service } = newService();
    findCombinationByCodeMock.mockResolvedValue(combinationRow());
    await expect(service.createCombination({ ...VALID_CREATE }, AUTHOR)).rejects.toBeInstanceOf(
      CombinationCodeConflictError,
    );
    expect(insertCombinationMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-303 (iv) — THE SoD REFUSAL (the author ≠ the approver)", () => {
  it("the author approving their own combination is the typed rejection with ZERO residue (the guarded UPDATE never fires)", async () => {
    const { service, audit } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    await expect(service.approveCombination(COMBINATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      CombinationSodRefusedError,
    );
    expect(approveCombinationMock).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("a different actor approves the combination (the SoD-compliant path — the approval pair lands atomically)", async () => {
    const { service, audit } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    approveCombinationMock.mockResolvedValue(
      combinationRow({ status: "APPROVED", approvedBy: APPROVER, approvedAt: "2026-12-19T10:00:00.000Z", version: 2 }),
    );
    const row = await service.approveCombination(COMBINATION_ID, APPROVER);
    expect(row.status).toBe("APPROVED");
    expect(approveCombinationMock).toHaveBeenCalledWith(COMBINATION_ID, APPROVER);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.combination_approved" }),
    );
  });

  it("a system-authored row (created_by null) approves for any actor (no author to separate from)", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ createdBy: null }));
    approveCombinationMock.mockResolvedValue(combinationRow({ status: "APPROVED", createdBy: null }));
    const row = await service.approveCombination(COMBINATION_ID, APPROVER);
    expect(row.status).toBe("APPROVED");
  });

  it("the SoD error code is COMBINATION_SOD_REFUSED (the typed rejection class)", () => {
    const error = new CombinationSodRefusedError({
      combinationId: COMBINATION_ID,
      createdBy: AUTHOR,
      actorId: AUTHOR,
    });
    expect(error.code).toBe("COMBINATION_SOD_REFUSED");
  });
});

describe("PHASE-067 W-303 (v) — the status ladder (the D-03 register law)", () => {
  it("the DRAFT-only header edit: an APPROVED row's facts are frozen (the typed ladder refusal)", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "APPROVED" }));
    await expect(
      service.updateCombination(COMBINATION_ID, { description: "an edit" }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
    expect(updateCombinationMock).not.toHaveBeenCalled();
  });

  it("a DRAFT row's header edit re-proves every floor over the MERGED shape", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    updateCombinationMock.mockResolvedValue(combinationRow({ cashConsideration: "9000000.0000", version: 2 }));
    const row = await service.updateCombination(
      COMBINATION_ID,
      { cashConsideration: "9000000.0000" },
      AUTHOR,
    );
    expect(row.cashConsideration).toBe("9000000.0000");
    // the floors re-proven over the merged row: a bad amount refuses typed
    await expect(
      service.updateCombination(COMBINATION_ID, { cashConsideration: "-5" }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationAmountInvalidError);
    // the contingent shape re-proven over the merged trio (a nonzero
    // without its class refuses typed)
    await expect(
      service.updateCombination(COMBINATION_ID, { contingentConsiderationFv: "1.0000", contingentClass: null, contingentEvidence: null }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationContingentInvalidError);
    // the D-05 law re-proven over the merged evidence
    await expect(
      service.updateCombination(COMBINATION_ID, { sourceEvidence: "  " }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationEvidenceRequiredError);
    expect(updateCombinationMock).toHaveBeenCalledTimes(1);
  });

  it("the retire terminal: COMPLETED refuses typed (posted facts), DRAFT retires, RETIRED never re-enters", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "COMPLETED" }));
    await expect(service.retireCombination(COMBINATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      CombinationStatusInvalidError,
    );
    expect(retireCombinationMock).not.toHaveBeenCalled();

    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "APPROVED" }));
    retireCombinationMock.mockResolvedValue(combinationRow({ status: "RETIRED", version: 2 }));
    const retired = await service.retireCombination(COMBINATION_ID, AUTHOR);
    expect(retired.status).toBe("RETIRED");

    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "RETIRED" }));
    await expect(service.approveCombination(COMBINATION_ID, APPROVER)).rejects.toBeInstanceOf(
      CombinationStatusInvalidError,
    );
    await expect(service.retireCombination(COMBINATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      CombinationStatusInvalidError,
    );
  });

  it("an unknown id is the honest typed not-found (A7 parity) on every act", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(undefined);
    await expect(service.approveCombination(COMBINATION_ID, APPROVER)).rejects.toBeInstanceOf(
      CombinationNotFoundError,
    );
    await expect(
      service.updateCombination(COMBINATION_ID, { description: "x" }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationNotFoundError);
    await expect(service.retireCombination(COMBINATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      CombinationNotFoundError,
    );
    await expect(service.getCombination(COMBINATION_ID)).rejects.toBeInstanceOf(
      CombinationNotFoundError,
    );
    await expect(service.worksheet(COMBINATION_ID)).rejects.toBeInstanceOf(
      CombinationNotFoundError,
    );
  });

  it("a bad board filter refuses typed (never an empty-board silent pass)", async () => {
    const { service } = newService();
    await expect(service.listCombinations({ status: "ARCHIVED" })).rejects.toBeInstanceOf(
      CombinationStatusInvalidError,
    );
    expect(listCombinationsMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-303 (vi) — THE PPA WORKSHEET (the D-05 worksheet plane + the correction model)", () => {
  const VALID_LINE = {
    assetLiabilityType: "ASSET",
    description: "the acquiree's PPE at fair value",
    carryingAmount: "3000000.0000",
    fairValue: "4200000.0000",
    sourceEvidence: "the independent appraisal report 2026-06",
  } as const;

  it("the line floors: the closed vocabulary + the amounts refuse typed, zero writes", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    await expect(
      service.addAllocation(COMBINATION_ID, { ...VALID_LINE, assetLiabilityType: "EQUITY" }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationInvalidError);
    await expect(
      service.addAllocation(COMBINATION_ID, { ...VALID_LINE, fairValue: "-1" }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationInvalidError);
    await expect(
      service.addAllocation(COMBINATION_ID, { ...VALID_LINE, fairValue: "1.00001" }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationInvalidError);
    expect(insertPpaLineMock).not.toHaveBeenCalled();
    expect(ppaAmountFloor("4200000.0000", "fair value")).toBe("4200000.0000");
  });

  it("THE D-05 LINE LAW: a line without its cited source refuses typed with ZERO writes", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    await expect(
      service.addAllocation(COMBINATION_ID, { ...VALID_LINE, sourceEvidence: "  " }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationEvidenceRequiredError);
    expect(insertPpaLineMock).not.toHaveBeenCalled();
  });

  it("THE APPEND WINDOW: a COMPLETED combination's worksheet is FROZEN (posted facts); a RETIRED one appends nothing", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "COMPLETED" }));
    await expect(service.addAllocation(COMBINATION_ID, { ...VALID_LINE }, AUTHOR)).rejects.toBeInstanceOf(
      PpaAllocationStatusError,
    );
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "RETIRED" }));
    await expect(service.addAllocation(COMBINATION_ID, { ...VALID_LINE }, AUTHOR)).rejects.toBeInstanceOf(
      PpaAllocationStatusError,
    );
    expect(insertPpaLineMock).not.toHaveBeenCalled();
  });

  it("a DRAFT combination appends its line with the audit row; an APPROVED one still appends (the measurement-period posture)", async () => {
    const { service, audit } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    insertPpaLineMock.mockResolvedValue(ppaLineRow() as never);
    const line = await service.addAllocation(COMBINATION_ID, { ...VALID_LINE }, AUTHOR);
    expect(line.lineKind).toBe("ORIGINAL");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.ppa_allocation_added", entityType: "ppa_allocation" }),
    );
    // the APPROVED arm (the IFRS 3 measurement-period posture)
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "APPROVED" }));
    insertPpaLineMock.mockResolvedValue(ppaLineRow({ id: "l2" }) as never);
    const postApproval = await service.addAllocation(COMBINATION_ID, { ...VALID_LINE }, AUTHOR);
    expect(postApproval.lineKind).toBe("ORIGINAL");
  });

  it("THE CORRECTION MODEL: a foreign/unknown line is the honest not-found (A7 parity)", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    findPpaLineByIdMock.mockResolvedValue(undefined);
    await expect(
      service.reverseAllocation(COMBINATION_ID, LINE_ID, { evidence: "the corrected appraisal" }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationNotFoundError);
    // a line of ANOTHER combination renders identically (the same
    // A7 class — never a cross-combination reversal)
    findPpaLineByIdMock.mockResolvedValue(
      ppaLineRow({ combinationId: "another-combination" }) as never,
    );
    await expect(
      service.reverseAllocation(COMBINATION_ID, LINE_ID, { evidence: "the corrected appraisal" }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationNotFoundError);
    expect(insertPpaLineMock).not.toHaveBeenCalled();
  });

  it("THE CORRECTION MODEL: never a reversal of a reversal; never a double reversal", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    // the reversal-of-a-reversal refusal
    findPpaLineByIdMock.mockResolvedValue(
      ppaLineRow({ lineKind: "REVERSAL", reversesLineId: "another-line" }) as never,
    );
    await expect(
      service.reverseAllocation(COMBINATION_ID, LINE_ID, { evidence: "the corrected appraisal" }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaReversalInvalidError);
    // the one-reversal-per-line refusal
    findPpaLineByIdMock.mockResolvedValue(ppaLineRow() as never);
    findReversalForLineMock.mockResolvedValue(ppaLineRow({ lineKind: "REVERSAL" }) as never);
    await expect(
      service.reverseAllocation(COMBINATION_ID, LINE_ID, { evidence: "the corrected appraisal" }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaReversalInvalidError);
    expect(insertPpaLineMock).not.toHaveBeenCalled();
  });

  it("THE CORRECTION MODEL: a valid reversal mirrors the negated line's own axis + figures with the correction's citation", async () => {
    const { service, audit } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    findPpaLineByIdMock.mockResolvedValue(ppaLineRow() as never);
    findReversalForLineMock.mockResolvedValue(undefined);
    insertPpaLineMock.mockResolvedValue(
      ppaLineRow({ lineKind: "REVERSAL", reversesLineId: LINE_ID, id: "rv1" }) as never,
    );
    const reversal = await service.reverseAllocation(
      COMBINATION_ID,
      LINE_ID,
      { evidence: "the corrected appraisal 2026-07" },
      AUTHOR,
    );
    expect(reversal.lineKind).toBe("REVERSAL");
    expect(insertPpaLineMock).toHaveBeenCalledWith(
      expect.objectContaining({
        combinationId: COMBINATION_ID,
        lineKind: "REVERSAL",
        reversesLineId: LINE_ID,
        assetLiabilityType: "ASSET",
        carryingAmount: "3000000.0000",
        fairValue: "4200000.0000",
        sourceEvidence: "the corrected appraisal 2026-07",
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.ppa_allocation_reversed",
        entityType: "ppa_allocation",
      }),
    );
  });

  it("THE WORKSHEET READ: the fold + the consideration total + the REQUIRES_VERIFICATION posture", async () => {
    const { service } = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    listPpaLinesWithVerificationMock.mockResolvedValue([
      ppaLineRow({ id: "l1", requiresVerification: false }),
      ppaLineRow({ id: "l2", assetLiabilityType: "LIABILITY", fairValue: "1000000.0000", requiresVerification: true }),
    ] as never);
    foldPpaTotalsMock.mockResolvedValue({
      assetsFv: "4200000.0000",
      liabilitiesFv: "1000000.0000",
      netIdentifiableAssets: "3200000.0000",
      originalCount: 2,
      reversedCount: 0,
    });
    const worksheet = await service.worksheet(COMBINATION_ID);
    // the consideration total: 8,000,000 + 2,000,000 + 0 + 500,000
    expect(worksheet.considerationTotal).toBe("10500000.0000");
    // the fold passes the store's own SUMs verbatim (never a JS recompute)
    expect(worksheet.totals.netIdentifiableAssets).toBe("3200000.0000");
    // the posture flag: any unverified line keeps the worksheet REQUIRES_VERIFICATION
    expect(worksheet.requiresVerification).toBe(true);
    expect(worksheet.lines).toHaveLength(2);
    // the all-verified arm: the flag clears
    listPpaLinesWithVerificationMock.mockResolvedValue([
      ppaLineRow({ requiresVerification: false }),
    ] as never);
    const verified = await service.worksheet(COMBINATION_ID);
    expect(verified.requiresVerification).toBe(false);
    // the honest empty worksheet: no lines, nothing to verify
    listPpaLinesWithVerificationMock.mockResolvedValue([] as never);
    const empty = await service.worksheet(COMBINATION_ID);
    expect(empty.requiresVerification).toBe(false);
    expect(empty.lines).toEqual([]);
  });
});

describe("PHASE-067 W-303 (vii) — the routes registry (the ledger rows)", () => {
  it("ROUTE_PERMISSIONS carries the ten combination rows on the 0265-seeded keys (nine at W-303 + the W-304 posting act)", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/ifrs/combinations"),
    );
    expect(rows).toHaveLength(10);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/combinations → ifrs.combinations.manage",
      "GET /api/v1/ifrs/combinations → ifrs.combinations.manage",
      "GET /api/v1/ifrs/combinations/:id → ifrs.combinations.manage",
      "PATCH /api/v1/ifrs/combinations/:id → ifrs.combinations.manage",
      "POST /api/v1/ifrs/combinations/:id/approve → ifrs.combinations.approve",
      "POST /api/v1/ifrs/combinations/:id/retire → ifrs.combinations.manage",
      "POST /api/v1/ifrs/combinations/:id/allocations → ifrs.combinations.manage",
      "POST /api/v1/ifrs/combinations/:id/allocations/:lineId/reverse → ifrs.combinations.manage",
      "GET /api/v1/ifrs/combinations/:id/worksheet → ifrs.combinations.manage",
      "POST /api/v1/ifrs/combinations/:id/post → ifrs.combinations.manage",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // ten pin sites carry the dated notes — 1,907 → 1,916 at W-303,
    // 1,916 → 1,917 at W-304).
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows
  });
});
