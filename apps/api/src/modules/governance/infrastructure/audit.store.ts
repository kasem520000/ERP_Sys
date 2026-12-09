import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-05, dated 2026-12-09): THE INTERNAL
 * AUDIT STORE — the ONLY writer of `internal_audit_programs` (0184's own
 * register, the W-133 foundation; the L1-18 home since v3.1/CR-46). Every
 * statement runs in the caller's ambient tenant UoW (the stores-before
 * pattern; the retention store's own class).
 *
 * THE DEPTH LADDER (the kind ↔ parent shape law — the service seam
 * validates; the store carries the reads): a PROGRAM has no parent; an
 * ENGAGEMENT's parent is a PROGRAM; a FINDING's parent is an ENGAGEMENT.
 * The register is the tenant's own authored governance content — S/I/U/D
 * grants (the 0184 evidence-discipline letter: a cancelled program is
 * authored content, not money evidence).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("internal audit access requires an ambient tenant scope");
  }
  return context.tx;
}

export type AuditKind = "PROGRAM" | "ENGAGEMENT" | "FINDING";
export type AuditProgramStatus = "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type AuditFindingStatus = "OPEN" | "IN_PROGRESS" | "CLOSED";
export type AuditSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

/** The register row. */
export interface AuditRecordRow {
  readonly id: string;
  readonly recordNo: string;
  readonly kind: AuditKind;
  readonly parentId: string | null;
  readonly title: string;
  readonly titleAr: string | null;
  readonly description: string | null;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly programStatus: AuditProgramStatus | null;
  readonly severity: AuditSeverity | null;
  readonly findingStatus: AuditFindingStatus | null;
  readonly capaRef: string | null;
  readonly targetDate: string | null;
  readonly closedAt: string | null;
  readonly ownerId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const AUDIT_COLUMNS = sql`id, record_no AS "recordNo", kind, parent_id AS "parentId",
  title, title_ar AS "titleAr", description, period_start AS "periodStart",
  period_end AS "periodEnd", program_status AS "programStatus", severity,
  finding_status AS "findingStatus", capa_ref AS "capaRef",
  target_date AS "targetDate", closed_at AS "closedAt", owner_id AS "ownerId",
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

/** The next number in the tenant's register sequence (per-tenant, gap-free
 * by construction — the uq backstop catches any race; the `IA-YYYY-NNNNNN`
 * shape pins the CHECK constraint). */
export async function nextRecordNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "internal_audit_programs"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `IA-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertAuditInput {
  readonly kind: AuditKind;
  readonly parentId: string | null;
  readonly title: string;
  readonly titleAr: string | null;
  readonly description: string | null;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly programStatus: AuditProgramStatus | null;
  readonly findingStatus: AuditFindingStatus | null;
  readonly severity: AuditSeverity | null;
  readonly capaRef: string | null;
  readonly targetDate: string | null;
  readonly ownerId: string | null;
  readonly createdBy: string | null;
}

export async function insertRecord(tx: TenantDb, input: InsertAuditInput): Promise<string> {
  const id = generateUuidV7();
  const recordNo = await nextRecordNo(tx);
  await tx.execute(sql`
    INSERT INTO "internal_audit_programs" ("id", "tenant_id", "created_by",
      "record_no", "kind", "parent_id", "title", "title_ar", "description",
      "period_start", "period_end", "program_status", "finding_status", "severity",
      "capa_ref", "target_date", "owner_id")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${recordNo},
      ${input.kind}, ${input.parentId}, ${input.title}, ${input.titleAr}, ${input.description},
      ${input.periodStart === null ? null : sql`${input.periodStart}::date`},
      ${input.periodEnd === null ? null : sql`${input.periodEnd}::date`},
      ${input.programStatus}, ${input.findingStatus}, ${input.severity}, ${input.capaRef},
      ${input.targetDate === null ? null : sql`${input.targetDate}::date`},
      ${input.ownerId})
  `);
  return id;
}

export async function findRecordById(id: string): Promise<AuditRecordRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${AUDIT_COLUMNS} FROM "internal_audit_programs" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as AuditRecordRow[])[0];
}

export async function listRecords(filter?: {
  readonly kind?: AuditKind;
  readonly parentId?: string;
}): Promise<readonly AuditRecordRow[]> {
  const clauses = [sql`TRUE`];
  if (filter?.kind !== undefined) {
    clauses.push(sql`kind = ${filter.kind}`);
  }
  if (filter?.parentId !== undefined) {
    clauses.push(sql`parent_id = ${filter.parentId}`);
  }
  const rows = await tenantTx().execute(sql`
    SELECT ${AUDIT_COLUMNS} FROM "internal_audit_programs"
    WHERE ${sql.join(clauses, sql` AND `)}
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as AuditRecordRow[];
}

export interface UpdateAuditInput {
  /** PATCH semantics: `undefined` keeps the column. */
  readonly title?: string;
  readonly titleAr?: string | null;
  readonly description?: string | null;
  readonly programStatus?: AuditProgramStatus;
  readonly findingStatus?: AuditFindingStatus;
  readonly severity?: AuditSeverity;
  readonly capaRef?: string | null;
  readonly targetDate?: string | null;
  readonly closedAt?: string;
  readonly ownerId?: string | null;
  readonly updatedBy: string | null;
}

export async function updateRecord(id: string, input: UpdateAuditInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "internal_audit_programs" SET
      title = COALESCE(${input.title ?? null}, title),
      title_ar = COALESCE(${input.titleAr ?? null}, title_ar),
      description = COALESCE(${input.description ?? null}, description),
      program_status = COALESCE(${input.programStatus ?? null}, program_status),
      finding_status = COALESCE(${input.findingStatus ?? null}, finding_status),
      severity = COALESCE(${input.severity ?? null}, severity),
      capa_ref = COALESCE(${input.capaRef ?? null}, capa_ref),
      target_date = COALESCE(${input.targetDate === undefined ? null : sql`${input.targetDate}::date`}, target_date),
      closed_at = COALESCE(${input.closedAt === undefined ? null : sql`${input.closedAt}::timestamptz`}, closed_at),
      owner_id = COALESCE(${input.ownerId ?? null}, owner_id),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}
