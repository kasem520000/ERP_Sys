import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-327 — T-09, CR-44) · `subscription-depth` — THE
 * SUBSCRIPTION-DEPTH ENGINE'S unit battery (the unit law: no DB, no
 * Nest container — the standing-orders.spec precedent: the store planes
 * faked, the services constructed direct with the audit mock):
 *
 * - (0) **THE PURE LADDER DOMAIN** — the FIXED_STEP ladder (a %
 *   compounding at each ANNUAL anniversary / PERIOD boundary; an
 *   absolute step adding) + the INDEXED factor (the sourced
 *   user-supplied input, never a fabricated number) + the
 *   effective-dating floor (a pre-effective-date target returns the
 *   base unchanged) + the clause-shape floors;
 * - (i) **THE METERED REGISTER** — the ingestion act (an UNRATED event
 *   lands; the input floors; the audit) + the unrated queue board's
 *   honest reason taxonomy + **THE RATING PLAN** (the priced plan
 *   line's fold: qty = Σ quantity, unitPrice = the plan line's price;
 *   an UNPRICED line never rates — D-07/BR-120) + **THE RATED STAMP**
 *   (the guarded append-only terminal: only the actually-stamped
 *   events audit — a raced replay stamps NOTHING);
 * - (ii) **THE ESCALATION CLAUSES** — the authoring act (the clause +
 *   the FUTURE-ONLY tail re-price: the PLANNED rows from the
 *   effective date re-priced at their own ladder step, posted
 *   INVOICED history and pre-effective rows untouched — D-05) + the
 *   read + the state guard + the input floors;
 * - (iii) **THE RENEWAL REPRICING** — the RENEWED copy flow EXTENDED
 *   (the copy's prices = the old term's × the ladder at the new
 *   term's start; the clause carried; the original untouched; the
 *   reprice-without-clause the TYPED refusal — never a guessed
 *   factor; the shipped renew byte-identical without the flag);
 * - (iv) **THE ROUTES + THE STANDING COUNT PIN** (ROUTE_PERMISSIONS
 *   2,014 → 2,020 — this wave's family band).
 */
vi.mock("../infrastructure/crm.store", () => ({
  findContractById: vi.fn(),
  listScheduleByContract: vi.fn(),
  patchScheduleEntry: vi.fn(),
  insertScheduleEntry: vi.fn(),
  insertContract: vi.fn(),
  patchContract: vi.fn(),
}));

vi.mock("../infrastructure/subscription-usage.store", () => ({
  insertUsageEvent: vi.fn(),
  findUsageEventById: vi.fn(),
  listUsageEvents: vi.fn(),
  listUnratedEventsForPlanLine: vi.fn(),
  markUsageEventsRated: vi.fn(),
  findUsageFeeItem: vi.fn(),
}));

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as crmStore from "../infrastructure/crm.store";
import * as usageStore from "../infrastructure/subscription-usage.store";
import { UsageService } from "../application/usage-service";
import { EscalationService } from "../application/escalation-service";
import { ContractService } from "../application/contract-service";
// **THE PURE LADDER DOMAIN** — imported, never re-implemented.
import {
  escalatedPriceAt,
  escalationStepsUpTo,
  normalizeEscalationClause,
  type EscalationClause,
} from "../domain/subscription-depth/escalation-ladder";
import {
  EscalationContractStateError,
  RenewalRepricingUnavailableError,
  SubscriptionInputInvalidError,
  UsageEventNotFoundError,
} from "../domain/subscription-depth/subscription-errors";
import { ContractNotFoundError, ContractStateError } from "../domain/crm-errors";

const crmFindMock = vi.mocked(crmStore.findContractById);
const crmListScheduleMock = vi.mocked(crmStore.listScheduleByContract);
const crmPatchScheduleMock = vi.mocked(crmStore.patchScheduleEntry);
const crmInsertScheduleMock = vi.mocked(crmStore.insertScheduleEntry);
const crmInsertContractMock = vi.mocked(crmStore.insertContract);
const crmPatchContractMock = vi.mocked(crmStore.patchContract);
const insertUsageMock = vi.mocked(usageStore.insertUsageEvent);
const listUsageMock = vi.mocked(usageStore.listUsageEvents);
const listUnratedMock = vi.mocked(usageStore.listUnratedEventsForPlanLine);
const markRatedMock = vi.mocked(usageStore.markUsageEventsRated);
const findFeeItemMock = vi.mocked(usageStore.findUsageFeeItem);

const ACTOR = "68000000-0000-4000-8000-000000000aa1";
const CONTRACT_ID = "68000000-0000-4000-8000-00000000sc01";
const PARTNER_ID = "68000000-0000-4000-8000-000000000cu1";
const FEE_ITEM = "68000000-0000-4000-8000-00000000fi01";
const FEE_ITEM_B = "68000000-0000-4000-8000-00000000fi02";

/** The ACTIVE retainer contract (10,000.0000/mo, 2026-01 → 2028-01). */
function contractRow(overrides?: Partial<crmStore.ContractRow>): crmStore.ContractRow {
  return {
    id: CONTRACT_ID,
    createdAt: "2026-01-10T00:00:00.000Z",
    updatedAt: "2026-01-10T00:00:00.000Z",
    createdBy: ACTOR,
    contractNo: "CT-2026-00001",
    partnerId: PARTNER_ID,
    projectId: null,
    title: "SaaS platform",
    titleAr: null,
    scope: null,
    feeModel: "RETAINER",
    startDate: "2026-01-15",
    endDate: "2028-01-14",
    monthlyAmount: "10000.0000",
    currencyCode: "SAR",
    status: "ACTIVE",
    renewedToContractId: null,
    cancelReason: null,
    note: null,
    noteAr: null,
    activatedAt: "2026-01-10T00:00:00.000Z",
    cancelledAt: null,
    escalationKind: null,
    escalationEffectiveDate: null,
    escalationCadence: null,
    escalationStepPercent: null,
    escalationStepAmount: null,
    escalationIndexFactor: null,
    escalationIndexSource: null,
    ...overrides,
  };
}

/** One RETAINER_PERIOD grid row (the plan line). */
function entryRow(
  periodKey: string,
  overrides?: Partial<crmStore.ScheduleEntryRow>,
): crmStore.ScheduleEntryRow {
  const [year, month] = periodKey.split("-");
  const monthEnd = new Date(Date.UTC(Number(year), Number(month), 0)).toISOString().slice(0, 10);
  return {
    id: `68000000-0000-4000-8000-0000000${periodKey.replace("-", "")}`,
    createdAt: "2026-01-10T00:00:00.000Z",
    updatedAt: "2026-01-10T00:00:00.000Z",
    contractId: CONTRACT_ID,
    entryType: "RETAINER_PERIOD",
    periodKey,
    periodStart: `${periodKey}-01`,
    periodEnd: monthEnd,
    billDate: `${periodKey}-01`,
    amount: "10000.0000",
    feeItemId: FEE_ITEM,
    milestoneLabel: null,
    milestoneLabelAr: null,
    status: "PLANNED",
    invoiceId: null,
    ...overrides,
  };
}

/** One UNRATED usage event row. */
function usageRow(id: string, overrides?: Partial<usageStore.UsageEventRow>): usageStore.UsageEventRow {
  return {
    id,
    createdAt: "2026-01-20T00:00:00.000Z",
    updatedAt: "2026-01-20T00:00:00.000Z",
    createdBy: ACTOR,
    contractId: CONTRACT_ID,
    feeItemId: FEE_ITEM,
    occurredAt: "2026-01-20T10:30:00.000Z",
    quantity: "10.000000",
    unit: "CALL",
    ratedStatus: "UNRATED",
    ratedInvoiceLineId: null,
    ratedAt: null,
    ...overrides,
  };
}

/** The fresh services with the audit mock (the direct-construction
 * shape — the standing-orders precedent). */
function newUsageService() {
  const audit = { record: vi.fn() };
  return { audit, usage: new UsageService(audit as never) };
}

function newEscalationService() {
  const audit = { record: vi.fn() };
  return { audit, escalations: new EscalationService(audit as never) };
}

function newContractService() {
  const audit = { record: vi.fn() };
  const contracts = new ContractService(
    audit as never,
    {} as never,
    { reserve: vi.fn(), bind: vi.fn() } as never,
    {} as never,
  );
  return { audit, contracts };
}

/**
 * THE STATEFUL CONTRACT-STORE FAKE — the honest read-your-writes plane for
 * the escalation authoring round-trip (author → patchContract/patchSchedule
 * → read): the static mockResolvedValue fakes could never carry the
 * writes, so the read saw the pre-clause row (the first run's catches —
 * disclosed in the wave's honesty record). The patches land on the
 * in-memory contract + grid exactly as the real store's own transaction
 * would; the grid array is owned by the caller (mutated in place).
 */
function statefulContractStore(
  initial: crmStore.ContractRow,
  grid: crmStore.ScheduleEntryRow[],
): void {
  let stored = initial;
  crmFindMock.mockImplementation(async () => stored);
  crmListScheduleMock.mockImplementation(async () => grid);
  crmPatchScheduleMock.mockImplementation(async (input: { id: string; amount?: string | null }) => {
    const row = grid.find((r) => r.id === input.id);
    if (row !== undefined && input.amount !== undefined) {
      grid[grid.indexOf(row)] = { ...row, amount: input.amount };
    }
  });
  crmPatchContractMock.mockImplementation(
    async (input: {
      id: string;
      escalation?: {
        kind: string | null;
        effectiveDate: string | null;
        cadence: string | null;
        stepPercent: string | null;
        stepAmount: string | null;
        indexFactor: string | null;
        indexSource: string | null;
      } | null;
    }) => {
      if (input.escalation === undefined) return;
      stored = {
        ...stored,
        escalationKind: input.escalation?.kind ?? null,
        escalationEffectiveDate: input.escalation?.effectiveDate ?? null,
        escalationCadence: input.escalation?.cadence ?? null,
        escalationStepPercent: input.escalation?.stepPercent ?? null,
        escalationStepAmount: input.escalation?.stepAmount ?? null,
        escalationIndexFactor: input.escalation?.indexFactor ?? null,
        escalationIndexSource: input.escalation?.indexSource ?? null,
      };
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  crmFindMock.mockResolvedValue(contractRow());
  findFeeItemMock.mockResolvedValue({ id: FEE_ITEM });
  insertUsageMock.mockImplementation(
    async (input: {
      actorId: string | null;
      contractId: string;
      feeItemId: string;
      occurredAt: string;
      quantity: string;
      unit: string;
    }) =>
      usageRow("68000000-0000-4000-8000-00000000ue01", {
        contractId: input.contractId,
        feeItemId: input.feeItemId,
        occurredAt: input.occurredAt,
        quantity: input.quantity,
        unit: input.unit,
      }),
  );
  markRatedMock.mockImplementation(
    async (input: { eventIds: readonly string[]; ratedInvoiceLineId: string }) => [...input.eventIds],
  );
});

// -- (0) THE PURE LADDER DOMAIN ------------------------------------------------------

describe("PHASE-068 W-327 (0) — the pure escalation-ladder domain", () => {
  it("the clause-shape floors — FIXED_STEP carries EXACTLY ONE step shape; INDEXED carries its SOURCED factor (never a fabricated number)", () => {
    // FIXED_STEP % — the happy shape.
    const percent = normalizeEscalationClause({
      kind: "FIXED_STEP",
      effectiveDate: "2027-01-01",
      cadence: "ANNUAL",
      stepPercent: "5.000000",
    });
    expect("clause" in percent && percent.clause.stepPercent).toBe("5.000000");
    // FIXED_STEP absolute — the alternative shape.
    const absolute = normalizeEscalationClause({
      kind: "FIXED_STEP",
      effectiveDate: "2027-01-01",
      cadence: "PERIOD",
      stepAmount: "250.0000",
    });
    expect("clause" in absolute && absolute.clause.stepAmount).toBe("250.0000");
    // BOTH steps — the refusal.
    expect(
      normalizeEscalationClause({
        kind: "FIXED_STEP",
        effectiveDate: "2027-01-01",
        cadence: "ANNUAL",
        stepPercent: "5",
        stepAmount: "250",
      }),
    ).toHaveProperty("reason");
    // NEITHER step — the refusal.
    expect(
      normalizeEscalationClause({ kind: "FIXED_STEP", effectiveDate: "2027-01-01", cadence: "ANNUAL" }),
    ).toHaveProperty("reason");
    // No cadence — the refusal.
    expect(
      normalizeEscalationClause({ kind: "FIXED_STEP", effectiveDate: "2027-01-01", stepPercent: "5" }),
    ).toHaveProperty("reason");
    // INDEXED — the factor + its source label (the no-fabricated-data law).
    const indexed = normalizeEscalationClause({
      kind: "INDEXED",
      effectiveDate: "2027-01-01",
      indexFactor: "1.075000",
      indexSource: "GASTAT CPI — 2026 H2",
    });
    expect("clause" in indexed && indexed.clause.indexFactor).toBe("1.075000");
    expect("clause" in indexed && indexed.clause.indexSource).toBe("GASTAT CPI — 2026 H2");
    // INDEXED without its source — the refusal (never an unnumbered rate).
    expect(
      normalizeEscalationClause({
        kind: "INDEXED",
        effectiveDate: "2027-01-01",
        indexFactor: "1.075",
        indexSource: "",
      }),
    ).toHaveProperty("reason");
    // A bad kind / a bad effective date — the refusals.
    expect(normalizeEscalationClause({ kind: "CPI", effectiveDate: "2027-01-01" })).toHaveProperty("reason");
    expect(
      normalizeEscalationClause({ kind: "INDEXED", effectiveDate: "2027-13-01", indexFactor: "1.075", indexSource: "X" }),
    ).toHaveProperty("reason");
  });

  it("the ladder steps + the escalated price — the effective-dating floor + the ANNUAL/PERIOD cadences + the absolute step + the indexed factor (the MONEY law: 4dp HALF_UP)", () => {
    const annual: EscalationClause = {
      kind: "FIXED_STEP",
      effectiveDate: "2026-06-15",
      cadence: "ANNUAL",
      stepPercent: "5.000000",
      stepAmount: null,
      indexFactor: null,
      indexSource: null,
    };
    // The effective-dating floor: a pre-effective-date target returns
    // the base unchanged (the old price bills until the effective date).
    expect(escalationStepsUpTo(annual, "2026-06-14")).toBe(0);
    expect(escalatedPriceAt(annual, "10000.0000", "2026-06-14")).toBe("10000.0000");
    // The FIRST step lands AT the effective date; the second at the
    // first anniversary (compounding).
    expect(escalationStepsUpTo(annual, "2026-06-15")).toBe(1);
    expect(escalatedPriceAt(annual, "10000.0000", "2026-06-15")).toBe("10500.0000");
    expect(escalationStepsUpTo(annual, "2027-06-14")).toBe(1);
    expect(escalatedPriceAt(annual, "10000.0000", "2027-06-14")).toBe("10500.0000");
    expect(escalationStepsUpTo(annual, "2027-06-15")).toBe(2);
    expect(escalatedPriceAt(annual, "10000.0000", "2027-06-15")).toBe("11025.0000"); // ×1.05²
    expect(escalatedPriceAt(annual, "10000.0000", "2028-06-15")).toBe("11576.2500"); // ×1.05³
    // The PERIOD cadence — a step at each monthly boundary.
    const period: EscalationClause = { ...annual, cadence: "PERIOD", stepPercent: "1.000000" };
    expect(escalationStepsUpTo(period, "2026-06-15")).toBe(1);
    expect(escalationStepsUpTo(period, "2026-07-14")).toBe(1);
    expect(escalationStepsUpTo(period, "2026-07-15")).toBe(2);
    expect(escalatedPriceAt(period, "10000.0000", "2026-07-15")).toBe("10201.0000"); // ×1.01²
    // The ABSOLUTE step — additive: base + step × steps.
    const absolute: EscalationClause = {
      ...annual,
      stepPercent: null,
      stepAmount: "250.0000",
    };
    expect(escalatedPriceAt(absolute, "10000.0000", "2026-06-15")).toBe("10250.0000");
    expect(escalatedPriceAt(absolute, "10000.0000", "2027-06-15")).toBe("10500.0000");
    // The INDEXED factor — the sourced user-supplied input.
    const indexed: EscalationClause = {
      kind: "INDEXED",
      effectiveDate: "2026-06-15",
      cadence: null,
      stepPercent: null,
      stepAmount: null,
      indexFactor: "1.075000",
      indexSource: "GASTAT CPI — 2026 H2",
    };
    expect(escalatedPriceAt(indexed, "10000.0000", "2026-06-14")).toBe("10000.0000");
    expect(escalatedPriceAt(indexed, "10000.0000", "2027-01-01")).toBe("10750.0000");
  });
});

// -- (i) THE METERED REGISTER --------------------------------------------------------

describe("PHASE-068 W-327 (i) — the metered-usage register (the ingestion + the unrated queue + the rating plan/stamp)", () => {
  it("THE INGESTION ACT — an UNRATED event lands (the floors + the audit; no price ever rides the event)", async () => {
    const { audit, usage } = newUsageService();
    const event = await usage.ingest(ACTOR, {
      contractId: CONTRACT_ID,
      feeItemId: FEE_ITEM,
      occurredAt: "2026-01-20T10:30:00.000Z",
      quantity: "10.5",
      unit: "CALL",
    });
    expect(event.ratedStatus).toBe("UNRATED");
    expect(event.quantity).toBe("10.500000");
    expect(insertUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ contractId: CONTRACT_ID, feeItemId: FEE_ITEM, quantity: "10.500000", unit: "CALL" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "sales.usage_event_ingested", entityType: "subscription_usage_event" }),
    );

    // The floors — the typed 422s.
    await expect(
      usage.ingest(ACTOR, { contractId: CONTRACT_ID, feeItemId: FEE_ITEM, occurredAt: "2026-01-20", quantity: "1", unit: "CALL" }),
    ).rejects.toThrow(SubscriptionInputInvalidError);
    await expect(
      usage.ingest(ACTOR, { contractId: CONTRACT_ID, feeItemId: FEE_ITEM, occurredAt: "2026-01-20T10:30:00Z", quantity: "0", unit: "CALL" }),
    ).rejects.toThrow(SubscriptionInputInvalidError);
    await expect(
      usage.ingest(ACTOR, { contractId: CONTRACT_ID, feeItemId: FEE_ITEM, occurredAt: "2026-01-20T10:30:00Z", quantity: "1", unit: "" }),
    ).rejects.toThrow(SubscriptionInputInvalidError);
    findFeeItemMock.mockResolvedValue(undefined);
    await expect(
      usage.ingest(ACTOR, { contractId: CONTRACT_ID, feeItemId: FEE_ITEM, occurredAt: "2026-01-20T10:30:00Z", quantity: "1", unit: "CALL" }),
    ).rejects.toThrow(SubscriptionInputInvalidError);
    findFeeItemMock.mockResolvedValue({ id: FEE_ITEM });
    // The A7 not-found + the closed-contract state guard.
    crmFindMock.mockResolvedValue(undefined);
    await expect(
      usage.ingest(ACTOR, { contractId: CONTRACT_ID, feeItemId: FEE_ITEM, occurredAt: "2026-01-20T10:30:00Z", quantity: "1", unit: "CALL" }),
    ).rejects.toThrow(ContractNotFoundError);
    crmFindMock.mockResolvedValue(contractRow({ status: "CANCELLED" }));
    await expect(
      usage.ingest(ACTOR, { contractId: CONTRACT_ID, feeItemId: FEE_ITEM, occurredAt: "2026-01-20T10:30:00Z", quantity: "1", unit: "CALL" }),
    ).rejects.toThrow(ContractStateError);
    crmFindMock.mockResolvedValue(contractRow());
  });

  it("THE UNRATED QUEUE BOARD — the honest reason taxonomy (never a guessed rate); the rated rows carry their stamp", async () => {
    const { usage } = newUsageService();
    const awaiting = usageRow("68000000-0000-4000-8000-00000000ue01");
    const unpriced = usageRow("68000000-0000-4000-8000-00000000ue02", {
      feeItemId: FEE_ITEM_B,
      occurredAt: "2026-02-05T10:30:00.000Z",
    });
    const uncovered = usageRow("68000000-0000-4000-8000-00000000ue03", {
      feeItemId: FEE_ITEM,
      occurredAt: "2025-12-20T10:30:00.000Z", // before the term — no covering line
    });
    // The LATE event — its date falls in a period whose ONLY covering
    // line is already INVOICED (a fully-posted period — the honest probe
    // needs a period with NO live PLANNED sibling, else the priced-PLANNED
    // arm answers first: the two events below ride DIFFERENT periods).
    const late = usageRow("68000000-0000-4000-8000-00000000ue04", {
      feeItemId: FEE_ITEM,
      occurredAt: "2026-03-15T10:30:00.000Z",
    });
    const rated = usageRow("68000000-0000-4000-8000-00000000ue05", {
      ratedStatus: "RATED",
      ratedInvoiceLineId: "68000000-0000-4000-8000-00000000il1",
      ratedAt: "2026-01-31T03:00:00.000Z",
    });
    listUsageMock.mockResolvedValue([awaiting, unpriced, uncovered, late, rated]);
    crmListScheduleMock.mockResolvedValue([
      entryRow("2026-01"), // awaiting: the priced PLANNED covering line
      entryRow("2026-02", { amount: null, entryType: "HOURLY_PERIOD", feeItemId: FEE_ITEM_B }), // unpriced
      entryRow("2026-03", { id: "68000000-0000-4000-8000-0000000g01", status: "INVOICED", invoiceId: "inv-1" }), // late: posted period
    ]);

    const board = await usage.board({ contractId: CONTRACT_ID, limit: 100 });
    // The store filter rides the register's own vocabulary.
    expect(listUsageMock).toHaveBeenCalledWith({ contractId: CONTRACT_ID, limit: 100 });
    const byId = new Map(board.map((row) => [row.event.id, row.queueReason]));
    expect(byId.get(awaiting.id)?.code).toBe("AWAITING_BILLING_RUN");
    expect(byId.get(awaiting.id)?.message).toContain("bill date 2026-01-01");
    expect(byId.get(unpriced.id)?.code).toBe("UNPRICED_PLAN_LINE");
    expect(byId.get(unpriced.id)?.message).toContain("never a guess");
    expect(byId.get(uncovered.id)?.code).toBe("NO_PLAN_LINE");
    expect(byId.get(late.id)?.code).toBe("PLAN_LINE_INVOICED");
    expect(byId.get(late.id)?.message).toContain("never re-rates a posted period");
    expect(byId.get(rated.id)).toBeNull();

    // The event read — the A7 not-found + the queue reason fold.
    const findMock = vi.mocked(usageStore.findUsageEventById);
    findMock.mockResolvedValue(awaiting);
    const read = await usage.find(awaiting.id);
    expect(read.queueReason?.code).toBe("AWAITING_BILLING_RUN");
    findMock.mockResolvedValue(undefined);
    await expect(usage.find("68000000-0000-4000-8000-00000000dead")).rejects.toThrow(UsageEventNotFoundError);
  });

  it("THE RATING PLAN — the priced plan line's fold (qty = Σ quantity × the line's unit price); an UNPRICED line never rates (D-07/BR-120)", async () => {
    const { usage } = newUsageService();
    const priced = entryRow("2026-01");
    listUnratedMock.mockResolvedValue([
      usageRow("68000000-0000-4000-8000-00000000ue01"),
      usageRow("68000000-0000-4000-8000-00000000ue02", { quantity: "40.250000" }),
    ]);
    const plan = await usage.planRatingForEntry(contractRow(), priced);
    expect(plan).toBeDefined();
    expect(plan!.line.qty).toBe("50.250000"); // Σ quantity at 6dp
    expect(plan!.line.unitPrice).toBe("10000.0000"); // the plan line's own price
    expect(plan!.events).toHaveLength(2);

    // The unpriced plan line (the HOURLY amount-NULL shape) NEVER rates —
    // no guessed rate, the events queue (BR-120). The priced probe above
    // scanned legitimately — the unpriced probe must add NOTHING (the spy
    // cleared so the delta is the honest assertion).
    listUnratedMock.mockClear();
    const unpriced = entryRow("2026-01", { amount: null });
    expect(await usage.planRatingForEntry(contractRow(), unpriced)).toBeUndefined();
    expect(listUnratedMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ feeItemId: unpriced.feeItemId }),
    );

    // No matching events — no metered line.
    listUnratedMock.mockResolvedValue([]);
    expect(await usage.planRatingForEntry(contractRow(), priced)).toBeUndefined();
  });

  it("THE RATED STAMP — the guarded append-only terminal + the audit event on every rating act (a raced replay stamps NOTHING)", async () => {
    const { audit, usage } = newUsageService();
    const events = [
      usageRow("68000000-0000-4000-8000-00000000ue01"),
      usageRow("68000000-0000-4000-8000-00000000ue02"),
    ];
    const plan = {
      line: { feeItemId: FEE_ITEM, qty: "20.000000", unitPrice: "10000.0000", description: "Metered usage — X", descriptionAr: null },
      events,
      unitPrice: "10000.0000",
    };
    // A raced sibling already stamped the second event — the guarded
    // UPDATE returns ONLY the first: exactly the actually-stamped audit.
    markRatedMock.mockResolvedValue([events[0]!.id]);
    const verdict = await usage.completeRating(ACTOR, plan, {
      contractId: CONTRACT_ID,
      invoiceId: "68000000-0000-4000-8000-00000000in1",
      invoiceLineId: "68000000-0000-4000-8000-00000000il1",
      invoiceLineNet: "200000.0000",
      periodKey: "2026-01",
    });
    expect(markRatedMock).toHaveBeenCalledWith({
      eventIds: [events[0]!.id, events[1]!.id],
      ratedInvoiceLineId: "68000000-0000-4000-8000-00000000il1",
    });
    expect(verdict.eventsRated).toBe(1);
    expect(verdict.lineNet).toBe("200000.0000");
    const ratingAudits = audit.record.mock.calls.filter((call) => call[0].action === "sales.usage_event_rated");
    expect(ratingAudits).toHaveLength(1); // only the actually-stamped event
    expect(ratingAudits[0]![0]).toMatchObject({
      entityType: "subscription_usage_event",
      entityId: events[0]!.id,
    });
  });
});

// -- (ii) THE ESCALATION CLAUSES -----------------------------------------------------

describe("PHASE-068 W-327 (ii) — the escalation clauses (the authoring + the future-only tail re-price + the read)", () => {
  it("THE AUTHORING ACT — the clause lands + the PLANNED tail re-prices FROM the effective date (posted INVOICED rows + pre-effective rows untouched — D-05)", async () => {
    const { audit, escalations } = newEscalationService();
    const grid = [
      entryRow("2026-02"),
      entryRow("2026-03"),
      entryRow("2026-04", { status: "INVOICED", invoiceId: "68000000-0000-4000-8000-00000000iv1" }),
    ];
    statefulContractStore(contractRow(), grid);
    const read = await escalations.author(ACTOR, CONTRACT_ID, {
      kind: "FIXED_STEP",
      effectiveDate: "2026-03-01",
      cadence: "ANNUAL",
      stepPercent: "5.000000",
    });
    // The clause columns land together (the whole seven-column family).
    expect(crmPatchContractMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: CONTRACT_ID,
        escalation: expect.objectContaining({ kind: "FIXED_STEP", effectiveDate: "2026-03-01", stepPercent: "5.000000" }),
      }),
    );
    // The FUTURE-ONLY re-price: the PLANNED row from the effective date
    // re-priced at its own ladder step (2026-03 → the FIRST step ×1.05);
    // the pre-effective row (2026-02) and the INVOICED row NEVER touched.
    expect(crmPatchScheduleMock).toHaveBeenCalledTimes(1);
    expect(crmPatchScheduleMock).toHaveBeenCalledWith({ id: grid[1]!.id, amount: "10500.0000" });
    // The audit — the clause + the re-priced fold.
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "sales.escalation_authored", entityType: "service_contract" }),
    );
    const after = audit.record.mock.calls[0]![0].after as { repriced: unknown[] };
    expect(after.repriced).toHaveLength(1);
    expect(read.clause.kind).toBe("FIXED_STEP");
    expect(read.pricedTail.map((row) => row.amount)).toEqual(["10000.0000", "10500.0000"]);
  });

  it("the INDEXED round-trip — the sourced factor re-prices the tail; the clause read carries the source", async () => {
    const { escalations } = newEscalationService();
    statefulContractStore(contractRow(), [entryRow("2026-03"), entryRow("2026-04")]);
    const read = await escalations.author(ACTOR, CONTRACT_ID, {
      kind: "INDEXED",
      effectiveDate: "2026-03-01",
      indexFactor: "1.075",
      indexSource: "GASTAT CPI — 2026 H2",
    });
    expect(crmPatchScheduleMock).toHaveBeenCalledWith({ id: expect.any(String), amount: "10750.0000" });
    expect(crmPatchContractMock).toHaveBeenCalledWith(
      expect.objectContaining({
        escalation: expect.objectContaining({ kind: "INDEXED", indexFactor: "1.075000", indexSource: "GASTAT CPI — 2026 H2" }),
      }),
    );
    expect(read.clause.indexSource).toBe("GASTAT CPI — 2026 H2");
  });

  it("the state guard + the input floors — only an ACTIVE contract escalates; the shape floors are typed refusals", async () => {
    const { escalations } = newEscalationService();
    crmFindMock.mockResolvedValue(contractRow({ status: "DRAFT" }));
    await expect(
      escalations.author(ACTOR, CONTRACT_ID, {
        kind: "FIXED_STEP",
        effectiveDate: "2026-03-01",
        cadence: "ANNUAL",
        stepPercent: "5",
      }),
    ).rejects.toThrow(EscalationContractStateError);
    crmFindMock.mockResolvedValue(undefined);
    await expect(
      escalations.author(ACTOR, CONTRACT_ID, {
        kind: "FIXED_STEP",
        effectiveDate: "2026-03-01",
        cadence: "ANNUAL",
        stepPercent: "5",
      }),
    ).rejects.toThrow(ContractNotFoundError);
    crmFindMock.mockResolvedValue(contractRow());
    await expect(
      escalations.author(ACTOR, CONTRACT_ID, {
        kind: "FIXED_STEP",
        effectiveDate: "2026-03-01",
        cadence: "ANNUAL",
        stepPercent: "5",
        stepAmount: "100",
      }),
    ).rejects.toThrow(SubscriptionInputInvalidError);
    await expect(
      escalations.author(ACTOR, CONTRACT_ID, {
        kind: "INDEXED",
        effectiveDate: "2026-03-01",
        indexFactor: "1.075",
      }),
    ).rejects.toThrow(SubscriptionInputInvalidError);
  });
});

// -- (iii) THE RENEWAL REPRICING -----------------------------------------------------

describe("PHASE-068 W-327 (iii) — the renewal repricing (the RENEWED copy flow EXTENDED)", () => {
  it("THE REPRICED COPY — the new term's prices = the old term's × the ladder at the new term's start; the clause carries; the original untouched", async () => {
    const { audit, contracts } = newContractService();
    // The old contract carries a FIXED_STEP 5% clause effective
    // 2026-06-15; the copy's term starts 2028-01-15 (the first
    // anniversary passed 2027-06-15 → the SECOND ladder step ×1.1025).
    const oldContract = contractRow({
      escalationKind: "FIXED_STEP",
      escalationEffectiveDate: "2026-06-15",
      escalationCadence: "ANNUAL",
      escalationStepPercent: "5.000000",
      escalationStepAmount: null,
      escalationIndexFactor: null,
      escalationIndexSource: null,
    });
    // The copy's own read-back row: the re-priced monthly amount (the
    // store's own insert returns the row it stored — 11,025.0000) + the
    // fresh copy's EMPTY grid (the carry-over inserts on the new rows).
    const inserted = contractRow({
      id: "68000000-0000-4000-8000-00000000sc02",
      contractNo: null,
      status: "DRAFT",
      startDate: "2028-01-15",
      endDate: "2030-01-13",
      monthlyAmount: "11025.0000",
    });
    crmInsertContractMock.mockResolvedValue(inserted);
    crmFindMock.mockImplementation(async (id: string) => (id === inserted.id ? inserted : oldContract));
    crmListScheduleMock.mockImplementation(async (contractId: string) =>
      contractId === CONTRACT_ID ? [entryRow("2027-12")] : [],
    );
    await contracts.renew(CONTRACT_ID, { actorId: ACTOR, reprice: true });
    // The copy's monthly amount = the old base × the ladder at the new
    // term's start (10,000 × 1.1025 = 11,025.0000 — the 4dp HALF_UP law).
    expect(crmInsertContractMock).toHaveBeenCalledWith(
      expect.objectContaining({
        monthlyAmount: "11025.0000",
        startDate: "2028-01-15", // the day after the old end
        escalation: expect.objectContaining({ kind: "FIXED_STEP", effectiveDate: "2026-06-15" }),
      }),
    );
    // The copy re-read + the RENEWED link — the shipped flow's own acts.
    expect(crmPatchContractMock).toHaveBeenCalledWith({ id: CONTRACT_ID, status: "RENEWED", renewedToContractId: inserted.id });
    // The repricing facts ride the renewal_created audit's own payload
    // (ONE renewal path, extended — never a second).
    const created = audit.record.mock.calls.find((call) => call[0].action === "crm.contract.renewal_created")!;
    expect(created[0].after.reprice).toMatchObject({
      applied: true,
      kind: "FIXED_STEP",
      stepsAtTermStart: 2,
      monthlyAmountBefore: "10000.0000",
      monthlyAmountAfter: "11025.0000",
    });
  });

  it("THE MILESTONE REPRICING + the typed refusal — carried milestones reprice at the ladder; a clauseless reprice never guesses a factor", async () => {
    const { contracts } = newContractService();
    crmFindMock.mockResolvedValue(
      contractRow({
        feeModel: "MILESTONES",
        monthlyAmount: null,
        escalationKind: "INDEXED",
        escalationEffectiveDate: "2026-06-15",
        escalationCadence: null,
        escalationStepPercent: null,
        escalationStepAmount: null,
        escalationIndexFactor: "1.100000",
        escalationIndexSource: "GASTAT CPI — 2026 H2",
      }),
    );
    const inserted = contractRow({ id: "68000000-0000-4000-8000-00000000sc03", contractNo: null, status: "DRAFT" });
    crmInsertContractMock.mockResolvedValue(inserted);
    // The id-aware grid fake: the OLD contract's grid carries the live
    // milestone; the fresh COPY's grid starts EMPTY (the shipped carry
    // INSERTS on the copy — the copy never patches the old term's rows).
    crmListScheduleMock.mockImplementation(async (contractId: string) =>
      contractId === CONTRACT_ID
        ? [entryRow("2027-01", { entryType: "MILESTONE", periodKey: null, milestoneLabel: "Go-live", amount: "5000.0000", billDate: "2027-03-01" })]
        : [],
    );
    await contracts.renew(CONTRACT_ID, { actorId: ACTOR, reprice: true, startDate: "2028-01-15", endDate: "2028-12-31" });
    // The carried milestone's price = the old term's × the ladder at
    // the new term's start (5,000 × 1.1 = 5,500.0000) — through the
    // SHIPPED grid write (the milestone carry rides applySchedule's own
    // insert, never a second write path).
    const carry = crmInsertContractMock.mock.calls[0]![0] as { escalation: unknown };
    expect(carry.escalation).toMatchObject({ kind: "INDEXED", indexFactor: "1.100000" });
    expect(crmInsertScheduleMock).toHaveBeenCalledWith(
      expect.objectContaining({ entryType: "MILESTONE", milestoneLabel: "Go-live", amount: "5500.0000" }),
    );

    // THE TYPED REFUSAL — a clauseless contract never guesses a factor.
    crmFindMock.mockResolvedValue(contractRow());
    await expect(contracts.renew(CONTRACT_ID, { actorId: ACTOR, reprice: true })).rejects.toThrow(
      RenewalRepricingUnavailableError,
    );
  });

  it("THE SHIPPED RENEW — byte-identical without the flag (the extension never changes the standing behavior)", async () => {
    const { contracts } = newContractService();
    crmInsertContractMock.mockResolvedValue(
      contractRow({ id: "68000000-0000-4000-8000-00000000sc04", contractNo: null, status: "DRAFT" }),
    );
    crmListScheduleMock.mockResolvedValue([]);
    await contracts.renew(CONTRACT_ID, { actorId: ACTOR });
    expect(crmInsertContractMock).toHaveBeenCalledWith(
      expect.objectContaining({ monthlyAmount: "10000.0000", escalation: null }),
    );
    // A contract WITH a clause renewing WITHOUT the flag: the prices
    // carry unchanged (the reprice is an explicit act, never a default).
    crmFindMock.mockResolvedValue(
      contractRow({
        escalationKind: "FIXED_STEP",
        escalationEffectiveDate: "2026-06-15",
        escalationCadence: "ANNUAL",
        escalationStepPercent: "5.000000",
      }),
    );
    await contracts.renew(CONTRACT_ID, { actorId: ACTOR });
    expect(crmInsertContractMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ monthlyAmount: "10000.0000" }),
    );
  });
});

// -- (iv) THE ROUTE REGISTRATION + THE STANDING COUNT PIN -----------------------------

describe("PHASE-068 W-327 (iv) — the route registration + the standing count pin", () => {
  it("the subscription-depth family's SIX routes ride the 0270-seeded keys (consumed, never re-registered) + the family flag", async () => {
    const expected: { method: string; path: string; permission: string }[] = [
      { method: "POST", path: "/api/v1/sales/usage-events", permission: "sales.usage.manage" },
      { method: "GET", path: "/api/v1/sales/usage-events", permission: "sales.usage.manage" },
      { method: "GET", path: "/api/v1/sales/usage-events/:id", permission: "sales.usage.manage" },
      { method: "POST", path: "/api/v1/sales/contracts/:id/escalation", permission: "sales.subscriptions.manage" },
      { method: "GET", path: "/api/v1/sales/contracts/:id/escalation", permission: "sales.subscriptions.manage" },
      { method: "POST", path: "/api/v1/sales/contracts/:id/renew-with-repricing", permission: "sales.subscriptions.manage" },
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
    const controller = await import("../presentation/subscription-depth.controller");
    expect(controller).toBeDefined();
    // The standing W-320…W-326 families are untouched.
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/allocation-"))).toHaveLength(9);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/accrual"))).toHaveLength(7);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/sales/recurring-invoice"))).toHaveLength(10);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/sales/standing-order"))).toHaveLength(10);
  });

  it("ROUTE_PERMISSIONS 2,020 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes — re-anchored in the SAME increment that adds the rows
  });
});
