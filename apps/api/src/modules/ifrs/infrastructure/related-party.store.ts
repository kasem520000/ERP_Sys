/**
 * PHASE-066 (W-287 — T-02, CR-42, L2-01/IAS 24) — the related-party
 * store: the ONLY reader/writer of the 0249 related_party_relations
 * register (the stores-before pattern; every query rides the ambient
 * tenant UoW — RLS preserved by construction, the growth.store +
 * islamic-finance.store precedents verbatim).
 *
 * THE SANCTIONED READ-ONLY PROBES (the islamic-finance store's own law
 * — the cross-module read pattern, §6): the disclosure derivation reads
 * the partners module's own STANDING read models, never a second
 * derivation — `partner_balances.open_balance` (the INV-009 view the
 * posting engine's subledger append maintains; the balance is the
 * partner's signed subledger SUM, recomputed at every posting).
 *
 * THE D-03 REGISTER LAW: the register carries RETIRED as a terminal
 * UPDATE — this store exposes NO delete function by construction; the
 * status ladder's every move is a guarded UPDATE (the WHERE clause is
 * the ladder's own floor; the 0249 CHECK is the final belt).
 */
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs related-party store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The closed party taxonomy (IAS 24 — the party is a partner, an
 * employee, or a group entity; 0249's CHECK vocabulary). */
export type RelatedPartyPartyType = "PARTNER" | "EMPLOYEE" | "GROUP_ENTITY";

/** The closed relation taxonomy (IAS 24 — the standard's own four
 * relation natures; 0249's CHECK vocabulary). */
export type RelatedPartyRelationType = "OWNERSHIP" | "CONTROL" | "KMP" | "FAMILY";

/** The register's status ladder (D-03: RETIRED is terminal; the
 * terminals are UPDATEs, never deletes). */
export type RelatedPartyStatus = "DRAFT" | "ACTIVE" | "RETIRED";

/** One relation row (the register's own projection). */
export interface RelatedPartyRelationRow {
  id: string;
  code: string;
  partyType: RelatedPartyPartyType;
  partyRef: string;
  relatedType: RelatedPartyRelationType;
  relatedPartyRef: string | null;
  relationDetails: string | null;
  /** Canonical numeric string (numeric(5,2) — never a JS float). */
  sharePct: string | null;
  /** The D-05 evidence citation (present by law — the service floor). */
  evidence: string | null;
  status: RelatedPartyStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const RELATION_COLUMNS = sql`id, code, party_type AS "partyType", party_ref AS "partyRef",
  related_type AS "relatedType", related_party_ref AS "relatedPartyRef",
  relation_details AS "relationDetails", share_pct::text AS "sharePct",
  evidence, status, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertRelationInput {
  code: string;
  partyType: RelatedPartyPartyType;
  partyRef: string;
  relatedType: RelatedPartyRelationType;
  relatedPartyRef: string | null;
  relationDetails: string | null;
  sharePct: string | null;
  evidence: string;
  createdBy: string | null;
}

/** Inserts the register row as DRAFT under the ambient tenant GUC (the
 * authoring act's own shape — the SoD approval is a DIFFERENT actor's
 * act, never the insert's). */
export async function insertRelation(
  input: InsertRelationInput,
): Promise<RelatedPartyRelationRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO related_party_relations (
      id, tenant_id, created_by, code, party_type, party_ref,
      related_type, related_party_ref, relation_details, share_pct, evidence, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.partyType}, ${input.partyRef}, ${input.relatedType}, ${input.relatedPartyRef},
      ${input.relationDetails}, ${input.sharePct}, ${input.evidence}, 'DRAFT'
    )
    RETURNING ${RELATION_COLUMNS}
  `);
  return (rows.rows as unknown as RelatedPartyRelationRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findRelationByCode(
  code: string,
): Promise<RelatedPartyRelationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RELATION_COLUMNS} FROM related_party_relations r WHERE r.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as RelatedPartyRelationRow[])[0];
}

export async function findRelationById(
  id: string,
): Promise<RelatedPartyRelationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RELATION_COLUMNS} FROM related_party_relations r WHERE r.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as RelatedPartyRelationRow[])[0];
}

/** The tenant's own relation board (the authoring plane's listing —
 * newest first; the filters are parameterized fragments, never a
 * NULL-parameter dance and never a sql.raw string — the
 * tax-statements service's predicate-composition shape). */
export async function listRelations(filter: {
  status?: RelatedPartyStatus;
  partyType?: RelatedPartyPartyType;
  relatedType?: RelatedPartyRelationType;
}): Promise<RelatedPartyRelationRow[]> {
  const conditions: SQL[] = [];
  if (filter.status !== undefined) {
    conditions.push(sql`status = ${filter.status}`);
  }
  if (filter.partyType !== undefined) {
    conditions.push(sql`party_type = ${filter.partyType}`);
  }
  if (filter.relatedType !== undefined) {
    conditions.push(sql`related_type = ${filter.relatedType}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${RELATION_COLUMNS} FROM related_party_relations${whereClause}
    ORDER BY created_at DESC
  `);
  return rows.rows as unknown as RelatedPartyRelationRow[];
}

export interface UpdateRelationInput {
  relatedPartyRef?: string | null;
  relationDetails?: string | null;
  sharePct?: string | null;
  evidence?: string;
}

/**
 * The DRAFT-only metadata update (the authoring plane's own edit: the
 * guarded WHERE clause holds the ladder — an ACTIVE or RETIRED row is
 * never edited; the service surfaces the typed ladder refusal when no
 * row comes back, the islamic-finance store.updateProduct shape).
 */
export async function updateRelation(
  id: string,
  input: UpdateRelationInput,
): Promise<RelatedPartyRelationRow | undefined> {
  // undefined = leave the column as-is; null/a value = set it (the
  // explicit-undefined law — never a ?? chain that would swallow a
  // deliberate null clear).
  const rows = await tenantTx().execute(sql`
    UPDATE related_party_relations SET
      related_party_ref = ${input.relatedPartyRef === undefined ? sql`related_party_ref` : input.relatedPartyRef},
      relation_details = ${input.relationDetails === undefined ? sql`relation_details` : input.relationDetails},
      share_pct = ${input.sharePct === undefined ? sql`share_pct` : input.sharePct},
      evidence = ${input.evidence === undefined ? sql`evidence` : input.evidence},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${RELATION_COLUMNS}
  `);
  return (rows.rows as unknown as RelatedPartyRelationRow[])[0];
}

/**
 * THE APPROVAL ACT's guarded move (DRAFT → ACTIVE — the SoD service
 * floor runs BEFORE this statement: the author never reaches it; a
 * concurrent same-actor race falls to this WHERE as the final belt —
 * no row comes back, the typed ladder verdict).
 */
export async function approveRelation(
  id: string,
): Promise<RelatedPartyRelationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE related_party_relations SET
      status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${RELATION_COLUMNS}
  `);
  return (rows.rows as unknown as RelatedPartyRelationRow[])[0];
}

/** The terminal move (ACTIVE → RETIRED — the D-03 register law: the
 * terminal is an UPDATE, never a delete; a retired relation never
 * re-enters the ladder). */
export async function retireRelation(
  id: string,
): Promise<RelatedPartyRelationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE related_party_relations SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${RELATION_COLUMNS}
  `);
  return (rows.rows as unknown as RelatedPartyRelationRow[])[0];
}

// ---------------------------------------------------------------------------
// The disclosure derivation's sanctioned read-only probes (the
// partners module's own STANDING read models — never a second
// derivation; the islamic-finance store's cross-module probe law).
// ---------------------------------------------------------------------------

/** The partners module's standing open-balance read (the INV-009 view:
 * the partner's signed subledger SUM the posting engine recomputes at
 * every append; a partner with no subledger rows carries NO row — the
 * honest absence, never a fabricated zero).
 *
 * drizzle binds a raw JS array as ONE flattened param — the ARRAY[]
 * constructor with individually-bound literals is the injection-safe
 * shape (the cycle-count store + the 054 TP partner filter
 * precedents). */
export async function findPartnerOpenBalances(
  partnerIds: readonly string[],
): Promise<Map<string, string>> {
  if (partnerIds.length === 0) {
    return new Map();
  }
  const rows = await tenantTx().execute<{ partnerId: string; openBalance: string }>(sql`
    SELECT partner_id AS "partnerId", open_balance::text AS "openBalance"
    FROM partner_balances
    WHERE partner_id = ANY(ARRAY[${sql.join(
      partnerIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )}])
  `);
  return new Map(
    (rows.rows as unknown as { partnerId: string; openBalance: string }[]).map((row) => [
      row.partnerId,
      row.openBalance,
    ]),
  );
}
