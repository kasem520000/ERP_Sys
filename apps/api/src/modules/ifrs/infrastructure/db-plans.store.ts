/**
 * PHASE-067 (W-307 — T-06, CR-43, L2-08/IAS 19) — THE DB-PLANS STORE: the
 * ONLY reader/writer of the 0262 IAS 19 trio (db_plans +
 * actuarial_assumptions + actuarial_runs — the stores-before pattern; every
 * query rides the ambient tenant UoW — RLS preserved by construction, the
 * sbp.store precedent verbatim).
 *
 * THE WAVE SEAM (the master plan's W-307/W-308 division, disclosed): the
 * W-307 service carries the plan register + THE NET-DB-LIABILITY
 * COMPUTATION (the run act — the G-87 journals + the append-only run rows);
 * the assumption register's AUTHORING/VERSIONING act (the superseding-
 * versions ladder, the RETIRED terminal) + the run-history board + the
 * ±reasonable-shift sensitivity plane land at the W-308 writer
 * (ifrs.actuarial.manage — ActuarialService). THIS store owns the
 * row-level access plane for ALL THREE tables (the 0262 trio's only
 * door): the W-307 service consumes the assumption register READ-ONLY
 * (findActiveActuarialAssumption — the run's own snapshot source), and
 * the W-308 service authors it (the DRAFT row-writer + the guarded
 * supersede act + the RETIRED terminal + the board reads below). The
 * ±sensitivity write itself rides THE RUN INSERT (insertActuarialRun —
 * the append-only ledger is INSERT + SELECT only, so the disclosure is
 * written exactly once, at the fact's own birth).
 *
 * THE SANCTIONED READ-ONLY PROBES (the grants.store law verbatim):
 * - **THE D-16 PAYROLL EOS FEED** (the 029/046 registers' OWN data — the
 *   feed, never a duplication): the reconciliation probe reads the
 *   eosb_calculations register's OWN latest row per employee (the 046
 *   computation evidence — the entitlement + the provision balance) —
 *   read-only, never a write, never a second EOS register;
 * - the position folds read the POSTING ENGINE'S OWN JOURNALS (keyed on
 *   the db_plan INV-013 source keys: `db_plan:{id}:run_{seq}` ·
 *   `…:remeasure_{seq}`) — never a second posting ledger, never a write.
 *
 * THE D-03 REGISTER + LEDGER LAWS at the store floor:
 * - the plan register carries its terminals as guarded UPDATEs — ACTIVE →
 *   CLOSED → RETIRED (the DRAFT-only arm retires directly) — and this
 *   store exposes NO delete function by construction;
 * - actuarial_runs is APPEND-ONLY (INSERT + SELECT only — the run-history
 *   fact ledger; a run row is a fact, re-runs are NEW rows, never edits);
 * - the assumption register's row-writer exists for the W-308 authoring
 *   act + the spec fixtures (the store is the 0262 trio's only door —
 *   never a service-plane authoring act this wave).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs db-plans store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The plan register's status ladder (DRAFT → ACTIVE → CLOSED → RETIRED —
 * the wind-down law: an ACTIVE plan CLOSES before it retires; the
 * terminals are UPDATEs, never deletes — the D-03 register law; 0262 §1's
 * CHECK). */
export type DbPlanStatus = "DRAFT" | "ACTIVE" | "CLOSED" | "RETIRED";

/** The assumption register's status ladder (0262 §2's CHECK — the ACTIVE
 * version is the run-time resolution's own anchor, ONE per plan per the
 * partial unique index). */
export type ActuarialAssumptionStatus = "DRAFT" | "ACTIVE" | "RETIRED";

/** The run-history ledger's status ladder (0262 §3's CHECK — COMPLETED ⇔
 * the engine journal present; the REFUSED arm stays available for the
 * W-308 sensitivity plane, this wave's acts land COMPLETED or refuse with
 * ZERO residue). */
export type ActuarialRunStatus = "DRAFT" | "COMPLETED" | "REFUSED";

/** One db_plans row (the register's own projection — the benefit formula
 * per plan, the register computes it never advises). */
export interface DbPlanRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  description: string;
  benefitFormula: string;
  currencyCode: string;
  status: DbPlanStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One actuarial_assumptions row (the READ-ONLY consumption projection —
 * the versioned assumption register's own shape; the W-308 writer authors
 * it, the run consumes it + freezes its snapshot). */
export interface ActuarialAssumptionRow {
  id: string;
  code: string;
  planId: string;
  effectiveFrom: string;
  discountRate: string;
  salaryGrowthRate: string;
  mortalityTable: string;
  turnoverRate: string;
  sourceEvidence: string;
  status: ActuarialAssumptionStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One actuarial_runs row (the append-only run-history ledger's own
 * projection — the computed service cost / net interest / remeasurement
 * trio + the engine journal link + the frozen assumptions snapshot +
 * the persisted ±sensitivity disclosure [W-308's own write — `[]` until
 * the run act carries the actuary's shifted table]). */
export interface ActuarialRunRow {
  id: string;
  code: string;
  planId: string;
  assumptionsId: string;
  asOf: string;
  status: ActuarialRunStatus;
  serviceCost: string;
  netInterest: string;
  remeasurement: string;
  journalId: string | null;
  assumptionsSnapshot: Record<string, unknown>;
  /** The ±reasonable-shift sensitivity disclosure as persisted at run
   * time (the disclosure's own source — 0262 §3's own letter; `[]` for a
   * run without the actuary's shifted table). */
  sensitivityResults: unknown;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

// -- the plans register --------------------------------------------------------

/** The alias-free column fragment (the W-287 lesson: the INSERT/UPDATE
 * RETURNING clauses carry NO table alias). */
const PLAN_COLUMNS = sql`id, code, name, name_ar AS "nameAr", description,
  benefit_formula AS "benefitFormula", currency_code AS "currencyCode", status,
  created_by AS "createdBy", version, created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"`;

export interface InsertDbPlanInput {
  code: string;
  name: string;
  nameAr: string | null;
  description: string;
  benefitFormula: string;
  currencyCode: string;
  createdBy: string | null;
}

export async function insertDbPlan(input: InsertDbPlanInput): Promise<DbPlanRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO db_plans (id, tenant_id, code, name, name_ar, description,
      benefit_formula, currency_code, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.name},
      ${input.nameAr}, ${input.description}, ${input.benefitFormula},
      ${input.currencyCode}, 'DRAFT', ${input.createdBy})
    RETURNING ${PLAN_COLUMNS}
  `);
  return (rows.rows as unknown as DbPlanRow[])[0]!;
}

export async function findDbPlanById(id: string): Promise<DbPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PLAN_COLUMNS} FROM db_plans WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as DbPlanRow[])[0];
}

export async function findDbPlanByCode(code: string): Promise<DbPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PLAN_COLUMNS} FROM db_plans WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as DbPlanRow[])[0];
}

/** One plans-board row (the register listing + the run count — the
 * closed-plan watch list's own axis, 0262 §1's own probe). */
export interface DbPlanBoardRow extends DbPlanRow {
  /** The plan's own valuation runs (the append-only run-history ledger's
   * rows — every status). */
  runCount: number;
}

/** THE PLANS BOARD — the tenant's own plan register with the run counts
 * (the console listing + the closed-plan watch list). */
export async function listDbPlans(): Promise<DbPlanBoardRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT p.id, p.code, p.name, p.name_ar AS "nameAr", p.description,
      p.benefit_formula AS "benefitFormula", p.currency_code AS "currencyCode",
      p.status, p.created_by AS "createdBy", p.version,
      p.created_at::text AS "createdAt", p.updated_at::text AS "updatedAt",
      (SELECT COUNT(*)::int FROM actuarial_runs r WHERE r.plan_id = p.id) AS "runCount"
    FROM db_plans p
    ORDER BY p.created_at, p.code
  `);
  return rows.rows as unknown as DbPlanBoardRow[];
}

/** The guarded DRAFT → ACTIVE flip (the plan's valuation runs compute only
 * on the ACTIVE register — the honest ladder). */
export async function markDbPlanActive(id: string): Promise<DbPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE db_plans SET status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${PLAN_COLUMNS}
  `);
  return (rows.rows as unknown as DbPlanRow[])[0];
}

/** The guarded ACTIVE → CLOSED terminal (the no-new-runs wind-down — the
 * D-03 register law: an UPDATE, never a delete; the service holds the
 * honest ladder first). */
export async function markDbPlanClosed(id: string): Promise<DbPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE db_plans SET status = 'CLOSED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${PLAN_COLUMNS}
  `);
  return (rows.rows as unknown as DbPlanRow[])[0];
}

/** The guarded RETIRED terminal (the full wind-down ladder: CLOSED retires
 * — an ACTIVE plan closes first; a never-activated DRAFT retires
 * directly — the honest close-out, never a delete). */
export async function markDbPlanRetired(id: string): Promise<DbPlanRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE db_plans SET status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status IN ('DRAFT', 'CLOSED')
    RETURNING ${PLAN_COLUMNS}
  `);
  return (rows.rows as unknown as DbPlanRow[])[0];
}

// -- the assumption register's authoring plane (the W-308 writer) ----------
// PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19): the versioned authoring
// act lands HERE — the DRAFT row-writer, the one-active SUPERSEDE act
// (two ordered statements on the SAME ambient tenant transaction: the
// currently-ACTIVE version RETIRES, then the DRAFT activates — the
// 0262 §2 partial unique index `uq_actuarial_assumptions_plan_active` is
// the law's own final belt), the RETIRED terminal (an UPDATE, never a
// delete — the D-03 register law), the version-walk board, and the
// run-history board reads (the append-only ledger's read plane).

/** The alias-free column fragment. */
const ASSUMPTION_COLUMNS = sql`id, code, plan_id AS "planId",
  effective_from::text AS "effectiveFrom", discount_rate::text AS "discountRate",
  salary_growth_rate::text AS "salaryGrowthRate", mortality_table AS "mortalityTable",
  turnover_rate::text AS "turnoverRate", source_evidence AS "sourceEvidence", status,
  created_by AS "createdBy", version, created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"`;

/** **THE ACTIVE-VERSION PROBE** — the plan's ONE ACTIVE assumption set
 * (0262 §2's partial unique index guarantees the singleton; the run's own
 * resolution anchor + the snapshot's own source — consumed READ-ONLY this
 * wave; the authoring/versioning act lands at W-308). */
export async function findActiveActuarialAssumption(
  planId: string,
): Promise<ActuarialAssumptionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ASSUMPTION_COLUMNS} FROM actuarial_assumptions
    WHERE plan_id = ${planId} AND status = 'ACTIVE'
    ORDER BY effective_from DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as ActuarialAssumptionRow[])[0];
}

export interface InsertActuarialAssumptionInput {
  code: string;
  planId: string;
  effectiveFrom: string;
  discountRate: string;
  salaryGrowthRate: string;
  mortalityTable: string;
  turnoverRate: string;
  sourceEvidence: string;
  createdBy: string | null;
}

/** The assumption register's plain row-writer (the 0262 trio's only door —
 * the spec fixtures' sanctioned path: lands ACTIVE directly, the W-307
 * DB-spec fixture class; NEVER called by the W-308 service — its authoring
 * act lands DRAFT and reaches ACTIVE only through the guarded supersede
 * act below). */
export async function insertActuarialAssumption(
  input: InsertActuarialAssumptionInput,
): Promise<ActuarialAssumptionRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO actuarial_assumptions (id, tenant_id, code, plan_id, effective_from,
      discount_rate, salary_growth_rate, mortality_table, turnover_rate,
      source_evidence, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.planId},
      ${input.effectiveFrom}, ${input.discountRate}, ${input.salaryGrowthRate},
      ${input.mortalityTable}, ${input.turnoverRate}, ${input.sourceEvidence},
      'ACTIVE', ${input.createdBy})
    RETURNING ${ASSUMPTION_COLUMNS}
  `);
  return (rows.rows as unknown as ActuarialAssumptionRow[])[0]!;
}

/** The authoring act's own input shape (the same columns — the DRAFT
 * row-writer's own spelling, the W-307 plain row-writer's sibling). */
export type InsertActuarialAssumptionDraftInput = InsertActuarialAssumptionInput;

/** **THE AUTHORING ACT'S ROW-WRITER (W-308)** — the superseding version
 * lands DRAFT (never ACTIVE directly: the one-active law is reached only
 * through the guarded supersede act; a DRAFT row never touches the
 * partial unique index by construction). */
export async function insertActuarialAssumptionDraft(
  input: InsertActuarialAssumptionDraftInput,
): Promise<ActuarialAssumptionRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO actuarial_assumptions (id, tenant_id, code, plan_id, effective_from,
      discount_rate, salary_growth_rate, mortality_table, turnover_rate,
      source_evidence, status, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.planId},
      ${input.effectiveFrom}, ${input.discountRate}, ${input.salaryGrowthRate},
      ${input.mortalityTable}, ${input.turnoverRate}, ${input.sourceEvidence},
      'DRAFT', ${input.createdBy})
    RETURNING ${ASSUMPTION_COLUMNS}
  `);
  return (rows.rows as unknown as ActuarialAssumptionRow[])[0]!;
}

export async function findActuarialAssumptionById(
  id: string,
): Promise<ActuarialAssumptionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ASSUMPTION_COLUMNS} FROM actuarial_assumptions WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ActuarialAssumptionRow[])[0];
}

/** The exact-code lookup (the authoring act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findActuarialAssumptionByCode(
  code: string,
): Promise<ActuarialAssumptionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ASSUMPTION_COLUMNS} FROM actuarial_assumptions WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as ActuarialAssumptionRow[])[0];
}

/** **THE VERSION WALK** — the plan's assumption history, time-ordered (the
 * disclosure's own axis; 0262 §2's own probe). */
export async function listActuarialAssumptions(
  planId: string,
): Promise<ActuarialAssumptionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ASSUMPTION_COLUMNS} FROM actuarial_assumptions
    WHERE plan_id = ${planId}
    ORDER BY effective_from, created_at, id
  `);
  return rows.rows as unknown as ActuarialAssumptionRow[];
}

/** **THE ONE-ACTIVE SUPERSEDE ACT (W-308)** — TWO ordered statements on
 * the SAME ambient tenant transaction: (1) the plan's currently-ACTIVE
 * version RETIRES (an UPDATE, never a delete — the terminal is the
 * superseded version's own honest close-out), (2) the DRAFT row
 * activates (the guarded flip). The 0262 §2 partial unique index
 * `uq_actuarial_assumptions_plan_active` is the law's own final belt —
 * statement (1) frees the singleton BEFORE statement (2) claims it, so
 * the one-active law holds by construction; a truly concurrent
 * double-activation falls to the index as the honest 23505. */
export async function supersedeActuarialAssumption(
  id: string,
  planId: string,
): Promise<ActuarialAssumptionRow | undefined> {
  const tx = tenantTx();
  await tx.execute(sql`
    UPDATE actuarial_assumptions
    SET status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE tenant_id = erp.current_tenant_id() AND plan_id = ${planId}
      AND status = 'ACTIVE' AND id <> ${id}
  `);
  const rows = await tx.execute(sql`
    UPDATE actuarial_assumptions
    SET status = 'ACTIVE', updated_at = now(), version = version + 1
    WHERE tenant_id = erp.current_tenant_id() AND id = ${id} AND status = 'DRAFT'
    RETURNING ${ASSUMPTION_COLUMNS}
  `);
  return (rows.rows as unknown as ActuarialAssumptionRow[])[0];
}

/** The guarded RETIRED terminal (an UPDATE, never a delete — the honest
 * close-out of a DRAFT that never activated or the ACTIVE version being
 * withdrawn; the service holds the ladder first). */
export async function retireActuarialAssumption(
  id: string,
): Promise<ActuarialAssumptionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE actuarial_assumptions
    SET status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE tenant_id = erp.current_tenant_id() AND id = ${id}
      AND status IN ('DRAFT', 'ACTIVE')
    RETURNING ${ASSUMPTION_COLUMNS}
  `);
  return (rows.rows as unknown as ActuarialAssumptionRow[])[0];
}

// -- the append-only run-history ledger (D-03) --------------------------------

/** The alias-free column fragment. */
const RUN_COLUMNS = sql`id, code, plan_id AS "planId", assumptions_id AS "assumptionsId",
  as_of::text AS "asOf", status, service_cost::text AS "serviceCost",
  net_interest::text AS "netInterest", remeasurement::text AS "remeasurement",
  journal_id AS "journalId", assumptions_snapshot AS "assumptionsSnapshot",
  sensitivity_results AS "sensitivityResults",
  created_by AS "createdBy", version, created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"`;

export interface InsertActuarialRunInput {
  code: string;
  planId: string;
  assumptionsId: string;
  asOf: string;
  serviceCost: string;
  netInterest: string;
  remeasurement: string;
  journalId: string | null;
  assumptionsSnapshot: Record<string, unknown>;
  /** **THE ±SENSITIVITY WRITE (W-308's own plane)** — the computed
   * disclosure as persisted with the run row at run time; `undefined` →
   * the honest `[]` (a run without the actuary's shifted table). */
  sensitivityResults?: unknown;
  createdBy: string | null;
}

/** THE APPEND-ONLY RUN INSERT (D-03 — a run row is a fact; re-runs are NEW
 * rows, never edits; lands COMPLETED with its engine journal link — the
 * 0262 §3 COMPLETED ⇔ journal shape CHECK holds by construction). The
 * ±sensitivity disclosure rides THE SAME single INSERT (the ledger is
 * INSERT + SELECT only — the disclosure is written exactly once, at the
 * fact's own birth, never edited afterwards). */
export async function insertActuarialRun(input: InsertActuarialRunInput): Promise<ActuarialRunRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO actuarial_runs (id, tenant_id, code, plan_id, assumptions_id, as_of,
      status, service_cost, net_interest, remeasurement, journal_id,
      assumptions_snapshot, sensitivity_results, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.planId},
      ${input.assumptionsId}, ${input.asOf}, 'COMPLETED', ${input.serviceCost},
      ${input.netInterest}, ${input.remeasurement}, ${input.journalId},
      ${JSON.stringify(input.assumptionsSnapshot)}::jsonb,
      ${JSON.stringify(input.sensitivityResults ?? [])}::jsonb, ${input.createdBy})
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as ActuarialRunRow[])[0]!;
}

export async function findActuarialRunByCode(code: string): Promise<ActuarialRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM actuarial_runs WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as ActuarialRunRow[])[0];
}

/** The plan's LATEST run (the position view's own current-run arm — the
 * append-only ledger's own head by as-of). */
export async function findLatestActuarialRun(planId: string): Promise<ActuarialRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM actuarial_runs
    WHERE plan_id = ${planId}
    ORDER BY as_of DESC, created_at DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as ActuarialRunRow[])[0];
}

// -- the run-history board's read plane (the W-308 writer, D-03) -------------

/** **THE RUN-HISTORY BOARD** — the plan's append-only ledger, read
 * chronologically (every status, the frozen snapshot + the persisted
 * ±sensitivity disclosure on every row; a run row is a fact, re-runs are
 * NEW rows — this plane NEVER writes, by construction). */
export async function listActuarialRuns(planId: string): Promise<ActuarialRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM actuarial_runs
    WHERE plan_id = ${planId}
    ORDER BY as_of, created_at, id
  `);
  return rows.rows as unknown as ActuarialRunRow[];
}

/** The single run read (the run-history board's own row — the persisted
 * ±sensitivity disclosure's own source). */
export async function findActuarialRunById(
  id: string,
): Promise<ActuarialRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM actuarial_runs WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ActuarialRunRow[])[0];
}

// ---------------------------------------------------------------------------
// The sanctioned read-only probes (the sbp.store precedent verbatim): the
// net-DB-liability position folds read the POSTING ENGINE'S OWN JOURNALS
// keyed on the db_plan source keys (`db_plan:{id}:run_{seq}` ·
// `…:remeasure_{seq}`) — never a second posting ledger, never a write.
// Each leg is identified by the account carrying its purpose mapping AS
// OF the entry's own date (the account_purposes effective-dated register
// — the W-305/W-306 AS-OF pattern).
// ---------------------------------------------------------------------------

/** The G-87 P&L journals' SERVICE-LEG IDENTIFIER (the AS-OF purpose
 * probe). */
const DB_SERVICE_EXPENSE_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'DB_SERVICE_EXPENSE'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** The G-87 P&L journals' NET-INTEREST-LEG IDENTIFIER. */
const DB_NET_INTEREST_EXPENSE_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'DB_NET_INTEREST_EXPENSE'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** The G-87 journals' LIABILITY-LEG IDENTIFIER (both arms credit/debit
 * it — the net-DB-liability's own balance-sheet leg). */
const DB_LIABILITY_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'DB_LIABILITY'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** The remeasurement journals' EQUITY-RESERVE-LEG IDENTIFIER (the OCI-style
 * reserve — the actuarial gains/losses land here, NEVER P&L). */
const DB_REMEASUREMENT_RESERVE_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'DB_REMEASUREMENT_RESERVE'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** **THE NET-DB-LIABILITY POSITION FOLD** — the plan's own position over
 * the ENGINE'S OWN journals (the sanctioned probes, never a mutated
 * column, never a second ledger):
 * - `liabilityCarrying` — the net defined-benefit liability = Σ the posted
 *   liability-leg movements (CR − DR) across the plan's OWN journals
 *   (the P&L runs credit it; the remeasurements credit/debit it);
 * - `serviceRecognized` / `interestRecognized` — the P&L-recognized
 *   components (Σ the posted service/interest expense legs);
 * - `reserveCarrying` — the OCI-style remeasurement reserve = Σ the
 *   posted reserve-leg movements (CR − DR);
 * - `runCount` / `remeasureCount` — the run_{seq} + remeasure_{seq}
 *   single-use ladders' own heights (the next run's seq = runCount + 1).
 */
export interface DbPlanPositionFold {
  liabilityCarrying: string;
  serviceRecognized: string;
  interestRecognized: string;
  reserveCarrying: string;
  runCount: number;
  remeasureCount: number;
}

export async function foldDbPlanPosition(planId: string): Promise<DbPlanPositionFold> {
  const rows = await tenantTx().execute(sql`
    SELECT
      (COALESCE((SELECT SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE -l.amount END)
        FROM journal_entries e
        JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'db_plan' AND e.source_id = ${planId}
          AND ${DB_LIABILITY_LEG}), 0))::text AS "liabilityCarrying",
      (COALESCE((SELECT SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END)
        FROM journal_entries e
        JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'db_plan' AND e.source_id = ${planId}
          AND ${DB_SERVICE_EXPENSE_LEG}), 0))::text AS "serviceRecognized",
      (COALESCE((SELECT SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END)
        FROM journal_entries e
        JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'db_plan' AND e.source_id = ${planId}
          AND ${DB_NET_INTEREST_EXPENSE_LEG}), 0))::text AS "interestRecognized",
      (COALESCE((SELECT SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE -l.amount END)
        FROM journal_entries e
        JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'db_plan' AND e.source_id = ${planId}
          AND ${DB_REMEASUREMENT_RESERVE_LEG}), 0))::text AS "reserveCarrying",
      (SELECT COUNT(*)::int FROM journal_entries e
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'db_plan' AND e.source_id = ${planId}
          AND e.operation LIKE 'run_%') AS "runCount",
      (SELECT COUNT(*)::int FROM journal_entries e
        WHERE e.tenant_id = erp.current_tenant_id()
          AND e.source_type = 'db_plan' AND e.source_id = ${planId}
          AND e.operation LIKE 'remeasure_%') AS "remeasureCount"
  `);
  return (rows.rows as unknown as DbPlanPositionFold[])[0]!;
}

// -- the sanctioned read-only payroll EOS probe (the D-16 feed law) ------------

/** **THE PAYROLL EOS FEED** — the 029/046 registers' OWN end-of-service
 * data, consumed READ-ONLY (the feed, never a duplication): the
 * eosb_calculations register's LATEST row per employee (the 046
 * computation evidence — the per-employee entitlement + the standing
 * provision balance), folded to the tenant's own feed totals. NEVER a
 * write, never a second EOS register (the D-16 law; the
 * findSbpEmployee read-only probe class). */
export interface PayrollEosFeedFold {
  /** The employees carrying EOS computation evidence (the 046 register's
   * own rows — the latest per employee). */
  employeeCount: number;
  /** Σ the latest per-employee entitlement amounts (the rules-based EOS
   * obligation per the 046 tier fold — the reconciliation's own feed
   * arm). */
  entitlementTotal: string;
  /** Σ the latest per-employee standing provision balances (the payroll
   * side's own accrued balance). */
  provisionTotal: string;
}

export async function foldPayrollEosFeed(): Promise<PayrollEosFeedFold> {
  const rows = await tenantTx().execute(sql`
    SELECT
      COUNT(*)::int AS "employeeCount",
      COALESCE(SUM(latest.entitlement_amount), 0)::text AS "entitlementTotal",
      COALESCE(SUM(latest.provision_balance), 0)::text AS "provisionTotal"
    FROM (
      SELECT DISTINCT ON (employee_id) employee_id, entitlement_amount, provision_balance
      FROM eosb_calculations
      ORDER BY employee_id, created_at DESC, id DESC
    ) latest
  `);
  return (rows.rows as unknown as PayrollEosFeedFold[])[0]!;
}
