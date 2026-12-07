/**
 * PHASE-057 (W-118 — T-03, CR-27; D-03/D-04 of the master plan): the
 * dataset executor — the ONLY place an assembled builder query touches the
 * database. THE OA-06 BUDGET LAW: EXPLAIN first (plain EXPLAIN, FORMAT
 * JSON — never ANALYZE, never a double execution), fail closed with the
 * typed `analytics/budget-exceeded` naming the budget when the estimated
 * total cost exceeds the dataset's declaration, then execute under the
 * transaction-local statement_timeout. Tenant scoping rides the ambient
 * `withTenant` scope (the RLS session GUC — the GUC two-floors law); the
 * row scoping rides the dataset's mandatory scope conditions (W-116).
 */

import { createHash } from "node:crypto";
import { DomainError } from "@erp/domain-core";

import {
  assembleQuery,
  type BuilderQuery,
  type ResultColumn,
} from "./query-assembler";
import {
  executeQuery,
  explainQuery,
  type QueryResultRow,
} from "../infrastructure/analytics.store";

export class BudgetExceededError extends DomainError {
  constructor(datasetId: string, estimatedCost: number, maxEstimatedCost: number) {
    super(
      "analytics/budget-exceeded",
      `The dataset '${datasetId}' query's estimated cost ${estimatedCost} exceeds its OA-06 budget ${maxEstimatedCost} — narrow the filters (the dataset registry's declared budget, ANALYTICS_DATASETS.md).`,
      { datasetId, estimatedCost, maxEstimatedCost },
    );
  }
}

/** The executor result — the wire envelope the boards render verbatim. */
export interface DatasetQueryResult {
  readonly columns: readonly ResultColumn[];
  readonly rows: readonly QueryResultRow[];
  readonly rowCount: number;
  /** The EXPLAIN evidence for the run (the OA-06 audit trail). */
  readonly estimatedCost: number;
  readonly durationMs: number;
  /** The canonical parameters hash (the run ledger's idempotency key half). */
  readonly paramsHash: string;
}

export function canonicalQueryHash(query: BuilderQuery): string {
  const canonical = {
    datasetId: query.datasetId,
    dimensionIds: [...query.dimensionIds].sort(),
    measureIds: [...query.measureIds].sort(),
    filters: [...query.filters]
      .map((f) => ({ filterId: f.filterId, operator: f.operator, values: [...f.values] }))
      .sort((a, b) => a.filterId.localeCompare(b.filterId)),
    orderBy: [...(query.orderBy ?? [])].map(
      (o) => `${o.fieldId}:${o.direction}`,
    ),
    limit: query.limit,
  };
  return createHash("sha256")
    .update(JSON.stringify(canonical))
    .digest("hex");
}

/**
 * The pure fail-closed budget check (the OA-06 law's own arm — unit-proven
 * and DB-proven through the executor path below).
 */
export function checkBudget(
  dataset: { id: string; budget: { maxEstimatedCost: number } },
  estimatedCost: number,
): number {
  if (estimatedCost > dataset.budget.maxEstimatedCost) {
    throw new BudgetExceededError(
      dataset.id,
      estimatedCost,
      dataset.budget.maxEstimatedCost,
    );
  }
  return estimatedCost;
}

/**
 * Execute a structured builder query under its dataset's OA-06 budget.
 * Runs inside the caller's ambient `withTenant` scope (RLS).
 */
export async function executeDatasetQuery(
  query: BuilderQuery,
): Promise<DatasetQueryResult> {
  const assembled = assembleQuery(query);
  const { dataset } = assembled;
  const estimatedCost = checkBudget(
    dataset,
    await explainQuery(assembled.sql, assembled.params),
  );
  const startedAt = Date.now();
  const rows = await executeQuery(
    assembled.sql,
    assembled.params,
    dataset.budget.statementTimeoutMs,
  );
  const durationMs = Date.now() - startedAt;
  return {
    columns: assembled.columns,
    rows,
    rowCount: rows.length,
    estimatedCost,
    durationMs,
    paramsHash: canonicalQueryHash(query),
  };
}
