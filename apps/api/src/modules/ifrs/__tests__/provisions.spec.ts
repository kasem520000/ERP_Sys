import { beforeEach, describe, expect, it, vi } from "vitest";

import { Decimal } from "@erp/domain-core";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  ProvisionsService,
  CONTINGENCY_OUTFLOWS,
  PROVISION_TYPES,
  computeProvisionReleaseSchedule,
  provisionAddMonthsClamped,
  provisionAmountFloor,
  provisionChecklistFloor,
  provisionChecklistMissing,
  provisionCodeFloor,
  provisionDescriptionFloor,
  provisionEvidenceFloor,
  provisionMeasurementBasisFloor,
  provisionMovementSignFloor,
  provisionTypeFloor,
} from "../application/provisions-service";
import {
  ContingencyCodeConflictError,
  ContingencyCodeInvalidError,
  ContingencyEvidenceRequiredError,
  ContingencyNatureInvalidError,
  ContingencyNotFoundError,
  ContingencyOutflowInvalidError,
  ContingencyStatusInvalidError,
  ProvisionAmountInvalidError,
  ProvisionBalanceInvalidError,
  ProvisionChecklistIncompleteError,
  ProvisionChecklistInvalidError,
  ProvisionCodeConflictError,
  ProvisionCodeInvalidError,
  ProvisionEvidenceRequiredError,
  ProvisionMeasurementBasisRequiredError,
  ProvisionMovementKindInvalidError,
  ProvisionMovementNotFoundError,
  ProvisionMovementStateError,
  ProvisionNotFoundError,
  ProvisionReleaseIncompleteError,
  ProvisionScheduleInvalidError,
  ProvisionStatusInvalidError,
  ProvisionTypeInvalidError,
  ProvisionWarrantyLinkInvalidError,
} from "../domain/ifrs-errors";
import type {
  ContingencyRow,
  InsertContingencyInput,
  InsertProvisionInput,
  ProvisionMovementRow,
  ProvisionRow,
} from "../infrastructure/provisions.store";

/**
 * PHASE-066 (W-292 — T-07, CR-42, L2-11/IAS 37) · `provisions.spec` —
 * THE PROVISIONS + CONTINGENCIES SERVICE's unit battery (the unit law:
 * no DB, no Nest container — the grants.spec + goodwill.spec
 * precedents: the store planes + the 039 warranty seam + the
 * base-currency reader faked, the service constructed direct with the
 * audit + posting mocks):
 *
 * - (i) THE PURE FLOORS (the code shape, **THE CLOSED IAS 37
 *   TAXONOMY**, the measured-amount shape, **THE MEASUREMENT-BASIS
 *   LAW**, the checklist shape + the BR-110 missing fold, **THE D-05
 *   EVIDENCE LAW**, the kind↔sign law, the month-clamping law);
 * - (ii) THE D-06 SCHEDULE COMPUTATION (the straight-line monthly
 *   rows, the Decimal-exact remainder-on-the-last split — Σ rows = the
 *   amount EXACTLY, the month-anniversary due dates with day
 *   clamping, the contiguous period windows);
 * - (iii) **THE AUTHORING ACT** (the row lands DRAFT with ZERO
 *   journals; the D-05 evidence refusal; the code conflict; the
 *   taxonomy floor; **THE D-14 WARRANTY-LINK LAW** — a non-warranty
 *   row carries no link, a warranty row's link MUST resolve on the
 *   039 register);
 * - (iv) **THE BR-110 RECOGNITION ACT** (the incomplete trio REFUSES
 *   typed with ZERO posts — the row stays DRAFT; the green act posts
 *   the ADDITION through the engine seam [DR PROVISION_EXPENSE · CR
 *   PROVISION_LIABILITY at the measured amount] + lands the first
 *   append-only movement fact + flips DRAFT → ACTIVE; the base-currency
 *   law);
 * - (v) **THE D-03 MOVEMENT ACT** (the four kinds' journal shapes
 *   through the engine; **THE REVERSAL** — the negation COMPUTED from
 *   the reversed row + the mirror journal + the reversal-of-a-reversal
 *   refusal; **THE BALANCE FLOOR** — never below zero, zero writes;
 *   the DRAFT-provision refusal);
 * - (vi) **THE D-06 MANUAL RELEASE LADDER** (the schedule step posts
 *   the SAME journal shape at the computed row's amount; the
 *   next-pending derivation; the seq band; the complete refusal; the
 *   schedule view's posted/pending flags + the engine-derived totals);
 * - (vii) **THE TERMINALS** (the honest completion — the folded
 *   balance EXACTLY zero, the outstanding-balance refusal; the
 *   DRAFT-only retire);
 * - (viii) **THE CONTINGENCIES REGISTER** (the CRUD + the vocabulary
 *   floors + the status ladder — **THE DISCLOSURE-ONLY LAW: the
 *   posting seam is NEVER called through the whole lifecycle, zero
 *   journals**);
 * - (ix) **THE D-14 WARRANTY DERIVATION** (the 039 rows surfaced as
 *   the register's WARRANTY-type read model — derived, never
 *   re-posted, ZERO writes; the read-only tie check: a dangling link
 *   surfaces tied: false, never auto-repaired);
 * - (x) THE ROUTES REGISTRY (the nineteen rows on the 0253-seeded
 *   keys, the disclosures-read split) + the standing count pin.
 */

// The mocked store plane (the grants.spec shape): every function
// faked; the service's module-level import binds here.
vi.mock("../infrastructure/provisions.store", () => ({
  insertProvision: vi.fn(),
  findProvisionByCode: vi.fn(),
  findProvisionById: vi.fn(),
  listProvisions: vi.fn(),
  updateProvision: vi.fn(),
  markProvisionRecognized: vi.fn(),
  markProvisionReleased: vi.fn(),
  markProvisionRetired: vi.fn(),
  insertProvisionMovement: vi.fn(),
  findProvisionMovementById: vi.fn(),
  listProvisionMovements: vi.fn(),
  countProvisionMovements: vi.fn(),
  sumProvisionBalance: vi.fn(),
  sumReleasedScheduleDebits: vi.fn(),
  findRecognitionMovement: vi.fn(),
  listPostedScheduleReleases: vi.fn(),
  insertContingency: vi.fn(),
  findContingencyByCode: vi.fn(),
  findContingencyById: vi.fn(),
  listContingencies: vi.fn(),
  updateContingency: vi.fn(),
  activateContingency: vi.fn(),
  resolveContingency: vi.fn(),
  retireContingency: vi.fn(),
}));

// THE 039 WARRANTY SEAM (the D-14 derivation's own read plane — the
// sales returns.store's warranty functions, faked here: the derivation
// reads the 039 register through its existing machinery, never
// re-implemented).
vi.mock("../../sales/infrastructure/returns.store", () => ({
  findWarrantyById: vi.fn(),
  listWarranties: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/provisions.store";
import * as salesWarrantyStore from "../../sales/infrastructure/returns.store";

const insertProvisionMock = vi.mocked(store.insertProvision);
const findProvisionByCodeMock = vi.mocked(store.findProvisionByCode);
const findProvisionByIdMock = vi.mocked(store.findProvisionById);
const listProvisionsMock = vi.mocked(store.listProvisions);
const updateProvisionMock = vi.mocked(store.updateProvision);
const markProvisionRecognizedMock = vi.mocked(store.markProvisionRecognized);
const markProvisionReleasedMock = vi.mocked(store.markProvisionReleased);
const markProvisionRetiredMock = vi.mocked(store.markProvisionRetired);
const insertProvisionMovementMock = vi.mocked(store.insertProvisionMovement);
const findProvisionMovementByIdMock = vi.mocked(store.findProvisionMovementById);
const listProvisionMovementsMock = vi.mocked(store.listProvisionMovements);
const countProvisionMovementsMock = vi.mocked(store.countProvisionMovements);
const sumProvisionBalanceMock = vi.mocked(store.sumProvisionBalance);
const sumReleasedScheduleDebitsMock = vi.mocked(store.sumReleasedScheduleDebits);
const findRecognitionMovementMock = vi.mocked(store.findRecognitionMovement);
const listPostedScheduleReleasesMock = vi.mocked(store.listPostedScheduleReleases);
const insertContingencyMock = vi.mocked(store.insertContingency);
const findContingencyByCodeMock = vi.mocked(store.findContingencyByCode);
const findContingencyByIdMock = vi.mocked(store.findContingencyById);
const listContingenciesMock = vi.mocked(store.listContingencies);
const updateContingencyMock = vi.mocked(store.updateContingency);
const activateContingencyMock = vi.mocked(store.activateContingency);
const resolveContingencyMock = vi.mocked(store.resolveContingency);
const retireContingencyMock = vi.mocked(store.retireContingency);
const salesFindWarrantyByIdMock = vi.mocked(salesWarrantyStore.findWarrantyById);
const salesListWarrantiesMock = vi.mocked(salesWarrantyStore.listWarranties);

const ACTOR = "29200000-0000-4000-8000-0000000000aa";
const PROVISION_ID = "29200000-0000-4000-8000-0000000000p1";
const MOVEMENT_ID = "29200000-0000-4000-8000-0000000000m1";
const WARRANTY_ID = "29200000-0000-4000-8000-0000000000w1";

const COMPLETE_TRIO = {
  presentObligation: true,
  probableOutflow: true,
  reliableEstimate: true,
} as const;

function provisionRow(overrides?: Partial<ProvisionRow>): ProvisionRow {
  return {
    id: PROVISION_ID,
    code: "PRV-LIT-01",
    type: "litigation",
    description: "the product-liability claim",
    measurementBasis: "the counsel's expected-value assessment over the two open claims",
    amount: "12000.0000",
    currencyCode: "SAR",
    recognitionChecklist: COMPLETE_TRIO,
    sourceEvidence: "the W-292 fixture: the counsel's letter 2026/37",
    warrantyLink: null,
    status: "DRAFT",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

function movementRow(overrides?: Partial<ProvisionMovementRow>): ProvisionMovementRow {
  return {
    id: MOVEMENT_ID,
    provisionId: PROVISION_ID,
    provisionCode: "PRV-LIT-01",
    kind: "ADDITION",
    amount: "12000.0000",
    journalId: "29200000-0000-4000-8000-0000000000j1",
    journalEntryNo: "JE-0001",
    journalOperation: "recognize",
    journalEntryDate: "2026-12-19",
    note: "the BR-110 recognition addition",
    movedAt: "2026-12-19T00:00:00.000Z",
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

function contingencyRow(overrides?: Partial<ContingencyRow>): ContingencyRow {
  return {
    id: "29200000-0000-4000-8000-0000000000c1",
    code: "CTG-01",
    nature: "the patent-infringement claim",
    description: "the competitor's claim letter — possible obligation, remote outflow",
    possibleOutflow: "REMOTE",
    amountEstimate: null,
    currencyCode: "SAR",
    sourceEvidence: "the W-292 fixture: the claim letter 2026/11",
    status: "DRAFT",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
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
    service: new ProvisionsService(audit as never, { post } as never),
  };
}

/** The engine's own post result shape. */
function posted(journalEntryId = "29200000-0000-4000-8000-0000000000j9") {
  return { journalEntryId, entryNo: "JE-0099" };
}

const VALID_CREATE = {
  code: "PRV-LIT-01",
  type: "LITIGATION",
  description: "the product-liability claim",
  measurementBasis: "the counsel's expected-value assessment over the two open claims",
  amount: "12000.0000",
  currencyCode: "SAR",
  recognitionChecklist: COMPLETE_TRIO,
  evidence: "the W-292 fixture: the counsel's letter 2026/37",
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  countProvisionMovementsMock.mockResolvedValue(0);
  sumProvisionBalanceMock.mockResolvedValue("0");
  sumReleasedScheduleDebitsMock.mockResolvedValue("0");
  listPostedScheduleReleasesMock.mockResolvedValue([]);
  salesListWarrantiesMock.mockResolvedValue([]);
});

describe("PHASE-066 W-292 (i) — the pure floors", () => {
  it("the code shape floor trims + validates (the ^[A-Z0-9._-]{2,40}$ class)", () => {
    expect(provisionCodeFloor("  PRV-LIT-01 ")).toBe("PRV-LIT-01");
    expect(() => provisionCodeFloor("prv")).toThrow(ProvisionCodeInvalidError);
    expect(() => provisionCodeFloor("")).toThrow(ProvisionCodeInvalidError);
    expect(() => provisionCodeFloor("TOO_LONG_FOR_THE_REGISTER_CODE_SHAPE_9999")).toThrow(
      ProvisionCodeInvalidError,
    );
  });

  it("THE CLOSED IAS 37 TAXONOMY — every vocabulary member maps to its table value; the outsider refuses typed", () => {
    for (const type of PROVISION_TYPES) {
      expect(() => provisionTypeFloor(type)).not.toThrow();
    }
    expect(provisionTypeFloor("WARRANTY")).toBe("warranty");
    expect(provisionTypeFloor("ONEROUS_CONTRACT")).toBe("onerous_contract");
    expect(() => provisionTypeFloor("PROVISION")).toThrow(ProvisionTypeInvalidError);
    expect(() => provisionTypeFloor("warranty" as never)).toThrow(ProvisionTypeInvalidError);
  });

  it("the description + measurement-basis + amount floors", () => {
    expect(provisionDescriptionFloor(" the claim ")).toBe("the claim");
    expect(() => provisionDescriptionFloor("  ")).toThrow(ProvisionAmountInvalidError);
    expect(provisionMeasurementBasisFloor("the expected-value method over the open claims")).toBe(
      "the expected-value method over the open claims",
    );
    expect(() => provisionMeasurementBasisFloor(null)).toThrow(
      ProvisionMeasurementBasisRequiredError,
    );
    expect(() => provisionMeasurementBasisFloor("   ")).toThrow(
      ProvisionMeasurementBasisRequiredError,
    );
    expect(provisionAmountFloor("12000.0000")).toBe("12000.0000");
    expect(() => provisionAmountFloor("0")).toThrow(ProvisionAmountInvalidError);
    expect(() => provisionAmountFloor("-1.0000")).toThrow(ProvisionAmountInvalidError);
    expect(() => provisionAmountFloor("12000.00001")).toThrow(ProvisionAmountInvalidError);
  });

  it("THE BR-110 CHECKLIST FLOOR + THE MISSING FOLD — the trio is a boolean object; completeness = all three true", () => {
    expect(provisionChecklistFloor(null)).toEqual({
      presentObligation: false,
      probableOutflow: false,
      reliableEstimate: false,
    });
    expect(provisionChecklistFloor(COMPLETE_TRIO)).toEqual(COMPLETE_TRIO);
    expect(() => provisionChecklistFloor("yes")).toThrow(ProvisionChecklistInvalidError);
    expect(() => provisionChecklistFloor([])).toThrow(ProvisionChecklistInvalidError);
    expect(() => provisionChecklistFloor({ presentObligation: "yes" })).toThrow(
      ProvisionChecklistInvalidError,
    );
    expect(() => provisionChecklistFloor({ presentObligation: true })).toThrow(
      ProvisionChecklistInvalidError,
    );
    // the missing fold — IAS 37.14's own trio.
    expect(provisionChecklistMissing(null)).toEqual([
      "presentObligation",
      "probableOutflow",
      "reliableEstimate",
    ]);
    expect(provisionChecklistMissing(COMPLETE_TRIO)).toEqual([]);
    expect(
      provisionChecklistMissing({ presentObligation: true, probableOutflow: false, reliableEstimate: true }),
    ).toEqual(["probableOutflow"]);
  });

  it("THE D-05 EVIDENCE FLOOR — no provision without its cited source", () => {
    expect(provisionEvidenceFloor("the counsel's letter 2026/37", "PRV-LIT-01")).toBe(
      "the counsel's letter 2026/37",
    );
    expect(() => provisionEvidenceFloor(null, "PRV-LIT-01")).toThrow(ProvisionEvidenceRequiredError);
    expect(() => provisionEvidenceFloor("   ", "PRV-LIT-01")).toThrow(ProvisionEvidenceRequiredError);
  });

  it("THE KIND↔SIGN LAW — the four row kinds are structurally disjoint; the REVERSAL carries no caller amount", () => {
    expect(provisionMovementSignFloor("ADDITION", "1000.0000")).toBe("1000.0000");
    expect(provisionMovementSignFloor("USE", "-400.0000")).toBe("-400.0000");
    expect(provisionMovementSignFloor("RELEASE", "-600.0000")).toBe("-600.0000");
    expect(() => provisionMovementSignFloor("ADDITION", "-1000.0000")).toThrow(
      ProvisionMovementKindInvalidError,
    );
    expect(() => provisionMovementSignFloor("USE", "400.0000")).toThrow(
      ProvisionMovementKindInvalidError,
    );
    expect(() => provisionMovementSignFloor("RELEASE", "600.0000")).toThrow(
      ProvisionMovementKindInvalidError,
    );
    expect(() => provisionMovementSignFloor("ADDITION", "0.0000")).toThrow(
      ProvisionMovementKindInvalidError,
    );
    expect(() => provisionMovementSignFloor("REVERSAL", "-600.0000")).toThrow(
      ProvisionMovementKindInvalidError,
    );
  });

  it("the month-clamping law (Jan 31 + 1 = Feb 28/29 — never a March roll-over)", () => {
    expect(provisionAddMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(provisionAddMonthsClamped("2028-01-31", 1)).toBe("2028-02-29");
    expect(provisionAddMonthsClamped("2026-12-15", 3)).toBe("2027-03-15");
  });
});

describe("PHASE-066 W-292 (ii) — THE D-06 SCHEDULE COMPUTATION (the schedule contract)", () => {
  it("the straight-line rows: Σ rows = the amount EXACTLY (the remainder on the last row), the clamped month anniversaries", () => {
    const rows = computeProvisionReleaseSchedule({
      amount: "10000.0000",
      releaseMonths: 3,
      recognitionDate: "2026-01-31",
    });
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.amount)).toEqual(["3333.3333", "3333.3333", "3333.3334"]);
    const total = rows.reduce((acc, row) => acc.plus(row.amount), new Decimal(0));
    expect(total.toFixed(4)).toBe("10000.0000");
    expect(rows[0]).toMatchObject({
      seq: 1,
      periodStart: "2026-01-31",
      periodEnd: "2026-02-28",
      dueDate: "2026-02-28",
    });
    expect(rows[1]).toMatchObject({ seq: 2, periodStart: "2026-02-28", dueDate: "2026-03-31" });
    expect(rows[2]).toMatchObject({ seq: 3, periodStart: "2026-03-31", dueDate: "2026-04-30" });
  });

  it("the single-row schedule carries the whole amount (never a phantom split)", () => {
    const rows = computeProvisionReleaseSchedule({
      amount: "750.0000",
      releaseMonths: 1,
      recognitionDate: "2026-06-01",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ seq: 1, amount: "750.0000", dueDate: "2026-07-01" });
  });

  it("the span + date floors refuse typed", () => {
    expect(() =>
      computeProvisionReleaseSchedule({
        amount: "1000.0000",
        releaseMonths: 0,
        recognitionDate: "2026-01-01",
      }),
    ).toThrow(ProvisionScheduleInvalidError);
    expect(() =>
      computeProvisionReleaseSchedule({
        amount: "1000.0000",
        releaseMonths: 601,
        recognitionDate: "2026-01-01",
      }),
    ).toThrow(ProvisionScheduleInvalidError);
    expect(() =>
      computeProvisionReleaseSchedule({
        amount: "1000.0000",
        releaseMonths: 12,
        recognitionDate: "2027-02-30",
      }),
    ).toThrow(ProvisionScheduleInvalidError);
  });
});

describe("PHASE-066 W-292 (iii) — THE AUTHORING ACT (the register's own D-05 + D-14 laws)", () => {
  it("the valid shape lands DRAFT with created_by = the author + the audit row", async () => {
    const { service, audit } = newService();
    findProvisionByCodeMock.mockResolvedValue(undefined);
    insertProvisionMock.mockImplementation(async (input: InsertProvisionInput) =>
      provisionRow({ ...input, status: "DRAFT" }),
    );
    const row = await service.createProvision(VALID_CREATE, ACTOR);
    expect(row.status).toBe("DRAFT");
    expect(row.type).toBe("litigation");
    expect(insertProvisionMock).toHaveBeenCalledWith({
      code: "PRV-LIT-01",
      type: "litigation",
      description: "the product-liability claim",
      measurementBasis: "the counsel's expected-value assessment over the two open claims",
      amount: "12000.0000",
      currencyCode: "SAR",
      recognitionChecklist: COMPLETE_TRIO,
      sourceEvidence: "the W-292 fixture: the counsel's letter 2026/37",
      warrantyLink: null,
      createdBy: ACTOR,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.provision_created", entityId: row.id }),
    );
  });

  it("THE D-05 LAW: absent/blank evidence refuses typed with ZERO writes", async () => {
    const { service } = newService();
    await expect(
      service.createProvision({ ...VALID_CREATE, evidence: null }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionEvidenceRequiredError);
    await expect(
      service.createProvision({ ...VALID_CREATE, evidence: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionEvidenceRequiredError);
    expect(insertProvisionMock).not.toHaveBeenCalled();
  });

  it("the taxonomy + amount + basis floors refuse typed with ZERO writes", async () => {
    const { service } = newService();
    await expect(
      service.createProvision({ ...VALID_CREATE, type: "PROVISION" }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionTypeInvalidError);
    await expect(
      service.createProvision({ ...VALID_CREATE, amount: "0.0000" }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionAmountInvalidError);
    await expect(
      service.createProvision({ ...VALID_CREATE, measurementBasis: "  " }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionMeasurementBasisRequiredError);
    expect(insertProvisionMock).not.toHaveBeenCalled();
  });

  it("THE CODE CONFLICT refuses typed (the honest conflict at the service)", async () => {
    const { service } = newService();
    findProvisionByCodeMock.mockResolvedValue(provisionRow());
    await expect(service.createProvision(VALID_CREATE, ACTOR)).rejects.toBeInstanceOf(
      ProvisionCodeConflictError,
    );
  });

  it("the DRAFT-only metadata edit: the trio may be COMPLETED here so the BR-110 gate opens at the recognition act", async () => {
    const { service } = newService();
    findProvisionByIdMock.mockResolvedValue(
      provisionRow({
        recognitionChecklist: { presentObligation: true, probableOutflow: false, reliableEstimate: true },
      }),
    );
    updateProvisionMock.mockResolvedValue(provisionRow({ version: 2 }));
    const updated = await service.updateProvision(
      PROVISION_ID,
      { recognitionChecklist: COMPLETE_TRIO },
      ACTOR,
    );
    expect(updated.version).toBe(2);
    expect(updateProvisionMock).toHaveBeenCalledWith(PROVISION_ID, {
      recognitionChecklist: COMPLETE_TRIO,
    });
    // an ACTIVE row's facts are frozen behind its posted journals.
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    await expect(
      service.updateProvision(PROVISION_ID, { description: "the active edit probe" }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionStatusInvalidError);
    expect(updateProvisionMock).toHaveBeenCalledTimes(1);
  });

  it("THE D-14 WARRANTY-LINK LAW: a non-warranty row carries NO link; a warranty row's link MUST resolve on the 039 register", async () => {
    const { service } = newService();
    // a non-warranty row carrying a link REFUSES typed (never a
    // silently-ignored field).
    await expect(
      service.createProvision({ ...VALID_CREATE, warrantyLink: WARRANTY_ID }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionWarrantyLinkInvalidError);
    // a warranty row with an unresolved link REFUSES typed.
    salesFindWarrantyByIdMock.mockResolvedValue(undefined);
    await expect(
      service.createProvision(
        { ...VALID_CREATE, type: "WARRANTY", warrantyLink: WARRANTY_ID },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ProvisionWarrantyLinkInvalidError);
    expect(insertProvisionMock).not.toHaveBeenCalled();
    // a warranty row with a resolved link authors cleanly (the D-14
    // tie by construction).
    salesFindWarrantyByIdMock.mockResolvedValue({
      id: WARRANTY_ID,
      status: "ACTIVE",
    } as never);
    findProvisionByCodeMock.mockResolvedValue(undefined);
    insertProvisionMock.mockImplementation(async (input: InsertProvisionInput) =>
      provisionRow({ ...input, type: "warranty", warrantyLink: WARRANTY_ID }),
    );
    const row = await service.createProvision(
      { ...VALID_CREATE, type: "WARRANTY", warrantyLink: WARRANTY_ID },
      ACTOR,
    );
    expect(row.warrantyLink).toBe(WARRANTY_ID);
  });
});

describe("PHASE-066 W-292 (iv) — THE BR-110 RECOGNITION ACT (the present-obligation checklist gate)", () => {
  it("THE INCOMPLETE TRIO REFUSES TYPED with ZERO journals — the row stays DRAFT", async () => {
    const { service, post } = newService();
    findProvisionByIdMock.mockResolvedValue(
      provisionRow({
        recognitionChecklist: { presentObligation: true, probableOutflow: false, reliableEstimate: true },
      }),
    );
    await expect(
      service.recognizeProvision(PROVISION_ID, {}, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionChecklistIncompleteError);
    expect(post).not.toHaveBeenCalled();
    expect(insertProvisionMovementMock).not.toHaveBeenCalled();
    expect(markProvisionRecognizedMock).not.toHaveBeenCalled();
    // the missing trio surfaces in the refusal itself (IAS 37.14's own letter).
    const absent = provisionRow({ recognitionChecklist: null });
    findProvisionByIdMock.mockResolvedValue(absent);
    await expect(service.recognizeProvision(PROVISION_ID, {}, ACTOR)).rejects.toThrow(
      /probableOutflow/,
    );
  });

  it("the green act posts THE ADDITION through the engine + lands the first movement fact + flips DRAFT → ACTIVE", async () => {
    const { service, post, audit } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow());
    post.mockResolvedValue(posted());
    markProvisionRecognizedMock.mockResolvedValue(provisionRow({ status: "ACTIVE", version: 2 }));
    insertProvisionMovementMock.mockResolvedValue(
      movementRow({ kind: "ADDITION", amount: "12000.0000" }),
    );
    const result = await service.recognizeProvision(
      PROVISION_ID,
      { recognitionDate: "2026-12-19" },
      ACTOR,
    );
    expect(result.provision.status).toBe("ACTIVE");
    expect(result.balance).toBe("0.0000"); // the folded balance after the ADDITION (the mock returns "0")
    // THE ENGINE SEAM (the D-04 monopoly): the ADDITION journal — DR
    // PROVISION_EXPENSE · CR PROVISION_LIABILITY at the measured
    // amount, the INV-013 recognize key.
    expect(post).toHaveBeenCalledTimes(1);
    const spec = post.mock.calls[0]![0] as never as {
      source: { docType: string; docId: string; operation: string };
      entryDate: string;
      lines: { purpose?: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({
      docType: "provision",
      docId: PROVISION_ID,
      operation: "recognize",
    });
    expect(spec.entryDate).toBe("2026-12-19");
    // the mapped-lines comparison (the W-289/W-290 precedent: the raw
    // spec lines carry their bilingual memo objects — map to the legs).
    expect(
      spec.lines.map((line) => ({ purpose: line.purpose, direction: line.direction, amount: line.amount })),
    ).toEqual([
      { purpose: "PROVISION_EXPENSE", direction: "DEBIT", amount: "12000.0000" },
      { purpose: "PROVISION_LIABILITY", direction: "CREDIT", amount: "12000.0000" },
    ]);
    // THE FIRST LEDGER FACT (the ADDITION movement, journal-linked).
    expect(insertProvisionMovementMock).toHaveBeenCalledWith(
      expect.objectContaining({
        provisionId: PROVISION_ID,
        kind: "ADDITION",
        amount: "12000.0000",
        journalId: "29200000-0000-4000-8000-0000000000j9",
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.provision_recognized" }),
    );
  });

  it("the ladder + base-currency floors refuse typed with ZERO posts", async () => {
    const { service, post } = newService();
    // only a DRAFT row recognizes.
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    await expect(service.recognizeProvision(PROVISION_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      ProvisionStatusInvalidError,
    );
    // the base-currency law.
    findProvisionByIdMock.mockResolvedValue(provisionRow({ currencyCode: "USD" }));
    await expect(service.recognizeProvision(PROVISION_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      ProvisionMovementStateError,
    );
    // the D-05 belt at the posting plane: a missing evidence refuses.
    findProvisionByIdMock.mockResolvedValue(provisionRow({ sourceEvidence: null }));
    await expect(service.recognizeProvision(PROVISION_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      ProvisionEvidenceRequiredError,
    );
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-292 (v) — THE D-03 MOVEMENT ACT (the append-only ledger)", () => {
  it("the USE + RELEASE + top-up ADDITION post their own journal shapes through the engine", async () => {
    const { service, post } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    sumProvisionBalanceMock.mockResolvedValue("12000.0000");
    insertProvisionMovementMock.mockResolvedValue(movementRow());
    post.mockResolvedValue(posted());

    // THE USE: DR LIABILITY · CR EXPENSE at the consumed magnitude.
    insertProvisionMovementMock.mockResolvedValue(
      movementRow({ kind: "USE", amount: "-4000.0000" }),
    );
    const use = await service.postProvisionMovement(
      PROVISION_ID,
      { kind: "USE", amount: "-4000.0000", movedAt: "2026-12-20" },
      ACTOR,
    );
    expect(use.movement.amount).toBe("-4000.0000");
    const spec = post.mock.calls[0]![0] as never as {
      source: { operation: string };
      lines: { purpose?: string; direction: string; amount: string }[];
    };
    const legs = (call: number) =>
      ((post.mock.calls[call]![0] as never as { lines: { purpose?: string; direction: string; amount: string }[] })
        .lines)
        .map((line) => ({ purpose: line.purpose, direction: line.direction, amount: line.amount }));
    expect(legs(0)).toEqual([
      { purpose: "PROVISION_LIABILITY", direction: "DEBIT", amount: "4000.0000" },
      { purpose: "PROVISION_EXPENSE", direction: "CREDIT", amount: "4000.0000" },
    ]);
    // THE INV-013 MOVE KEY (the consume_{seq} house precedent — the
    // ledger's count+1 ordinal, never the uuid: the 0011
    // operation-shape band forbids hyphens + 30+ chars).
    expect(spec.source.operation).toBe("move_1");

    // THE top-up ADDITION: DR EXPENSE · CR LIABILITY.
    await service.postProvisionMovement(
      PROVISION_ID,
      { kind: "ADDITION", amount: "500.0000", movedAt: "2026-12-21" },
      ACTOR,
    );
    expect(legs(1)).toEqual([
      { purpose: "PROVISION_EXPENSE", direction: "DEBIT", amount: "500.0000" },
      { purpose: "PROVISION_LIABILITY", direction: "CREDIT", amount: "500.0000" },
    ]);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("THE REVERSAL: the negation COMPUTED from the reversed row + the mirror journal; the reversal-of-a-reversal refuses typed", async () => {
    const { service, post } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    sumProvisionBalanceMock.mockResolvedValue("8000.0000");
    insertProvisionMovementMock.mockResolvedValue(
      movementRow({ kind: "REVERSAL", amount: "4000.0000" }),
    );
    post.mockResolvedValue(posted());
    // reversing a USE of -4000 → the REVERSAL row carries +4000, the
    // ADDITION-shaped mirror journal (DR EXPENSE · CR LIABILITY).
    findProvisionMovementByIdMock.mockResolvedValue(
      movementRow({ kind: "USE", amount: "-4000.0000" }),
    );
    const reversal = await service.postProvisionMovement(
      PROVISION_ID,
      { kind: "REVERSAL", reversesMovementId: MOVEMENT_ID, movedAt: "2026-12-22" },
      ACTOR,
    );
    expect(reversal.movement.amount).toBe("4000.0000");
    const spec = post.mock.calls[0]![0] as never as {
      source: { operation: string };
      lines: { purpose?: string; direction: string; amount: string }[];
    };
    expect(
      spec.lines.map((line) => ({ purpose: line.purpose, direction: line.direction, amount: line.amount })),
    ).toEqual([
      { purpose: "PROVISION_EXPENSE", direction: "DEBIT", amount: "4000.0000" },
      { purpose: "PROVISION_LIABILITY", direction: "CREDIT", amount: "4000.0000" },
    ]);
    // the reversal-of-a-reversal REFUSES typed (the correction plane
    // never ping-pongs).
    findProvisionMovementByIdMock.mockResolvedValue(
      movementRow({ kind: "REVERSAL", amount: "4000.0000" }),
    );
    await expect(
      service.postProvisionMovement(
        PROVISION_ID,
        { kind: "REVERSAL", reversesMovementId: MOVEMENT_ID },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ProvisionMovementKindInvalidError);
    // a foreign movement id refuses typed (A7 parity class).
    findProvisionMovementByIdMock.mockResolvedValue(
      movementRow({ provisionId: "29200000-0000-4000-8000-0000000000p2" }),
    );
    await expect(
      service.postProvisionMovement(
        PROVISION_ID,
        { kind: "REVERSAL", reversesMovementId: MOVEMENT_ID },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ProvisionMovementNotFoundError);
  });

  it("THE BALANCE FLOOR: a movement that would over-draw the folded balance refuses typed with ZERO writes", async () => {
    const { service, post } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    sumProvisionBalanceMock.mockResolvedValue("3000.0000");
    await expect(
      service.postProvisionMovement(
        PROVISION_ID,
        { kind: "USE", amount: "-4000.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ProvisionBalanceInvalidError);
    expect(post).not.toHaveBeenCalled();
    expect(insertProvisionMovementMock).not.toHaveBeenCalled();
  });

  it("the state + sign + vocabulary floors refuse typed with ZERO writes", async () => {
    const { service, post } = newService();
    // a DRAFT provision never takes a movement.
    findProvisionByIdMock.mockResolvedValue(provisionRow());
    await expect(
      service.postProvisionMovement(PROVISION_ID, { kind: "USE", amount: "-100.0000" }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionMovementStateError);
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    // the kind↔sign law at the seam.
    await expect(
      service.postProvisionMovement(PROVISION_ID, { kind: "USE", amount: "4000.0000" }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionMovementKindInvalidError);
    // the unknown kind refuses typed.
    await expect(
      service.postProvisionMovement(
        PROVISION_ID,
        { kind: "TRANSFER", amount: "-4000.0000" } as never,
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ProvisionMovementKindInvalidError);
    // the base-currency law rides the movement plane verbatim.
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE", currencyCode: "USD" }));
    await expect(
      service.postProvisionMovement(PROVISION_ID, { kind: "USE", amount: "-4000.0000" }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionMovementStateError);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-292 (vi) — THE D-06 MANUAL RELEASE LADDER (the schedule contract's own seam)", () => {
  it("the schedule step posts the SAME journal shape at the computed row's amount + lands the RELEASE fact", async () => {
    const { service, post } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    findRecognitionMovementMock.mockResolvedValue(
      movementRow({ kind: "ADDITION", journalOperation: "recognize", journalEntryDate: "2026-12-19" }),
    );
    sumProvisionBalanceMock.mockResolvedValue("12000.0000");
    insertProvisionMovementMock.mockResolvedValue(
      movementRow({ kind: "RELEASE", amount: "-4000.0000" }),
    );
    post.mockResolvedValue(posted());
    const result = await service.releaseProvisionScheduleRow(
      PROVISION_ID,
      { releaseMonths: 3 },
      ACTOR,
    );
    expect(result.row).toMatchObject({ seq: 1, amount: "4000.0000", dueDate: "2027-01-19" });
    expect(result.movement.amount).toBe("-4000.0000");
    const spec = post.mock.calls[0]![0] as never as {
      source: { docType: string; docId: string; operation: string };
      entryDate: string;
      lines: { purpose?: string; direction: string; amount: string }[];
    };
    // THE INV-013 single-use release key (the fee_{seq} house precedent).
    expect(spec.source).toEqual({
      docType: "provision",
      docId: PROVISION_ID,
      operation: "release_1",
    });
    expect(spec.entryDate).toBe("2027-01-19"); // the row's own due date
    expect(
      spec.lines.map((line) => ({ purpose: line.purpose, direction: line.direction, amount: line.amount })),
    ).toEqual([
      { purpose: "PROVISION_LIABILITY", direction: "DEBIT", amount: "4000.0000" },
      { purpose: "PROVISION_EXPENSE", direction: "CREDIT", amount: "4000.0000" },
    ]);
  });

  it("the next-pending derivation + the seq band + the complete refusal + the balance floor", async () => {
    const { service, post } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    findRecognitionMovementMock.mockResolvedValue(
      movementRow({ kind: "ADDITION", journalOperation: "recognize", journalEntryDate: "2026-12-19" }),
    );
    sumProvisionBalanceMock.mockResolvedValue("12000.0000");
    // the explicit out-of-band seq refuses typed.
    await expect(
      service.releaseProvisionScheduleRow(PROVISION_ID, { releaseMonths: 3, seq: 4 }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionScheduleInvalidError);
    // the complete schedule refuses typed (the honest completion is
    // the movements' own fold).
    listPostedScheduleReleasesMock.mockResolvedValue([
      { seq: 1, entryNo: "JE-1" },
      { seq: 2, entryNo: "JE-2" },
      { seq: 3, entryNo: "JE-3" },
    ]);
    await expect(
      service.releaseProvisionScheduleRow(PROVISION_ID, { releaseMonths: 3 }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionScheduleInvalidError);
    // the balance floor rides the ladder verbatim.
    listPostedScheduleReleasesMock.mockResolvedValue([]);
    sumProvisionBalanceMock.mockResolvedValue("1000.0000");
    await expect(
      service.releaseProvisionScheduleRow(PROVISION_ID, { releaseMonths: 3 }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionBalanceInvalidError);
    // the missing anchor refuses typed (the integrity anomaly).
    findRecognitionMovementMock.mockResolvedValue(undefined);
    await expect(
      service.releaseProvisionScheduleRow(PROVISION_ID, { releaseMonths: 3 }, ACTOR),
    ).rejects.toBeInstanceOf(ProvisionMovementStateError);
    expect(post).not.toHaveBeenCalled();
  });

  it("THE MOVEMENT LEDGER WALK: the movements + the folded balance (the disclosure plane's own feed)", async () => {
    const { service } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    listProvisionMovementsMock.mockResolvedValue([
      movementRow({ kind: "ADDITION", amount: "12000.0000", journalOperation: "recognize" }),
      movementRow({ id: "29200000-0000-4000-8000-0000000000m2", kind: "USE", amount: "-4000.0000", journalOperation: "move_2" }),
    ]);
    sumProvisionBalanceMock.mockResolvedValue("8000.0000");
    const walk = await service.provisionMovements(PROVISION_ID);
    expect(walk.provisionCode).toBe("PRV-LIT-01");
    expect(walk.balance).toBe("8000.0000");
    expect(walk.movements.map((row) => [row.kind, row.amount])).toEqual([
      ["ADDITION", "12000.0000"],
      ["USE", "-4000.0000"],
    ]);
  });

  it("THE SCHEDULE VIEW: the posted/pending flags + the engine-derived totals + the folded balance", async () => {
    const { service } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    findRecognitionMovementMock.mockResolvedValue(
      movementRow({ kind: "ADDITION", journalOperation: "recognize", journalEntryDate: "2026-12-19" }),
    );
    listPostedScheduleReleasesMock.mockResolvedValue([{ seq: 1, entryNo: "JE-1" }]);
    sumReleasedScheduleDebitsMock.mockResolvedValue("3333.3333");
    sumProvisionBalanceMock.mockResolvedValue("8666.6667");
    const view = await service.provisionSchedule(PROVISION_ID, 3);
    expect(view.provisionCode).toBe("PRV-LIT-01");
    expect(view.recognitionDate).toBe("2026-12-19");
    expect(view.releasedTotal).toBe("3333.3333");
    expect(view.remainingTotal).toBe("8666.6667");
    expect(view.balance).toBe("8666.6667");
    expect(view.complete).toBe(false);
    expect(view.rows.map((row) => [row.seq, row.posted, row.entryNo])).toEqual([
      [1, true, "JE-1"],
      [2, false, null],
      [3, false, null],
    ]);
    // the DRAFT row never carries a schedule (the recognition-anchored
    // plane).
    findProvisionByIdMock.mockResolvedValue(provisionRow());
    await expect(service.provisionSchedule(PROVISION_ID, 3)).rejects.toBeInstanceOf(
      ProvisionMovementStateError,
    );
  });
});

describe("PHASE-066 W-292 (vii) — the terminals (the honest completion + the DRAFT-only retire)", () => {
  it("THE HONEST COMPLETION: the folded balance EXACTLY zero; an outstanding balance refuses typed", async () => {
    const { service } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    sumProvisionBalanceMock.mockResolvedValue("2500.0000");
    await expect(service.completeProvision(PROVISION_ID, ACTOR)).rejects.toBeInstanceOf(
      ProvisionReleaseIncompleteError,
    );
    expect(markProvisionReleasedMock).not.toHaveBeenCalled();
    sumProvisionBalanceMock.mockResolvedValue("0");
    markProvisionReleasedMock.mockResolvedValue(provisionRow({ status: "RELEASED", version: 2 }));
    const released = await service.completeProvision(PROVISION_ID, ACTOR);
    expect(released.status).toBe("RELEASED");
  });

  it("the DRAFT-only retire + the honest not-found + the listing vocabulary floor", async () => {
    const { service } = newService();
    findProvisionByIdMock.mockResolvedValue(provisionRow({ status: "ACTIVE" }));
    await expect(service.retireProvision(PROVISION_ID, ACTOR)).rejects.toBeInstanceOf(
      ProvisionStatusInvalidError,
    );
    findProvisionByIdMock.mockResolvedValue(provisionRow());
    markProvisionRetiredMock.mockResolvedValue(provisionRow({ status: "RETIRED", version: 2 }));
    const retired = await service.retireProvision(PROVISION_ID, ACTOR);
    expect(retired.status).toBe("RETIRED");
    findProvisionByIdMock.mockResolvedValue(undefined);
    await expect(service.getProvision(PROVISION_ID)).rejects.toBeInstanceOf(
      ProvisionNotFoundError,
    );
    await expect(
      service.listProvisions({ status: "POSTED" }),
    ).rejects.toBeInstanceOf(ProvisionStatusInvalidError);
    expect(listProvisionsMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-292 (viii) — THE CONTINGENCIES REGISTER (the disclosure-only family)", () => {
  it("the authoring act lands DRAFT; the floors refuse typed with ZERO writes", async () => {
    const { service } = newService();
    findContingencyByCodeMock.mockResolvedValue(undefined);
    insertContingencyMock.mockImplementation(async (input: InsertContingencyInput) =>
      contingencyRow({ ...input }),
    );
    const row = await service.createContingency(
      {
        code: "CTG-01",
        nature: "the patent-infringement claim",
        description: "the competitor's claim letter — possible obligation, remote outflow",
        possibleOutflow: "REMOTE",
        amountEstimate: null,
        currencyCode: "SAR",
        evidence: "the W-292 fixture: the claim letter 2026/11",
      },
      ACTOR,
    );
    expect(row.status).toBe("DRAFT");
    // the honest NULL estimate (a possible obligation may not be
    // reliably estimable).
    expect(row.amountEstimate).toBeNull();
    // the D-05 evidence law at the contingencies plane.
    await expect(
      service.createContingency(
        {
          code: "CTG-02",
          nature: "the claim",
          description: "the claim letter",
          possibleOutflow: "POSSIBLE",
          amountEstimate: "1000.0000",
          currencyCode: "SAR",
          evidence: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ContingencyEvidenceRequiredError);
    // the possible-outflow ladder + the code shape + the nature band.
    await expect(
      service.createContingency(
        {
          code: "CTG-02",
          nature: "the claim",
          description: "the claim letter",
          possibleOutflow: "CERTAIN",
          currencyCode: "SAR",
          evidence: "the letter",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ContingencyOutflowInvalidError);
    await expect(
      service.createContingency(
        {
          code: "ctg",
          nature: "the claim",
          description: "the claim letter",
          possibleOutflow: "POSSIBLE",
          currencyCode: "SAR",
          evidence: "the letter",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ContingencyCodeInvalidError);
    await expect(
      service.createContingency(
        {
          code: "CTG-02",
          nature: "  ",
          description: "the claim letter",
          possibleOutflow: "POSSIBLE",
          currencyCode: "SAR",
          evidence: "the letter",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ContingencyNatureInvalidError);
    // the code conflict.
    findContingencyByCodeMock.mockResolvedValue(contingencyRow());
    await expect(
      service.createContingency(
        {
          code: "CTG-01",
          nature: "the claim",
          description: "the claim letter",
          possibleOutflow: "POSSIBLE",
          currencyCode: "SAR",
          evidence: "the letter",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ContingencyCodeConflictError);
    expect(insertContingencyMock).toHaveBeenCalledTimes(1);
  });

  it("THE DISCLOSURE-ONLY LAW: the whole lifecycle NEVER calls the posting seam + the status ladder", async () => {
    const { service, post } = newService();
    const CONTINGENCY_ID = "29200000-0000-4000-8000-0000000000c1";
    // the DRAFT-only metadata edit.
    findContingencyByIdMock.mockResolvedValue(contingencyRow());
    updateContingencyMock.mockResolvedValue(contingencyRow({ version: 2 }));
    await expect(service.updateContingency(CONTINGENCY_ID, {}, ACTOR)).resolves.toBeDefined();
    // the activation + the RESOLVED terminal.
    activateContingencyMock.mockResolvedValue(contingencyRow({ status: "ACTIVE", version: 2 }));
    const activated = await service.activateContingency(CONTINGENCY_ID, ACTOR);
    expect(activated.status).toBe("ACTIVE");
    findContingencyByIdMock.mockResolvedValue(contingencyRow({ status: "ACTIVE", version: 2 }));
    resolveContingencyMock.mockResolvedValue(contingencyRow({ status: "RESOLVED", version: 3 }));
    const resolved = await service.resolveContingency(CONTINGENCY_ID, ACTOR);
    expect(resolved.status).toBe("RESOLVED");
    // the ladders' refusals.
    findContingencyByIdMock.mockResolvedValue(contingencyRow({ status: "RESOLVED" }));
    await expect(service.resolveContingency(CONTINGENCY_ID, ACTOR)).rejects.toBeInstanceOf(
      ContingencyStatusInvalidError,
    );
    await expect(service.retireContingency(CONTINGENCY_ID, ACTOR)).rejects.toBeInstanceOf(
      ContingencyStatusInvalidError,
    );
    findContingencyByIdMock.mockResolvedValue(undefined);
    await expect(service.getContingency(CONTINGENCY_ID)).rejects.toBeInstanceOf(
      ContingencyNotFoundError,
    );
    // the listing vocabulary floor.
    await expect(service.listContingencies({ possibleOutflow: "CERTAIN" })).rejects.toBeInstanceOf(
      ContingencyOutflowInvalidError,
    );
    // the board reads through the listing (the disclosure pack's own
    // axes).
    listContingenciesMock.mockResolvedValue([contingencyRow()]);
    await expect(
      service.listContingencies({ possibleOutflow: "REMOTE", status: "DRAFT" }),
    ).resolves.toHaveLength(1);
    expect(listContingenciesMock).toHaveBeenCalledWith({ possibleOutflow: "REMOTE", status: "DRAFT" });
    // the DRAFT-only retire terminal.
    findContingencyByIdMock.mockResolvedValue(contingencyRow());
    retireContingencyMock.mockResolvedValue(contingencyRow({ status: "RETIRED", version: 2 }));
    const retired = await service.retireContingency(CONTINGENCY_ID, ACTOR);
    expect(retired.status).toBe("RETIRED");
    // the whole ladder is the closed vocabulary (REMOTE · POSSIBLE ·
    // PROBABLE — IAS 37's own disclosure classes).
    expect(CONTINGENCY_OUTFLOWS).toEqual(["REMOTE", "POSSIBLE", "PROBABLE"]);
    // THE NO-POSTING LAW: through the WHOLE lifecycle the engine seam
    // was never called — a contingency is disclosed, never recognized.
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-292 (ix) — THE D-14 WARRANTY DERIVATION (the 039 formalization)", () => {
  it("the 039 rows surface as the register's WARRANTY-type read model — derived, never re-posted; the tie check", async () => {
    const { service } = newService();
    salesListWarrantiesMock.mockImplementation(
      async (filter: { status?: string }) =>
        (filter.status === "ACTIVE"
          ? [
              {
                id: WARRANTY_ID,
                partnerId: "29200000-0000-4000-8000-0000000000pa",
                itemId: "29200000-0000-4000-8000-0000000000it",
                serialNo: "SN-4417",
                startDate: "2026-06-01",
                endDate: "2027-06-01",
                status: "ACTIVE",
              },
            ]
          : [
              {
                id: WARRANTY_ID,
                partnerId: "29200000-0000-4000-8000-0000000000pa",
                itemId: "29200000-0000-4000-8000-0000000000it",
                serialNo: "SN-4417",
                startDate: "2026-06-01",
                endDate: "2027-06-01",
                status: "ACTIVE",
              },
              {
                id: "29200000-0000-4000-8000-0000000000w2",
                partnerId: "29200000-0000-4000-8000-0000000000pa",
                itemId: "29200000-0000-4000-8000-0000000000it",
                serialNo: null,
                startDate: "2025-06-01",
                endDate: "2026-06-01",
                status: "EXPIRED",
              },
            ]) as never,
    );
    // the register's own warranty-type rows: one linked + one dangling
    // (the divergence case the read-only check surfaces).
    listProvisionsMock.mockResolvedValue([
      provisionRow({
        id: "29200000-0000-4000-8000-0000000000p9",
        code: "PRV-WTY-01",
        type: "warranty",
        warrantyLink: WARRANTY_ID,
        status: "ACTIVE",
      }),
      provisionRow({
        id: "29200000-0000-4000-8000-0000000000p8",
        code: "PRV-WTY-02",
        type: "warranty",
        warrantyLink: "29200000-0000-4000-8000-0000000000zz",
        status: "ACTIVE",
      }),
    ]);
    sumProvisionBalanceMock.mockResolvedValue("5000.0000");
    const view = await service.warrantyView();
    // THE DERIVED POPULATION: the ACTIVE 039 rows — exactly once each,
    // never duplicated, never re-posted.
    expect(view.activeWarrantyCount).toBe(1);
    expect(view.rows).toHaveLength(1);
    expect(view.rows[0]).toMatchObject({
      warrantyId: WARRANTY_ID,
      serialNo: "SN-4417",
      status: "ACTIVE",
      linkedProvisionCodes: ["PRV-WTY-01"],
    });
    // THE READ-ONLY TIE CHECK: the linked row ties; the dangling row
    // surfaces tied: false — never auto-repaired.
    expect(view.provisions.map((row) => [row.code, row.tied, row.balance])).toEqual([
      ["PRV-WTY-01", true, "5000.0000"],
      ["PRV-WTY-02", false, "5000.0000"],
    ]);
    expect(view.allTied).toBe(false);
    // THE NO-WRITE LAW: the derivation never wrote the registers.
    expect(insertProvisionMock).not.toHaveBeenCalled();
    expect(insertProvisionMovementMock).not.toHaveBeenCalled();
    // the all-tied case.
    listProvisionsMock.mockResolvedValue([
      provisionRow({ code: "PRV-WTY-01", type: "warranty", warrantyLink: WARRANTY_ID }),
    ]);
    const tied = await service.warrantyView();
    expect(tied.allTied).toBe(true);
  });
});

describe("PHASE-066 W-292 (x) — the routes registry (the disclosures-read split)", () => {
  it("ROUTE_PERMISSIONS carries the NINETEEN provisions + contingencies rows on the 0253-seeded keys", () => {
    const rows = ROUTE_PERMISSIONS.filter(
      (rule) =>
        rule.path.startsWith("/api/v1/ifrs/provisions") ||
        rule.path.startsWith("/api/v1/ifrs/contingencies"),
    );
    expect(rows).toHaveLength(19);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/provisions → ifrs.provisions.manage",
      "GET /api/v1/ifrs/provisions → ifrs.provisions.manage",
      "GET /api/v1/ifrs/provisions/warranty-view → ifrs.disclosures.read",
      "GET /api/v1/ifrs/provisions/:id → ifrs.provisions.manage",
      "PATCH /api/v1/ifrs/provisions/:id → ifrs.provisions.manage",
      "POST /api/v1/ifrs/provisions/:id/recognize → ifrs.provisions.manage",
      "POST /api/v1/ifrs/provisions/:id/movements → ifrs.provisions.manage",
      "POST /api/v1/ifrs/provisions/:id/release → ifrs.provisions.manage",
      "POST /api/v1/ifrs/provisions/:id/complete → ifrs.provisions.manage",
      "POST /api/v1/ifrs/provisions/:id/retire → ifrs.provisions.manage",
      "GET /api/v1/ifrs/provisions/:id/movements → ifrs.disclosures.read",
      "GET /api/v1/ifrs/provisions/:id/schedule → ifrs.disclosures.read",
      "POST /api/v1/ifrs/contingencies → ifrs.provisions.manage",
      "GET /api/v1/ifrs/contingencies → ifrs.disclosures.read",
      "GET /api/v1/ifrs/contingencies/:id → ifrs.disclosures.read",
      "PATCH /api/v1/ifrs/contingencies/:id → ifrs.provisions.manage",
      "POST /api/v1/ifrs/contingencies/:id/activate → ifrs.provisions.manage",
      "POST /api/v1/ifrs/contingencies/:id/resolve → ifrs.provisions.manage",
      "POST /api/v1/ifrs/contingencies/:id/retire → ifrs.provisions.manage",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // jofotara.spec site carries the dated note — 1,871 → 1,890).
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08, dated 2026-12-19): 1,890 → 1,898 — the going-concern assessment family's eight routes (the IAS 1 assessment template at period close with the completion gate + the D-16 material-uncertainty drafting surface + the 058 risk-register linkage + the close board probe; the ifrs.going-concern.manage key seeded at 0253, this wave its first consumer — the drafting surface + the close probe ride the 0253-seeded ifrs.disclosures.read) — re-anchored in the SAME increment that adds the rows. The W-292 re-anchor: 1,871 → 1,890 (+19, the provisions + contingencies family).
  });
});