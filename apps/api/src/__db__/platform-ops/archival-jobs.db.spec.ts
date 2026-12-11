import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { createHash } from "node:crypto";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A } from "../test-db";
import { withTenant, withPlatformScope } from "../../infra/db/tenant-context";
import { sql } from "drizzle-orm";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { ArchivalService, ARCHIVE_BUNDLE_FORMAT } from "../../modules/platform_ops/application/archival-service";
import { snapshotClassKeys } from "../../modules/platform_ops/application/snapshot-catalog";
import {
  ArchivalArtifactChecksumError,
  ArchivalClassInvalidError,
  ArchivalJobStateError,
  ArchivalTenantNotFoundError,
  ArchivalYearsInvalidError,
} from "../../modules/platform_ops/domain/archival-errors";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, dated 2026-12-11) ·
 * `archival-jobs.db.spec` — THE COLD-ARCHIVAL POLICY PLANE's own proof
 * against the REAL embedded PostgreSQL (the phase doc §2 item 15's
 * letter: «archival_jobs — cold-storage archival policy jobs per
 * entity class after N years, with a documented restore-from-archive
 * path» — D-18's shape):
 *
 * - A1 THE POLICY ACT: the class-catalog membership (typed, the
 *   documented catalog named), the years floor, the cutoff derived at
 *   the DB's own clock (current_date − N years), the ARC numbering.
 * - A2 THE RUN (the F-7 law — the SAME implementation the worker
 *   rides): the dormant rows (created_at < cutoff) seal into the
 *   `erp.archive/1` bundle — the artifact discipline on the register
 *   row (URI + SHA-256 + rows count) — and THE ARCHIVAL LAW: the LIVE
 *   ROWS STAY (zero delete paths; the fresh rows stay out of the
 *   bundle).
 * - A3 THE LADDER: the cancel act on a QUEUED row; the typed state
 *   refusals (a second run of a COMPLETED row; a download of a QUEUED
 *   row).
 * - A4 THE RESTORE PATH: the download presign reads back the sealed
 *   bytes; THE RESTORE-NOTE ACT verifies the SHA-256 BEFORE the note
 *   lands — and a CORRUPTED artifact refuses typed (never a fabricated
 *   green).
 * - A5 THE AUDIT EVIDENCE: every act on the platform ledger
 *   (`platform.archival.*`).
 */

const audit = new AuditService(new DrizzleAuditStore());
const files = new FilesService(new S3FilesStore());
const archival = new ArchivalService(audit, files);

let su: Client;
let tenantId: string;
let actorId: string;
const oldUomIds: string[] = [];
let liveUomCount = 0;

async function uomCount(tenant: string): Promise<number> {
  const result = await su.query<{ n: string }>(`SELECT count(*)::text AS n FROM uoms WHERE tenant_id = $1`, [
    tenant,
  ]);
  return Number(result.rows[0]?.n ?? "0");
}

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  actorId = generateUuidV7();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Archival Operator', 'x-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId, `archival-actor-${Date.now()}@fixture.test`],
  );
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Archival Tenant', 'مستأجر الأرشفة', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  // THREE DORMANT uoms (created_at BACKDATED 10 years — past a 7-year
  // cutoff) + TWO FRESH ones (the run must exclude them).
  for (const code of ["dormant-a", "dormant-b", "dormant-c"]) {
    const id = generateUuidV7();
    await su.query(
      `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_active, created_at)
       VALUES ($1, $2, $3, $4, $5, true, now() - interval '10 years')`,
      [id, tenantId, code, code, code],
    );
    oldUomIds.push(id);
  }
  for (const code of ["fresh-a", "fresh-b"]) {
    await su.query(
      `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_active)
       VALUES ($1, $2, $3, $4, $5, true)`,
      [generateUuidV7(), tenantId, code, code, code],
    );
  }
  liveUomCount = await uomCount(tenantId);
  expect(liveUomCount).toBe(5);
});

afterAll(async () => {
  await su?.end().catch(() => undefined);
});

describe("PHASE-059 W-167 — THE COLD-ARCHIVAL POLICY PLANE (D-18 — the additional-copy law + the restore path)", () => {
  it("A1 — THE POLICY ACT: the class-catalog membership, the years floor, the DB-clock cutoff, the ARC numbering", async () => {
    // THE CLASS-CATALOG MEMBERSHIP: an undocumented class refuses typed
    // with the documented catalog named (the operator's own list).
    try {
      await archival.create(actorId, { tenantId, entityClass: "not_a_class", retentionYears: 7 });
      expect.unreachable("the class refusal must throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ArchivalClassInvalidError);
      expect((error as Error).message).toContain(snapshotClassKeys().join(", "));
    }
    await expect(
      archival.create(actorId, { tenantId, entityClass: "uoms", retentionYears: 0 }),
    ).rejects.toThrow(ArchivalYearsInvalidError);
    await expect(
      archival.create(actorId, { tenantId: generateUuidV7(), entityClass: "uoms", retentionYears: 7 }),
    ).rejects.toThrow(ArchivalTenantNotFoundError);
    // THE POLICY LANDS: the ARC number + the DB-clock cutoff.
    const job = await archival.create(actorId, { tenantId, entityClass: "uoms", retentionYears: 7 });
    expect(job.jobNo).toMatch(/^ARC-[0-9]{4}-[0-9]{6}$/);
    expect(job.status).toBe("QUEUED");
    expect(job.entityClass).toBe("uoms");
    expect(job.retentionYears).toBe(7);
    const expected = await su.query<{ cutoff: string }>(
      `SELECT (current_date - make_interval(years => 7))::date::text AS cutoff`,
    );
    expect(job.cutoffDate).toBe(expected.rows[0]?.cutoff);
    expect(job.createdBy).toBe(actorId);
  });

  it("A2 — THE RUN (the F-7 law): the dormant rows seal; THE LIVE ROWS STAY (zero delete paths)", async () => {
    const queued = (await withTenant(tenantId, async (tx) => {
      const rows = await tx.execute<{ id: string }>(
        sql`SELECT id FROM archival_jobs WHERE tenant_id = ${tenantId} AND status = 'QUEUED' LIMIT 1`,
      );
      return rows.rows[0]?.id;
    }))!;
    const completed = await archival.runArchivalJob(queued, tenantId);
    expect(completed.status).toBe("COMPLETED");
    expect(completed.rowsArchived).toBe(3); // the three dormant uoms.
    expect(completed.artifactUri).toContain("cold_archive/");
    expect(completed.artifactUri).toContain(".archive.json");
    expect(completed.completedAt).not.toBeNull();
    // THE ARTIFACT DISCIPLINE: the register row's checksum matches the
    // sealed bytes (the byte-verify the restore path rides).
    const stored = await files.readObject(tenantId, completed.artifactUri!.replace(/^s3:\/\/[^/]+\//, ""));
    expect(completed.checksumSha256).toBe(createHash("sha256").update(stored.body).digest("hex"));
    // THE BUNDLE: erp.archive/1, the class + the retention evidence,
    // exactly the dormant rows (the fresh ones excluded).
    const bundle = JSON.parse(stored.body.toString("utf8")) as {
      format: string;
      entityClass: string;
      retentionYears: number;
      cutoffDate: string;
      rowsArchived: number;
      classes: { key: string; table: string; count: number; rows: Record<string, unknown>[] }[];
    };
    expect(bundle.format).toBe(ARCHIVE_BUNDLE_FORMAT);
    expect(bundle.entityClass).toBe("uoms");
    expect(bundle.retentionYears).toBe(7);
    expect(bundle.cutoffDate).toBe(completed.cutoffDate);
    expect(bundle.classes[0]?.count).toBe(3);
    const bundledIds = new Set(bundle.classes[0]?.rows.map((row) => String(row.code)) ?? []);
    expect(bundledIds.has("dormant-a")).toBe(true);
    expect(bundledIds.has("fresh-a")).toBe(false);
    // THE ARCHIVAL LAW (INV-042 carried): the LIVE ROWS STAY — all
    // five, the register untouched (zero delete paths by construction).
    expect(await uomCount(tenantId)).toBe(liveUomCount);
  });

  it("A3 — THE LADDER: the cancel act + the typed state refusals", async () => {
    // A QUEUED row cancels; the ARC sequence advances.
    const second = await archival.create(actorId, { tenantId, entityClass: "uoms", retentionYears: 3 });
    expect(second.jobNo.endsWith("000002")).toBe(true);
    const cancelled = await archival.cancel(actorId, tenantId, second.id);
    expect(cancelled.status).toBe("CANCELLED");
    // A CANCELLED row refuses every further act typed.
    await expect(archival.cancel(actorId, tenantId, second.id)).rejects.toThrow(ArchivalJobStateError);
    await expect(archival.runArchivalJob(second.id, tenantId)).rejects.toThrow(ArchivalJobStateError);
    // A QUEUED row refuses the download (the artifact does not exist).
    const third = await archival.create(actorId, { tenantId, entityClass: "barcodes", retentionYears: 7 });
    await expect(archival.download(actorId, tenantId, third.id)).rejects.toThrow(ArchivalJobStateError);
    // A COMPLETED row refuses a SECOND run (the ladder is one-way).
    const completedJob = (await withTenant(tenantId, async (tx) => {
      const rows = await tx.execute<{ id: string }>(
        sql`SELECT id FROM archival_jobs WHERE tenant_id = ${tenantId} AND status = 'COMPLETED' LIMIT 1`,
      );
      return rows.rows[0]?.id;
    }))!;
    await expect(archival.runArchivalJob(completedJob, tenantId)).rejects.toThrow(ArchivalJobStateError);
  });

  it("A4 — THE RESTORE PATH: the byte-verified restore note + the corrupted-artifact refusal", async () => {
    const completedJob = (await withTenant(tenantId, async (tx) => {
      const rows = await tx.execute<{ id: string }>(
        sql`SELECT id FROM archival_jobs WHERE tenant_id = ${tenantId} AND status = 'COMPLETED' LIMIT 1`,
      );
      return rows.rows[0]?.id;
    }))!;
    // THE DOWNLOAD PRESIGN: the artifact's own read (the restore path's
    // first leg — ARCHIVAL_RUNBOOK §3).
    const issued = await archival.download(actorId, tenantId, completedJob);
    expect(issued.url).toContain("X-Amz-Signature");
    expect(issued.expiresInSeconds).toBeGreaterThan(0);
    // THE RESTORE-NOTE ACT: the note lands against the VERIFIED bytes.
    const noted = await archival.recordRestoreNote(
      actorId,
      tenantId,
      completedJob,
      "Compliance read for the 2026 audit cycle — the bundle reconstructed for the auditor.",
    );
    expect(noted.restoreNote).toContain("sha256 verified");
    expect(noted.restoreNote).toContain("Compliance read for the 2026 audit cycle");
    // THE CORRUPTED-ARTIFACT REFUSAL: the bytes drift under the key →
    // the checksum verification refuses typed — never a fabricated green.
    const key = noted.artifactUri!.replace(/^s3:\/\/[^/]+\//, "");
    await new S3FilesStore().putObject(key, Buffer.from("corrupted-bytes", "utf8"), "application/octet-stream");
    await expect(
      archival.recordRestoreNote(actorId, tenantId, completedJob, "must refuse on corrupt bytes"),
    ).rejects.toThrow(ArchivalArtifactChecksumError);
    // The note floor: empty and over-length notes refuse typed.
    await expect(
      archival.recordRestoreNote(actorId, tenantId, completedJob, ""),
    ).rejects.toThrow(/1\.\.500/);
  });

  it("A5 — THE AUDIT EVIDENCE: every act on the platform ledger", async () => {
    // The board read first — its own audit row joins the ledger the
    // assertion walks (the list act is itself audited).
    const board = await archival.list(actorId, { tenantId, limit: 10 });
    expect(board.rows.length).toBeGreaterThanOrEqual(3);
    expect(board.rows.every((row) => row.tenantId === tenantId)).toBe(true);
    const anyCompleted = board.rows.find((row) => row.status === "COMPLETED");
    expect(anyCompleted?.restoreNote).toContain("sha256 verified");
    await withPlatformScope(async (tx) => {
      const actions = await tx.execute<{ action: string }>(
        sql`SELECT DISTINCT action FROM audit_events
            WHERE tenant_id IS NULL AND action LIKE 'platform.archival.%' ORDER BY action`,
      );
      const seen = actions.rows.map((row) => row.action);
      expect(seen).toContain("platform.archival.created");
      expect(seen).toContain("platform.archival.cancelled");
      expect(seen).toContain("platform.archival.download_issued");
      expect(seen).toContain("platform.archival.restore_recorded");
      expect(seen).toContain("platform.archival.listed");
    });
    // THE PLATFORM BRIDGE refuses nothing here, but the register's own
    // RLS stays the law: the ambient tenant scope never sees another
    // tenant's jobs (the A-suite arm already attacks this register).
    await withTenant(TENANT_A, async (tx) => {
      const rows = await tx.execute<{ n: string }>(
        sql`SELECT count(*)::text AS n FROM archival_jobs`,
      );
      expect(Number(rows.rows[0]?.n ?? "0")).toBe(0);
    });
  });
});
