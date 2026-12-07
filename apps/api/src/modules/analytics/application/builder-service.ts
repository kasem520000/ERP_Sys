/**
 * PHASE-057 (W-118 — T-03, CR-27; D-04 of the master plan): the report
 * builder service — the definitions CRUD + the run orchestration over the
 * governed datasets. EVERY pick is validated against the DATASETS
 * whitelist (the W-116 assembly law — the raw-SQL ban holds at every
 * seam: create, update, and run); every execution writes its run row to
 * the SHARED report_runs ledger (report_key = `builder:{definitionId}` —
 * the same lifecycle QUEUED→RUNNING→SUCCEEDED|FAILED, D-04) and returns
 * the wire envelope the boards render verbatim.
 */

import { generateUuidV7 } from "@erp/domain-core";
import { DomainError } from "@erp/domain-core";
import { z } from "zod";

import { NumberingService } from "../../accounting/application/numbering-service";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { DATASETS, findDataset } from "../registry/datasets";
import {
  assembleQuery,
  MAX_LIMIT,
  type BuilderFilter,
  type BuilderOrder,
  type BuilderQuery,
} from "./query-assembler";
import {
  canonicalQueryHash,
  executeDatasetQuery,
  type DatasetQueryResult,
} from "./dataset-executor";
import * as store from "../infrastructure/analytics.store";
import type { ReportDefinitionRow } from "../infrastructure/analytics.store";

export const REPORT_DEFINITION_NUMBER_FORMAT = "RD-{YYYY}-{SEQ:6}";

/** The picks the wire accepts — the structured shape ONLY (the raw-SQL ban). */
export const picksSchema = z
  .object({
    dimensionIds: z.array(z.string().min(1).max(64)).max(12),
    measureIds: z.array(z.string().min(1).max(64)).max(12),
    filters: z
      .array(
        z.object({
          filterId: z.string().min(1).max(64),
          operator: z.enum([
            "eq",
            "neq",
            "in",
            "gt",
            "gte",
            "lt",
            "lte",
            "between",
            "is_null",
            "not_null",
          ]),
          values: z
            .array(z.union([z.string().max(254), z.number(), z.boolean(), z.null()]))
            .max(100),
        }),
      )
      .max(24),
    orderBy: z
      .array(
        z.object({
          fieldId: z.string().min(1).max(64),
          direction: z.enum(["asc", "desc"]),
        }),
      )
      .max(6)
      .optional(),
    limit: z.number().int().min(1).max(MAX_LIMIT),
  })
  .strict();

export const chartTypes = [
  "table",
  "bar",
  "line",
  "pie",
  "pivot",
  "kpi",
] as const;

export const createDefinitionSchema = z
  .object({
    name: z.string().min(1).max(200),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    datasetId: z.string().min(1).max(64),
    picks: picksSchema,
    paramDefaults: z.record(z.string(), z.unknown()).optional(),
    chartType: z.enum(chartTypes).optional(),
  })
  .strict();

export const updateDefinitionSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    picks: picksSchema.optional(),
    paramDefaults: z.record(z.string(), z.unknown()).optional(),
    chartType: z.enum(chartTypes).optional(),
    annotations: z.array(z.unknown()).max(200).optional(),
  })
  .strict();

export const runDefinitionSchema = z
  .object({
    // Parameter overrides ride the SAME structured filter shape — never SQL.
    filters: z
      .array(
        z.object({
          filterId: z.string().min(1).max(64),
          operator: z.enum([
            "eq",
            "neq",
            "in",
            "gt",
            "gte",
            "lt",
            "lte",
            "between",
            "is_null",
            "not_null",
          ]),
          values: z
            .array(z.union([z.string().max(254), z.number(), z.boolean(), z.null()]))
            .max(100),
        }),
      )
      .max(24)
      .optional(),
    limit: z.number().int().min(1).max(MAX_LIMIT).optional(),
  })
  .strict();

export class DefinitionNotFoundError extends DomainError {
  constructor(definitionId: string) {
    super("analytics/definition-not-found", `Report definition ${definitionId} not found.`, {
      definitionId,
    });
  }
}

export class DefinitionNameExistsError extends DomainError {
  constructor(name: string) {
    super(
      "analytics/definition-name-exists",
      `A report definition named '${name}' already exists.`,
      { name },
    );
  }
}

/** The builder query shape the definition + overrides resolve to. */
function resolveBuilderQuery(
  definition: ReportDefinitionRow,
  overrides: { filters?: BuilderFilter[]; limit?: number } = {},
): BuilderQuery {
  const picks = picksSchema.parse(definition.picks);
  const filters = overrides.filters ?? (picks.filters as BuilderFilter[]);
  return {
    datasetId: definition.datasetId,
    dimensionIds: picks.dimensionIds,
    measureIds: picks.measureIds,
    filters,
    orderBy: picks.orderBy as BuilderOrder[] | undefined,
    limit: overrides.limit ?? picks.limit,
  };
}

export interface BuilderRunResult {
  readonly definitionId: string;
  readonly runId: string;
  readonly status: string;
  readonly result: DatasetQueryResult;
}

export class BuilderService {
  constructor(private readonly numbering: NumberingService) {}

  /** The registry catalog read (the builder's dataset picker — read-only). */
  listDatasets(): unknown[] {
    return DATASETS.map((dataset) => ({
      id: dataset.id,
      title: dataset.title,
      description: dataset.description,
      sourceModule: dataset.sourceModule,
      budget: dataset.budget,
      dimensions: dataset.dimensions.map((d) => ({
        id: d.id,
        label: d.label,
        dataType: d.dataType,
        hierarchyGroup: d.hierarchyGroup ?? null,
        hierarchyLevel: d.hierarchyLevel ?? null,
        drillRoute: d.drillRoute ?? null,
      })),
      measures: dataset.measures.map((m) => ({ id: m.id, label: m.label })),
      filters: dataset.filters.map((f) => ({
        id: f.id,
        label: f.label,
        valueType: f.valueType,
        operators: f.operators,
        required: f.required === true,
        defaultOperator: f.defaultOperator ?? f.operators[0] ?? "eq",
      })),
    }));
  }

  async createDefinition(input: {
    name: string;
    nameAr: string | null;
    datasetId: string;
    picks: unknown;
    paramDefaults: Record<string, unknown>;
    chartType: string;
    actorId: string | null;
  }): Promise<ReportDefinitionRow> {
    // The raw-SQL ban at the create seam: the picks are the structured
    // shape and every id validates against the whitelist (assembleQuery
    // throws typed on any drift) — proven by the DB spec.
    const picks = picksSchema.parse(input.picks);
    assembleQuery({
      datasetId: input.datasetId,
      dimensionIds: picks.dimensionIds,
      measureIds: picks.measureIds,
      filters: picks.filters as BuilderFilter[],
      orderBy: picks.orderBy as BuilderOrder[] | undefined,
      limit: picks.limit,
    });
    if (findDataset(input.datasetId) === undefined) {
      throw new DomainError(
        "analytics/unknown-dataset",
        `Unknown dataset id: ${input.datasetId}.`,
      );
    }
    const existing = await store.listDefinitions({ limit: 500 });
    if (existing.some((row) => row.name === input.name)) {
      throw new DefinitionNameExistsError(input.name);
    }
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "report_definition",
      branchId: null,
      periodKey: null,
      format: REPORT_DEFINITION_NUMBER_FORMAT,
      prefix: "RD",
      year,
    });
    return store.insertDefinition({
      id: generateUuidV7(),
      definitionNo: acquired.number,
      name: input.name,
      nameAr: input.nameAr,
      datasetId: input.datasetId,
      picks: picks as unknown as Record<string, unknown>,
      paramDefaults: input.paramDefaults,
      chartType: input.chartType,
      createdBy: input.actorId,
    });
  }

  async listDefinitions(input: {
    datasetId?: string;
    limit: number;
  }): Promise<ReportDefinitionRow[]> {
    return store.listDefinitions(input);
  }

  async getDefinition(id: string): Promise<ReportDefinitionRow> {
    const definition = await store.findDefinitionById(id);
    if (definition === undefined) {
      throw new DefinitionNotFoundError(id);
    }
    return definition;
  }

  async updateDefinition(
    id: string,
    patch: {
      name?: string;
      nameAr?: string | null;
      picks?: unknown;
      paramDefaults?: Record<string, unknown>;
      chartType?: string;
      annotations?: unknown[];
      actorId: string | null;
    },
  ): Promise<ReportDefinitionRow> {
    const existing = await store.findDefinitionById(id);
    if (existing === undefined) {
      throw new DefinitionNotFoundError(id);
    }
    // The raw-SQL ban at the update seam: re-assemble the merged picks.
    const mergedPicks =
      patch.picks === undefined
        ? existing.picks
        : (picksSchema.parse(patch.picks) as unknown as Record<string, unknown>);
    const mergedPicksParsed = picksSchema.parse(mergedPicks);
    assembleQuery({
      datasetId: existing.datasetId,
      dimensionIds: mergedPicksParsed.dimensionIds,
      measureIds: mergedPicksParsed.measureIds,
      filters: mergedPicksParsed.filters as BuilderFilter[],
      orderBy: mergedPicksParsed.orderBy as BuilderOrder[] | undefined,
      limit: mergedPicksParsed.limit,
    });
    if (
      patch.name !== undefined &&
      patch.name !== existing.name &&
      (await store.listDefinitions({ limit: 500 })).some(
        (row) => row.name === patch.name,
      )
    ) {
      throw new DefinitionNameExistsError(patch.name);
    }
    const updated = await store.updateDefinition(id, {
      name: patch.name,
      nameAr: patch.nameAr,
      picks: mergedPicks as Record<string, unknown>,
      paramDefaults: patch.paramDefaults,
      chartType: patch.chartType,
      annotations: patch.annotations,
      actorId: patch.actorId,
    });
    if (updated === undefined) {
      throw new DefinitionNotFoundError(id);
    }
    return updated;
  }

  async deleteDefinition(id: string): Promise<void> {
    const deleted = await store.deleteDefinition(id);
    if (!deleted) {
      throw new DefinitionNotFoundError(id);
    }
  }

  /** The ad-hoc live preview (no definition, no run row — the builder's
   * preview pane; the same assembly + budget laws, the same RLS scope). */
  async previewQuery(input: BuilderQuery): Promise<DatasetQueryResult> {
    return executeDatasetQuery(input);
  }

  /**
   * Run a saved definition (optionally with structured parameter
   * overrides) through the executor — writing the run row to the SHARED
   * report_runs ledger (D-04: report_key = `builder:{definitionId}`).
   */
  async runDefinition(
    definitionId: string,
    overrides: {
      filters?: BuilderFilter[];
      limit?: number;
      requestedBy: string | null;
      scheduleId?: string | null;
    },
  ): Promise<BuilderRunResult> {
    const definition = await store.findDefinitionById(definitionId);
    if (definition === undefined) {
      throw new DefinitionNotFoundError(definitionId);
    }
    const builderQuery = resolveBuilderQuery(definition, {
      filters: overrides.filters,
      limit: overrides.limit,
    });
    const tenantId = requireTenantContext().tenantId;
    const runId = generateUuidV7();
    const paramsHash = canonicalQueryHash(builderQuery);
    // THE OWN-TRANSACTION DISCIPLINE (the bank-feeds law, carried): the run
    // row commits BEFORE the execution; the terminal transitions commit
    // after — the honest failure record SURVIVES the caller's rollback.
    await store.insertBuilderRunIsolated({
      tenantId,
      id: runId,
      reportKey: `builder:${definitionId}`,
      params: builderQuery as unknown as Record<string, unknown>,
      paramsHash,
      requestedBy: overrides.requestedBy,
      scheduleId: overrides.scheduleId ?? null,
    });
    try {
      const result = await executeDatasetQuery(builderQuery);
      await store.completeBuilderRunIsolated({
        tenantId,
        id: runId,
        result: {
          columns: result.columns as unknown as Record<string, unknown>[],
          rows: result.rows as unknown as Record<string, unknown>[],
          rowCount: result.rowCount,
          estimatedCost: result.estimatedCost,
          durationMs: result.durationMs,
          datasetId: definition.datasetId,
        },
        durationMs: result.durationMs,
      });
      return { definitionId, runId, status: "SUCCEEDED", result };
    } catch (error) {
      const code = error instanceof DomainError ? error.code : "analytics/run-failed";
      const message = error instanceof Error ? error.message : String(error);
      await store.failBuilderRunIsolated({ tenantId, id: runId, errorCode: code, errorDetail: { message } });
      throw error;
    }
  }

  async listRuns(definitionId: string, limit: number) {
    await this.getDefinition(definitionId);
    return store.listBuilderRuns({ definitionId, limit });
  }
}
