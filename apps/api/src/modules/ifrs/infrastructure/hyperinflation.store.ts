/**
 * PHASE-067 (W-309 — T-08, CR-43, L2-10/IAS 29) — THE HYPERINFLATION STORE:
 * the ONLY reader/writer of the 0263 IAS 29 pair (inflation_indices +
 * hyperinflation_runs — the stores-before pattern; every query rides the
 * ambient tenant UoW — RLS preserved by construction, the db-plans.store
 * precedent verbatim).
 *
 * THE REGISTER (0263 §1 — inflation_indices, D-05/D-08): the per-economy
 * price-index series — the observations jsonb (the period → index-value
 * map the restatement consumes) with the NOT-NULL official designation
 * evidence (the D-08 REQUIRES_VERIFICATION law at the schema floor — no
 * series without its cited official designation, no tenant flagged by
 * guesswork) + the NOT-NULL official-statistics source (the D-05 law).
 * The register's terminals are guarded UPDATEs (DRAFT → ACTIVE via the
 * designation act → RETIRED; never a delete) — this store exposes NO
 * delete function by construction.
 *
 * THE RUN LEDGER (0263 §2 — hyperinflation_runs, D-03/D-08): APPEND-ONLY
 * (INSERT + SELECT only — a run row is a fact, re-runs are NEW rows,
 * never edits): one row per bounded restatement run for a designated
 * group entity, the consumed index series frozen into the
 * restatement_snapshot at run time, the restated figures in results, and
 * the engine journal link (the COMPLETED ⇔ journal CHECK holds by
 * construction — the typed-refusal law refuses with ZERO residue, the
 * ecl_runs refusal class).
 *
 * THE SANCTIONED READ-ONLY PROBES (the grants.store law verbatim):
 * - **THE MONETARY-POSITION FOLD** reads the POSTING ENGINE'S OWN
 *   historical-cost journals — the journal lines at the accounts carrying
 *   the G-88 monetary purposes AS OF each entry's own date (the
 *   account_purposes effective-dated register — the W-305/W-306/W-307
 *   AS-OF pattern), keyed on the entry's own date (the IAS 29
 *   transaction-date restatement anchor) — never a second ledger, never
 *   a write. **THE HISTORICAL-COST LAW**: the fold EXCLUDES the
 *   hyperinflation source's own journals (a restatement never feeds
 *   itself — each run restates the historical-cost statements afresh, its
 *   outputs self-contained + reproducible);
 * - the release-ladder height probe (the `release_{seq}` single-use
 *   source keys' own count — the next run's seq);
 * - the entity probe reuses the 034 machinery's OWN group_entities
 *   register (the combination.store findGroupEntityById door — never a
 *   second group register).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs hyperinflation store access requires an ambient tenant scope");
  }
  return context.tx;
}

// ---------------------------------------------------------------------------
// §1 the index-series register (D-05/D-08 — the designation surface)
// ---------------------------------------------------------------------------

/** The index-series register's status ladder (DRAFT → ACTIVE via the
 * designation act → RETIRED — the terminals are UPDATEs, never deletes). */
export type IndexSeriesStatus = "DRAFT" | "ACTIVE" | "RETIRED";

/** One index-series register row (0263 §1's own shape — the observations
 * as the raw jsonb period → index-value map, parsed + frozen by the
 * service at run time). */
export interface IndexSeriesRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  currencyCode: string;
  basis: string;
  observations: Record<string, string>;
  designationEvidence: string;
  sourceEvidence: string;
  status: IndexSeriesStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const INDEX_COLUMNS = sql`id, code, name, name_ar AS "nameAr",
  currency_code AS "currencyCode", basis, observations,
  designation_evidence AS "designationEvidence",
  source_evidence AS "sourceEvidence", status,
  created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertIndexSeriesInput {
  code: string;
  name: string;
  nameAr: string | null;
  currencyCode: string;
  basis: string;
  observations: Record<string, string>;
  designationEvidence: string;
  sourceEvidence: string;
  createdBy: string | null;
}

/** THE AUTHORING INSERT — lands DRAFT (a series is born un-designated; the
 * designation itself is the activation act — IAS 29's own precondition
 * reached only through the verified-designation gate). */
export async function insertIndexSeriesDraft(
  input: InsertIndexSeriesInput,
): Promise<IndexSeriesRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO inflation_indices (id, tenant_id, code, name, name_ar, currency_code,
      basis, observations, designation_evidence, source_evidence, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.name},
      ${input.nameAr}, ${input.currencyCode}, ${input.basis},
      ${JSON.stringify(input.observations)}::jsonb,
      ${input.designationEvidence}, ${input.sourceEvidence}, 'DRAFT', ${input.createdBy})
    RETURNING ${INDEX_COLUMNS}
  `);
  return (rows.rows as unknown as IndexSeriesRow[])[0]!;
}

// The SELECT reads (the house pattern — the db-plans.store law: RETURNING
// clauses carry NO table alias, so the single-flight reads keep the SAME
// bare list).

export async function findIndexSeriesById(id: string): Promise<IndexSeriesRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${INDEX_COLUMNS} FROM inflation_indices WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as IndexSeriesRow[])[0];
}

export async function findIndexSeriesByCode(code: string): Promise<IndexSeriesRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${INDEX_COLUMNS} FROM inflation_indices WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as IndexSeriesRow[])[0];
}

/** The index board (the register's own listing — every status, the
 * superseded series stay visible with their RETIRED terminals, never
 * deleted). */
export async function listIndexSeries(): Promise<IndexSeriesRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${INDEX_COLUMNS} FROM inflation_indices
    ORDER BY currency_code, status, created_at, id
  `);
  return rows.rows as unknown as IndexSeriesRow[];
}

/** **THE DESIGNATION GATE'S OWN LOOKUP** (0263 §1's own probe — the
 * ix_inflation_indices_tenant_currency_status index's own reading): the
 * ACTIVE series for a currency IS that economy's verified designation
 * (one active series per currency, the service-enforced one-active
 * law — 0263 §1 ships no partial unique index, so the service floor is
 * the register's own belt, disclosed). */
export async function findActiveIndexSeriesForCurrency(
  currencyCode: string,
): Promise<IndexSeriesRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${INDEX_COLUMNS} FROM inflation_indices
    WHERE currency_code = ${currencyCode} AND status = 'ACTIVE'
    ORDER BY created_at DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as IndexSeriesRow[])[0];
}

/** **THE ONE-ACTIVE-PER-CURRENCY SUPERSEDE ACT** — the currency's
 * currently-ACTIVE series RETIRES (an UPDATE, never a delete) and this
 * DRAFT activates: TWO ordered statements on the same ambient tenant
 * transaction (the W-308 supersede precedent; undefined when the row
 * moved concurrently — the service's own honest refusal). */
export async function supersedeIndexSeries(
  id: string,
  currencyCode: string,
): Promise<IndexSeriesRow | undefined> {
  await tenantTx().execute(sql`
    UPDATE inflation_indices SET status = 'RETIRED', version = version + 1, updated_at = now()
    WHERE tenant_id = erp.current_tenant_id() AND currency_code = ${currencyCode}
      AND status = 'ACTIVE' AND id <> ${id}
  `);
  const rows = await tenantTx().execute(sql`
    UPDATE inflation_indices SET status = 'ACTIVE', version = version + 1, updated_at = now()
    WHERE tenant_id = erp.current_tenant_id() AND id = ${id} AND status = 'DRAFT'
    RETURNING ${INDEX_COLUMNS}
  `);
  return (rows.rows as unknown as IndexSeriesRow[])[0];
}

/** The guarded RETIRED terminal (an UPDATE, never a delete; undefined when
 * the row was never DRAFT/ACTIVE — the service re-reads the row and
 * refuses typed). */
export async function retireIndexSeries(id: string): Promise<IndexSeriesRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE inflation_indices SET status = 'RETIRED', version = version + 1, updated_at = now()
    WHERE tenant_id = erp.current_tenant_id() AND id = ${id}
      AND status IN ('DRAFT', 'ACTIVE')
    RETURNING ${INDEX_COLUMNS}
  `);
  return (rows.rows as unknown as IndexSeriesRow[])[0];
}

// ---------------------------------------------------------------------------
// §2 the monetary-position fold (the sanctioned read-only journal probe)
// ---------------------------------------------------------------------------

/** The G-88 monetary-asset leg's IDENTIFIER (the AS-OF purpose probe —
 * the account_purposes effective-dated register, the db-plans.store
 * law verbatim). */
const MONETARY_ASSET_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'HYPERINFLATION_MONETARY_ASSET'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** The G-88 monetary-liability leg's IDENTIFIER. */
const MONETARY_LIABILITY_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'HYPERINFLATION_MONETARY_LIABILITY'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** One historical-cost monetary line as the IAS 29 fold sees it: the
 * engine's OWN journal line at an account carrying a G-88 monetary
 * purpose AS OF the entry's own date — the entry date is the
 * transaction-date restatement anchor. */
export interface MonetaryLineRow {
  entryDate: string;
  /** MONETARY_ASSET · MONETARY_LIABILITY — the purpose-mapped class. */
  kind: "MONETARY_ASSET" | "MONETARY_LIABILITY";
  direction: "DEBIT" | "CREDIT";
  amount: string;
}

/** **THE MONETARY-POSITION FOLD** — the historical-cost statements' own
 * monetary items over the POSTING ENGINE'S OWN journals (read-only,
 * never a second ledger): every journal line at an account carrying a
 * G-88 monetary purpose AS OF the entry's own date, the entry's own date
 * carried as the transaction-date restatement anchor, capped at the
 * run's reporting date. **THE HISTORICAL-COST LAW**: the hyperinflation
 * source's own journals are EXCLUDED (a restatement never feeds itself —
 * each run restates the historical-cost statements afresh). */
export async function foldMonetaryPosition(asOf: string): Promise<MonetaryLineRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT e.entry_date::text AS "entryDate",
      CASE WHEN ${MONETARY_ASSET_LEG} THEN 'MONETARY_ASSET' ELSE 'MONETARY_LIABILITY' END AS kind,
      l.direction, l.amount::text AS amount
    FROM journal_entries e
    JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type <> 'hyperinflation'
      AND e.entry_date <= ${asOf}::date
      AND (${MONETARY_ASSET_LEG} OR ${MONETARY_LIABILITY_LEG})
    ORDER BY e.entry_date, e.created_at, e.id, l.line_no
  `);
  return rows.rows as unknown as MonetaryLineRow[];
}

/** The release-ladder height (the entity's standing G-88 journals on the
 * `release_{seq}` single-use keys — the next run's own seq). */
export async function hyperinflationReleaseCount(entityId: string): Promise<number> {
  const rows = await tenantTx().execute<{ count: number }>(sql`
    SELECT COUNT(*)::int AS count FROM journal_entries e
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'hyperinflation' AND e.source_id = ${entityId}
      AND e.operation LIKE 'release_%'
  `);
  return (rows.rows as unknown as { count: number }[])[0]!.count;
}

// ---------------------------------------------------------------------------
// §3 the append-only run ledger (D-03/D-08 — the restatement run register)
// ---------------------------------------------------------------------------

/** One restatement run row (0263 §2's own shape — the frozen
 * restatement_snapshot + the persisted results jsonb). */
export interface HyperinflationRunRow {
  id: string;
  code: string;
  entityId: string;
  indexId: string;
  asOf: string;
  currencyCode: string;
  status: "DRAFT" | "COMPLETED" | "REFUSED";
  netMonetaryExposure: string;
  netMonetaryGainLoss: string;
  journalId: string | null;
  restatementSnapshot: Record<string, unknown>;
  results: Record<string, unknown>;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const RUN_COLUMNS = sql`id, code, entity_id AS "entityId", index_id AS "indexId",
  as_of::text AS "asOf", currency_code AS "currencyCode", status,
  net_monetary_exposure::text AS "netMonetaryExposure",
  net_monetary_gain_loss::text AS "netMonetaryGainLoss",
  journal_id AS "journalId", restatement_snapshot AS "restatementSnapshot",
  results, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertHyperinflationRunInput {
  code: string;
  entityId: string;
  indexId: string;
  asOf: string;
  currencyCode: string;
  /** The SIGNED historical net monetary position (assets − liabilities —
   * the run's own measure of the entity's net monetary exposure). */
  netMonetaryExposure: string;
  /** The SIGNED net-monetary gain/loss (positive = GAIN, negative =
   * LOSS — the G-88 journal's own figure). */
  netMonetaryGainLoss: string;
  journalId: string;
  restatementSnapshot: Record<string, unknown>;
  results: Record<string, unknown>;
  createdBy: string | null;
}

/** THE APPEND-ONLY RUN INSERT (D-03 — a run row is a fact; re-runs are
 * NEW rows, never edits; lands COMPLETED with its engine journal link —
 * the 0263 §2 COMPLETED ⇔ journal CHECK holds by construction). */
export async function insertHyperinflationRun(
  input: InsertHyperinflationRunInput,
): Promise<HyperinflationRunRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO hyperinflation_runs (id, tenant_id, code, entity_id, index_id, as_of,
      currency_code, status, net_monetary_exposure, net_monetary_gain_loss, journal_id,
      restatement_snapshot, results, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.entityId},
      ${input.indexId}, ${input.asOf}, ${input.currencyCode}, 'COMPLETED',
      ${input.netMonetaryExposure}::numeric(19,4), ${input.netMonetaryGainLoss}::numeric(19,4),
      ${input.journalId}, ${JSON.stringify(input.restatementSnapshot)}::jsonb,
      ${JSON.stringify(input.results)}::jsonb, ${input.createdBy})
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as HyperinflationRunRow[])[0]!;
}

export async function findHyperinflationRunByCode(
  code: string,
): Promise<HyperinflationRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM hyperinflation_runs WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as HyperinflationRunRow[])[0];
}

export async function findHyperinflationRunById(
  id: string,
): Promise<HyperinflationRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM hyperinflation_runs WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as HyperinflationRunRow[])[0];
}

/** **THE RUN-HISTORY BOARD** — the append-only ledger read
 * chronologically (the entity's own runs when the axis is given, the
 * whole board otherwise; every row with its frozen index snapshot + its
 * persisted restated figures; this plane NEVER writes, by
 * construction). */
export async function listHyperinflationRuns(
  entityId?: string,
): Promise<HyperinflationRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM hyperinflation_runs
    WHERE (${entityId ?? null}::uuid IS NULL OR entity_id = ${entityId ?? null})
    ORDER BY as_of, created_at, id
  `);
  return rows.rows as unknown as HyperinflationRunRow[];
}
