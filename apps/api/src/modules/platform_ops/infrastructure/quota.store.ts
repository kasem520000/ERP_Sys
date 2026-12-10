import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import {
  requireTenantContext,
  withTenantOnTx,
  type TenantDb,
} from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10): THE QUOTA
 * STORE — the ONLY writer of `tenant_quotas` (0194's own register: ONE
 * row per tenant, the four canon axes as the limit/used pairs, the
 * per-axis enablement, the BLOCK|WARN overage policy, the warning
 * threshold, the monthly window stamps). Every statement runs in the
 * caller's ambient tenant UoW (the stores-before pattern; the backup
 * store's own class) — the register is tenant-scoped RLS, so the
 * platform console reaches it through the per-operation tenant
 * scoping (withTenantOnTx on the platform UoW — the §3.10 precedent,
 * never a blanket GUC).
 *
 * THE COUNTER LAW (0194's own comment, carried verbatim): «the used MAY
 * exceed the limit when the policy is WARN: the enforcement middleware
 * blocks at the seam when BLOCK, the counter is the record, never the
 * enforcer» — the bumps are atomic single-statement updates; the
 * monthly window reset rides the SAME bumping UoW (a stale window is
 * reset before the bump lands — never a second UoW, never a lost
 * increment); the usage sweep recomputes the storage/documents axes
 * from the files substrate's own truth (the sweep's update is the
 * honest reconciliation, the seam checks are best-effort at the
 * tenant's own upload path).
 */

/** The register row (the console's wire shape; the axes rendered in
 * full — the board's utilization math is the reader's, the store's
 * own values are the record). */
export interface TenantQuotaRow {
  readonly id: string;
  readonly tenantId: string;
  readonly storageBytesLimit: string;
  readonly storageBytesUsed: string;
  readonly documentCountLimit: number;
  readonly documentCountUsed: number;
  readonly apiCallsMonthlyLimit: number;
  readonly apiCallsMonthlyUsed: number;
  readonly reportRunsMonthlyLimit: number;
  readonly reportRunsMonthlyUsed: number;
  readonly storageEnabled: boolean;
  readonly documentsEnabled: boolean;
  readonly apiCallsEnabled: boolean;
  readonly reportRunsEnabled: boolean;
  readonly warningThresholdPct: number;
  readonly overagePolicy: "BLOCK" | "WARN";
  readonly usageWindowStart: string;
  readonly lastWarningAt: string | null;
  readonly lastSweepAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

const QUOTA_COLUMNS = sql`id, tenant_id AS "tenantId",
  storage_bytes_limit::text AS "storageBytesLimit",
  storage_bytes_used::text AS "storageBytesUsed",
  document_count_limit AS "documentCountLimit", document_count_used AS "documentCountUsed",
  api_calls_monthly_limit AS "apiCallsMonthlyLimit", api_calls_monthly_used AS "apiCallsMonthlyUsed",
  report_runs_monthly_limit AS "reportRunsMonthlyLimit", report_runs_monthly_used AS "reportRunsMonthlyUsed",
  storage_enabled AS "storageEnabled", documents_enabled AS "documentsEnabled",
  api_calls_enabled AS "apiCallsEnabled", report_runs_enabled AS "reportRunsEnabled",
  warning_threshold_pct AS "warningThresholdPct", overage_policy AS "overagePolicy",
  usage_window_start::text AS "usageWindowStart", last_warning_at AS "lastWarningAt",
  last_sweep_at AS "lastSweepAt", created_at AS "createdAt", updated_at AS "updatedAt"`;

/** The tenant's row in the ambient scope (undefined when absent). */
export async function findRow(tx: TenantDb): Promise<TenantQuotaRow | undefined> {
  const rows = await tx.execute(sql`
    SELECT ${QUOTA_COLUMNS} FROM "tenant_quotas"
    WHERE tenant_id = ${requireTenantContext().tenantId}
  `);
  return (rows.rows as unknown as TenantQuotaRow[])[0];
}

/** Ensure the tenant's ONE row exists (the lazy provision — 0194's
 * strict unique; the defaults are 0194's own). Idempotent + read-back
 * in the ambient UoW. */
export async function ensureRow(tx: TenantDb): Promise<TenantQuotaRow> {
  await tx.execute(sql`
    INSERT INTO "tenant_quotas" ("id", "tenant_id")
    VALUES (${generateUuidV7()}, ${requireTenantContext().tenantId})
    ON CONFLICT ("tenant_id") DO NOTHING
  `);
  const row = await findRow(tx);
  if (row === undefined) {
    throw new Error("tenant quota row could not be provisioned");
  }
  return row;
}

/**
 * THE MONTHLY WINDOW RESET — one statement in the caller's UoW: when
 * the monthly window is stale (started before the current month's
 * first day, at the DB's own clock) the monthly counters reset to 0
 * and the window stamps the current month's start. The reset lands
 * BEFORE the bump in the same UoW (never a lost increment, never a
 * second round trip); the storage/documents axes are NEVER reset here
 * (they are lifetime accumulators, the sweep's own reconciliation
 * keeps them true).
 */
async function resetWindowIfStale(tx: TenantDb): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_quotas"
    SET api_calls_monthly_used = 0, report_runs_monthly_used = 0,
      usage_window_start = date_trunc('month', now())::date,
      updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND usage_window_start < date_trunc('month', now())::date
  `);
}

/**
 * Bump one monthly activity axis (+1) with the window reset in the
 * same UoW. The WARN policy may legitimately exceed the limit — the
 * counter is the record; the enforcement decision is the caller's.
 */
export async function bumpMonthlyAxis(
  tx: TenantDb,
  axis: "api_calls_monthly" | "report_runs_monthly",
): Promise<TenantQuotaRow | undefined> {
  await resetWindowIfStale(tx);
  const column =
    axis === "api_calls_monthly" ? "api_calls_monthly_used" : "report_runs_monthly_used";
  await tx.execute(sql`
    UPDATE "tenant_quotas"
    SET ${sql.raw(`"${column}"`)} = ${sql.raw(`"${column}"`)} + 1,
      updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId}
  `);
  return findRow(tx);
}

/** The sweep's absolute set (the storage/documents axes — the files
 * substrate's own truth, never an increment: the reconciliation). */
export async function setSweptAxes(
  tx: TenantDb,
  input: { readonly storageBytes: number; readonly documents: number },
): Promise<TenantQuotaRow | undefined> {
  await resetWindowIfStale(tx);
  await tx.execute(sql`
    UPDATE "tenant_quotas"
    SET storage_bytes_used = ${input.storageBytes}, document_count_used = ${input.documents},
      last_sweep_at = now(), updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId}
  `);
  return findRow(tx);
}

/** Stamp the warning evaluation (the ladder's own evidence). */
export async function stampWarning(tx: TenantDb): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_quotas" SET last_warning_at = now(), updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId}
  `);
}

export interface UpdateQuotaInput {
  readonly storageBytesLimit?: number;
  readonly documentCountLimit?: number;
  readonly apiCallsMonthlyLimit?: number;
  readonly reportRunsMonthlyLimit?: number;
  readonly storageEnabled?: boolean;
  readonly documentsEnabled?: boolean;
  readonly apiCallsEnabled?: boolean;
  readonly reportRunsEnabled?: boolean;
  readonly warningThresholdPct?: number;
  readonly overagePolicy?: "BLOCK" | "WARN";
}

/** The operator's config act (the console's update — never the counters:
 * the limits + the enablement + the policy + the threshold only; the
 * per-operation tenant scoping verbatim). */
export async function platformUpdateConfig(
  tx: TenantDb,
  tenantId: string,
  input: UpdateQuotaInput,
): Promise<TenantQuotaRow | undefined> {
  return withTenantOnTx(tenantId, tx, async () => {
    await tx.execute(sql`
      UPDATE "tenant_quotas" SET
        storage_bytes_limit = COALESCE(${input.storageBytesLimit ?? null}, storage_bytes_limit),
        document_count_limit = COALESCE(${input.documentCountLimit ?? null}, document_count_limit),
        api_calls_monthly_limit = COALESCE(${input.apiCallsMonthlyLimit ?? null}, api_calls_monthly_limit),
        report_runs_monthly_limit = COALESCE(${input.reportRunsMonthlyLimit ?? null}, report_runs_monthly_limit),
        storage_enabled = COALESCE(${input.storageEnabled ?? null}, storage_enabled),
        documents_enabled = COALESCE(${input.documentsEnabled ?? null}, documents_enabled),
        api_calls_enabled = COALESCE(${input.apiCallsEnabled ?? null}, api_calls_enabled),
        report_runs_enabled = COALESCE(${input.reportRunsEnabled ?? null}, report_runs_enabled),
        warning_threshold_pct = COALESCE(${input.warningThresholdPct ?? null}, warning_threshold_pct),
        overage_policy = COALESCE(${input.overagePolicy ?? null}, overage_policy),
        updated_at = now(), version = version + 1
      WHERE tenant_id = ${requireTenantContext().tenantId}
    `);
    return findRow(tx);
  });
}

/** The per-operation platform BRIDGE: read the target tenant's row from
 * the platform UoW (the §3.10 pattern; the lazy provision NOT run —
 * the console reads what exists, an absent row renders the honest
 * empty board, never a fabricated default; the row provisions through
 * the sweep or the seams, never a silent console insert).
 */
export async function platformFindRow(
  tx: TenantDb,
  tenantId: string,
): Promise<TenantQuotaRow | undefined> {
  return withTenantOnTx(tenantId, tx, async () => findRow(tx));
}
