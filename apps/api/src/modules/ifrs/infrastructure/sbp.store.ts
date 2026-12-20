/**
 * PHASE-067 (W-306 — T-05, CR-43, L2-07/IFRS 2) — THE SBP STORE: the
 * ONLY reader/writer of the 0261 sbp_plans + sbp_grants registers (the
 * stores-before pattern; every query rides the ambient tenant UoW — RLS
 * preserved by construction, the combination.store precedent verbatim).
 *
 * THE SANCTIONED READ-ONLY PROBE (the islamic-finance store's
 * cross-module read law): the employee-link probe reads the 029/046
 * payroll register's OWN employees row — the grant's employee is its
 * member via the composite (id, tenant_id) FK; the probe is read-only,
 * never a second employee register (the D-16 feed law).
 *
 * THE D-03 REGISTER + LEDGER LAWS at the store floor:
 * - BOTH registers carry their terminals as guarded UPDATEs — RETIRED on
 *   the plans, VESTED/FORFEITED/RETIRED on the grants — and this store
 *   exposes NO delete function by construction (the D-03 register law);
 * - the vesting-condition tracking (conditions_met) is an APPEND-ONLY
 *   jsonb ladder the service extends one row at a time (a met condition
 *   is a fact once recorded);
 * - the recognition + remeasurement surfaces read the POSTING ENGINE'S
 *   OWN JOURNALS (keyed on the sbp_grant INV-013 source keys) — the
 *   sanctioned probes, never a second posting ledger, never a write
 *   (the grants.store precedent verbatim).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs sbp store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The plan register's settlement-class ladder (0261 §1's CHECK — the
 * class decides the journal discipline: the equity class freezes the
 * grant-date fair value [IFRS 2.13], the cash class remeasures through
 * the engine each period). */
export type SbpSettlementType = "EQUITY_SETTLED" | "CASH_SETTLED";

/** The plan register's status ladder (DRAFT → ACTIVE → RETIRED — the
 * terminal is an UPDATE, never a delete). */
export type SbpPlanStatus = "DRAFT" | "ACTIVE" | "RETIRED";

/** The grant register's vesting state machine (DRAFT → ACTIVE → VESTED/
 * FORFEITED; RETIRED the DRAFT-only close-out — the per-grant unvested →
 * vested/forfeited machine across the schedule, 0261 §2's CHECK). */
export type SbpGrantStatus = "DRAFT" | "ACTIVE" | "VESTED" | "FORFEITED" | "RETIRED";

/** One vesting condition on the plan's ladder (0261 §1's
 * vesting_conditions jsonb — the closed type vocabulary: the SERVICE
 * condition rides the vesting period; the PERFORMANCE/MARKET conditions
 * ride the grant's conditions_met tracking). */
export interface SbpVestingCondition {
  type: "SERVICE" | "PERFORMANCE" | "MARKET";
  description: string;
}

/** One recorded met condition on the grant's tracking ladder (0261 §2's
 * conditions_met jsonb — append-only). */
export interface SbpConditionMet {
  condition: string;
  metAt: string;
}

/** One sourced model input (0261 §2's model_inputs jsonb — the D-05
 * worksheet law: every valuation input carries its cited evidence; no
 * fabricated prices ever post). */
export interface SbpModelInput {
  name: string;
  value: string;
  evidence: string;
}

/** One sbp_plans row (the register's own projection — every amount a
 * canonical numeric string, never a JS float). */
export interface SbpPlanRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  description: string;
  settlementType: SbpSettlementType;
  vestingMonths: number;
  vestingConditions: SbpVestingCondition[];
  status: SbpPlanStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One sbp_grants row (the grant register's own projection). */
export interface SbpGrantRow {
  id: string;
  code: string;
  planId: string;
  employeeId: string;
  grantDate: string;
  units: string;
  fairValuePerUnit: string;
  modelInputs: SbpModelInput[];
  sourceEvidence: string;
  vestingStartDate: string | null;
  vestingEndDate: string | null;
  conditionsMet: SbpConditionMet[];
  status: SbpGrantStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

// -- the plans register --------------------------------------------------------

/** The alias-free column fragment (the W-287 lesson: the INSERT/UPDATE
 * RETURNING clauses carry NO table alias). */
const PLAN_COLUMNS = sql`id, code, name, name_ar AS "nameAr", description,
  settlement_type AS "settlementType", vesting_months AS "vestingMonths",
  vesting_conditions AS "vestingConditions", status,
  created_by AS "createdBy", version, created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"`;

export interface InsertSbpPlanInput {
  code: string;
  name: string;
  nameAr: string | null;
  description: string;
  settlementType: SbpSettlementType;
  vestingMonths: number;
  vestingConditions: SbpVestingCondition[];
  createdBy: string | null;
}

export async function insertSbpPlan(input: InsertSbpPlanInput): Promise<SbpPlanRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO sbp_plans (id, tenant_id, code, name, name_ar, description,
      settlement_type, vesting_months, vesting_conditions, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.name},
      ${input.nameAr}, ${input.description}, ${input.settlementType},
      ${input.vestingMonths}, ${JSON.stringify(input.vestingConditions)}::jsonb,
      'DRAFT', ${input.createdBy})
    RETURNING ${PLAN_COLUMNS}
  `);
  return (rows.rows as unknown as SbpPlanRow[])[0]!;
}

export async function findSbpPlanById(id: string): Promise<SbpPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PLAN_COLUMNS} FROM sbp_plans WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as SbpPlanRow[])[0];
}

export async function findSbpPlanByCode(code: string): Promise<SbpPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PLAN_COLUMNS} FROM sbp_plans WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as SbpPlanRow[])[0];
}

/** One plans-board row (the register listing + the grant counts — the
 * in-flight count is the retire act's own floor). */
export interface SbpPlanBoardRow extends SbpPlanRow {
  grantCount: number;
  inFlightCount: number;
}

/** THE PLANS BOARD — the tenant's own plan register with the grant
 * counts (the in-flight count [DRAFT/ACTIVE grants] gates the retire
 * act — a retired plan never strands live grants). */
export async function listSbpPlans(): Promise<SbpPlanBoardRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT p.id, p.code, p.name, p.name_ar AS "nameAr", p.description,
      p.settlement_type AS "settlementType", p.vesting_months AS "vestingMonths",
      p.vesting_conditions AS "vestingConditions", p.status,
      p.created_by AS "createdBy", p.version,
      p.created_at::text AS "createdAt", p.updated_at::text AS "updatedAt",
      (SELECT COUNT(*)::int FROM sbp_grants g WHERE g.plan_id = p.id) AS "grantCount",
      (SELECT COUNT(*)::int FROM sbp_grants g
        WHERE g.plan_id = p.id AND g.status IN ('DRAFT', 'ACTIVE')) AS "inFlightCount"
    FROM sbp_plans p
    ORDER BY p.created_at, p.code
  `);
  return rows.rows as unknown as SbpPlanBoardRow[];
}

/** The guarded DRAFT → ACTIVE flip (the plan's grants issue only on the
 * ACTIVE register — the honest ladder). */
export async function markSbpPlanActive(id: string): Promise<SbpPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE sbp_plans SET status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${PLAN_COLUMNS}
  `);
  return (rows.rows as unknown as SbpPlanRow[])[0];
}

/** The guarded RETIRED terminal (the D-03 register law — an UPDATE,
 * never a delete; the service holds the in-flight floor first). */
export async function markSbpPlanRetired(id: string): Promise<SbpPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE sbp_plans SET status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status IN ('DRAFT', 'ACTIVE')
    RETURNING ${PLAN_COLUMNS}
  `);
  return (rows.rows as unknown as SbpPlanRow[])[0];
}

// -- the grants register ------------------------------------------------------

/** The alias-free column fragment. */
const GRANT_COLUMNS = sql`id, code, plan_id AS "planId", employee_id AS "employeeId",
  grant_date::text AS "grantDate", units::text AS "units",
  fair_value_per_unit::text AS "fairValuePerUnit", model_inputs AS "modelInputs",
  source_evidence AS "sourceEvidence",
  vesting_start_date::text AS "vestingStartDate", vesting_end_date::text AS "vestingEndDate",
  conditions_met AS "conditionsMet", status,
  created_by AS "createdBy", version, created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"`;

export interface InsertSbpGrantInput {
  code: string;
  planId: string;
  employeeId: string;
  grantDate: string;
  units: string;
  fairValuePerUnit: string;
  modelInputs: SbpModelInput[];
  sourceEvidence: string;
  vestingStartDate: string;
  vestingEndDate: string;
  createdBy: string | null;
}

export async function insertSbpGrant(input: InsertSbpGrantInput): Promise<SbpGrantRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO sbp_grants (id, tenant_id, code, plan_id, employee_id, grant_date,
      units, fair_value_per_unit, model_inputs, source_evidence,
      vesting_start_date, vesting_end_date, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code},
      ${input.planId}, ${input.employeeId}, ${input.grantDate},
      ${input.units}, ${input.fairValuePerUnit},
      ${JSON.stringify(input.modelInputs)}::jsonb, ${input.sourceEvidence},
      ${input.vestingStartDate}, ${input.vestingEndDate}, 'DRAFT', ${input.createdBy})
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0]!;
}

export async function findSbpGrantById(id: string): Promise<SbpGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GRANT_COLUMNS} FROM sbp_grants WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0];
}

export async function findSbpGrantByCode(code: string): Promise<SbpGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GRANT_COLUMNS} FROM sbp_grants WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0];
}

/** One grants-board row (the register listing + the plan join — the
 * settlement class decides the journal discipline on every surface). */
export interface SbpGrantBoardRow extends SbpGrantRow {
  planCode: string;
  planName: string;
  settlementType: SbpSettlementType;
  planStatus: SbpPlanStatus;
  /** The posted vesting-slice rows (the engine's OWN journals — the
   * manual ladder's own progress count). */
  postedSlices: number;
  /** The grant's schedule rows (the pure computation's own height —
   * plan.vesting_months). */
  scheduleRows: number;
}

/** THE GRANTS BOARD — the tenant's own grant register with the plan
 * join + the posted-slice progress fold (the engine's OWN journals
 * keyed on the sbp_grant source keys, never a second ledger). */
export async function listSbpGrants(): Promise<SbpGrantBoardRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT g.id, g.code, g.plan_id AS "planId", g.employee_id AS "employeeId",
      g.grant_date::text AS "grantDate", g.units::text AS "units",
      g.fair_value_per_unit::text AS "fairValuePerUnit", g.model_inputs AS "modelInputs",
      g.source_evidence AS "sourceEvidence",
      g.vesting_start_date::text AS "vestingStartDate",
      g.vesting_end_date::text AS "vestingEndDate",
      g.conditions_met AS "conditionsMet", g.status,
      g.created_by AS "createdBy", g.version,
      g.created_at::text AS "createdAt", g.updated_at::text AS "updatedAt",
      p.code AS "planCode", p.name AS "planName",
      p.settlement_type AS "settlementType", p.status AS "planStatus",
      p.vesting_months AS "scheduleRows",
      (SELECT COUNT(*)::int FROM journal_entries e
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'sbp_grant' AND e.source_id = g.id
          AND e.operation LIKE 'recognize_%') AS "postedSlices"
    FROM sbp_grants g
    JOIN sbp_plans p ON p.id = g.plan_id AND p.tenant_id = g.tenant_id
    ORDER BY g.created_at, g.code
  `);
  return rows.rows as unknown as SbpGrantBoardRow[];
}

/** The guarded DRAFT → ACTIVE flip (the recognition act's own first
 * step — the journal + this flip land in the SAME ambient transaction,
 * the grants markGrantRecognized precedent). */
export async function markSbpGrantActive(id: string): Promise<SbpGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE sbp_grants SET status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0];
}

/** The guarded ACTIVE → VESTED flip (the vesting act's own terminal —
 * the schedule complete + every condition met, the service's floors
 * first). */
export async function markSbpGrantVested(id: string): Promise<SbpGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE sbp_grants SET status = 'VESTED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0];
}

/** The guarded ACTIVE → FORFEITED flip (the forfeiture act's own
 * terminal — the reversal journal + this flip land in the SAME ambient
 * transaction; the vested slices' journals NEVER touch). */
export async function markSbpGrantForfeited(id: string): Promise<SbpGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE sbp_grants SET status = 'FORFEITED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0];
}

/** The DRAFT-only close-out terminal (an UPDATE, never a delete — a
 * never-recognized grant leaves ZERO journals behind, the honest
 * retire; the recognized grant's undo is the forfeiture reversal,
 * never a silent retire). */
export async function markSbpGrantRetired(id: string): Promise<SbpGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE sbp_grants SET status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0];
}

/** THE VESTING-CONDITION TRACKING's append (the conditions_met jsonb
 * grows one row at a time — a met condition is a fact once recorded;
 * the service holds the unknown/already-met floors first). */
export async function appendSbpConditionMet(
  id: string,
  conditionsMet: SbpConditionMet[],
): Promise<SbpGrantRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE sbp_grants SET
      conditions_met = ${JSON.stringify(conditionsMet)}::jsonb,
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status IN ('DRAFT', 'ACTIVE')
    RETURNING ${GRANT_COLUMNS}
  `);
  return (rows.rows as unknown as SbpGrantRow[])[0];
}

// ---------------------------------------------------------------------------
// The sanctioned read-only probes (the grants.store precedent verbatim):
// the posted-slice progress + the cash-settled liability fold read the
// POSTING ENGINE'S OWN JOURNALS keyed on the sbp_grant source keys
// (`sbp_grant:{id}:recognize_{seq}` · `…:remeasure_{seq}` · `…:forfeit`) —
// never a second posting ledger, never a write. The EXPENSE leg of each
// journal is identified by the account carrying the SBP_EXPENSE purpose
// mapping AS OF the entry's own date (the account_purposes
// effective-dated register — the W-305 CONTINGENT_LIABILITY_LEG pattern);
// the LIABILITY leg by the SBP_LIABILITY purpose (the cash-settled class).
// ---------------------------------------------------------------------------

/** The vesting-slice journal's EXPENSE-LEG IDENTIFIER (the AS-OF purpose
 * probe — the account carrying the SBP_EXPENSE purpose mapping whose
 * effective window covers the entry's own date). */
const SBP_EXPENSE_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'SBP_EXPENSE'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** The remeasurement journal's LIABILITY-LEG IDENTIFIER (the AS-OF
 * purpose probe — the account carrying the SBP_LIABILITY purpose
 * mapping whose effective window covers the entry's own date). */
const SBP_LIABILITY_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'SBP_LIABILITY'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** One posted vesting-slice row (the engine's OWN journal — the manual
 * ladder's own progress projection; the expense leg's DEBIT amount is
 * the slice's recognized expense). */
export interface SbpPostedSliceRow {
  entryId: string;
  entryNo: string | null;
  entryDate: string;
  seq: number;
  /** The slice's recognized expense — the EXPENSE leg's DEBIT amount
   * over the engine's OWN journal (the forfeiture reversal's own
   * source, never a re-derivation). */
  amount: string;
}

/** THE POSTED-SLICE PROBE — the grant's own posted vesting-slice
 * journals in seq order (the source keys sbp_grant:{id}:recognize_{seq}
 * — INV-013 single-use per row; the manual ladder's own posted/pending
 * derivation + the forfeiture reversal's own source). */
export async function listPostedSbpSlices(grantId: string): Promise<SbpPostedSliceRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT e.id AS "entryId", e.entry_no AS "entryNo", e.entry_date::text AS "entryDate",
      SUBSTRING(e.operation FROM LENGTH('recognize_') + 1)::int AS "seq",
      COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END), 0)::text AS "amount"
    FROM journal_entries e
    LEFT JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
      AND ${SBP_EXPENSE_LEG}
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'sbp_grant' AND e.source_id = ${grantId}
      AND e.operation LIKE 'recognize_%'
    GROUP BY e.id, e.entry_no, e.entry_date, e.operation
    ORDER BY e.operation
  `);
  return rows.rows as unknown as SbpPostedSliceRow[];
}

/** The cash-settled liability fold's own shape (the SQL's own fold over
 * the engine's OWN journals — never a mutated column). */
export interface SbpLiabilityFold {
  /** The cash-settled liability's current carrying = Σ the posted
   * liability-leg movements (CR − DR) across the grant's OWN journals
   * (the vesting slices + the remeasurements + the forfeiture
   * reversal — every liability-leg line nets). */
  carrying: string;
  /** The remeasurement ladder's own height (the next run's seq is this
   * + 1 — the W-305 remeasure_{seq} pattern). */
  runCount: number;
}

/** THE CASH-SETTLED LIABILITY FOLD — Σ the posted liability-leg
 * movements (CR − DR) over the engine's OWN journals + the remeasurement
 * run count (the fold never fabricates a row — the caller resolves the
 * grant's existence first; the W-305 foldContingentCarrying precedent). */
export async function foldSbpLiability(grantId: string): Promise<SbpLiabilityFold> {
  const rows = await tenantTx().execute<{ carrying: string; runCount: number }>(sql`
    SELECT
      (COALESCE((SELECT SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE -l.amount END)
        FROM journal_entries e
        JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'sbp_grant' AND e.source_id = ${grantId}
          AND ${SBP_LIABILITY_LEG}), 0))::text AS "carrying",
      (SELECT COUNT(*)::int FROM journal_entries e
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'sbp_grant' AND e.source_id = ${grantId}
          AND e.operation LIKE 'remeasure_%') AS "runCount"
  `);
  return (rows.rows as unknown as SbpLiabilityFold[])[0]!;
}

/** One remeasurement-run row (the engine's OWN journal — the runs
 * ledger's projection; the movement is the signed liability leg). */
export interface SbpRemeasurementRunRow {
  entryId: string;
  entryNo: string | null;
  entryDate: string;
  operation: string;
  movement: string;
  description: string | null;
}

/** THE RUNS LEDGER — the grant's own remeasurement journals in run order
 * (the engine's OWN journals keyed on the remeasure_{seq} ladder,
 * read-only; the cash-settled surface's own history). */
export async function listSbpRemeasurementRuns(
  grantId: string,
): Promise<SbpRemeasurementRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT e.id AS "entryId", e.entry_no AS "entryNo", e.entry_date::text AS "entryDate",
      e.operation, e.description,
      COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE -l.amount END), 0)::text AS "movement"
    FROM journal_entries e
    LEFT JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
      AND ${SBP_LIABILITY_LEG}
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'sbp_grant' AND e.source_id = ${grantId}
      AND e.operation LIKE 'remeasure_%'
    GROUP BY e.id, e.entry_no, e.entry_date, e.operation, e.description
    ORDER BY e.created_at, e.id
  `);
  return rows.rows as unknown as SbpRemeasurementRunRow[];
}

// -- the sanctioned read-only cross-module probe (the D-16 feed law) ------------

/** THE EMPLOYEE-LINK PROBE — the 029/046 payroll register's OWN employees
 * row (read-only — the composite FK's own party; never a second employee
 * register, never a write; the combination.store groupEntityExists
 * precedent). */
export async function findSbpEmployee(employeeId: string): Promise<
  { id: string; code: string; name: string } | undefined
> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name FROM employees WHERE id = ${employeeId} LIMIT 1
  `);
  return (rows.rows as unknown as { id: string; code: string; name: string }[])[0];
}
