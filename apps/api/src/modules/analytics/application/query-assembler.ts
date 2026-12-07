/**
 * PHASE-057 (W-116 — T-01, CR-27; the assembly engine, D-02 of the master
 * plan): the ONLY place builder picks become SQL. The builder API accepts
 * ONLY structured picks (dataset id + dimension ids + measure ids + typed
 * filters); this engine validates every id against the DATASETS whitelist,
 * binds every VALUE as a parameter ($1…$n — a value is NEVER interpolated
 * into SQL text), rewrites the declared `$<filterId>` named-param tokens in
 * expressions to their bound parameter refs, and assembles the final
 * parameterized statement.
 *
 * THE RAW-SQL BAN (the acceptance #1 law — "the API rejects any raw-SQL
 * input"): there is NO code path that accepts SQL from the caller. A request
 * is structured picks or it is rejected with a typed error. The negative
 * proofs live in __tests__/query-assembler.spec.ts: unknown ids, disallowed
 * operators, wrong value types, and injection-shaped payloads all fail
 * typed, and a `DROP TABLE` payload rides a parameter (never SQL text).
 */

import { DomainError } from "@erp/domain-core";

import {
  DATASETS,
  findDataset,
  type AnalyticsDataset,
  type BilingualLabel,
  type DatasetFieldType,
  type FilterOperator,
} from "../registry/datasets";

/** A typed filter value (validated per the filter's valueType). */
export type FilterValue = string | number | boolean | null;

/** One structured filter pick. */
export interface BuilderFilter {
  readonly filterId: string;
  readonly operator: FilterOperator;
  readonly values: readonly FilterValue[];
}

/** One order-by pick (field = a chosen dimension or measure id). */
export interface BuilderOrder {
  readonly fieldId: string;
  readonly direction: "asc" | "desc";
}

/** The structured builder query — the ONLY accepted request shape. */
export interface BuilderQuery {
  readonly datasetId: string;
  readonly dimensionIds: readonly string[];
  readonly measureIds: readonly string[];
  readonly filters: readonly BuilderFilter[];
  readonly orderBy?: readonly BuilderOrder[];
  readonly limit: number;
}

/** A result column descriptor (the wire contract for the web plane). */
export interface ResultColumn {
  readonly id: string;
  readonly kind: "dimension" | "measure";
  readonly label: BilingualLabel;
  readonly dataType: DatasetFieldType;
}

/** The assembled, parameterized statement (never executed here). */
export interface AssembledQuery {
  readonly sql: string;
  readonly params: readonly FilterValue[];
  readonly columns: readonly ResultColumn[];
  readonly dataset: AnalyticsDataset;
}

export class UnknownDatasetError extends DomainError {
  constructor(datasetId: string) {
    super(
      "analytics/unknown-dataset",
      `Unknown dataset id: ${datasetId}. The dataset registry is a closed whitelist (${DATASETS.length} datasets).`,
    );
  }
}

export class UnknownDimensionError extends DomainError {
  constructor(datasetId: string, dimensionId: string) {
    super(
      "analytics/unknown-dimension",
      `Unknown dimension id '${dimensionId}' on dataset '${datasetId}'.`,
    );
  }
}

export class UnknownMeasureError extends DomainError {
  constructor(datasetId: string, measureId: string) {
    super(
      "analytics/unknown-measure",
      `Unknown measure id '${measureId}' on dataset '${datasetId}'.`,
    );
  }
}

export class UnknownFilterError extends DomainError {
  constructor(datasetId: string, filterId: string) {
    super(
      "analytics/unknown-filter",
      `Unknown filter id '${filterId}' on dataset '${datasetId}'.`,
    );
  }
}

export class DisallowedOperatorError extends DomainError {
  constructor(filterId: string, operator: FilterOperator) {
    super(
      "analytics/operator-not-allowed",
      `Operator '${operator}' is not whitelisted for filter '${filterId}'.`,
    );
  }
}

export class InvalidFilterValueError extends DomainError {
  constructor(filterId: string, detail: string) {
    super(
      "analytics/invalid-filter-value",
      `Invalid value for filter '${filterId}': ${detail}`,
    );
  }
}

export class MissingRequiredFilterError extends DomainError {
  constructor(datasetId: string, filterId: string) {
    super(
      "analytics/missing-required-filter",
      `Filter '${filterId}' is required on dataset '${datasetId}'.`,
    );
  }
}

export class UnknownOrderFieldError extends DomainError {
  constructor(fieldId: string) {
    super(
      "analytics/unknown-order-field",
      `Order field '${fieldId}' is neither a chosen dimension nor a measure.`,
    );
  }
}

export class EmptyQueryError extends DomainError {
  constructor() {
    super(
      "analytics/empty-query",
      "A builder query needs at least one dimension or measure.",
    );
  }
}

export class InvalidLimitError extends DomainError {
  constructor(limit: number) {
    super(
      "analytics/invalid-limit",
      `Limit must be an integer between 1 and ${MAX_LIMIT} (got ${limit}).`,
    );
  }
}

export class MissingNamedParamError extends DomainError {
  constructor(token: string) {
    super(
      "analytics/missing-named-param",
      `Expression references '${token}' but its filter is not provided.`,
    );
  }
}

export const MAX_LIMIT = 1000;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function valueCountFor(operator: FilterOperator): number {
  switch (operator) {
    case "is_null":
    case "not_null":
      return 0;
    case "between":
      return 2;
    default:
      return 1;
  }
}

/** The `in` operator accepts 1..MAX_IN_VALUES values (bounded lists). */
export const MAX_IN_VALUES = 100;

function validateValueCount(
  filterId: string,
  operator: FilterOperator,
  count: number,
): void {
  if (operator === "in") {
    if (count < 1 || count > MAX_IN_VALUES) {
      throw new InvalidFilterValueError(
        filterId,
        `operator 'in' expects 1..${MAX_IN_VALUES} value(s), got ${count}`,
      );
    }
    return;
  }
  const expected = valueCountFor(operator);
  if (count !== expected) {
    throw new InvalidFilterValueError(
      filterId,
      `operator '${operator}' expects ${expected} value(s), got ${count}`,
    );
  }
}

function validateValue(
  filterId: string,
  valueType: DatasetFieldType,
  value: FilterValue,
): void {
  const fail = (why: string) => {
    throw new InvalidFilterValueError(filterId, why);
  };
  switch (valueType) {
    case "uuid":
      if (typeof value !== "string" || !UUID_RE.test(value)) {
        fail(`expected a uuid string, got ${JSON.stringify(value)}`);
      }
      return;
    case "date":
      if (typeof value !== "string" || !ISO_DATE_RE.test(value)) {
        fail(`expected an ISO date (YYYY-MM-DD), got ${JSON.stringify(value)}`);
      }
      return;
    case "text":
      if (typeof value !== "string") {
        fail(`expected a text string, got ${JSON.stringify(value)}`);
      }
      return;
    case "numeric":
      if (typeof value !== "number" && typeof value !== "string") {
        fail(`expected a numeric string, got ${JSON.stringify(value)}`);
      }
      return;
    case "integer":
      if (typeof value !== "number" || !Number.isInteger(value)) {
        fail(`expected an integer, got ${JSON.stringify(value)}`);
      }
      return;
    case "boolean":
      if (typeof value !== "boolean") {
        fail(`expected a boolean, got ${JSON.stringify(value)}`);
      }
      return;
  }
}

function castFor(valueType: DatasetFieldType): string {
  switch (valueType) {
    case "uuid":
      return "::uuid";
    case "date":
      return "::date";
    case "numeric":
      return "::numeric";
    case "integer":
      return "::int";
    default:
      return "";
  }
}

function operatorSql(operator: FilterOperator, valueRef: string): string {
  switch (operator) {
    case "eq":
      return `= ${valueRef}`;
    case "neq":
      return `<> ${valueRef}`;
    case "gt":
      return `> ${valueRef}`;
    case "gte":
      return `>= ${valueRef}`;
    case "lt":
      return `< ${valueRef}`;
    case "lte":
      return `<= ${valueRef}`;
    case "is_null":
      return "IS NULL";
    case "not_null":
      return "IS NOT NULL";
    default:
      // in / between are handled by their dedicated builders
      throw new DomainError(
        "analytics/operator-not-allowed",
        `Operator '${operator}' requires its dedicated builder.`,
      );
  }
}

/** The named-param token rewrite: `$<filterId>` → the bound `$n` of that
 * filter's first bound value (e.g. the aging bucket's `$as_of`). */
function rewriteNamedTokens(
  expr: string,
  namedParamIndex: ReadonlyMap<string, number>,
): string {
  return expr.replace(/\$([a-z0-9_]+)/g, (match, name: string) => {
    const index = namedParamIndex.get(name);
    if (index === undefined) {
      throw new MissingNamedParamError(match);
    }
    return `$${index}`;
  });
}

/** Collect the join ids the chosen fields require (dims + measures + filters). */
function requiredJoins(
  dataset: AnalyticsDataset,
  dimensionIds: readonly string[],
  measureIds: readonly string[],
  filterIds: readonly string[],
): ReadonlySet<string> {
  const required = new Set<string>();
  for (const join of dataset.joins) {
    if (join.mandatory === true) {
      required.add(join.id);
    }
  }
  const addAll = (ids: readonly string[]) => {
    for (const id of ids) {
      required.add(id);
    }
  };
  for (const dimensionId of dimensionIds) {
    const dimension = dataset.dimensions.find((d) => d.id === dimensionId);
    if (dimension?.requiresJoins !== undefined) {
      addAll(dimension.requiresJoins);
    }
  }
  for (const measureId of measureIds) {
    const measure = dataset.measures.find((m) => m.id === measureId);
    if (measure?.requiresJoins !== undefined) {
      addAll(measure.requiresJoins);
    }
  }
  for (const filterId of filterIds) {
    const filter = dataset.filters.find((f) => f.id === filterId);
    if (filter?.requiresJoins !== undefined) {
      addAll(filter.requiresJoins);
    }
  }
  return required;
}

/**
 * Assemble a builder query into its parameterized statement. PURE — no
 * database access (the executor owns EXPLAIN + execution under the budget).
 */
export function assembleQuery(query: BuilderQuery): AssembledQuery {
  const dataset = findDataset(query.datasetId);
  if (dataset === undefined) {
    throw new UnknownDatasetError(query.datasetId);
  }
  if (
    query.dimensionIds.length === 0 &&
    query.measureIds.length === 0
  ) {
    throw new EmptyQueryError();
  }
  if (
    !Number.isInteger(query.limit) ||
    query.limit < 1 ||
    query.limit > MAX_LIMIT
  ) {
    throw new InvalidLimitError(query.limit);
  }

  // Duplicate picks are refused (a duplicate alias would be ambiguous SQL).
  assertUnique(query.dimensionIds, "dimension");
  assertUnique(query.measureIds, "measure");

  const dimensions = query.dimensionIds.map((id) => {
    const dimension = dataset.dimensions.find((d) => d.id === id);
    if (dimension === undefined) {
      throw new UnknownDimensionError(dataset.id, id);
    }
    return dimension;
  });
  const measures = query.measureIds.map((id) => {
    const measure = dataset.measures.find((m) => m.id === id);
    if (measure === undefined) {
      throw new UnknownMeasureError(dataset.id, id);
    }
    return measure;
  });

  const seenFilterIds = new Set<string>();
  for (const filter of query.filters) {
    if (seenFilterIds.has(filter.filterId)) {
      throw new DomainError(
        "analytics/duplicate-filter",
        `Filter '${filter.filterId}' appears more than once.`,
      );
    }
    seenFilterIds.add(filter.filterId);
  }
  for (const spec of dataset.filters) {
    if (spec.required === true && !seenFilterIds.has(spec.id)) {
      throw new MissingRequiredFilterError(dataset.id, spec.id);
    }
  }

  const params: FilterValue[] = [];
  const whereFragments: string[] = [];

  // Filters: validate + bind + build WHERE fragments.
  for (const filter of query.filters) {
    const spec = dataset.filters.find((f) => f.id === filter.filterId);
    if (spec === undefined) {
      throw new UnknownFilterError(dataset.id, filter.filterId);
    }
    if (!spec.operators.includes(filter.operator)) {
      throw new DisallowedOperatorError(spec.id, filter.operator);
    }
    validateValueCount(spec.id, filter.operator, filter.values.length);
    for (const value of filter.values) {
      validateValue(spec.id, spec.valueType, value);
    }
    const cast = castFor(spec.valueType);
    if (filter.operator === "is_null" || filter.operator === "not_null") {
      whereFragments.push(`(${spec.expr}) ${operatorSql(filter.operator, "")}`.trim());
      continue;
    }
    if (filter.operator === "in" || filter.operator === "between") {
      const refs = filter.values.map((value) => {
        params.push(value);
        return `$${params.length}${cast}`;
      });
      const op = filter.operator === "in" ? "IN" : "BETWEEN";
      const joined =
        filter.operator === "in"
          ? `(${refs.join(", ")})`
          : `${refs[0]} AND ${refs[1]}`;
      whereFragments.push(`(${spec.expr}) ${op} ${joined}`);
    } else {
      const [first] = filter.values;
      if (first === undefined) {
        throw new InvalidFilterValueError(
          spec.id,
          `operator '${filter.operator}' expects a value`,
        );
      }
      params.push(first);
      const ref = `$${params.length}${cast}`;
      whereFragments.push(`(${spec.expr}) ${operatorSql(filter.operator, ref)}`);
    }
  }

  // The named-param rewrite map (filter id → bound ref of its first value).
  const namedParamIndex = new Map<string, number>();
  {
    // Walk the bound params in filter order (validateValueCount guarantees
    // the counts; params were pushed in exactly this order).
    let cursor = 0;
    for (const filter of query.filters) {
      const expected =
        filter.operator === "in"
          ? filter.values.length
          : valueCountFor(filter.operator);
      const start = cursor + 1;
      cursor += expected;
      if (!namedParamIndex.has(filter.filterId)) {
        namedParamIndex.set(filter.filterId, start);
      }
    }
  }

  // Joins: only the required ones, in registry order (deterministic SQL).
  const required = requiredJoins(
    dataset,
    query.dimensionIds,
    query.measureIds,
    [...seenFilterIds],
  );
  const joins = dataset.joins
    .filter((join) => required.has(join.id))
    .map((join) => join.sql);

  // SELECT list: dimensions first, then measures (the wire column order).
  const selectFragments: string[] = [];
  const columns: ResultColumn[] = [];
  for (const dimension of dimensions) {
    const expr = rewriteNamedTokens(dimension.expr, namedParamIndex);
    selectFragments.push(`${expr} AS d_${dimension.id}`);
    columns.push({
      id: dimension.id,
      kind: "dimension",
      label: dimension.label,
      dataType: dimension.dataType,
    });
  }
  for (const measure of measures) {
    const expr = rewriteNamedTokens(measure.expr, namedParamIndex);
    selectFragments.push(`${expr} AS m_${measure.id}`);
    columns.push({
      id: measure.id,
      kind: "measure",
      label: measure.label,
      // Measures aggregate over the wire as strings (the ADR-0009 money law)
      // or integers (counts) — never binary floats.
      dataType: measure.expr.includes("::int") ? "integer" : "text",
    });
  }

  const whereClauses = [...dataset.scopeConditions, ...whereFragments];
  const whereSql =
    whereClauses.length > 0 ? `\nWHERE ${whereClauses.join("\n  AND ")}` : "";

  const groupBySql =
    dimensions.length > 0
      ? `\nGROUP BY ${dimensions.map((d) => `d_${d.id}`).join(", ")}`
      : "";

  let orderSql = "";
  if (query.orderBy !== undefined && query.orderBy.length > 0) {
    const orderFragments = query.orderBy.map((order) => {
      const isDimension = dimensions.some((d) => d.id === order.fieldId);
      const isMeasure = measures.some((m) => m.id === order.fieldId);
      if (!isDimension && !isMeasure) {
        throw new UnknownOrderFieldError(order.fieldId);
      }
      const prefix = isDimension ? "d_" : "m_";
      return `${prefix}${order.fieldId} ${order.direction.toUpperCase()}`;
    });
    orderSql = `\nORDER BY ${orderFragments.join(", ")}`;
  } else if (dimensions.length > 0) {
    // Deterministic default: the first dimension ascending.
    const [firstDimension] = dimensions;
    if (firstDimension !== undefined) {
      orderSql = `\nORDER BY d_${firstDimension.id} ASC`;
    }
  }

  params.push(query.limit);
  const limitRef = `$${params.length}`;

  const sql = [
    `SELECT ${selectFragments.join(",\n  ")}`,
    dataset.baseFrom,
    joins.length > 0 ? joins.join("\n") : "",
    whereSql,
    groupBySql,
    orderSql,
    `\nLIMIT ${limitRef}`,
  ]
    .filter((part) => part !== "")
    .join("\n");

  return { sql, params, columns, dataset };
}

function assertUnique(ids: readonly string[], kind: "dimension" | "measure"): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      throw new DomainError(
        "analytics/duplicate-pick",
        `Duplicate ${kind} pick: '${id}'.`,
      );
    }
    seen.add(id);
  }
}
