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
    ON CONFLICT (tenant_id, report_key, params_hash) DO UPDATE SET
      id = EXCLUDED.id,
      execution_class = EXCLUDED.execution_class,
      status = EXCLUDED.status,
      stage = EXCLUDED.stage,
      requested_by = EXCLUDED.requested_by,
      schedule_id = EXCLUDED.schedule_id,
      started_at = EXCLUDED.started_at,
      finished_at = NULL,
      duration_ms = NULL,
      error_code = NULL,
      error_detail = NULL,
      result = NULL,
      delivery = NULL,
      created_at = now()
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
 *
 * PHASE-057 (W-120 — T-05; the 0020 upsertRun precedent, self-caught RED
 * by the schedule-delivery DB spec): INSERT-OR-TAKE-OVER — unique (tenant,
 * report_key, params_hash) means a re-run REPLACES its own record
 * (idempotent — artifacts never duplicate; the 0020 comment verbatim).
 * A scheduled delivery re-fires the SAME definition with the SAME frozen
 * parameters on every cron tick — the take-over is the platform's own
 * law for that shape, never a duplicate row per fire. The take-over
 * re-links schedule_id to the firing schedule and clears the prior
 * fire's delivery record (the new fire's evidence replaces it).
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
      ON CONFLICT (tenant_id, report_key, params_hash) DO UPDATE SET
        id = EXCLUDED.id,
        execution_class = EXCLUDED.execution_class,
        status = EXCLUDED.status,
        stage = EXCLUDED.stage,
        requested_by = EXCLUDED.requested_by,
        schedule_id = EXCLUDED.schedule_id,
        started_at = EXCLUDED.started_at,
        finished_at = NULL,
        duration_ms = NULL,
        error_code = NULL,
        error_detail = NULL,
        result = NULL,
        delivery = NULL,
        created_at = now()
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

// ---------------------------------------------------------------------------
// PHASE-057 (W-119 — T-04, CR-27; migration 0178): the KPI engine's store —
// the definitions register + the materialized snapshots (the recompute
// REPLACES the period's snapshot through the uq (tenant, kpi, period_start)
// — nothing accumulates).
// ---------------------------------------------------------------------------

export interface KpiDefinitionRow {
  id: string;
  kpiNo: string;
  key: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  measureId: string;
  filters: Record<string, unknown>;
  windowFromFilter: string | null;
  windowToFilter: string | null;
  targetValue: string | null;
  direction: string;
  periodGrain: string;
  active: boolean;
  createdBy: string | null;
  createdAt: string;
}

interface KpiDefinitionShape {
  id: string;
  kpi_no: string;
  key: string;
  name: string;
  name_ar: string | null;
  dataset_id: string;
  measure_id: string;
  filters: Record<string, unknown>;
  window_from_filter: string | null;
  window_to_filter: string | null;
  target_value: string | null;
  direction: string;
  period_grain: string;
  active: boolean;
  created_by: string | null;
  created_at: string;
}

const KPI_COLUMNS = sql`id, kpi_no, key, name, name_ar, dataset_id, measure_id,
  filters, window_from_filter, window_to_filter, target_value, direction,
  period_grain, active, created_by, created_at`;

function toKpiRow(row: KpiDefinitionShape): KpiDefinitionRow {
  return {
    id: row.id,
    kpiNo: row.kpi_no,
    key: row.key,
    name: row.name,
    nameAr: row.name_ar,
    datasetId: row.dataset_id,
    measureId: row.measure_id,
    filters: row.filters,
    windowFromFilter: row.window_from_filter,
    windowToFilter: row.window_to_filter,
    targetValue: row.target_value,
    direction: row.direction,
    periodGrain: row.period_grain,
    active: row.active,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function insertKpiDefinition(input: {
  id: string;
  kpiNo: string;
  key: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  measureId: string;
  filters: Record<string, unknown>;
  windowFromFilter: string | null;
  windowToFilter: string | null;
  targetValue: string | null;
  direction: string;
  periodGrain: string;
  active: boolean;
  createdBy: string | null;
}): Promise<KpiDefinitionRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO kpi_definitions
      (id, tenant_id, kpi_no, key, name, name_ar, dataset_id, measure_id,
       filters, window_from_filter, window_to_filter, target_value,
       direction, period_grain, active, created_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.kpiNo}, ${input.key},
            ${input.name}, ${input.nameAr}, ${input.datasetId}, ${input.measureId},
            ${JSON.stringify(input.filters)}::jsonb, ${input.windowFromFilter},
            ${input.windowToFilter}, ${input.targetValue}, ${input.direction},
            ${input.periodGrain}, ${input.active}, ${input.createdBy})
    RETURNING ${KPI_COLUMNS}
  `);
  return toKpiRow(rows.rows[0] as unknown as KpiDefinitionShape);
}

export async function listKpiDefinitions(input: {
  limit: number;
  activeOnly?: boolean;
}): Promise<KpiDefinitionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${KPI_COLUMNS} FROM kpi_definitions
    WHERE (${input.activeOnly === true}::boolean IS FALSE OR active)
    ORDER BY created_at, id
    LIMIT ${input.limit}
  `);
  return (rows.rows as unknown as KpiDefinitionShape[]).map(toKpiRow);
}

export async function findKpiById(id: string): Promise<KpiDefinitionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${KPI_COLUMNS} FROM kpi_definitions WHERE id = ${id}
  `);
  const row = rows.rows[0] as unknown as KpiDefinitionShape | undefined;
  return row === undefined ? undefined : toKpiRow(row);
}

export async function updateKpiDefinition(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    filters?: Record<string, unknown>;
    windowFromFilter?: string | null;
    windowToFilter?: string | null;
    targetValue?: string | null;
    direction?: string;
    periodGrain?: string;
    active?: boolean;
    actorId: string | null;
  },
): Promise<KpiDefinitionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE kpi_definitions SET
      name = COALESCE(${patch.name ?? null}, name),
      name_ar = COALESCE(${patch.nameAr ?? null}, name_ar),
      filters = COALESCE(${patch.filters === undefined ? null : JSON.stringify(patch.filters)}::jsonb, filters),
      window_from_filter = COALESCE(${patch.windowFromFilter ?? null}, window_from_filter),
      window_to_filter = COALESCE(${patch.windowToFilter ?? null}, window_to_filter),
      target_value = COALESCE(${patch.targetValue ?? null}, target_value),
      direction = COALESCE(${patch.direction ?? null}, direction),
      period_grain = COALESCE(${patch.periodGrain ?? null}, period_grain),
      active = COALESCE(${patch.active ?? null}, active),
      updated_by = ${patch.actorId},
      updated_at = now(),
      version = version + 1
    WHERE id = ${id}
    RETURNING ${KPI_COLUMNS}
  `);
  const row = rows.rows[0] as unknown as KpiDefinitionShape | undefined;
  return row === undefined ? undefined : toKpiRow(row);
}

export async function deleteKpiDefinition(id: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    DELETE FROM kpi_definitions WHERE id = ${id} RETURNING id
  `);
  return rows.rows.length > 0;
}

export interface KpiSnapshotRow {
  id: string;
  kpiId: string;
  periodStart: string;
  periodEnd: string;
  value: string | null;
  targetValue: string | null;
  status: string;
  errorDetail: string | null;
  computedAt: string;
}

interface KpiSnapshotShape {
  id: string;
  kpi_id: string;
  period_start: string;
  period_end: string;
  value: string | null;
  target_value: string | null;
  status: string;
  error_detail: string | null;
  computed_at: string;
}

const KPI_SNAPSHOT_COLUMNS = sql`id, kpi_id, period_start, period_end, value,
  target_value, status, error_detail, computed_at`;

function toSnapshotRow(row: KpiSnapshotShape): KpiSnapshotRow {
  return {
    id: row.id,
    kpiId: row.kpi_id,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    value: row.value,
    targetValue: row.target_value,
    status: row.status,
    errorDetail: row.error_detail,
    computedAt: row.computed_at,
  };
}

export async function upsertKpiSnapshot(input: {
  id: string;
  kpiId: string;
  periodStart: string;
  periodEnd: string;
  value: string | null;
  targetValue: string | null;
  status: string;
  errorDetail: string | null;
}): Promise<KpiSnapshotRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO kpi_snapshots
      (id, tenant_id, kpi_id, period_start, period_end, value, target_value,
       status, error_detail, computed_at)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.kpiId},
            ${input.periodStart}, ${input.periodEnd}, ${input.value},
            ${input.targetValue}, ${input.status}, ${input.errorDetail}, now())
    ON CONFLICT (tenant_id, kpi_id, period_start) DO UPDATE SET
      id = EXCLUDED.id,
      period_end = EXCLUDED.period_end,
      value = EXCLUDED.value,
      target_value = EXCLUDED.target_value,
      status = EXCLUDED.status,
      error_detail = EXCLUDED.error_detail,
      computed_at = EXCLUDED.computed_at,
      updated_at = now(),
      version = kpi_snapshots.version + 1
    RETURNING ${KPI_SNAPSHOT_COLUMNS}
  `);
  return toSnapshotRow(rows.rows[0] as unknown as KpiSnapshotShape);
}

export async function listKpiSnapshots(
  kpiId: string,
  limit: number,
): Promise<KpiSnapshotRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${KPI_SNAPSHOT_COLUMNS} FROM kpi_snapshots
    WHERE kpi_id = ${kpiId}
    ORDER BY period_start ASC
    LIMIT ${limit}
  `);
  return (rows.rows as unknown as KpiSnapshotShape[]).map(toSnapshotRow);
}

// ---------------------------------------------------------------------------
// PHASE-057 (W-120 — T-05, CR-27; migration 0177): the scheduled-delivery
// store — the schedules register (the SC- numbering rides the service) +
// the FOR UPDATE SKIP LOCKED claim (the due axis advanced AT the claim —
// a second worker never double-fires a schedule) + the honest own-
// transaction marks (the bank-feeds 0168 law: the last-status record and
// the run's delivery ledger SURVIVE the caller's rollback — the F-7
// closure's evidence is committed, never swept away with the batch).
// ---------------------------------------------------------------------------

export interface ScheduleRow {
  id: string;
  scheduleNo: string;
  name: string;
  nameAr: string | null;
  definitionId: string;
  cronExpr: string;
  timezone: string;
  channels: string[];
  emailBodyUrl: boolean;
  whatsappBodyUrl: boolean;
  recipients: unknown[];
  paramSnapshot: Record<string, unknown>;
  format: string;
  locale: string;
  active: boolean;
  nextRunAt: string;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface ScheduleRowShape {
  id: string;
  schedule_no: string;
  name: string;
  name_ar: string | null;
  definition_id: string;
  cron_expr: string;
  timezone: string;
  channels: string[];
  email_body_url: boolean;
  whatsapp_body_url: boolean;
  recipients: unknown[];
  param_snapshot: Record<string, unknown>;
  format: string;
  locale: string;
  active: boolean;
  next_run_at: string;
  last_run_at: string | null;
  last_status: string | null;
  last_error: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

const SCHEDULE_COLUMNS = sql`id, schedule_no, name, name_ar, definition_id,
  cron_expr, timezone, channels, email_body_url, whatsapp_body_url, recipients,
  param_snapshot, format, locale, active, next_run_at, last_run_at, last_status,
  last_error, created_by, created_at, updated_at, version`;

function toScheduleRow(row: ScheduleRowShape): ScheduleRow {
  return {
    id: row.id,
    scheduleNo: row.schedule_no,
    name: row.name,
    nameAr: row.name_ar,
    definitionId: row.definition_id,
    cronExpr: row.cron_expr,
    timezone: row.timezone,
    channels: row.channels,
    emailBodyUrl: row.email_body_url,
    whatsappBodyUrl: row.whatsapp_body_url,
    recipients: row.recipients,
    paramSnapshot: row.param_snapshot,
    format: row.format,
    locale: row.locale,
    active: row.active,
    nextRunAt: row.next_run_at,
    lastRunAt: row.last_run_at,
    lastStatus: row.last_status,
    lastError: row.last_error,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

export async function insertSchedule(input: {
  id: string;
  scheduleNo: string;
  name: string;
  nameAr: string | null;
  definitionId: string;
  cronExpr: string;
  timezone: string;
  channels: string[];
  emailBodyUrl: boolean;
  whatsappBodyUrl: boolean;
  recipients: unknown[];
  paramSnapshot: Record<string, unknown>;
  format: string;
  locale: string;
  active: boolean;
  nextRunAt: string;
  createdBy: string | null;
}): Promise<ScheduleRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO report_schedules
      (id, tenant_id, schedule_no, name, name_ar, definition_id, cron_expr,
       timezone, channels, email_body_url, whatsapp_body_url, recipients,
       param_snapshot, format, locale, active, next_run_at, created_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.scheduleNo},
            ${input.name}, ${input.nameAr}, ${input.definitionId}, ${input.cronExpr},
            ${input.timezone}, ${sql.raw(`ARRAY[${input.channels.map((c) => `'${c.replace(/'/g, "''")}'`).join(",")}]::text[]`)},
            ${input.emailBodyUrl}, ${input.whatsappBodyUrl},
            ${JSON.stringify(input.recipients)}::jsonb,
            ${JSON.stringify(input.paramSnapshot)}::jsonb,
            ${input.format}, ${input.locale}, ${input.active}, ${input.nextRunAt},
            ${input.createdBy})
    RETURNING ${SCHEDULE_COLUMNS}
  `);
  return toScheduleRow(rows.rows[0] as unknown as ScheduleRowShape);
}

export async function findScheduleById(
  id: string,
): Promise<ScheduleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCHEDULE_COLUMNS} FROM report_schedules WHERE id = ${id}
  `);
  const row = rows.rows[0] as unknown as ScheduleRowShape | undefined;
  return row === undefined ? undefined : toScheduleRow(row);
}

export async function listSchedules(input: {
  definitionId?: string;
  limit: number;
}): Promise<ScheduleRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCHEDULE_COLUMNS} FROM report_schedules
    WHERE (${input.definitionId ?? null}::text IS NULL OR definition_id = ${input.definitionId ?? null})
    ORDER BY created_at DESC, id
    LIMIT ${input.limit}
  `);
  return (rows.rows as unknown as ScheduleRowShape[]).map(toScheduleRow);
}

export async function updateSchedule(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    cronExpr?: string;
    timezone?: string;
    channels?: string[];
    emailBodyUrl?: boolean;
    whatsappBodyUrl?: boolean;
    recipients?: unknown[];
    paramSnapshot?: Record<string, unknown>;
    format?: string;
    locale?: string;
    active?: boolean;
    nextRunAt?: string;
    actorId: string | null;
  },
): Promise<ScheduleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE report_schedules SET
      name = COALESCE(${patch.name ?? null}, name),
      name_ar = COALESCE(${patch.nameAr ?? null}, name_ar),
      cron_expr = COALESCE(${patch.cronExpr ?? null}, cron_expr),
      timezone = COALESCE(${patch.timezone ?? null}, timezone),
      channels = COALESCE(${patch.channels === undefined
        ? null
        : sql.raw(`ARRAY[${patch.channels.map((c) => `'${c.replace(/'/g, "''")}'`).join(",")}]::text[]`)}, channels),
      email_body_url = COALESCE(${patch.emailBodyUrl ?? null}, email_body_url),
      whatsapp_body_url = COALESCE(${patch.whatsappBodyUrl ?? null}, whatsapp_body_url),
      recipients = COALESCE(${patch.recipients === undefined ? null : JSON.stringify(patch.recipients)}::jsonb, recipients),
      param_snapshot = COALESCE(${patch.paramSnapshot === undefined ? null : JSON.stringify(patch.paramSnapshot)}::jsonb, param_snapshot),
      format = COALESCE(${patch.format ?? null}, format),
      locale = COALESCE(${patch.locale ?? null}, locale),
      active = COALESCE(${patch.active ?? null}, active),
      next_run_at = COALESCE(${patch.nextRunAt ?? null}, next_run_at),
      updated_by = ${patch.actorId},
      updated_at = now(),
      version = version + 1
    WHERE id = ${id}
    RETURNING ${SCHEDULE_COLUMNS}
  `);
  const row = rows.rows[0] as unknown as ScheduleRowShape | undefined;
  return row === undefined ? undefined : toScheduleRow(row);
}

export async function deleteSchedule(id: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    DELETE FROM report_schedules WHERE id = ${id} RETURNING id
  `);
  return rows.rows.length > 0;
}

/**
 * THE CLAIM (the D-06 law, the outbox sweep's own shape): in its OWN
 * transaction, select the due schedules FOR UPDATE SKIP LOCKED and advance
 * each next_run_at to its NEXT occurrence (the caller's pure computation —
 * the service owns cron-parser). The claim commits BEFORE any work runs —
 * a second worker never double-fires a claimed schedule; a crash after the
 * claim is the documented at-least-once tradeoff (the run ledger's honest
 * row — if the work started — is the evidence).
 */
export async function claimDueSchedules(input: {
  tenantId: string;
  limit: number;
  now: Date;
  nextRunOf: (row: ScheduleRow) => string;
}): Promise<ScheduleRow[]> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('erp.tenant_id', ${input.tenantId}, true)`,
    );
    const due = await tx.execute(sql`
      SELECT ${SCHEDULE_COLUMNS} FROM report_schedules
      WHERE active AND next_run_at <= ${input.now.toISOString()}
      ORDER BY next_run_at, id
      LIMIT ${input.limit}
      FOR UPDATE SKIP LOCKED
    `);
    const rows = (due.rows as unknown as ScheduleRowShape[]).map(toScheduleRow);
    for (const row of rows) {
      await tx.execute(sql`
        UPDATE report_schedules SET next_run_at = ${input.nextRunOf(row)}::timestamptz
        WHERE id = ${row.id}
      `);
    }
    return rows;
  });
}

/**
 * The honest last-status record (the bank-feeds law): last_run_at +
 * last_status + last_error commit in their OWN transaction — the honest
 * failure record SURVIVES the caller's rollback.
 */
export async function markScheduleRunIsolated(input: {
  tenantId: string;
  scheduleId: string;
  status: "OK" | "FAILED" | "SKIPPED";
  error?: string | null;
}): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('erp.tenant_id', ${input.tenantId}, true)`,
    );
    await tx.execute(sql`
      UPDATE report_schedules SET
        last_run_at = now(),
        last_status = ${input.status},
        last_error = ${input.error ?? null},
        updated_at = now(),
        version = version + 1
      WHERE id = ${input.scheduleId}
    `);
  });
}

/**
 * The delivery record on the scheduled run (0177's delivery jsonb — the
 * F-7 closure's evidence ledger: the artifact + the per-recipient
 * dispatch) — committed in its OWN transaction so the evidence SURVIVES the
 * caller's rollback.
 */
export async function storeRunDeliveryIsolated(input: {
  tenantId: string;
  runId: string;
  delivery: Record<string, unknown>;
}): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('erp.tenant_id', ${input.tenantId}, true)`,
    );
    await tx.execute(sql`
      UPDATE report_runs SET delivery = ${JSON.stringify(input.delivery)}::jsonb
      WHERE id = ${input.runId}
    `);
  });
}

// ---------------------------------------------------------------------------
// PHASE-057 (W-121 — T-06, CR-27; migration 0177): the report-alerts store —
// the threshold-breach register (the RA- numbering rides the service) + the
// honest fire record (last_fired_at + last_value written ON FIRE ONLY —
// never a fabricated heartbeat) in its OWN transaction (the bank-feeds law,
// carried from the schedules register).
// ---------------------------------------------------------------------------

export interface ReportAlertRow {
  id: string;
  alertNo: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  measureId: string;
  filters: Record<string, unknown>;
  operator: string;
  threshold: string;
  channels: string[];
  recipients: unknown[];
  dedupeWindowMinutes: number;
  active: boolean;
  lastFiredAt: string | null;
  lastValue: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface ReportAlertShape {
  id: string;
  alert_no: string;
  name: string;
  name_ar: string | null;
  dataset_id: string;
  measure_id: string;
  filters: Record<string, unknown>;
  operator: string;
  threshold: string;
  channels: string[];
  recipients: unknown[];
  dedupe_window_minutes: number;
  active: boolean;
  last_fired_at: string | null;
  last_value: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

const ALERT_COLUMNS = sql`id, alert_no, name, name_ar, dataset_id, measure_id,
  filters, operator, threshold, channels, recipients, dedupe_window_minutes,
  active, last_fired_at, last_value, created_by, created_at, updated_at,
  version`;

function toReportAlertRow(row: ReportAlertShape): ReportAlertRow {
  return {
    id: row.id,
    alertNo: row.alert_no,
    name: row.name,
    nameAr: row.name_ar,
    datasetId: row.dataset_id,
    measureId: row.measure_id,
    filters: row.filters,
    operator: row.operator,
    threshold: row.threshold,
    channels: row.channels,
    recipients: row.recipients,
    dedupeWindowMinutes: row.dedupe_window_minutes,
    active: row.active,
    lastFiredAt: row.last_fired_at,
    lastValue: row.last_value,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

export async function insertReportAlert(input: {
  id: string;
  alertNo: string;
  name: string;
  nameAr: string | null;
  datasetId: string;
  measureId: string;
  filters: Record<string, unknown>;
  operator: string;
  threshold: string;
  channels: string[];
  recipients: unknown[];
  dedupeWindowMinutes: number;
  active: boolean;
  createdBy: string | null;
}): Promise<ReportAlertRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO report_alerts
      (id, tenant_id, alert_no, name, name_ar, dataset_id, measure_id,
       filters, operator, threshold, channels, recipients,
       dedupe_window_minutes, active, created_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.alertNo},
            ${input.name}, ${input.nameAr}, ${input.datasetId}, ${input.measureId},
            ${JSON.stringify(input.filters)}::jsonb, ${input.operator},
            ${input.threshold}, ${sql.raw(`ARRAY[${input.channels.map((c) => `'${c.replace(/'/g, "''")}'`).join(",")}]::text[]`)},
            ${JSON.stringify(input.recipients)}::jsonb,
            ${input.dedupeWindowMinutes}, ${input.active}, ${input.createdBy})
    RETURNING ${ALERT_COLUMNS}
  `);
  return toReportAlertRow(rows.rows[0] as unknown as ReportAlertShape);
}

export async function findReportAlertById(
  id: string,
): Promise<ReportAlertRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ALERT_COLUMNS} FROM report_alerts WHERE id = ${id}
  `);
  const row = rows.rows[0] as unknown as ReportAlertShape | undefined;
  return row === undefined ? undefined : toReportAlertRow(row);
}

export async function listReportAlerts(input: {
  limit: number;
  activeOnly?: boolean;
}): Promise<ReportAlertRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ALERT_COLUMNS} FROM report_alerts
    WHERE (${input.activeOnly === true}::boolean IS FALSE OR active)
    ORDER BY created_at, id
    LIMIT ${input.limit}
  `);
  return (rows.rows as unknown as ReportAlertShape[]).map(toReportAlertRow);
}

export async function updateReportAlert(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    datasetId?: string;
    measureId?: string;
    filters?: Record<string, unknown>;
    operator?: string;
    threshold?: string;
    channels?: string[];
    recipients?: unknown[];
    dedupeWindowMinutes?: number;
    active?: boolean;
    actorId: string | null;
  },
): Promise<ReportAlertRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE report_alerts SET
      name = COALESCE(${patch.name ?? null}, name),
      name_ar = COALESCE(${patch.nameAr ?? null}, name_ar),
      dataset_id = COALESCE(${patch.datasetId ?? null}, dataset_id),
      measure_id = COALESCE(${patch.measureId ?? null}, measure_id),
      filters = COALESCE(${patch.filters === undefined ? null : JSON.stringify(patch.filters)}::jsonb, filters),
      operator = COALESCE(${patch.operator ?? null}, operator),
      threshold = COALESCE(${patch.threshold ?? null}, threshold),
      channels = COALESCE(${patch.channels === undefined
        ? null
        : sql.raw(`ARRAY[${patch.channels.map((c) => `'${c.replace(/'/g, "''")}'`).join(",")}]::text[]`)}, channels),
      recipients = COALESCE(${patch.recipients === undefined ? null : JSON.stringify(patch.recipients)}::jsonb, recipients),
      dedupe_window_minutes = COALESCE(${patch.dedupeWindowMinutes ?? null}, dedupe_window_minutes),
      active = COALESCE(${patch.active ?? null}, active),
      updated_by = ${patch.actorId},
      updated_at = now(),
      version = version + 1
    WHERE id = ${id}
    RETURNING ${ALERT_COLUMNS}
  `);
  const row = rows.rows[0] as unknown as ReportAlertShape | undefined;
  return row === undefined ? undefined : toReportAlertRow(row);
}

export async function deleteReportAlert(id: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    DELETE FROM report_alerts WHERE id = ${id} RETURNING id
  `);
  return rows.rows.length > 0;
}

/**
 * The honest fire record (ON FIRE ONLY — never a fabricated heartbeat):
 * last_fired_at + last_value commit in their OWN transaction, SURVIVING
 * the caller's rollback (the bank-feeds law).
 */
export async function markReportAlertFiredIsolated(input: {
  tenantId: string;
  alertId: string;
  value: string;
}): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('erp.tenant_id', ${input.tenantId}, true)`,
    );
    await tx.execute(sql`
      UPDATE report_alerts SET
        last_fired_at = now(),
        last_value = ${input.value},
        updated_at = now(),
        version = version + 1
      WHERE id = ${input.alertId}
    `);
  });
}

// ---------------------------------------------------------------------------
// PHASE-057 (W-124 — T-09, CR-27; migration 0176 §4): the self-service
// dashboards' store — the widget-grid layouts on the TWO owner axes the
// table's own CHECK floor declares (EXACTLY ONE of owner_user_id /
// owner_role_key; the resolution order is the service's own law: the
// user's own layout, else the role template's, else the empty grid). The
// upserts ride the per-tenant uniques — ONE layout per axis, the save is
// an idempotent replace with the version bump.
// ---------------------------------------------------------------------------

export interface DashboardLayoutRow {
  id: string;
  name: string;
  ownerUserId: string | null;
  ownerRoleKey: string | null;
  widgets: unknown[];
  isDefault: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface DashboardLayoutShape {
  id: string;
  name: string;
  owner_user_id: string | null;
  owner_role_key: string | null;
  widgets: unknown[];
  is_default: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

const DASHBOARD_COLUMNS = sql`id, name, owner_user_id, owner_role_key, widgets,
  is_default, created_by, updated_by, created_at, updated_at, version`;

function toDashboardRow(row: DashboardLayoutShape): DashboardLayoutRow {
  return {
    id: row.id,
    name: row.name,
    ownerUserId: row.owner_user_id,
    ownerRoleKey: row.owner_role_key,
    widgets: row.widgets,
    isDefault: row.is_default,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

export async function findUserDashboardLayout(
  userId: string,
): Promise<DashboardLayoutRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DASHBOARD_COLUMNS} FROM dashboard_layouts
    WHERE owner_user_id = ${userId}
  `);
  const row = rows.rows[0] as unknown as DashboardLayoutShape | undefined;
  return row === undefined ? undefined : toDashboardRow(row);
}

export async function findRoleDashboardLayout(
  roleKey: string,
): Promise<DashboardLayoutRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DASHBOARD_COLUMNS} FROM dashboard_layouts
    WHERE owner_role_key = ${roleKey}
  `);
  const row = rows.rows[0] as unknown as DashboardLayoutShape | undefined;
  return row === undefined ? undefined : toDashboardRow(row);
}

export async function upsertUserDashboardLayout(input: {
  id: string;
  userId: string;
  name: string;
  widgets: unknown[];
  actorId: string | null;
}): Promise<DashboardLayoutRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO dashboard_layouts
      (id, tenant_id, name, owner_user_id, widgets, created_by, updated_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.name}, ${input.userId},
            ${JSON.stringify(input.widgets)}::jsonb, ${input.actorId}, ${input.actorId})
    ON CONFLICT (tenant_id, owner_user_id) DO UPDATE SET
      name = EXCLUDED.name,
      widgets = EXCLUDED.widgets,
      updated_by = EXCLUDED.updated_by,
      updated_at = now(),
      version = dashboard_layouts.version + 1
    RETURNING ${DASHBOARD_COLUMNS}
  `);
  return toDashboardRow(rows.rows[0] as unknown as DashboardLayoutShape);
}

export async function deleteUserDashboardLayout(userId: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    DELETE FROM dashboard_layouts WHERE owner_user_id = ${userId} RETURNING id
  `);
  return rows.rows.length > 0;
}

export async function upsertRoleDashboardLayout(input: {
  id: string;
  roleKey: string;
  name: string;
  widgets: unknown[];
  actorId: string | null;
}): Promise<DashboardLayoutRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO dashboard_layouts
      (id, tenant_id, name, owner_role_key, widgets, created_by, updated_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.name}, ${input.roleKey},
            ${JSON.stringify(input.widgets)}::jsonb, ${input.actorId}, ${input.actorId})
    ON CONFLICT (tenant_id, owner_role_key) DO UPDATE SET
      name = EXCLUDED.name,
      widgets = EXCLUDED.widgets,
      updated_by = EXCLUDED.updated_by,
      updated_at = now(),
      version = dashboard_layouts.version + 1
    RETURNING ${DASHBOARD_COLUMNS}
  `);
  return toDashboardRow(rows.rows[0] as unknown as DashboardLayoutShape);
}

export async function deleteRoleDashboardLayout(roleKey: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    DELETE FROM dashboard_layouts WHERE owner_role_key = ${roleKey} RETURNING id
  `);
  return rows.rows.length > 0;
}

// ---------------------------------------------------------------------------
// PHASE-057 (W-126 — T-11, CR-27; the 0176 §3 register): the report-share
// rows — the scoped, expiring, read-only share tokens (the token stored
// ONLY as its SHA-256 hash, the plaintext shown ONCE at issuance — the
// 055/056 sealed-token law). NO DELETE (a share is an access artifact —
// the revoke is the honest terminal, never a row loss).
// ---------------------------------------------------------------------------

export interface ReportShareRow {
  id: string;
  shareNo: string;
  definitionId: string;
  tokenHash: string;
  params: Record<string, unknown>;
  locale: string;
  expiresAt: string;
  revokedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface ReportShareShape {
  id: string;
  share_no: string;
  definition_id: string;
  token_hash: string;
  params: Record<string, unknown>;
  locale: string;
  expires_at: string;
  revoked_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

const SHARE_COLUMNS = sql`id, share_no, definition_id, token_hash, params, locale,
  expires_at, revoked_at, created_by, created_at, updated_at, version`;

function toShareRow(row: ReportShareShape): ReportShareRow {
  return {
    id: row.id,
    shareNo: row.share_no,
    definitionId: row.definition_id,
    tokenHash: row.token_hash,
    params: row.params,
    locale: row.locale,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

export async function insertShare(input: {
  id: string;
  shareNo: string;
  definitionId: string;
  tokenHash: string;
  params: Record<string, unknown>;
  locale: string;
  expiresAt: Date;
  createdBy: string | null;
}): Promise<ReportShareRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO report_shares
      (id, tenant_id, share_no, definition_id, token_hash, params, locale,
       expires_at, created_by)
    VALUES (${input.id}, (SELECT erp.current_tenant_id()), ${input.shareNo},
            ${input.definitionId}, ${input.tokenHash},
            ${JSON.stringify(input.params)}::jsonb, ${input.locale},
            ${input.expiresAt.toISOString()}, ${input.createdBy})
    RETURNING ${SHARE_COLUMNS}
  `);
  return toShareRow(rows.rows[0] as unknown as ReportShareShape);
}

export async function listShares(input: {
  definitionId?: string;
  limit: number;
}): Promise<ReportShareRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SHARE_COLUMNS} FROM report_shares
    WHERE (${input.definitionId ?? null}::uuid IS NULL OR definition_id = ${input.definitionId ?? null}::uuid)
    ORDER BY created_at DESC
    LIMIT ${input.limit}
  `);
  return (rows.rows as unknown as ReportShareShape[]).map(toShareRow);
}

export async function findShareById(id: string): Promise<ReportShareRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SHARE_COLUMNS} FROM report_shares WHERE id = ${id}
  `);
  const row = rows.rows[0] as unknown as ReportShareShape | undefined;
  return row === undefined ? undefined : toShareRow(row);
}

/** The revoke — the honest terminal (idempotent: a revoked share re-revokes
 * to itself, never a second transition). */
export async function revokeShare(id: string): Promise<ReportShareRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE report_shares SET
      revoked_at = COALESCE(revoked_at, now()),
      updated_at = now(),
      version = version + 1
    WHERE id = ${id}
    RETURNING ${SHARE_COLUMNS}
  `);
  const row = rows.rows[0] as unknown as ReportShareShape | undefined;
  return row === undefined ? undefined : toShareRow(row);
}

/** The pre-GUC share-token resolution (the 0170 payment-link precedent:
 * the SECURITY DEFINER projection resolves the exact hash BEFORE any
 * tenant context exists — the presented token IS the credential). */
export async function resolveShareByTokenHash(
  tokenHash: string,
): Promise<{
  tenantId: string;
  shareId: string;
  definitionId: string;
  params: Record<string, unknown>;
  locale: string;
  expiresAt: string;
  revokedAt: string | null;
} | undefined> {
  const rows = await getDb().execute(
    sql`SELECT * FROM erp.report_share_by_token(${tokenHash})`,
  );
  // The projection's columns are the DB's own snake_case — mapped to the
  // wire's camelCase at THIS seam (the payment-links projection precedent
  // returns its own typed table; the mapping stays one place).
  const row = (
    rows.rows as unknown as Array<{
      tenant_id: string;
      share_id: string;
      definition_id: string;
      params: Record<string, unknown>;
      locale: string;
      expires_at: string;
      revoked_at: string | null;
    }>
  )[0];
  return row === undefined
    ? undefined
    : {
        tenantId: row.tenant_id,
        shareId: row.share_id,
        definitionId: row.definition_id,
        params: row.params,
        locale: row.locale,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
      };
}

// ---------------------------------------------------------------------------
// PHASE-057 (W-127 — T-12, CR-27; the 0176 §2 register): the saved-view
// rows — the per-user named URL-filter sets (private by default, explicitly
// shareable). THE VIEW NEVER WRITES THE BOARD (D-10): the row is a named
// set of URL filter params for a list surface (a dotted key) or a builder
// report (builder:<definition id>); applying navigates with the params —
// the boards stay verbatim renders. THE OWNERSHIP AXIS is the seam's own
// law: listViews reads the caller's OWN rows plus the surface's explicitly
// shared rows ONLY (another user's private row is never visible), and the
// update/delete ownership gate rides the service (the register's tenant
// isolation is the RLS policy; the user axis is the seam).
// ---------------------------------------------------------------------------

export interface SavedViewRow {
  id: string;
  userId: string;
  surfaceKey: string;
  name: string;
  filters: Record<string, unknown>;
  shared: boolean;
  /** PHASE-062 (W-213 — T-05, D-06): the list plane — the column-chooser
   * state, the multi-column sort order, and the applied-on-entry flag. */
  columns: Record<string, unknown>;
  sort: ReadonlyArray<{ columnId: string; direction: "asc" | "desc" }>;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface SavedViewShape {
  id: string;
  user_id: string;
  surface_key: string;
  name: string;
  filters: Record<string, unknown>;
  shared: boolean;
  columns: Record<string, unknown>;
  sort: ReadonlyArray<{ columnId: string; direction: "asc" | "desc" }>;
  is_default: boolean;
  created_at: string;
  updated_at: string;
  version: number;
}

const VIEW_COLUMNS = sql`id, user_id, surface_key, name, filters, shared,
  columns, sort, is_default AS "isDefault",
  created_at, updated_at, version`;

function toSavedViewRow(row: SavedViewShape): SavedViewRow {
  return {
    id: row.id,
    userId: row.user_id,
    surfaceKey: row.surface_key,
    name: row.name,
    filters: row.filters,
    shared: row.shared,
    columns: row.columns ?? {},
    sort: row.sort ?? [],
    isDefault: row.is_default ?? false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

export async function insertView(input: {
  id: string;
  userId: string;
  surfaceKey: string;
  name: string;
  filters: Record<string, unknown>;
  shared: boolean;
  columns?: Record<string, unknown>;
  sort?: ReadonlyArray<{ columnId: string; direction: "asc" | "desc" }>;
  isDefault?: boolean;
}): Promise<SavedViewRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO report_views
      (id, tenant_id, user_id, surface_key, name, filters, shared, columns, sort, is_default)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.userId},
            ${input.surfaceKey}, ${input.name},
            ${JSON.stringify(input.filters)}::jsonb, ${input.shared},
            ${JSON.stringify(input.columns ?? {})}::jsonb,
            ${JSON.stringify(input.sort ?? [])}::jsonb, ${input.isDefault ?? false})
    RETURNING ${VIEW_COLUMNS}
  `);
  return toSavedViewRow(rows.rows[0] as unknown as SavedViewShape);
}

export async function listViews(input: {
  surfaceKey: string;
  userId: string;
  limit: number;
}): Promise<SavedViewRow[]> {
  // THE PER-USER ISOLATION READ (D-10/acceptance #6): the caller's own rows
  // plus the surface's explicitly shared rows — a private row of another
  // user never joins the list. Own rows sort first, then name.
  const rows = await tenantTx().execute(sql`
    SELECT ${VIEW_COLUMNS} FROM report_views
    WHERE surface_key = ${input.surfaceKey}
      AND (user_id = ${input.userId} OR shared)
    ORDER BY (user_id = ${input.userId}) DESC, name, id
    LIMIT ${input.limit}
  `);
  return (rows.rows as unknown as SavedViewShape[]).map(toSavedViewRow);
}

export async function findViewById(id: string): Promise<SavedViewRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${VIEW_COLUMNS} FROM report_views WHERE id = ${id}
  `);
  return rows.rows.length === 0
    ? undefined
    : toSavedViewRow(rows.rows[0] as unknown as SavedViewShape);
}

export async function updateView(
  id: string,
  patch: {
    name?: string;
    filters?: Record<string, unknown>;
    shared?: boolean;
    columns?: Record<string, unknown>;
    sort?: ReadonlyArray<{ columnId: string; direction: "asc" | "desc" }>;
    isDefault?: boolean;
  },
): Promise<SavedViewRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE report_views SET
      name = COALESCE(${patch.name ?? null}, name),
      filters = COALESCE(${patch.filters === undefined ? null : JSON.stringify(patch.filters)}::jsonb, filters),
      shared = COALESCE(${patch.shared ?? null}, shared),
      columns = COALESCE(${patch.columns === undefined ? null : JSON.stringify(patch.columns)}::jsonb, columns),
      sort = COALESCE(${patch.sort === undefined ? null : JSON.stringify(patch.sort)}::jsonb, sort),
      is_default = COALESCE(${patch.isDefault ?? null}, is_default),
      updated_at = now(),
      version = version + 1
    WHERE id = ${id}
    RETURNING ${VIEW_COLUMNS}
  `);
  const row = rows.rows[0] as unknown as SavedViewShape | undefined;
  return row === undefined ? undefined : toSavedViewRow(row);
}

/** PHASE-062 (W-213 — T-05, D-06): THE ONE-DEFAULT LAW'S CLEARING WRITE —
 * the caller's own defaults on the surface drop the flag (the new
 * default's INSERT/UPDATE lands after, both in the same ambient UoW:
 * never two defaults coexisting, never a window with zero either).
 * Another user's rows are NEVER touched (the WHERE carries the user).
 */
export async function clearDefaultViews(input: {
  userId: string;
  surfaceKey: string;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE report_views SET is_default = false, updated_at = now(), version = version + 1
    WHERE user_id = ${input.userId} AND surface_key = ${input.surfaceKey} AND is_default
  `);
}

export async function deleteView(id: string): Promise<boolean> {
  // RETURNING id — the delete's own honest row count (the deleteSchedule
  // precedent; a bare DELETE carries no rows through the driver).
  const rows = await tenantTx().execute(sql`
    DELETE FROM report_views WHERE id = ${id} RETURNING id
  `);
  return rows.rows.length > 0;
}
