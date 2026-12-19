/**
 * PHASE-066 (W-291 — T-06, CR-42, L2-05/IFRS 3) — the goodwill
 * register store: the ONLY reader/writer of the 0250 §3 goodwill_records
 * register + the 0257 §1 goodwill_cgu_allocations append-only allocation
 * ledger (the stores-before pattern; every query rides the ambient
 * tenant UoW — RLS preserved by construction, the cgu.store precedent
 * verbatim).
 *
 * THE D-03 REGISTER LAW: the register carries RETIRED as the terminal
 * UPDATE — this store exposes NO delete function by construction; every
 * status move is a guarded UPDATE (the WHERE clause is the ladder's own
 * floor; the 0250 CHECKs the final belt).
 *
 * THE READ-ONLY FOLD LAW (the work order's own letter): the store
 * carries NO function that writes accumulated_impairment — the column
 * moves ONLY through the W-290 impairment store's own
 * adjustGoodwillAccumulated (the posted IAS 36 tests' allocation
 * rungs); the reconciliation probe lives THERE
 * (goodwillEngineAccumulated), this store only reads the register's
 * own side.
 *
 * THE D-15 ALLOCATION LEDGER LAW (the 0256 cgu_asset_allocations
 * pattern verbatim): the allocation history is append-only — rows are
 * INSERTed with their window open (effective_to NULL) and the ONLY
 * sanctioned mutation is the window close (the guarded UPDATE sets
 * effective_to exactly once, WHERE effective_to IS NULL); the identity
 * facts (goodwill · cgu · from · reason · allocated_by) are written
 * once at INSERT and NEVER rewritten; there is NO delete function by
 * construction (the one-open-window partial unique index is the
 * database's own floor). The goodwill row's own cgu_id column is the
 * CURRENT-membership pointer — kept in step with the open window by
 * the same ambient transaction (the pointer move + the window acts are
 * one UoW, never a drifting pair).
 */
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs goodwill store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register's status ladder (DRAFT → ACTIVE → RETIRED — the row
 * lands DRAFT at the authoring act, enters the tested population at
 * the activation, and RETIRED is the terminal UPDATE, never a
 * re-entry). */
export type GoodwillStatus = "DRAFT" | "ACTIVE" | "RETIRED";

/** One register row (the register's own projection — the D-07
 * empty-capable register: zero rows is the honest state until 067
 * records business combinations). */
export interface GoodwillRow {
  id: string;
  code: string;
  description: string;
  cguId: string;
  cguCode: string | null;
  /** Canonical numeric string (numeric(19,4) — never a JS float). */
  grossAmount: string;
  /** THE READ-ONLY FOLD (never written here — the W-290 postings own
   * its every move). */
  accumulatedImpairment: string;
  /** gross − accumulated (the annual test's carrying). */
  carrying: string;
  /** The annual-test due date (YYYY-MM-DD; NULL = the cadence not yet
   * set — the tenant's own scheduling act, never a default). */
  nextAnnualTestAt: string | null;
  status: GoodwillStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const GOODWILL_COLUMNS = sql`g.id, g.code, g.description, g.cgu_id AS "cguId",
  c.code AS "cguCode", g.gross_amount::text AS "grossAmount",
  g.accumulated_impairment::text AS "accumulatedImpairment",
  (g.gross_amount - g.accumulated_impairment)::text AS carrying,
  g.next_annual_test_at::text AS "nextAnnualTestAt", g.status,
  g.created_by AS "createdBy", g.version,
  g.created_at::text AS "createdAt", g.updated_at::text AS "updatedAt"`;

const GOODWILL_FROM = sql`goodwill_records g
  LEFT JOIN cgus c ON c.id = g.cgu_id AND c.tenant_id = g.tenant_id`;

export interface InsertGoodwillInput {
  code: string;
  description: string;
  cguId: string;
  grossAmount: string;
  createdBy: string | null;
}

/**
 * Inserts the register row as DRAFT under the ambient tenant GUC. THE
 * D-07 LAW (the create act's own shape): the row carries its gross
 * amount — the tenant's own recorded figure (067's landing zone
 * populates the balances via combinations later) — and NEVER an
 * accumulated figure: the read-only fold starts at 0 and moves only
 * through the W-290 postings, never a fabricated opening balance.
 */
export async function insertGoodwill(input: InsertGoodwillInput): Promise<GoodwillRow> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    INSERT INTO goodwill_records (
      id, tenant_id, created_by, code, cgu_id, description,
      gross_amount, accumulated_impairment, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.cguId}, ${input.description}, ${input.grossAmount}, 0, 'DRAFT'
    )
    RETURNING id
  `);
  const inserted = (rows.rows as unknown as { id: string }[])[0]!;
  return (await findGoodwillById(inserted.id))!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findGoodwillByCode(code: string): Promise<GoodwillRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GOODWILL_COLUMNS} FROM ${GOODWILL_FROM} WHERE g.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as GoodwillRow[])[0];
}

export async function findGoodwillById(id: string): Promise<GoodwillRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GOODWILL_COLUMNS} FROM ${GOODWILL_FROM} WHERE g.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as GoodwillRow[])[0];
}

/** The tenant's own goodwill board (the status/cgu filters are the
 * caller's own vocabulary floors; the register is EMPTY-CAPABLE — an
 * empty list is the honest no-balances state, never a fabricated
 * row). */
export async function listGoodwill(filter: {
  status?: GoodwillStatus;
  cguId?: string;
}): Promise<GoodwillRow[]> {
  const conditions: SQL[] = [];
  if (filter.status !== undefined) {
    conditions.push(sql`g.status = ${filter.status}`);
  }
  if (filter.cguId !== undefined) {
    conditions.push(sql`g.cgu_id = ${filter.cguId}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${GOODWILL_COLUMNS} FROM ${GOODWILL_FROM}${whereClause}
    ORDER BY g.code
  `);
  return rows.rows as unknown as GoodwillRow[];
}

/**
 * The DRAFT-only metadata edit (the authoring plane's own shape: an
 * ACTIVE row's facts are frozen — it stands in the tested population
 * the W-290 impairment math reads; corrections are new rows, never
 * edits of tested facts; the guarded WHERE clause holds the ladder).
 */
export async function updateGoodwill(
  id: string,
  input: { description: string },
): Promise<GoodwillRow | undefined> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    UPDATE goodwill_records SET
      description = ${input.description},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING id
  `);
  const updated = (rows.rows as unknown as { id: string }[])[0];
  if (updated === undefined) {
    return undefined;
  }
  return findGoodwillById(updated.id);
}

/** The activation move's guarded UPDATE (DRAFT → ACTIVE — the row
 * enters the tested population: the W-290 impairment reads/adjusts
 * ACTIVE rows only, and the annual-test discipline rides the ACTIVE
 * register). */
export async function activateGoodwill(id: string): Promise<GoodwillRow | undefined> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    UPDATE goodwill_records SET
      status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING id
  `);
  const updated = (rows.rows as unknown as { id: string }[])[0];
  if (updated === undefined) {
    return undefined;
  }
  return findGoodwillById(updated.id);
}

/** The terminal move's guarded UPDATE (ACTIVE → RETIRED — the D-03
 * register law: an UPDATE never a delete; a retired row never
 * re-enters the ladder; the balance leaves the tested population with
 * its history intact). */
export async function retireGoodwill(id: string): Promise<GoodwillRow | undefined> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    UPDATE goodwill_records SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING id
  `);
  const updated = (rows.rows as unknown as { id: string }[])[0];
  if (updated === undefined) {
    return undefined;
  }
  return findGoodwillById(updated.id);
}

/**
 * THE SCHEDULING ACT's guarded UPDATE (the annual-test due date — the
 * tenant's own cadence): the act rides an ACTIVE row (a DRAFT row has
 * not entered the tested population; a RETIRED row has left it); the
 * column carries NO default anywhere (0257 §2's own letter).
 */
export async function scheduleGoodwillAnnualTest(
  id: string,
  nextAnnualTestAt: string,
): Promise<GoodwillRow | undefined> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    UPDATE goodwill_records SET
      next_annual_test_at = ${nextAnnualTestAt}::date,
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING id
  `);
  const updated = (rows.rows as unknown as { id: string }[])[0];
  if (updated === undefined) {
    return undefined;
  }
  return findGoodwillById(updated.id);
}

/**
 * THE CURRENT-POINTER MOVE (the reallocation act's own register
 * UPDATE): the row's cgu_id becomes the successor unit — kept in step
 * with the open allocation window by the same ambient transaction
 * (the pointer + the window are ONE UoW, never a drifting pair); the
 * guarded WHERE holds the ACTIVE floor (the tested population's
 * membership moves under the approve authority).
 */
export async function moveGoodwillCgu(
  id: string,
  cguId: string,
): Promise<GoodwillRow | undefined> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    UPDATE goodwill_records SET
      cgu_id = ${cguId}, updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING id
  `);
  const moved = (rows.rows as unknown as { id: string }[])[0];
  if (moved === undefined) {
    return undefined;
  }
  return findGoodwillById(moved.id);
}

// ---------------------------------------------------------------------------
// THE D-15 APPEND-ONLY GOODWILL→CGU ALLOCATION LEDGER (0257 §1) — the
// 0256 cgu_asset_allocations pattern verbatim: one row per window; the
// window close is the single sanctioned UPDATE; the identity facts are
// INSERT-only.
// ---------------------------------------------------------------------------

/** One allocation window row (the membership history's own
 * projection). */
export interface GoodwillAllocationRow {
  id: string;
  goodwillId: string;
  goodwillCode: string | null;
  cguId: string;
  cguCode: string | null;
  /** Canonical timestamp text (timestamptz::text — never a JS Date). */
  effectiveFrom: string;
  /** NULL = the current (open) window. */
  effectiveTo: string | null;
  reason: string;
  createdBy: string | null;
  version: number;
  createdAt: string;
}

const GW_ALLOCATION_COLUMNS = sql`a.id, a.goodwill_id AS "goodwillId",
  g.code AS "goodwillCode", a.cgu_id AS "cguId", c.code AS "cguCode",
  a.effective_from::text AS "effectiveFrom",
  a.effective_to::text AS "effectiveTo", a.reason, a.created_by AS "createdBy",
  a.version, a.created_at::text AS "createdAt"`;

const GW_ALLOCATION_FROM = sql`goodwill_cgu_allocations a
  LEFT JOIN goodwill_records g ON g.id = a.goodwill_id AND g.tenant_id = a.tenant_id
  LEFT JOIN cgus c ON c.id = a.cgu_id AND c.tenant_id = a.tenant_id`;

export async function findGoodwillAllocationById(
  id: string,
): Promise<GoodwillAllocationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GW_ALLOCATION_COLUMNS} FROM ${GW_ALLOCATION_FROM} WHERE a.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as GoodwillAllocationRow[])[0];
}

/** The goodwill row's CURRENT window (undefined = no open membership —
 * the honest absence, never a fabricated membership). */
export async function findCurrentAllocationForGoodwill(
  goodwillId: string,
): Promise<GoodwillAllocationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GW_ALLOCATION_COLUMNS}
    FROM ${GW_ALLOCATION_FROM}
    WHERE a.goodwill_id = ${goodwillId} AND a.effective_to IS NULL
    LIMIT 1
  `);
  return (rows.rows as unknown as GoodwillAllocationRow[])[0];
}

/** The full membership history (one goodwill row's windows
 * newest-first, or the tenant's whole ledger when unpinned — the
 * movement-history view the D-15 mitigation demands). */
export async function listGoodwillAllocationHistory(
  goodwillId?: string,
): Promise<GoodwillAllocationRow[]> {
  const whereClause =
    goodwillId === undefined ? sql`` : sql` WHERE a.goodwill_id = ${goodwillId}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${GW_ALLOCATION_COLUMNS}
    FROM ${GW_ALLOCATION_FROM}${whereClause}
    ORDER BY a.effective_from DESC, a.created_at DESC
  `);
  return rows.rows as unknown as GoodwillAllocationRow[];
}

/**
 * THE ALLOCATION ACT's INSERT (the new open window): the caller's
 * guarded close (closeGoodwillWindow below) has already ended the
 * prior membership — the one-open-window partial unique index is the
 * database's own floor; the reason is the REQUIRED documented
 * rationale (the service floor holds the real validation). The full
 * joined projection (goodwillCode/cguCode) is the re-read's own — an
 * INSERT's RETURNING cannot carry the JOINed columns.
 */
export async function insertGoodwillAllocation(input: {
  goodwillId: string;
  cguId: string;
  reason: string;
  createdBy: string | null;
}): Promise<GoodwillAllocationRow> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    INSERT INTO goodwill_cgu_allocations (
      id, tenant_id, created_by, goodwill_id, cgu_id, reason
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy},
      ${input.goodwillId}, ${input.cguId}, ${input.reason}
    )
    RETURNING id
  `);
  const inserted = (rows.rows as unknown as { id: string }[])[0]!;
  return (await findGoodwillAllocationById(inserted.id))!;
}

/**
 * THE WINDOW CLOSE — the allocation ledger's single sanctioned UPDATE:
 * the prior membership's effective_to is set ONCE (the guarded WHERE
 * effective_to IS NULL is the once-law's own floor); the identity facts
 * are never touched. Returns the closed row (undefined = no open
 * window existed — the honest absence the caller surfaces typed).
 */
export async function closeGoodwillWindow(
  goodwillId: string,
): Promise<GoodwillAllocationRow | undefined> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    UPDATE goodwill_cgu_allocations SET
      effective_to = now(), updated_at = now(), version = version + 1
    WHERE goodwill_id = ${goodwillId} AND effective_to IS NULL
    RETURNING id
  `);
  const closed = (rows.rows as unknown as { id: string }[])[0];
  if (closed === undefined) {
    return undefined;
  }
  return findGoodwillAllocationById(closed.id);
}
