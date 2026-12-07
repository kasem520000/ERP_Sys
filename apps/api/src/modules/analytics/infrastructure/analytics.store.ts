import { sql, type SQL } from "drizzle-orm";

import { getDb } from "../../../infra/db/client";
import type { TenantDb } from "../../../infra/db/tenant-context";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-057 (W-118 — T-03, CR-27; migrations 0176–0177): the analytics
 * infrastructure store — the report-builder definitions register + the
 * builder runs' ledger rows (`report_runs`, report_key = `builder:{id}` —
 * the SAME lifecycle ledger the 146 code contracts ride, NEVER a new
 * table). Plain exported functions on the ambient tenant transaction — the
 * established store pattern (RLS + explicit tenant_id double-enforced).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("analytics access requires an ambient tenant scope");
  }
  return context.tx;
}

/**
 * Compose a drizzle parameterized statement from assembled SQL ($1…$n) +
 * values — every VALUE rides a bound parameter through drizzle's own
 * parameterization (the raw-SQL ban's own spine: the assembled text comes
 * from the whitelists, the values never touch the text).
 */
export function parameterizedSql(text: string, params: readonly unknown[]): SQL {
  const parts: SQL[] = [];
  for (const chunk of text.split(/(\$\d+)/)) {
    const match = /^\$(\d+)$/.exec(chunk);
    if (match !== null) {
      const value = params[Number(match[1]) - 1];
      parts.push(sql`${value}`);
    } else if (chunk.length > 0) {
      parts.push(sql.raw(chunk));
    }
  }
  return sql.join(parts, sql.raw(""));
}

export interface ReportDefinitionRow {
  id: string;
  definitionNo: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  picks: Record<string, unknown>;
  paramDefaults: Record<string, unknown>;
  chartType: string;
  annotations: unknown[];
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface DefinitionRowShape {
  id: string;
  definition_no: string;
  name: string;
  name_ar: string | null;
  dataset_id: string;
  picks: Record<string, unknown>;
  param_defaults: Record<string, unknown>;
  chart_type: string;
  annotations: unknown[];
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

const DEFINITION_COLUMNS = sql`id, definition_no, name, name_ar, dataset_id, picks,
  param_defaults, chart_type, annotations, created_by, updated_by, created_at,
  updated_at, version`;

function toDefinitionRow(row: DefinitionRowShape): ReportDefinitionRow {
  return {
    id: row.id,
    definitionNo: row.definition_no,
    name: row.name,
    nameAr: row.name_ar,
    datasetId: row.dataset_id,
    picks: row.picks,
    paramDefaults: row.param_defaults,
    chartType: row.chart_type,
    annotations: row.annotations,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

export async function insertDefinition(input: {
  id: string;
  definitionNo: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  picks: Record<string, unknown>;
  paramDefaults: Record<string, unknown>;
  chartType: string;
  createdBy: string | null;
}): Promise<ReportDefinitionRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO report_definitions
      (id, tenant_id, definition_no, name, name_ar, dataset_id, picks,
       param_defaults, chart_type, created_by, updated_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.definitionNo},
            ${input.name}, ${input.nameAr}, ${input.datasetId},
            ${JSON.stringify(input.picks)}::jsonb,
            ${JSON.stringify(input.paramDefaults)}::jsonb,
            ${input.chartType}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${DEFINITION_COLUMNS}
  `);
  const row = rows.rows[0] as unknown as DefinitionRowShape;
  return toDefinitionRow(row);
}

export async function findDefinitionById(
  id: string,
): Promise<ReportDefinitionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DEFINITION_COLUMNS} FROM report_definitions
    WHERE id = ${id}
  `);
  const row = rows.rows[0] as unknown as DefinitionRowShape | undefined;
  return row === undefined ? undefined : toDefinitionRow(row);
}

export async function listDefinitions(input: {
  datasetId?: string;
  limit: number;
}): Promise<ReportDefinitionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DEFINITION_COLUMNS} FROM report_definitions
    WHERE (${input.datasetId ?? null}::text IS NULL OR dataset_id = ${input.datasetId ?? null})
    ORDER BY created_at DESC, id
    LIMIT ${input.limit}
  `);
  return (rows.rows as unknown as DefinitionRowShape[]).map(toDefinitionRow);
}

export async function updateDefinition(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    picks?: Record<string, unknown>;
    paramDefaults?: Record<string, unknown>;
    chartType?: string;
    annotations?: unknown[];
    actorId: string | null;
  },
): Promise<ReportDefinitionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE report_definitions SET
      name = COALESCE(${patch.name ?? null}, name),
      name_ar = COALESCE(${patch.nameAr ?? null}, name_ar),
      picks = COALESCE(${patch.picks === undefined ? null : JSON.stringify(patch.picks)}::jsonb, picks),
      param_defaults = COALESCE(${patch.paramDefaults === undefined ? null : JSON.stringify(patch.paramDefaults)}::jsonb, param_defaults),
      chart_type = COALESCE(${patch.chartType ?? null}, chart_type),
      annotations = COALESCE(${patch.annotations === undefined ? null : JSON.stringify(patch.annotations)}::jsonb, annotations),
      updated_by = ${patch.actorId},
      updated_at = now(),
      version = version + 1
    WHERE id = ${id}
    RETURNING ${DEFINITION_COLUMNS}
  `);
  const row = rows.rows[0] as unknown as DefinitionRowShape | undefined;
  return row === undefined ? undefined : toDefinitionRow(row);
}

export async function deleteDefinition(id: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    DELETE FROM report_definitions WHERE id = ${id} RETURNING id
  `);
  return rows.rows.length > 0;
}

/** The builder run row (report_runs with report_key = 'builder:{id}'). */
export interface BuilderRunRow {
  id: string;
  reportKey: string;
  status: string;
  stage: string | null;
  requestedBy: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  errorCode: string | null;
  result: Record<string, unknown> | null;
  scheduleId: string | null;
  delivery: Record<string, unknown> | null;
  createdAt: string;
}

interface RunRowShape {
  id: string;
  report_key: string;
  status: string;
  stage: string | null;
  requested_by: string | null;
  started_at: string | null;
  finished_at: string | null;
  duration_ms: number | null;
  error_code: string | null;
  result: Record<string, unknown> | null;
  schedule_id: string | null;
  delivery: Record<string, unknown> | null;
  created_at: string;
}

const BUILDER_RUN_COLUMNS = sql`id, report_key, status, stage, requested_by,
  started_at, finished_at, duration_ms, error_code, result, schedule_id,
  delivery, created_at`;

function toRunRow(row: RunRowShape): BuilderRunRow {
  return {
    id: row.id,
    reportKey: row.report_key,
    status: row.status,
    stage: row.stage,
    requestedBy: row.requested_by,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationMs: row.duration_ms,
    errorCode: row.error_code,
    result: row.result,
    scheduleId: row.schedule_id,
    delivery: row.delivery,
    createdAt: row.created_at,
  };
}

export async function insertBuilderRun(input: {
  id: string;
  reportKey: string;
  params: Record<string, unknown>;
  paramsHash: string;
  requestedBy: string | null;
  scheduleId: string | null;
}): Promise<BuilderRunRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO report_runs
      (id, tenant_id, report_key, contract_version, params, params_hash,
       execution_class, status, stage, requested_by, schedule_id, started_at)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.reportKey}, 1,
            ${JSON.stringify(input.params)}::jsonb, ${input.paramsHash}, 'inline', 'RUNNING',
            'querying', ${input.requestedBy}, ${input.scheduleId}, now())
    RETURNING ${BUILDER_RUN_COLUMNS}
  `);
  return toRunRow(rows.rows[0] as unknown as RunRowShape);
}

/**
 * THE OWN-TRANSACTION DISCIPLINE (the bank-feeds 0168 law, carried): the
 * run row commits in its OWN transaction BEFORE the execution starts, and
 * the terminal transitions (SUCCEEDED/FAILED) commit in their OWN
 * transactions AFTER it — the honest failure record SURVIVES the caller's
 * rollback (the F-7 evidence ledger's own law).
 */
export async function insertBuilderRunIsolated(input: {
  tenantId: string;
  id: string;
  reportKey: string;
  params: Record<string, unknown>;
  paramsHash: string;
  requestedBy: string | null;
  scheduleId: string | null;
}): Promise<BuilderRunRow> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('erp.tenant_id', ${input.tenantId}, true)`,
    );
    const rows = await tx.execute(sql`
      INSERT INTO report_runs
        (id, tenant_id, report_key, contract_version, params, params_hash,
         execution_class, status, stage, requested_by, schedule_id, started_at)
      VALUES (${input.id}, erp.current_tenant_id(), ${input.reportKey}, 1,
              ${JSON.stringify(input.params)}::jsonb, ${input.paramsHash}, 'inline', 'RUNNING',
              'querying', ${input.requestedBy}, ${input.scheduleId}, now())
      RETURNING ${BUILDER_RUN_COLUMNS}
    `);
    return toRunRow(rows.rows[0] as unknown as RunRowShape);
  });
}

export async function failBuilderRunIsolated(input: {
  tenantId: string;
  id: string;
  errorCode: string;
  errorDetail: Record<string, unknown>;
}): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('erp.tenant_id', ${input.tenantId}, true)`,
    );
    await tx.execute(sql`
      UPDATE report_runs SET
        status = 'FAILED',
        stage = 'failed',
        finished_at = now(),
        error_code = ${input.errorCode},
        error_detail = ${JSON.stringify(input.errorDetail)}::jsonb
      WHERE id = ${input.id} AND status IN ('QUEUED', 'RUNNING')
    `);
  });
}

export async function completeBuilderRunIsolated(input: {
  tenantId: string;
  id: string;
  result: Record<string, unknown>;
  durationMs: number;
}): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('erp.tenant_id', ${input.tenantId}, true)`,
    );
    await tx.execute(sql`
      UPDATE report_runs SET
        status = 'SUCCEEDED',
        stage = 'done',
        finished_at = now(),
        duration_ms = ${input.durationMs},
        result = ${JSON.stringify(input.result)}::jsonb
      WHERE id = ${input.id} AND status IN ('QUEUED', 'RUNNING')
    `);
  });
}

export async function listBuilderRuns(input: {
  definitionId: string;
  limit: number;
}): Promise<BuilderRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${BUILDER_RUN_COLUMNS} FROM report_runs
    WHERE report_key = ${"builder:" + input.definitionId}
    ORDER BY created_at DESC, id
    LIMIT ${input.limit}
  `);
  return (rows.rows as unknown as RunRowShape[]).map(toRunRow);
}

export async function findBuilderRunById(
  id: string,
): Promise<BuilderRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${BUILDER_RUN_COLUMNS} FROM report_runs WHERE id = ${id}
  `);
  const row = rows.rows[0] as unknown as RunRowShape | undefined;
  return row === undefined ? undefined : toRunRow(row);
}

/**
 * Store the delivery record on a scheduled run (0177's delivery jsonb — the
 * F-7 closure's evidence ledger: the artifact + the per-recipient dispatch).
 */
export async function storeRunDelivery(
  runId: string,
  delivery: Record<string, unknown>,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE report_runs SET delivery = ${JSON.stringify(delivery)}::jsonb
    WHERE id = ${runId}
  `);
}

/** The direct query surface: EXPLAIN + execute on the ambient connection. */
export async function explainQuery(
  query: string,
  params: readonly unknown[],
): Promise<number> {
  const rows = await tenantTx().execute(
    sql`EXPLAIN (FORMAT JSON) ${parameterizedSql(query, params)}`,
  );
  // pg's EXPLAIN (FORMAT JSON) returns one row under the "QUERY PLAN"
  // column (with the space) — the plan array's head carries Total Cost.
  const row = rows.rows[0] as unknown as Record<string, unknown>;
  const plan = (row["QUERY PLAN"] ?? row.QUERY_PLAN) as [
    { Plan: { "Total Cost": number } },
  ];
  return plan[0]!.Plan["Total Cost"];
}

export interface QueryResultRow {
  [column: string]: string | number | boolean | null;
}

export async function executeQuery(
  query: string,
  params: readonly unknown[],
  statementTimeoutMs: number,
): Promise<QueryResultRow[]> {
  const db = tenantTx();
  // The budget's timeout (an integer from the code-level registry by
  // construction — never user input, never a float) rides the
  // transaction-local statement_timeout.
  await db.execute(
    sql.raw(`SET LOCAL statement_timeout = ${statementTimeoutMs}`),
  );
  const rows = await db.execute(parameterizedSql(query, params));
  return rows.rows as unknown as QueryResultRow[];
}
