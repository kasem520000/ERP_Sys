import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildG88Lines,
  computeHyperinflationRestatement,
  G88_MONETARY_PURPOSES,
  G88_PURPOSES,
  HYPERINFLATION_CODE_SHAPE,
  HYPERINFLATION_RELEASE_OPERATION_PREFIX,
  hyperinflationCodeFloor,
  HyperinflationService,
  hyperinflationReleaseOperation,
  indexAtObservation,
  parseIndexObservations,
  type MonetaryLineInput,
} from "../application/hyperinflation-service";
import {
  HyperinflationEntityNotFoundError,
  HyperinflationIndexCodeConflictError,
  HyperinflationIndexCodeInvalidError,
  HyperinflationIndexCurrencyUnsupportedError,
  HyperinflationIndexDesignationEvidenceRequiredError,
  HyperinflationIndexInputInvalidError,
  HyperinflationIndexNotFoundError,
  HyperinflationIndexSourceEvidenceRequiredError,
  HyperinflationIndexStatusInvalidError,
  HyperinflationNotDesignatedError,
  HyperinflationRunCodeConflictError,
  HyperinflationRunCodeInvalidError,
  HyperinflationRunEvidenceRequiredError,
  HyperinflationRunInputInvalidError,
  HyperinflationRunNoOpError,
  HyperinflationRunNotBoundedError,
  HyperinflationRunNotFoundError,
} from "../domain/ifrs-errors";
import type { IndexSeriesRow, HyperinflationRunRow } from "../infrastructure/hyperinflation.store";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";

/**
 * PHASE-067 (W-309 — T-08, CR-43, L2-10/IAS 29) · `hyperinflation.spec` —
 * THE HYPERINFLATION family's unit battery (the unit law: no DB, no Nest
 * container — the actuarial/db-plans spec precedent verbatim: the store
 * plane + the base-currency reader faked, the service constructed direct
 * with the audit + posting mocks):
 *
 * - (i) **THE PURE RESTATEMENT FOLD** — the exact IAS 29 math on frozen
 *   fixtures (every monetary line restated by the index from its
 *   transaction date to the reporting date, Decimal-exact at 4dp HALF_UP;
 *   the net-monetary gain/loss = the historical net − the restated net)
 *   + **THE BOUNDED-RUN LAW** + the observations parser's own floors +
 *   **THE G-88 LINE SHAPE** (the LOSS arm DR the net-monetary loss / CR
 *   the position; the GAIN arm DR the position / CR the gain — both legs
 *   the SAME |figure|);
 * - (ii) **THE INDEX-SERIES REGISTER** — the authoring act (lands DRAFT,
 *   the cited official designation [D-08] + the cited
 *   official-statistics source [D-05] — the typed refusals on the
 *   unsourced attempts, zero inserts) + the input floors + the code
 *   conflict + **THE DESIGNATION ACT** (the one-active-per-currency
 *   supersede ladder) + the RETIRED terminal + the honest not-founds (A7);
 * - (iii) **THE BOUNDED RESTATEMENT RUN ACT** — the happy run (the
 *   designated series consumed + frozen, the fold restated, ONE journal
 *   per run on the single-use release_{seq} ladder, the append-only run
 *   row with its persisted inputs + outputs) + **THE VERIFIED-DESIGNATION
 *   GATE (D-08/BR-115)** — the typed refusal with ZERO residue (zero
 *   journals, zero run rows) + the honest floors (the D-05 evidence law,
 *   the code conflict, the no-op, the named-series arm, the single-
 *   currency law);
 * - (iv) THE STANDING COUNT PIN (this wave's own site).
 */

// The mocked store plane (the db-plans.spec shape — the 0263 pair's ONLY
// door): every function faked; the service's module-level import binds
// here.
vi.mock("../infrastructure/hyperinflation.store", () => ({
  insertIndexSeriesDraft: vi.fn(),
  findIndexSeriesById: vi.fn(),
  findIndexSeriesByCode: vi.fn(),
  listIndexSeries: vi.fn(),
  findActiveIndexSeriesForCurrency: vi.fn(),
  supersedeIndexSeries: vi.fn(),
  retireIndexSeries: vi.fn(),
  foldMonetaryPosition: vi.fn(),
  hyperinflationReleaseCount: vi.fn(),
  insertHyperinflationRun: vi.fn(),
  findHyperinflationRunByCode: vi.fn(),
  findHyperinflationRunById: vi.fn(),
  listHyperinflationRuns: vi.fn(),
}));

// The entity plane's sanctioned read-only probe (the 034 machinery's OWN
// group_entities register — the combination.store door, faked for the
// unit plane).
vi.mock("../infrastructure/combination.store", () => ({
  findGroupEntityById: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/hyperinflation.store";
import { findGroupEntityById } from "../infrastructure/combination.store";

const insertIndexSeriesDraftMock = vi.mocked(store.insertIndexSeriesDraft);
const findIndexSeriesByIdMock = vi.mocked(store.findIndexSeriesById);
const findIndexSeriesByCodeMock = vi.mocked(store.findIndexSeriesByCode);
const listIndexSeriesMock = vi.mocked(store.listIndexSeries);
const findActiveIndexSeriesForCurrencyMock = vi.mocked(
  store.findActiveIndexSeriesForCurrency,
);
const supersedeIndexSeriesMock = vi.mocked(store.supersedeIndexSeries);
const retireIndexSeriesMock = vi.mocked(store.retireIndexSeries);
const foldMonetaryPositionMock = vi.mocked(store.foldMonetaryPosition);
const hyperinflationReleaseCountMock = vi.mocked(store.hyperinflationReleaseCount);
const insertHyperinflationRunMock = vi.mocked(store.insertHyperinflationRun);
const findHyperinflationRunByCodeMock = vi.mocked(store.findHyperinflationRunByCode);
const findHyperinflationRunByIdMock = vi.mocked(store.findHyperinflationRunById);
const listHyperinflationRunsMock = vi.mocked(store.listHyperinflationRuns);
const findGroupEntityByIdMock = vi.mocked(findGroupEntityById);

const ACTOR = "67090000-0000-4000-8000-0000000000aa";
const ENTITY_ID = "67090000-0000-4000-8000-0000000000e1";
const INDEX_ID = "67090000-0000-4000-8000-0000000000i1";
const RUN_ID = "67090000-0000-4000-8000-0000000000r1";
const JOURNAL_ID = "67090000-0000-4000-8000-0000000000j1";

/** The frozen observed band (the designated series' own observations — a
 * general price index, 2018=100 restated to the hyperinflationary walk:
 * 100.00 → 150.00 → 200.00). */
const OBSERVATIONS: Record<string, string> = {
  "2026-01-31": "100.00",
  "2026-06-30": "150.00",
  "2026-09-30": "200.00",
};

/** The frozen index-series register row (the ACTIVE designated series). */
function indexRow(overrides?: Partial<IndexSeriesRow>): IndexSeriesRow {
  return {
    id: INDEX_ID,
    code: "IDX-SAR-01",
    name: "the general price index — the SAR economy",
    nameAr: "المؤشر العام للأسعار",
    currencyCode: "SAR",
    basis: "CPI, general index, 2018=100 (the official statistics office)",
    observations: OBSERVATIONS,
    designationEvidence:
      "the official gazette notice 2026/17 — the economy designated hyperinflationary by the official body",
    sourceEvidence: "the official statistics office — the CPI series 2026-01 … 2026-09",
    status: "ACTIVE",
    createdBy: ACTOR,
    version: 2,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The frozen append-only run row (the ledger's own head). */
function runRow(overrides?: Partial<HyperinflationRunRow>): HyperinflationRunRow {
  return {
    id: RUN_ID,
    code: "HYPER-RUN-01",
    entityId: ENTITY_ID,
    indexId: INDEX_ID,
    asOf: "2026-09-30",
    currencyCode: "SAR",
    status: "COMPLETED",
    netMonetaryExposure: "90000.0000",
    netMonetaryGainLoss: "-56666.6667",
    journalId: JOURNAL_ID,
    restatementSnapshot: {},
    results: {},
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

/** The frozen historical-cost monetary lines (the fold's own fixture —
 * the engine's OWN journals at the G-88 monetary purposes). */
const MONETARY_LINES: MonetaryLineInput[] = [
  // cash acquired before the first observation's successor — the index
  // standing at its transaction: 100.00
  { entryDate: "2026-02-15", kind: "MONETARY_ASSET", direction: "DEBIT", amount: "100000.0000" },
  // a bank inflow between the 150.00 and the 200.00 observations
  { entryDate: "2026-07-10", kind: "MONETARY_ASSET", direction: "DEBIT", amount: "50000.0000" },
  // a monetary liability (payables) standing since the early walk
  { entryDate: "2026-03-20", kind: "MONETARY_LIABILITY", direction: "CREDIT", amount: "60000.0000" },
];

/** The fresh hyperinflation service with the audit + posting mocks (the
 * db-plans harness shape — the run act rides the posting seam). */
function newHarness() {
  const audit = { record: vi.fn() };
  const post = vi.fn().mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-0001" });
  return {
    audit,
    post,
    service: new HyperinflationService(audit as never, { post } as never),
  };
}

/** The green run path (the store + entity + designation probes faked to
 * the happy fixture — the W-308 greenRunPath precedent). */
function greenRunPath(harness: ReturnType<typeof newHarness>) {
  findGroupEntityByIdMock.mockResolvedValue({
    id: ENTITY_ID,
    groupId: "67090000-0000-4000-8000-0000000000g1",
    memberTenantId: "67090000-0000-4000-8000-0000000000m1",
    ownershipPercent: "100.0000",
    status: "ACTIVE",
  });
  findHyperinflationRunByCodeMock.mockResolvedValue(undefined);
  findActiveIndexSeriesForCurrencyMock.mockResolvedValue(indexRow());
  foldMonetaryPositionMock.mockResolvedValue(
    MONETARY_LINES.map((line) => ({ ...line })),
  );
  hyperinflationReleaseCountMock.mockResolvedValue(0);
  insertHyperinflationRunMock.mockResolvedValue(runRow());
  return harness;
}

beforeEach(() => {
  vi.clearAllMocks();
});

// -- (i) the pure restatement fold --------------------------------------------

describe("PHASE-067 W-309 (i) — THE PURE RESTATEMENT FOLD (the exact IAS 29 math on frozen fixtures)", () => {
  it("every monetary line restated by the index from its transaction date to the reporting date — the net-monetary LOSS on the net monetary assets", () => {
    const observations = parseIndexObservations(OBSERVATIONS);
    // the observation walk's own lookup: the latest observation at or
    // before the date (the index level standing at the transaction)
    expect(observations).toEqual([
      { date: "2026-01-31", value: "100.00" },
      { date: "2026-06-30", value: "150.00" },
      { date: "2026-09-30", value: "200.00" },
    ]);
    expect(indexAtObservation(observations, "2026-02-15")!.value).toBe("100.00");
    expect(indexAtObservation(observations, "2026-07-10")!.value).toBe("150.00");
    const computation = computeHyperinflationRestatement({
      code: "HYPER-RUN-01",
      asOf: "2026-09-30",
      observations,
      lines: MONETARY_LINES,
    });
    // THE HISTORICAL NET MONETARY POSITION: 100,000 + 50,000 − 60,000
    expect(computation.historicalNetMonetaryPosition).toBe("90000.0000");
    // THE RESTATED NET: 100,000×200/100 + 50,000×200/150 − 60,000×200/100
    //   = 200,000 + 66,666.6667 − 120,000 (Decimal-exact at 4dp HALF_UP)
    expect(computation.restatedNetMonetaryPosition).toBe("146666.6667");
    // **THE NET-MONETARY GAIN/LOSS** = the historical − the restated:
    // 90,000 − 146,666.6667 = −56,666.6667 → a LOSS (the net monetary
    // assets' purchasing power lost)
    expect(computation.netMonetaryGainLoss).toBe("-56666.6667");
    expect(computation.direction).toBe("LOSS");
    expect(computation.indexAtReportingDate).toBe("200.00");
    expect(computation.lineCount).toBe(3);
    // the per-line restatement (the run's own reproducible outputs)
    expect(computation.lines[0]).toMatchObject({
      entryDate: "2026-02-15",
      kind: "MONETARY_ASSET",
      indexAtTransaction: "100.00",
      historicalSigned: "100000.0000",
      restatedSigned: "200000.0000",
    });
    expect(computation.lines[1]).toMatchObject({
      indexAtTransaction: "150.00",
      historicalSigned: "50000.0000",
      restatedSigned: "66666.6667",
    });
    expect(computation.lines[2]).toMatchObject({
      kind: "MONETARY_LIABILITY",
      indexAtTransaction: "100.00",
      historicalSigned: "-60000.0000",
      restatedSigned: "-120000.0000",
    });
  });

  it("the GAIN arm — the net monetary liabilities' purchasing-power erosion (holding payables through the inflation walk)", () => {
    const computation = computeHyperinflationRestatement({
      code: "HYPER-RUN-GAIN",
      asOf: "2026-09-30",
      observations: parseIndexObservations(OBSERVATIONS),
      lines: [
        { entryDate: "2026-02-01", kind: "MONETARY_LIABILITY", direction: "CREDIT", amount: "80000.0000" },
      ],
    });
    expect(computation.historicalNetMonetaryPosition).toBe("-80000.0000");
    expect(computation.restatedNetMonetaryPosition).toBe("-160000.0000");
    // the historical − the restated: −80,000 − (−160,000) = +80,000 → GAIN
    expect(computation.netMonetaryGainLoss).toBe("80000.0000");
    expect(computation.direction).toBe("GAIN");
  });

  it("THE BOUNDED-RUN LAW — a reporting date beyond the series' observed band is the typed refusal (never an extrapolated index value)", () => {
    expect(() =>
      computeHyperinflationRestatement({
        code: "HYPER-RUN-UNBOUNDED",
        asOf: "2026-12-31",
        observations: parseIndexObservations(OBSERVATIONS),
        lines: MONETARY_LINES,
      }),
    ).toThrow(HyperinflationRunNotBoundedError);
    // a monetary line BEFORE the series' earliest observation — the
    // transaction predates the observed band
    expect(() =>
      computeHyperinflationRestatement({
        code: "HYPER-RUN-PRE-BAND",
        asOf: "2026-09-30",
        observations: parseIndexObservations(OBSERVATIONS),
        lines: [
          { entryDate: "2025-12-31", kind: "MONETARY_ASSET", direction: "DEBIT", amount: "1000.0000" },
        ],
      }),
    ).toThrow(HyperinflationRunNotBoundedError);
    // fewer than two observations — not a series' own observed band
    expect(() =>
      computeHyperinflationRestatement({
        code: "HYPER-RUN-THIN",
        asOf: "2026-09-30",
        observations: [{ date: "2026-09-30", value: "200.00" }],
        lines: [],
      }),
    ).toThrow(HyperinflationRunInputInvalidError);
  });

  it("the no-op posture — every line at the reporting date's own index level (the ratio 1) is the honest NONE", () => {
    const computation = computeHyperinflationRestatement({
      code: "HYPER-RUN-NOOP",
      asOf: "2026-09-30",
      observations: parseIndexObservations(OBSERVATIONS),
      lines: [
        { entryDate: "2026-09-30", kind: "MONETARY_ASSET", direction: "DEBIT", amount: "100.0000" },
      ],
    });
    expect(computation.direction).toBe("NONE");
    expect(computation.netMonetaryGainLoss).toBe("0.0000");
    expect(computation.restatedNetMonetaryPosition).toBe("100.0000");
  });

  it("THE G-88 LINE SHAPE — the LOSS arm DR the net-monetary loss / CR the position; the GAIN arm DR the position / CR the gain (both legs the SAME |figure|, Σ DR == Σ CR)", () => {
    const loss = buildG88Lines(
      { id: ENTITY_ID },
      computeHyperinflationRestatement({
        code: "HYPER-RUN-01",
        asOf: "2026-09-30",
        observations: parseIndexObservations(OBSERVATIONS),
        lines: MONETARY_LINES,
      }),
    );
    expect(loss.map((line) => `${line.direction} ${line.purpose} ${line.amount}`)).toEqual([
      "DEBIT HYPERINFLATION_NET_MONETARY_LOSS 56666.6667",
      "CREDIT HYPERINFLATION_MONETARY_POSITION 56666.6667",
    ]);
    const gain = buildG88Lines(
      { id: ENTITY_ID },
      computeHyperinflationRestatement({
        code: "HYPER-RUN-GAIN",
        asOf: "2026-09-30",
        observations: parseIndexObservations(OBSERVATIONS),
        lines: [
          { entryDate: "2026-02-01", kind: "MONETARY_LIABILITY", direction: "CREDIT", amount: "80000.0000" },
        ],
      }),
    );
    expect(gain.map((line) => `${line.direction} ${line.purpose} ${line.amount}`)).toEqual([
      "DEBIT HYPERINFLATION_MONETARY_POSITION 80000.0000",
      "CREDIT HYPERINFLATION_NET_MONETARY_GAIN 80000.0000",
    ]);
  });

  it("the observations parser's own floors (the series' observed band — never a fabricated level)", () => {
    expect(() => parseIndexObservations({})).toThrow(HyperinflationIndexInputInvalidError);
    expect(() => parseIndexObservations({ "2026-01-31": "100.00" })).toThrow(
      HyperinflationIndexInputInvalidError,
    );
    // a duplicate period (one index value per period)
    expect(() =>
      parseIndexObservations({
        "2026-01-31": "100.00",
        "2026-01-31 ": "110.00",
      }),
    ).toThrow(HyperinflationIndexInputInvalidError);
    // a non-positive / malformed level
    expect(() =>
      parseIndexObservations({ "2026-01-31": "0", "2026-06-30": "100.00" }),
    ).toThrow(HyperinflationIndexInputInvalidError);
    expect(() =>
      parseIndexObservations({ "2026-01-31": "-100.00", "2026-06-30": "100.00" }),
    ).toThrow(HyperinflationIndexInputInvalidError);
    // a non-ISO period
    expect(() =>
      parseIndexObservations({ "2026-1-31": "100.00", "2026-06-30": "150.00" }),
    ).toThrow(HyperinflationIndexInputInvalidError);
    // the walk sorts strictly by date regardless of the map's own order
    expect(
      parseIndexObservations({
        "2026-09-30": "200.00",
        "2026-01-31": "100.00",
        "2026-06-30": "150.00",
      }).map((o) => o.value),
    ).toEqual(["100.00", "150.00", "200.00"]);
  });
});

// -- (ii) the index-series register (D-05/D-08 — the designation surface) ------

describe("PHASE-067 W-309 (ii) — THE INDEX-SERIES REGISTER (the versioned designation surface)", () => {
  const AUTHORING = {
    code: "IDX-SAR-01",
    name: "the general price index — the SAR economy",
    nameAr: "المؤشر العام للأسعار",
    currencyCode: "SAR",
    basis: "CPI, general index, 2018=100 (the official statistics office)",
    observations: OBSERVATIONS,
    designationEvidence: "the official gazette notice 2026/17",
    sourceEvidence: "the official statistics office — the CPI series 2026",
  };

  function greenAuthoringPath() {
    findIndexSeriesByCodeMock.mockResolvedValue(undefined);
    insertIndexSeriesDraftMock.mockResolvedValue(indexRow({ status: "DRAFT", version: 1 }));
  }

  it("THE AUTHORING ACT lands DRAFT with the parsed + strictly-ordered observed band", async () => {
    greenAuthoringPath();
    const service = new HyperinflationService({ record: vi.fn() } as never, {} as never);
    const series = await service.createIndexSeries(AUTHORING, ACTOR);
    expect(series.status).toBe("DRAFT");
    expect(insertIndexSeriesDraftMock).toHaveBeenCalledTimes(1);
    const call = vi.mocked(insertIndexSeriesDraftMock).mock.calls[0]![0];
    expect(call.observations).toEqual(OBSERVATIONS);
    expect(call.designationEvidence).toBe("the official gazette notice 2026/17");
    expect(call.sourceEvidence).toBe("the official statistics office — the CPI series 2026");
  });

  it("THE D-08 DESIGNATION LAW — a series without its cited official designation refuses typed with ZERO inserts", async () => {
    greenAuthoringPath();
    const service = new HyperinflationService({ record: vi.fn() } as never, {} as never);
    await expect(
      service.createIndexSeries({ ...AUTHORING, designationEvidence: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(HyperinflationIndexDesignationEvidenceRequiredError);
    expect(insertIndexSeriesDraftMock).not.toHaveBeenCalled();
  });

  it("THE D-05 SOURCE LAW — a series without its cited official-statistics source refuses typed with ZERO inserts", async () => {
    greenAuthoringPath();
    const service = new HyperinflationService({ record: vi.fn() } as never, {} as never);
    await expect(
      service.createIndexSeries({ ...AUTHORING, sourceEvidence: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(HyperinflationIndexSourceEvidenceRequiredError);
    expect(insertIndexSeriesDraftMock).not.toHaveBeenCalled();
  });

  it("the input floors + the code conflict (the uq pair's own reading — zero inserts)", async () => {
    greenAuthoringPath();
    const service = new HyperinflationService({ record: vi.fn() } as never, {} as never);
    await expect(
      service.createIndexSeries({ ...AUTHORING, code: "bad code!" }, ACTOR),
    ).rejects.toBeInstanceOf(HyperinflationIndexCodeInvalidError);
    await expect(
      service.createIndexSeries({ ...AUTHORING, currencyCode: "DOLLAR" }, ACTOR),
    ).rejects.toBeInstanceOf(HyperinflationIndexInputInvalidError);
    await expect(
      service.createIndexSeries({ ...AUTHORING, basis: "  " }, ACTOR),
    ).rejects.toBeInstanceOf(HyperinflationIndexInputInvalidError);
    await expect(
      service.createIndexSeries(
        { ...AUTHORING, observations: { "2026-01-31": "100.00" } },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationIndexInputInvalidError);
    expect(insertIndexSeriesDraftMock).not.toHaveBeenCalled();
    findIndexSeriesByCodeMock.mockResolvedValue(indexRow());
    await expect(service.createIndexSeries(AUTHORING, ACTOR)).rejects.toBeInstanceOf(
      HyperinflationIndexCodeConflictError,
    );
    expect(insertIndexSeriesDraftMock).not.toHaveBeenCalled();
  });

  it("THE DESIGNATION ACT — the one-active-per-currency supersede ladder (the DRAFT activates; the honest status floors)", async () => {
    const service = new HyperinflationService({ record: vi.fn() } as never, {} as never);
    findIndexSeriesByIdMock.mockResolvedValue(indexRow({ status: "DRAFT", version: 1 }));
    findActiveIndexSeriesForCurrencyMock.mockResolvedValue(undefined);
    supersedeIndexSeriesMock.mockResolvedValue(indexRow());
    const activated = await service.activateIndexSeries(INDEX_ID, ACTOR);
    expect(activated.status).toBe("ACTIVE");
    expect(supersedeIndexSeriesMock).toHaveBeenCalledWith(INDEX_ID, "SAR");
    // the honest status floor — an ACTIVE series never re-designates
    findIndexSeriesByIdMock.mockResolvedValue(indexRow());
    await expect(service.activateIndexSeries(INDEX_ID, ACTOR)).rejects.toBeInstanceOf(
      HyperinflationIndexStatusInvalidError,
    );
    // the honest not-found (A7)
    findIndexSeriesByIdMock.mockResolvedValue(undefined);
    await expect(service.activateIndexSeries(INDEX_ID, ACTOR)).rejects.toBeInstanceOf(
      HyperinflationIndexNotFoundError,
    );
    // the concurrent belt — the row moved under the act
    findIndexSeriesByIdMock.mockResolvedValue(indexRow({ status: "DRAFT", version: 1 }));
    supersedeIndexSeriesMock.mockResolvedValue(undefined);
    await expect(service.activateIndexSeries(INDEX_ID, ACTOR)).rejects.toBeInstanceOf(
      HyperinflationIndexStatusInvalidError,
    );
  });

  it("THE RETIRED TERMINAL — an UPDATE never a delete; the never-re-enter law", async () => {
    const service = new HyperinflationService({ record: vi.fn() } as never, {} as never);
    findIndexSeriesByIdMock.mockResolvedValue(indexRow({ status: "DRAFT", version: 1 }));
    retireIndexSeriesMock.mockResolvedValue(indexRow({ status: "RETIRED", version: 2 }));
    const retired = await service.retireIndexSeries(INDEX_ID, ACTOR);
    expect(retired.status).toBe("RETIRED");
    expect(retireIndexSeriesMock).toHaveBeenCalledWith(INDEX_ID);
    // a RETIRED series never re-enters
    findIndexSeriesByIdMock.mockResolvedValue(indexRow({ status: "RETIRED" }));
    await expect(service.retireIndexSeries(INDEX_ID, ACTOR)).rejects.toBeInstanceOf(
      HyperinflationIndexStatusInvalidError,
    );
    findIndexSeriesByIdMock.mockResolvedValue(undefined);
    await expect(service.retireIndexSeries(INDEX_ID, ACTOR)).rejects.toBeInstanceOf(
      HyperinflationIndexNotFoundError,
    );
  });

  it("the boards + the single reads (A7: unknown renders as the honest not-found)", async () => {
    const service = new HyperinflationService({ record: vi.fn() } as never, {} as never);
    listIndexSeriesMock.mockResolvedValue([indexRow()]);
    expect(await service.indexBoard()).toHaveLength(1);
    findIndexSeriesByIdMock.mockResolvedValue(indexRow());
    expect((await service.indexSeries(INDEX_ID)).code).toBe("IDX-SAR-01");
    findIndexSeriesByIdMock.mockResolvedValue(undefined);
    await expect(service.indexSeries(INDEX_ID)).rejects.toBeInstanceOf(
      HyperinflationIndexNotFoundError,
    );
    listHyperinflationRunsMock.mockResolvedValue([runRow()]);
    expect(await service.runBoard(ENTITY_ID)).toHaveLength(1);
    findHyperinflationRunByIdMock.mockResolvedValue(runRow());
    expect((await service.run(RUN_ID)).code).toBe("HYPER-RUN-01");
    findHyperinflationRunByIdMock.mockResolvedValue(undefined);
    await expect(service.run(RUN_ID)).rejects.toBeInstanceOf(HyperinflationRunNotFoundError);
  });
});

// -- (iii) the bounded restatement run act (the G-88 engine) --------------------

describe("PHASE-067 W-309 (iii) — THE BOUNDED RESTATEMENT RUN ACT (the designation gate + the G-88 posting)", () => {
  it("the happy run — the designated series consumed + frozen, the fold restated, ONE journal per run on the single-use release_{seq} ladder, the append-only run row with its persisted inputs + outputs", async () => {
    const harness = greenRunPath(newHarness());
    const result = await harness.service.runRestatement(
      ENTITY_ID,
      {
        code: "HYPER-RUN-01",
        asOf: "2026-09-30",
        evidence: "the 2026-09 restatement analysis (the monetary-position classification memo)",
      },
      ACTOR,
    );
    // the pure computation surfaced to the caller
    expect(result.computation.netMonetaryGainLoss).toBe("-56666.6667");
    expect(result.computation.direction).toBe("LOSS");
    expect(result.journalEntryId).toBe(JOURNAL_ID);
    // **THE G-88 JOURNAL — the single-use source key + the line shape**
    expect(harness.post).toHaveBeenCalledTimes(1);
    const spec = harness.post.mock.calls[0]![0];
    expect(spec.source).toEqual({
      docType: "hyperinflation",
      docId: ENTITY_ID,
      operation: "release_1",
    });
    expect(spec.entryDate).toBe("2026-09-30");
    expect(spec.currency).toBe("SAR");
    expect(
      spec.lines.map((line: { direction: string; purpose: string; amount: string }) =>
        `${line.direction} ${line.purpose} ${line.amount}`,
      ),
    ).toEqual([
      "DEBIT HYPERINFLATION_NET_MONETARY_LOSS 56666.6667",
      "CREDIT HYPERINFLATION_MONETARY_POSITION 56666.6667",
    ]);
    // **THE APPEND-ONLY RUN ROW** — the frozen inputs + the persisted outputs
    expect(insertHyperinflationRunMock).toHaveBeenCalledTimes(1);
    const call = vi.mocked(insertHyperinflationRunMock).mock.calls[0]![0];
    expect(call).toMatchObject({
      code: "HYPER-RUN-01",
      entityId: ENTITY_ID,
      indexId: INDEX_ID,
      asOf: "2026-09-30",
      currencyCode: "SAR",
      netMonetaryExposure: "90000.0000",
      netMonetaryGainLoss: "-56666.6667",
      journalId: JOURNAL_ID,
    });
    expect(call.restatementSnapshot).toMatchObject({
      indexCode: "IDX-SAR-01",
      currencyCode: "SAR",
      designationEvidence: indexRow().designationEvidence,
      sourceEvidence: indexRow().sourceEvidence,
      observations: OBSERVATIONS,
      asOf: "2026-09-30",
    });
    expect(call.results).toMatchObject({
      direction: "LOSS",
      indexAtReportingDate: "200.00",
      historicalNetMonetaryPosition: "90000.0000",
      restatedNetMonetaryPosition: "146666.6667",
      netMonetaryGainLoss: "-56666.6667",
      lineCount: 3,
    });
    // the run row returned COMPLETED with its engine journal link
    expect(result.run.status).toBe("COMPLETED");
    expect(result.run.journalId).toBe(JOURNAL_ID);
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
  });

  it("the second run rides the NEXT rung of the release_{seq} ladder (re-runs are NEW rows, never edits)", async () => {
    const harness = greenRunPath(newHarness());
    hyperinflationReleaseCountMock.mockResolvedValue(1);
    findHyperinflationRunByCodeMock.mockResolvedValue(undefined);
    await harness.service.runRestatement(
      ENTITY_ID,
      {
        code: "HYPER-RUN-02",
        asOf: "2026-09-30",
        evidence: "the 2026-09 restatement analysis (the second run)",
      },
      ACTOR,
    );
    const spec = harness.post.mock.calls[0]![0];
    expect(spec.source.operation).toBe("release_2");
    expect(vi.mocked(insertHyperinflationRunMock).mock.calls[0]![0].code).toBe("HYPER-RUN-02");
  });

  it("**THE VERIFIED-DESIGNATION GATE (D-08/BR-115)** — no ACTIVE series for the base currency is the typed refusal with ZERO residue", async () => {
    const harness = greenRunPath(newHarness());
    findActiveIndexSeriesForCurrencyMock.mockResolvedValue(undefined);
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        {
          code: "HYPER-RUN-GATE",
          asOf: "2026-09-30",
          evidence: "the 2026-09 restatement analysis",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationNotDesignatedError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertHyperinflationRunMock).not.toHaveBeenCalled();
  });

  it("the named-series arm — a DRAFT series named by id is the designation-gate refusal; a foreign-currency series is the single-currency refusal", async () => {
    const harness = greenRunPath(newHarness());
    findIndexSeriesByIdMock.mockResolvedValue(indexRow({ status: "DRAFT", version: 1 }));
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        {
          code: "HYPER-RUN-DRAFT-IDX",
          asOf: "2026-09-30",
          evidence: "the 2026-09 restatement analysis",
          indexId: INDEX_ID,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationNotDesignatedError);
    findIndexSeriesByIdMock.mockResolvedValue(indexRow({ currencyCode: "USD" }));
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        {
          code: "HYPER-RUN-USD-IDX",
          asOf: "2026-09-30",
          evidence: "the 2026-09 restatement analysis",
          indexId: INDEX_ID,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationIndexCurrencyUnsupportedError);
    findIndexSeriesByIdMock.mockResolvedValue(undefined);
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        {
          code: "HYPER-RUN-GHOST-IDX",
          asOf: "2026-09-30",
          evidence: "the 2026-09 restatement analysis",
          indexId: INDEX_ID,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationIndexNotFoundError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertHyperinflationRunMock).not.toHaveBeenCalled();
  });

  it("the entity plane + the run's honest floors — the not-found, the D-05 evidence law, the code shapes, the code conflict, the no-op (each ZERO residue)", async () => {
    const harness = greenRunPath(newHarness());
    // the entity plane — the 034 machinery's own register
    findGroupEntityByIdMock.mockResolvedValue(undefined);
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        { code: "HYPER-RUN-01", asOf: "2026-09-30", evidence: "the restatement analysis" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationEntityNotFoundError);
    findGroupEntityByIdMock.mockResolvedValue({
      id: ENTITY_ID,
      groupId: "g",
      memberTenantId: "m",
      ownershipPercent: "100.0000",
      status: "ACTIVE",
    });
    // THE D-05 EVIDENCE LAW
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        { code: "HYPER-RUN-01", asOf: "2026-09-30", evidence: "  " },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunEvidenceRequiredError);
    // the code shapes + the honest code conflict
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        { code: "bad code!", asOf: "2026-09-30", evidence: "the restatement analysis" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunCodeInvalidError);
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        { code: "HYPER-RUN-01", asOf: "2026-9-30", evidence: "the restatement analysis" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunInputInvalidError);
    findHyperinflationRunByCodeMock.mockResolvedValue(runRow());
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        { code: "HYPER-RUN-01", asOf: "2026-09-30", evidence: "the restatement analysis" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunCodeConflictError);
    // THE NO-OP — a zero-gain/loss run never posts
    findHyperinflationRunByCodeMock.mockResolvedValue(undefined);
    foldMonetaryPositionMock.mockResolvedValue([
      { entryDate: "2026-09-30", kind: "MONETARY_ASSET", direction: "DEBIT", amount: "100.0000" },
    ]);
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        { code: "HYPER-RUN-NOOP", asOf: "2026-09-30", evidence: "the restatement analysis" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunNoOpError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertHyperinflationRunMock).not.toHaveBeenCalled();
  });

  it("THE BOUNDED-RUN LAW at the run act — a fold line before the series' observed band refuses typed with ZERO residue", async () => {
    const harness = greenRunPath(newHarness());
    foldMonetaryPositionMock.mockResolvedValue([
      { entryDate: "2025-12-31", kind: "MONETARY_ASSET", direction: "DEBIT", amount: "1000.0000" },
    ]);
    await expect(
      harness.service.runRestatement(
        ENTITY_ID,
        { code: "HYPER-RUN-PRE", asOf: "2026-09-30", evidence: "the restatement analysis" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunNotBoundedError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertHyperinflationRunMock).not.toHaveBeenCalled();
  });
});

// -- (iv) the standing count pin ------------------------------------------------

describe("PHASE-067 W-309 (iv) — THE STANDING COUNT PIN", () => {
  it("the standing count pin (this wave's own site)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows
    // the pure floors' vocabulary pins
    expect(HYPERINFLATION_CODE_SHAPE.test("IDX-SAR-01")).toBe(true);
    expect(hyperinflationCodeFloor(" IDX-SAR-01 ")).toBe("IDX-SAR-01");
    expect(hyperinflationCodeFloor("HYPER-RUN-01", "run")).toBe("HYPER-RUN-01");
    expect(() => hyperinflationCodeFloor("bad code!")).toThrow(HyperinflationIndexCodeInvalidError);
    expect(() => hyperinflationCodeFloor("bad code!", "run")).toThrow(
      HyperinflationRunCodeInvalidError,
    );
    expect(hyperinflationReleaseOperation(1)).toBe("release_1");
    expect(HYPERINFLATION_RELEASE_OPERATION_PREFIX).toBe("release_");
    expect(G88_PURPOSES).toEqual({
      netMonetaryLoss: "HYPERINFLATION_NET_MONETARY_LOSS",
      netMonetaryGain: "HYPERINFLATION_NET_MONETARY_GAIN",
      monetaryPosition: "HYPERINFLATION_MONETARY_POSITION",
    });
    expect(G88_MONETARY_PURPOSES).toEqual({
      monetaryAsset: "HYPERINFLATION_MONETARY_ASSET",
      monetaryLiability: "HYPERINFLATION_MONETARY_LIABILITY",
    });
  });
});
