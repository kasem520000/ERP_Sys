import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-07, dated 2026-12-09): THE FRAUD STORE
 * — the ONLY writer of `fraud_rules` + `fraud_cases` (0184's own registers,
 * the W-133 foundation) and the deterministic engine's OWN READS over the
 * GL and the user-behavior ledgers. Every statement runs in the caller's
 * ambient tenant UoW (the stores-before pattern; the risk store's own
 * class).
 *
 * THE ENGINE IS DETERMINISTIC ONLY (the 064 fence — the phase doc's own
 * out-of-scope law): the heuristics are threshold + deviation-from-pattern
 * reads over SHIPPED ledgers — the posting engine's own `journal_entries`
 * + `journal_lines` (never a second posting path) and the append-only
 * `audit_events` (read-only, the G-09 law's own substrate). No AI, no ML.
 *
 * THE CASE QUEUE'S HONEST TERMINAL: `fraud_cases` carries NO delete (the
 * 0184 grants block — SELECT/INSERT/UPDATE only; the disposition is the
 * honest terminal, the case is investigation evidence). The store carries
 * no delete function — the law is structural, not conventional.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("fraud engine access requires an ambient tenant scope");
  }
  return context.tx;
}

export type FraudRuleKind = "THRESHOLD" | "DEVIATION";
export type FraudRuleTarget = "GL" | "USER_BEHAVIOR";
export type FraudSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type FraudCaseStatus = "OPEN" | "INVESTIGATING" | "ESCALATED" | "DISPOSED";
export type FraudDisposition =
  | "SUBSTANTIATED"
  | "UNSUBSTANTIATED"
  | "POLICY_ACTION"
  | "ESCALATED_EXTERNAL";

/** The rule row. */
export interface FraudRuleRow {
  readonly id: string;
  readonly ruleNo: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly kind: FraudRuleKind;
  readonly target: FraudRuleTarget;
  readonly params: Record<string, unknown>;
  readonly scheduleCron: string;
  readonly severity: FraudSeverity;
  readonly active: boolean;
  readonly lastFiredAt: string | null;
  readonly lastEvaluatedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

/** The case row. */
export interface FraudCaseRow {
  readonly id: string;
  readonly caseNo: string;
  readonly ruleId: string;
  readonly subjectType: "USER" | "PARTNER" | "ACCOUNT";
  readonly subjectRef: string;
  readonly summary: string;
  readonly detail: Record<string, unknown>;
  readonly status: FraudCaseStatus;
  readonly disposition: FraudDisposition | null;
  readonly assignedTo: string | null;
  readonly openedAt: string;
  readonly closedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const RULE_COLUMNS = sql`id, rule_no AS "ruleNo", name, name_ar AS "nameAr", kind, target,
  params, schedule_cron AS "scheduleCron", severity, active,
  last_fired_at AS "lastFiredAt", last_evaluated_at AS "lastEvaluatedAt",
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

const CASE_COLUMNS = sql`id, case_no AS "caseNo", rule_id AS "ruleId",
  subject_type AS "subjectType", subject_ref AS "subjectRef", summary, detail,
  status, disposition, assigned_to AS "assignedTo", opened_at AS "openedAt",
  closed_at AS "closedAt", created_at AS "createdAt", updated_at AS "updatedAt", version`;

// ---------------------------------------------------------------------------
// THE RULES REGISTER
// ---------------------------------------------------------------------------

/** The next number in the tenant's rule sequence (per-tenant, gap-free by
 * construction — the uq backstop catches any race; the `FR-YYYY-NNNNNN`
 * shape pins the CHECK constraint). */
export async function nextRuleNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "fraud_rules"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `FR-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertRuleInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly kind: FraudRuleKind;
  readonly target: FraudRuleTarget;
  readonly params: Record<string, unknown>;
  readonly scheduleCron: string;
  readonly severity: FraudSeverity;
  readonly createdBy: string | null;
}

export async function insertRule(tx: TenantDb, input: InsertRuleInput): Promise<string> {
  const id = generateUuidV7();
  const ruleNo = await nextRuleNo(tx);
  await tx.execute(sql`
    INSERT INTO "fraud_rules" ("id", "tenant_id", "created_by", "rule_no",
      "name", "name_ar", "kind", "target", "params", "schedule_cron", "severity")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${ruleNo},
      ${input.name}, ${input.nameAr}, ${input.kind}, ${input.target},
      ${JSON.stringify(input.params)}::jsonb, ${input.scheduleCron}, ${input.severity})
  `);
  return id;
}

export async function findRuleById(id: string): Promise<FraudRuleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RULE_COLUMNS} FROM "fraud_rules" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as FraudRuleRow[])[0];
}

/** The tenant's rules (the sweep's own read: `activeOnly` narrows to the
 * ACTIVE rows — a suspended rule never evaluates). */
export async function listRules(filter?: {
  readonly activeOnly?: boolean;
}): Promise<readonly FraudRuleRow[]> {
  const clause = filter?.activeOnly === true ? sql`active` : sql`TRUE`;
  const rows = await tenantTx().execute(sql`
    SELECT ${RULE_COLUMNS} FROM "fraud_rules"
    WHERE ${clause}
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as FraudRuleRow[];
}

export interface UpdateRuleInput {
  /** PATCH semantics: `undefined` keeps the column. */
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly params?: Record<string, unknown>;
  readonly scheduleCron?: string;
  readonly severity?: FraudSeverity;
  readonly active?: boolean;
  readonly lastFiredAt?: string;
  readonly lastEvaluatedAt?: string;
  readonly updatedBy: string | null;
}

export async function updateRule(id: string, input: UpdateRuleInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "fraud_rules" SET
      name = COALESCE(${input.name ?? null}, name),
      name_ar = COALESCE(${input.nameAr ?? null}, name_ar),
      params = COALESCE(${input.params === undefined ? null : sql`${JSON.stringify(input.params)}::jsonb`}, params),
      schedule_cron = COALESCE(${input.scheduleCron ?? null}, schedule_cron),
      severity = COALESCE(${input.severity ?? null}, severity),
      active = COALESCE(${input.active ?? null}, active),
      last_fired_at = COALESCE(${input.lastFiredAt === undefined ? null : sql`${input.lastFiredAt}::timestamptz`}, last_fired_at),
      last_evaluated_at = COALESCE(${input.lastEvaluatedAt === undefined ? null : sql`${input.lastEvaluatedAt}::timestamptz`}, last_evaluated_at),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

// ---------------------------------------------------------------------------
// THE CASE QUEUE
// ---------------------------------------------------------------------------

/** The next number in the tenant's case sequence (per-tenant, gap-free by
 * construction — the uq backstop catches any race; the `FC-YYYY-NNNNNN`
 * shape pins the CHECK constraint). */
export async function nextCaseNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "fraud_cases"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `FC-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertCaseInput {
  readonly ruleId: string;
  readonly subjectType: "USER" | "PARTNER" | "ACCOUNT";
  readonly subjectRef: string;
  readonly summary: string;
  readonly detail: Record<string, unknown>;
  readonly createdBy: string | null;
}

export async function insertCase(tx: TenantDb, input: InsertCaseInput): Promise<string> {
  const id = generateUuidV7();
  const caseNo = await nextCaseNo(tx);
  await tx.execute(sql`
    INSERT INTO "fraud_cases" ("id", "tenant_id", "created_by", "case_no",
      "rule_id", "subject_type", "subject_ref", "summary", "detail")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${caseNo},
      ${input.ruleId}, ${input.subjectType}, ${input.subjectRef}, ${input.summary},
      ${JSON.stringify(input.detail)}::jsonb)
  `);
  return id;
}

export async function findCaseById(id: string): Promise<FraudCaseRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CASE_COLUMNS} FROM "fraud_cases" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as FraudCaseRow[])[0];
}

export async function listCases(filter?: {
  readonly status?: FraudCaseStatus;
  readonly ruleId?: string;
}): Promise<readonly FraudCaseRow[]> {
  const clauses = [sql`TRUE`];
  if (filter?.status !== undefined) {
    clauses.push(sql`status = ${filter.status}`);
  }
  if (filter?.ruleId !== undefined) {
    clauses.push(sql`rule_id = ${filter.ruleId}`);
  }
  const rows = await tenantTx().execute(sql`
    SELECT ${CASE_COLUMNS} FROM "fraud_cases"
    WHERE ${sql.join(clauses, sql` AND `)}
    ORDER BY "opened_at" DESC, "id"
  `);
  return rows.rows as unknown as FraudCaseRow[];
}

export interface UpdateCaseInput {
  /** PATCH semantics: `undefined` keeps the column. */
  readonly status?: FraudCaseStatus;
  readonly disposition?: FraudDisposition;
  readonly assignedTo?: string | null;
  readonly closedAt?: string;
  readonly updatedBy: string | null;
}

export async function updateCase(id: string, input: UpdateCaseInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "fraud_cases" SET
      status = COALESCE(${input.status ?? null}, status),
      disposition = COALESCE(${input.disposition ?? null}, disposition),
      assigned_to = COALESCE(${input.assignedTo ?? null}, assigned_to),
      closed_at = COALESCE(${input.closedAt === undefined ? null : sql`${input.closedAt}::timestamptz`}, closed_at),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

/**
 * THE OPEN-CASE DEDUPE PROBE (the re-evaluation law): an ACTIVE-state case
 * (OPEN | INVESTIGATING | ESCALATED) for the same rule + subject already
 * exists → the evaluation SKIPS opening a duplicate (recorded in the
 * skipped count, never a silent drop). A DISPOSED case never blocks a
 * later hit — the queue's own honest terminal.
 */
export async function hasActiveCaseFor(
  ruleId: string,
  subjectRef: string,
): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    SELECT 1 FROM "fraud_cases"
    WHERE "rule_id" = ${ruleId} AND "subject_ref" = ${subjectRef}
      AND status <> 'DISPOSED'
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

// ---------------------------------------------------------------------------
// THE DETERMINISTIC EVALUATION READS (the 064 fence's own substrate —
// READS ONLY over the shipped ledgers; the engine never writes the GL or
// the audit ledger).
// ---------------------------------------------------------------------------

/** A GL entry's read face for the heuristics (the posting engine's own
 * rows, read verbatim — the DEBIT-side total per entry, the journal's own
 * single-leg shape class). */
export interface GlEntryRead {
  readonly id: string;
  readonly entryNo: string | null;
  readonly postedBy: string | null;
  readonly entryDate: string;
  readonly total: string;
}

/**
 * THE GL WINDOW READ (THRESHOLD + DEVIATION share it): the POSTED entries
 * within the window with their DEBIT-side totals — money as WIRE STRINGS
 * (numeric::text at the SQL seam, never a parsed float — the D-11 export
 * law's own class).
 */
export async function glEntryTotals(windowHours: number): Promise<readonly GlEntryRead[]> {
  const rows = await tenantTx().execute<{
    id: string;
    entryNo: string | null;
    postedBy: string | null;
    entryDate: string;
    total: string;
  }>(sql`
    SELECT je.id, je.entry_no AS "entryNo", je.posted_by AS "postedBy",
      je.entry_date AS "entryDate",
      COALESCE(SUM(CASE WHEN jl.direction = 'DEBIT' THEN jl.amount END), 0)::text AS total
    FROM "journal_entries" je
    JOIN "journal_lines" jl
      ON jl.journal_entry_id = je.id AND jl.tenant_id = je.tenant_id
    WHERE je.tenant_id = ${requireTenantContext().tenantId}
      AND je.status = 'POSTED'
      AND je.posted_at >= now() - (${windowHours} * interval '1 hour')
    GROUP BY je.id, je.entry_no, je.posted_by, je.entry_date
    ORDER BY je.id
  `);
  return rows.rows;
}

/**
 * THE USER-BEHAVIOR WINDOW READ: the per-actor audit-event counts within
 * the window (the append-only ledger's own read face — G-09's law: a read
 * surface over shipped infrastructure, no new ledger).
 */
export async function userBehaviorCounts(windowHours: number): Promise<
  readonly { readonly actorId: string; readonly events: string }[]
> {
  const rows = await tenantTx().execute<{ actorId: string; events: string }>(sql`
    SELECT actor_id AS "actorId", count(*)::text AS events
    FROM "audit_events"
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND at >= now() - (${windowHours} * interval '1 hour')
      AND actor_id IS NOT NULL
    GROUP BY actor_id
    ORDER BY actor_id
  `);
  return rows.rows;
}
