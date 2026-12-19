/**
 * PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) — the CGU register
 * store: the ONLY reader/writer of the 0250 cgus register + the 0256
 * cgu_asset_allocations append-only allocation ledger (the stores-before
 * pattern; every query rides the ambient tenant UoW — RLS preserved by
 * construction, the grants.store precedent verbatim).
 *
 * THE D-03 REGISTER LAW: the register carries RETIRED as the terminal
 * UPDATE — this store exposes NO delete function by construction; every
 * status move is a guarded UPDATE (the WHERE clause is the ladder's own
 * floor; the 0250 CHECKs the final belt).
 *
 * THE D-15 ALLOCATION LEDGER LAW: the allocation history is append-only
 * — rows are INSERTed with their window open (effective_to NULL) and the
 * ONLY sanctioned mutation is the window close (the guarded UPDATE sets
 * effective_to exactly once, WHERE effective_to IS NULL); the identity
 * facts (asset · cgu · from · reason · allocated_by) are written once at
 * INSERT and NEVER rewritten; there is NO delete function by
 * construction (the one-open-window partial unique index is the
 * database's own floor).
 */
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs cgu store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register's status ladder (DRAFT → ACTIVE → RETIRED — the approval
 * gate's own ladder; the approval act is the ifrs.impairment.approve
 * authority's, the D-15 law). */
export type CguStatus = "DRAFT" | "ACTIVE" | "RETIRED";

/** One register row (the register's own projection). */
export interface CguRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  status: CguStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const CGU_COLUMNS = sql`id, code, name, name_ar AS "nameAr", description, status,
  approved_by AS "approvedBy", approved_at::text AS "approvedAt",
  created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertCguInput {
  code: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  createdBy: string | null;
}

/** Inserts the register row as DRAFT under the ambient tenant GUC (the
 * authoring act's own shape — the approval is the D-15 gate's, never
 * the insert's). */
export async function insertCgu(input: InsertCguInput): Promise<CguRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO cgus (
      id, tenant_id, created_by, code, name, name_ar, description, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.name}, ${input.nameAr}, ${input.description}, 'DRAFT'
    )
    RETURNING ${CGU_COLUMNS}
  `);
  return (rows.rows as unknown as CguRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findCguByCode(code: string): Promise<CguRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CGU_COLUMNS} FROM cgus WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as CguRow[])[0];
}

export async function findCguById(id: string): Promise<CguRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CGU_COLUMNS} FROM cgus WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as CguRow[])[0];
}

/** The tenant's own CGU board (the impairment board probe 0250 §1's own
 * listing; the status filter is the caller's own vocabulary floor). */
export async function listCgus(filter: { status?: CguStatus }): Promise<CguRow[]> {
  const conditions: SQL[] = [];
  if (filter.status !== undefined) {
    conditions.push(sql`status = ${filter.status}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${CGU_COLUMNS} FROM cgus${whereClause}
    ORDER BY code
  `);
  return rows.rows as unknown as CguRow[];
}

export interface UpdateCguInput {
  name?: string;
  nameAr?: string | null;
  description?: string | null;
}

/**
 * The DRAFT-only metadata edit (the authoring plane's own shape: an
 * ACTIVE row's definition facts are frozen behind the D-15 approval —
 * corrections are new CGUs, never edits of approved definitions; the
 * guarded WHERE clause holds the ladder).
 */
export async function updateCgu(id: string, input: UpdateCguInput): Promise<CguRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE cgus SET
      name = ${input.name === undefined ? sql`name` : input.name},
      name_ar = ${input.nameAr === undefined ? sql`name_ar` : input.nameAr},
      description = ${input.description === undefined ? sql`description` : input.description},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${CGU_COLUMNS}
  `);
  return (rows.rows as unknown as CguRow[])[0];
}

/**
 * THE D-15 APPROVAL ACT's guarded move (DRAFT → ACTIVE — the review
 * pair approved_by/approved_at stamps the act; the SoD floor at the
 * service guarantees the approver is a DIFFERENT actor from the author).
 */
export async function approveCgu(
  id: string,
  approverId: string | null,
): Promise<CguRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE cgus SET
      status = 'ACTIVE', approved_by = ${approverId}, approved_at = now(),
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${CGU_COLUMNS}
  `);
  return (rows.rows as unknown as CguRow[])[0];
}

/** The terminal move (ACTIVE → RETIRED — a definition change, the
 * approval authority's own act; an UPDATE never a delete; a retired CGU
 * never re-enters the ladder). */
export async function retireCgu(id: string): Promise<CguRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE cgus SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${CGU_COLUMNS}
  `);
  return (rows.rows as unknown as CguRow[])[0];
}

// ---------------------------------------------------------------------------
// THE D-15 APPEND-ONLY ALLOCATION LEDGER (0256 §1) — the asset→CGU
// membership history: one row per window; the window close is the
// single sanctioned UPDATE; the identity facts are INSERT-only.
// ---------------------------------------------------------------------------

/** One allocation window row (the membership history's own projection). */
export interface CguAllocationRow {
  id: string;
  assetId: string;
  assetCode: string | null;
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

const ALLOCATION_COLUMNS = sql`a.id, a.asset_id AS "assetId", ast.code AS "assetCode",
  a.cgu_id AS "cguId", c.code AS "cguCode", a.effective_from::text AS "effectiveFrom",
  a.effective_to::text AS "effectiveTo", a.reason, a.created_by AS "createdBy",
  a.version, a.created_at::text AS "createdAt"`;

/** The CGU's CURRENT membership (the open windows — the impairment
 * test's allocation step reads this fold; newest window first). */
export async function listCurrentAllocations(cguId: string): Promise<CguAllocationRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ALLOCATION_COLUMNS}
    FROM cgu_asset_allocations a
    LEFT JOIN assets ast ON ast.id = a.asset_id AND ast.tenant_id = a.tenant_id
    LEFT JOIN cgus c ON c.id = a.cgu_id AND c.tenant_id = a.tenant_id
    WHERE a.cgu_id = ${cguId} AND a.effective_to IS NULL
    ORDER BY ast.code
  `);
  return rows.rows as unknown as CguAllocationRow[];
}

/** The asset's CURRENT window (undefined = the asset is unallocated —
 * the honest absence, never a fabricated membership). */
export async function findCurrentAllocationForAsset(
  assetId: string,
): Promise<CguAllocationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ALLOCATION_COLUMNS}
    FROM cgu_asset_allocations a
    LEFT JOIN assets ast ON ast.id = a.asset_id AND ast.tenant_id = a.tenant_id
    LEFT JOIN cgus c ON c.id = a.cgu_id AND c.tenant_id = a.tenant_id
    WHERE a.asset_id = ${assetId} AND a.effective_to IS NULL
    LIMIT 1
  `);
  return (rows.rows as unknown as CguAllocationRow[])[0];
}

/** The full membership history (one CGU's windows newest-first, or the
 * tenant's whole ledger when no CGU is pinned — the movement-history
 * view the D-15 mitigation demands). */
export async function listAllocationHistory(cguId?: string): Promise<CguAllocationRow[]> {
  const whereClause =
    cguId === undefined ? sql`` : sql` WHERE a.cgu_id = ${cguId}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${ALLOCATION_COLUMNS}
    FROM cgu_asset_allocations a
    LEFT JOIN assets ast ON ast.id = a.asset_id AND ast.tenant_id = a.tenant_id
    LEFT JOIN cgus c ON c.id = a.cgu_id AND c.tenant_id = a.tenant_id${whereClause}
    ORDER BY a.effective_from DESC, a.created_at DESC
  `);
  return rows.rows as unknown as CguAllocationRow[];
}

export async function findAllocationById(id: string): Promise<CguAllocationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ALLOCATION_COLUMNS}
    FROM cgu_asset_allocations a
    LEFT JOIN assets ast ON ast.id = a.asset_id AND ast.tenant_id = a.tenant_id
    LEFT JOIN cgus c ON c.id = a.cgu_id AND c.tenant_id = a.tenant_id
    WHERE a.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as CguAllocationRow[])[0];
}

/**
 * THE ALLOCATION ACT's INSERT (the new open window): the caller's
 * guarded close (closeAssetWindow below) has already ended the prior
 * membership — the one-open-window partial unique index is the
 * database's own floor; the reason is the REQUIRED documented rationale
 * (the service floor holds the real validation). The full joined
 * projection (assetCode/cguCode) is the re-read's own — an INSERT's
 * RETURNING cannot carry the JOINed columns.
 */
export async function insertAllocation(input: {
  assetId: string;
  cguId: string;
  reason: string;
  createdBy: string | null;
}): Promise<CguAllocationRow> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    INSERT INTO cgu_asset_allocations (
      id, tenant_id, created_by, asset_id, cgu_id, reason
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy},
      ${input.assetId}, ${input.cguId}, ${input.reason}
    )
    RETURNING id
  `);
  const inserted = (rows.rows as unknown as { id: string }[])[0]!;
  return (await findAllocationById(inserted.id))!;
}

/**
 * THE WINDOW CLOSE — the allocation ledger's single sanctioned UPDATE:
 * the prior membership's effective_to is set ONCE (the guarded WHERE
 * effective_to IS NULL is the once-law's own floor); the identity facts
 * are never touched. Returns the closed row (undefined = no open window
 * existed — the honest absence the caller surfaces typed).
 */
export async function closeAssetWindow(
  assetId: string,
): Promise<CguAllocationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE cgu_asset_allocations SET
      effective_to = now(), updated_at = now(), version = version + 1
    WHERE asset_id = ${assetId} AND effective_to IS NULL
    RETURNING id
  `);
  const closed = (rows.rows as unknown as { id: string }[])[0];
  if (closed === undefined) {
    return undefined;
  }
  return findAllocationById(closed.id);
}
