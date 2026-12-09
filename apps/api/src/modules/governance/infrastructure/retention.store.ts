import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-142 — T-10, CR-28/G-03, dated 2026-12-09): THE RETENTION
 * STORE — the ONLY writer of `retention_policies` (0183's own register,
 * the W-133 foundation). Every statement runs in the caller's ambient
 * tenant UoW (the stores-before pattern; the consent store's own
 * class).
 *
 * THE HONEST TERMINAL: this register has NO delete (the 0183 grants
 * block — SELECT/INSERT/UPDATE only; the run counts are the frozen
 * evidence of what ran). A policy is SUSPENDED, never dropped.
 *
 * THE ANONYMIZATION WRITES are NOT here — they ride the DSR store's own
 * writers (anonymizePartnerContact · anonymizeEmployee): ONE
 * anonymization law, never two (the shared erasure substrate — the
 * same hashed placeholders, the same narrow column sets).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("retention policy access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row. */
export interface RetentionPolicyRow {
  readonly id: string;
  readonly policyNo: string;
  readonly entityClass: string;
  readonly periodMonths: number;
  readonly action: "ANONYMIZE" | "PURGE";
  readonly legalHold: boolean;
  readonly active: boolean;
  readonly lastRunAt: string | null;
  readonly lastRunCounts: Record<string, unknown> | null;
  readonly lastDryRunAt: string | null;
  readonly lastDryRunCounts: Record<string, unknown> | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const RETENTION_COLUMNS = sql`id, policy_no AS "policyNo", entity_class AS "entityClass",
  period_months AS "periodMonths", action, legal_hold AS "legalHold", active,
  last_run_at AS "lastRunAt", last_run_counts AS "lastRunCounts",
  last_dry_run_at AS "lastDryRunAt", last_dry_run_counts AS "lastDryRunCounts",
  notes, created_at AS "createdAt", updated_at AS "updatedAt", version`;

/** The next number in the tenant's retention sequence (per-tenant,
 * gap-free by construction — the uq backstop catches any race; the
 * `RP-YYYY-NNNNNN` shape pins the CHECK constraint). */
export async function nextPolicyNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "retention_policies"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `RP-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export async function insertPolicy(
  tx: TenantDb,
  input: {
    readonly entityClass: string;
    readonly periodMonths: number;
    readonly action: "ANONYMIZE" | "PURGE";
    readonly notes: string | null;
    readonly createdBy: string | null;
  },
): Promise<string> {
  const id = generateUuidV7();
  const policyNo = await nextPolicyNo(tx);
  await tx.execute(sql`
    INSERT INTO "retention_policies" ("id", "tenant_id", "created_by",
      "policy_no", "entity_class", "period_months", "action", "active", "notes")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${policyNo},
      ${input.entityClass}, ${input.periodMonths}, ${input.action}, true, ${input.notes})
  `);
  return id;
}

export async function findPolicyById(id: string): Promise<RetentionPolicyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RETENTION_COLUMNS} FROM "retention_policies" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as RetentionPolicyRow[])[0];
}

export async function findPolicyByClass(
  entityClass: string,
): Promise<RetentionPolicyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RETENTION_COLUMNS} FROM "retention_policies"
    WHERE "entity_class" = ${entityClass} LIMIT 1
  `);
  return (rows.rows as unknown as RetentionPolicyRow[])[0];
}

export async function listPolicies(): Promise<readonly RetentionPolicyRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RETENTION_COLUMNS} FROM "retention_policies"
    ORDER BY "entity_class", "created_at"
  `);
  return rows.rows as unknown as RetentionPolicyRow[];
}

export interface UpdatePolicyInput {
  /** PATCH semantics: `undefined` keeps the column. */
  readonly periodMonths?: number;
  readonly notes?: string | null;
  readonly active?: boolean;
  readonly legalHold?: boolean;
  readonly lastRunAt?: string;
  readonly lastRunCounts?: Record<string, unknown>;
  readonly lastDryRunAt?: string;
  readonly lastDryRunCounts?: Record<string, unknown>;
  readonly updatedBy: string | null;
}

export async function updatePolicy(id: string, input: UpdatePolicyInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "retention_policies" SET
      period_months = COALESCE(${input.periodMonths ?? null}, period_months),
      notes = COALESCE(${input.notes ?? null}, notes),
      active = COALESCE(${input.active ?? null}, active),
      legal_hold = COALESCE(${input.legalHold ?? null}, legal_hold),
      last_run_at = COALESCE(${input.lastRunAt === undefined ? null : sql`${input.lastRunAt}::timestamptz`}, last_run_at),
      last_run_counts = COALESCE(${input.lastRunCounts === undefined ? null : sql`${JSON.stringify(input.lastRunCounts)}::jsonb`}, last_run_counts),
      last_dry_run_at = COALESCE(${input.lastDryRunAt === undefined ? null : sql`${input.lastDryRunAt}::timestamptz`}, last_dry_run_at),
      last_dry_run_counts = COALESCE(${input.lastDryRunCounts === undefined ? null : sql`${JSON.stringify(input.lastDryRunCounts)}::jsonb`}, last_dry_run_counts),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

// ---------------------------------------------------------------------------
// THE ELIGIBILITY READS (D-13 — the retention window: the rows whose
// updated_at falls older than the policy's own period; an anonymized row
// bumps updated_at so a scrubbed row is never re-scrubbed — the
// self-stabilizing window).
// ---------------------------------------------------------------------------

/** The tenant's ACTIVE retention policy ids (the sweep's own read). */
export async function listActivePolicyIds(tx: TenantDb): Promise<readonly string[]> {
  const rows = await tx.execute<{ id: string }>(sql`
    SELECT id FROM "retention_policies"
    WHERE tenant_id = ${requireTenantContext().tenantId} AND active
    ORDER BY created_at
  `);
  return rows.rows.map((row) => row.id);
}

/**
 * The eligible subject rows for a class: the ids whose updated_at is
 * older than the policy's own period (the PG calendar interval — never
 * a JS-month approximation; an anonymized row bumps updated_at so a
 * scrubbed row is never re-scrubbed — the self-stabilizing window).
 */
export async function eligibleSubjectIds(
  entityClass: string,
  periodMonths: number,
): Promise<readonly string[]> {
  if (entityClass === "partner_contact") {
    const rows = await tenantTx().execute<{ id: string }>(sql`
      SELECT id FROM "partner_contacts"
      WHERE tenant_id = ${requireTenantContext().tenantId}
        AND updated_at < now() - (${periodMonths} * interval '1 month')
      ORDER BY created_at
    `);
    return rows.rows.map((row) => row.id);
  }
  const rows = await tenantTx().execute<{ id: string }>(sql`
    SELECT id FROM "employees"
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND updated_at < now() - (${periodMonths} * interval '1 month')
    ORDER BY created_at
  `);
  return rows.rows.map((row) => row.id);
}

/**
 * THE SUBJECT-LEVEL LEGAL-HOLD PROBE (INV-042's supremacy — the DSR
 * register's own rows): a subject with ANY held data_subject_requests
 * row is NEVER touched by the retention job (the phase doc §7's own
 * mitigation + the acceptance #5 law). Batched probe: the held subject
 * refs for a class (the run's skip set).
 */
export async function heldSubjectRefs(
  entityClass: string,
): Promise<readonly string[]> {
  const subjectType = entityClass === "partner_contact" ? "PARTNER_CONTACT" : "EMPLOYEE";
  const rows = await tenantTx().execute<{ subjectRef: string }>(sql`
    SELECT DISTINCT subject_ref AS "subjectRef"
    FROM "data_subject_requests"
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND subject_type = ${subjectType}
      AND legal_hold
  `);
  return rows.rows.map((row) => row.subjectRef);
}
