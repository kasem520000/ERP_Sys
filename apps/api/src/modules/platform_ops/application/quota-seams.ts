import { withTenant } from "../../../infra/db/tenant-context";
import { InboxService } from "../../notifications/application/inbox-service";
import type { TenantQuotaRow } from "../infrastructure/quota.store";
import * as store from "../infrastructure/quota.store";
import { QuotaExceededError, type QuotaAxis } from "../domain/quota-errors";

/**
 * PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10): THE QUOTA
 * ENFORCEMENT SEAMS (D-05's own letter: «the enforcement middleware
 * wraps the platform API key plane (the 055 limiter seam) + the
 * report-run + document-create seams») — the THREE declared seams, one
 * file, deliberately dependency-lean (the store + the tenant context
 * + the inbox ONLY — the seam file never imports the files module or
 * the reporting module, so the wrapped seams never cycle):
 *
 * 1. `enforceApiCallQuota` — the 055 limiter seam (api-rate-limiter's
 *    enforceKeyFloors): every resolved public-API call bumps
 *    `api_calls_monthly_used` (the refused calls bump too — the
 *    counter reflects the CALLS, the W-85 law) and enforces the
 *    ceiling: BLOCK → the typed QUOTA_EXCEEDED refusal (429 with the
 *    window-reset Retry-After semantics); WARN → the call passes and
 *    the warning ladder records the band.
 * 2. `enforceReportRunQuota` — the reporting run seam (RunService.run):
 *    every tenant-session run REQUEST bumps
 *    `report_runs_monthly_used` + enforces. THE OPERATOR EXEMPTION:
 *    the platform console's own evidence exports pass
 *    `platformDriven: true` — the operator plane is NEVER blocked by
 *    the tenant's budget and NEVER consumes it (the quota is the
 *    TENANT's own usage axis; the operator's console acts are not
 *    tenant usage — disclosed in the wave's message).
 * 3. `enforceDocumentUploadQuota` — the files upload-issuance seam
 *    (FilesService.issueUploadUrl): the storage + document-count
 *    check BEFORE the presign (best-effort at the tenant's own upload
 *    path — the SWEEP keeps the counters true against the files
 *    substrate; the seam checks the last-swept truth, disclosed).
 *
 * THE WARNING LADDER (D-05: «warning thresholds at 80/90%
 * (notifications)»): after every bump the band evaluates at the row's
 * own threshold (the 0194 default 80) and the fixed 90 — ONE deduped
 * `platform`-category notification per axis per band per window (the
 * dedupe key `quota-{axis}-{band}-{windowStart}`; the uq_notifications
 * dedupe law — the ladder never spams, the band re-entry in the next
 * window is a NEW key). Severity: warning at the row's threshold band,
 * critical at 90. A healthy pass is silent.
 *
 * THE HONEST SKIP: a tenant with NO quota row (never provisioned) is
 * NEVER blocked — the seam provisions the row (the lazy ensure — 0194's
 * defaults) and proceeds; the quota plane is the OPERATOR's opt-in
 * surface, the seams make it true, they never fabricate a block.
 */

const inbox = new InboxService();

/** The fixed critical band (90%); the warning band is the row's own
 * `warning_threshold_pct` (0194's default 80). */
export const QUOTA_CRITICAL_BAND_PCT = 90;

/** The axis's (used, limit) pair off the row. */
function axisPair(
  row: TenantQuotaRow,
  axis: QuotaAxis,
): { used: number; limit: number; enabled: boolean } {
  switch (axis) {
    case "api_calls_monthly":
      return {
        used: row.apiCallsMonthlyUsed,
        limit: row.apiCallsMonthlyLimit,
        enabled: row.apiCallsEnabled,
      };
    case "report_runs_monthly":
      return {
        used: row.reportRunsMonthlyUsed,
        limit: row.reportRunsMonthlyLimit,
        enabled: row.reportRunsEnabled,
      };
    case "storage_bytes":
      return {
        used: Number(row.storageBytesUsed),
        limit: Number(row.storageBytesLimit),
        enabled: row.storageEnabled,
      };
    case "document_count":
      return {
        used: row.documentCountUsed,
        limit: row.documentCountLimit,
        enabled: row.documentsEnabled,
      };
  }
}

/** The window-reset Retry-After semantics (the seconds to the month's
 * end at the DB's own clock — the row's window carries the month
 * start; ceiled, never below 1). For the lifetime axes there is no
 * reset (0 — the honest "upgrade or clean up" verdict). */
function retryAfterSeconds(axis: QuotaAxis, row: TenantQuotaRow): number {
  if (axis !== "api_calls_monthly" && axis !== "report_runs_monthly") {
    return 0;
  }
  const windowStart = Date.parse(`${row.usageWindowStart}T00:00:00Z`);
  const monthEndMs =
    Number.isNaN(windowStart)
      ? Date.now()
      : windowStart + 31 * 24 * 60 * 60 * 1000;
  const remaining = Math.max(0, monthEndMs - Date.now());
  return Math.max(1, (remaining + 999) / 1000 | 0);
}

/**
 * THE WARNING LADDER — evaluate the axis band + record the deduped
 * notification (inside the caller's ambient tenant scope; the caller
 * stamps the row). Returns the bands recorded (never throws — a
 * warning failure never blocks the seam's own flow).
 */
async function evaluateAxisWarnings(
  row: TenantQuotaRow,
  axes: readonly QuotaAxis[],
): Promise<void> {
  for (const axis of axes) {
    const { used, limit } = axisPair(row, axis);
    if (limit <= 0) continue;
    const pct = (used / limit) * 100;
    const band =
      pct >= QUOTA_CRITICAL_BAND_PCT
        ? "90"
        : pct >= row.warningThresholdPct
          ? String(row.warningThresholdPct)
          : null;
    if (band === null) continue;
    const critical = band === "90";
    await inbox
      .record({
        category: "platform",
        severity: critical ? "critical" : "warning",
        title: {
          en: critical
            ? "Quota at critical usage"
            : "Quota approaching its limit",
          ar: critical
            ? "الحصة عند الاستخدام الحرج"
            : "الحصة تقترب من حدها",
        },
        body: {
          en: `The tenant's ${axis} quota is at ${pct.toFixed(1)}% (${used} of ${limit}). ${critical ? "The hard ceiling is imminent; the next exceeding call will be refused when the policy is BLOCK." : "Plan ahead: the ceiling refuses calls when reached (the BLOCK policy)."} The platform operator can adjust the limit from the quotas console.`,
          ar: `حصة ${axis} للمستأجر عند ${pct.toFixed(1)}٪ (${used} من ${limit}). ${critical ? "الحد الأقصى وشيک؛ ستُرفض النداءات التجاوزية عند سياسة الحجب." : "خطط مسبقاً: يرفض الحد الأقصى النداءات عند بلوغه (سياسة الحجب)."} يمكن لمشغّل المنصة تعديل الحد من لوحة الحصص.`,
        },
        dedupeKey: `quota-${axis}-${band}-${row.usageWindowStart}`,
      })
      .catch(() => undefined);
  }
}

/** THE 055 SEAM: bump + enforce the monthly API-call axis. The refused
 * calls' bumps + the warning bands + the stamp all ride ONE tenant UoW
 * (the W-85 law: the counter survives the refusal — the block verdict
 * is evaluated AFTER the bumping UoW commits, so the throw can never
 * roll the bump back; the warning ladder records INSIDE the UoW where
 * the ambient tenant scope lives — the honest-session catch: the
 * first draft ran the ladder OUTSIDE the scope and tenantTx() refused,
 * silently swallowed — fixed here). */
export async function enforceApiCallQuota(tenantId: string): Promise<void> {
  const blocked = await withTenant(tenantId, async (tx) => {
    await store.ensureRow(tx);
    const row = await store.bumpMonthlyAxis(tx, "api_calls_monthly");
    if (row === undefined) return undefined;
    await evaluateAxisWarnings(row, ["api_calls_monthly"]).catch(() => undefined);
    await store.stampWarning(tx);
    const { used, limit, enabled } = axisPair(row, "api_calls_monthly");
    if (!(enabled && row.overagePolicy === "BLOCK" && used > limit)) return undefined;
    return {
      axis: "api_calls_monthly" as const,
      used,
      limit,
      overagePolicy: row.overagePolicy,
      retryAfterSeconds: retryAfterSeconds("api_calls_monthly", row),
    };
  });
  // THE THROW AFTER THE COMMIT (the W-85 law): the refused call's bump
  // is already durable when this throws.
  if (blocked !== undefined) {
    throw new QuotaExceededError(blocked);
  }
}

/** THE REPORTING SEAM: bump + enforce the monthly report-run axis.
 * `platformDriven: true` = the platform console's own evidence export
 * — NEVER blocked, NEVER consumes the tenant's budget (the operator
 * plane; disclosed in the wave's commit message). The same one-UoW
 * law as the API seam (the bump + the ladder + the stamp ride one
 * commit; the throw lands after it). */
export async function enforceReportRunQuota(
  tenantId: string,
  options: { readonly platformDriven?: boolean } = {},
): Promise<void> {
  if (options.platformDriven === true) return;
  const blocked = await withTenant(tenantId, async (tx) => {
    await store.ensureRow(tx);
    const row = await store.bumpMonthlyAxis(tx, "report_runs_monthly");
    if (row === undefined) return undefined;
    await evaluateAxisWarnings(row, ["report_runs_monthly"]).catch(() => undefined);
    await store.stampWarning(tx);
    const { used, limit, enabled } = axisPair(row, "report_runs_monthly");
    if (!(enabled && row.overagePolicy === "BLOCK" && used > limit)) return undefined;
    return {
      axis: "report_runs_monthly" as const,
      used,
      limit,
      overagePolicy: row.overagePolicy,
      retryAfterSeconds: retryAfterSeconds("report_runs_monthly", row),
    };
  });
  if (blocked !== undefined) {
    throw new QuotaExceededError(blocked);
  }
}

/** THE FILES SEAM: the storage + document-count check BEFORE the
 * presign (the document-create seam — the new uploaded document
 * draws `sizeBytes` of storage + one document). The counters are the
 * last-swept truth (the sweep reconciles them against the files
 * substrate; the seam checks the honest record it has, disclosed). */
export async function enforceDocumentUploadQuota(
  tenantId: string,
  sizeBytes: number,
): Promise<void> {
  const row = await withTenant(tenantId, async (tx) => store.ensureRow(tx));
  if (row === undefined) return;
  const storage = axisPair(row, "storage_bytes");
  if (row.storageEnabled && row.overagePolicy === "BLOCK" && storage.used + sizeBytes > storage.limit) {
    throw new QuotaExceededError({
      axis: "storage_bytes",
      used: storage.used + sizeBytes,
      limit: storage.limit,
      overagePolicy: row.overagePolicy,
    });
  }
  const documents = axisPair(row, "document_count");
  if (
    row.documentsEnabled &&
    row.overagePolicy === "BLOCK" &&
    documents.used + 1 > documents.limit
  ) {
    throw new QuotaExceededError({
      axis: "document_count",
      used: documents.used + 1,
      limit: documents.limit,
      overagePolicy: row.overagePolicy,
    });
  }
}

/**
 * THE SWEEP-FACING LADDER — evaluate ALL FOUR axes (the sweep is the
 * storage/documents axes' only evaluation point — they carry no bump
 * events; the monthly axes evaluate here too, deduped against their
 * seam-time bands by the same window key). Called by the QuotaService
 * inside the tenant scope; never throws.
 */
export async function evaluateWarningsForRow(
  row: TenantQuotaRow,
): Promise<void> {
  await evaluateAxisWarnings(row, [
    "api_calls_monthly",
    "report_runs_monthly",
    "storage_bytes",
    "document_count",
  ]).catch(() => undefined);
}
