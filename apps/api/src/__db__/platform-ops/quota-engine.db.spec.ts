import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { QuotaService } from "../../modules/platform_ops/application/quota-service";
import {
  enforceApiCallQuota,
  enforceReportRunQuota,
} from "../../modules/platform_ops/application/quota-seams";
import { QuotaExceededError, QuotaRowNotFoundError } from "../../modules/platform_ops/domain/quota-errors";
import * as quotaStore from "../../modules/platform_ops/infrastructure/quota.store";
import { newRunService } from "../reporting/fixtures";
import type { RunContext } from "../../modules/reporting/application/contract";

/**
 * PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10) ·
 * `quota-engine.db.spec` — THE QUOTA ENGINE (the acceptance #3's own
 * proof: «exceeding storage/documents/API-calls/report-runs limits
 * returns clear errors after warning thresholds; usage counters are
 * accurate against seeded activity» — D-05's letter):
 *
 * - THE API-CALL SEAM (the 055 limiter's own class): the bump + the
 *   BLOCK ceiling — the refused calls' bumps ride the same commit (the
 *   W-85 law); the typed refusal carries the axis + the used/limit pair.
 * - THE WARN POLICY + THE WARNING LADDER: the 80% band records ONE
 *   deduped `platform`-category warning, the 90% band ONE critical; the
 *   same-band re-bumps NEVER duplicate; a WARN overage PASSES (the
 *   counter is the record, never the enforcer).
 * - THE UPLOAD SEAM: the storage + document-count ceilings refuse the
 *   presign typed; a fresh tenant passes.
 * - THE USAGE SWEEP: the storage/documents axes recompute from the
 *   files substrate's own truth (the prefix listing's bytes + count);
 *   the stale monthly window resets at the DB's own clock.
 * - THE REPORT-RUN SEAM + THE OPERATOR EXEMPTION: the tenant-session
 *   run requests bump + block; the platformDriven runs never bump,
 *   never block (the operator plane — disclosed in the wave's message).
 * - THE CONSOLE FAMILY: the detail with the utilization bands, the
 *   operator's config act (audited; the counters NEVER touched), the
 *   honest not-found.
 * - THE TWO W-157 CONTRACTS: `platform.quota-usage` renders the four
 *   axes with the SQL-folded bands; `platform.backup-history` renders
 *   the register's own rows with the drift-verdict law — both through
 *   the REAL RunService (the registry validation + the run rows land in
 *   the operated tenant's register).
 */

const audit = new AuditService(new DrizzleAuditStore());
const files = new FilesService(new S3FilesStore());
const quotas = new QuotaService(audit, files);
const runs = newRunService();

let su: Client;
let tenantA: string;
let tenantB: string;
let tenantC: string;
let tenantD: string;
let tenantE: string;
let tenantF: string;
let tenantR: string;
let actorId: string;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  const run = Date.now().toString(36);
  actorId = generateUuidV7();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Quota Engine Operator', 'x-quota-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId, `quota-actor-${run}@fixture.test`],
  );
  const ids: string[] = [];
  for (const label of ["A", "B", "C", "D", "E", "F", "R"]) {
    const tenantId = generateUuidV7();
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
       VALUES ($1, $2, $3, 'SAR', 'SA', 'Asia/Riyadh')`,
      [tenantId, `Quota Engine Tenant ${label}`, `مستأجر الحصص ${label}`],
    );
    ids.push(tenantId);
  }
  [tenantA, tenantB, tenantC, tenantD, tenantE, tenantF, tenantR] = ids as [
    string, string, string, string, string, string, string,
  ];

  // --- The per-arm quota configurations (0194's own register): the
  // --- seams provision the rows INSIDE their own tenant UoWs FIRST
  // --- (committed — the fixture's superuser UPDATE runs AFTER the
  // --- provision commits; the honest-session catch: the first draft
  // --- updated through the superuser connection WHILE the UoW was
  // --- still open — the row was invisible cross-connection and the
  // --- config never landed), then the shapes the arms assert against.
  for (const [tenantId, shape] of [
    [ids[0]!, "UPDATE tenant_quotas SET api_calls_monthly_limit = 3, overage_policy = 'BLOCK'"],
    [ids[1]!, "UPDATE tenant_quotas SET api_calls_monthly_limit = 10, overage_policy = 'WARN'"],
    [ids[2]!, "UPDATE tenant_quotas SET storage_bytes_limit = 100, document_count_limit = 1, overage_policy = 'BLOCK'"],
    [ids[5]!, "UPDATE tenant_quotas SET report_runs_monthly_limit = 1, overage_policy = 'BLOCK'"],
  ] as const) {
    await withTenant(tenantId, async (tx) => {
      await quotaStore.ensureRow(tx);
    });
    await su.query(`${shape} WHERE tenant_id = $1`, [tenantId]);
  }
});

afterAll(async () => {
  await su?.end().catch(() => undefined);
});

describe("PHASE-059 W-157 — THE QUOTA ENGINE (D-05 — counters, seams, thresholds, the clear refusals)", () => {
  it("Q1 — THE API-CALL SEAM (BLOCK): the ceiling refuses typed and the refused call's bump lands", async () => {
    for (let i = 0; i < 3; i += 1) {
      await enforceApiCallQuota(tenantA);
    }
    let refused: QuotaExceededError | undefined;
    try {
      await enforceApiCallQuota(tenantA);
    } catch (error) {
      refused = error instanceof QuotaExceededError ? error : undefined;
    }
    expect(refused).toBeDefined();
    expect((refused!.details as { axis: string }).axis).toBe("api_calls_monthly");
    expect((refused!.details as { used: string }).used).toBe("4");
    expect((refused!.details as { limit: string }).limit).toBe("3");
    expect((refused!.details as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0);
    // THE W-85 LAW: the refused call's bump rode the same commit — the
    // counter reflects the CALLS (4), never only the successes (3).
    const row = await withTenant(tenantA, async (tx) => quotaStore.findRow(tx));
    expect(row!.apiCallsMonthlyUsed).toBe(4);
    expect(row!.apiCallsMonthlyLimit).toBe(3);
    expect(row!.overagePolicy).toBe("BLOCK");
  });

  it("Q2 — THE WARN POLICY + THE WARNING LADDER: one deduped warning at 80, one critical at 90, the overage PASSES", async () => {
    // 8 of 10 = the 80% band: ONE warning lands.
    for (let i = 0; i < 8; i += 1) {
      await enforceApiCallQuota(tenantB);
    }
    const warn = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM notifications
       WHERE tenant_id = $1 AND category = 'platform' AND severity = 'warning'`,
      [tenantB],
    );
    expect(warn.rows[0]!.n).toBe(1);
    // The same-band re-bump never duplicates (the window key).
    await enforceApiCallQuota(tenantB);
    const warnAfter = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM notifications
       WHERE tenant_id = $1 AND category = 'platform' AND severity = 'warning'`,
      [tenantB],
    );
    expect(warnAfter.rows[0]!.n).toBe(1);
    // 9 of 10 = the 90% band: ONE critical lands (the new band's own key).
    await enforceApiCallQuota(tenantB);
    const critical = await su.query<{ n: number; dedupe: string }>(
      `SELECT count(*)::int AS n, max(dedupe_key) AS dedupe FROM notifications
       WHERE tenant_id = $1 AND category = 'platform' AND severity = 'critical'`,
      [tenantB],
    );
    expect(critical.rows[0]!.n).toBe(1);
    expect(critical.rows[0]!.dedupe).toContain("quota-api_calls_monthly-90-");
    // THE WARN OVERAGE PASSES (the counter is the record, never the
    // enforcer): 12 > 10 and no throw (8 + the re-bump + the critical
    // band's bump + the two overage bumps).
    await enforceApiCallQuota(tenantB);
    await enforceApiCallQuota(tenantB);
    const row = await withTenant(tenantB, async (tx) => quotaStore.findRow(tx));
    expect(row!.apiCallsMonthlyUsed).toBe(12);
  });

  it("Q3 — THE UPLOAD SEAM: the storage + document-count ceilings refuse the presign typed", async () => {
    // Seed the substrate truth: ONE artifact of 60 bytes under C's prefix,
    // then the sweep reconciles the counters (60 / 1).
    await files.writeArtifact(tenantC, "backup_snapshot", "quota-fixture.bin", Buffer.alloc(60));
    await quotas.sweepTenant(tenantC);
    const row = await withTenant(tenantC, async (tx) => quotaStore.findRow(tx));
    expect(Number(row!.storageBytesUsed)).toBe(60);
    expect(row!.documentCountUsed).toBe(1);

    // THE STORAGE CEILING: 60 + 50 > 100 — the presign refuses typed.
    let refused: QuotaExceededError | undefined;
    try {
      await files.issueUploadUrl(tenantC, {
        sizeBytes: 50,
        contentType: "application/pdf",
        filename: "over-storage.pdf",
      });
    } catch (error) {
      refused = error instanceof QuotaExceededError ? error : undefined;
    }
    expect(refused).toBeDefined();
    expect((refused!.details as { axis: string }).axis).toBe("storage_bytes");

    // THE DOCUMENT-COUNT CEILING: 1 + 1 > 1 — the presign refuses typed.
    let refusedDoc: QuotaExceededError | undefined;
    try {
      await files.issueUploadUrl(tenantC, {
        sizeBytes: 10,
        contentType: "application/pdf",
        filename: "over-count.pdf",
      });
    } catch (error) {
      refusedDoc = error instanceof QuotaExceededError ? error : undefined;
    }
    expect(refusedDoc).toBeDefined();
    expect((refusedDoc!.details as { axis: string }).axis).toBe("document_count");

    // A fresh tenant (D, the 0194 defaults: 5 GiB / 50k) passes.
    const ok = await files.issueUploadUrl(tenantD, {
      sizeBytes: 50,
      contentType: "application/pdf",
      filename: "fresh.pdf",
    });
    expect(ok.key).toContain(tenantD);
  });

  it("Q4 — THE USAGE SWEEP: the substrate's own truth + the stale monthly window resets at the DB's clock", async () => {
    await files.writeArtifact(tenantE, "backup_snapshot", "sweep-a.bin", Buffer.alloc(120));
    await files.writeArtifact(tenantE, "backup_snapshot", "sweep-b.bin", Buffer.alloc(80));
    // A STALE monthly window with old counters (the backdated row — the
    // reset's own fixture; the superuser UPDATE runs after the
    // provision UoW commits — the cross-connection visibility law).
    await withTenant(tenantE, async (tx) => {
      await quotaStore.ensureRow(tx);
    });
    await su.query(
      `UPDATE tenant_quotas SET usage_window_start = date_trunc('month', now())::date - 35,
        api_calls_monthly_used = 7, report_runs_monthly_used = 4 WHERE tenant_id = $1`,
      [tenantE],
    );
    const swept = await quotas.sweepTenant(tenantE);
    expect(swept).toBeDefined();
    expect(Number(swept!.storageBytesUsed)).toBe(200);
    expect(swept!.documentCountUsed).toBe(2);
    expect(swept!.apiCallsMonthlyUsed).toBe(0);
    expect(swept!.reportRunsMonthlyUsed).toBe(0);
    expect(swept!.lastSweepAt).not.toBeNull();
    // The window stamps the CURRENT month's start (the DB's own clock).
    const window = await su.query<{ w: string }>(
      `SELECT usage_window_start::text AS w FROM tenant_quotas WHERE tenant_id = $1`,
      [tenantE],
    );
    expect(window.rows[0]!.w).toBe(
      (await su.query<{ w: string }>(`SELECT date_trunc('month', now())::date::text AS w`)).rows[0]!.w,
    );
  });

  it("Q5 — THE REPORT-RUN SEAM + THE OPERATOR EXEMPTION: the tenant session blocks, the platform plane never consumes", async () => {
    await withTenant(tenantF, async (tx) => {
      await quotaStore.ensureRow(tx);
    });
    await su.query(
      `UPDATE tenant_quotas SET report_runs_monthly_limit = 1, overage_policy = 'BLOCK'
       WHERE tenant_id = $1`,
      [tenantF],
    );
    await enforceReportRunQuota(tenantF);
    let refused: QuotaExceededError | undefined;
    try {
      await enforceReportRunQuota(tenantF);
    } catch (error) {
      refused = error instanceof QuotaExceededError ? error : undefined;
    }
    expect(refused).toBeDefined();
    expect((refused!.details as { axis: string }).axis).toBe("report_runs_monthly");
    // THE OPERATOR EXEMPTION: platformDriven never bumps, never blocks —
    // the operator's own evidence exports stay reachable over the
    // tenant's budget (the counter stays 2, the exemption consumed 0).
    await enforceReportRunQuota(tenantF, { platformDriven: true });
    await enforceReportRunQuota(tenantF, { platformDriven: true });
    const row = await withTenant(tenantF, async (tx) => quotaStore.findRow(tx));
    expect(row!.reportRunsMonthlyUsed).toBe(2);
  });

  it("Q6 — THE CONSOLE FAMILY: the detail bands, the audited config act (the counters NEVER touched), the honest not-found", async () => {
    await withTenant(tenantA, async (tx) => {
      await quotaStore.ensureRow(tx);
    });
    const detail = await quotas.detail(tenantA);
    expect(detail.row.tenantId).toBe(tenantA);
    expect(detail.bands["api_calls_monthly"]!.used).toBe(4);
    expect(detail.bands["api_calls_monthly"]!.limit).toBe(3);
    expect(detail.bands["api_calls_monthly"]!.pct).toBeGreaterThan(133);

    // THE CONFIG ACT: the limits change, the counters NEVER.
    const updated = await quotas.updateConfig(actorId, tenantA, {
      apiCallsMonthlyLimit: 100,
      warningThresholdPct: 90,
      overagePolicy: "WARN",
    });
    expect(updated.apiCallsMonthlyLimit).toBe(100);
    expect(updated.warningThresholdPct).toBe(90);
    expect(updated.overagePolicy).toBe("WARN");
    expect(updated.apiCallsMonthlyUsed).toBe(4);
    // The platform ledger carries the operator's act.
    const ledger = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id IS NULL AND action = 'platform.quotas.config_updated'
         AND after->>'tenantId' = $1 AND actor_id = $2`,
      [tenantA, actorId],
    );
    expect(ledger.rows[0]!.n).toBe(1);

    // The honest not-found (an absent row renders 404, never a default).
    let absent: QuotaRowNotFoundError | undefined;
    try {
      await quotas.detail(tenantD === undefined ? "" : generateUuidV7());
    } catch (error) {
      absent = error instanceof QuotaRowNotFoundError ? error : undefined;
    }
    expect(absent).toBeDefined();
  });

  it("Q7 — THE TWO W-157 CONTRACTS through the real RunService: the quota axes render with the SQL-folded bands; the backup register renders with the drift-verdict law", async () => {
    // Seed the operated tenant's registers: the quota row (shaped) + the
    // backup register (a COMPLETED source + a COMPLETED drill with the
    // drift record + timings, and a FAILED drill with its error — the
    // register's own evidence, direct SQL: the W-154 spec proves the
    // machinery; this arm proves the CONTRACT's read).
    await withTenant(tenantR, async (tx) => {
      await quotaStore.ensureRow(tx);
    });
    await su.query(
      `UPDATE tenant_quotas SET api_calls_monthly_limit = 10, api_calls_monthly_used = 8,
        overage_policy = 'WARN', warning_threshold_pct = 80 WHERE tenant_id = $1`,
      [tenantR],
    );
    const sourceId = generateUuidV7();
    const drillId = generateUuidV7();
    const failedId = generateUuidV7();
    await su.query(
      `INSERT INTO tenant_backup_jobs (id, tenant_id, job_no, kind, status, is_drill,
         artifact_uri, artifact_bytes, checksum_sha256, row_count, duration_ms,
         drift_row_count, drift_checksum, phase_timings, started_at, completed_at)
       VALUES ($1, $2, 'BK-2026-000001', 'FULL', 'COMPLETED', false,
         's3://erp-test-files/quota-fixture/source.snapshot.json', 2048, 'deadbeef', 5, 120,
         NULL, NULL, '{"exportMs": 100}'::jsonb, now(), now())`,
      [sourceId, tenantR],
    );
    await su.query(
      `INSERT INTO tenant_backup_jobs (id, tenant_id, job_no, kind, status, is_drill,
         artifact_uri, artifact_bytes, checksum_sha256, row_count, duration_ms,
         drift_row_count, drift_checksum, phase_timings, started_at, completed_at)
       VALUES ($1, $2, 'BK-2026-000002', 'FULL', 'COMPLETED', true,
         's3://erp-test-files/quota-fixture/source.snapshot.json', 2048, 'deadbeef', 5, 220,
         0, 'cafe1234', '{"restoreMs": 90, "verifyMs": 80, "auto": true}'::jsonb, now(), now())`,
      [drillId, tenantR],
    );
    await su.query(
      `INSERT INTO tenant_backup_jobs (id, tenant_id, job_no, kind, status, is_drill,
         error, phase_timings, started_at, completed_at)
       VALUES ($1, $2, 'BK-2026-000003', 'FULL', 'FAILED', true,
         'the artifact is missing from the substrate', '{"restoreMs": null}'::jsonb, now(), now())`,
      [failedId, tenantR],
    );

    // THE PLATFORM RUN CONTEXT (the operator plane): the admin's own
    // permission set carries the platform.* keys; platformDriven exempts
    // the run from the tenant's own report-run budget.
    const ctx: RunContext = {
      tenantId: tenantR,
      userId: actorId,
      effectiveBranchIds: null,
      baseCurrency: "SAR",
      permissions: new Set(["platform.quotas", "platform.backups"]),
      platformDriven: true,
    };
    const now = new Date();
    const outcome = await withTenant(tenantR, () =>
      runs.run({
        reportKey: "platform.quota-usage",
        params: { locale: "en" },
        ctx,
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const quotaResult = outcome.result as unknown as {
      rows: { values: Record<string, string> }[];
      assertions: { id: string; status: string }[];
    };
    const axes = quotaResult.rows.map((row) => row.values.axis);
    expect(axes).toEqual([
      "storage_bytes",
      "document_count",
      "api_calls_monthly",
      "report_runs_monthly",
    ]);
    const apiAxis = quotaResult.rows.find((row) => row.values.axis === "api_calls_monthly")!;
    expect(apiAxis.values.used).toBe("8");
    expect(apiAxis.values.limit).toBe("10");
    // The DB's own round(...,1)::text renders "80.0" — the exact wire
    // text, never a JS float trim.
    expect(apiAxis.values.band).toBe("80.0%");
    expect(
      quotaResult.assertions.every((a) => a.status === "PASS"),
    ).toBe(true);

    const historyOutcome = await withTenant(tenantR, () =>
      runs.run({
        reportKey: "platform.backup-history",
        params: {
          dateFrom: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
          dateTo: now.toISOString().slice(0, 10),
          locale: "en",
        },
        ctx,
      }),
    );
    expect(historyOutcome.status).toBe("SUCCEEDED");
    const history = historyOutcome.result as unknown as {
      rows: { values: Record<string, string> }[];
      assertions: { id: string; status: string }[];
    };
    expect(history.rows).toHaveLength(3);
    const drill = history.rows.find((row) => row.values.jobNo === "BK-2026-000002")!;
    expect(drill.values.driftRowCount).toBe("0");
    expect(drill.values.restoreMs).toBe("90");
    expect(drill.values.verifyMs).toBe("80");
    const failed = history.rows.find((row) => row.values.jobNo === "BK-2026-000003")!;
    expect(failed.values.error).toBe("the artifact is missing from the substrate");
    expect(
      history.assertions.every((a) => a.status === "PASS"),
    ).toBe(true);

    // THE ISOLATION ARM: the platform-driven run for tenant R landed in
    // R's OWN report_runs register (RLS) — and the platform plane's
    // withPlatformScope read sees the quota row of R only through the
    // per-operation scoping (the §3.10 precedent).
    const runRows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM report_runs WHERE tenant_id = $1
         AND report_key IN ('platform.quota-usage', 'platform.backup-history')`,
      [tenantR],
    );
    expect(runRows.rows[0]!.n).toBe(2);
  });
});
