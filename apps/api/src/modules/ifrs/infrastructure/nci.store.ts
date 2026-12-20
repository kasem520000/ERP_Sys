/**
 * PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3) — THE NCI STORE:
 * the ONLY writer of the 0264 §3 group_entities OWNERSHIP ADDITIVE
 * COLUMNS (the stores-before pattern; every query rides the ambient
 * tenant UoW — RLS preserved by construction, the hyperinflation.store
 * precedent verbatim).
 *
 * **THE ADDITIVE-COLUMN LAW (D-10 — the 0250 assets-additive precedent's
 * own letter)**: this store's EVERY write touches EXACTLY the three
 * 0264 §3 columns — `nci_percentage` (NULL = not yet formalized, never a
 * fabricated zero) + `ownership_evidence` (the D-05 citation) +
 * `ownership_formalized_at` — plus the standing bookkeeping
 * (updated_at/version). NO other column ever moves through this store:
 * `ownership_percent` stays the 034 machinery's own ownership source
 * (DR-006 — the register formalizes the NCI presentation, it never
 * re-states the ownership fact), status/include_from/note are the
 * machinery's own, and this store exposes NO insert and NO delete —
 * the group register's authoring is the 034 machinery's own act, never
 * this wave's.
 *
 * THE SANCTIONED READ-ONLY PROBES (the grants.store law verbatim):
 * - **THE CONSOLIDATED FOLD PROBE** reads the 034 machinery's OWN
 *   latest COMPLETED run snapshot for a (group, period) — the NCI
 *   split presentation is computed over the machinery's own fold
 *   (member extracts + the frozen elimination set + the consolidated
 *   line set), never a second fold, never a write (ADDITIVE-ONLY
 *   presentation, D-10);
 * - **THE PARTIAL-COMBINATION PROBE** reads the 0260 register's own
 *   COMPLETED PARTIAL-election headers (the consistency gate's own
 *   source: the acquisition-time NCI the 066 register's partial
 *   goodwill sits at).
 */
import { sql } from "drizzle-orm";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { findLatestCompletedRun } from "../../consolidation/infrastructure/consolidation.store";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs nci store access requires an ambient tenant scope");
  }
  return context.tx;
}

// ---------------------------------------------------------------------------
// §1 the ownership register (the 0264 §3 additive columns — D-05/D-10)
// ---------------------------------------------------------------------------

/** One ownership-register row (the 034 machinery's OWN group_entities
 * register read through the ownership plane — the group + the member +
 * the three 0264 §3 additive columns; every percentage a canonical
 * numeric string, never a JS float). */
export interface NciOwnershipRow {
  id: string;
  groupId: string;
  groupName: string;
  groupBaseCurrency: string;
  memberTenantId: string;
  memberName: string | null;
  /** The 034 machinery's own ownership source (DR-006 — never moved by
   * this store). */
  ownershipPercent: string;
  /** The formalized NCI (NULL = not yet formalized — the honest state). */
  nciPercentage: string | null;
  /** The D-05 ownership evidence citation. */
  ownershipEvidence: string | null;
  ownershipFormalizedAt: string | null;
  includeFrom: string | null;
  status: string;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** The ownership board's alias-free column fragment (the W-287 lesson:
 * the RETURNING clauses carry NO table alias — the SELECTs keep their
 * own where they need one). */
const OWNERSHIP_COLUMNS = sql`ge.id, ge.group_id AS "groupId", g.name AS "groupName",
  g.base_currency AS "groupBaseCurrency", ge.member_tenant_id AS "memberTenantId",
  t.name AS "memberName", ge.ownership_percent::text AS "ownershipPercent",
  ge.nci_percentage::text AS "nciPercentage", ge.ownership_evidence AS "ownershipEvidence",
  ge.ownership_formalized_at::text AS "ownershipFormalizedAt",
  ge.include_from::text AS "includeFrom", ge.status, ge.note, ge.note_ar AS "noteAr",
  ge.version, ge.created_at::text AS "createdAt", ge.updated_at::text AS "updatedAt"`;

const OWNERSHIP_FROM = sql`group_entities ge
  JOIN consolidation_groups g ON g.id = ge.group_id AND g.tenant_id = ge.tenant_id
  LEFT JOIN tenants t ON t.id = ge.member_tenant_id`;

/** **THE OWNERSHIP BOARD** — every membership row with its ownership +
 * the three 0264 §3 columns (the whole tenant register when no group is
 * named; the board NEVER writes; the ix_group_entities_tenant_nci
 * partial index serves the formalized walk). */
export async function listOwnershipBoard(
  groupId?: string,
): Promise<NciOwnershipRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OWNERSHIP_COLUMNS} FROM ${OWNERSHIP_FROM}
    WHERE (${groupId ?? null}::uuid IS NULL OR ge.group_id = ${groupId ?? null})
    ORDER BY g.name, ge.ownership_percent DESC, ge.created_at, ge.id
  `);
  return rows.rows as unknown as NciOwnershipRow[];
}

export async function findOwnershipRow(id: string): Promise<NciOwnershipRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OWNERSHIP_COLUMNS} FROM ${OWNERSHIP_FROM} WHERE ge.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as NciOwnershipRow[])[0];
}

export interface FormalizeOwnershipInput {
  nciPercentage: string;
  ownershipEvidence: string;
  /** The evidence's own business date (ISO YYYY-MM-DD); null = the act's
   * own timestamp. */
  ownershipFormalizedAt: string | null;
}

/**
 * **THE OWNERSHIP FORMALIZATION ACT's WRITE** — the guarded UPDATE over
 * EXACTLY the three 0264 §3 additive columns (the service floor ran
 * FIRST: the D-05 evidence law + the DR-006 complement law + the
 * partial-goodwill consistency gate; the WHERE clause is the ladder's
 * own belt — undefined when the row moved concurrently, the service
 * re-reads and refuses the honest verdict). The three columns land
 * atomically: the percentage NEVER lands without its citation.
 */
export async function formalizeGroupEntityOwnership(
  id: string,
  input: FormalizeOwnershipInput,
): Promise<NciOwnershipRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE group_entities SET
      nci_percentage = ${input.nciPercentage}::numeric(7,4),
      ownership_evidence = ${input.ownershipEvidence},
      ownership_formalized_at = COALESCE(
        ${input.ownershipFormalizedAt}::timestamptz, now()),
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING id
  `);
  const updated = (rows.rows as unknown as { id: string }[])[0];
  return updated === undefined ? undefined : findOwnershipRow(updated.id);
}

/**
 * **THE REVOKE ACT's WRITE** — the honest return to the not-yet-
 * formalized NULL state: EXACTLY the three 0264 §3 columns back to
 * NULL, the guarded WHERE holding the formalized state (undefined when
 * nothing is formalized — the service's own typed no-op floor).
 */
export async function revokeGroupEntityOwnership(
  id: string,
): Promise<NciOwnershipRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE group_entities SET
      nci_percentage = NULL, ownership_evidence = NULL,
      ownership_formalized_at = NULL,
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE' AND nci_percentage IS NOT NULL
    RETURNING id
  `);
  const updated = (rows.rows as unknown as { id: string }[])[0];
  return updated === undefined ? undefined : findOwnershipRow(updated.id);
}

// ---------------------------------------------------------------------------
// §2 the consolidated-fold probe (the 034 machinery's OWN snapshot —
// the sanctioned read-only cross-module read; never a second fold)
// ---------------------------------------------------------------------------

/** The 034 machinery's own run row shape as the NCI presentation
 * consumes it (the COMPLETED snapshot's own carrier — read-only). */
export interface ConsolidationRunRef {
  id: string;
  groupId: string;
  fiscalPeriodId: string;
  status: string;
  completedAt: string | null;
  snapshot: unknown;
}

/** **THE CONSOLIDATED FOLD PROBE** — the LATEST COMPLETED run's
 * immutable snapshot for a (group, period): the machinery's own fold
 * (the member extracts + the frozen elimination set + the consolidated
 * line set) exactly as the standing statement contracts read it (the
 * reporting registry's own reading of the same store function; never
 * a second fold, never a write — ADDITIVE-ONLY presentation, D-10). */
export async function findLatestCompletedSnapshot(
  groupId: string,
  fiscalPeriodId: string,
): Promise<ConsolidationRunRef | undefined> {
  const row = await findLatestCompletedRun(groupId, fiscalPeriodId);
  if (row === undefined) return undefined;
  return {
    id: row.id,
    groupId: row.groupId,
    fiscalPeriodId: row.fiscalPeriodId,
    status: row.status,
    completedAt: row.completedAt,
    snapshot: row.snapshot,
  };
}

// ---------------------------------------------------------------------------
// §3 the partial-combination probe (the 0260 register's COMPLETED
// PARTIAL-election headers — the consistency gate's own source)
// ---------------------------------------------------------------------------

/** One COMPLETED combination header as the consistency probe reads it
 * (the acquisition-time NCI + the goodwill-method election + the 066
 * register link; every amount a canonical numeric string). */
export interface PartialCombinationRef {
  id: string;
  code: string;
  acquirerEntityId: string;
  acquireeEntityId: string;
  acquisitionDate: string;
  cashConsideration: string;
  equityConsideration: string;
  otherConsideration: string;
  contingentConsiderationFv: string;
  nciPercentageAtAcquisition: string | null;
  goodwillMethod: string | null;
  goodwillRecordId: string | null;
  status: string;
}

/** **THE PARTIAL-ELECTION BOARD** — the tenant's own COMPLETED
 * combinations carrying the PARTIAL goodwill election (the read-only
 * probe the consistency board + the formalization gate consume; the
 * FULL-election rows are out of the probe's own scope — no NCI leg
 * exists on them, the register has nothing to reconcile). */
export async function listCompletedPartialCombinations(): Promise<PartialCombinationRef[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, acquirer_entity_id AS "acquirerEntityId",
      acquiree_entity_id AS "acquireeEntityId", acquisition_date::text AS "acquisitionDate",
      cash_consideration::text AS "cashConsideration",
      equity_consideration::text AS "equityConsideration",
      other_consideration::text AS "otherConsideration",
      contingent_consideration_fv::text AS "contingentConsiderationFv",
      nci_percentage_at_acquisition::text AS "nciPercentageAtAcquisition",
      goodwill_method AS "goodwillMethod", goodwill_record_id AS "goodwillRecordId", status
    FROM business_combinations
    WHERE status = 'COMPLETED' AND goodwill_method = 'PARTIAL'
    ORDER BY acquisition_date, code
  `);
  return rows.rows as unknown as PartialCombinationRef[];
}

/** The acquiree-plane reading of the same probe (the formalization
 * gate's own lookup: the COMPLETED PARTIAL-election combinations whose
 * acquiree is THIS group entity — the 066-anchored acquisition facts
 * the formalized ownership must reconcile with). */
export async function listCompletedPartialCombinationsForAcquiree(
  acquireeEntityId: string,
): Promise<PartialCombinationRef[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, acquirer_entity_id AS "acquirerEntityId",
      acquiree_entity_id AS "acquireeEntityId", acquisition_date::text AS "acquisitionDate",
      cash_consideration::text AS "cashConsideration",
      equity_consideration::text AS "equityConsideration",
      other_consideration::text AS "otherConsideration",
      contingent_consideration_fv::text AS "contingentConsiderationFv",
      nci_percentage_at_acquisition::text AS "nciPercentageAtAcquisition",
      goodwill_method AS "goodwillMethod", goodwill_record_id AS "goodwillRecordId", status
    FROM business_combinations
    WHERE status = 'COMPLETED' AND goodwill_method = 'PARTIAL'
      AND acquiree_entity_id = ${acquireeEntityId}
    ORDER BY acquisition_date, code
  `);
  return rows.rows as unknown as PartialCombinationRef[];
}
