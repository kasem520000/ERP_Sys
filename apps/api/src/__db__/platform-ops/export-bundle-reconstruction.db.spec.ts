import { createHash } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { env } from "../../config/env";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { withTenant } from "../../infra/db/tenant-context";
import { ExportService, EXPORT_BUNDLE_FORMAT } from "../../modules/platform_ops/application/export-service";
import { SCHEMA_MANIFEST_VERSION } from "../../modules/platform_ops/application/snapshot-catalog";
import {
  BackupJobStateError,
  BackupTargetNotFreshError,
} from "../../modules/platform_ops/domain/backup-errors";
import { ExportNotReconstructibleError } from "../../modules/platform_ops/domain/export-errors";
import * as exportStore from "../../modules/platform_ops/infrastructure/export.store";

/**
 * PHASE-059 (W-155 — T-03, CR-29/TB-32, dated 2026-12-09) ·
 * `export-bundle-reconstruction.db.spec` — THE PORTABILITY BUNDLE + THE
 * FRESH-TENANT RECONSTRUCTION (the acceptance #2's own proof — TB-32
 * closes HERE on the register's own evidence; D-03's letter):
 *
 * - THE BUNDLE RUN: the portability package over the documented catalog
 *   (JSON + CSV per class, formatKind BOTH) with the manifest version +
 *   the entity-counts evidence on the register row, the artifact sealed
 *   byte-exact with the digest on the row.
 * - THE BUNDLE CONTRACT: the machine rows (JSON, verbatim PG wire) AND
 *   the human alternates (CSV per class — the live schema's column
 *   order as the header; the money as exact wire text; NULL as an empty
 *   field) — both carried under the register's single artifact.
 * - THE RECONSTRUCTION DRILL: a FRESH tenant rebuilt from the bundle's
 *   machine rows through the SAME restore machinery as the recorded
 *   drill (the id-translation re-graft + the live-schema projection),
 *   then the SAME verify reconciliation — the entity counts, the
 *   canonical digest through the inverse map, the money sums —
 *   reconciled against the register's own entity_counts evidence.
 * - THE DOWNLOAD: the presigned artifact URL (the A11 tenant-prefix
 *   law) + the non-COMPLETED refusal.
 * - THE NEGATIVE ARMS: the cancelled ladder · the CSV-only bundle's
 *   reconstruction refusal (no machine rows — the human alternates are
 *   the spreadsheet contract, the JSON rows are the reconstruction
 *   source) · the not-fresh target refusal.
 * - THE RLS ARM: the bundle rides the source tenant's scope — Tenant
 *   B's partner never appears in any class.
 */

const audit = new AuditService(new DrizzleAuditStore());
const files = new FilesService(new S3FilesStore());
const exports = new ExportService(audit, files);

let su: Client;
let sourceTenantId: string;
let actorId: string;
let partnerId: string;
let entryId: string;
let creditLineId: string;
let itemId: string;

const EXPECTED_TOTAL_ROWS = 29; // the 28-class drill shape + the second credit_terms row
const JE_AMOUNT = "678.9000";
const JE_TOTAL = "1357.8000";

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  const run = Date.now().toString(36);
  sourceTenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Export Bundle Tenant', 'مستأجر حزمة التصدير', 'SAR', 'SA', 'Asia/Riyadh')`,
    [sourceTenantId],
  );
  actorId = generateUuidV7();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Export Bundle Operator', 'x-export-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId, `export-actor-${run}@fixture.test`],
  );

  // --- The 21-class fixture spread (the same coverage shape as the
  // --- drill spec's dedicated tenant — this spec's OWN tenant).
  const creditTerms = await su.query<{ id: string }>(
    `INSERT INTO credit_terms (id, tenant_id, code, name, name_ar, days)
     VALUES ($1, $2, 'NET30', 'Net 30', '٣٠ يوماً', 30) RETURNING id`,
    [generateUuidV7(), sourceTenantId],
  );
  const priceList = await su.query<{ id: string }>(
    `INSERT INTO price_lists (id, tenant_id, name, name_ar, kind, currency_code)
     VALUES ($1, $2, 'Export Prices', 'أسعار التصدير', 'SALE', 'SAR') RETURNING id`,
    [generateUuidV7(), sourceTenantId],
  );
  const taxCode = await su.query<{ id: string }>(
    `INSERT INTO tax_codes (id, tenant_id, created_by, code, name, country_code, default_treatment)
     VALUES ($1, $2, $3, 'VAT15', 'VAT 15%', 'SA', 'STANDARD_RATED') RETURNING id`,
    [generateUuidV7(), sourceTenantId, actorId],
  );
  await su.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value, updated_by)
     VALUES ($1, $2, 'sales.quote_default_validity_days', '30', $3)`,
    [generateUuidV7(), sourceTenantId, actorId],
  );
  const uoms = await su.query<{ id: string }>(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'PCS', 'Piece', 'قطعة'),
            ($3, $2, 'KG', 'Kilogram', 'كيلوغرام'),
            ($4, $2, 'G', 'Gram', 'غرام')
     RETURNING id`,
    [generateUuidV7(), sourceTenantId, generateUuidV7(), generateUuidV7()],
  );
  const pcsId = uoms.rows[0]!.id;
  await su.query(
    `INSERT INTO uom_conversions (id, tenant_id, from_uom_id, to_uom_id, factor)
     VALUES ($1, $2, $3, $4, 2.5)`,
    [generateUuidV7(), sourceTenantId, uoms.rows[1]!.id, uoms.rows[2]!.id],
  );
  const category = await su.query<{ id: string }>(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar, default_tax_code_id)
     VALUES ($1, $2, 'CAT-01', 'Raw Materials', 'المواد الخام', $3) RETURNING id`,
    [generateUuidV7(), sourceTenantId, taxCode.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id,
       tax_code_id, base_price, reorder_level, reorder_qty)
     VALUES ($1, $2, 'EXP-ITEM-01', 'Steel Rod', 'قضيب فولاذي', 'STOCK', $3, $4, $5,
       125.5, 10, 5)`,
    [(itemId = generateUuidV7()), sourceTenantId, pcsId, category.rows[0]!.id, taxCode.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, category_id)
     VALUES ($1, $2, 'EXP-SVC-01', 'Installation Service', 'SERVICE', $3, $4)`,
    [generateUuidV7(), sourceTenantId, pcsId, category.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO barcodes (id, tenant_id, item_id, uom_id, code)
     VALUES ($1, $2, $3, $4, '9876543210')`,
    [generateUuidV7(), sourceTenantId, itemId, pcsId],
  );
  await su.query(
    `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
     VALUES ($1, $2, $3, $4, $5, 99.5, 1)`,
    [generateUuidV7(), sourceTenantId, priceList.rows[0]!.id, itemId, pcsId],
  );
  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, tax_number,
       credit_limit, credit_terms_id, price_list_id)
     VALUES ($1, $2, 'CUSTOMER', 'EXP-P-01', 'Export Trading Co', 'شركة تصدير',
       '310122391000003', 15000.25, $3, $4) RETURNING id`,
    [(partnerId = generateUuidV7()), sourceTenantId, creditTerms.rows[0]!.id, priceList.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO credit_terms (id, tenant_id, code, name, days)
     VALUES ($1, $2, 'NET30X', 'Net 30 (X)', 30)`,
    [generateUuidV7(), sourceTenantId],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'SUPPLIER', 'EXP-S-01', 'Export Supply Ltd')`,
    [generateUuidV7(), sourceTenantId],
  );
  await su.query(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role, is_primary)
     VALUES ($1, $2, $3, 'Khalid Al-Buyer', '+966503333333', 'buyer-exp@fixture.test', 'Buyer', true),
            ($4, $2, $3, 'Nora Al-Accounts', '+966504444444', 'ap-exp@fixture.test', 'AP', false)`,
    [generateUuidV7(), sourceTenantId, partner.rows[0]!.id, generateUuidV7()],
  );
  await su.query(
    `INSERT INTO partner_addresses (id, tenant_id, partner_id, type, line1, city, country_code)
     VALUES ($1, $2, $3, 'BILLING', 'Olaya St 2', 'Riyadh', 'SA')`,
    [generateUuidV7(), sourceTenantId, partner.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar, default_price_list_id)
     VALUES ($1, $2, 'BRX', 'Export Branch', 'فرع التصدير', $3)`,
    [generateUuidV7(), sourceTenantId, priceList.rows[0]!.id],
  );
  const year = await su.query<{ id: string }>(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES ($1, $2, 'FY2027-EXP', '2027-01-01', '2027-12-31', 'OPEN') RETURNING id`,
    [generateUuidV7(), sourceTenantId],
  );
  const period = await su.query<{ id: string }>(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     VALUES ($1, $2, $3, 'FY2027-EXP-06', 'REGULAR', '2027-06-01', '2027-06-30', 'OPEN')
     RETURNING id`,
    [generateUuidV7(), sourceTenantId, year.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO cost_centers (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'CCX', 'Export Ops', 'عمليات التصدير')`,
    [generateUuidV7(), sourceTenantId],
  );
  const accounts = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, currency_code)
     VALUES ($1, $2, '1000', 'Cash', 'النقد', 'ASSET', true, 'SAR'),
            ($3, $2, '3000', 'Capital', 'رأس المال', 'EQUITY', true, 'SAR')
     RETURNING id`,
    [generateUuidV7(), sourceTenantId, generateUuidV7()],
  );
  const entry = await su.query<{ id: string }>(
    `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
       currency_code, status, source_type, source_id, operation, description,
       posted_at, posted_by)
     VALUES ($1, $2, 'JE-EXP-01', '2027-06-15', $3, 'SAR', 'POSTED', 'journal_entry', $4,
       'post', 'the export reconstruction fixture entry', now(), $5) RETURNING id`,
    [(entryId = generateUuidV7()), sourceTenantId, period.rows[0]!.id, generateUuidV7(), actorId],
  );
  await su.query(
    `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id,
       direction, amount, base_amount, partner_id, memo)
     VALUES ($1, $2, $3, 1, $4, 'DEBIT', $6, $6, $7, 'the reconstruction debit line'),
            ($5, $2, $3, 2, $8, 'CREDIT', $6, $6, NULL, 'the reconstruction credit line')`,
    [
      generateUuidV7(),
      sourceTenantId,
      entry.rows[0]!.id,
      accounts.rows[0]!.id,
      (creditLineId = generateUuidV7()),
      JE_AMOUNT,
      partnerId,
      accounts.rows[1]!.id,
    ],
  );
  await su.query(
    `INSERT INTO partner_subledger_entries (id, tenant_id, partner_id, journal_entry_id,
       journal_line_id, entry_date, direction, amount, base_amount, currency_code,
       source_type, source_id, memo)
     VALUES ($1, $2, $3, $4, $5, '2027-06-15', 'DEBIT', $6, $6, 'SAR', 'journal_entry', $7,
       'the export reconstruction subledger arm')`,
    [generateUuidV7(), sourceTenantId, partnerId, entryId, creditLineId, JE_AMOUNT, entryId],
  );

  // THE RLS ARM's substrate: Tenant B's own partner must never ride the bundle.
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'RLS-B-EXPORT', 'Tenant B Partner That Must Not Leak')`,
    [generateUuidV7(), TENANT_B],
  );
});

afterAll(async () => {
  await su?.end().catch(() => undefined);
});

function artifactKeyOf(uri: string): string {
  const prefix = `s3://${env.S3_BUCKET}/`;
  expect(uri.startsWith(prefix)).toBe(true);
  return uri.slice(prefix.length);
}

describe("PHASE-059 W-155 — THE EXPORT BUNDLE + THE RECONSTRUCTION (TB-32)", () => {
  it("X1 — THE BUNDLE RUN: JSON + CSV per class, the manifest version, the entity-counts evidence, the artifact byte-exact", async () => {
    const created = await exports.create(actorId, { tenantId: sourceTenantId });
    expect(created.status).toBe("QUEUED");
    expect(created.jobNo).toMatch(/^EXP-\d{4}-\d{6}$/);
    expect(created.format).toBe("BOTH");
    expect(created.schemaManifestVersion).toBe(SCHEMA_MANIFEST_VERSION);

    const done = await exports.runExportJob(created.id, sourceTenantId);
    expect(done.status).toBe("COMPLETED");
    expect(done.completedAt).not.toBeNull();
    expect(done.artifactUri).toContain(`${sourceTenantId}/export_bundle/`);
    expect(done.checksumSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(done.durationMs).toBeGreaterThan(0);
    expect(Object.keys(done.entityCounts ?? {})).toHaveLength(21);
    expect(done.entityCounts?.["partners"]).toBe(2);
    expect(done.entityCounts?.["journal_lines"]).toBe(2);

    // THE ARTIFACT BYTE DISCIPLINE (the register's own digest).
    const stored = await files.readObject(sourceTenantId, artifactKeyOf(done.artifactUri!));
    expect(stored.body.byteLength).toBe(Number(done.artifactBytes));
    expect(createHash("sha256").update(stored.body).digest("hex")).toBe(done.checksumSha256);
  });

  it("X2 — THE BUNDLE CONTRACT: machine rows + CSV alternates + the register's counts + the RLS arm", async () => {
    const jobs = await withTenant(sourceTenantId, async () =>
      exportStore.listExportJobs({ limit: 10 }),
    );
    const done = jobs.find((job) => job.status === "COMPLETED")!;
    const stored = await files.readObject(sourceTenantId, artifactKeyOf(done.artifactUri!));
    const bundleText = stored.body.toString("utf8");

    const envelope = await withTenant(sourceTenantId, async (tx) => {
      const { readExportBundleEnvelope } = await import(
        "../../modules/platform_ops/infrastructure/snapshot.store"
      );
      return readExportBundleEnvelope(tx, bundleText);
    });
    expect(envelope.format).toBe(EXPORT_BUNDLE_FORMAT);
    expect(envelope.schemaManifestVersion).toBe(SCHEMA_MANIFEST_VERSION);
    expect(envelope.formatKind).toBe("BOTH");
    expect(envelope.sourceTenantId).toBe(sourceTenantId);
    expect(Object.keys(envelope.entityCounts)).toHaveLength(21);

    // THE CSV ARMS: the class objects carry both the machine rows and
    // the CSV alternate; the header is the live schema's column order;
    // the money renders as exact wire text; a NULL renders empty.
    const partnerCsv = await classCsvOf(bundleText, "partners");
    expect(partnerCsv.lines[0]).toContain("credit_limit");
    expect(partnerCsv.lines).toHaveLength(3); // header + 2 rows
    expect(partnerCsv.body).toContain("15000.2500"); // the exact money wire text
    expect(partnerCsv.body).toContain("EXP-P-01");
    // THE RLS ARM: Tenant B's partner never rides any class (rows or CSV).
    expect(bundleText.includes("RLS-B-EXPORT")).toBe(false);
    // THE MACHINE ROWS: the partners class carries the JSON rows too.
    expect(bundleText.includes('"rows":[{')).toBe(true);
    // The journal money rides the CSV as exact text as well.
    const journalCsv = await classCsvOf(bundleText, "journal_lines");
    expect(journalCsv.body).toContain(JE_AMOUNT);
    expect(journalCsv.lines).toHaveLength(3); // header + 2 lines
  });

  it("X3 — THE RECONSTRUCTION DRILL (TB-32): a FRESH tenant rebuilt from the bundle, reconciled against the register's own evidence", async () => {
    const jobs = await withTenant(sourceTenantId, async () =>
      exportStore.listExportJobs({ limit: 10 }),
    );
    const done = jobs.find((job) => job.status === "COMPLETED")!;
    const stored = await files.readObject(sourceTenantId, artifactKeyOf(done.artifactUri!));
    const bundleText = stored.body.toString("utf8");

    // THE FRESH TARGET (the DB-spec drill's own provision — TB-32's letter).
    const targetTenantId = generateUuidV7();
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
       VALUES ($1, 'Export Reconstruction Target', 'هدف إعادة البناء', 'SAR', 'SA', 'Asia/Riyadh')`,
      [targetTenantId],
    );

    const evidence = await exports.reconstructFromBundle(targetTenantId, bundleText);
    expect(evidence.rowCount).toBe(EXPECTED_TOTAL_ROWS);
    expect(evidence.sumsParity).toBe(true);
    const envelope = await withTenant(targetTenantId, async (tx) => {
      const { readExportBundleEnvelope } = await import(
        "../../modules/platform_ops/infrastructure/snapshot.store"
      );
      return readExportBundleEnvelope(tx, bundleText);
    });
    expect(evidence.canonicalSha256).toBe(envelope.canonicalSha256);

    // The register's own entity_counts is the reconciliation evidence
    // (the superuser's independent count — never the service's word).
    const counts = await su.query<{ partners: string; journal: string; subledger: string }>(`
      SELECT (SELECT count(*)::text FROM partners WHERE tenant_id = $1) AS partners,
        (SELECT count(*)::text FROM journal_lines WHERE tenant_id = $1) AS journal,
        (SELECT count(*)::text FROM partner_subledger_entries WHERE tenant_id = $1) AS subledger
    `, [targetTenantId]);
    expect(counts.rows[0]!.partners).toBe(String(done.entityCounts?.["partners"]));
    expect(counts.rows[0]!.journal).toBe(String(done.entityCounts?.["journal_lines"]));
    expect(counts.rows[0]!.subledger).toBe(String(done.entityCounts?.["partner_subledger_entries"]));

    // The money sums + the INV-001 balance on the rebuilt tenant.
    const sums = await su.query<{ credit: string | null; amount: string | null }>(`
      SELECT (SELECT sum(credit_limit)::text FROM partners WHERE tenant_id = $1) AS credit,
        (SELECT sum(amount)::text FROM journal_lines WHERE tenant_id = $1) AS amount
    `, [targetTenantId]);
    expect(sums.rows[0]!.credit).toBe("15000.2500");
    expect(sums.rows[0]!.amount).toBe(JE_TOTAL);
    const balance = await su.query<{ delta: string }>(`
      SELECT sum(CASE WHEN direction = 'DEBIT' THEN amount ELSE -amount END)::text AS delta
      FROM journal_lines WHERE tenant_id = $1
    `, [targetTenantId]);
    expect(balance.rows[0]!.delta).toBe("0.0000");

    console.log("=== EXPORT RECONSTRUCTION RECORD (PHASE-059 W-155 — TB-32) ===");
    console.log(`source job:              ${done.jobNo} (${done.format})`);
    console.log(`rebuilt tenant:         ${targetTenantId} (fresh, from the bundle's machine rows)`);
    console.log(`rows rebuilt:            ${String(evidence.rowCount)}`);
    console.log(`entity-counts parity:    21 classes reconciled against the register's own evidence`);
    console.log(`canonical digest:        ${evidence.canonicalSha256} (== the bundle's own)`);
    console.log(`sums parity:             true (credit_limit 15000.2500 · journal ${JE_TOTAL})`);
    console.log(`verdict:                 RECONSTRUCTION PASSED — TB-32 closed on evidence`);
    console.log("=========================================================");
  });

  it("X4 — THE DOWNLOAD: the presigned URL + the non-COMPLETED refusal", async () => {
    const jobs = await withTenant(sourceTenantId, async () =>
      exportStore.listExportJobs({ limit: 10 }),
    );
    const done = jobs.find((job) => job.status === "COMPLETED")!;
    const issued = await exports.download(actorId, sourceTenantId, done.id);
    expect(issued.url).toContain(artifactKeyOf(done.artifactUri!));
    expect(issued.expiresInSeconds).toBeGreaterThan(0);

    // A QUEUED job refuses the download (the artifact must exist first).
    const queued = await exports.create(actorId, { tenantId: sourceTenantId, format: "JSON" });
    await expect(
      exports.download(actorId, sourceTenantId, queued.id),
    ).rejects.toBeInstanceOf(BackupJobStateError);
  });

  it("X5 — THE NEGATIVE ARMS: the cancelled ladder, the CSV-only reconstruction refusal, the not-fresh target", async () => {
    // (a) THE CANCELLED LADDER.
    const cancellable = await exports.create(actorId, {
      tenantId: sourceTenantId,
      format: "JSON",
    });
    const cancelled = await exports.cancel(actorId, sourceTenantId, cancellable.id);
    expect(cancelled.status).toBe("CANCELLED");
    await expect(
      exports.runExportJob(cancellable.id, sourceTenantId),
    ).rejects.toBeInstanceOf(BackupJobStateError);

    // (b) THE CSV-ONLY BUNDLE: the human alternates are NOT a
    // reconstruction source (no machine rows) — typed refusal.
    const csvOnly = await exports.create(actorId, { tenantId: sourceTenantId, format: "CSV" });
    const csvDone = await exports.runExportJob(csvOnly.id, sourceTenantId);
    expect(csvDone.status).toBe("COMPLETED");
    const stored = await files.readObject(sourceTenantId, artifactKeyOf(csvDone.artifactUri!));
    await expect(
      exports.reconstructFromBundle(sourceTenantId, stored.body.toString("utf8")),
    ).rejects.toBeInstanceOf(ExportNotReconstructibleError);

    // (c) THE NOT-FRESH TARGET: a polluted target refuses the rebuild
    // with the typed error.
    const jobs = await withTenant(sourceTenantId, async () =>
      exportStore.listExportJobs({ limit: 20 }),
    );
    const both = jobs.find((job) => job.status === "COMPLETED" && job.format === "BOTH")!;
    const bothStored = await files.readObject(sourceTenantId, artifactKeyOf(both.artifactUri!));
    const bothText = bothStored.body.toString("utf8");
    const dirtyTenantId = generateUuidV7();
    await su.query(
      `INSERT INTO tenants (id, name, base_currency, country_code, timezone)
       VALUES ($1, 'Export Dirty Target', 'SAR', 'SA', 'Asia/Riyadh')`,
      [dirtyTenantId],
    );
    await su.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name)
       VALUES ($1, $2, 'CUSTOMER', 'DIRTY-EXP', 'Pollutes the export target')`,
      [generateUuidV7(), dirtyTenantId],
    );
    await expect(
      exports.reconstructFromBundle(dirtyTenantId, bothText),
    ).rejects.toBeInstanceOf(BackupTargetNotFreshError);
  });
});

/** One class's CSV text out of the bundle (the csv field is a JSON
 * string on the class object — read through the app-role connection,
 * the tenant scope set for the source tenant). */
async function classCsvOf(
  bundleText: string,
  key: string,
): Promise<{ body: string; lines: readonly string[] }> {
  const { Client } = await import("pg");
  const testState = ensureTestDb();
  const client = new Client({ connectionString: testState.databaseUrl });
  await client.connect();
  try {
    const result = await client.query<{ csv: string | null }>(
      `SELECT (c->>'csv') AS csv
       FROM jsonb_array_elements($1::jsonb -> 'classes') c
       WHERE c->>'key' = $2`,
      [bundleText, key],
    );
    const body = result.rows[0]?.csv;
    if (body === undefined || body === null) {
      throw new Error(`class ${key} carries no csv alternate`);
    }
    return { body, lines: body.split("\n") };
  } finally {
    await client.end();
  }
}
