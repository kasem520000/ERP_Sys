import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-06, dated 2026-12-09): THE RISK STORE
 * — the ONLY writer of `risk_registers` (0184's own register, the W-133
 * foundation; the L1-18 corporate-risk catalog's own home). Every
 * statement runs in the caller's ambient tenant UoW (the stores-before
 * pattern; the audit store's own class).
 *
 * THE DUE AXIS: `next_review_at` is the review cycle's own due date — the
 * L1-18 binding's own surface (the corporate-risk catalog with review
 * cycles feeding the audit program: the due read is what the audit
 * program's planning consumes). The register is the tenant's own authored
 * governance content — S/I/U/D grants.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("risk register access requires an ambient tenant scope");
  }
  return context.tx;
}

export type RiskTreatment = "MITIGATE" | "ACCEPT" | "TRANSFER" | "AVOID";
export type RiskStatus = "OPEN" | "MITIGATED" | "CLOSED";

/** The register row. */
export interface RiskEntryRow {
  readonly id: string;
  readonly riskNo: string;
  readonly category: string;
  readonly title: string;
  readonly titleAr: string | null;
  readonly description: string | null;
  readonly likelihood: number;
  readonly impact: number;
  readonly mitigation: string | null;
  readonly treatment: RiskTreatment;
  readonly ownerId: string | null;
  readonly reviewCycleDays: number;
  readonly nextReviewAt: string | null;
  readonly status: RiskStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const RISK_COLUMNS = sql`id, risk_no AS "riskNo", category, title, title_ar AS "titleAr",
  description, likelihood, impact, mitigation, treatment, owner_id AS "ownerId",
  review_cycle_days AS "reviewCycleDays", next_review_at AS "nextReviewAt", status,
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

/** The next number in the tenant's risk sequence (per-tenant, gap-free by
 * construction — the uq backstop catches any race; the `RK-YYYY-NNNNNN`
 * shape pins the CHECK constraint). */
export async function nextRiskNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "risk_registers"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `RK-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertRiskInput {
  readonly category: string;
  readonly title: string;
  readonly titleAr: string | null;
  readonly description: string | null;
  readonly likelihood: number;
  readonly impact: number;
  readonly mitigation: string | null;
  readonly treatment: RiskTreatment;
  readonly ownerId: string | null;
  readonly reviewCycleDays: number;
  readonly nextReviewAt: string;
  readonly createdBy: string | null;
}

export async function insertEntry(tx: TenantDb, input: InsertRiskInput): Promise<string> {
  const id = generateUuidV7();
  const riskNo = await nextRiskNo(tx);
  await tx.execute(sql`
    INSERT INTO "risk_registers" ("id", "tenant_id", "created_by", "risk_no",
      "category", "title", "title_ar", "description", "likelihood", "impact",
      "mitigation", "treatment", "owner_id", "review_cycle_days", "next_review_at")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${riskNo},
      ${input.category}, ${input.title}, ${input.titleAr}, ${input.description},
      ${input.likelihood}, ${input.impact}, ${input.mitigation}, ${input.treatment},
      ${input.ownerId}, ${input.reviewCycleDays}, ${input.nextReviewAt}::date)
  `);
  return id;
}

export async function findEntryById(id: string): Promise<RiskEntryRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RISK_COLUMNS} FROM "risk_registers" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as RiskEntryRow[])[0];
}

export async function listEntries(filter?: {
  readonly status?: RiskStatus;
  readonly dueForReview?: boolean;
}): Promise<readonly RiskEntryRow[]> {
  const clauses = [sql`TRUE`];
  if (filter?.status !== undefined) {
    clauses.push(sql`status = ${filter.status}`);
  }
  if (filter?.dueForReview === true) {
    clauses.push(sql`status = 'OPEN' AND next_review_at <= CURRENT_DATE`);
  }
  const rows = await tenantTx().execute(sql`
    SELECT ${RISK_COLUMNS} FROM "risk_registers"
    WHERE ${sql.join(clauses, sql` AND `)}
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as RiskEntryRow[];
}

export interface UpdateRiskInput {
  /** PATCH semantics: `undefined` keeps the column. */
  readonly likelihood?: number;
  readonly impact?: number;
  readonly mitigation?: string | null;
  readonly treatment?: RiskTreatment;
  readonly ownerId?: string | null;
  readonly reviewCycleDays?: number;
  readonly nextReviewAt?: string;
  readonly status?: RiskStatus;
  readonly updatedBy: string | null;
}

export async function updateEntry(id: string, input: UpdateRiskInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "risk_registers" SET
      likelihood = COALESCE(${input.likelihood ?? null}, likelihood),
      impact = COALESCE(${input.impact ?? null}, impact),
      mitigation = COALESCE(${input.mitigation ?? null}, mitigation),
      treatment = COALESCE(${input.treatment ?? null}, treatment),
      owner_id = COALESCE(${input.ownerId ?? null}, owner_id),
      review_cycle_days = COALESCE(${input.reviewCycleDays ?? null}, review_cycle_days),
      next_review_at = COALESCE(${input.nextReviewAt === undefined ? null : sql`${input.nextReviewAt}::date`}, next_review_at),
      status = COALESCE(${input.status ?? null}, status),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}
