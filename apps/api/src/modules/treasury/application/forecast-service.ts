import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import {
  ForecastInputInvalidError,
  ForecastNotFoundError,
  ForecastStateError,
} from "../domain/treasury-errors";
import {
  assembleDailyBuckets,
  toBase,
  type ForecastBucket,
  type ForecastFeedLine,
} from "../domain/forecast-assembly";
import * as forecastStore from "../infrastructure/forecast.store";
import { arOpenItemsAsOf } from "../../sales/infrastructure/sales.store";
import { apOpenItemsAsOf } from "../../purchasing/infrastructure/purchasing.store";
import { listRecurringJournals } from "../../accounting/infrastructure/accounting.store";
import { advanceSchedule } from "../../accounting/application/journal-service";
import { activeBudgetsForTenant, listLines, listPeriodsOfYear } from "../../budgeting/infrastructure/budgeting.store";

/**
 * PHASE-053 (W-59 — T-09, A-08/D-11): THE CASH-FLOW FORECAST SERVICE —
 * the forecast document assembled from THE THREE FEEDS (never a parallel
 * computation path — every feed rides the platform's own existing reads):
 *
 * - THE AR/AP AGING FEEDS: the open items' due-date buckets through the
 *   sales/purchasing modules' OWN `arOpenItemsAsOf` / `apOpenItemsAsOf`
 *   reads (the statements/aging surfaces' exact substrate — the settled
 *   amounts, the outstanding face, the due dates from the source
 *   documents). The AR open item is an INFLOW at its due date; the AP an
 *   OUTFLOW. An undated open item buckets at the as-of date (the honest
 *   fallback — due NOW); the count is disclosed in the assembly record;
 * - THE RECURRING FEED: the recurring-journal machinery's own schedule —
 *   the ACTIVE definitions walked from their next_run_date through the
 *   horizon at the machinery's own `advanceSchedule` cadence. A FIXED
 *   template's CASH legs (the lines on ACTIVE cash-linked GL accounts —
 *   DEBIT cash = INFLOW, CREDIT cash = OUTFLOW) become the occurrences'
 *   forecast lines; a template with NO cash legs contributes nothing
 *   (an accrual schedule is not a cash flow — the honest skip, counted);
 *   a RE_ENTER template's amounts are unknown until re-entry — skipped
 *   with the count (never a fabricated figure);
 * - THE BUDGET FEED: the budgeting module's ACTIVE budgets' period
 *   figures (A-15's feed — the activated version grid, never the 057
 *   what-if scenarios). The CASH-account lines are the planned net cash
 *   movements — INFLOW at the fiscal period's END date (the period
 *   figure realizes across the period); the non-cash lines stay accrual
 *   plans and never enter the cash forecast (counted, disclosed).
 *
 * THE LADDER: assemble (DRAFT) → the analyst's MANUAL lines → FINAL (the
 * freeze — the frozen snapshot the variance reads compare against) → the
 * forecast-vs-actual variance (per bucket date: the fold's forecast net
 * vs the cash_movements' actual net, the variance and the cumulative
 * walk). A FINAL forecast is immutable (typed refusals: manual lines,
 * removal); a DRAFT forecast is removable (the working-document class).
 * Ledger-free by design: a forecast never posts.
 */

const AGING_LIMIT = 10_000;

export interface AssemblyCounts {
  readonly arAgingLines: number;
  readonly apAgingLines: number;
  readonly arUndated: number;
  readonly apUndated: number;
  readonly recurringOccurrences: number;
  readonly recurringReenterSkipped: number;
  readonly recurringNoCashLegs: number;
  readonly budgetLines: number;
  readonly budgetNonCashSkipped: number;
  readonly manualLines: number;
  readonly discardedOutsideHorizon: number;
}

export interface ManualLineInput {
  readonly bucketDate: string;
  readonly direction: "INFLOW" | "OUTFLOW";
  readonly amount: string;
  readonly currencyCode?: string;
  readonly exchangeRate?: string;
  readonly note?: string | null;
}

interface RecurringTemplateLine {
  readonly accountId: string;
  readonly direction: string;
  readonly amount: string;
}

interface RecurringTemplate {
  readonly lines?: RecurringTemplateLine[];
  readonly amountPolicy?: string;
}

@Injectable()
export class ForecastService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  private async requireForecast(id: string): Promise<forecastStore.ForecastRow> {
    const forecast = await forecastStore.findForecastById(id);
    if (forecast === undefined) {
      throw new ForecastNotFoundError(id);
    }
    return forecast;
  }

  async list(filter: { status?: string } = {}) {
    return forecastStore.listForecasts(filter);
  }

  /** The document + its lines + the fold's daily buckets (the assembly's
   * own arithmetic over the STORED lines — never recomputed feeds) with
   * the opening balance as the walk's origin (the posted cash plane
   * through the day before the as-of date). */
  async get(id: string): Promise<{
    document: forecastStore.ForecastRow;
    lines: forecastStore.ForecastLineRow[];
    buckets: readonly ForecastBucket[];
    discarded: number;
    openingBase: string;
  }> {
    const document = await this.requireForecast(id);
    const lines = await forecastStore.listForecastLines(id);
    const openingBase = await this.openingBalanceBase(document.asOf);
    const { buckets, discarded } = assembleDailyBuckets(
      lines.map((line) => ({
        bucketDate: line.bucketDate,
        sourceKind: line.sourceKind as ForecastFeedLine["sourceKind"],
        direction: line.direction as ForecastFeedLine["direction"],
        amount: line.amount,
        currencyCode: line.currencyCode,
        exchangeRate: line.exchangeRate,
      })),
      document.asOf,
      document.horizonEnd,
      openingBase,
    );
    return { document, lines, buckets, discarded, openingBase };
  }

  /**
   * ASSEMBLE (DRAFT): the three feeds read through the platform's own
   * surfaces + the optional MANUAL adjustments, persisted as the forecast
   * document + its lines, with the fold's daily buckets returned.
   */
  async assemble(
    actorId: string | null,
    input: {
      name: string;
      nameAr?: string | null;
      asOf: string;
      horizonEnd: string;
      note?: string | null;
      manual?: readonly ManualLineInput[];
    },
  ): Promise<{
    document: forecastStore.ForecastRow;
    lines: forecastStore.ForecastLineRow[];
    buckets: readonly ForecastBucket[];
    discarded: number;
    counts: AssemblyCounts;
    openingBase: string;
  }> {
    this.validateDate(input.asOf, "asOf");
    this.validateDate(input.horizonEnd, "horizonEnd");
    if (input.horizonEnd < input.asOf) {
      throw new ForecastInputInvalidError(
        `horizonEnd ${input.horizonEnd} precedes asOf ${input.asOf} (the horizon law — the 0138 CHECK is the backstop)`,
      );
    }
    if (input.name.length < 1 || input.name.length > 200 || /[\n\r\t]/.test(input.name)) {
      throw new ForecastInputInvalidError("name must be 1..200 characters without newlines (the 0138 shape)");
    }
    const base = await ownTenantBaseCurrency();
    const cashIds = new Set(await forecastStore.activeCashAccountIds());

    const toInsert: {
      bucketDate: string;
      sourceKind: "AR_AGING" | "AP_AGING" | "RECURRING" | "BUDGET" | "MANUAL";
      sourceRef: string | null;
      direction: "INFLOW" | "OUTFLOW";
      amount: string;
      currencyCode: string;
      exchangeRate: string;
      baseAmount: string;
      note: string | null;
    }[] = [];
    const counts: {
      arAgingLines: number;
      apAgingLines: number;
      arUndated: number;
      apUndated: number;
      recurringOccurrences: number;
      recurringReenterSkipped: number;
      recurringNoCashLegs: number;
      budgetLines: number;
      budgetNonCashSkipped: number;
      manualLines: number;
    } = {
      arAgingLines: 0,
      apAgingLines: 0,
      arUndated: 0,
      apUndated: 0,
      recurringOccurrences: 0,
      recurringReenterSkipped: 0,
      recurringNoCashLegs: 0,
      budgetLines: 0,
      budgetNonCashSkipped: 0,
      manualLines: 0,
    };

    // -- FEED 1 + 2: the AR/AP aging (the modules' own open-items reads) ----
    const arItems = await arOpenItemsAsOf({ asOf: input.asOf, openOnly: true, limit: AGING_LIMIT });
    for (const item of arItems) {
      if (item.dueDate === null) {
        counts.arUndated += 1;
      }
      toInsert.push({
        bucketDate: item.dueDate ?? input.asOf,
        sourceKind: "AR_AGING",
        sourceRef: item.sourceId !== null ? `${item.sourceType}:${item.sourceId}` : item.sourceType,
        direction: "INFLOW",
        amount: item.outstanding,
        currencyCode: item.currencyCode,
        exchangeRate: item.exchangeRate,
        baseAmount: toBase({ amount: item.outstanding, exchangeRate: item.exchangeRate }),
        note: null,
      });
      counts.arAgingLines += 1;
    }
    const apItems = await apOpenItemsAsOf({ asOf: input.asOf, openOnly: true, limit: AGING_LIMIT });
    for (const item of apItems) {
      if (item.dueDate === null) {
        counts.apUndated += 1;
      }
      toInsert.push({
        bucketDate: item.dueDate ?? input.asOf,
        sourceKind: "AP_AGING",
        sourceRef: item.sourceId !== null ? `${item.sourceType}:${item.sourceId}` : item.sourceType,
        direction: "OUTFLOW",
        amount: item.outstanding,
        currencyCode: item.currencyCode,
        exchangeRate: item.exchangeRate,
        baseAmount: toBase({ amount: item.outstanding, exchangeRate: item.exchangeRate }),
        note: null,
      });
      counts.apAgingLines += 1;
    }

    // -- FEED 3a: the recurring schedule (the machinery's own cadence) -------
    const recurring = (await listRecurringJournals()).filter(
      (definition) => definition.status === "ACTIVE",
    );
    for (const definition of recurring) {
      const template = (definition.template ?? {}) as RecurringTemplate;
      if (template.amountPolicy === "RE_ENTER" || template.lines === undefined) {
        counts.recurringReenterSkipped += 1;
        continue;
      }
      const cashLegs = template.lines.filter((line) => cashIds.has(line.accountId));
      if (cashLegs.length === 0) {
        counts.recurringNoCashLegs += 1;
        continue;
      }
      const walkEnd =
        definition.endDate !== null && definition.endDate < input.horizonEnd
          ? definition.endDate
          : input.horizonEnd;
      let occurrence = definition.nextRunDate;
      let guard = 0;
      while (occurrence <= walkEnd && guard < 4_000) {
        guard += 1;
        for (const leg of cashLegs) {
          toInsert.push({
            bucketDate: occurrence,
            sourceKind: "RECURRING",
            sourceRef: `recurring_journal:${definition.id}`,
            direction: leg.direction === "DEBIT" ? "INFLOW" : "OUTFLOW",
            amount: leg.amount,
            currencyCode: base,
            exchangeRate: "1",
            baseAmount: toBase({ amount: leg.amount, exchangeRate: "1" }),
            note: definition.name,
          });
          counts.recurringOccurrences += 1;
        }
        occurrence = advanceSchedule(definition.schedule, occurrence);
      }
    }

    // -- FEED 3b: the budget schedules (A-15's activated period grid) --------
    const budgets = await activeBudgetsForTenant();
    for (const budget of budgets) {
      const periods = await listPeriodsOfYear(budget.fiscalYearId);
      const periodById = new Map(periods.map((period) => [period.id, period]));
      const lines = await listLines(budget.id);
      for (const line of lines) {
        if (!cashIds.has(line.accountId)) {
          counts.budgetNonCashSkipped += 1;
          continue;
        }
        const period = periodById.get(line.fiscalPeriodId);
        if (period === undefined) continue;
        if (period.endDate < input.asOf) continue; // a past period's figure is not a forecast
        toInsert.push({
          bucketDate: period.endDate,
          sourceKind: "BUDGET",
          sourceRef: `budget:${budget.id}`,
          direction: "INFLOW",
          amount: line.amount,
          currencyCode: base,
          exchangeRate: "1",
          baseAmount: toBase({ amount: line.amount, exchangeRate: "1" }),
          note: budget.name,
        });
        counts.budgetLines += 1;
      }
    }

    // -- the MANUAL class (the analyst's own adjustments) ----------------------
    for (const manual of input.manual ?? []) {
      toInsert.push(this.manualLineFor(base, input.asOf, input.horizonEnd, manual));
      counts.manualLines += 1;
    }

    // -- THE HORIZON LAW (the fold's own discard — the honest count) -----------
    const withinHorizon = toInsert.filter(
      (line) => line.bucketDate >= input.asOf && line.bucketDate <= input.horizonEnd,
    );
    const discarded = toInsert.length - withinHorizon.length;

    const document = await forecastStore.insertForecast({
      name: input.name,
      nameAr: input.nameAr ?? null,
      asOf: input.asOf,
      horizonEnd: input.horizonEnd,
      baseCurrency: base,
      note: input.note ?? null,
      createdBy: actorId,
    });
    const lines: forecastStore.ForecastLineRow[] = [];
    for (const line of withinHorizon) {
      lines.push(await forecastStore.insertForecastLine({ forecastId: document.id, ...line }));
    }
    const openingBase = await this.openingBalanceBase(input.asOf);
    const assembled = assembleDailyBuckets(
      withinHorizon.map((line) => ({
        bucketDate: line.bucketDate,
        sourceKind: line.sourceKind,
        direction: line.direction,
        amount: line.amount,
        currencyCode: line.currencyCode,
        exchangeRate: line.exchangeRate,
      })),
      input.asOf,
      input.horizonEnd,
      openingBase,
    );
    await this.audit.record({
      action: "treasury.forecast_assembled",
      entityType: "cash_flow_forecast",
      entityId: document.id,
      actorId: actorId ?? undefined,
      after: {
        name: document.name,
        asOf: document.asOf,
        horizonEnd: document.horizonEnd,
        lines: lines.length,
        counts: { ...counts, discardedOutsideHorizon: discarded },
      },
    });
    return {
      document,
      lines,
      buckets: assembled.buckets,
      discarded: assembled.discarded,
      counts: { ...counts, discardedOutsideHorizon: discarded },
      openingBase,
    };
  }

  /** A MANUAL line onto a DRAFT forecast (the analyst's adjustment class). */
  async addManualLine(
    actorId: string | null,
    forecastId: string,
    input: ManualLineInput,
  ): Promise<forecastStore.ForecastLineRow> {
    const forecast = await this.requireForecast(forecastId);
    if (forecast.status !== "DRAFT") {
      throw new ForecastStateError({
        forecastId,
        reason: `forecast ${forecast.name} is ${forecast.status} — manual lines land on DRAFT forecasts only (finalize freezes the snapshot)`,
      });
    }
    const line = this.manualLineFor(forecast.baseCurrency, forecast.asOf, forecast.horizonEnd, input);
    const inserted = await forecastStore.insertForecastLine({ forecastId, ...line });
    await this.audit.record({
      action: "treasury.forecast_manual_line_added",
      entityType: "cash_flow_forecast",
      entityId: forecastId,
      actorId: actorId ?? undefined,
      after: { bucketDate: inserted.bucketDate, direction: inserted.direction, amount: inserted.amount },
    });
    return inserted;
  }

  /** FINAL: the freeze — the snapshot the variance reads compare against. */
  async finalize(actorId: string | null, forecastId: string): Promise<forecastStore.ForecastRow> {
    const forecast = await this.requireForecast(forecastId);
    if (forecast.status !== "DRAFT") {
      throw new ForecastStateError({
        forecastId,
        reason: `forecast ${forecast.name} is already ${forecast.status} (the FINAL freeze is one-way)`,
      });
    }
    const updated = await forecastStore.updateForecastStatus(forecastId, "FINAL", actorId);
    await this.audit.record({
      action: "treasury.forecast_finalized",
      entityType: "cash_flow_forecast",
      entityId: forecastId,
      actorId: actorId ?? undefined,
      after: { name: forecast.name, status: "FINAL" },
    });
    return updated!;
  }

  /** The DRAFT-only removal (a working document; a FINAL snapshot stays). */
  async remove(actorId: string | null, forecastId: string): Promise<void> {
    const forecast = await this.requireForecast(forecastId);
    if (forecast.status !== "DRAFT") {
      throw new ForecastStateError({
        forecastId,
        reason: `forecast ${forecast.name} is ${forecast.status} — the frozen snapshot stays (the 0138 working-document discipline)`,
      });
    }
    await forecastStore.deleteForecast(forecastId);
    await this.audit.record({
      action: "treasury.forecast_removed",
      entityType: "cash_flow_forecast",
      entityId: forecastId,
      actorId: actorId ?? undefined,
      after: { name: forecast.name },
    });
  }

  /**
   * THE FORECAST-VS-ACTUAL VARIANCE (a FINAL forecast only — the frozen
   * snapshot's own comparison): per bucket date the fold's forecast net vs
   * the cash_movements' actual net (the POSTED plane, base currency), the
   * per-date variance, and the cumulative walk from the opening balance.
   */
  async variance(forecastId: string): Promise<{
    document: forecastStore.ForecastRow;
    rows: {
      bucketDate: string;
      forecastInflowBase: string;
      forecastOutflowBase: string;
      forecastNetBase: string;
      actualInBase: string;
      actualOutBase: string;
      actualNetBase: string;
      varianceBase: string;
    }[];
    totals: {
      forecastNetBase: string;
      actualNetBase: string;
      varianceBase: string;
      openingBase: string;
      forecastCumulativeBase: string;
      actualCumulativeBase: string;
    };
  }> {
    const forecast = await this.requireForecast(forecastId);
    if (forecast.status !== "FINAL") {
      throw new ForecastStateError({
        forecastId,
        reason: `forecast ${forecast.name} is ${forecast.status} — the variance read compares against the FINAL frozen snapshot (finalize first)`,
      });
    }
    const lines = await forecastStore.listForecastLines(forecastId);
    const openingBase = await this.openingBalanceBase(forecast.asOf);
    const { buckets } = assembleDailyBuckets(
      lines.map((line) => ({
        bucketDate: line.bucketDate,
        sourceKind: line.sourceKind as ForecastFeedLine["sourceKind"],
        direction: line.direction as ForecastFeedLine["direction"],
        amount: line.amount,
        currencyCode: line.currencyCode,
        exchangeRate: line.exchangeRate,
      })),
      forecast.asOf,
      forecast.horizonEnd,
      openingBase,
    );
    const actuals = await forecastStore.actualDailyNet(forecast.asOf, forecast.horizonEnd);
    const actualByDate = new Map(actuals.map((row) => [row.valueDate, row]));

    const dates = [
      ...new Set([...buckets.map((bucket) => bucket.bucketDate), ...actuals.map((row) => row.valueDate)]),
    ].sort();
    const rows = dates.map((date) => {
      const bucket = buckets.find((candidate) => candidate.bucketDate === date);
      const actual = actualByDate.get(date);
      const forecastNet = bucket?.netBase ?? "0.0000";
      const actualNet = actual?.actualNet ?? "0.0000";
      return {
        bucketDate: date,
        forecastInflowBase: bucket?.inflowBase ?? "0.0000",
        forecastOutflowBase: bucket?.outflowBase ?? "0.0000",
        forecastNetBase: forecastNet,
        actualInBase: actual?.actualIn ?? "0.0000",
        actualOutBase: actual?.actualOut ?? "0.0000",
        actualNetBase: actualNet,
        varianceBase: new Decimal(forecastNet).minus(new Decimal(actualNet)).toFixed(4),
      };
    });
    const forecastNet = rows.reduce(
      (sum, row) => sum.plus(new Decimal(row.forecastNetBase)),
      new Decimal("0.0000"),
    );
    const actualNet = rows.reduce(
      (sum, row) => sum.plus(new Decimal(row.actualNetBase)),
      new Decimal("0.0000"),
    );
    const forecastCumulative = new Decimal(openingBase).plus(forecastNet).toFixed(4);
    const actualCumulative = new Decimal(openingBase).plus(actualNet).toFixed(4);
    return {
      document: forecast,
      rows,
      totals: {
        forecastNetBase: forecastNet.toFixed(4),
        actualNetBase: actualNet.toFixed(4),
        varianceBase: forecastNet.minus(actualNet).toFixed(4),
        openingBase,
        forecastCumulativeBase: forecastCumulative,
        actualCumulativeBase: actualCumulative,
      },
    };
  }

  // -- internals -------------------------------------------------------------------

  private validateDate(value: string, field: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new ForecastInputInvalidError(`${field} must be an ISO date (YYYY-MM-DD): ${value}`);
    }
  }

  /** The opening balance: the posted cash plane through the as-of date
   * (the per-currency base totals — the position read's own figure). */
  private async openingBalanceBase(asOf: string): Promise<string> {
    const rows = await forecastStore.postedBalancesByCurrency(asOf);
    return rows
      .reduce((sum, row) => sum.plus(new Decimal(row.baseBalance)), new Decimal("0.0000"))
      .toFixed(4);
  }

  private manualLineFor(
    base: string,
    asOf: string,
    horizonEnd: string,
    manual: ManualLineInput,
  ): {
    bucketDate: string;
    sourceKind: "MANUAL";
    sourceRef: null;
    direction: "INFLOW" | "OUTFLOW";
    amount: string;
    currencyCode: string;
    exchangeRate: string;
    baseAmount: string;
    note: string | null;
  } {
    this.validateDate(manual.bucketDate, "bucketDate");
    if (manual.bucketDate < asOf || manual.bucketDate > horizonEnd) {
      throw new ForecastInputInvalidError(
        `manual line bucketDate ${manual.bucketDate} sits outside the horizon [${asOf}, ${horizonEnd}] (the horizon law)`,
      );
    }
    const amount = new Decimal(manual.amount);
    if (amount.lessThanOrEqualTo(0)) {
      throw new ForecastInputInvalidError(
        `manual line amount must be positive (the magnitude law — the direction carries the sign): ${manual.amount}`,
      );
    }
    const currencyCode = manual.currencyCode ?? base;
    if (!/^[A-Z]{3}$/.test(currencyCode)) {
      throw new ForecastInputInvalidError(`currencyCode must be an ISO-4217 code: ${currencyCode}`);
    }
    let exchangeRate = "1";
    if (currencyCode !== base) {
      if (
        manual.exchangeRate === undefined ||
        manual.exchangeRate === null ||
        new Decimal(manual.exchangeRate).lessThanOrEqualTo(0)
      ) {
        throw new ForecastInputInvalidError(
          `a manual line in ${currencyCode} requires its exchange rate against the base ${base} (never a fabricated rate)`,
        );
      }
      exchangeRate = manual.exchangeRate;
    }
    return {
      bucketDate: manual.bucketDate,
      sourceKind: "MANUAL",
      sourceRef: null,
      direction: manual.direction,
      amount: manual.amount,
      currencyCode,
      exchangeRate,
      baseAmount: toBase({ amount: manual.amount, exchangeRate }),
      note: manual.note ?? null,
    };
  }
}
