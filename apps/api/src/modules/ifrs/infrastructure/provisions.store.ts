/**
 * PHASE-066 (W-292 — T-07, CR-42, L2-11/IAS 37) — the provisions +
 * contingencies store: the ONLY reader/writer of the 0249 §3 provisions
 * register + the 0249 §5 contingencies register, and the ONLY INSERT
 * plane of the 0249 §4 provision_movements append-only fact ledger (the
 * stores-before pattern; every query rides the ambient tenant UoW — RLS
 * preserved by construction, the grants.store + goodwill.store
 * precedents verbatim).
 *
 * THE D-03 APPEND-ONLY LEDGER LAW (the wave's own floor): the
 * provision_movements plane exposes INSERT + SELECT ONLY — there is NO
 * update function and NO delete function by construction (the
 * reward_credits/usage_events class; a ledger line is a fact). The
 * provision's balance is a SUM over the ledger, never a mutated column;
 * corrections are REVERSING movements (a new row carrying the negation
 * of the reversed row), never edits. THE REGISTER LAW: the provisions +
 * contingencies registers carry RELEASED/RETIRED/RESOLVED as terminal
 * UPDATEs — this store exposes no delete function for either register;
 * every status move is a guarded UPDATE (the WHERE clause is the
 * ladder's own floor; the 0249 CHECKs the final belt).
 *
 * THE SANCTIONED READ-ONLY PROBES (the islamic-finance store's own law —
 * the cross-module read pattern, §6; the trade.store nextLcFeeSequence
 * precedent): the D-06 release schedule + the warranty derivation derive
 * their progress from THE POSTING ENGINE'S OWN JOURNALS — the
 * journal_entries/journal_lines reads are keyed on the provisions'
 * source keys (`provision:{id}:recognize` / `:move_{seq}` [the ledger's
 * own count+1 ordinal — the production-order consume_{seq} precedent]
 * / `:release_{seq}`), never a second posting ledger, never a write.
 *
 * THE CONTINGENCIES DISCLOSURE-ONLY LAW (0249 §5 by construction): this
 * store's contingencies plane carries NO journal link and NO movement
 * link anywhere — a contingency is disclosed, never recognized; the
 * service NEVER posts from it.
 */
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs provisions store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The closed IAS 37 provision taxonomy (0249 §3's CHECK vocabulary —
 * lowercase at the table, the standard's own five families). */
export type ProvisionType = "warranty" | "litigation" | "onerous_contract" | "restructuring" | "other";

/** The register's status ladder (D-03: RELEASED + RETIRED are the
 * terminals; the terminals are UPDATEs, never deletes). */
export type ProvisionStatus = "DRAFT" | "ACTIVE" | "RELEASED" | "RETIRED";

/** The movement kinds (the D-03 append-only ledger's own vocabulary —
 * ADDITION positive, USE + RELEASE negative, REVERSAL the negation of
 * its reversed row). */
export type ProvisionMovementKind = "ADDITION" | "USE" | "RELEASE" | "REVERSAL";

/** The IAS 37.14 recognition trio (the BR-110 checklist's own shape —
 * each member a recorded boolean; the recognition act refuses typed
 * unless all three are recorded true). */
export interface ProvisionChecklist {
  presentObligation: boolean;
  probableOutflow: boolean;
  reliableEstimate: boolean;
}

/** One register row (the register's own projection). */
export interface ProvisionRow {
  id: string;
  code: string;
  type: ProvisionType;
  description: string;
  /** The documented measurement basis (how the amount was arrived at —
   * IAS 37's own letter; present by law). */
  measurementBasis: string;
  /** Canonical numeric string (numeric(19,4) — never a JS float). */
  amount: string;
  currencyCode: string;
  recognitionChecklist: ProvisionChecklist | null;
  /** The D-05 evidence citation (present by law — the service floor). */
  sourceEvidence: string | null;
  /** The D-14 warranty derivation link (the 039 warranty registration
   * this warranty-type provision formalizes — reconciled, never
   * re-posted; NULL on every non-warranty row by construction). */
  warrantyLink: string | null;
  status: ProvisionStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const PROVISION_COLUMNS = sql`id, code, type, description,
  measurement_basis AS "measurementBasis", amount::text AS "amount",
  currency_code AS "currencyCode", recognition_checklist AS "recognitionChecklist",
  source_evidence AS "sourceEvidence", warranty_link AS "warrantyLink",
  status, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertProvisionInput {
  code: string;
  type: ProvisionType;
  description: string;
  measurementBasis: string;
  amount: string;
  currencyCode: string;
  recognitionChecklist: ProvisionChecklist;
  sourceEvidence: string;
  warrantyLink: string | null;
  createdBy: string | null;
}

/** Inserts the register row as DRAFT under the ambient tenant GUC (the
 * authoring act's own shape — the recognition is the BR-110-gated
 * posting act's, never the insert's; the row carries NO journal, the
 * movements plane owns every posting). */
export async function insertProvision(input: InsertProvisionInput): Promise<ProvisionRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO provisions (
      id, tenant_id, created_by, code, type, description, measurement_basis,
      amount, currency_code, recognition_checklist, source_evidence,
      warranty_link, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.type}, ${input.description}, ${input.measurementBasis},
      ${input.amount}, ${input.currencyCode}, ${JSON.stringify(input.recognitionChecklist)}::jsonb,
      ${input.sourceEvidence}, ${input.warrantyLink}, 'DRAFT'
    )
    RETURNING ${PROVISION_COLUMNS}
  `);
  return (rows.rows as unknown as ProvisionRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findProvisionByCode(code: string): Promise<ProvisionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PROVISION_COLUMNS} FROM provisions p WHERE p.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as ProvisionRow[])[0];
}

export async function findProvisionById(id: string): Promise<ProvisionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PROVISION_COLUMNS} FROM provisions p WHERE p.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ProvisionRow[])[0];
}

/** The tenant's own provision board (the disclosure pack's movement
 * schedule groups by these axes — the status/type filters carry the
 * caller's own vocabulary floors). */
export async function listProvisions(filter: {
  status?: ProvisionStatus;
  type?: ProvisionType;
}): Promise<ProvisionRow[]> {
  const conditions: SQL[] = [];
  if (filter.status !== undefined) {
    conditions.push(sql`status = ${filter.status}`);
  }
  if (filter.type !== undefined) {
    conditions.push(sql`type = ${filter.type}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${PROVISION_COLUMNS} FROM provisions${whereClause}
    ORDER BY code
  `);
  return rows.rows as unknown as ProvisionRow[];
}

export interface UpdateProvisionInput {
  description?: string;
  measurementBasis?: string;
  amount?: string;
  recognitionChecklist?: ProvisionChecklist;
  sourceEvidence?: string;
}

/**
 * The DRAFT-only metadata edit (the authoring plane's own shape: an
 * ACTIVE row's facts are frozen behind its posted journals — the
 * recognition checklist may be COMPLETED on the DRAFT row so the BR-110
 * gate can open, but once recognized the facts stand; corrections are
 * reversing movements, never edits; the guarded WHERE clause holds the
 * ladder).
 */
export async function updateProvision(
  id: string,
  input: UpdateProvisionInput,
): Promise<ProvisionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE provisions SET
      description = ${input.description === undefined ? sql`description` : input.description},
      measurement_basis = ${input.measurementBasis === undefined ? sql`measurement_basis` : input.measurementBasis},
      amount = ${input.amount === undefined ? sql`amount` : input.amount},
      recognition_checklist = ${input.recognitionChecklist === undefined ? sql`recognition_checklist` : sql`${JSON.stringify(input.recognitionChecklist)}::jsonb`},
      source_evidence = ${input.sourceEvidence === undefined ? sql`source_evidence` : input.sourceEvidence},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${PROVISION_COLUMNS}
  `);
  return (rows.rows as unknown as ProvisionRow[])[0];
}

/**
 * THE RECOGNITION ACT's guarded move (DRAFT → ACTIVE — the engine's
 * addition journal, the BR-110 gate's green path, and this flip land in
 * the SAME ambient transaction: a failed posting rolls the flip back
 * with it, zero partial states).
 */
export async function markProvisionRecognized(
  id: string,
): Promise<ProvisionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE provisions SET
      status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${PROVISION_COLUMNS}
  `);
  return (rows.rows as unknown as ProvisionRow[])[0];
}

/** **THE HONEST COMPLETION TERMINAL** (ACTIVE → RELEASED — the folded
 * balance is EXACTLY zero, every movement posted; the service holds the
 * completion floor; the terminal posts NOTHING itself — the movements
 * own every posting). */
export async function markProvisionReleased(
  id: string,
): Promise<ProvisionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE provisions SET
      status = 'RELEASED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${PROVISION_COLUMNS}
  `);
  return (rows.rows as unknown as ProvisionRow[])[0];
}

/** The DRAFT-only close-out terminal (an UPDATE, never a delete — a
 * never-recognized provision leaves ZERO journals behind; the
 * recognized provision's exit is its movements to zero + the RELEASED
 * terminal, never a silent retire). */
export async function markProvisionRetired(
  id: string,
): Promise<ProvisionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE provisions SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${PROVISION_COLUMNS}
  `);
  return (rows.rows as unknown as ProvisionRow[])[0];
}

// ---------------------------------------------------------------------------
// THE D-03 APPEND-ONLY MOVEMENT LEDGER (0249 §4) — INSERT + SELECT ONLY:
// a movement is a fact; corrections are reversing movements, never
// edits; the balance is a SUM over the ledger, never a mutated column.
// ---------------------------------------------------------------------------

/** One movement row (the append-only ledger's own projection — the
 * engine journal's own entry no/operation/date joined for the audit
 * trail; every movement carries its engine journal link by
 * construction: the D-04 monopoly's own fingerprint). */
export interface ProvisionMovementRow {
  id: string;
  provisionId: string;
  provisionCode: string | null;
  kind: ProvisionMovementKind;
  /** SIGNED (ADDITION positive; USE + RELEASE negative; REVERSAL the
   * negation of its reversed row — 0249 §4's kind↔sign CHECK). */
  amount: string;
  journalId: string | null;
  journalEntryNo: string | null;
  journalOperation: string | null;
  journalEntryDate: string | null;
  note: string | null;
  movedAt: string;
  version: number;
  createdAt: string;
}

const MOVEMENT_COLUMNS = sql`m.id, m.provision_id AS "provisionId",
  p.code AS "provisionCode", m.kind, m.amount::text AS "amount",
  m.journal_id AS "journalId", e.entry_no AS "journalEntryNo",
  e.operation AS "journalOperation", e.entry_date::text AS "journalEntryDate",
  m.note, m.moved_at::text AS "movedAt", m.version, m.created_at::text AS "createdAt"`;

const MOVEMENT_FROM = sql`provision_movements m
  LEFT JOIN provisions p ON p.id = m.provision_id AND p.tenant_id = m.tenant_id
  LEFT JOIN journal_entries e ON e.id = m.journal_id AND e.tenant_id = m.tenant_id`;

export interface InsertProvisionMovementInput {
  id: string;
  provisionId: string;
  kind: ProvisionMovementKind;
  amount: string;
  journalId: string | null;
  note: string | null;
  movedAt: string;
}

/** THE LEDGER INSERT (the append-only fact — the ONLY write on this
 * plane; the id is the caller's own uuidv7 so the row and the engine
 * journal's own INV-013 `provision:{provisionId}:move_{ordinal}` source
 * key are one UoW [the ordinal = the ledger's count+1, minted at the
 * act — the consume_{seq} house precedent]; the engine journal lands by
 * the SAME ambient transaction). */
export async function insertProvisionMovement(
  input: InsertProvisionMovementInput,
): Promise<ProvisionMovementRow> {
  await tenantTx().execute(sql`
    INSERT INTO provision_movements (
      id, tenant_id, provision_id, kind, amount, journal_id, note, moved_at
    ) VALUES (
      ${input.id}, erp.current_tenant_id(), ${input.provisionId}, ${input.kind},
      ${input.amount}, ${input.journalId}, ${input.note}, ${input.movedAt}::timestamptz
    )
  `);
  return (await findProvisionMovementById(input.id))!;
}

export async function findProvisionMovementById(
  id: string,
): Promise<ProvisionMovementRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MOVEMENT_COLUMNS} FROM ${MOVEMENT_FROM} WHERE m.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ProvisionMovementRow[])[0];
}

/** The provision's own ledger, time-ordered (the movement schedule's
 * own feed — the disclosure pack's movement walk reads THIS ledger). */
export async function listProvisionMovements(
  provisionId: string,
): Promise<ProvisionMovementRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MOVEMENT_COLUMNS} FROM ${MOVEMENT_FROM}
    WHERE m.provision_id = ${provisionId}
    ORDER BY m.moved_at, m.created_at
  `);
  return rows.rows as unknown as ProvisionMovementRow[];
}

/**
 * **THE MOVEMENT ORDINAL** — the ledger's own row count (the
 * production-order countProductionConsumptions precedent verbatim):
 * the movement act's INV-013 key rides the count+1 ordinal
 * (`move_{seq}` — count+1 is unique because the append-only count only
 * grows; the 0011 ck_journal_entries_operation_shape band forbids the
 * uuid's hyphens + length, the consume_${seq} house law).
 */
export async function countProvisionMovements(provisionId: string): Promise<number> {
  const rows = await tenantTx().execute<{ count: string }>(sql`
    SELECT COUNT(*)::text AS "count" FROM provision_movements
    WHERE tenant_id = erp.current_tenant_id() AND provision_id = ${provisionId}
  `);
  return Number.parseInt((rows.rows as unknown as { count: string }[])[0]!.count, 10);
}

/**
 * **THE BALANCE FOLD** — Σ the signed movement amounts (additions −
 * uses − releases ± reversals — the ledger's own algebra, IAS 37's own
 * balance): a SUM over the append-only ledger, never a mutated column
 * ("0" when the ledger is empty — the honest zero).
 */
export async function sumProvisionBalance(provisionId: string): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(amount), 0)::text AS "total"
    FROM provision_movements
    WHERE tenant_id = erp.current_tenant_id() AND provision_id = ${provisionId}
  `);
  return (rows.rows as unknown as { total: string }[])[0]!.total;
}

/** THE RELEASED-TO-DATE PROBE: Σ the DEBIT legs of the posted D-06
 * schedule rows (the engine's own journals on the `release_{seq}`
 * source keys — the deferred-release lens, the grants wave's
 * sumReleasedGrantDebits precedent verbatim; "0" when nothing
 * released). */
export async function sumReleasedScheduleDebits(provisionId: string): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(l.amount), 0)::text AS "total"
    FROM journal_entries e
    JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'provision' AND e.source_id = ${provisionId}
      AND e.operation LIKE 'release_%' AND l.direction = 'DEBIT'
  `);
  return (rows.rows as unknown as { total: string }[])[0]!.total;
}

/** THE RECOGNITION ANCHOR PROBE: the ADDITION movement the recognition
 * act posted (the journal operation 'recognize' — the schedule's own
 * anchor date + the D-06 release ladder's base amount). */
export async function findRecognitionMovement(
  provisionId: string,
): Promise<ProvisionMovementRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MOVEMENT_COLUMNS} FROM ${MOVEMENT_FROM}
    WHERE m.provision_id = ${provisionId} AND e.operation = 'recognize'
    LIMIT 1
  `);
  return (rows.rows as unknown as ProvisionMovementRow[])[0];
}

/** THE POSTED-SCHEDULE-ROW PROBE (the D-06 manual ladder's own posted
 * derivation — the engine's own journals on the INV-013 single-use
 * `release_{seq}` keys; the same shape the grants ladder carries). */
export async function listPostedScheduleReleases(
  provisionId: string,
): Promise<{ seq: number; entryNo: string | null }[]> {
  const rows = await tenantTx().execute<{ operation: string; entryNo: string | null }>(sql`
    SELECT operation, entry_no AS "entryNo" FROM journal_entries
    WHERE tenant_id = erp.current_tenant_id()
      AND source_type = 'provision' AND source_id = ${provisionId}
      AND operation LIKE 'release_%'
    ORDER BY operation
  `);
  const releases: { seq: number; entryNo: string | null }[] = [];
  for (const row of rows.rows as unknown as { operation: string; entryNo: string | null }[]) {
    const seq = Number.parseInt(row.operation.slice("release_".length), 10);
    if (Number.isInteger(seq) && seq >= 1) {
      releases.push({ seq, entryNo: row.entryNo });
    }
  }
  return releases.sort((left, right) => left.seq - right.seq);
}

// ---------------------------------------------------------------------------
// THE CONTINGENCIES REGISTER (0249 §5 — the disclosure-only family: no
// journal link column exists on this table at all, and this store
// carries no posting path by construction).
// ---------------------------------------------------------------------------

/** The possible-outflow ladder (IAS 37's own disclosure classes). */
export type ContingencyOutflow = "REMOTE" | "POSSIBLE" | "PROBABLE";

/** The disclosure register's status ladder. */
export type ContingencyStatus = "DRAFT" | "ACTIVE" | "RESOLVED" | "RETIRED";

/** One disclosure row (the possible-obligation register's own
 * projection — nature/outflow/amount-estimate; NEVER a journal or
 * movement link: a contingency is disclosed, never recognized). */
export interface ContingencyRow {
  id: string;
  code: string;
  nature: string;
  description: string;
  possibleOutflow: ContingencyOutflow;
  /** Canonical numeric string (nullable — a possible obligation may
   * not be reliably estimable, the honest NULL). */
  amountEstimate: string | null;
  currencyCode: string;
  sourceEvidence: string | null;
  status: ContingencyStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const CONTINGENCY_COLUMNS = sql`id, code, nature, description,
  possible_outflow AS "possibleOutflow", amount_estimate::text AS "amountEstimate",
  currency_code AS "currencyCode", source_evidence AS "sourceEvidence",
  status, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertContingencyInput {
  code: string;
  nature: string;
  description: string;
  possibleOutflow: ContingencyOutflow;
  amountEstimate: string | null;
  currencyCode: string;
  sourceEvidence: string;
  createdBy: string | null;
}

/** Inserts the disclosure row as DRAFT under the ambient tenant GUC
 * (THE DISCLOSURE-ONLY LAW: the row carries NO journal, NO movement —
 * a possible obligation is never recognized, whatever its state; the
 * service holds the same law at its own plane). */
export async function insertContingency(
  input: InsertContingencyInput,
): Promise<ContingencyRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO contingencies (
      id, tenant_id, created_by, code, nature, description, possible_outflow,
      amount_estimate, currency_code, source_evidence, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.nature}, ${input.description}, ${input.possibleOutflow},
      ${input.amountEstimate}, ${input.currencyCode}, ${input.sourceEvidence}, 'DRAFT'
    )
    RETURNING ${CONTINGENCY_COLUMNS}
  `);
  return (rows.rows as unknown as ContingencyRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check). */
export async function findContingencyByCode(code: string): Promise<ContingencyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CONTINGENCY_COLUMNS} FROM contingencies c WHERE c.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as ContingencyRow[])[0];
}

export async function findContingencyById(id: string): Promise<ContingencyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CONTINGENCY_COLUMNS} FROM contingencies c WHERE c.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ContingencyRow[])[0];
}

/** The tenant's own disclosure board (the possible-outflow/status axes
 * the disclosure pack groups by). */
export async function listContingencies(filter: {
  possibleOutflow?: ContingencyOutflow;
  status?: ContingencyStatus;
}): Promise<ContingencyRow[]> {
  const conditions: SQL[] = [];
  if (filter.possibleOutflow !== undefined) {
    conditions.push(sql`possible_outflow = ${filter.possibleOutflow}`);
  }
  if (filter.status !== undefined) {
    conditions.push(sql`status = ${filter.status}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${CONTINGENCY_COLUMNS} FROM contingencies${whereClause}
    ORDER BY code
  `);
  return rows.rows as unknown as ContingencyRow[];
}

export interface UpdateContingencyInput {
  nature?: string;
  description?: string;
  possibleOutflow?: ContingencyOutflow;
  amountEstimate?: string | null;
  sourceEvidence?: string;
}

/** The DRAFT-only metadata edit (an ACTIVE row's disclosure facts are
 * frozen behind the register's own review; a re-assessed contingency
 * is a new row, never an edit — the register's own append-only
 * discipline). */
export async function updateContingency(
  id: string,
  input: UpdateContingencyInput,
): Promise<ContingencyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE contingencies SET
      nature = ${input.nature === undefined ? sql`nature` : input.nature},
      description = ${input.description === undefined ? sql`description` : input.description},
      possible_outflow = ${input.possibleOutflow === undefined ? sql`possible_outflow` : input.possibleOutflow},
      amount_estimate = ${input.amountEstimate === undefined ? sql`amount_estimate` : input.amountEstimate},
      source_evidence = ${input.sourceEvidence === undefined ? sql`source_evidence` : input.sourceEvidence},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${CONTINGENCY_COLUMNS}
  `);
  return (rows.rows as unknown as ContingencyRow[])[0];
}

/** The disclosure-activation move (DRAFT → ACTIVE — the row enters the
 * disclosed population; NO journal EVER rides this move by
 * construction). */
export async function activateContingency(
  id: string,
): Promise<ContingencyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE contingencies SET
      status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${CONTINGENCY_COLUMNS}
  `);
  return (rows.rows as unknown as ContingencyRow[])[0];
}

/** The RESOLVED terminal (ACTIVE → RESOLVED — the possible obligation
 * resolved without recognition; the disclosure history stands, never
 * deleted). */
export async function resolveContingency(
  id: string,
): Promise<ContingencyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE contingencies SET
      status = 'RESOLVED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${CONTINGENCY_COLUMNS}
  `);
  return (rows.rows as unknown as ContingencyRow[])[0];
}

/** The DRAFT-only close-out terminal (RETIRED — an UPDATE never a
 * delete; a disclosed contingency's exit is RESOLVED, never a silent
 * retire). */
export async function retireContingency(
  id: string,
): Promise<ContingencyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE contingencies SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${CONTINGENCY_COLUMNS}
  `);
  return (rows.rows as unknown as ContingencyRow[])[0];
}
