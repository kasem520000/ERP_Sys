import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { executeDatasetQuery, type BuilderFilter, type BuilderQuery } from "../../analytics/api/analytics";
import * as store from "../infrastructure/forecast.store";
import { PipelineService } from "./pipeline-service";
import {
  ForecastInputInvalidError,
  ForecastPeriodAlreadySnapshottedError,
  ForecastSnapshotNotFoundError,
} from "../domain/crm-errors";

/**
 * Forecast service (PHASE-060 W-185 — T-12; MASTER-PLAN D-13): the sales
 * forecasting plane — the weighted pipeline + the history-based baseline +
 * the per-period `sales_forecasts` snapshot register.
 *
 * INV-043's ONE-SHARED-DERIVATION LAW: the weighted value derives through
 * the pipeline store's flat fold (weightedPipelineByStage's own fold — the
 * SAME SQL the board reads; the service never recomputes a weighted number
 * anywhere). The history baseline derives through the governed `sales`
 * dataset (the 057 dataset law — executeDatasetQuery, never raw SQL at the
 * surface): the trailing 3 fully-closed calendar months' POSTED invoiced
 * net total, shown BESIDE the weighted number, never merged (D-13).
 *
 * THE BASELINE SETTLEMENT (D-13's honest bound): "the trailing closed-won
 * value (the last 3 closed periods, invoiced)" — the baseline IS the 3-month
 * invoiced SUM (the trailing value), with the per-month cells exposed beside
 * it so the surface shows the shape (the monthly run-rate the SALES_AND_CRM
 * §8 documents: sum ÷ 3). POSTED invoices only; the current (still-open)
 * month NEVER counts — a period that has not closed cannot be a baseline
 * witness.
 *
 * THE SNAPSHOT LAW (the 0202 register's own letter — append-only, never
 * mutated): one row per (tenant, period); a duplicate period refuses with
 * the typed error (the operator reviews the recorded row, never a silent
 * overwrite). The snapshot freezes the weighted + baseline + open count at
 * the moment of the act — the register is the forecast-versus-actual
 * scoring record the phase doc §7 names.
 */

const NOTE_MAX = 2000;

/** The trailing-3-closed-months window (UTC — the house clock discipline):
 * the last three COMPLETE calendar months before the current one. */
export function closedBaselineWindow(now: Date): {
  from: string;
  to: string;
  months: readonly string[];
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const months: string[] = [];
  for (let offset = -3; offset < 0; offset += 1) {
    months.push(new Date(Date.UTC(year, month + offset, 1)).toISOString().slice(0, 7));
  }
  return {
    from: iso(new Date(Date.UTC(year, month - 3, 1))),
    to: iso(new Date(Date.UTC(year, month, 0))),
    months,
  };
}

export interface BaselineMonthCell {
  month: string;
  netTotal: string;
  invoiceCount: number;
}

export interface CurrentForecast {
  /** INV-043's weighted total — the shared derivation's flat fold. */
  weighted: string;
  /** The trailing 3-closed-periods invoiced net total (D-13). */
  baseline: string;
  /** The per-month baseline cells (the trailing shape). */
  baselineMonths: readonly BaselineMonthCell[];
  /** The baseline window bounds (ISO dates). */
  baselineFrom: string;
  baselineTo: string;
  /** The OPEN opportunity count the weighted read carried. */
  openOpportunityCount: number;
}

export interface SnapshotInput {
  periodYear: number;
  periodMonth: number | null;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}

@Injectable()
export class ForecastService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PipelineService) private readonly pipeline: PipelineService,
  ) {}

  // -- the baseline derivation (the 057 dataset law) -------------------------

  private async baselineThroughDataset(
    filters: readonly BuilderFilter[],
  ): Promise<{ total: string; count: number }> {
    const query: BuilderQuery = {
      datasetId: "sales",
      dimensionIds: [],
      measureIds: ["net_total", "invoice_count"],
      filters: [
        // The POSTED floor: the invoiced totals read the posted invoices
        // only (the vs-actual law; drafts never count).
        { filterId: "status", operator: "eq", values: ["POSTED"] },
        ...filters,
      ],
      limit: 1,
    };
    const result = await executeDatasetQuery(query);
    const row = result.rows[0];
    const total = row?.m_net_total;
    const count = row?.m_invoice_count;
    return {
      total: typeof total === "string" ? total : "0",
      count: typeof count === "number" ? count : Number(count ?? 0),
    };
  }

  private async baselineMonthCells(
    from: string,
    to: string,
  ): Promise<readonly BaselineMonthCell[]> {
    const query: BuilderQuery = {
      datasetId: "sales",
      dimensionIds: ["month"],
      measureIds: ["net_total", "invoice_count"],
      filters: [
        { filterId: "status", operator: "eq", values: ["POSTED"] },
        { filterId: "date_from", operator: "gte", values: [from] },
        { filterId: "date_to", operator: "lte", values: [to] },
      ],
      limit: 200,
    };
    const result = await executeDatasetQuery(query);
    return result.rows.map((row) => {
      const month = String(row.d_month ?? "");
      const net = row.m_net_total;
      const count = row.m_invoice_count;
      return {
        month,
        netTotal: typeof net === "string" ? net : "0",
        invoiceCount: typeof count === "number" ? count : Number(count ?? 0),
      };
    });
  }

  /** The current forecast read: the weighted total (the shared derivation)
   * + the baseline (the trailing closed periods) side by side. */
  async currentForecast(): Promise<CurrentForecast> {
    // INV-043's ONE shared derivation — the pipeline store's flat fold
    // (the SAME SQL the board reads; never a recomputation here).
    const { weighted, count } = await this.pipeline.weightedPipelineTotal();
    const window = closedBaselineWindow(new Date());
    const grand = await this.baselineThroughDataset([
      { filterId: "date_from", operator: "gte", values: [window.from] },
      { filterId: "date_to", operator: "lte", values: [window.to] },
    ]);
    const cells = await this.baselineMonthCells(window.from, window.to);
    return {
      weighted,
      baseline: grand.total,
      baselineMonths: cells,
      baselineFrom: window.from,
      baselineTo: window.to,
      openOpportunityCount: count,
    };
  }

  // -- the snapshot register (the 0202 append-only law) ----------------------

  async snapshot(input: SnapshotInput): Promise<store.ForecastSnapshotRow> {
    if (!Number.isInteger(input.periodYear) || input.periodYear < 2000 || input.periodYear > 2100) {
      throw new ForecastInputInvalidError("period year must be 2000..2100 (the register's own floor)");
    }
    if (
      input.periodMonth !== null &&
      (!Number.isInteger(input.periodMonth) || input.periodMonth < 1 || input.periodMonth > 12)
    ) {
      throw new ForecastInputInvalidError("period month must be 1..12 or null (the yearly snapshot)");
    }
    if (input.note !== null && input.note.length > NOTE_MAX) {
      throw new ForecastInputInvalidError(`note must be at most ${NOTE_MAX} characters`);
    }
    if (input.noteAr !== null && input.noteAr.length > NOTE_MAX) {
      throw new ForecastInputInvalidError(`note (ar) must be at most ${NOTE_MAX} characters`);
    }
    // The one-row-per-period law (D-13 + the 0202 register's append-only
    // letter): a duplicate period refuses — never a silent overwrite.
    const existing = await store.findSnapshotByPeriod(input.periodYear, input.periodMonth);
    if (existing !== undefined) {
      throw new ForecastPeriodAlreadySnapshottedError(input.periodYear, input.periodMonth);
    }
    const current = await this.currentForecast();
    const row = await store.insertSnapshot({
      periodYear: input.periodYear,
      periodMonth: input.periodMonth,
      weightedValue: current.weighted,
      baselineValue: current.baseline,
      opportunityCount: current.openOpportunityCount,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "sales.forecast.snapshotted",
      entityType: "sales_forecast",
      entityId: row.id,
      actorId: input.actorId ?? undefined,
      after: {
        periodYear: input.periodYear,
        periodMonth: input.periodMonth,
        weightedValue: current.weighted,
        baselineValue: current.baseline,
        opportunityCount: current.openOpportunityCount,
      },
    });
    return row;
  }

  async listSnapshots(limit: number): Promise<store.ForecastSnapshotRow[]> {
    return store.listSnapshots(limit);
  }

  async findSnapshot(id: string): Promise<store.ForecastSnapshotRow> {
    const row = await store.findSnapshotById(id);
    if (row === undefined) throw new ForecastSnapshotNotFoundError(id);
    return row;
  }
}
