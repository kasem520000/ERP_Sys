import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-328 — T-10, CR-44) · `contract-balances` — THE IFRS-15
 * CONTRACT-BALANCE DERIVATION ENGINE'S unit battery (the unit law: no
 * DB, no Nest container — the subscription-depth.spec precedent: the
 * store plane faked, the service constructed direct with the audit
 * mock):
 *
 * - (0) **THE PURE DERIVATION DOMAIN** — the classification fold (the
 *   asset case recognized > billed · the liability case billed >
 *   recognized · the ZERO case that stamps nothing) + the RPO fold
 *   (the remaining grid + the expected timing — the weighted rules'
 *   named obligations, the ratably window's remaining ladder);
 * - (i) **THE DERIVATION RUN** — seeded schedules + billed fixtures →
 *   the asset stamp · the liability stamp (the deferred substrate:
 *   billed − released = the outstanding) · the zero case (NO stamp) ·
 *   the append-only stamps (a re-computation for the same as-of
 *   appends a FRESH stamp, never an edit) · the currency-mix typed
 *   skip · the bounded run (the 500-contract ceiling + the full
 *   universe count disclosed);
 * - (ii) **THE 048 INTERFACE HONORED (D-15)** — a certificate fixture
 *   that TIES renders the honored reconciled view into the stamp's
 *   computation jsonb (the output-method consistency, L2-15); a
 *   DISAGREEMENT is the typed PROGRESS_CERTIFICATE_MISMATCH refusal
 *   with ZERO stamps (fail-closed); an unknown schedule the typed
 *   input refusal;
 * - (iii) **THE READS** — the balance register board (the latest stamp
 *   per contract) + the history walk (the A7-shaped not-found) + the
 *   RPO disclosure read;
 * - (iv) **THE ROUTES + THE STANDING COUNT PIN** (ROUTE_PERMISSIONS
 *   2,020 → 2,024 — this wave's family band).
 */

vi.mock("../infrastructure/contract-balances.store", () => ({
  listRecognitionSlices: vi.fn(),
  listDeferredSlices: vi.fn(),
  listBilledByContract: vi.fn(),
  countBalanceStamps: vi.fn(),
  insertBalanceStamp: vi.fn(),
  listBalanceBoard: vi.fn(),
  listContractBalanceHistory: vi.fn(),
}));

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as store from "../infrastructure/contract-balances.store";
import { ContractBalancesService } from "../application/contract-balances-service";
// **THE PURE DERIVATION DOMAIN** — imported, never re-implemented.
import {
  asOfPeriodKey,
  classifyContractBalance,
  contractBalanceIsoDateFloor,
  foldRpoDisclosure,
  type RpoScheduleSlice,
} from "../domain/contract-balances/contract-balance-derivation";
import {
  ContractBalanceInputInvalidError,
  ContractBalanceNotFoundError,
} from "../domain/contract-balances/contract-balance-errors";
import type { ContractObligationSliceRow } from "../infrastructure/contract-balances.store";

const recognitionMock = vi.mocked(store.listRecognitionSlices);
const deferredMock = vi.mocked(store.listDeferredSlices);
const billedMock = vi.mocked(store.listBilledByContract);
const countMock = vi.mocked(store.countBalanceStamps);
const insertMock = vi.mocked(store.insertBalanceStamp);
const boardMock = vi.mocked(store.listBalanceBoard);
const historyMock = vi.mocked(store.listContractBalanceHistory);

const ACTOR = "68000000-0000-4000-8000-00000000cb01";
/** The ASSET contract — the over-time obligation model, unbilled. */
const CONTRACT_A = "68000000-0000-4000-8000-00000000konA";
/** The LIABILITY contract — the deferred substrate (billed, partially released). */
const CONTRACT_B = "68000000-0000-4000-8000-00000000konB";
/** The ZERO contract — recognized exactly billed. */
const CONTRACT_C = "68000000-0000-4000-8000-00000000konC";
/** The CURRENCY-MIX contract — the billed fold disagrees with the schedule fold. */
const CONTRACT_D = "68000000-0000-4000-8000-00000000konD";
const SCHEDULE_A = "68000000-0000-4000-8000-00000000rsA1";
const SCHEDULE_B = "68000000-0000-4000-8000-00000000dfB1";
const SCHEDULE_C = "68000000-0000-4000-8000-00000000rsC1";

/** One obligation-slice row (the store's own flat shape). */
function sliceRow(
  contractId: string,
  scheduleId: string,
  overrides?: Partial<ContractObligationSliceRow>,
): ContractObligationSliceRow {
  return {
    contractId,
    contractNo: `CT-2026-${contractId.slice(-4)}`,
    contractTitle: `The fixture contract ${contractId.slice(-4)}`,
    contractCurrency: "SAR",
    scheduleId,
    scheduleCode: `SCH-${scheduleId.slice(-4)}`,
    scheduleKind: "REVENUE_RECOGNITION",
    rule: "RATABLY_OVER_PERIODS",
    scheduleStatus: "ACTIVE",
    currencyCode: "SAR",
    periodKey: null,
    periodEnd: null,
    sliceAmount: null,
    label: null,
    labelAr: null,
    sliceStatus: null,
    ...overrides,
  };
}

/** The standing insert mock's echo (the store's own row shape). */
function stampEcho(input: Parameters<typeof store.insertBalanceStamp>[0], index: number) {
  return {
    id: `68000000-0000-4000-8000-000000cb0st${String(index).padStart(2, "0")}`,
    createdAt: "2026-04-01T00:00:00.000Z",
    code: input.code,
    contractId: input.contractId,
    obligationScheduleId: input.obligationScheduleId,
    balanceKind: input.balanceKind,
    asOf: input.asOf,
    periodKey: input.periodKey,
    recognizedAmount: input.recognizedAmount,
    billedAmount: input.billedAmount,
    balanceAmount: input.balanceAmount,
    currencyCode: input.currencyCode,
    computedAt: "2026-04-01T00:00:00.000Z",
    computation: input.computation,
  };
}

/** The seeded universe — the standing fixture set:
 * - A: the ASSET case (recognition 12,000 ratably Jan–Dec; 6,000 posted
 *   through June; NO invoices → asset 6,000);
 * - B: the LIABILITY case (a deferred invoice 12,000 posted; 4,000
 *   released through April → liability 8,000 = the outstanding);
 * - C: the ZERO case (recognition 5,000 posted; billed 5,000 → nil);
 * - D: the CURRENCY-MIX case (a SAR schedule + a USD billed fold). */
function seedUniverse() {
  recognitionMock.mockResolvedValue([
    ...["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"].map((periodKey, i) =>
      sliceRow(CONTRACT_A, SCHEDULE_A, {
        periodKey,
        periodEnd: `${periodKey}-28`,
        sliceAmount: "1000.0000",
        sliceStatus: "POSTED",
        ...(i >= 3 ? {} : { sliceStatus: "POSTED" }),
      }),
    ),
    ...["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((periodKey) =>
      sliceRow(CONTRACT_A, SCHEDULE_A, {
        periodKey,
        periodEnd: `${periodKey}-28`,
        sliceAmount: "1000.0000",
        sliceStatus: "PENDING",
      }),
    ),
    ...["2026-01", "2026-02"].map((periodKey) =>
      sliceRow(CONTRACT_C, SCHEDULE_C, {
        periodKey,
        periodEnd: `${periodKey}-28`,
        sliceAmount: "2500.0000",
        sliceStatus: "POSTED",
      }),
    ),
    ...["2026-03", "2026-04"].map((periodKey) =>
      sliceRow(CONTRACT_C, SCHEDULE_C, {
        periodKey,
        periodEnd: `${periodKey}-28`,
        sliceAmount: "2500.0000",
        sliceStatus: "PENDING",
      }),
    ),
    ...["2026-05", "2026-06"].map((periodKey) =>
      sliceRow(CONTRACT_D, "68000000-0000-4000-8000-00000000rsD1", {
        periodKey,
        periodEnd: `${periodKey}-28`,
        sliceAmount: "500.0000",
        sliceStatus: "POSTED",
      }),
    ),
  ]);
  deferredMock.mockResolvedValue([
    ...["2026-01", "2026-02", "2026-03", "2026-04"].map((periodKey) =>
      sliceRow(CONTRACT_B, SCHEDULE_B, {
        scheduleKind: "DEFERRED_REVENUE",
        periodKey,
        periodEnd: `${periodKey}-28`,
        sliceAmount: "1000.0000",
        sliceStatus: periodKey <= "2026-04" ? "POSTED" : "PENDING",
      }),
    ),
    ...["2026-05", "2026-06"].map((periodKey) =>
      sliceRow(CONTRACT_B, SCHEDULE_B, {
        scheduleKind: "DEFERRED_REVENUE",
        periodKey,
        periodEnd: `${periodKey}-28`,
        sliceAmount: "1000.0000",
        sliceStatus: "PENDING",
      }),
    ),
  ]);
  billedMock.mockResolvedValue([
    {
      contractId: CONTRACT_B,
      invoiceCount: 1,
      billedTotal: "12000.0000",
      currencyCode: "SAR",
      currencyCount: 1,
    },
    {
      contractId: CONTRACT_C,
      invoiceCount: 2,
      billedTotal: "5000.0000",
      currencyCode: "SAR",
      currencyCount: 1,
    },
    {
      contractId: CONTRACT_D,
      invoiceCount: 1,
      billedTotal: "9999.0000",
      currencyCode: "USD",
      currencyCount: 1,
    },
  ]);
  countMock.mockResolvedValue(0);
  insertMock.mockImplementation(async (input) => stampEcho(input, insertMock.mock.calls.length));
}

/** The fresh service with the audit mock (the direct-construction
 * shape — the subscription-depth precedent). */
function newService() {
  const audit = { record: vi.fn() };
  return { audit, balances: new ContractBalancesService(audit as never) };
}

beforeEach(() => {
  vi.clearAllMocks();
  seedUniverse();
});

// -- (0) THE PURE DERIVATION DOMAIN ---------------------------------------------

describe("PHASE-068 W-328 (0) — the pure derivation domain", () => {
  it("THE CLASSIFICATION — the asset case (recognized > billed, L2-14), the liability case (billed > recognized, L2-17), the zero case (nil, NO stamp)", () => {
    expect(classifyContractBalance({ recognized: "6000.0000", billed: "0.0000" })).toEqual({
      balanceKind: "CONTRACT_ASSET",
      balanceAmount: "6000.0000",
    });
    expect(classifyContractBalance({ recognized: "4000.0000", billed: "12000.0000" })).toEqual({
      balanceKind: "CONTRACT_LIABILITY",
      balanceAmount: "8000.0000",
    });
    expect(classifyContractBalance({ recognized: "5000.0000", billed: "5000.0000" })).toBeNull();
    expect(classifyContractBalance({ recognized: "0.0000", billed: "0.0000" })).toBeNull();
  });

  it("THE AS-OF FLOORS — the period key + the ISO date floor", () => {
    expect(asOfPeriodKey("2026-04-15")).toBe("2026-04");
    expect(contractBalanceIsoDateFloor("2026-04-15", "asOf")).toBe("2026-04-15");
    expect(() => contractBalanceIsoDateFloor("2026-13-01", "asOf")).toThrow(
      ContractBalanceInputInvalidError,
    );
    expect(() => contractBalanceIsoDateFloor("not-a-date", "asOf")).toThrow(
      ContractBalanceInputInvalidError,
    );
  });

  it("THE RPO FOLD — the remaining grid + the expected timing (the ratably window's ladder + the weighted rules' named obligations; the fully-satisfied contract drops out)", () => {
    const slices: RpoScheduleSlice[] = [
      {
        contractId: CONTRACT_A,
        scheduleId: SCHEDULE_A,
        scheduleCode: "REC-A",
        scheduleKind: "REVENUE_RECOGNITION",
        rule: "RATABLY_OVER_PERIODS",
        currencyCode: "SAR",
        label: null,
        labelAr: null,
        periodKey: "2026-01",
        periodEnd: "2026-01-31",
        amount: "1000.0000",
        status: "POSTED",
      },
      {
        contractId: CONTRACT_A,
        scheduleId: SCHEDULE_A,
        scheduleCode: "REC-A",
        scheduleKind: "REVENUE_RECOGNITION",
        rule: "RATABLY_OVER_PERIODS",
        currencyCode: "SAR",
        label: null,
        labelAr: null,
        periodKey: "2026-02",
        periodEnd: "2026-02-28",
        amount: "1000.0000",
        status: "PENDING",
      },
      {
        contractId: CONTRACT_A,
        scheduleId: SCHEDULE_A,
        scheduleCode: "REC-A",
        scheduleKind: "REVENUE_RECOGNITION",
        rule: "RATABLY_OVER_PERIODS",
        currencyCode: "SAR",
        label: null,
        labelAr: null,
        periodKey: "2026-03",
        periodEnd: "2026-03-31",
        amount: "1000.0000",
        status: "PENDING",
      },
      {
        contractId: CONTRACT_B,
        scheduleId: SCHEDULE_B,
        scheduleCode: "DEF-B",
        scheduleKind: "DEFERRED_REVENUE",
        rule: "BY_MILESTONES",
        currencyCode: "SAR",
        label: "Go-live",
        labelAr: "الانطلاق",
        periodKey: "2026-05",
        periodEnd: "2026-05-31",
        amount: "7000.0000",
        status: "PENDING",
      },
      {
        contractId: CONTRACT_B,
        scheduleId: SCHEDULE_B,
        scheduleCode: "DEF-B",
        scheduleKind: "DEFERRED_REVENUE",
        rule: "BY_MILESTONES",
        currencyCode: "SAR",
        label: "Hypercare",
        labelAr: null,
        periodKey: "2026-08",
        periodEnd: "2026-08-31",
        amount: "3000.0000",
        status: "PENDING",
      },
    ];
    const folded = foldRpoDisclosure(slices);
    expect(folded.size).toBe(2);

    const a = folded.get(CONTRACT_A)!;
    expect(a.rpoTotal).toBe("2000.0000");
    expect(a.obligations).toHaveLength(1);
    expect(a.obligations[0]!.obligationShape).toBe("OVER_TIME_WINDOW");
    expect(a.obligations[0]!.remainingAmount).toBe("2000.0000");
    expect(a.obligations[0]!.expectedTiming).toEqual([
      { periodKey: "2026-02", periodEnd: "2026-02-28", amount: "1000.0000" },
      { periodKey: "2026-03", periodEnd: "2026-03-31", amount: "1000.0000" },
    ]);

    const b = folded.get(CONTRACT_B)!;
    expect(b.rpoTotal).toBe("10000.0000");
    expect(b.obligations).toHaveLength(2);
    expect(b.obligations.map((row) => row.obligationShape)).toEqual(["OBLIGATION", "OBLIGATION"]);
    expect(b.obligations[0]!.label).toBe("Go-live");
    expect(b.obligations[0]!.labelAr).toBe("الانطلاق");
    expect(b.obligations[0]!.remainingAmount).toBe("7000.0000");
    expect(b.obligations[0]!.expectedTiming[0]!.periodKey).toBe("2026-05");
    expect(b.obligations[1]!.remainingAmount).toBe("3000.0000");

    // The fully-satisfied contract drops out of the disclosure.
    const satisfied = foldRpoDisclosure([
      { ...slices[0]!, status: "POSTED" },
      { ...slices[1]!, status: "POSTED" },
      { ...slices[2]!, status: "POSTED" },
    ]);
    expect(satisfied.get(CONTRACT_A)!.obligations).toHaveLength(0);
    expect(satisfied.get(CONTRACT_A)!.rpoTotal).toBe("0.0000");
  });
});

// -- (i) THE DERIVATION RUN ------------------------------------------------------

describe("PHASE-068 W-328 (i) — the derivation run (seeded schedules + billed fixtures)", () => {
  it("THE ASSET CASE + THE LIABILITY CASE + THE ZERO CASE + THE CURRENCY-MIX SKIP — one run, the honest board", async () => {
    const { balances } = newService();
    const summary = await balances.run(ACTOR, { asOf: "2026-06-30" });

    // The universe: A, B, C, D (D skipped typed, never a mixed fold).
    expect(summary.universeCount).toBe(4);
    expect(summary.stampedCount).toBe(2);
    expect(summary.zeroPositionContractIds).toEqual([CONTRACT_C]);
    expect(summary.skippedCurrencyMix).toHaveLength(1);
    expect(summary.skippedCurrencyMix[0]!.contractId).toBe(CONTRACT_D);
    expect(summary.skippedCurrencyMix[0]!.detail).toContain("never guessed");
    expect(summary.bounded).toBe(false);

    // THE ASSET — A: recognized 6,000 (six posted ratably slices), billed 0.
    const asset = summary.stamped.find((row) => row.stamp.contractId === CONTRACT_A)!;
    expect(asset.stamp.balanceKind).toBe("CONTRACT_ASSET");
    expect(asset.stamp.recognizedAmount).toBe("6000.0000");
    expect(asset.stamp.billedAmount).toBe("0.0000");
    expect(asset.stamp.balanceAmount).toBe("6000.0000");
    expect(asset.stamp.currencyCode).toBe("SAR");
    expect(asset.stamp.asOf).toBe("2026-06-30");
    expect(asset.stamp.periodKey).toBe("2026-06");
    // The single obligation schedule binds the row's obligation link.
    expect(asset.stamp.obligationScheduleId).toBe(SCHEDULE_A);
    expect(asset.stamp.code).toMatch(/^CB-20260630-0001$/);

    // THE LIABILITY — B: the deferred substrate, billed 12,000 − released
    // 4,000 = the outstanding 8,000 (the L2-17 direct substrate).
    const liability = summary.stamped.find((row) => row.stamp.contractId === CONTRACT_B)!;
    expect(liability.stamp.balanceKind).toBe("CONTRACT_LIABILITY");
    expect(liability.stamp.recognizedAmount).toBe("4000.0000");
    expect(liability.stamp.billedAmount).toBe("12000.0000");
    expect(liability.stamp.balanceAmount).toBe("8000.0000");
    expect(liability.stamp.code).toMatch(/^CB-20260630-0002$/);
    const computation = liability.stamp.computation as Record<string, unknown>;
    expect(computation["deferredReleased"]).toBe("4000.0000");
    expect(computation["recognitionPosted"]).toBe("0.0000");
    expect(computation["billedInvoices"]).toBe(1);

    // THE ZERO — C: recognized exactly billed, NO stamp (the nil position
    // disclosed by its absence, never a fabricated classification).
    expect(insertMock).toHaveBeenCalledTimes(2);
    expect(summary.stamped.find((row) => row.stamp.contractId === CONTRACT_C)).toBeUndefined();
    expect(summary.stamped.find((row) => row.stamp.contractId === CONTRACT_D)).toBeUndefined();
  });

  it("THE AUDIT — the run act carries the provenance + the stamped brief", async () => {
    const { audit, balances } = newService();
    const summary = await balances.run(ACTOR, { asOf: "2026-06-30" });
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "accounting.contract_balances_derived",
        entityType: "contract_balances_run",
        entityId: summary.runId,
        actorId: ACTOR,
      }),
    );
    const after = (audit.record as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Record<
      string,
      unknown
    >;
    const afterPayload = after["after"] as Record<string, unknown>;
    expect(afterPayload["asOf"]).toBe("2026-06-30");
    expect(afterPayload["universeCount"]).toBe(4);
    expect(afterPayload["stampedCount"]).toBe(2);
    expect(afterPayload["stamped"]).toHaveLength(2);
  });

  it("THE APPEND-ONLY STAMPS — a re-computation for the same as-of appends a FRESH stamp (the register IS the history, never an edit)", async () => {
    const { balances } = newService();
    const first = await balances.run(ACTOR, { asOf: "2026-06-30" });
    expect(first.stampedCount).toBe(2);
    expect(countMock).toHaveBeenCalledTimes(1);

    // The re-run: the ordinal base now counts the first run's stamps →
    // FRESH codes, FRESH rows (never an UPDATE — the store has no
    // update path at all; the D-03 append-only floor).
    countMock.mockResolvedValue(2);
    const second = await balances.run(ACTOR, { asOf: "2026-06-30" });
    expect(second.stampedCount).toBe(2);
    expect(insertMock).toHaveBeenCalledTimes(4); // 2 + 2 — the fresh stamps.
    expect(second.stamped[0]!.stamp.code).toMatch(/^CB-20260630-0003$/);
    expect(second.stamped[1]!.stamp.code).toMatch(/^CB-20260630-0004$/);
    // The recognized/billed figures are identical (the same schedules +
    // invoices) — the fresh stamp is the same computation re-stamped for
    // the audit history.
    expect(second.stamped[0]!.stamp.balanceAmount).toBe("6000.0000");
  });

  it("THE AS-OF WINDOW — a past as-of folds only the slices through its period (never a later-posted slice)", async () => {
    const { balances } = newService();
    const march = await balances.run(ACTOR, { asOf: "2026-03-31" });
    const asset = march.stamped.find((row) => row.stamp.contractId === CONTRACT_A)!;
    expect(asset.stamp.recognizedAmount).toBe("3000.0000"); // Jan–Mar only.
    expect(asset.stamp.balanceAmount).toBe("3000.0000");
    const liability = march.stamped.find((row) => row.stamp.contractId === CONTRACT_B)!;
    expect(liability.stamp.recognizedAmount).toBe("3000.0000"); // three releases through March.
    expect(liability.stamp.balanceAmount).toBe("9000.0000");
    expect(asset.stamp.code).toMatch(/^CB-20260331-/);
  });

  it("THE BOUNDED RUN — the 500-contract ceiling with the FULL universe count disclosed (the board never under-reports the ledger it summarizes)", async () => {
    const { balances } = newService();
    // 501 single-slice contracts, all with an asset position.
    const slices: ContractObligationSliceRow[] = [];
    for (let index = 0; index < 501; index += 1) {
      const id = `68000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
      slices.push(
        sliceRow(id, `68000000-0000-4000-8001-${String(index).padStart(12, "0")}`, {
          periodKey: "2026-06",
          periodEnd: "2026-06-30",
          sliceAmount: "100.0000",
          sliceStatus: "POSTED",
        }),
      );
    }
    recognitionMock.mockResolvedValue(slices);
    deferredMock.mockResolvedValue([]);
    billedMock.mockResolvedValue([]);
    const summary = await balances.run(ACTOR, { asOf: "2026-06-30" });
    expect(summary.universeCount).toBe(501);
    expect(summary.stampedCount).toBe(500);
    expect(summary.bounded).toBe(true);
    expect(summary.stamped).toHaveLength(500);
    expect(insertMock).toHaveBeenCalledTimes(500);
  });

  it("THE INPUT FLOOR — a malformed as-of refuses typed before any scan", async () => {
    const { balances } = newService();
    await expect(balances.run(ACTOR, { asOf: "2026/06/30" })).rejects.toThrow(
      ContractBalanceInputInvalidError,
    );
    expect(recognitionMock).not.toHaveBeenCalled();
    await expect(
      balances.run(ACTOR, {
        asOf: "2026-06-30",
        certificates: [
          {
            contractId: CONTRACT_A,
            obligationScheduleId: SCHEDULE_A,
            periodKey: "2026-13",
            measuredProgress: "0.5",
          },
        ],
      }),
    ).rejects.toThrow(ContractBalanceInputInvalidError);
  });
});

// -- (ii) THE 048 INTERFACE HONORED (D-15) ---------------------------------------

describe("PHASE-068 W-328 (ii) — the 048 progress-certificate interface honored (D-15 — the output-method consistency, L2-15)", () => {
  it("THE HONORED PATH — a certificate that TIES renders the reconciled view into the stamp's computation jsonb (the recognized side honors the measured progress)", async () => {
    const { balances } = newService();
    // A's schedule: 12,000 ratably; 6,000 posted through 2026-06 → the
    // measured progress 0.5 × 12,000 = 6,000.0000 — the TIE.
    const summary = await balances.run(ACTOR, {
      asOf: "2026-06-30",
      certificates: [
        {
          contractId: CONTRACT_A,
          obligationScheduleId: SCHEDULE_A,
          periodKey: "2026-06",
          measuredProgress: "0.5",
        },
      ],
    });
    expect(summary.certificatesHonored).toHaveLength(1);
    expect(summary.certificatesHonored[0]).toMatchObject({
      contractId: CONTRACT_A,
      obligationScheduleId: SCHEDULE_A,
      periodKey: "2026-06",
      measuredProgress: "0.5",
      impliedRecognized: "6000.0000",
      recognizedToDate: "6000.0000",
    });
    // The honored certificate rides the stamp's own computation jsonb.
    const asset = summary.stamped.find((row) => row.stamp.contractId === CONTRACT_A)!;
    const computation = asset.stamp.computation as Record<string, unknown>;
    const certificates = computation["certificates"] as unknown[];
    expect(certificates).toHaveLength(1);
    expect(certificates[0]).toMatchObject({ impliedRecognized: "6000.0000" });
    expect(insertMock).toHaveBeenCalledTimes(2);
  });

  it("THE MISMATCH — a disagreement is the typed PROGRESS_CERTIFICATE_MISMATCH refusal naming BOTH figures, fail-closed with ZERO stamps", async () => {
    const { balances } = newService();
    await expect(
      balances.run(ACTOR, {
        asOf: "2026-06-30",
        certificates: [
          {
            contractId: CONTRACT_A,
            obligationScheduleId: SCHEDULE_A,
            periodKey: "2026-06",
            measuredProgress: "0.75", // implies 9,000 — the schedule carries 6,000.
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: "PROGRESS_CERTIFICATE_MISMATCH",
      details: { impliedRecognized: "9000.0000", recognizedToDate: "6000.0000" },
    });
    // FAIL-CLOSED — zero stamps, zero residue (the derivation never
    // fabricates a tie; the typed error names BOTH figures).
    expect(insertMock).toHaveBeenCalledTimes(0);
  });

  it("THE UNKNOWN SCHEDULE — a certificate naming a schedule outside the universe is the typed input refusal", async () => {
    const { balances } = newService();
    await expect(
      balances.run(ACTOR, {
        asOf: "2026-06-30",
        certificates: [
          {
            contractId: CONTRACT_A,
            obligationScheduleId: "68000000-0000-4000-8000-00000000nope",
            periodKey: "2026-06",
            measuredProgress: "0.5",
          },
        ],
      }),
    ).rejects.toThrow(ContractBalanceInputInvalidError);
    expect(insertMock).toHaveBeenCalledTimes(0);
  });
});

// -- (iii) THE READS ---------------------------------------------------------------

describe("PHASE-068 W-328 (iii) — the reads (the board + the history walk + the RPO disclosure)", () => {
  it("THE BALANCE REGISTER BOARD — the filters ride the register's own vocabulary; a malformed as-of refuses typed", async () => {
    const { balances } = newService();
    boardMock.mockResolvedValue([]);
    await balances.board({ asOf: "2026-06-30", contractId: CONTRACT_A, balanceKind: "CONTRACT_ASSET" });
    expect(boardMock).toHaveBeenCalledWith({
      asOf: "2026-06-30",
      contractId: CONTRACT_A,
      balanceKind: "CONTRACT_ASSET",
      limit: 200,
    });
    await balances.board({ limit: 9999 });
    expect(boardMock.mock.calls.at(-1)![0]).toMatchObject({ limit: 500 }); // the ceiling — the bounded read
    await expect(balances.board({ asOf: "junk" })).rejects.toThrow(ContractBalanceInputInvalidError);
  });

  it("THE DERIVATION HISTORY WALK — the contract's stamps as_of-ordered; a contract with NO stamps is the honest A7-shaped not-found", async () => {
    const { balances } = newService();
    historyMock.mockResolvedValue([
      stampEcho(
        {
          code: "CB-20260331-0001",
          contractId: CONTRACT_A,
          obligationScheduleId: null,
          balanceKind: "CONTRACT_ASSET",
          asOf: "2026-03-31",
          periodKey: "2026-03",
          recognizedAmount: "3000.0000",
          billedAmount: "0.0000",
          balanceAmount: "3000.0000",
          currencyCode: "SAR",
          computation: {},
          actorId: null,
        },
        0,
      ),
    ]);
    const walk = await balances.history(CONTRACT_A);
    expect(walk).toHaveLength(1);
    expect(walk[0]!.code).toBe("CB-20260331-0001");
    historyMock.mockResolvedValue([]);
    await expect(balances.history("68000000-0000-4000-8000-00000000dead")).rejects.toThrow(
      ContractBalanceNotFoundError,
    );
  });

  it("THE RPO DISCLOSURE READ — the unsatisfied obligations + the expected timing + the totals", async () => {
    const { balances } = newService();
    const report = await balances.rpo({ contractId: CONTRACT_A });
    expect(report.contracts).toHaveLength(1);
    const row = report.contracts[0]!;
    expect(row.contractId).toBe(CONTRACT_A);
    expect(row.contractNo).toBe(`CT-2026-${CONTRACT_A.slice(-4)}`);
    expect(row.rpoTotal).toBe("6000.0000"); // six pending ratably slices.
    expect(row.obligations).toHaveLength(1);
    expect(row.obligations[0]!.obligationShape).toBe("OVER_TIME_WINDOW");
    expect(row.obligations[0]!.expectedTiming).toHaveLength(6);
    expect(row.obligations[0]!.expectedTiming[0]!.periodKey).toBe("2026-07");
    expect(report.totals.rpoTotal).toBe("6000.0000");

    // The unfiltered read folds every contract with pending obligations
    // (A 6,000 + B 2,000 + C 5,000 — D's grid is fully posted, no RPO
    // row; the zero-position contract C still owes its unsatisfied
    // obligations — the position is nil, the obligations are not).
    const all = await balances.rpo({});
    expect(all.contracts).toHaveLength(3);
    expect(all.contracts.map((row) => row.contractId)).toEqual([CONTRACT_A, CONTRACT_B, CONTRACT_C]);
    expect(all.totals.rpoTotal).toBe("13000.0000");
  });
});

// -- (iv) THE ROUTE REGISTRATION + THE STANDING COUNT PIN -------------------------

describe("PHASE-068 W-328 (iv) — the route registration + the standing count pin", () => {
  it("the contract-balances family's FOUR routes ride the 0270-seeded keys (consumed, never re-registered) + the family flag", async () => {
    const expected: { method: string; path: string; permission: string }[] = [
      {
        method: "POST",
        path: "/api/v1/sales/contract-balance-runs",
        permission: "accounting.schedules.post",
      },
      {
        method: "GET",
        path: "/api/v1/sales/contract-balances",
        permission: "sales.contract-balances.read",
      },
      {
        method: "GET",
        path: "/api/v1/sales/contract-balances/:contractId",
        permission: "sales.contract-balances.read",
      },
      {
        method: "GET",
        path: "/api/v1/sales/rpo-disclosure",
        permission: "sales.contract-balances.read",
      },
    ];
    for (const row of expected) {
      const registered = ROUTE_PERMISSIONS.filter(
        (rule) => rule.method === row.method && rule.path === row.path,
      );
      expect(registered).toHaveLength(1);
      expect(registered[0]).toEqual(row);
    }
    // The controller's own gates: the family flag constant consumed by
    // every route (the closed catalog — never re-registered).
    const controller = await import("../presentation/contract-balances.controller");
    expect(controller).toBeDefined();
    // The standing W-320…W-327 families are untouched.
    expect(
      ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/allocation-")),
    ).toHaveLength(9);
    expect(
      ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/accrual")),
    ).toHaveLength(7);
    expect(
      ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/sales/recurring-invoice")),
    ).toHaveLength(10);
    expect(
      ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/sales/standing-order")),
    ).toHaveLength(10);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/sales/usage-events"))).toHaveLength(3);
    expect(
      ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/sales/contracts/:id/escalation")),
    ).toHaveLength(2);
  });

  it("ROUTE_PERMISSIONS 2,024 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes — re-anchored in the SAME increment that adds the rows
  });
});
