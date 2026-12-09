import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-144 — T-12, CR-28/G-10, dated 2026-12-09): THE SOD STORE —
 * the ONLY writer of `sod_rules` (0184's own register, the W-133
 * foundation). Every statement runs in the caller's ambient tenant UoW
 * (the stores-before pattern; the fraud store's own class).
 *
 * THE PAIR PROBE (the evaluation's own read): the (role_a, role_b) pair
 * matches in EITHER ordering — the matrix is symmetric by construction
 * (a conflict is a conflict regardless of which side is granted first).
 *
 * THE EXCEPTIONS ride the rule's own jsonb (the approval path: approver
 * + reason + expiry; an expired entry NEVER counts at evaluation — the
 * auto-lapse is the service's own read, never a stored mutation).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sod rule access requires an ambient tenant scope");
  }
  return context.tx;
}

export type SodSeverity = "BLOCKING" | "WARNING";

/** The exception entry (the approval path's own recorded shape). */
export interface SodExceptionEntry {
  readonly approverId: string;
  readonly reason: string;
  readonly expiresAt: string;
  readonly grantedAt: string;
}

/** The rule row. */
export interface SodRuleRow {
  readonly id: string;
  readonly ruleNo: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly roleA: string;
  readonly roleB: string;
  readonly severity: SodSeverity;
  readonly description: string | null;
  readonly compensatingControl: string | null;
  readonly exceptions: readonly SodExceptionEntry[];
  readonly active: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const SOD_COLUMNS = sql`id, rule_no AS "ruleNo", name, name_ar AS "nameAr",
  role_a AS "roleA", role_b AS "roleB", severity, description,
  compensating_control AS "compensatingControl", exceptions, active,
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

/** The next number in the tenant's rule sequence (per-tenant, gap-free
 * by construction — the uq backstop catches any race; the `SD-YYYY-NNNNNN`
 * shape pins the CHECK constraint). */
export async function nextRuleNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "sod_rules"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `SD-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertSodRuleInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly roleA: string;
  readonly roleB: string;
  readonly severity: SodSeverity;
  readonly description: string | null;
  readonly compensatingControl: string | null;
  readonly createdBy: string | null;
}

export async function insertRule(tx: TenantDb, input: InsertSodRuleInput): Promise<string> {
  const id = generateUuidV7();
  const ruleNo = await nextRuleNo(tx);
  await tx.execute(sql`
    INSERT INTO "sod_rules" ("id", "tenant_id", "created_by", "rule_no",
      "name", "name_ar", "role_a", "role_b", "severity", "description",
      "compensating_control")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${ruleNo},
      ${input.name}, ${input.nameAr}, ${input.roleA}, ${input.roleB},
      ${input.severity}, ${input.description}, ${input.compensatingControl})
  `);
  return id;
}

export async function findRuleById(id: string): Promise<SodRuleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SOD_COLUMNS} FROM "sod_rules" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as SodRuleRow[])[0];
}

/** The incumbent rule for a pair (either ordering — the matrix is
 * symmetric; the caller resolves the ACTIVE + exception reads). */
export async function findRuleByPair(
  roleA: string,
  roleB: string,
): Promise<SodRuleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SOD_COLUMNS} FROM "sod_rules"
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND active
      AND ((role_a = ${roleA} AND role_b = ${roleB})
        OR (role_a = ${roleB} AND role_b = ${roleA}))
    LIMIT 1
  `);
  return (rows.rows as unknown as SodRuleRow[])[0];
}

export async function listRules(): Promise<readonly SodRuleRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SOD_COLUMNS} FROM "sod_rules"
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as SodRuleRow[];
}

export interface UpdateSodRuleInput {
  /** PATCH semantics: `undefined` keeps the column. The pair
   * (role_a/role_b) is IMMUTABLE — a different pair is a different
   * rule. */
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly description?: string | null;
  readonly compensatingControl?: string | null;
  readonly severity?: SodSeverity;
  readonly active?: boolean;
  readonly exceptions?: readonly SodExceptionEntry[];
  readonly updatedBy: string | null;
}

export async function updateRule(id: string, input: UpdateSodRuleInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "sod_rules" SET
      name = COALESCE(${input.name ?? null}, name),
      name_ar = COALESCE(${input.nameAr ?? null}, name_ar),
      description = COALESCE(${input.description ?? null}, description),
      compensating_control = COALESCE(${input.compensatingControl ?? null}, compensating_control),
      severity = COALESCE(${input.severity ?? null}, severity),
      active = COALESCE(${input.active ?? null}, active),
      exceptions = COALESCE(${input.exceptions === undefined ? null : sql`${JSON.stringify(input.exceptions)}::jsonb`}, exceptions),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}
