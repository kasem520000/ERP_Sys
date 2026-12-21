import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-323 — T-05, CR-44) · `prepaid-expense` — THE COVERAGE
 * BALANCE FOLD battery's accounting-side arms (the unit law: no DB, no
 * Nest container — the deferred-revenue.spec precedent's supplier-side
 * mirror: the store plane faked, the service constructed direct):
 *
 * - (i) **THE COVERAGE BALANCES FOLD** — a seeded prepaid schedule
 *   with posted slices folds to the coverage balance report: the
 *   prepaid balance (Σ scheduled − Σ amortized), the
 *   amortized-to-date, the remaining grid, per supplier (each schedule
 *   row carrying its own coverage window) — and **THE TIE**: Σ
 *   amortized + Σ remaining = the schedule amount EXACTLY (the W-320
 *   completeness law re-proven at the read; an anomaly is the typed
 *   integrity refusal, never a fabricated balance);
 * - (ii) the route registration + the standing count pin.
 *
 * The amortization release itself (the PREPAID_EXPENSE kind, the DR
 * expense / CR prepaid-asset slices, the BR-117 exactly-once replay) is
 * the standing W-320 engine's own act — proven at W-320 + the release
 * shape re-proven in the purchasing-side prepaid-routing battery; this
 * battery covers the W-323 balances integration, never a re-proof of
 * the engine.
 */

vi.mock("../infrastructure/prepaid-balances.store", () => ({
  listPrepaidBalanceRows: vi.fn(),
}));

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as store from "../infrastructure/prepaid-balances.store";
import { PrepaidBalancesService } from "../application/prepaid-balances-service";
import { ScheduleGridIncompleteError } from "../domain/allocation/allocation-errors";

const listRowsMock = vi.mocked(store.listPrepaidBalanceRows);

const SUPPLIER_A = "68000000-0000-4000-8000-00000000sup1";
const SUPPLIER_B = "68000000-0000-4000-8000-00000000sup2";
const INVOICE_1 = "68000000-0000-4000-8000-00000000inv1";
const INVOICE_2 = "68000000-0000-4000-8000-00000000inv2";
const LINE_1 = "68000000-0000-4000-8000-0000000000l1";
const LINE_2 = "68000000-0000-4000-8000-0000000000l2";
const SCHEDULE_1 = "68000000-0000-4000-8000-0000000000s1";
const SCHEDULE_2 = "68000000-0000-4000-8000-0000000000s2";

/** One flat scan row (the store's own shape). */
function flatRow(overrides?: Partial<store.PrepaidBalanceFlatRow>): store.PrepaidBalanceFlatRow {
  return {
    supplierId: SUPPLIER_A,
    supplierName: "Fixture Supplier A",
    supplierNameAr: "مورد تجريبي أ",
    invoiceId: INVOICE_1,
    invoiceNo: "SUP-2026-000042",
    lineId: LINE_1,
    lineNo: 1,
    netAmount: "3000.0000",
    scheduleId: SCHEDULE_1,
    scheduleCode: `PRE-${LINE_1}`,
    scheduleName: "Prepaid expense — the quarterly insurance premium",
    scheduleKind: "PREPAID_EXPENSE",
    scheduleRule: "RATABLY_OVER_PERIODS",
    scheduleAmount: "3000.0000",
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    currencyCode: "SAR",
    scheduleStatus: "ACTIVE",
    postedThrough: "2026-01",
    gridLineId: "68000000-0000-4000-8000-00000000g01",
    periodKey: "2026-01",
    periodStart: "2026-01-01",
    periodEnd: "2026-01-31",
    sequence: 1,
    sliceAmount: "1000.0000",
    sliceStatus: "PENDING",
    ...overrides,
  };
}

/** The seeded scan: schedule S1 (supplier A — the 3,000 annual
 * insurance premium ratably over Jan–Mar, the first slice POSTED) +
 * schedule S2 (supplier B — 500 fully amortized). */
function seededRows(): store.PrepaidBalanceFlatRow[] {
  return [
    // S1 · slice 1 — POSTED (the amortization journal stands).
    flatRow({ sliceStatus: "POSTED", sequence: 1, periodKey: "2026-01" }),
    // S1 · slice 2 — PENDING (the remaining grid's head).
    flatRow({
      gridLineId: "68000000-0000-4000-8000-00000000g02",
      periodKey: "2026-02", periodStart: "2026-02-01", periodEnd: "2026-02-28",
      sequence: 2, sliceAmount: "1000.0000",
    }),
    // S1 · slice 3 — the last absorbs the rounding residue
    // (Σ the grid = the amount EXACTLY).
    flatRow({
      gridLineId: "68000000-0000-4000-8000-00000000g03",
      periodKey: "2026-03", periodStart: "2026-03-01", periodEnd: "2026-03-31",
      sequence: 3, sliceAmount: "1000.0000",
    }),
    // S2 · the only slice — fully amortized.
    flatRow({
      supplierId: SUPPLIER_B, supplierName: "Fixture Supplier B", supplierNameAr: null,
      invoiceId: INVOICE_2, invoiceNo: "SUP-2026-000043",
      lineId: LINE_2, lineNo: 1, netAmount: "500.0000",
      scheduleId: SCHEDULE_2, scheduleCode: `PRE-${LINE_2}`,
      scheduleAmount: "500.0000", scheduleStatus: "COMPLETED",
      startDate: "2026-01-01", endDate: "2026-01-31",
      postedThrough: "2026-01",
      gridLineId: "68000000-0000-4000-8000-00000000g11",
      periodKey: "2026-01", periodStart: "2026-01-01", periodEnd: "2026-01-31",
      sequence: 1, sliceAmount: "500.0000", sliceStatus: "POSTED",
    }),
  ];
}

beforeEach(() => {
  vi.clearAllMocks();
  listRowsMock.mockResolvedValue(seededRows());
});

// -- (i) THE COVERAGE BALANCES FOLD (the coverage balance report ties) -------------------

describe("PHASE-068 W-323 (i) — the coverage balance fold (Σ amortized + Σ remaining = the amount EXACTLY)", () => {
  it("the seeded prepaid supplier invoice amortizes over its period grid — the coverage balance TIES: amortized-to-date + remaining = the amount, per schedule and in total", async () => {
    const service = new PrepaidBalancesService();
    const report = await service.balances({});

    // THE TIE, schedule 1: 1,000 amortized + 2,000 remaining = 3,000 EXACTLY.
    const groupA = report.groups.find((group) => group.supplierId === SUPPLIER_A);
    expect(groupA).toBeDefined();
    expect(groupA!.scheduleCount).toBe(1);
    const schedule1 = groupA!.schedules[0]!;
    expect(schedule1.scheduleId).toBe(SCHEDULE_1);
    expect(schedule1.amount).toBe("3000.0000");
    expect(schedule1.amortizedTotal).toBe("1000.0000");
    expect(schedule1.remainingTotal).toBe("2000.0000");
    // The coverage window rides the register's own dates.
    expect(schedule1.startDate).toBe("2026-01-01");
    expect(schedule1.endDate).toBe("2026-03-31");
    // The remaining grid — what amortizes when (the close checklist's own feed).
    expect(schedule1.remainingGrid).toHaveLength(2);
    expect(schedule1.remainingGrid.map((slice) => slice.periodKey)).toEqual(["2026-02", "2026-03"]);
    expect(schedule1.nextPeriodKey).toBe("2026-02");
    // The group fold: the prepaid balance = Σ scheduled − Σ amortized.
    expect(groupA!.prepaidTotal).toBe("3000.0000");
    expect(groupA!.amortizedTotal).toBe("1000.0000");
    expect(groupA!.remainingTotal).toBe("2000.0000");

    // Schedule 2 — a COMPLETED schedule (fully amortized, the remaining
    // grid empty, the tie 500 + 0 = 500) — grouped per supplier.
    const groupB = report.groups.find((group) => group.supplierId === SUPPLIER_B);
    expect(groupB!.supplierName).toBe("Fixture Supplier B");
    expect(groupB!.schedules[0]!.amortizedTotal).toBe("500.0000");
    expect(groupB!.schedules[0]!.remainingTotal).toBe("0.0000");
    expect(groupB!.schedules[0]!.remainingGrid).toEqual([]);
    expect(groupB!.schedules[0]!.nextPeriodKey).toBeNull();

    // The whole-report tie: Σ prepaid = Σ amortized + Σ remaining.
    expect(report.totals.prepaidTotal).toBe("3500.0000");
    expect(report.totals.amortizedTotal).toBe("1500.0000");
    expect(report.totals.remainingTotal).toBe("2000.0000");
  });

  it("a REVERSED slice counts as amortized (the W-320 progress fold's own convention — the amortization journal stands; the reversal is a movement, never an edit)", async () => {
    const rows = seededRows();
    rows[0] = { ...rows[0]!, sliceStatus: "REVERSED" };
    listRowsMock.mockResolvedValue(rows);
    const service = new PrepaidBalancesService();
    const report = await service.balances({});
    const groupA = report.groups.find((group) => group.supplierId === SUPPLIER_A)!;
    expect(groupA.schedules[0]!.amortizedTotal).toBe("1000.0000");
    expect(groupA.schedules[0]!.remainingTotal).toBe("2000.0000");
  });

  it("the scan filter rides the SQL plane (supplierId) and the limit caps the groups", async () => {
    const service = new PrepaidBalancesService();
    await service.balances({ supplierId: SUPPLIER_A });
    expect(listRowsMock).toHaveBeenCalledWith({ supplierId: SUPPLIER_A });
    const limited = await service.balances({ limit: 1 });
    expect(limited.groups).toHaveLength(1);
    // The totals still carry the WHOLE scan (the cap is a presentation
    // cap on the groups, never a silently truncated report tie).
    expect(limited.totals.prepaidTotal).toBe("3500.0000");
  });

  it("a grid that no longer ties is the typed integrity refusal — never a fabricated balance report", async () => {
    const rows = seededRows();
    rows[1] = { ...rows[1]!, sliceAmount: "900.0000" }; // Σ ≠ the amount — an anomaly
    listRowsMock.mockResolvedValue(rows);
    const service = new PrepaidBalancesService();
    await expect(service.balances({})).rejects.toThrow(ScheduleGridIncompleteError);
  });
});

// -- (ii) THE ROUTE REGISTRATION + THE STANDING COUNT PIN ------------------------------

describe("PHASE-068 W-323 (ii) — the route registration + the standing count pin", () => {
  it("the coverage balances read rides accounting.allocation.read (the 0270-seeded key consumed, never re-registered); the W-320/W-321/W-322 families are untouched", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/prepaid-balances");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      method: "GET",
      path: "/api/v1/accounting/prepaid-balances",
      permission: "accounting.allocation.read",
    });
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/allocation-"))).toHaveLength(9);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/deferred-balances")).toHaveLength(1);
  });

  it("ROUTE_PERMISSIONS 1,987 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the effective period strictly after the posted-through cursor; the posted grid immutable; the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, each due slice exactly once, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows
  });
});
