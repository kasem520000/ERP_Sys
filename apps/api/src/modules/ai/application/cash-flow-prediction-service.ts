/**
 * PHASE-064 (W-259 — T-11, dated 2026-12-18) — THE CASH-FLOW
 * PREDICTION (the master plan's D-06 THE DETERMINISTIC SUBSTRATE; the
 * phase doc §2 item 4 + DF-31): the history-calibrated projection on
 * the treasury forecasts adjacency — ADVISORY ONLY, never a posting,
 * never a commitment, never a staged row (a computed EPHEMERAL read:
 * the same three feeds the forecast assembly rides, calibrated with
 * the tenant's OWN settlement-history delay percentiles).
 *
 * THE FEEDS (never a parallel computation path — every read is the
 * platform's own existing surface):
 * - THE OPEN ITEMS: the sales/purchasing modules' own
 *   arOpenItemsAsOf / apOpenItemsAsOf reads (the forecast's aging
 *   feeds' exact substrate — the outstanding faces + the due dates);
 * - THE SETTLEMENT HISTORY: the new ai.store reads — the tenant's
 *   fully-settled dated invoices' delay samples (the AR side = the
 *   customers' actual payment behavior; the AP side = the tenant's
 *   own payment behavior);
 * - THE RECURRING SCHEDULE: the recurring-journal machinery's own
 *   walk (the ACTIVE definitions' cash legs at their own cadence —
 *   the forecast's recurring feed verbatim, never delay-calibrated).
 *
 * THE CALIBRATION (D-06): the nearest-rank delay percentiles
 * (P25/P50/P75) per side — the three explicit scenarios (optimistic ·
 * median · conservative) ARE the confidence range the acceptance
 * demands; a thin history (< 5 samples) keeps the due-date-only
 * projection with the honest disclosure flag, never an invented
 * delay. NO model call, no interaction row, no cost row.
 *
 * INV-045 clause (1): the prediction proposes only — it never
 * writes; the forecast DOCUMENTS stay the analyst's own assembled
 * working papers (this panel is the advisory adjacency beneath them).
 */
import { Injectable } from "@nestjs/common";

import { advanceSchedule } from "../../accounting/application/journal-service";
import { listRecurringJournals } from "../../accounting/infrastructure/accounting.store";
import { apOpenItemsAsOf } from "../../purchasing/infrastructure/purchasing.store";
import { arOpenItemsAsOf } from "../../sales/infrastructure/sales.store";
import { activeCashAccountIds } from "../../treasury/infrastructure/forecast.store";
import { toBase } from "../../treasury/domain/forecast-assembly";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  predictCashFlow,
  type CashFlowPrediction,
  type RecurringCashLeg,
} from "../domain/cash-flow-prediction";
import * as store from "../infrastructure/ai.store";

/** The settlement-history window (the most recent settled invoices —
 * the working sample the percentiles read). */
const SETTLEMENT_SAMPLE_LIMIT = 500;

/** The open-items window (the forecast's own aging limit). */
const OPEN_ITEMS_LIMIT = 10_000;

/** The recurring walk's own guard (the forecast service's own bound). */
const RECURRING_WALK_GUARD = 4_000;

/** One FIXED recurring template's line as the walk reads it. */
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
export class CashFlowPredictionService {
  /**
   * THE EPHEMERAL READ (advisory): the three-scenario projection over
   * [asOf, horizonEnd] — computed on demand, NOTHING staged, NOTHING
   * written (the deterministic substrate law: the same rows + the
   * same samples always produce the same weeks).
   */
  async predict(input: {
    readonly asOf: string;
    readonly horizonEnd: string;
  }): Promise<CashFlowPrediction> {
    const [arSamples, apSamples, arItems, apItems, recurringLegs, base] =
      await Promise.all([
        store.listArSettlementDelays(SETTLEMENT_SAMPLE_LIMIT),
        store.listApSettlementDelays(SETTLEMENT_SAMPLE_LIMIT),
        arOpenItemsAsOf({ asOf: input.asOf, openOnly: true, limit: OPEN_ITEMS_LIMIT }),
        apOpenItemsAsOf({ asOf: input.asOf, openOnly: true, limit: OPEN_ITEMS_LIMIT }),
        this.recurringCashLegs(input.asOf, input.horizonEnd),
        ownTenantBaseCurrency(),
      ]);

    const prediction = predictCashFlow({
      asOf: input.asOf,
      horizonEnd: input.horizonEnd,
      arItems: arItems.map((item) => ({
        outstandingBase: toBase({ amount: item.outstanding, exchangeRate: item.exchangeRate }),
        dueDate: item.dueDate,
      })),
      apItems: apItems.map((item) => ({
        outstandingBase: toBase({ amount: item.outstanding, exchangeRate: item.exchangeRate }),
        dueDate: item.dueDate,
      })),
      recurring: recurringLegs,
      arSamples,
      apSamples,
    });
    return { ...prediction, baseCurrency: base };
  }

  /**
   * THE RECURRING CASH LEGS (the forecast's recurring feed verbatim —
   * the ACTIVE FIXED templates' cash-account legs walked at the
   * machinery's own cadence; a RE_ENTER template's amounts are
   * unknown until re-entry → the honest skip; a template with no cash
   * legs → the honest skip).
   */
  private async recurringCashLegs(
    asOf: string,
    horizonEnd: string,
  ): Promise<readonly RecurringCashLeg[]> {
    const cashIds = new Set(await activeCashAccountIds());
    const legs: RecurringCashLeg[] = [];
    const definitions = (await listRecurringJournals()).filter(
      (definition) => definition.status === "ACTIVE",
    );
    for (const definition of definitions) {
      const template = (definition.template ?? {}) as RecurringTemplate;
      if (template.amountPolicy === "RE_ENTER" || template.lines === undefined) {
        continue;
      }
      const cashLegs = template.lines.filter((line) => cashIds.has(line.accountId));
      if (cashLegs.length === 0) {
        continue;
      }
      const walkEnd =
        definition.endDate !== null && definition.endDate < horizonEnd
          ? definition.endDate
          : horizonEnd;
      let occurrence = definition.nextRunDate;
      let guard = 0;
      while (occurrence <= walkEnd && guard < RECURRING_WALK_GUARD) {
        guard += 1;
        for (const leg of cashLegs) {
          if (occurrence < asOf) {
            continue;
          }
          legs.push({
            bucketDate: occurrence,
            direction: leg.direction === "DEBIT" ? "INFLOW" : "OUTFLOW",
            amountBase: toBase({ amount: leg.amount, exchangeRate: "1" }),
          });
        }
        occurrence = advanceSchedule(definition.schedule, occurrence);
      }
    }
    return legs;
  }
}
