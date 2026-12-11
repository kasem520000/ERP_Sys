import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import type { TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11): THE FINOPS
 * STORE — the ONLY writer of `finops_cost_records` (0194's own register:
 * the cloud-billing ingestion, the raw export line preserved verbatim,
 * the idempotent natural key). Every statement runs in the caller's
 * ambient UoW (the stores-before pattern; the quota store's own class).
 *
 * THE APPEND-ONLY LAW (0194's own grants discipline, carried verbatim):
 * the register is INSERT + SELECT only — a cost line is NEVER edited;
 * corrections arrive as new lines (the billing export's own evidence
 * discipline). The re-ingest of the same export line hits the natural
 * key `uq_finops_ingest_natural_key` (UNIQUE NULLS NOT DISTINCT over
 * (source, billing_period, service, tenant_id, module)) and SKIPS —
 * the idempotent ingestion floor; the ON CONFLICT ... DO NOTHING +
 * RETURNING shape returns ONLY the rows that actually landed, so the
 * service counts inserted vs skipped honestly, never a re-doubled sum.
 *
 * THE RLS SCOPING (0194 §4's own policy): a TENANT-labeled row inserts
 * and reads under the TENANT GUC (the caller's withTenantOnTx — the
 * per-operation scoping, §3.10); the NULL-tenant platform-shared lines
 * live behind the PLATFORM GUC only (the audit ledger's platform-rows
 * shape — a shared cost line is never a tenant's own read). The store
 * never bypasses the policy: the ambient scope is the caller's own.
 */

/** One ingested cost line (the console's wire shape — the money axis
 * as PG's exact wire text, never a JS number). */
export interface FinopsCostRow {
  readonly id: string;
  readonly tenantId: string | null;
  readonly billingPeriod: string;
  readonly service: string;
  readonly module: string | null;
  readonly costAmount: string;
  readonly currency: string;
  readonly source: string;
  readonly rawLine: Record<string, unknown> | null;
  readonly ingestedAt: string;
}

const FINOPS_COLUMNS = sql`id, tenant_id AS "tenantId", billing_period AS "billingPeriod",
  service, module, cost_amount::text AS "costAmount", currency, source,
  raw_line AS "rawLine", ingested_at AS "ingestedAt"`;

export interface InsertFinopsInput {
  readonly tenantId: string | null;
  readonly billingPeriod: string;
  readonly service: string;
  readonly module: string | null;
  readonly costAmount: string;
  readonly currency: string;
  readonly source: string;
  /** The raw export line preserved verbatim (the evidence discipline). */
  readonly rawLine: Record<string, unknown>;
}

/**
 * Insert ONE line in the ambient scope (tenant GUC for a tenant-labeled
 * row; platform GUC for a shared row) — idempotent on the natural key.
 * Returns the landed row's id, or undefined when the natural key skipped
 * it (the re-ingest floor; the caller resolves the existing row's id
 * through findRecordIdByNaturalKey when it needs the anchor).
 */
export async function insertRecord(
  tx: TenantDb,
  input: InsertFinopsInput,
): Promise<string | undefined> {
  const result = await tx.execute<{ id: string }>(sql`
    INSERT INTO "finops_cost_records" ("id", "tenant_id", "billing_period",
      "service", "module", "cost_amount", "currency", "source", "raw_line")
    VALUES (${generateUuidV7()}, ${input.tenantId}, ${input.billingPeriod},
      ${input.service}, ${input.module}, ${input.costAmount}, ${input.currency},
      ${input.source}, ${JSON.stringify(input.rawLine)}::jsonb)
    ON CONFLICT ON CONSTRAINT "uq_finops_ingest_natural_key" DO NOTHING
    RETURNING id
  `);
  return result.rows[0]?.id;
}

/** The natural-key row's id in the AMBIENT scope (NULL-safe axes —
 * the unique's own NULLS NOT DISTINCT semantics re-expressed for the
 * lookup; the caller reaches for it when an insert skipped — the row
 * exists by the skip's own meaning, the id is the audit anchor). */
export async function findRecordIdByNaturalKey(
  tx: TenantDb,
  input: {
    readonly tenantId: string | null;
    readonly billingPeriod: string;
    readonly service: string;
    readonly module: string | null;
    readonly source: string;
  },
): Promise<string | undefined> {
  const rows = await tx.execute<{ id: string }>(sql`
    SELECT id FROM "finops_cost_records"
    WHERE source = ${input.source}
      AND billing_period = ${input.billingPeriod}
      AND service = ${input.service}
      AND tenant_id IS NOT DISTINCT FROM ${input.tenantId}
      AND module IS NOT DISTINCT FROM ${input.module}
    LIMIT 1
  `);
  return rows.rows[0]?.id;
}

/** The register page in the AMBIENT scope (the caller's own scoping
 * law): the period's rows, newest-ingested first, keyset-paginated.
 * The platform scope reads the SHARED (NULL-tenant) lines; a tenant
 * scope reads that tenant's lines — the policy is the reader's own. */
export async function listRecords(
  tx: TenantDb,
  input: {
    readonly period: string;
    readonly limit: number;
    readonly cursor?: { readonly ingestedAt: string; readonly id: string };
  },
): Promise<readonly FinopsCostRow[]> {
  const cursorFilter = input.cursor
    ? sql` AND (ingested_at, id) < (${input.cursor.ingestedAt}::timestamptz, ${input.cursor.id})`
    : sql``;
  const rows = await tx.execute(sql`
    SELECT ${FINOPS_COLUMNS} FROM "finops_cost_records"
    WHERE billing_period = ${input.period}${cursorFilter}
    ORDER BY ingested_at DESC, id DESC
    LIMIT ${input.limit}
  `);
  return rows.rows as unknown as FinopsCostRow[];
}

/**
 * THE REGISTER'S OWN TRUTH — the period's honest currency pools in the
 * AMBIENT scope: the per-currency SUM (folded in SQL at the DB's own
 * numeric, exact wire text) + the line count. The allocation board
 * reads the SAME sums (never a second truth).
 */
export async function periodPools(
  tx: TenantDb,
  period: string,
): Promise<readonly { currency: string; cost: string; lines: number }[]> {
  const rows = await tx.execute<{ currency: string; cost: string; lines: string }>(sql`
    SELECT currency, sum(cost_amount)::text AS cost, count(*)::text AS lines
    FROM "finops_cost_records"
    WHERE billing_period = ${period}
    GROUP BY currency
    ORDER BY currency
  `);
  return rows.rows.map((row) => ({ currency: row.currency, cost: row.cost, lines: Number(row.lines) }));
}

/**
 * The ACTIVE tenants (the allocation fleet — the platform plane's own
 * read: the platform GUC sees the tenants register; the weights ride
 * the quota counters of exactly this fleet, never a suspended tenant).
 */
export async function platformListActiveTenants(
  tx: TenantDb,
): Promise<readonly { tenantId: string; name: string }[]> {
  const rows = await tx.execute<{ tenantId: string; name: string }>(sql`
    SELECT id AS "tenantId", name FROM tenants
    WHERE status = 'ACTIVE'
    ORDER BY name
  `);
  return rows.rows;
}
