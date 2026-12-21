import { Decimal } from "@erp/domain-core";

import { equalsExact, sumExact } from "../../../accounting/domain/allocation/allocation-grid";
import { ContractBalanceInputInvalidError } from "./contract-balance-errors";

/**
 * PHASE-068 (W-328 — T-10, CR-44) · **THE IFRS-15 CONTRACT-BALANCE
 * DERIVATION — THE PURE CLASSIFICATION + RPO FOLD** (the master plan's
 * W-328 row: «the recognized-vs-billed derivation [the contract asset
 * recognized > billed · the contract liability billed > recognized over
 * the schedules, with the computation stamps] + the RPO disclosure
 * [transaction price allocated to unsatisfied obligations with expected
 * timing]»; the phase doc §2.8's L2-14/L2-17 presentation family).
 *
 * PURE: no store, no posting, no write — the folds compute, nothing else
 * (the escalation-ladder precedent; every money figure a canonical 4dp
 * HALF_UP string, the ADR-0009 no-floating-point law).
 *
 * THE CLASSIFICATION (IFRS 15.105's own presentation rule, L2-14/L2-17):
 * - **CONTRACT_ASSET** — recognized > billed through the as-of date: the
 *   entity has SATISFIED obligations the customer has not yet been
 *   billed for (the right to consideration — L2-14);
 * - **CONTRACT_LIABILITY** — billed > recognized: the entity has billed
 *   consideration whose obligations are not yet satisfied (the
 *   obligation to perform — L2-17; the deferred-revenue schedules'
 *   outstanding balances are this class's DIRECT SUBSTRATE: a deferred
 *   invoice's released slices are its recognitions, its pending tail its
 *   outstanding liability);
 * - **the ZERO case** — recognized = billed: the contract's net position
 *   is NIL — neither an asset nor a liability. The register's own
 *   `balance_kind` vocabulary carries ONLY the two presentation classes
 *   (the 0269 CHECKs), so the honest zero stamps NOTHING: a nil position
 *   is never a fabricated classification (the register discloses
 *   POSITIONS, and the nil position is disclosed by its absence — the
 *   run's summary carries the zero contracts honestly, never a
 *   mislabeled row).
 */

/** The register's own classification vocabulary (the 0269 §2 CHECK law). */
export const CONTRACT_BALANCE_KINDS = ["CONTRACT_ASSET", "CONTRACT_LIABILITY"] as const;
export type ContractBalanceKind = (typeof CONTRACT_BALANCE_KINDS)[number];

/** The canonical 4dp HALF_UP money string (the house precision law). */
function money4(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

/** The monthly period key of an ISO as-of date — `YYYY-MM` (the
 * allocation grid's own clipped-calendar convention). */
export function asOfPeriodKey(asOf: string): string {
  return asOf.slice(0, 7);
}

/** The ISO-date floor (the allocation-grid's own shape, surfaced at the
 * derivation's input — a malformed as-of never reaches SQL). */
export function contractBalanceIsoDateFloor(value: string, field: string): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  ) {
    throw new ContractBalanceInputInvalidError(
      `the ${field} must be an ISO calendar date (YYYY-MM-DD) — received ${String(value)}`,
      { field, value: String(value) },
    );
  }
  return value;
}

/** The classified position (or the honest nil of the zero case). */
export interface ClassifiedBalance {
  balanceKind: ContractBalanceKind;
  balanceAmount: string;
}

/**
 * **THE CLASSIFICATION FOLD** — recognized vs billed through the as-of
 * date, at 4dp exact. Returns `null` for the zero case (recognized =
 * billed — the nil position stamps nothing). The shape is the register's
 * own CHECK floor: an asset's amount is recognized − billed, a
 * liability's billed − recognized (never a mislabeled or negative row).
 */
export function classifyContractBalance(input: {
  recognized: string;
  billed: string;
}): ClassifiedBalance | null {
  const recognized = new Decimal(input.recognized);
  const billed = new Decimal(input.billed);
  if (recognized.gt(billed)) {
    return { balanceKind: "CONTRACT_ASSET", balanceAmount: money4(recognized.minus(billed)) };
  }
  if (billed.gt(recognized)) {
    return { balanceKind: "CONTRACT_LIABILITY", balanceAmount: money4(billed.minus(recognized)) };
  }
  return null; // the ZERO case — the nil position, no stamp.
}

// -- THE RPO DISCLOSURE FOLD (IFRS 15.121) ------------------------------------

/** One remaining grid slice of one obligation schedule — the timing
 * ladder's own step. */
export interface RpoTimingSlice {
  periodKey: string;
  periodEnd: string;
  amount: string;
}

/** One unsatisfied obligation (or the over-time window's remaining
 * ladder) of one schedule. */
export interface RpoObligation {
  scheduleId: string;
  scheduleCode: string;
  scheduleKind: string;
  rule: string;
  /** `OBLIGATION` — a named obligation (the weighted rules' pending
   * lines, one per obligation) · `OVER_TIME_WINDOW` — the ratably rule's
   * single obligation whose pending slices ARE its remaining
   * satisfaction ladder. */
  obligationShape: "OBLIGATION" | "OVER_TIME_WINDOW";
  label: string;
  labelAr: string | null;
  remainingAmount: string;
  /** The expected timing — the remaining periods in order (the pending
   * grid's own due dates; an overdue unsatisfied slice keeps its past
   * period honestly, never a fabricated future). */
  expectedTiming: readonly RpoTimingSlice[];
}

/** One contract's RPO disclosure row. */
export interface RpoContractDisclosure {
  contractId: string;
  currencyCode: string;
  /** The transaction price allocated to UNSATISFIED obligations (Σ the
   * pending slices across the contract's obligation schedules). */
  rpoTotal: string;
  obligations: readonly RpoObligation[];
}

/** One flat obligation-slice row as the store scans it (the grids of
 * the obligation schedules — the REVENUE_RECOGNITION kind + the
 * DEFERRED_REVENUE release grids; both kinds' pending tails are the
 * unsatisfied obligations' expected timing). */
export interface RpoScheduleSlice {
  contractId: string;
  scheduleId: string;
  scheduleCode: string;
  scheduleKind: string;
  rule: string;
  currencyCode: string;
  /** null on the ratably rule's lines (no per-line label — the window
   * itself is the obligation). */
  label: string | null;
  labelAr: string | null;
  periodKey: string | null;
  periodEnd: string | null;
  amount: string | null;
  status: string;
}

/**
 * **THE RPO FOLD** — the transaction price allocated to UNSATISFIED
 * obligations with the expected timing (the plan's own letter): per
 * contract, over its obligation schedules' PENDING grid slices —
 *
 * - the weighted rules (BY_MILESTONES / BY_DELIVERABLES): each pending
 *   line is ONE named obligation (label + the allocated amount + its due
 *   period);
 * - the RATABLY_OVER_PERIODS rule: the single over-time obligation, its
 *   pending slices the remaining satisfaction ladder (the timing);
 * - the DEFERRED_REVENUE release grids ride the same fold (a deferred
 *   contract's pending releases ARE its unsatisfied obligations'
 *   expected timing — the L2-17 substrate's own disclosure plane).
 *
 * Pure: the input is the store's flat scan; the output the
 * sales.rpo-disclosure report's + the W-330 web board's own data plane.
 */
export function foldRpoDisclosure(
  slices: readonly RpoScheduleSlice[],
): Map<string, RpoContractDisclosure> {
  // The fold's own accumulator carries a MUTABLE obligations list (the
  // pushes below); the returned map's values are the public readonly
  // shape (a mutable[] is assignable to readonly[] — the fold never
  // leaks the accumulator).
  const byContract = new Map<
    string,
    RpoContractDisclosure & { obligations: RpoObligation[] }
  >();
  for (const slice of slices) {
    if (!byContract.has(slice.contractId)) {
      byContract.set(slice.contractId, {
        contractId: slice.contractId,
        currencyCode: slice.currencyCode,
        rpoTotal: "0.0000",
        obligations: [],
      });
    }
  }
  // Group per (contract, schedule) → the schedule's pending grid (the
  // slices arrive in scan order; the fold sorts its own timing).
  const scheduleOrder: string[] = [];
  const scheduleSlices = new Map<string, RpoScheduleSlice[]>();
  for (const slice of slices) {
    const key = `${slice.contractId}|${slice.scheduleId}`;
    if (!scheduleSlices.has(key)) {
      scheduleSlices.set(key, []);
      scheduleOrder.push(key);
    }
    scheduleSlices.get(key)!.push(slice);
  }
  for (const key of scheduleOrder) {
    const grid = scheduleSlices.get(key)!;
    const head = grid[0]!;
    const pending = grid
      .filter((slice) => slice.status === "PENDING" && slice.periodKey !== null)
      .sort((a, b) => a.periodKey!.localeCompare(b.periodKey!));
    if (pending.length === 0) continue; // fully satisfied — no RPO row.
    const contract = byContract.get(head.contractId)!;
    const remainingTotal = sumExact(pending.map((slice) => slice.amount ?? "0"));
    if (head.rule === "RATABLY_OVER_PERIODS") {
      // The single over-time obligation: the pending slices are its
      // remaining satisfaction ladder (the timing), one row.
      contract.obligations.push({
        scheduleId: head.scheduleId,
        scheduleCode: head.scheduleCode,
        scheduleKind: head.scheduleKind,
        rule: head.rule,
        obligationShape: "OVER_TIME_WINDOW",
        label: `${head.scheduleCode} — the over-time service obligation`,
        labelAr: null,
        remainingAmount: remainingTotal,
        expectedTiming: pending.map((slice) => ({
          periodKey: slice.periodKey!,
          periodEnd: slice.periodEnd ?? slice.periodKey!,
          amount: slice.amount ?? "0",
        })),
      });
    } else {
      // The weighted rules: each pending line is ONE named obligation
      // (label + amount + its due period).
      for (const slice of pending) {
        contract.obligations.push({
          scheduleId: head.scheduleId,
          scheduleCode: head.scheduleCode,
          scheduleKind: head.scheduleKind,
          rule: head.rule,
          obligationShape: "OBLIGATION",
          label: slice.label ?? `${head.scheduleCode} obligation ${slice.periodKey ?? ""}`.trim(),
          labelAr: slice.labelAr,
          remainingAmount: slice.amount ?? "0",
          expectedTiming: [
            {
              periodKey: slice.periodKey!,
              periodEnd: slice.periodEnd ?? slice.periodKey!,
              amount: slice.amount ?? "0",
            },
          ],
        });
      }
    }
  }
  for (const contract of byContract.values()) {
    contract.rpoTotal =
      contract.obligations.length === 0
        ? "0.0000"
        : sumExact(contract.obligations.map((obligation) => obligation.remainingAmount));
  }
  return byContract;
}

/** Re-exported for the spec's own tie probes (never re-implemented). */
export { equalsExact, sumExact };
