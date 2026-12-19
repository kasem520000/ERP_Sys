/**
 * PHASE-066 (W-294 — T-13, CR-42/R-01, IFRS 9/R-01) — the ECL store: the
 * ONLY reader/writer of the 0252 §1 ecl_rates register (the BR-113
 * provision-matrix rate register) + the ONLY INSERT plane of the 0252 §2
 * ecl_runs append-only fact ledger (the stores-before pattern; every
 * query rides the ambient tenant UoW — RLS preserved by construction,
 * the provisions.store + going-concern.store precedents verbatim).
 *
 * THE D-03 APPEND-ONLY RUN-LEDGER LAW (the 0252 §2 grants: INSERT +
 * SELECT ONLY): there is NO update function and NO delete function on
 * the runs plane by construction (the reward_credits/usage_events
 * class; a run row is a fact once written — re-runs and corrections
 * are NEW rows, never edits). THE REGISTER LAW: the rates plane
 * carries S/I/U (0252 §4 — the evidenced rate register's own edit
 * act is an UPDATE; the revised rate lands as a NEW effective_from
 * row, the uq (tenant, bucket, effective_from) the window's own
 * floor); NO delete function exists on either plane.
 *
 * THE D-13 DATA-SLOT LAW (the aging feed): the aging fold is THE
 * EXISTING ar.aging MACHINERY'S OWN READ, folded SQL-side — the same
 * partner_subledger_entries × journal_lines × AR_CONTROL join, the
 * same settled LATERAL, the same sales_invoices/credit_notes due-date
 * expression, and the SAME FIVE BUCKETS VERBATIM (not_due/1_30/31_60/
 * 61_90/90_plus with the ar-queries.ts day boundaries: ≤0 not due ·
 * ≤30 · ≤60 · ≤90 · else 90+; a NULL due date is NOT DUE — the
 * machinery's own law). NEVER a second aging derivation: the ECL
 * multiplies its evidenced rates against THESE folds, it never
 * re-derives the buckets (the master plan §8's own fence). The fold
 * rides the machinery's own BASE-currency law (outstanding ×
 * COALESCE(exchange_rate, 1) — the ar.aging row's own baseTotal
 * arithmetic).
 *
 * THE SANCTIONED READ-ONLY PROBES (the islamic-finance store's own
 * law): the standing allowance + the movement schedule derive from
 * THE RUN LEDGER'S OWN ROWS + THE POSTING ENGINE'S OWN JOURNALS —
 * never a second posting ledger, never a write.
 */
import { sql } from "drizzle-orm";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs ecl store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The closed bucket vocabulary — the ar.aging machinery's OWN five
 * buckets VERBATIM (the D-13 DATA-SLOT law: the ECL registers ride
 * the existing buckets, never a second aging derivation; 0252 §1's
 * ck_ecl_rates_bucket_values CHECK the final belt). */
export type EclBucket = "not_due" | "1_30" | "31_60" | "61_90" | "90_plus";

/** The run ledger's status ladder (0252 §2's CHECK vocabulary — DRAFT
 * worksheet snapshot · COMPLETED run with its engine journal ·
 * REFUSED run [the BR-113 typed refusal, zero journals]). */
export type EclRunStatus = "DRAFT" | "COMPLETED" | "REFUSED";

/** One evidenced-rate register row (the provision matrix's own rate —
 * 0252 §1's projection). */
export interface EclRateRow {
  id: string;
  bucket: EclBucket;
  /** Canonical numeric string, the percent scale 0..100 with six
   * decimals (0252 §1's numeric(9,6) — never a JS float). */
  lossRate: string;
  /** The D-05/BR-113 source-evidence citation (present by law — the
   * schema's NOT NULL the final belt). */
  sourceEvidence: string;
  effectiveFrom: string;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const RATE_COLUMNS = sql`id, bucket, loss_rate::text AS "lossRate",
  source_evidence AS "sourceEvidence", effective_from::text AS "effectiveFrom",
  created_by AS "createdBy", version, created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"`;

export interface InsertEclRateInput {
  id: string;
  bucket: EclBucket;
  lossRate: string;
  sourceEvidence: string;
  effectiveFrom: string;
  createdBy: string | null;
}

/** Inserts the evidenced-rate register row under the ambient tenant
 * GUC (the authoring act's own shape — the uq (tenant, bucket,
 * effective_from) conflict the service's typed floor, never a raw
 * 23505). */
export async function insertEclRate(input: InsertEclRateInput): Promise<EclRateRow> {
  await tenantTx().execute(sql`
    INSERT INTO ecl_rates (id, tenant_id, bucket, loss_rate, source_evidence, effective_from, created_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.bucket},
            ${input.lossRate}::numeric(9,6), ${input.sourceEvidence},
            ${input.effectiveFrom}::date, ${input.createdBy})
  `);
  return (await findEclRateById(input.id))!;
}

export async function findEclRateById(id: string): Promise<EclRateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RATE_COLUMNS} FROM ecl_rates WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as EclRateRow[])[0];
}

/** The uq (tenant, bucket, effective_from) probe — the honest conflict
 * check at the authoring seam (never a raw 23505). */
export async function findEclRateByBucketEffective(
  bucket: EclBucket,
  effectiveFrom: string,
): Promise<EclRateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RATE_COLUMNS} FROM ecl_rates
    WHERE bucket = ${bucket} AND effective_from = ${effectiveFrom}::date
    LIMIT 1
  `);
  return (rows.rows as unknown as EclRateRow[])[0];
}

/** The tenant's evidenced-rate register board (bucket-ordered, the
 * effective windows' own chronology). */
export async function listEclRates(filter?: { bucket?: EclBucket }): Promise<EclRateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RATE_COLUMNS} FROM ecl_rates
    WHERE (${filter?.bucket ?? null}::text IS NULL OR bucket = ${filter?.bucket ?? null})
    ORDER BY bucket, effective_from, created_at
  `);
  return rows.rows as unknown as EclRateRow[];
}

export interface UpdateEclRateInput {
  id: string;
  lossRate?: string;
  sourceEvidence?: string;
}

/** The register's own edit act (the D-05 evidence law re-fires at
 * the service floor BEFORE this UPDATE; the S/I/U grants law — an
 * UPDATE, never a delete). */
export async function updateEclRate(input: UpdateEclRateInput): Promise<EclRateRow | undefined> {
  await tenantTx().execute(sql`
    UPDATE ecl_rates SET
      loss_rate = COALESCE(${input.lossRate ?? null}::numeric(9,6), loss_rate),
      source_evidence = COALESCE(${input.sourceEvidence ?? null}, source_evidence),
      updated_at = now(),
      version = version + 1
    WHERE id = ${input.id}
  `);
  return findEclRateById(input.id);
}

/**
 * **THE EFFECTIVE RATE MATRIX** — the tenant's effective evidenced
 * rate per bucket at the as-of date (the most-recent-effective-first
 * lookup; 0252 §1's own ix_ecl_rates_tenant_bucket_effective probe
 * riding the uq [tenant, bucket, effective_from] window — one row per
 * bucket, the matrix build's own feed).
 */
export async function effectiveRatesAsOf(asOf: string): Promise<EclRateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT DISTINCT ON (bucket) ${RATE_COLUMNS}
    FROM ecl_rates
    WHERE effective_from <= ${asOf}::date
    ORDER BY bucket, effective_from DESC, created_at DESC
  `);
  return rows.rows as unknown as EclRateRow[];
}

/** One SQL-side aging fold row (the D-13 feed — a bucket with its
 * base-currency exposure + its open-item count). */
export interface AgingFoldRow {
  bucket: EclBucket;
  /** The bucket's base-currency exposure (the machinery's own
   * outstanding × exchange-rate arithmetic, SUM'd SQL-side; canonical
   * 4dp string — never a JS float). */
  exposure: string;
  itemCount: number;
}

/**
 * **THE D-13 SQL-SIDE AGING FOLD** — the EXISTING ar.aging
 * machinery's own read (the arOpenItemsAsOf join verbatim: the open
 * DEBIT subledger items on the AR_CONTROL purpose account, the posted
 * allocations settled LATERAL, the sales-invoices/credit-notes due
 * dates), folded to ONE ROW PER BUCKET inside the SQL — the SAME five
 * buckets with the machinery's OWN day boundaries (≤0 not_due · ≤30
 * 1_30 · ≤60 31_60 · ≤90 61_90 · else 90_plus; a NULL due date is
 * NOT DUE — the ar-queries.ts own law: the fold never re-derives the
 * buckets, it CONSUMES them; the master plan §8's NO-second-aging
 * fence honored by construction). The exposure is BASE currency (the
 * machinery's own baseTotal law: outstanding × COALESCE(exchange_
 * rate, 1)).
 */
export async function agingFoldAsOf(asOf: string): Promise<AgingFoldRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT folded.bucket AS "bucket",
           SUM(folded.exposure)::numeric(19,4)::text AS "exposure",
           COUNT(*)::int AS "itemCount"
    FROM (
      SELECT
        CASE
          WHEN (i.id IS NULL AND c.id IS NULL) THEN 'not_due'
          WHEN (${asOf}::date - COALESCE(i.due_date, c.note_date)) <= 0 THEN 'not_due'
          WHEN (${asOf}::date - COALESCE(i.due_date, c.note_date)) <= 30 THEN '1_30'
          WHEN (${asOf}::date - COALESCE(i.due_date, c.note_date)) <= 60 THEN '31_60'
          WHEN (${asOf}::date - COALESCE(i.due_date, c.note_date)) <= 90 THEN '61_90'
          ELSE '90_plus'
        END AS bucket,
        (s.amount - COALESCE(settled.total, 0)) * COALESCE(j.exchange_rate, 1) AS exposure
      FROM partner_subledger_entries s
      JOIN journal_lines l ON l.id = s.journal_line_id
      JOIN journal_entries j ON j.id = s.journal_entry_id
      LEFT JOIN sales_invoices i ON i.posted_journal_id = s.journal_entry_id
      LEFT JOIN credit_notes c ON c.posted_journal_id = s.journal_entry_id
      LEFT JOIN LATERAL (
        SELECT SUM(a.amount) AS total FROM treasury_allocations a
        WHERE a.open_item_id = s.id
          AND ((a.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r
                   WHERE r.id = a.receipt_id AND r.status = 'POSTED'))
            OR (a.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p
                   WHERE p.id = a.payment_id AND p.status = 'POSTED'))
            OR (a.note_id IS NOT NULL))
      ) settled ON true
      WHERE s.entry_date <= ${asOf}::date
        AND s.direction = 'DEBIT'
        AND l.account_id = (SELECT account_id FROM account_purposes
                            WHERE purpose_key = 'AR_CONTROL' AND active_to IS NULL LIMIT 1)
        AND (s.amount - COALESCE(settled.total, 0)) > 0
    ) folded
    GROUP BY folded.bucket
    ORDER BY folded.bucket
  `);
  return rows.rows as unknown as AgingFoldRow[];
}

/** One matrix-snapshot bucket row (the evidenced rate matrix as
 * consumed at run time — 0252 §2's matrix_snapshot jsonb's own shape;
 * the run's own documentation trail). */
export interface EclMatrixBucketRow {
  bucket: EclBucket;
  /** The bucket's base-currency aging exposure (the D-13 fold). */
  exposure: string;
  /** The evidenced loss rate consumed (percent, 4dp canonical). */
  lossRate: string;
  /** The rate's D-05 source-evidence citation (the BR-113 trail). */
  rateEvidence: string;
  /** exposure × lossRate/100 — the bucket's ECL allowance (4dp). */
  allowance: string;
}

/** One run-register row (0252 §2's projection — the append-only run
 * ledger's own shape). */
export interface EclRunRow {
  id: string;
  code: string;
  asOf: string;
  status: EclRunStatus;
  totalAllowance: string;
  chargeAmount: string;
  releaseAmount: string;
  journalId: string | null;
  journalEntryNo: string | null;
  journalOperation: string | null;
  journalEntryDate: string | null;
  matrixSnapshot: {
    buckets?: EclMatrixBucketRow[];
    standingAllowance?: string;
    refusedFor?: string;
  };
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const RUN_COLUMNS = sql`r.id, r.code, r.as_of::text AS "asOf", r.status,
  r.total_allowance::text AS "totalAllowance",
  r.charge_amount::text AS "chargeAmount",
  r.release_amount::text AS "releaseAmount",
  r.journal_id AS "journalId", e.entry_no AS "journalEntryNo",
  e.operation AS "journalOperation", e.entry_date::text AS "journalEntryDate",
  r.matrix_snapshot AS "matrixSnapshot", r.created_by AS "createdBy", r.version,
  r.created_at::text AS "createdAt", r.updated_at::text AS "updatedAt"`;

const RUN_FROM = sql`ecl_runs r
  LEFT JOIN journal_entries e ON e.id = r.journal_id AND e.tenant_id = r.tenant_id`;

export interface InsertEclRunInput {
  id: string;
  code: string;
  asOf: string;
  status: EclRunStatus;
  totalAllowance: string;
  chargeAmount: string;
  releaseAmount: string;
  journalId: string | null;
  matrixSnapshot: EclRunRow["matrixSnapshot"];
  createdBy: string | null;
}

/** THE LEDGER INSERT (the append-only fact — the ONLY write on this
 * plane; the id is the caller's own uuidv7 so the row and the engine
 * journal's own INV-013 `ecl_run:{id}:execute` source key are one
 * UoW; the engine journal lands by the SAME ambient transaction; a
 * REFUSED row carries journal_id NULL by 0252 §2's own CHECK — the
 * BR-113 refusal posts NOTHING, the refusal row itself the audit
 * trail). */
export async function insertEclRun(input: InsertEclRunInput): Promise<EclRunRow> {
  await tenantTx().execute(sql`
    INSERT INTO ecl_runs (
      id, tenant_id, code, as_of, status,
      total_allowance, charge_amount, release_amount, journal_id, matrix_snapshot, created_by
    ) VALUES (
      ${input.id}, erp.current_tenant_id(), ${input.code}, ${input.asOf}::date, ${input.status},
      ${input.totalAllowance}::numeric(19,4), ${input.chargeAmount}::numeric(19,4),
      ${input.releaseAmount}::numeric(19,4), ${input.journalId},
      ${JSON.stringify(input.matrixSnapshot)}::jsonb, ${input.createdBy}
    )
  `);
  return (await findEclRunById(input.id))!;
}

export async function findEclRunById(id: string): Promise<EclRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM ${RUN_FROM} WHERE r.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as EclRunRow[])[0];
}

export async function findEclRunByCode(code: string): Promise<EclRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM ${RUN_FROM} WHERE r.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as EclRunRow[])[0];
}

/** The run board (the status filter's own vocabulary — the ECL
 * console's own listing + the movement disclosure's feed). */
export async function listEclRuns(filter?: { status?: EclRunStatus }): Promise<EclRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM ${RUN_FROM}
    WHERE (${filter?.status ?? null}::text IS NULL OR r.status = ${filter?.status ?? null})
    ORDER BY r.as_of, r.created_at
  `);
  return rows.rows as unknown as EclRunRow[];
}

/**
 * **THE STANDING ALLOWANCE FOLD** — Σ the completed runs' charges − Σ
 * their releases (the run ledger's own algebra, IFRS 9's own
 * carrying balance: every COMPLETED run posted its delta to the
 * allowance account, so the standing balance is the append-only fold
 * over the ledger — never a mutated column; "0" when no run has
 * completed, the honest zero).
 */
export async function sumStandingAllowance(): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(charge_amount) - SUM(release_amount), 0)::text AS "total"
    FROM ecl_runs
    WHERE status = 'COMPLETED'
  `);
  return (rows.rows as unknown as { total: string }[])[0]!.total;
}

/** One provisions-family movement-schedule line (the ECL charge/
 * release disclosed in the provisions family's movement schedule —
 * the W-295 ifrs.provision-movements contract's own feed; shaped as
 * the provision movement walk's own row class, never a second
 * provisions ledger). */
export interface EclMovementLine {
  runId: string;
  runCode: string;
  asOf: string;
  /** ECL_CHARGE (the allowance topped up) · ECL_RELEASE (the
   * allowance given back) — the direction law's own disclosure
   * vocabulary. */
  kind: "ECL_CHARGE" | "ECL_RELEASE";
  amount: string;
  totalAllowance: string;
  journalId: string;
  journalEntryNo: string | null;
  journalEntryDate: string | null;
}

/**
 * **THE PROVISIONS-FAMILY MOVEMENT SCHEDULE FEED** — the ECL charge/
 * release lines (one per COMPLETED run, time-ordered, with the
 * engine's own journal entry nos): the movement the §2.10 letter
 * DISCLOSES in the provisions family's movement schedule. A READ over
 * the run ledger + the engine's own journals — never a write, never
 * a second provisions ledger, never a re-post (the W-295
 * ifrs.provision-movements contract renders THIS feed beside the
 * provision_movements walk).
 */
export async function listEclMovements(): Promise<EclMovementLine[]> {
  const rows = await tenantTx().execute(sql`
    SELECT r.id AS "runId", r.code AS "runCode", r.as_of::text AS "asOf",
           CASE WHEN r.charge_amount > 0 THEN 'ECL_CHARGE' ELSE 'ECL_RELEASE' END AS "kind",
           CASE WHEN r.charge_amount > 0 THEN r.charge_amount::text ELSE r.release_amount::text END AS "amount",
           r.total_allowance::text AS "totalAllowance",
           r.journal_id AS "journalId", e.entry_no AS "journalEntryNo",
           e.entry_date::text AS "journalEntryDate"
    FROM ecl_runs r
    JOIN journal_entries e ON e.id = r.journal_id AND e.tenant_id = r.tenant_id
    WHERE r.status = 'COMPLETED'
    ORDER BY r.as_of, r.created_at
  `);
  return rows.rows as unknown as EclMovementLine[];
}
