import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  GOING_CONCERN_CODE_SHAPE,
  GOING_CONCERN_CONCLUSIONS,
  GOING_CONCERN_EVIDENCE_KINDS,
  GOING_CONCERN_INDICATOR_CODES,
  GoingConcernService,
  goingConcernChecklistFloor,
  goingConcernChecklistGap,
  goingConcernCodeFloor,
  goingConcernConclusionFloor,
  goingConcernEvidenceFloor,
} from "../application/going-concern-service";
import {
  GoingConcernChecklistIncompleteError,
  GoingConcernChecklistInvalidError,
  GoingConcernCodeConflictError,
  GoingConcernCodeInvalidError,
  GoingConcernConclusionInvalidError,
  GoingConcernDisclosureDraftRequiredError,
  GoingConcernEvaluationRequiredError,
  GoingConcernEvidenceInvalidError,
  GoingConcernForecastLinkInvalidError,
  GoingConcernNotFoundError,
  GoingConcernPeriodConflictError,
  GoingConcernPeriodInvalidError,
  GoingConcernRiskLinkInvalidError,
  GoingConcernStatusInvalidError,
} from "../domain/ifrs-errors";
import type {
  GoingConcernRow,
  InsertGoingConcernInput,
} from "../infrastructure/going-concern.store";
import type { FiscalPeriodRow } from "../../accounting/infrastructure/accounting.store";

/**
 * PHASE-066 (W-293 — T-08, CR-42, L2-19/IAS 1) ·
 * `going-concern.spec` — THE GOING-CONCERN ASSESSMENT SERVICE's unit
 * battery (the unit law: no DB, no Nest container — the goodwill.spec
 * precedent: the store planes + the 053/058/period probes faked, the
 * service constructed direct with the audit mock):
 *
 * - (i) the pure floors (the code shape · **THE CLOSED IAS 1 INDICATOR
 *   VOCABULARY** [the financial + operational families] · the
 *   conclusion ladder · the checklist shape [unknown/duplicate/
 *   malformed rows + the per-indicator 058 citation shape] · **THE
 *   COMPLETENESS DERIVATION** [missing + fired] · **THE D-16 EVIDENCE
 *   LAW** [the typed source vocabulary; the CASH_FLOW_FORECAST link's
 *   own required shape; the D-05 citation law on every other kind]);
 * - (ii) **THE AUTHORING ACT** (the DRAFT landing · the period link
 *   law · the code conflict · **THE ONE-PER-PERIOD FLOOR** · **THE
 *   D-16 RISK-LINK LAW** [assessment-level + per-indicator citations
 *   validated to exist] · **THE D-16 FORECAST-LINK LAW** · **THE
 *   MATERIAL-UNCERTAINTY DRAFT LAW** at the authoring act);
 * - (iii) **THE DRAFT-PLANE EDIT** (the merge + the link laws re-fired
 *   at the edit's own moment + the status ladder);
 * - (iv) **THE COMPLETION GATE** (the checklist completeness refusal ·
 *   the evaluation law · the evidence law re-resolved at the act · the
 *   material-uncertainty draft law · the green completion + the
 *   non-DRAFT refusal);
 * - (v) THE TERMINALS (the DRAFT-only retire);
 * - (vi) THE READS (the board's status filter floor · **THE CLOSE
 *   BOARD PROBE** [NONE/DRAFT/COMPLETED with the fired indicator
 *   codes] · **THE D-16 DISCLOSURE VIEW**);
 * - (vii) THE ROUTES REGISTRY (the eight rows on the 0253-seeded
 *   keys) + the standing count pin.
 */

const tenantContextMock = vi.hoisted(() => ({
  requireTenantContext: () => ({
    tenantId: "29300000-0000-4000-8000-0000000000b1",
  }),
}));
vi.mock("../../../infra/db/tenant-context", () => tenantContextMock);

// The mocked going-concern store plane (the goodwill.spec shape):
// every function faked; the service's module-level import binds here.
vi.mock("../infrastructure/going-concern.store", () => ({
  insertAssessment: vi.fn(),
  findByCode: vi.fn(),
  findById: vi.fn(),
  findByPeriod: vi.fn(),
  listAssessments: vi.fn(),
  updateAssessment: vi.fn(),
  completeAssessment: vi.fn(),
  retireAssessment: vi.fn(),
}));

// The fiscal-calendar probe (the period link law's own read).
vi.mock("../../accounting/infrastructure/accounting.store", () => ({
  findPeriodById: vi.fn(),
}));

// The PHASE-058 risk register's own read (the D-16 risk-link probe —
// consumed never re-implemented).
vi.mock("../../governance/infrastructure/risk.store", () => ({
  findEntryById: vi.fn(),
}));

// The PHASE-053 forecast register's own read (the D-16
// cash-flow-forecast link probe — consumed never re-implemented).
vi.mock("../../treasury/infrastructure/forecast.store", () => ({
  findForecastById: vi.fn(),
}));

import * as store from "../infrastructure/going-concern.store";
import { findPeriodById } from "../../accounting/infrastructure/accounting.store";
import { findEntryById } from "../../governance/infrastructure/risk.store";
import { findForecastById } from "../../treasury/infrastructure/forecast.store";

const insertAssessmentMock = vi.mocked(store.insertAssessment);
const findByCodeMock = vi.mocked(store.findByCode);
const findByIdMock = vi.mocked(store.findById);
const findByPeriodMock = vi.mocked(store.findByPeriod);
const listAssessmentsMock = vi.mocked(store.listAssessments);
const updateAssessmentMock = vi.mocked(store.updateAssessment);
const completeAssessmentMock = vi.mocked(store.completeAssessment);
const retireAssessmentMock = vi.mocked(store.retireAssessment);
const findPeriodByIdMock = vi.mocked(findPeriodById);
const findRiskEntryByIdMock = vi.mocked(findEntryById);
const findForecastByIdMock = vi.mocked(findForecastById);

const ACTOR = "29300000-0000-4000-8000-0000000000aa";
const PERIOD_ID = "29300000-0000-4000-8000-0000000000a4";
const RISK_ID = "29300000-0000-4000-8000-0000000000a1";
const RISK2_ID = "29300000-0000-4000-8000-0000000000a2";
const FORECAST_ID = "29300000-0000-4000-8000-0000000000a3";
const RISK_UNKNOWN = "29300000-0000-4000-8000-0000000000a9";
const GC_ID = "29300000-0000-4000-8000-0000000000a5";

/** The fixture fiscal period row (the tenant's own calendar). */
function periodRow(): FiscalPeriodRow {
  return {
    id: PERIOD_ID,
    tenantId: tenantContextMock.requireTenantContext().tenantId,
    name: "2026-12",
    fiscalYearName: "FY2026",
    startDate: "2026-12-01",
    endDate: "2026-12-31",
    status: "OPEN",
  } as unknown as FiscalPeriodRow;
}

/** The complete checklist (every indicator recorded — the honest
 * assessment with two indicators firing, both cited to 058 rows). */
function completeChecklist() {
  return {
    items: [
      ...GOING_CONCERN_INDICATOR_CODES.filter(
        (code) => code !== "NET_LIABILITY_POSITION" && code !== "CREDITOR_ARREARS",
      ).map((code) => ({ code, present: false })),
      { code: "NET_LIABILITY_POSITION", present: true, note: "the draft TB carries a net liability", riskRegisterId: RISK_ID },
      { code: "CREDITOR_ARREARS", present: true, note: "the aged payables listing", riskRegisterId: RISK2_ID },
    ],
  };
}

/** The fixture evidence (the D-16 cash-flow-forecast link + the board
 * minute — the typed sources). */
function fixtureEvidence(): store.GoingConcernEvidence {
  return {
    attachments: [
      { kind: "CASH_FLOW_FORECAST", forecastId: FORECAST_ID, note: "the 053 forecast document" },
      { kind: "BOARD_MINUTE", ref: "board minute 2026/41 — the mitigation plan", note: null },
    ],
  };
}

/** The fixture register row (the register's own projection). */
function assessmentRow(overrides?: Partial<GoingConcernRow>): GoingConcernRow {
  return {
    id: GC_ID,
    code: "W293-GC-01",
    periodId: PERIOD_ID,
    indicatorChecklist: completeChecklist(),
    managementEvaluation:
      "Management evaluated the indicators, the forecast, and the mitigation plan; the going-concern basis holds with the disclosed uncertainty.",
    evidence: fixtureEvidence(),
    conclusion: "GOING_CONCERN",
    disclosureDraft: null,
    riskRegisterLink: RISK_ID,
    status: "DRAFT",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The fresh service with the audit mock (the direct-construction
 * shape — the store planes faked, never re-run). */
function newService() {
  const audit = { record: vi.fn() };
  return { audit, service: new GoingConcernService(audit as never) };
}

/** The green-link wire (the period + the 058 rows + the 053 forecast
 * all resolving — the happy-path ambient world). */
function wireResolvingWorld(): void {
  findPeriodByIdMock.mockResolvedValue(periodRow());
  findRiskEntryByIdMock.mockImplementation(async (id: string) =>
    id === RISK_ID || id === RISK2_ID ? ({ id, riskNo: `RK-2026-00000${id.slice(-1)}` } as never) : undefined,
  );
  findForecastByIdMock.mockImplementation(async (id: string) =>
    id === FORECAST_ID ? ({ id, name: "the fixture forecast" } as never) : undefined,
  );
}

const AUTHOR_INPUT = {
  code: "W293-GC-01",
  periodId: PERIOD_ID,
  conclusion: "GOING_CONCERN",
  managementEvaluation: "Management evaluated the indicators and the forecast.",
  indicatorChecklist: completeChecklist(),
  evidence: fixtureEvidence(),
  riskRegisterLink: RISK_ID,
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  wireResolvingWorld();
  insertAssessmentMock.mockImplementation(
    async (input: InsertGoingConcernInput) => assessmentRow({ ...input }),
  );
});

describe("PHASE-066 W-293 (i) — the pure floors", () => {
  it("the code shape floor trims + validates (the ^[A-Z0-9._-]{2,40}$ class)", () => {
    expect(GOING_CONCERN_CODE_SHAPE.test("W293-GC-01")).toBe(true);
    expect(goingConcernCodeFloor("  W293-GC-01 ")).toBe("W293-GC-01");
    expect(() => goingConcernCodeFloor("w")).toThrow(GoingConcernCodeInvalidError);
    expect(() => goingConcernCodeFloor("")).toThrow(GoingConcernCodeInvalidError);
    expect(() => goingConcernCodeFloor("TOO_LONG_FOR_THE_REGISTER_CODE_SHAPE_9999")).toThrow(
      GoingConcernCodeInvalidError,
    );
  });

  it("THE CLOSED IAS 1 INDICATOR VOCABULARY — ten indicators, the financial + the operational families", () => {
    expect(GOING_CONCERN_INDICATOR_CODES).toHaveLength(10);
    expect(GOING_CONCERN_INDICATOR_CODES.slice(0, 6)).toEqual([
      "NET_LIABILITY_POSITION",
      "NEGATIVE_OPERATING_CASH_FLOWS",
      "ADVERSE_KEY_FINANCIAL_RATIOS",
      "SUBSTANTIAL_OPERATING_LOSSES",
      "CREDITOR_ARREARS",
      "BORROWING_RENEWAL_DOUBT",
    ]);
    expect(GOING_CONCERN_INDICATOR_CODES.slice(6)).toEqual([
      "INTANGIBLE_RECOVERABILITY_DOUBT",
      "KEY_MARKET_OR_SUPPLIER_LOSS",
      "LABOR_OR_SUPPLY_SHORTAGE",
      "PENDING_LEGAL_PROCEEDINGS",
    ]);
  });

  it("the conclusion ladder floor (0251's CHECK mirrored at the seam)", () => {
    expect(GOING_CONCERN_CONCLUSIONS).toEqual(["GOING_CONCERN", "MATERIAL_UNCERTAINTY"]);
    expect(goingConcernConclusionFloor("GOING_CONCERN")).toBe("GOING_CONCERN");
    expect(() => goingConcernConclusionFloor("NOT_GOING_CONCERN")).toThrow(
      GoingConcernConclusionInvalidError,
    );
    expect(() => goingConcernConclusionFloor("MATERIAL_UNCERTAINT")).toThrow(
      GoingConcernConclusionInvalidError,
    );
  });

  it("the checklist floor: unknown codes, duplicates, malformed shapes, and bad 058 citations refuse typed", () => {
    expect(goingConcernChecklistFloor(null)).toEqual({ items: [] });
    expect(() => goingConcernChecklistFloor([])).toThrow(GoingConcernChecklistInvalidError);
    expect(() => goingConcernChecklistFloor({ items: "no" })).toThrow(
      GoingConcernChecklistInvalidError,
    );
    expect(() =>
      goingConcernChecklistFloor({ items: [{ code: "NOT_AN_IAS1_INDICATOR", present: true }] }),
    ).toThrow(GoingConcernChecklistInvalidError);
    expect(() =>
      goingConcernChecklistFloor({
        items: [
          { code: "NET_LIABILITY_POSITION", present: true },
          { code: "NET_LIABILITY_POSITION", present: false },
        ],
      }),
    ).toThrow(GoingConcernChecklistInvalidError);
    expect(() =>
      goingConcernChecklistFloor({ items: [{ code: "NET_LIABILITY_POSITION", present: "yes" }] }),
    ).toThrow(GoingConcernChecklistInvalidError);
    expect(() =>
      goingConcernChecklistFloor({
        items: [{ code: "NET_LIABILITY_POSITION", present: true, riskRegisterId: "not-a-uuid" }],
      }),
    ).toThrow(GoingConcernChecklistInvalidError);
    expect(() =>
      goingConcernChecklistFloor({
        items: [{ code: "NET_LIABILITY_POSITION", present: true, note: "   " }],
      }),
    ).toThrow(GoingConcernChecklistInvalidError);
  });

  it("THE COMPLETENESS DERIVATION — missing + fired (the whole-truth fold over the closed vocabulary)", () => {
    const gap = goingConcernChecklistGap({ items: completeChecklist().items });
    expect(gap.complete).toBe(true);
    expect(gap.missing).toEqual([]);
    expect(gap.fired).toEqual(["NET_LIABILITY_POSITION", "CREDITOR_ARREARS"]);
    const partial = goingConcernChecklistGap({ items: [{ code: "CREDITOR_ARREARS", present: true }] });
    expect(partial.complete).toBe(false);
    expect(partial.missing).toHaveLength(9);
    expect(partial.fired).toEqual(["CREDITOR_ARREARS"]);
  });

  it("THE D-16 EVIDENCE LAW — the typed source vocabulary + the forecast link's own shape + the D-05 citation law", () => {
    expect(GOING_CONCERN_EVIDENCE_KINDS).toEqual([
      "CASH_FLOW_FORECAST",
      "BOARD_MINUTE",
      "MANAGEMENT_REPORT",
      "EXTERNAL_DOCUMENT",
      "OTHER",
    ]);
    expect(goingConcernEvidenceFloor(null)).toEqual({ attachments: [] });
    expect(() => goingConcernEvidenceFloor({ attachments: "no" })).toThrow(
      GoingConcernEvidenceInvalidError,
    );
    expect(() =>
      goingConcernEvidenceFloor({ attachments: [{ kind: "SPREADSHEET" }] }),
    ).toThrow(GoingConcernEvidenceInvalidError);
    expect(() =>
      goingConcernEvidenceFloor({ attachments: [{ kind: "CASH_FLOW_FORECAST" }] }),
    ).toThrow(GoingConcernEvidenceInvalidError);
    expect(() =>
      goingConcernEvidenceFloor({ attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId: "nope" }] }),
    ).toThrow(GoingConcernEvidenceInvalidError);
    expect(() =>
      goingConcernEvidenceFloor({ attachments: [{ kind: "BOARD_MINUTE" }] }),
    ).toThrow(GoingConcernEvidenceInvalidError);
    expect(() =>
      goingConcernEvidenceFloor({ attachments: [{ kind: "BOARD_MINUTE", ref: "   " }] }),
    ).toThrow(GoingConcernEvidenceInvalidError);
    const evidence = goingConcernEvidenceFloor(fixtureEvidence());
    expect(evidence.attachments).toHaveLength(2);
  });
});

describe("PHASE-066 W-293 (ii) — THE AUTHORING ACT", () => {
  it("the row lands DRAFT with the checklist + the evaluation + the typed evidence + the conclusion", async () => {
    const { service, audit } = newService();
    const row = await service.createAssessment(ACTOR, { ...AUTHOR_INPUT });
    expect(row.status).toBe("DRAFT");
    expect(insertAssessmentMock).toHaveBeenCalledTimes(1);
    const insert = insertAssessmentMock.mock.calls[0]![0];
    expect(insert.code).toBe("W293-GC-01");
    expect(insert.indicatorChecklist.items).toHaveLength(10);
    expect(insert.evidence.attachments[0]).toMatchObject({
      kind: "CASH_FLOW_FORECAST",
      forecastId: FORECAST_ID,
    });
    expect(insert.riskRegisterLink).toBe(RISK_ID);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.going_concern_assessment_created" }),
    );
  });

  it("THE PERIOD LINK LAW — a period that does not resolve on the tenant's calendar refuses typed with ZERO writes", async () => {
    const { service } = newService();
    findPeriodByIdMock.mockResolvedValue(undefined);
    await expect(service.createAssessment(ACTOR, { ...AUTHOR_INPUT })).rejects.toThrow(
      GoingConcernPeriodInvalidError,
    );
    expect(insertAssessmentMock).not.toHaveBeenCalled();
  });

  it("the code conflict + THE ONE-PER-PERIOD FLOOR (the honest conflicts typed, never the raw 23505)", async () => {
    const { service } = newService();
    findByCodeMock.mockResolvedValueOnce(assessmentRow());
    await expect(service.createAssessment(ACTOR, { ...AUTHOR_INPUT })).rejects.toThrow(
      GoingConcernCodeConflictError,
    );
    findByPeriodMock.mockResolvedValueOnce(assessmentRow({ code: "W293-GC-OTHER" }));
    await expect(service.createAssessment(ACTOR, { ...AUTHOR_INPUT })).rejects.toThrow(
      GoingConcernPeriodConflictError,
    );
    expect(insertAssessmentMock).not.toHaveBeenCalled();
  });

  it("THE D-16 RISK-LINK LAW — the assessment-level link + the per-indicator citations must resolve on the 058 register", async () => {
    const { service } = newService();
    // the assessment-level link dangles (a uuid that wires no 058 row):
    await expect(
      service.createAssessment(ACTOR, { ...AUTHOR_INPUT, riskRegisterLink: RISK_UNKNOWN }),
    ).rejects.toThrow(GoingConcernRiskLinkInvalidError);
    // the per-indicator citation dangles (the same unknown row):
    const danglingCitation = {
      ...completeChecklist(),
      items: completeChecklist().items.map((item) =>
        item.code === "NET_LIABILITY_POSITION" ? { ...item, riskRegisterId: RISK_UNKNOWN } : item,
      ),
    };
    await expect(
      service.createAssessment(ACTOR, { ...AUTHOR_INPUT, indicatorChecklist: danglingCitation }),
    ).rejects.toThrow(GoingConcernRiskLinkInvalidError);
    expect(insertAssessmentMock).not.toHaveBeenCalled();
    // a resolved link passes (the second 058 row wires the citation):
    const row = await service.createAssessment(ACTOR, {
      ...AUTHOR_INPUT,
      riskRegisterLink: RISK2_ID,
    });
    expect(row.status).toBe("DRAFT");
  });

  it("THE D-16 FORECAST-LINK LAW — a CASH_FLOW_FORECAST attachment must resolve on the 053 register", async () => {
    const { service } = newService();
    findForecastByIdMock.mockResolvedValue(undefined);
    await expect(service.createAssessment(ACTOR, { ...AUTHOR_INPUT })).rejects.toThrow(
      GoingConcernForecastLinkInvalidError,
    );
    expect(insertAssessmentMock).not.toHaveBeenCalled();
  });

  it("THE MATERIAL-UNCERTAINTY DRAFT LAW at the authoring act (0251's CHECK the final belt)", async () => {
    const { service } = newService();
    await expect(
      service.createAssessment(ACTOR, { ...AUTHOR_INPUT, conclusion: "MATERIAL_UNCERTAINTY" }),
    ).rejects.toThrow(GoingConcernDisclosureDraftRequiredError);
    expect(insertAssessmentMock).not.toHaveBeenCalled();
    const row = await service.createAssessment(ACTOR, {
      ...AUTHOR_INPUT,
      conclusion: "MATERIAL_UNCERTAINTY",
      disclosureDraft: "The group faces a material uncertainty over the renewal of its facilities…",
    });
    expect(row.status).toBe("DRAFT");
  });
});

describe("PHASE-066 W-293 (iii) — THE DRAFT-PLANE EDIT", () => {
  it("the edit merges the checklist completion + the evaluation + the evidence (the gate fires at the completion act)", async () => {
    const { service, audit } = newService();
    findByIdMock.mockResolvedValueOnce(
      assessmentRow({ indicatorChecklist: { items: [] }, managementEvaluation: "" }),
    );
    updateAssessmentMock.mockResolvedValueOnce(
      assessmentRow({ managementEvaluation: "the recorded evaluation" }),
    );
    const updated = await service.updateAssessment(ACTOR, GC_ID, {
      indicatorChecklist: completeChecklist(),
      managementEvaluation: "the recorded evaluation",
    });
    expect(updateAssessmentMock).toHaveBeenCalledWith(
      GC_ID,
      expect.objectContaining({ managementEvaluation: "the recorded evaluation" }),
    );
    expect(updated.managementEvaluation).toBe("the recorded evaluation");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.going_concern_assessment_updated" }),
    );
  });

  it("the edit's own link laws re-fire (a dangling 058/053 link refuses typed with zero writes)", async () => {
    const { service } = newService();
    // the 053 forecast link dangles (the standing row's attachment
    // re-resolved at the edit's own moment):
    findByIdMock.mockResolvedValueOnce(assessmentRow());
    findForecastByIdMock.mockResolvedValue(undefined);
    await expect(service.updateAssessment(ACTOR, GC_ID, { evidence: fixtureEvidence() })).rejects.toThrow(
      GoingConcernForecastLinkInvalidError,
    );
    // the 058 risk link dangles (the standing row's own link
    // re-resolved — even when the edit carries a new checklist):
    findByIdMock.mockResolvedValueOnce(assessmentRow());
    findForecastByIdMock.mockImplementation(async (id: string) =>
      id === FORECAST_ID ? ({ id, name: "the fixture forecast" } as never) : undefined,
    );
    findRiskEntryByIdMock.mockResolvedValue(undefined);
    await expect(
      service.updateAssessment(ACTOR, GC_ID, { indicatorChecklist: completeChecklist() }),
    ).rejects.toThrow(GoingConcernRiskLinkInvalidError);
    expect(updateAssessmentMock).not.toHaveBeenCalled();
  });

  it("the status ladder — only a DRAFT template edits", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(assessmentRow({ status: "COMPLETED" }));
    await expect(service.updateAssessment(ACTOR, GC_ID, {})).rejects.toThrow(
      GoingConcernStatusInvalidError,
    );
    expect(updateAssessmentMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-293 (iv) — THE COMPLETION GATE", () => {
  it("THE CHECKLIST GATE — an incomplete checklist refuses typed with ZERO writes (the row stays DRAFT)", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(
      assessmentRow({
        indicatorChecklist: { items: [{ code: "CREDITOR_ARREARS", present: true }] },
      }),
    );
    await expect(service.completeAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernChecklistIncompleteError,
    );
    expect(completeAssessmentMock).not.toHaveBeenCalled();
  });

  it("THE D-05 MANAGEMENT-EVALUATION LAW — a blank evaluation refuses typed (never a bare conclusion)", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(assessmentRow({ managementEvaluation: "   " }));
    await expect(service.completeAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernEvaluationRequiredError,
    );
    expect(completeAssessmentMock).not.toHaveBeenCalled();
  });

  it("THE EVIDENCE LAW at the act's own moment — no attachments + the dangling forecast link refuse typed", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(
      assessmentRow({ evidence: { attachments: [] } }),
    );
    await expect(service.completeAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernEvidenceInvalidError,
    );
    findByIdMock.mockResolvedValueOnce(assessmentRow());
    findForecastByIdMock.mockResolvedValue(undefined);
    await expect(service.completeAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernForecastLinkInvalidError,
    );
    expect(completeAssessmentMock).not.toHaveBeenCalled();
  });

  it("THE MATERIAL-UNCERTAINTY DRAFT LAW at the gate (the stored draft is the final belt's mirror)", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(
      assessmentRow({ conclusion: "MATERIAL_UNCERTAINTY", disclosureDraft: null }),
    );
    await expect(service.completeAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernDisclosureDraftRequiredError,
    );
    expect(completeAssessmentMock).not.toHaveBeenCalled();
  });

  it("the green completion lands COMPLETED with the audit row (the act posts NOTHING — no posting path exists)", async () => {
    const { service, audit } = newService();
    findByIdMock.mockResolvedValueOnce(assessmentRow());
    completeAssessmentMock.mockResolvedValueOnce(assessmentRow({ status: "COMPLETED" }));
    const completed = await service.completeAssessment(ACTOR, GC_ID);
    expect(completed.status).toBe("COMPLETED");
    expect(completeAssessmentMock).toHaveBeenCalledWith(GC_ID);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.going_concern_assessment_completed",
        after: expect.objectContaining({ firedIndicators: 2 }),
      }),
    );
  });

  it("the status ladder — only a DRAFT template completes", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(assessmentRow({ status: "COMPLETED" }));
    await expect(service.completeAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernStatusInvalidError,
    );
    findByIdMock.mockResolvedValueOnce(assessmentRow({ status: "RETIRED" }));
    await expect(service.completeAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernStatusInvalidError,
    );
  });
});

describe("PHASE-066 W-293 (v) — the terminals + the honest not-found", () => {
  it("the DRAFT-only retire (an UPDATE never a delete — the record stands)", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(assessmentRow());
    retireAssessmentMock.mockResolvedValueOnce(assessmentRow({ status: "RETIRED" }));
    const retired = await service.retireAssessment(ACTOR, GC_ID);
    expect(retired.status).toBe("RETIRED");
    findByIdMock.mockResolvedValueOnce(assessmentRow({ status: "COMPLETED" }));
    await expect(service.retireAssessment(ACTOR, GC_ID)).rejects.toThrow(
      GoingConcernStatusInvalidError,
    );
  });

  it("the honest not-found (A7 parity)", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValue(undefined);
    await expect(service.getAssessment(GC_ID)).rejects.toThrow(GoingConcernNotFoundError);
  });
});

describe("PHASE-066 W-293 (vi) — the reads", () => {
  it("the board's status filter floor", async () => {
    const { service } = newService();
    await service.listAssessments({});
    expect(listAssessmentsMock).toHaveBeenCalledWith({});
    await expect(service.listAssessments({ status: "ARCHIVED" })).rejects.toThrow(
      GoingConcernStatusInvalidError,
    );
  });

  it("THE CLOSE BOARD PROBE — NONE/DRAFT/COMPLETED with the fired indicator codes (a READ, never a gate)", async () => {
    const { service } = newService();
    findPeriodByIdMock.mockResolvedValue(undefined);
    await expect(service.periodAssessment(PERIOD_ID)).rejects.toThrow(
      GoingConcernPeriodInvalidError,
    );
    findPeriodByIdMock.mockResolvedValue(periodRow());
    findByPeriodMock.mockResolvedValueOnce(undefined);
    const none = await service.periodAssessment(PERIOD_ID);
    expect(none).toMatchObject({ state: "NONE", assessment: null, firedIndicators: [] });
    findByPeriodMock.mockResolvedValueOnce(assessmentRow());
    const draft = await service.periodAssessment(PERIOD_ID);
    expect(draft.state).toBe("DRAFT");
    expect(draft.firedIndicators).toEqual([]);
    findByPeriodMock.mockResolvedValueOnce(assessmentRow({ status: "COMPLETED" }));
    const completed = await service.periodAssessment(PERIOD_ID);
    expect(completed.state).toBe("COMPLETED");
    expect(completed.firedIndicators).toEqual(["NET_LIABILITY_POSITION", "CREDITOR_ARREARS"]);
  });

  it("THE D-16 DISCLOSURE VIEW — the conclusion + the draft + the fired indicators + the risk citations", async () => {
    const { service } = newService();
    findByIdMock.mockResolvedValueOnce(
      assessmentRow({
        conclusion: "MATERIAL_UNCERTAINTY",
        disclosureDraft: "The group faces a material uncertainty over the renewal of its facilities…",
      }),
    );
    const view = await service.disclosureView(GC_ID);
    expect(view.conclusion).toBe("MATERIAL_UNCERTAINTY");
    expect(view.disclosureDraft).toContain("material uncertainty");
    expect(view.firedIndicators).toEqual(["NET_LIABILITY_POSITION", "CREDITOR_ARREARS"]);
    expect(view.riskCitations).toEqual([
      { indicator: "NET_LIABILITY_POSITION", riskRegisterId: RISK_ID },
      { indicator: "CREDITOR_ARREARS", riskRegisterId: RISK2_ID },
    ]);
    expect(view.evidence?.attachments[0]).toMatchObject({ kind: "CASH_FLOW_FORECAST" });
  });
});

describe("PHASE-066 W-293 (vii) — the routes registry (the assessment/disclosure split)", () => {
  it("ROUTE_PERMISSIONS carries the EIGHT going-concern rows on the 0253-seeded keys", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/ifrs/going-concern"),
    );
    expect(rows).toHaveLength(8);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/going-concern/assessments → ifrs.going-concern.manage",
      "GET /api/v1/ifrs/going-concern/assessments → ifrs.going-concern.manage",
      "GET /api/v1/ifrs/going-concern/assessments/:id → ifrs.going-concern.manage",
      "PATCH /api/v1/ifrs/going-concern/assessments/:id → ifrs.going-concern.manage",
      "POST /api/v1/ifrs/going-concern/assessments/:id/complete → ifrs.going-concern.manage",
      "POST /api/v1/ifrs/going-concern/assessments/:id/retire → ifrs.going-concern.manage",
      "GET /api/v1/ifrs/going-concern/assessments/:id/disclosure → ifrs.disclosures.read",
      "GET /api/v1/ifrs/going-concern/period/:periodId → ifrs.disclosures.read",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // jofotara.spec site carries the dated note — 1,890 → 1,898).
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08, dated 2026-12-19): 1,890 → 1,898 — the going-concern assessment family's eight routes (the IAS 1 assessment template at period close with the completion gate + the D-16 drafting surface + the risk-register linkage + the close board probe; the ifrs.going-concern.manage key seeded at 0253, this wave its first consumer — the drafting surface + the close probe ride the 0253-seeded ifrs.disclosures.read) — re-anchored in the SAME increment that adds the rows.
  });
});
