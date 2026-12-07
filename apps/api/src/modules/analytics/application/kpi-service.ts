/**
 * PHASE-057 (W-119 — T-04, CR-27; D-08 of the master plan): the KPI engine —
 * the definitions CRUD + the snapshot materialization + the trend series.
 *
 * THE HONEST SNAPSHOT LAW (acceptance #4): a broken measure surfaces a
 * readable FAILED + error_detail snapshot — NEVER a silent zero. The
 * materialization sweep isolates failures per-KPI (the scorecard-sweep law:
 * one KPI's failure never kills the batch) and the upsert REPLACES the
 * period's snapshot (the uq (tenant, kpi, period_start) — the recompute
 * converges, nothing accumulates).
 *
 * THE WINDOW LAW: the KPI's period-window filter refs name the DATASET's
 * own date filter ids (e.g. sales' date_from/date_to); the sweep binds them
 * per the period grain — the value is the dataset's OWN aggregation over
 * the window (the DATA-SLOT law), never a parallel computation.
 */

import { generateUuidV7, DomainError } from "@erp/domain-core";
import { z } from "zod";

import { NumberingService } from "../../accounting/application/numbering-service";
import { findDataset, type AnalyticsDataset } from "../registry/datasets";
import type { BuilderFilter, BuilderQuery } from "./query-assembler";
import { executeDatasetQuery, type DatasetQueryResult } from "./dataset-executor";
import * as store from "../infrastructure/analytics.store";

export const KPI_NUMBER_FORMAT = "KPI-{YYYY}-{SEQ:6}";

export const createKpiSchema = z
  .object({
    key: z
      .string()
      .regex(/^[a-z][a-z0-9_.]{2,63}$/, "the dotted lowercase shape")
      .optional(),
    name: z.string().min(1).max(200),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    datasetId: z.string().min(1).max(64),
    measureId: z.string().min(1).max(64),
    filters: z.record(z.string(), z.unknown()).optional(),
    windowFromFilter: z.string().min(1).max(64).nullable().optional(),
    windowToFilter: z.string().min(1).max(64).nullable().optional(),
    targetValue: z.number().nullable().optional(),
    direction: z.enum(["HIGHER_IS_BETTER", "LOWER_IS_BETTER"]).optional(),
    periodGrain: z.enum(["DAY", "WEEK", "MONTH", "QUARTER"]).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const updateKpiSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
    windowFromFilter: z.string().min(1).max(64).nullable().optional(),
    windowToFilter: z.string().min(1).max(64).nullable().optional(),
    targetValue: z.number().nullable().optional(),
    direction: z.enum(["HIGHER_IS_BETTER", "LOWER_IS_BETTER"]).optional(),
    periodGrain: z.enum(["DAY", "WEEK", "QUARTER"]).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export class KpiNotFoundError extends DomainError {
  constructor(kpiId: string) {
    super("analytics/kpi-not-found", `KPI definition ${kpiId} not found.`, { kpiId });
  }
}

export class KpiKeyExistsError extends DomainError {
  constructor(key: string) {
    super("analytics/kpi-key-exists", `A KPI with key '${key}' already exists.`, { key });
  }
}

export type PeriodGrain = "DAY" | "WEEK" | "MONTH" | "QUARTER";

/** The current period window [start, end) — UTC, date-boundary aligned. */
export function currentPeriodWindow(grain: PeriodGrain, now = new Date()): {
  periodStart: string;
  periodEnd: string;
} {
  const iso = (date: Date): string => date.toISOString().slice(0, 10);
  switch (grain) {
    case "DAY": {
      return { periodStart: iso(now), periodEnd: iso(now) };
    }
    case "WEEK": {
      const start = new Date(now);
      start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
      return { periodStart: iso(start), periodEnd: iso(now) };
    }
    case "QUARTER": {
      const month = now.getUTCMonth();
      const quarterStartMonth = month - (month % 3);
      return {
        periodStart: iso(new Date(Date.UTC(now.getUTCFullYear(), quarterStartMonth, 1))),
        periodEnd: iso(now),
      };
    }
    default: {
      return {
        periodStart: iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))),
        periodEnd: iso(now),
      };
    }
  }
}

/** The KPI's builder query with the window bound (the DATA-SLOT law). */
function kpiBuilderQuery(
  dataset: AnalyticsDataset,
  kpi: store.KpiDefinitionRow,
  window: { periodStart: string; periodEnd: string } | null,
): BuilderQuery {
  const baseFilters = Object.entries(kpi.filters).map(([filterId, spec]) => {
    const typed = spec as { operator?: string; values?: unknown[] };
    return {
      filterId,
      operator: (typed.operator ?? "eq") as BuilderFilter["operator"],
      values: (typed.values ?? []) as BuilderFilter["values"],
    };
  });
  const filters = [...baseFilters];
  if (
    window !== null &&
    kpi.windowFromFilter !== null &&
    kpi.windowToFilter !== null
  ) {
    const from = dataset.filters.find((f) => f.id === kpi.windowFromFilter);
    const to = dataset.filters.find((f) => f.id === kpi.windowToFilter);
    if (from === undefined || to === undefined) {
      throw new DomainError(
        "analytics/kpi-window-filter-unknown",
        `The KPI's window filter refs do not resolve on dataset '${dataset.id}'.`,
      );
    }
    filters.push(
      {
        filterId: from.id,
        operator: from.operators[0] ?? "gte",
        values: [window.periodStart],
      },
      {
        filterId: to.id,
        operator: to.operators[0] ?? "lte",
        values: [window.periodEnd],
      },
    );
  }
  return {
    datasetId: dataset.id,
    dimensionIds: [],
    measureIds: [kpi.measureId],
    filters,
    limit: 1,
  };
}

export class KpiService {
  constructor(private readonly numbering: NumberingService) {}

  async createKpi(input: {
    key?: string;
    name: string;
    nameAr: string | null;
    datasetId: string;
    measureId: string;
    filters: Record<string, unknown>;
    windowFromFilter: string | null;
    windowToFilter: string | null;
    targetValue: number | null;
    direction: string;
    periodGrain: string;
    active: boolean;
    actorId: string | null;
  }): Promise<store.KpiDefinitionRow> {
    const dataset = findDataset(input.datasetId);
    if (dataset === undefined) {
      throw new DomainError(
        "analytics/unknown-dataset",
        `Unknown dataset id: ${input.datasetId}.`,
      );
    }
    if (!dataset.measures.some((m) => m.id === input.measureId)) {
      throw new DomainError(
        "analytics/unknown-measure",
        `Unknown measure id '${input.measureId}' on dataset '${input.datasetId}'.`,
      );
    }
    // The window pair law: either both refs resolve on the dataset, or none.
    if (input.windowFromFilter !== null || input.windowToFilter !== null) {
      if (input.windowFromFilter === null || input.windowToFilter === null) {
        throw new DomainError(
          "analytics/kpi-window-pair",
          "The KPI's window filters come as a pair (both or neither).",
        );
      }
      for (const ref of [input.windowFromFilter, input.windowToFilter]) {
        if (!dataset.filters.some((f) => f.id === ref)) {
          throw new DomainError(
            "analytics/unknown-filter",
            `Unknown filter id '${ref}' on dataset '${input.datasetId}'.`,
          );
        }
      }
    }
    const key =
      input.key ??
      `${input.datasetId.replace(/[^a-z0-9]+/g, ".")}.${input.measureId}`;
    const existing = await store.listKpiDefinitions({ limit: 500 });
    if (existing.some((row) => row.key === key)) {
      throw new KpiKeyExistsError(key);
    }
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "kpi_definition",
      branchId: null,
      periodKey: null,
      format: KPI_NUMBER_FORMAT,
      prefix: "KPI",
      year,
    });
    return store.insertKpiDefinition({
      id: generateUuidV7(),
      kpiNo: acquired.number,
      key,
      name: input.name,
      nameAr: input.nameAr,
      datasetId: input.datasetId,
      measureId: input.measureId,
      filters: input.filters,
      windowFromFilter: input.windowFromFilter,
      windowToFilter: input.windowToFilter,
      targetValue: input.targetValue === null ? null : input.targetValue.toFixed(4),
      direction: input.direction,
      periodGrain: input.periodGrain,
      active: input.active,
      createdBy: input.actorId,
    });
  }

  async listKpis(input: { limit: number }): Promise<store.KpiDefinitionRow[]> {
    return store.listKpiDefinitions(input);
  }

  async getKpi(id: string): Promise<store.KpiDefinitionRow> {
    const kpi = await store.findKpiById(id);
    if (kpi === undefined) {
      throw new KpiNotFoundError(id);
    }
    return kpi;
  }

  async updateKpi(
    id: string,
    patch: {
      name?: string;
      nameAr?: string | null;
      filters?: Record<string, unknown>;
      windowFromFilter?: string | null;
      windowToFilter?: string | null;
      targetValue?: number | null;
      direction?: string;
      periodGrain?: string;
      active?: boolean;
      actorId: string | null;
    },
  ): Promise<store.KpiDefinitionRow> {
    const existing = await this.getKpi(id);
    if (
      patch.windowFromFilter !== undefined ||
      patch.windowToFilter !== undefined
    ) {
      const from = patch.windowFromFilter ?? existing.windowFromFilter;
      const to = patch.windowToFilter ?? existing.windowToFilter;
      if ((from === null) !== (to === null)) {
        throw new DomainError(
          "analytics/kpi-window-pair",
          "The KPI's window filters come as a pair (both or neither).",
        );
      }
    }
    const updated = await store.updateKpiDefinition(id, {
      name: patch.name,
      nameAr: patch.nameAr,
      filters: patch.filters,
      windowFromFilter: patch.windowFromFilter,
      windowToFilter: patch.windowToFilter,
      targetValue:
        patch.targetValue === undefined
          ? undefined
          : patch.targetValue === null
            ? null
            : patch.targetValue.toFixed(4),
      direction: patch.direction,
      periodGrain: patch.periodGrain,
      active: patch.active,
      actorId: patch.actorId,
    });
    if (updated === undefined) {
      throw new KpiNotFoundError(id);
    }
    return updated;
  }

  async deleteKpi(id: string): Promise<void> {
    const deleted = await store.deleteKpiDefinition(id);
    if (!deleted) {
      throw new KpiNotFoundError(id);
    }
  }

  /**
   * Materialize ONE KPI's current-period snapshot (the sweep's unit of
   * work): the value = the dataset's own aggregation over the window (the
   * DATA-SLOT law); a failure records FAILED + the readable error detail —
   * NEVER a silent zero; the upsert REPLACES the period's snapshot.
   */
  async materializeKpiSnapshot(
    kpi: store.KpiDefinitionRow,
    now = new Date(),
  ): Promise<store.KpiSnapshotRow> {
    const dataset = findDataset(kpi.datasetId);
    const window =
      kpi.windowFromFilter !== null && kpi.windowToFilter !== null
        ? currentPeriodWindow(kpi.periodGrain as PeriodGrain, now)
        : null;
    let value: string | null = null;
    let status: "OK" | "FAILED" = "OK";
    let errorDetail: string | null = null;
    if (dataset === undefined) {
      status = "FAILED";
      errorDetail = `The dataset '${kpi.datasetId}' is no longer in the registry (the registry is additive; this KPI references a removed dataset).`;
    } else {
      try {
        const query = kpiBuilderQuery(dataset, kpi, window);
        const result: DatasetQueryResult = await executeDatasetQuery(query);
        const measureValue = result.rows[0]?.[`m_${kpi.measureId}`];
        if (typeof measureValue !== "string" && typeof measureValue !== "number") {
          throw new DomainError(
            "analytics/kpi-measure-empty",
            `The measure '${kpi.measureId}' returned no value on dataset '${kpi.datasetId}'.`,
          );
        }
        value = String(measureValue);
      } catch (error) {
        status = "FAILED";
        errorDetail =
          error instanceof Error ? error.message.slice(0, 1000) : String(error);
      }
    }
    const periodEnd = window?.periodEnd ?? now.toISOString().slice(0, 10);
    const periodStart = window?.periodStart ?? now.toISOString().slice(0, 10);
    return store.upsertKpiSnapshot({
      id: generateUuidV7(),
      kpiId: kpi.id,
      periodStart,
      periodEnd,
      value: status === "OK" ? (value ?? null) : null,
      targetValue: kpi.targetValue,
      status,
      errorDetail,
    });
  }

  /**
   * The sweep body: materialize every ACTIVE KPI's current-period snapshot,
   * ISOLATED per-KPI (one failure never kills the batch — the
   * scorecard-sweep law). Returns the per-KPI outcomes (the honest log).
   */
  async materializeAllKpis(
    now = new Date(),
  ): Promise<Array<{ kpiId: string; key: string; status: string }>> {
    const kpis = await store.listKpiDefinitions({ limit: 500, activeOnly: true });
    const outcomes: Array<{ kpiId: string; key: string; status: string }> = [];
    for (const kpi of kpis) {
      const snapshot: store.KpiSnapshotRow | Error = await this.materializeKpiSnapshot(
        kpi,
        now,
      ).catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))));
      outcomes.push({
        kpiId: kpi.id,
        key: kpi.key,
        status:
          snapshot instanceof Error
            ? `RECORD_FAILED: ${snapshot.message}`
            : snapshot.status,
      });
    }
    return outcomes;
  }

  /** The trend series (snapshots ascending — the tiles' spark source). */
  async kpiSeries(
    kpiId: string,
    limit: number,
  ): Promise<{ kpi: store.KpiDefinitionRow; snapshots: store.KpiSnapshotRow[] }> {
    const kpi = await this.getKpi(kpiId);
    return { kpi, snapshots: await store.listKpiSnapshots(kpiId, limit) };
  }
}
