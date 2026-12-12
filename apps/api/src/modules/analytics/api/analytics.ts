/**
 * Analytics module PUBLIC api surface (PHASE-057's governed dataset
 * plane; the barrel formalized at PHASE-060 W-178): the ONLY shapes
 * other modules' application/ layers may import (DEPENDENCY_RULES §1 —
 * "application/ may import domain/ and other modules' api/ surfaces").
 *
 * THE 057 DATASET LAW rides this surface: every cross-module read of
 * the analytics registers goes through `executeDatasetQuery` — the
 * governed dataset registry (the whitelist, reviewed like code), the
 * bound-parameter assembly, and the OA-06 EXPLAIN budget (fail-closed).
 * The first cross-module consumer is the sales targets' vs-actual
 * aggregation (W-178 — MASTER-PLAN D-05: "never raw SQL at the surface").
 */

export {
  executeDatasetQuery,
  type DatasetQueryResult,
  BudgetExceededError,
} from "../application/dataset-executor";

export type {
  BuilderQuery,
  BuilderFilter,
  BuilderOrder,
  ResultColumn,
} from "../application/query-assembler";
