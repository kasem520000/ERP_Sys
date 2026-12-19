/**
 * PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) — the impairment-test
 * store: the ONLY reader/writer of the 0250 impairment_tests append-only
 * result ledger + the goodwill_reads/accumulated-impairment probes (the
 * stores-before pattern; every query rides the ambient tenant UoW — RLS
 * preserved by construction, the grants.store precedent verbatim).
 *
 * THE D-03 APPEND-ONLY FLOOR (0250's own grants: SELECT + INSERT only —
 * the A4 denial teeth): a test row is a fact written ONCE — the DRAFT
 * worksheet row lands at the authoring act, the COMPLETED fact row at
 * the posting act; NO update function exists here by construction
 * (corrections and re-tests are NEW rows, the no-last-write-wins law);
 * there is no delete either.
 *
 * THE SANCTIONED READ-ONLY PROBES: the per-asset accumulated-impairment
 * fold (Σ posted losses − Σ posted reversals over the COMPLETED tests'
 * result_rows allocations — the register's own allocation record, the
 * 0250 result_rows column's own purpose) + the goodwill reads (the
 * D-07 empty-capable register: the CGU's ACTIVE rows with their gross +
 * accumulated figures; the W-291 goodwill register service owns the
 * register itself — this store only READS the rows and applies the
 * impairment acts' own accumulated adjustments against them, the work
 * order's own READ/allocate letter).
 */
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs impairment store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The test-type ladder (0250 §2's CHECK vocabulary: an ASSET test
 * carries the asset ref; a CGU/GOODWILL test carries the CGU ref — the
 * exactly-one-target shape law). */
export type ImpairmentTestType = "ASSET" | "CGU" | "GOODWILL";

/** The workflow's status ladder (the DRAFT worksheet → the COMPLETED
 * fact; the append-only floor means each row is written once with its
 * own status — the posted fact is a NEW row, never an edit of the
 * worksheet). */
export type ImpairmentTestStatus = "DRAFT" | "IN_PROGRESS" | "COMPLETED";

/** One indicator row (the standard's own criteria as the typed checklist
 * — the closed vocabulary lives at the service floor; the jsonb column
 * stores exactly this shape). */
export interface ImpairmentIndicatorItem {
  code: string;
  /** The indicator's own assessment: PRESENT (IAS 36.12's «an indicator
   * that impairment may be required») or ABSENT — the tenant's honest
   * record, never a required-present floor (the annual-test discipline
   * records the all-absent assessment honestly). */
  present: boolean;
}

/** The indicator checklist jsonb's own shape (0250 §2's DEFAULT
 * '{}'::jsonb). */
export interface ImpairmentChecklist {
  items: readonly ImpairmentIndicatorItem[];
}

/** One CGU loss-allocation row (the IAS 36.104 ladder: goodwill first,
 * then the other assets pro-rata by carrying — never below zero; the
 * reversal ladder mirrors it capped per member). */
export interface ImpairmentAllocationRow {
  kind: "IMPAIRMENT_LOSS" | "REVERSAL";
  /** The ASSET member (an asset-level or CGU-level allocation). */
  assetId?: string;
  assetCode?: string;
  /** The GOODWILL member (the first rung of the loss ladder). */
  goodwillId?: string;
  goodwillCode?: string;
  /** Canonical numeric string (numeric(19,4) — never a JS float). */
  amount: string;
}

/** The result_rows jsonb's own shape: the posted fact's allocation
 * ladder + its engine-journal link + the worksheet it completes (the
 * append-only trail: the fact row points back at the DRAFT row whose
 * measurement it posted). */
export interface ImpairmentResultRows {
  /** The DRAFT worksheet row the fact completes (the post act's own
   * anchor; absent on the DRAFT row itself). */
  sourceTestId?: string;
  journalEntryId?: string;
  entryNo?: string | null;
  allocations: readonly ImpairmentAllocationRow[];
}

/** One test row (the register's own projection). */
export interface ImpairmentTestRow {
  id: string;
  code: string;
  testType: ImpairmentTestType;
  assetId: string | null;
  cguId: string | null;
  indicatorChecklist: ImpairmentChecklist | null;
  fvlctsAmount: string | null;
  viuAmount: string | null;
  recoverableAmount: string | null;
  carryingAmount: string;
  impairmentAmount: string;
  reversalAmount: string;
  resultRows: ImpairmentResultRows | null;
  status: ImpairmentTestStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const TEST_COLUMNS = sql`id, code, test_type AS "testType", asset_id AS "assetId",
  cgu_id AS "cguId", indicator_checklist AS "indicatorChecklist",
  fvlcts_amount::text AS "fvlctsAmount", viu_amount::text AS "viuAmount",
  recoverable_amount::text AS "recoverableAmount",
  carrying_amount::text AS "carryingAmount",
  impairment_amount::text AS "impairmentAmount",
  reversal_amount::text AS "reversalAmount", result_rows AS "resultRows",
  status, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertTestInput {
  code: string;
  testType: ImpairmentTestType;
  assetId: string | null;
  cguId: string | null;
  indicatorChecklist: ImpairmentChecklist;
  fvlctsAmount: string | null;
  viuAmount: string | null;
  recoverableAmount: string | null;
  carryingAmount: string;
  impairmentAmount: string;
  reversalAmount: string;
  resultRows: ImpairmentResultRows;
  status: ImpairmentTestStatus;
  createdBy: string | null;
}

/**
 * THE APPEND-ONLY INSERT (the D-03 floor: a test row is a fact written
 * once — the DRAFT worksheet at the authoring act, the COMPLETED fact at
 * the posting act; NO update function exists in this store by
 * construction).
 */
export async function insertTest(input: InsertTestInput): Promise<ImpairmentTestRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO impairment_tests (
      id, tenant_id, created_by, code, test_type, asset_id, cgu_id,
      indicator_checklist, fvlcts_amount, viu_amount, recoverable_amount,
      carrying_amount, impairment_amount, reversal_amount, result_rows, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.testType}, ${input.assetId}, ${input.cguId},
      ${JSON.stringify(input.indicatorChecklist)}::jsonb, ${input.fvlctsAmount},
      ${input.viuAmount}, ${input.recoverableAmount}, ${input.carryingAmount},
      ${input.impairmentAmount}, ${input.reversalAmount},
      ${JSON.stringify(input.resultRows)}::jsonb, ${input.status}
    )
    RETURNING ${TEST_COLUMNS}
  `);
  return (rows.rows as unknown as ImpairmentTestRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findTestByCode(code: string): Promise<ImpairmentTestRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TEST_COLUMNS} FROM impairment_tests WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as ImpairmentTestRow[])[0];
}

export async function findTestById(id: string): Promise<ImpairmentTestRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TEST_COLUMNS} FROM impairment_tests WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ImpairmentTestRow[])[0];
}

/** The test board (the impairment-summary fold probe's own listing —
 * the type/status filters are the caller's own vocabulary floors). */
export async function listTests(filter: {
  testType?: ImpairmentTestType;
  status?: ImpairmentTestStatus;
  assetId?: string;
  cguId?: string;
}): Promise<ImpairmentTestRow[]> {
  const conditions: SQL[] = [];
  if (filter.testType !== undefined) {
    conditions.push(sql`test_type = ${filter.testType}`);
  }
  if (filter.status !== undefined) {
    conditions.push(sql`status = ${filter.status}`);
  }
  if (filter.assetId !== undefined) {
    conditions.push(sql`asset_id = ${filter.assetId}`);
  }
  if (filter.cguId !== undefined) {
    conditions.push(sql`cgu_id = ${filter.cguId}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${TEST_COLUMNS} FROM impairment_tests${whereClause}
    ORDER BY created_at DESC
  `);
  return rows.rows as unknown as ImpairmentTestRow[];
}

/**
 * THE DOUBLE-POST GUARD PROBE: the COMPLETED fact row that a DRAFT
 * worksheet already produced (the fact's result_rows point back at the
 * worksheet through sourceTestId) — the posting act's own pre-check (the
 * typed «the worksheet already posted» refusal; a re-test is a NEW
 * worksheet, never a second post of the same measurement).
 */
export async function findPostedFactForWorksheet(
  worksheetId: string,
): Promise<ImpairmentTestRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TEST_COLUMNS} FROM impairment_tests
    WHERE status = 'COMPLETED'
      AND result_rows ->> 'sourceTestId' = ${worksheetId}
    LIMIT 1
  `);
  return (rows.rows as unknown as ImpairmentTestRow[])[0];
}

/** The count of the COMPLETED facts a test already produced (the post
 * act's own derived-code seq — the fact row's code is
 * `{worksheet.code}-P{n}`; the reversal fact's `{prior.code}-REV{n}`). */
export async function countFactsForSource(sourceTestId: string): Promise<number> {
  const rows = await tenantTx().execute<{ count: string }>(sql`
    SELECT COUNT(*)::text AS "count" FROM impairment_tests
    WHERE status = 'COMPLETED'
      AND result_rows ->> 'sourceTestId' = ${sourceTestId}
  `);
  return Number.parseInt((rows.rows as unknown as { count: string }[])[0]!.count, 10);
}

// ---------------------------------------------------------------------------
// THE SANCTIONED READ-ONLY PROBES (the register's own allocation record
// — the COMPLETED facts' result_rows; never a second posting ledger,
// never a write).
// ---------------------------------------------------------------------------

/**
 * **THE PER-ASSET ACCUMULATED-IMPAIRMENT FOLD** (the BR-109 cap's own
 * number): Σ posted losses − Σ posted reversals over the COMPLETED
 * tests' allocation rows for the asset — across EVERY test that touched
 * it (its own ASSET tests + every CGU test that carried an allocation
 * row for it; the impairment is ON THE ASSET, never on the CGU of the
 * moment). "0.0000" when nothing posted.
 */
export async function assetAccumulatedImpairment(assetId: string): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(
        CASE WHEN alloc ->> 'kind' = 'IMPAIRMENT_LOSS'
             THEN (alloc ->> 'amount')::numeric
             ELSE -(alloc ->> 'amount')::numeric END), 0)::text AS "total"
    FROM impairment_tests t
    CROSS JOIN LATERAL jsonb_array_elements(
      COALESCE(t.result_rows -> 'allocations', '[]'::jsonb)) alloc
    WHERE t.status = 'COMPLETED' AND alloc ->> 'assetId' = ${assetId}
  `);
  return (rows.rows as unknown as { total: string }[])[0]!.total;
}

/** The engine's own posted journals for one source key (the balance
 * check plane — the acceptance's own «the engine's own journals
 * checked» read; su-side reads happen at the spec, this probe serves
 * the service's own return shapes). */
export async function countPostedTestJournals(
  sourceType: string,
  sourceId: string,
): Promise<number> {
  const rows = await tenantTx().execute<{ count: string }>(sql`
    SELECT COUNT(*)::text AS "count" FROM journal_entries
    WHERE tenant_id = erp.current_tenant_id()
      AND source_type = ${sourceType} AND source_id = ${sourceId}
  `);
  return Number.parseInt((rows.rows as unknown as { count: string }[])[0]!.count, 10);
}

// ---------------------------------------------------------------------------
// THE GOODWILL PROBES (D-07 — the IFRS 3 register is W-291's own; this
// store only READS the rows and applies the impairment acts' own
// accumulated adjustments, the work order's READ/allocate letter).
// ---------------------------------------------------------------------------

/** One goodwill row's impairment-plane projection. */
export interface GoodwillImpairmentRow {
  id: string;
  code: string;
  description: string;
  /** Canonical numeric string (numeric(19,4)). */
  grossAmount: string;
  accumulatedImpairment: string;
  /** gross − accumulated (the goodwill carrying — the loss ladder's
   * first rung). */
  carrying: string;
  status: string;
}

/** The CGU's ACTIVE goodwill rows (the current-membership fold; the
 * D-07 law: EMPTY-CAPABLE — zero goodwill today is the honest result,
 * never a fabricated opening balance). */
export async function listActiveGoodwillForCgu(cguId: string): Promise<GoodwillImpairmentRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, description, gross_amount::text AS "grossAmount",
      accumulated_impairment::text AS "accumulatedImpairment",
      (gross_amount - accumulated_impairment)::text AS carrying, status
    FROM goodwill_records
    WHERE cgu_id = ${cguId} AND status = 'ACTIVE'
    ORDER BY code
  `);
  return rows.rows as unknown as GoodwillImpairmentRow[];
}

/**
 * THE IMPAIRMENT ACT'S OWN ACCUMULATED ADJUSTMENT (the allocation
 * against the goodwill row): accumulated_impairment moves by delta
 * (+ the loss rung, − the reversal rung); the guarded WHERE holds the
 * ACTIVE floor and the 0250 cap CHECK (accumulated ≤ gross) is the
 * final belt. The register itself — creating rows, the annual-test
 * scheduling — is W-291's own act, never this store's.
 */
export async function adjustGoodwillAccumulated(
  goodwillId: string,
  delta: string,
): Promise<GoodwillImpairmentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE goodwill_records SET
      accumulated_impairment = accumulated_impairment + ${delta}::numeric,
      updated_at = now(), version = version + 1
    WHERE id = ${goodwillId} AND status = 'ACTIVE'
    RETURNING id, code, description, gross_amount::text AS "grossAmount",
      accumulated_impairment::text AS "accumulatedImpairment",
      (gross_amount - accumulated_impairment)::text AS carrying, status
  `);
  return (rows.rows as unknown as GoodwillImpairmentRow[])[0];
}

/**
 * **THE PER-GOODWILL ENGINE FOLD** (the W-291 reconciliation's own
 * read-only probe — the D-15 tie class): Σ posted losses − Σ posted
 * reversals over the COMPLETED tests' goodwill allocation rows for
 * the register row (each fact row carries its engine journal link —
 * the fold ties to the engine's posted impairment journals through
 * those links; the same jsonb fold shape as the per-asset probe
 * above). "0.0000" when nothing posted. NEVER a write — a divergence
 * surfaces in the reconciliation read, it is never auto-repaired.
 */
export async function goodwillEngineAccumulated(goodwillId: string): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(
        CASE WHEN alloc ->> 'kind' = 'IMPAIRMENT_LOSS'
             THEN (alloc ->> 'amount')::numeric
             ELSE -(alloc ->> 'amount')::numeric END), 0)::text AS "total"
    FROM impairment_tests t
    CROSS JOIN LATERAL jsonb_array_elements(
      COALESCE(t.result_rows -> 'allocations', '[]'::jsonb)) alloc
    WHERE t.status = 'COMPLETED' AND alloc ->> 'goodwillId' = ${goodwillId}
  `);
  return (rows.rows as unknown as { total: string }[])[0]!.total;
}
