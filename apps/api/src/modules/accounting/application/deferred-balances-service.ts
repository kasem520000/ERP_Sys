import { Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { equalsExact, sumExact } from "../domain/allocation/allocation-grid";
import { ScheduleGridIncompleteError } from "../domain/allocation/allocation-errors";
import * as store from "../infrastructure/deferred-balances.store";

/**
 * PHASE-068 (W-321 — T-03, CR-44) · **THE DEFERRED-REVENUE LIABILITY
 * BALANCES** — the §2.2 liability balance report's own data plane (the
 * master plan's W-321 row: «the liability balance report per
 * customer/contract»; the projection the W-330 web board + the W-331
 * `accounting.deferred-prepaid-balances` report contract consume).
 *
 * THE FOLD (per customer/contract, the posted deferred invoice lines'
 * linked DEFERRED_REVENUE schedules — never a mutated column, the
 * W-320 progress() read's own law):
 * - **the deferred balance** = Σ scheduled − Σ released (the remaining
 *   liability on the tenant's books);
 * - **the released-to-date** = Σ the grid's non-PENDING slices (the
 *   W-320 progress fold's own convention — a POSTED or REVERSED slice
 *   has had its release journal; the reversal is a movement, never an
 *   edit);
 * - **the remaining grid** = the PENDING slices in period order (what
 *   releases when — the close checklist's own «what remains, what
 *   reverses tomorrow» feed).
 *
 * THE TIE (§6.2's own acceptance): Σ released + Σ remaining = the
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
export interface DeferredRemainingSlice {
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
}

/** One linked schedule's own balance row. */
export interface DeferredScheduleBalance {
  scheduleId: string;
  code: string;
  name: string;
  status: string;
  rule: string;
  amount: string;
  releasedTotal: string;
  remainingTotal: string;
  currencyCode: string;
  startDate: string;
  endDate: string;
  postedThrough: string | null;
  invoiceId: string;
  invoiceNo: string | null;
  lineNo: number;
  nextPeriodKey: string | null;
  remainingGrid: readonly DeferredRemainingSlice[];
}

/** One customer/contract group's balance row. */
export interface DeferredCustomerBalance {
  customerId: string;
  customerName: string | null;
  customerNameAr: string | null;
  contractId: string | null;
  scheduleCount: number;
  deferredTotal: string;
  releasedTotal: string;
  remainingTotal: string;
  schedules: readonly DeferredScheduleBalance[];
}

/** The whole liability balance report. */
export interface DeferredBalancesReport {
  totals: { deferredTotal: string; releasedTotal: string; remainingTotal: string };
  groups: readonly DeferredCustomerBalance[];
}

function money4(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

@Injectable()
export class DeferredBalancesService {
  /**
   * The liability balance fold — `groups` per (customer, contract) pair
   * (the master plan's own «per customer/contract» axis), `totals` the
   * whole-report tie. Filters narrow the scan at the SQL plane.
   */
  async balances(filter: {
    customerId?: string;
    contractId?: string;
    limit?: number;
  }): Promise<DeferredBalancesReport> {
    const rows = await store.listDeferredBalanceRows(filter);
    // Group the flat scan by (customer, contract) → schedule → slices.
    const groupKey = (row: store.DeferredBalanceFlatRow) =>
      `${row.customerId}|${row.contractId ?? ""}`;
    const groupOrder: string[] = [];
    const groupRows = new Map<string, store.DeferredBalanceFlatRow[]>();
    for (const row of rows) {
      const key = groupKey(row);
      if (!groupRows.has(key)) {
        groupRows.set(key, []);
        groupOrder.push(key);
      }
      groupRows.get(key)!.push(row);
    }

    const groups: DeferredCustomerBalance[] = [];
    let reportDeferred = new Decimal(0);
    let reportReleased = new Decimal(0);
    for (const key of groupOrder) {
      const flat = groupRows.get(key)!;
      // Per-schedule folds inside the group (the grid slices of one
      // schedule arrive consecutive — the SQL's own ORDER BY).
      const schedules: DeferredScheduleBalance[] = [];
      const scheduleOrder: string[] = [];
      const scheduleSlices = new Map<string, store.DeferredBalanceFlatRow[]>();
      for (const row of flat) {
        if (!scheduleSlices.has(row.scheduleId)) {
          scheduleSlices.set(row.scheduleId, []);
          scheduleOrder.push(row.scheduleId);
        }
        scheduleSlices.get(row.scheduleId)!.push(row);
      }
      let groupDeferred = new Decimal(0);
      let groupReleased = new Decimal(0);
      for (const scheduleId of scheduleOrder) {
        const slices = scheduleSlices.get(scheduleId)!;
        const head = slices[0]!;
        // The W-320 progress fold's own convention: released = the
        // non-PENDING slices (POSTED or REVERSED — the release journal
        // has posted; the reversal is a movement, never an edit).
        const released = slices.filter((slice) => slice.sliceStatus === null || slice.sliceStatus !== "PENDING");
        const pending = slices.filter((slice) => slice.sliceStatus === "PENDING");
        const releasedTotal = sumExact(released.map((slice) => slice.sliceAmount ?? "0"));
        const remainingTotal = sumExact(pending.map((slice) => slice.sliceAmount ?? "0"));
        // **THE TIE** — Σ released + Σ remaining = the schedule amount
        // EXACTLY (the W-320 completeness law re-proven at the read;
        // never a silently wrong balance report).
        if (!equalsExact(sumExact([releasedTotal, remainingTotal]), head.scheduleAmount)) {
          throw new ScheduleGridIncompleteError(
            `the deferred schedule ${head.scheduleCode} no longer ties — Σ released ${releasedTotal} + Σ remaining ${remainingTotal} ≠ the amount ${head.scheduleAmount} (an integrity anomaly, never a fabricated balance report)`,
            {
              scheduleId: head.scheduleId,
              releasedTotal,
              remainingTotal,
              amount: head.scheduleAmount,
            },
          );
        }
        const remainingGrid: DeferredRemainingSlice[] = pending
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
          releasedTotal,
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
        groupDeferred = groupDeferred.plus(new Decimal(head.scheduleAmount));
        groupReleased = groupReleased.plus(new Decimal(releasedTotal));
      }
      groups.push({
        customerId: flat[0]!.customerId,
        customerName: flat[0]!.customerName,
        customerNameAr: flat[0]!.customerNameAr,
        contractId: flat[0]!.contractId,
        scheduleCount: schedules.length,
        deferredTotal: money4(groupDeferred),
        releasedTotal: money4(groupReleased),
        remainingTotal: money4(groupDeferred.minus(groupReleased)),
        schedules,
      });
      reportDeferred = reportDeferred.plus(groupDeferred);
      reportReleased = reportReleased.plus(groupReleased);
    }
    const limited = filter.limit === undefined ? groups : groups.slice(0, filter.limit);
    return {
      totals: {
        deferredTotal: money4(reportDeferred),
        releasedTotal: money4(reportReleased),
        remainingTotal: money4(reportDeferred.minus(reportReleased)),
      },
      groups: limited,
    };
  }
}
