/**
 * PHASE-067 (W-311 — T-10, CR-43, L2-18) — THE XBRL STORE: the ONLY
 * reader/writer of the 0264 XBRL pair (xbrl_mappings +
 * xbrl_tagged_facts — the stores-before pattern; every query rides the
 * ambient tenant UoW — RLS preserved by construction, the
 * hyperinflation.store precedent verbatim).
 *
 * **THE MAPPING REGISTER (0264 §1 — D-02/D-09)**: the statement line →
 * taxonomy concept register — ONE mapping per (tenant, statement, line)
 * (the uq_xbrl_mappings_tenant_statement_line floor is the schema's own
 * belt; the service's typed refusal the seam's own). The register's
 * terminals are guarded UPDATEs (DRAFT → ACTIVE via the activation act →
 * RETIRED; never a delete) — this store exposes NO delete function by
 * construction; the DRAFT-only content correction is an UPDATE on the
 * SAME row (the one-concept-per-line law's own honest correction path).
 *
 * **THE APPEND-ONLY TAGGED-FACT RUN LEDGER (0264 §2 — D-03/D-09)**:
 * INSERT + SELECT only (a run row is a fact, re-runs are NEW rows,
 * never edits): one row per tagged-fact generation run over the shipped
 * statement engine — the period + the taxonomy, the generated fact set
 * (the tagged facts jsonb), and the validation report listing EVERY
 * failure (the unmapped + the failing facts with their typed reasons);
 * the export gate's own shape: COMPLETED ⇔ zero unmapped + zero failing
 * (the ck_xbrl_tagged_facts_export_gate_shape CHECK holds by
 * construction — the service computes the status from its own counts).
 *
 * **THE SANCTIONED READ-ONLY PROBES** (the grants.store law verbatim):
 * - **THE FISCAL-PERIOD PROBE** reads the accounting machinery's OWN
 *   fiscal_periods register (the tagging run's own anchor — the 0264 §2
 *   composite FK party; the window from the period's own dates, never a
 *   second period register);
 * - **THE LATEST-RUN-PER-STATEMENT PROBE** reads the append-only ledger
 *   itself (the export wizard's own source — the latest run per
 *   (period, statement) is the tenant's current tagging posture).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs xbrl store access requires an ambient tenant scope");
  }
  return context.tx;
}

// ---------------------------------------------------------------------------
// §1 the taxonomy mapping register (0264 §1 — D-02/D-09)
// ---------------------------------------------------------------------------

/** The mapping register's status ladder (DRAFT → ACTIVE via the
 * activation act → RETIRED — the terminals are UPDATEs, never deletes). */
export type XbrlMappingStatus = "DRAFT" | "ACTIVE" | "RETIRED";

/** One taxonomy mapping row (0264 §1's own shape — the statement line →
 * taxonomy concept authoring: the statement key + the line key are the
 * SHIPPED STATEMENT ENGINE's own coordinates, the taxonomy + the
 * concept the taxonomy-versioned mapping, the labels the bilingual
 * presentation). */
export interface XbrlMappingRow {
  id: string;
  code: string;
  statementKey: string;
  lineKey: string;
  taxonomy: string;
  concept: string;
  label: string | null;
  labelAr: string | null;
  status: XbrlMappingStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const MAPPING_COLUMNS = sql`id, code, statement_key AS "statementKey", line_key AS "lineKey",
  taxonomy, concept, label, label_ar AS "labelAr", status,
  created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertXbrlMappingInput {
  code: string;
  statementKey: string;
  lineKey: string;
  taxonomy: string;
  concept: string;
  label: string | null;
  labelAr: string | null;
  createdBy: string | null;
}

/** **THE AUTHORING INSERT** — lands DRAFT (the tagging run consumes
 * only ACTIVE mappings; the activation is its own guarded act). */
export async function insertMappingDraft(
  input: InsertXbrlMappingInput,
): Promise<XbrlMappingRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO xbrl_mappings (id, tenant_id, code, statement_key, line_key, taxonomy,
      concept, label, label_ar, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.statementKey},
      ${input.lineKey}, ${input.taxonomy}, ${input.concept}, ${input.label},
      ${input.labelAr}, 'DRAFT', ${input.createdBy})
    RETURNING ${MAPPING_COLUMNS}
  `);
  return (rows.rows as unknown as XbrlMappingRow[])[0]!;
}

export async function findMappingById(id: string): Promise<XbrlMappingRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MAPPING_COLUMNS} FROM xbrl_mappings WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as XbrlMappingRow[])[0];
}

export async function findMappingByCode(code: string): Promise<XbrlMappingRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MAPPING_COLUMNS} FROM xbrl_mappings WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as XbrlMappingRow[])[0];
}

/** **THE ONE-CONCEPT-PER-LINE PROBE** (the service's own duplicate
 * floor — the 0264 §1 uq_xbrl_mappings_tenant_statement_line index's
 * own reading before the insert). */
export async function findMappingByLine(
  statementKey: string,
  lineKey: string,
): Promise<XbrlMappingRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MAPPING_COLUMNS} FROM xbrl_mappings
    WHERE statement_key = ${statementKey} AND line_key = ${lineKey} LIMIT 1
  `);
  return (rows.rows as unknown as XbrlMappingRow[])[0];
}

/** **THE MAPPING BOARD** — the tenant's mappings by statement + status
 * (the coverage board + the unmapped-line watch; every status stays
 * visible — the RETIRED terminals are never deleted). */
export async function listMappings(
  statementKey?: string,
): Promise<XbrlMappingRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MAPPING_COLUMNS} FROM xbrl_mappings
    WHERE (${statementKey ?? null}::text IS NULL OR statement_key = ${statementKey ?? null})
    ORDER BY statement_key, status, line_key, created_at, id
  `);
  return rows.rows as unknown as XbrlMappingRow[];
}

/** The guarded ACTIVE gate (an UPDATE, never a delete; undefined when
 * the row was never DRAFT — the service re-reads and refuses typed). */
export async function activateMapping(id: string): Promise<XbrlMappingRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE xbrl_mappings SET status = 'ACTIVE', version = version + 1, updated_at = now()
    WHERE tenant_id = erp.current_tenant_id() AND id = ${id} AND status = 'DRAFT'
    RETURNING ${MAPPING_COLUMNS}
  `);
  return (rows.rows as unknown as XbrlMappingRow[])[0];
}

/** The guarded RETIRED terminal (an UPDATE, never a delete — the line's
 * honest permanent unmapped state; undefined when the row was already
 * terminal). */
export async function retireMapping(id: string): Promise<XbrlMappingRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE xbrl_mappings SET status = 'RETIRED', version = version + 1, updated_at = now()
    WHERE tenant_id = erp.current_tenant_id() AND id = ${id}
      AND status IN ('DRAFT', 'ACTIVE')
    RETURNING ${MAPPING_COLUMNS}
  `);
  return (rows.rows as unknown as XbrlMappingRow[])[0];
}

/** **THE DRAFT-ONLY CONTENT CORRECTION** (the same row's own honest
 * correction path — the one-concept-per-line law means a line never
 * carries a second row; undefined when the row left DRAFT — the
 * service re-reads and refuses typed). */
export async function updateMappingContent(
  id: string,
  content: { taxonomy: string; concept: string; label: string | null; labelAr: string | null },
): Promise<XbrlMappingRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE xbrl_mappings SET taxonomy = ${content.taxonomy}, concept = ${content.concept},
      label = ${content.label}, label_ar = ${content.labelAr},
      version = version + 1, updated_at = now()
    WHERE tenant_id = erp.current_tenant_id() AND id = ${id} AND status = 'DRAFT'
    RETURNING ${MAPPING_COLUMNS}
  `);
  return (rows.rows as unknown as XbrlMappingRow[])[0];
}

/** **THE TAGGING RUN'S OWN MAPPING READ** — the ACTIVE mappings for a
 * (statement, taxonomy): the run consumes exactly these (a mapping
 * pinned to a different taxonomy version leaves its line honestly
 * unmapped on this run — the taxonomy-versioned mapping law). */
export async function listActiveMappings(
  statementKey: string,
  taxonomy: string,
): Promise<XbrlMappingRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MAPPING_COLUMNS} FROM xbrl_mappings
    WHERE statement_key = ${statementKey} AND taxonomy = ${taxonomy} AND status = 'ACTIVE'
    ORDER BY line_key, created_at, id
  `);
  return rows.rows as unknown as XbrlMappingRow[];
}

// ---------------------------------------------------------------------------
// §2 the fiscal-period probe (the accounting machinery's OWN register —
// the sanctioned read-only cross-module read; never a second period register)
// ---------------------------------------------------------------------------

/** The fiscal period row as the tagging run anchors on it (the period's
 * OWN dates are the statement engine's window — the 0264 §2 composite
 * FK party). */
export interface XbrlFiscalPeriodRow {
  id: string;
  fiscalYearId: string;
  name: string;
  kind: string;
  startDate: string;
  endDate: string;
  status: string;
}

export async function findFiscalPeriodById(
  periodId: string,
): Promise<XbrlFiscalPeriodRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, fiscal_year_id AS "fiscalYearId", name, kind,
      start_date::text AS "startDate", end_date::text AS "endDate", status
    FROM fiscal_periods WHERE id = ${periodId} LIMIT 1
  `);
  return (rows.rows as unknown as XbrlFiscalPeriodRow[])[0];
}

// ---------------------------------------------------------------------------
// §3 the append-only tagged-fact run ledger (0264 §2 — D-03/D-09)
// ---------------------------------------------------------------------------

/** One tagged-fact generation run row (0264 §2's own shape — the frozen
 * tagged fact set + the validation report listing EVERY failure; the
 * export gate's own shape: COMPLETED ⇔ zero unmapped + zero failing). */
export interface XbrlRunRow {
  id: string;
  code: string;
  periodId: string;
  statementKey: string;
  taxonomy: string;
  status: "DRAFT" | "COMPLETED" | "REFUSED";
  unmappedCount: number;
  failedCount: number;
  facts: Record<string, unknown>[];
  validationReport: Record<string, unknown>;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const RUN_COLUMNS = sql`id, code, period_id AS "periodId", statement_key AS "statementKey",
  taxonomy, status, unmapped_count AS "unmappedCount", failed_count AS "failedCount",
  facts, validation_report AS "validationReport", created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertXbrlRunInput {
  code: string;
  periodId: string;
  statementKey: string;
  taxonomy: string;
  /** COMPLETED ⇔ zero unmapped + zero failing — the service computes
   * the status from its own counts (the 0264 §2 CHECK's own law). */
  status: "COMPLETED" | "REFUSED";
  unmappedCount: number;
  failedCount: number;
  facts: Record<string, unknown>[];
  validationReport: Record<string, unknown>;
  createdBy: string | null;
}

/** THE APPEND-ONLY RUN INSERT (D-03 — a run row is a fact; re-runs are
 * NEW rows, never edits; a REFUSED row carries its failure counts,
 * never a silent partial export). */
export async function insertTaggingRun(
  input: InsertXbrlRunInput,
): Promise<XbrlRunRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO xbrl_tagged_facts (id, tenant_id, code, period_id, statement_key, taxonomy,
      status, unmapped_count, failed_count, facts, validation_report, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.periodId},
      ${input.statementKey}, ${input.taxonomy}, ${input.status}, ${input.unmappedCount},
      ${input.failedCount}, ${JSON.stringify(input.facts)}::jsonb,
      ${JSON.stringify(input.validationReport)}::jsonb, ${input.createdBy})
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as XbrlRunRow[])[0]!;
}

export async function findRunById(id: string): Promise<XbrlRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM xbrl_tagged_facts WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as XbrlRunRow[])[0];
}

export async function findRunByCode(code: string): Promise<XbrlRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM xbrl_tagged_facts WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as XbrlRunRow[])[0];
}

/** **THE RUN-HISTORY BOARD** — the append-only ledger read
 * chronologically (the tenant's whole board, or the period's own runs
 * when the axis is given; this plane NEVER writes, by construction —
 * the ix_xbrl_tagged_facts_tenant_period probe's own walk). */
export async function listRuns(periodId?: string): Promise<XbrlRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM xbrl_tagged_facts
    WHERE (${periodId ?? null}::uuid IS NULL OR period_id = ${periodId ?? null})
    ORDER BY created_at, id
  `);
  return rows.rows as unknown as XbrlRunRow[];
}

/** **THE LATEST-RUN-PER-STATEMENT PROBE** — the export wizard's own
 * source: for each statement that carries ANY run in the period, the
 * LATEST run (the tenant's current tagging posture on that statement —
 * re-runs supersede in time on the append-only ledger, never by edit). */
export async function listLatestRunsForPeriod(periodId: string): Promise<XbrlRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT DISTINCT ON (statement_key) ${RUN_COLUMNS}
    FROM xbrl_tagged_facts
    WHERE period_id = ${periodId}
    ORDER BY statement_key, created_at DESC, id DESC
  `);
  return rows.rows as unknown as XbrlRunRow[];
}
