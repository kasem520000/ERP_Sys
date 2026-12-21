import { Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { equalsExact, sumExact } from "../domain/allocation/allocation-grid";
import { ScheduleGridIncompleteError } from "../domain/allocation/allocation-errors";
import * as store from "../infrastructure/prepaid-balances.store";

/**
 * PHASE-068 (W-323 — T-05, CR-44) · **THE PREPAID-EXPENSE COVERAGE
 * BALANCES** — the coverage balance report's own data plane (the master
 * plan's W-323 row: «the coverage balance report»; the §6.4 acceptance's
 * own «the coverage balance report tying to the schedule grid»; the
 * projection the W-330 web board + the W-331
 * `accounting.deferred-prepaid-balances` report contract consume — the
 * W-321 deferred twin's exact supplier-side mirror).
 *
 * THE FOLD (per supplier, the posted prepaid supplier-invoice lines'
 * linked PREPAID_EXPENSE schedules — never a mutated column, the W-320
 * progress() read's own law; each schedule row carries its own coverage
 * window):
 * - **the prepaid balance** = Σ scheduled − Σ amortized (the remaining
 *   prepaid asset on the tenant's books);
 * - **the amortized-to-date** = Σ the grid's non-PENDING slices (the
 *   W-320 progress fold's own convention — a POSTED or REVERSED slice
 *   has had its amortization journal; the reversal is a movement, never
 *   an edit);
 * - **the remaining grid** = the PENDING slices in period order (what
 *   amortizes when — the close checklist's own «what remains, what
 *   reverses tomorrow» feed).
 *
 * THE TIE (§6.4's own acceptance): Σ amortized + Σ remaining = the
 * schedule amount EXACTLY, per schedule — the W-320 completeness law
 * (Σ grid = amount at authoring AND at every amendment re-grid) makes
 * the tie hold by construction; the fold RE-PROVES it per schedule and
 * surfaces a typed integrity refusal instead of a silently wrong
 * balance report (never a fabricated number near money).
 *
 * Money is Decimal-exact throughout (ADR-0009 — canonical 4dp strings,
 * never a JS float).
 */

/** One remaining grid slice of one schedule. */
export interface PrepaidRemainingSlice {
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
}

/** One linked schedule's own balance row (its coverage window rides the
 * register's own startDate/endDate). */
export interface PrepaidScheduleBalance {
  scheduleId: string;
  code: string;
  name: string;
  status: string;
  rule: string;
  amount: string;
  amortizedTotal: string;
  remainingTotal: string;
  currencyCode: string;
  startDate: string;
  endDate: string;
  postedThrough: string | null;
  invoiceId: string;
  invoiceNo: string | null;
  lineNo: number;
  nextPeriodKey: string | null;
  remainingGrid: readonly PrepaidRemainingSlice[];
}

/** One supplier group's balance row. */
export interface PrepaidSupplierBalance {
  supplierId: string;
  supplierName: string | null;
  supplierNameAr: string | null;
  scheduleCount: number;
  prepaidTotal: string;
  amortizedTotal: string;
  remainingTotal: string;
  schedules: readonly PrepaidScheduleBalance[];
}

/** The whole coverage balance report. */
export interface PrepaidBalancesReport {
  totals: { prepaidTotal: string; amortizedTotal: string; remainingTotal: string };
  groups: readonly PrepaidSupplierBalance[];
}

function money4(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

@Injectable()
export class PrepaidBalancesService {
  /**
   * The coverage balance fold — `groups` per supplier (the master
   * plan's own «per supplier/coverage window» axis — each schedule row
   * carries its own coverage window), `totals` the whole-report tie.
   * Filters narrow the scan at the SQL plane.
   */
  async balances(filter: {
    supplierId?: string;
    limit?: number;
  }): Promise<PrepaidBalancesReport> {
    const rows = await store.listPrepaidBalanceRows(filter);
    // Group the flat scan by supplier → schedule → slices.
    const groupOrder: string[] = [];
    const groupRows = new Map<string, store.PrepaidBalanceFlatRow[]>();
    for (const row of rows) {
      if (!groupRows.has(row.supplierId)) {
        groupRows.set(row.supplierId, []);
        groupOrder.push(row.supplierId);
      }
      groupRows.get(row.supplierId)!.push(row);
    }

    const groups: PrepaidSupplierBalance[] = [];
    let reportPrepaid = new Decimal(0);
    let reportAmortized = new Decimal(0);
    for (const key of groupOrder) {
      const flat = groupRows.get(key)!;
      // Per-schedule folds inside the group (the grid slices of one
      // schedule arrive consecutive — the SQL's own ORDER BY).
      const schedules: PrepaidScheduleBalance[] = [];
      const scheduleOrder: string[] = [];
      const scheduleSlices = new Map<string, store.PrepaidBalanceFlatRow[]>();
      for (const row of flat) {
        if (!scheduleSlices.has(row.scheduleId)) {
          scheduleSlices.set(row.scheduleId, []);
          scheduleOrder.push(row.scheduleId);
        }
        scheduleSlices.get(row.scheduleId)!.push(row);
      }
      let groupPrepaid = new Decimal(0);
      let groupAmortized = new Decimal(0);
      for (const scheduleId of scheduleOrder) {
        const slices = scheduleSlices.get(scheduleId)!;
        const head = slices[0]!;
        // The W-320 progress fold's own convention: amortized = the
        // non-PENDING slices (POSTED or REVERSED — the amortization
        // journal has posted; the reversal is a movement, never an
        // edit).
        const amortized = slices.filter((slice) => slice.sliceStatus === null || slice.sliceStatus !== "PENDING");
        const pending = slices.filter((slice) => slice.sliceStatus === "PENDING");
        const amortizedTotal = sumExact(amortized.map((slice) => slice.sliceAmount ?? "0"));
        const remainingTotal = sumExact(pending.map((slice) => slice.sliceAmount ?? "0"));
        // **THE TIE** — Σ amortized + Σ remaining = the schedule amount
        // EXACTLY (the W-320 completeness law re-proven at the read;
        // never a silently wrong balance report).
        if (!equalsExact(sumExact([amortizedTotal, remainingTotal]), head.scheduleAmount)) {
          throw new ScheduleGridIncompleteError(
            `the prepaid schedule ${head.scheduleCode} no longer ties — Σ amortized ${amortizedTotal} + Σ remaining ${remainingTotal} ≠ the amount ${head.scheduleAmount} (an integrity anomaly, never a fabricated balance report)`,
            {
              scheduleId: head.scheduleId,
              releasedTotal: amortizedTotal,
              remainingTotal,
              amount: head.scheduleAmount,
            },
          );
        }
        const remainingGrid: PrepaidRemainingSlice[] = pending
          .map((slice) => ({
            periodKey: slice.periodKey!,
            periodStart: slice.periodStart!,
            periodEnd: slice.periodEnd!,
            amount: slice.sliceAmount ?? "0",
          }))
          .sort((a, b) => a.periodKey.localeCompare(b.periodKey));
        schedules.push({
          scheduleId: head.scheduleId,
          code: head.scheduleCode,
          name: head.scheduleName,
          status: head.scheduleStatus,
          rule: head.scheduleRule,
          amount: head.scheduleAmount,
          amortizedTotal,
          remainingTotal,
          currencyCode: head.currencyCode,
          startDate: head.startDate,
          endDate: head.endDate,
          postedThrough: head.postedThrough,
          invoiceId: head.invoiceId,
          invoiceNo: head.invoiceNo,
          lineNo: head.lineNo,
          nextPeriodKey: remainingGrid[0]?.periodKey ?? null,
          remainingGrid,
        });
        groupPrepaid = groupPrepaid.plus(new Decimal(head.scheduleAmount));
        groupAmortized = groupAmortized.plus(new Decimal(amortizedTotal));
      }
      groups.push({
        supplierId: flat[0]!.supplierId,
        supplierName: flat[0]!.supplierName,
        supplierNameAr: flat[0]!.supplierNameAr,
        scheduleCount: schedules.length,
        prepaidTotal: money4(groupPrepaid),
        amortizedTotal: money4(groupAmortized),
        remainingTotal: money4(groupPrepaid.minus(groupAmortized)),
        schedules,
      });
      reportPrepaid = reportPrepaid.plus(groupPrepaid);
      reportAmortized = reportAmortized.plus(groupAmortized);
    }
    const limited = filter.limit === undefined ? groups : groups.slice(0, filter.limit);
    return {
      totals: {
        prepaidTotal: money4(reportPrepaid),
        amortizedTotal: money4(reportAmortized),
        remainingTotal: money4(reportPrepaid.minus(reportAmortized)),
      },
      groups: limited,
    };
  }
}
