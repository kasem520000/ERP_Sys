/**
 * PHASE-066 (W-288 — T-03, CR-42, L2-02/IAS 20) — the government-grants
 * store: the ONLY reader/writer of the 0249 government_grants register
 * (the stores-before pattern; every query rides the ambient tenant UoW —
 * RLS preserved by construction, the related-party.store +
 * islamic-finance.store precedents verbatim).
 *
 * THE SANCTIONED READ-ONLY PROBES (the islamic-finance store's own law —
 * the cross-module read pattern, §6; the trade.store nextLcFeeSequence
 * precedent): the release ladder + the BR-111 forfeiture flip derive
 * their progress from THE POSTING ENGINE'S OWN JOURNALS — the
 * journal_entries/journal_lines reads are keyed on the grants' source
 * keys (`government_grant:{id}:recognize` / `:release_{seq}` /
 * `:forfeit`), never a second posting ledger, never a write, and never a
 * journal_lines read outside the engine's own source-keyed rows. The
 * acceptance criterion's own letter: the balance check rides the
 * engine's own journals.
 *
 * THE D-03 REGISTER LAW: the register carries FORFEITED/RETIRED as
 * terminal UPDATEs — this store exposes NO delete function by
 * construction; the status ladder's every move is a guarded UPDATE (the
 * WHERE clause is the ladder's own floor; the 0249 CHECK is the final
 * belt).
 */
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs grants store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The per-grant recognition-method election (IAS 20; 0249's CHECK
 * vocabulary — the election is a METHOD, never an account pick). */
export type GrantRecognitionMethod = "DEFERRED_INCOME" | "DEDUCTION_FROM_ASSET";

/** The register's status ladder (D-03: FORFEITED + RETIRED are the
 * terminals; the terminals are UPDATEs, never deletes). */
export type GrantStatus = "DRAFT" | "ACTIVE" | "FORFEITED" | "RETIRED";

/** The condition ladder (the BR-111 forfeiture flip's own input axis —
 * PENDING while the conditions hold, MET once satisfied, BREACHED when
 * they fail; 0249's CHECK vocabulary). */
export type GrantConditionStatus = "PENDING" | "MET" | "BREACHED";

/** One condition-tracking row (the met/unmet flag the forfeiture-risk
 * watch rides). */
export interface GrantConditionItem {
  code: string;
  description: string;
  met: boolean;
}

/** The conditions jsonb's own shape (0249's DEFAULT '{}'::jsonb — the
 * empty tracking object carries no items). */
export interface GrantConditions {
  items: readonly GrantConditionItem[];
}

/** One register row (the register's own projection). */
export interface GovernmentGrantRow {
  id: string;
  code: string;
  grantor: string;
  description: string;
  /** Canonical numeric string (numeric(19,4) — never a JS float). */
  amount: string;
  currencyCode: string;
  recognitionMethod: GrantRecognitionMethod;
  vestingMonths: number | null;
  conditions: GrantConditions | null;
  conditionStatus: GrantConditionStatus;
  forfeitureRisk: boolean;
  /** The D-05 evidence citation (present by law — the service floor). */
  sourceEvidence: string | null;
  status: GrantStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const GRANT_COLUMNS = sql`id, code, grantor, description, amount::text AS "amount",
  currency_code AS "currencyCode", recognition_method AS "recognitionMethod",
  vesting_months AS "vestingMonths", conditions, condition_status AS "conditionStatus",
  forfeiture_risk AS "forfeitureRisk", source_evidence AS "sourceEvidence",
  status, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertGrantInput {
  code: string;
  grantor: string;
  description: string;
  amount: string;
  currencyCode: string;
  recognitionMethod: GrantRecognitionMethod;
  vestingMonths: number | null;
  conditions: GrantConditions;
  forfeitureRisk: boolean;
  sourceEvidence: string;
  createdBy: string | null;
}

/** Inserts the register row as DRAFT under the ambient tenant GUC (the
 * authoring act's own shape — the recognition is the posting act's,
 * never the insert's). */
export async function insertGrant(input: InsertGrantInput): Promise<GovernmentGrantRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO government_grants (
      id, tenant_id, created_by, code, grantor, description, amount,
      currency_code, recognition_method, vesting_months, conditions,
      condition_status, forfeiture_risk, source_evidence, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.grantor}, ${input.description}, ${input.amount},
      ${input.currencyCode}, ${input.recognitionMethod}, ${input.vestingMonths},
      ${JSON.stringify(input.conditions)}::jsonb, 'PENDING', ${input.forfeitureRisk},
      ${input.sourceEvidence}, 'DRAFT'
    )
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as GovernmentGrantRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findGrantByCode(code: string): Promise<GovernmentGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GRANT_COLUMNS} FROM government_grants g WHERE g.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as GovernmentGrantRow[])[0];
}

export async function findGrantById(id: string): Promise<GovernmentGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GRANT_COLUMNS} FROM government_grants g WHERE g.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as GovernmentGrantRow[])[0];
}

/** The tenant's own grant board (the register's listing — newest first;
 * the filters are parameterized fragments, never a NULL-parameter dance
 * and never a sql.raw string — the related-party store's shape). */
export async function listGrants(filter: {
  status?: GrantStatus;
  recognitionMethod?: GrantRecognitionMethod;
  conditionStatus?: GrantConditionStatus;
}): Promise<GovernmentGrantRow[]> {
  const conditions: SQL[] = [];
  if (filter.status !== undefined) {
    conditions.push(sql`status = ${filter.status}`);
  }
  if (filter.recognitionMethod !== undefined) {
    conditions.push(sql`recognition_method = ${filter.recognitionMethod}`);
  }
  if (filter.conditionStatus !== undefined) {
    conditions.push(sql`condition_status = ${filter.conditionStatus}`);
  }
  const whereClause =
    conditions.length === 0 ? sql`` : sql` WHERE ${sql.join(conditions, sql` AND `)}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${GRANT_COLUMNS} FROM government_grants${whereClause}
    ORDER BY created_at DESC
  `);
  return rows.rows as unknown as GovernmentGrantRow[];
}

export interface UpdateGrantInput {
  grantor?: string;
  description?: string;
  conditions?: GrantConditions;
  forfeitureRisk?: boolean;
  sourceEvidence?: string;
  vestingMonths?: number | null;
}

/**
 * The DRAFT-only metadata edit (the authoring plane's own shape: an
 * ACTIVE row's facts are frozen behind its posted journals — the
 * guarded WHERE clause holds the ladder; the service surfaces the
 * typed ladder refusal when no row comes back).
 */
export async function updateGrant(
  id: string,
  input: UpdateGrantInput,
): Promise<GovernmentGrantRow | undefined> {
  // undefined = leave the column as-is; null/a value = set it (the
  // explicit-undefined law — never a ?? chain that would swallow a
  // deliberate null clear).
  const rows = await tenantTx().execute(sql`
    UPDATE government_grants SET
      grantor = ${input.grantor === undefined ? sql`grantor` : input.grantor},
      description = ${input.description === undefined ? sql`description` : input.description},
      conditions = ${input.conditions === undefined ? sql`conditions` : sql`${JSON.stringify(input.conditions)}::jsonb`},
      forfeiture_risk = ${input.forfeitureRisk === undefined ? sql`forfeiture_risk` : input.forfeitureRisk},
      source_evidence = ${input.sourceEvidence === undefined ? sql`source_evidence` : input.sourceEvidence},
      vesting_months = ${input.vestingMonths === undefined ? sql`vesting_months` : input.vestingMonths},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as GovernmentGrantRow[])[0];
}

/**
 * THE RECOGNITION ACT's guarded move (DRAFT → ACTIVE — the posting
 * service's journal and this flip land in the SAME ambient transaction:
 * a failed posting rolls the flip back with it, zero partial states).
 */
export async function markGrantRecognized(
  id: string,
): Promise<GovernmentGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE government_grants SET
      status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as GovernmentGrantRow[])[0];
}

/**
 * THE BR-111 FORFEITURE FLIP's guarded move (ACTIVE → FORFEITED — the
 * terminal UPDATE, never a delete; the reversal journal and this flip
 * land in the SAME ambient transaction).
 */
export async function markGrantForfeited(
  id: string,
): Promise<GovernmentGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE government_grants SET
      status = 'FORFEITED', condition_status = 'BREACHED',
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as GovernmentGrantRow[])[0];
}

/** The DRAFT-only close-out terminal (an UPDATE, never a delete — a
 * never-recognized grant leaves ZERO journals behind, the honest
 * retire; the recognized grant's undo is the forfeiture reversal,
 * never a silent retire). */
export async function markGrantRetired(
  id: string,
): Promise<GovernmentGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE government_grants SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as GovernmentGrantRow[])[0];
}

// ---------------------------------------------------------------------------
// The sanctioned read-only probes (the posting engine's OWN journals —
// the trade.store nextLcFeeSequence precedent; keyed on the grants'
// INV-013 source keys, never a second posting ledger, never a write).
// ---------------------------------------------------------------------------

/** One line of the engine's own journal (the probe's projection). */
export interface GrantJournalLineRow {
  accountId: string;
  direction: "DEBIT" | "CREDIT";
  /** Canonical numeric string (numeric(19,4) — never a JS float). */
  amount: string;
}

/** The recognition journal's own shape (the source key
 * `government_grant:{id}:recognize` — the entry the recognize act
 * posted through the engine; the DEDUCTION_FROM_ASSET forfeiture
 * derives its netting account from the CREDIT line here). */
export interface GrantRecognitionJournal {
  entryId: string;
  entryNo: string;
  entryDate: string;
  lines: readonly GrantJournalLineRow[];
}

/** THE RECOGNITION PROBE: the grant's recognition journal with its
 * lines (undefined = no posted recognition — the forfeiture flip's
 * typed BR-111 refusal fires on exactly this absence). */
export async function findGrantRecognitionJournal(
  grantId: string,
): Promise<GrantRecognitionJournal | undefined> {
  const rows = await tenantTx().execute<{
    entryId: string;
    entryNo: string;
    entryDate: string;
    accountId: string;
    direction: "DEBIT" | "CREDIT";
    amount: string;
  }>(sql`
    SELECT e.id AS "entryId", e.entry_no AS "entryNo", e.entry_date::text AS "entryDate",
           l.account_id AS "accountId", l.direction, l.amount::text AS "amount"
    FROM journal_entries e
    JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'government_grant' AND e.source_id = ${grantId}
      AND e.operation = 'recognize'
    ORDER BY l.line_no
  `);
  const lines = rows.rows as unknown as {
    entryId: string;
    entryNo: string;
    entryDate: string;
    accountId: string;
    direction: "DEBIT" | "CREDIT";
    amount: string;
  }[];
  if (lines.length === 0) {
    return undefined;
  }
  const first = lines[0]!;
  return {
    entryId: first.entryId,
    entryNo: first.entryNo,
    entryDate: first.entryDate,
    lines: lines.map((line) => ({
      accountId: line.accountId,
      direction: line.direction,
      amount: line.amount,
    })),
  };
}

/** THE RELEASE-PROGRESS PROBE: the posted release rows (the source
 * keys `government_grant:{id}:release_{seq}` — INV-013 single-use per
 * row [the fee_{seq} house precedent]; the manual ladder's own posted/pending derivation, the
 * engine's own journals, the entry nos the auditability trail). */
export async function listPostedReleases(
  grantId: string,
): Promise<{ seq: number; entryNo: string | null }[]> {
  const rows = await tenantTx().execute<{ operation: string; entryNo: string | null }>(sql`
    SELECT operation, entry_no AS "entryNo" FROM journal_entries
    WHERE tenant_id = erp.current_tenant_id()
      AND source_type = 'government_grant' AND source_id = ${grantId}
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

/** THE RELEASED-TOTAL PROBE: Σ the DEBIT legs of the grant's posted
 * release journals (the deferred-income released to grant income
 * to-date — the BR-111 forfeiture flip's clawback leg derives from
 * THIS sum, the engine's own journals; "0" when nothing released). */
export async function sumReleasedGrantDebits(grantId: string): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(l.amount), 0)::text AS "total"
    FROM journal_entries e
    JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'government_grant' AND e.source_id = ${grantId}
      AND e.operation LIKE 'release_%' AND l.direction = 'DEBIT'
  `);
  return (rows.rows as unknown as { total: string }[])[0]!.total;
}

/** THE ASSET-LINK PROBE (the DEDUCTION_FROM_ASSET election's netting
 * target — the accounts register's own row: id/code/name/type/status/
 * isPostable, read-only; the islamic-finance store's
 * findAccountsForIslamicFinance precedent). */
export async function findGrantLinkedAccount(accountId: string): Promise<{
  id: string;
  code: string;
  name: string;
  type: string;
  status: string;
  isPostable: boolean;
} | undefined> {
  const rows = await tenantTx().execute<{
    id: string;
    code: string;
    name: string;
    type: string;
    status: string;
    isPostable: boolean;
  }>(sql`
    SELECT id, code, name, type, status, is_postable AS "isPostable"
    FROM accounts WHERE id = ${accountId} LIMIT 1
  `);
  return (rows.rows as unknown as {
    id: string;
    code: string;
    name: string;
    type: string;
    status: string;
    isPostable: boolean;
  }[])[0];
}
