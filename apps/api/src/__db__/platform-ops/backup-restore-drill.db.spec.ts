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
import { BackupService } from "../../modules/platform_ops/application/backup-service";
import {
  SCHEMA_MANIFEST_VERSION,
  SNAPSHOT_CATALOG,
} from "../../modules/platform_ops/application/snapshot-catalog";
import {
  BackupClassUnknownError,
  BackupJobStateError,
  BackupScopeNotClosedError,
  BackupTargetNotFreshError,
} from "../../modules/platform_ops/domain/backup-errors";
import * as backupStore from "../../modules/platform_ops/infrastructure/backup.store";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09) ·
 * `backup-restore-drill.db.spec` — THE RECORDED RESTORE DRILL (the
 * acceptance #1's own proof — H-19 closes HERE, on recorded evidence,
 * never a configuration claim; D-02's letter):
 *
 * - THE SNAPSHOT EXPORT: the full-catalog bundle over a dedicated
 *   tenant (twenty-one classes), assembled byte-exact, sealed to the
 *   files substrate, the artifact digest on the job row — and the
 *   artifact bytes VERIFY against that digest.
 * - THE RECORDED DRILL: launch (the disposable SANDBOX drill tenant
 *   provisioned) → restore (the artifact bytes back, id-for-id
 *   re-graft, one transaction) → verify (the RE-EXPORT + the row/sum
 *   parity + the canonical digest byte-equality) — every phase timed
 *   end-to-end on the drill's own row.
 * - THE PARITY PROOFS: per-class row counts (superuser counts vs the
 *   bundle's own recorded evidence), the money-axis sums as exact wire
 *   text, the INV-001 balance of the restored journal — and the
 *   drift record 0 + matching digests.
 * - THE RLS ARM: the export runs in the source tenant's scope —
 *   Tenant B's partner never rides the bundle.
 * - THE NEGATIVE ARMS: the scope-closure refusal (typed, naming the
 *   missing edges) · the unknown-class refusal · the NOT-FRESH target
 *   refusal (a polluted drill target FAILS the drill with the typed
 *   error recorded) · the CANCELLED ladder (cancel refuses the run,
 *   the drill launch refuses a non-COMPLETED source).
 * - THE ENTITY-SCOPED PATH: a closed scope (uoms + uom_conversions)
 *   exports and restores through the SAME machinery — the drill
 *   target carries exactly the scoped classes.
 */

const audit = new AuditService(new DrizzleAuditStore());
const files = new FilesService(new S3FilesStore());
const backups = new BackupService(audit, files);

let su: Client;
let sourceTenantId: string;
let actorId: string;

/** The fixture ids the parity proofs re-read on the drill target. */
let creditTermsId: string;
let priceListId: string;
let taxCodeId: string;
let itemId: string;
let partnerId: string;
let entryId: string;
let creditLineId: string;

/** The expected full-catalog count of the dedicated tenant's fixtures. */
const EXPECTED_TOTAL_ROWS = 28;
/** The fixture's journal money (one balanced pair). */
const JE_AMOUNT = "678.9000";
const JE_TOTAL = "1357.8000";

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  const run = Date.now().toString(36);
  // THE DEDICATED SOURCE TENANT (the W-129 shared-tenant lesson).
  sourceTenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Backup Drill Source Tenant', 'مستأجر تدريب النسخ', 'SAR', 'SA', 'Asia/Riyadh')`,
    [sourceTenantId],
  );
  actorId = generateUuidV7();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Backup Drill Operator', 'x-backup-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId, `backup-actor-${run}@fixture.test`],
  );

  // --- Master data + accounting fixtures over the v1 catalog (every
  // --- class exercised; money values chosen for exact wire sums).
  const creditTerms = await su.query<{ id: string }>(
    `INSERT INTO credit_terms (id, tenant_id, code, name, name_ar, days)
     VALUES ($1, $2, 'NET30', 'Net 30', '٣٠ يوماً', 30) RETURNING id`,
    [(creditTermsId = generateUuidV7()), sourceTenantId],
  );
  void creditTerms;
  const priceList = await su.query<{ id: string }>(
    `INSERT INTO price_lists (id, tenant_id, name, name_ar, kind, currency_code)
     VALUES ($1, $2, 'Retail Prices', 'أسعار التجزئة', 'SALE', 'SAR') RETURNING id`,
    [(priceListId = generateUuidV7()), sourceTenantId],
  );
  void priceList;
  const taxCode = await su.query<{ id: string }>(
    `INSERT INTO tax_codes (id, tenant_id, created_by, code, name, country_code, default_treatment)
     VALUES ($1, $2, $3, 'VAT15', 'VAT 15%', 'SA', 'STANDARD_RATED') RETURNING id`,
    [(taxCodeId = generateUuidV7()), sourceTenantId, actorId],
  );
  void taxCode;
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
  const kgId = uoms.rows[1]!.id;
  const gId = uoms.rows[2]!.id;
  const pcsId = uoms.rows[0]!.id;
  await su.query(
    `INSERT INTO uom_conversions (id, tenant_id, from_uom_id, to_uom_id, factor)
     VALUES ($1, $2, $3, $4, 2.5)`,
    [generateUuidV7(), sourceTenantId, kgId, gId],
  );
  const category = await su.query<{ id: string }>(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar, default_tax_code_id)
     VALUES ($1, $2, 'CAT-01', 'Raw Materials', 'المواد الخام', $3) RETURNING id`,
    [generateUuidV7(), sourceTenantId, taxCodeId],
  );
  const item = await su.query<{ id: string }>(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id,
       tax_code_id, base_price, reorder_level, reorder_qty)
     VALUES ($1, $2, 'SNAP-ITEM-01', 'Steel Rod', 'قضيب فولاذي', 'STOCK', $3, $4, $5,
       125.5, 10, 5) RETURNING id`,
    [(itemId = generateUuidV7()), sourceTenantId, pcsId, category.rows[0]!.id, taxCodeId],
  );
  void item;
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, category_id)
     VALUES ($1, $2, 'SNAP-SVC-01', 'Installation Service', 'SERVICE', $3, $4)`,
    [generateUuidV7(), sourceTenantId, pcsId, category.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO barcodes (id, tenant_id, item_id, uom_id, code)
     VALUES ($1, $2, $3, $4, '1234567890')`,
    [generateUuidV7(), sourceTenantId, itemId, pcsId],
  );
  await su.query(
    `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
     VALUES ($1, $2, $3, $4, $5, 99.5, 1)`,
    [generateUuidV7(), sourceTenantId, priceListId, itemId, pcsId],
  );
  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, tax_number,
       credit_limit, credit_terms_id, price_list_id)
     VALUES ($1, $2, 'CUSTOMER', 'SNAP-P-01', 'Saudi Trading Co', 'شركة تجارية',
       '310122391000003', 15000.25, $3, $4) RETURNING id`,
    [(partnerId = generateUuidV7()), sourceTenantId, creditTermsId, priceListId],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'SUPPLIER', 'SNAP-S-01', 'Gulf Supply Ltd')`,
    [generateUuidV7(), sourceTenantId],
  );
  await su.query(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role, is_primary)
     VALUES ($1, $2, $3, 'Ahmed Al-Buyer', '+966501111111', 'buyer@fixture.test', 'Buyer', true),
            ($4, $2, $3, 'Sara Al-Accounts', '+966502222222', 'accounts@fixture.test', 'AP', false)`,
    [generateUuidV7(), sourceTenantId, partner.rows[0]!.id, generateUuidV7()],
  );
  await su.query(
    `INSERT INTO partner_addresses (id, tenant_id, partner_id, type, line1, city, country_code)
     VALUES ($1, $2, $3, 'BILLING', 'King Fahd Rd 1', 'Riyadh', 'SA')`,
    [generateUuidV7(), sourceTenantId, partner.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar, default_price_list_id)
     VALUES ($1, $2, 'BR1', 'Main Branch', 'الفرع الرئيسي', $3)`,
    [generateUuidV7(), sourceTenantId, priceListId],
  );
  const year = await su.query<{ id: string }>(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES ($1, $2, 'FY2027-SNAP', '2027-01-01', '2027-12-31', 'OPEN') RETURNING id`,
    [generateUuidV7(), sourceTenantId],
  );
  const period = await su.query<{ id: string }>(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     VALUES ($1, $2, $3, 'FY2027-SNAP-06', 'REGULAR', '2027-06-01', '2027-06-30', 'OPEN')
     RETURNING id`,
    [generateUuidV7(), sourceTenantId, year.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO cost_centers (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'CC01', 'Operations', 'العمليات')`,
    [generateUuidV7(), sourceTenantId],
  );
  const accounts = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, currency_code)
     VALUES ($1, $2, '1000', 'Cash', 'النقد', 'ASSET', true, 'SAR'),
            ($3, $2, '3000', 'Capital', 'رأس المال', 'EQUITY', true, 'SAR')
     RETURNING id`,
    [generateUuidV7(), sourceTenantId, generateUuidV7()],
  );
  const cashId = accounts.rows[0]!.id;
  const capitalId = accounts.rows[1]!.id;
  const entry = await su.query<{ id: string }>(
    `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
       currency_code, status, source_type, source_id, operation, description,
       posted_at, posted_by)
     VALUES ($1, $2, 'JE-SNAP-01', '2027-06-15', $3, 'SAR', 'POSTED', 'journal_entry', $4,
       'post', 'the recorded drill fixture entry', now(), $5) RETURNING id`,
    [(entryId = generateUuidV7()), sourceTenantId, period.rows[0]!.id, generateUuidV7(), actorId],
  );
  const lines = await su.query<{ id: string }>(
    `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id,
       direction, amount, base_amount, partner_id, memo)
     VALUES ($1, $2, $3, 1, $4, 'DEBIT', $6, $6, $7, 'the debit line'),
            ($5, $2, $3, 2, $8, 'CREDIT', $6, $6, NULL, 'the credit line')
     RETURNING id`,
    [
      generateUuidV7(),
      sourceTenantId,
      entry.rows[0]!.id,
      cashId,
      (creditLineId = generateUuidV7()),
      JE_AMOUNT,
      partnerId,
      capitalId,
    ],
  );
  void lines;
  await su.query(
    `INSERT INTO partner_subledger_entries (id, tenant_id, partner_id, journal_entry_id,
       journal_line_id, entry_date, direction, amount, base_amount, currency_code,
       source_type, source_id, memo)
     VALUES ($1, $2, $3, $4, $5, '2027-06-15', 'DEBIT', $6, $6, 'SAR', 'journal_entry', $7,
       'the subledger arm of the drill fixture')`,
    [generateUuidV7(), sourceTenantId, partnerId, entryId, creditLineId, JE_AMOUNT, entryId],
  );

  // THE RLS ARM's substrate: Tenant B carries its own partner the export
  // must NEVER see (the export runs in the source tenant's scope).
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'RLS-B-PARTNER', 'Tenant B Partner That Must Not Leak')`,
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

describe("PHASE-059 W-154 — THE BACKUP/RESTORE SERVICE (H-19 — the recorded drill)", () => {
  it("B1 — the catalog's FK-closure invariant holds against the live FK graph (twenty-one classes, four global edges)", async () => {
    const edges = await su.query<{ child: string; ref: string }>(`
      SELECT c.relname AS child, f.relname AS ref
      FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid
      JOIN pg_class f ON f.oid = con.confrelid
      WHERE con.contype = 'f' AND c.relname = ANY($1::text[])
    `, [SNAPSHOT_CATALOG.map((entry) => entry.table)]);
    const catalogTables = new Set(SNAPSHOT_CATALOG.map((entry) => entry.table));
    const globals = new Set([
      "tenants",
      "users",
      "currencies",
      "jurisdictions",
      "countries",
      "projects",
    ]);
    for (const edge of edges.rows) {
      if (!catalogTables.has(edge.ref) && !globals.has(edge.ref)) {
        throw new Error(`FK-closure violation: ${edge.child} -> ${edge.ref}`);
      }
    }
    // The one KNOWN v1 edge (journal_lines -> projects — the disclosed
    // nullable cross-plane column; the doc's §4.4).
    const projectsEdges = edges.rows.filter((edge) => edge.ref === "projects");
    expect(projectsEdges.map((edge) => edge.child)).toEqual(["journal_lines"]);
  });

  it("B2 — THE SNAPSHOT EXPORT: the full-catalog bundle seals byte-exact with the recorded timings", async () => {
    const created = await backups.create(actorId, { tenantId: sourceTenantId });
    expect(created.status).toBe("QUEUED");
    expect(created.isDrill).toBe(false);
    expect(created.kind).toBe("FULL");
    expect(created.scopeClasses).toEqual([]);
    expect(created.jobNo).toMatch(/^BK-\d{4}-\d{6}$/);

    const completed = await backups.runBackupJob(created.id, sourceTenantId);
    expect(completed.status).toBe("COMPLETED");
    expect(completed.completedAt).not.toBeNull();
    expect(completed.artifactUri).toContain(`${sourceTenantId}/backup_snapshot/`);
    expect(completed.checksumSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(completed.rowCount).toBe(EXPECTED_TOTAL_ROWS);
    expect(completed.durationMs).toBeGreaterThan(0);
    const exportMs = (completed.phaseTimings as { exportMs?: number }).exportMs;
    expect(exportMs).toBeGreaterThan(0);

    // THE ARTIFACT BYTE DISCIPLINE: the stored bytes verify against the
    // row's own digest (byte-verifiable, never a claim).
    const stored = await files.readObject(sourceTenantId, artifactKeyOf(completed.artifactUri!));
    expect(stored.body.byteLength).toBe(Number(completed.artifactBytes));
    expect(createHash("sha256").update(stored.body).digest("hex")).toBe(completed.checksumSha256);
  });

  it("B3 — the bundle envelope: format + manifest + the per-class counts + the RLS arm (Tenant B never rides the bundle)", async () => {
    const jobs = await withTenant(sourceTenantId, async () =>
      backupStore.listJobs({ isDrill: false, limit: 10 }),
    );
    const completed = jobs.find((job) => job.status === "COMPLETED")!;
    const stored = await files.readObject(sourceTenantId, artifactKeyOf(completed.artifactUri!));
    const bundleText = stored.body.toString("utf8");

    const envelope = await withTenant(sourceTenantId, async (tx) => {
      const { readBundleEnvelope } = await import(
        "../../modules/platform_ops/infrastructure/snapshot.store"
      );
      return readBundleEnvelope(tx, bundleText);
    });
    expect(envelope.format).toBe("erp.snapshot/1");
    expect(envelope.schemaManifestVersion).toBe(SCHEMA_MANIFEST_VERSION);
    expect(envelope.kind).toBe("FULL");
    expect(envelope.sourceTenantId).toBe(sourceTenantId);
    expect(Object.keys(envelope.entityCounts)).toHaveLength(SNAPSHOT_CATALOG.length);
    expect(envelope.entityCounts["partners"]).toBe(2);
    expect(envelope.entityCounts["items"]).toBe(2);
    expect(envelope.entityCounts["journal_entries"]).toBe(1);
    expect(envelope.entityCounts["journal_lines"]).toBe(2);
    expect(envelope.entityCounts["partner_subledger_entries"]).toBe(1);
    expect(envelope.entityCounts["uoms"]).toBe(3);
    // THE RLS ARM: the export ran in the source tenant's scope — Tenant
    // B's partner never appears in any class's rows.
    expect(bundleText.includes("RLS-B-PARTNER")).toBe(false);
    // The money sums ride the bundle as exact wire text.
    expect(envelope.classSums["journal_lines"]).toEqual({
      amount: JE_TOTAL,
      base_amount: JE_TOTAL,
    });
    expect(envelope.classSums["partners"]).toEqual({ credit_limit: "15000.2500" });
  });

  it("B4 — THE RECORDED DRILL: restore into the fresh sandbox target, verify, record the timings + the zero drift", async () => {
    const jobs = await withTenant(sourceTenantId, async () =>
      backupStore.listJobs({ isDrill: false, limit: 10 }),
    );
    const completed = jobs.find((job) => job.status === "COMPLETED")!;

    const launched = await backups.launchDrill(actorId, sourceTenantId, completed.id);
    expect(launched.job.status).toBe("QUEUED");
    expect(launched.job.isDrill).toBe(true);
    expect(launched.drillTenantName).toMatch(/^DRILL-BK-/);

    // The drill tenant: the disposable SANDBOX plane (0060's shape) — the
    // target is provisioned FRESH and time-boxed for the phase's own sweep.
    const drillTenant = await su.query<{
      kind: string;
      name: string;
      expires: string | null;
    }>(
      `SELECT kind, name, sandbox_expires_at AS expires FROM tenants WHERE id = $1`,
      [launched.drillTenantId],
    );
    expect(drillTenant.rows[0]!.kind).toBe("SANDBOX");
    expect(drillTenant.rows[0]!.name).toBe(launched.drillTenantName);
    expect(drillTenant.rows[0]!.expires).not.toBeNull();

    const done = await backups.runDrillJob(launched.job.id, sourceTenantId);
    expect(done.status).toBe("COMPLETED");
    expect(done.driftRowCount).toBe(0);
    expect(done.durationMs).toBeGreaterThan(0);
    const timings = done.phaseTimings as {
      restoreMs?: number;
      verifyMs?: number;
      sumsParity?: boolean;
      drillTenantId?: string;
    };
    expect(timings.restoreMs).toBeGreaterThan(0);
    expect(timings.verifyMs).toBeGreaterThan(0);
    expect(timings.sumsParity).toBe(true);
    expect(timings.drillTenantId).toBe(launched.drillTenantId);

    // The drift record: the target's canonical digest equals the bundle's.
    const stored = await files.readObject(sourceTenantId, artifactKeyOf(completed.artifactUri!));
    const envelope = await withTenant(sourceTenantId, async (tx) => {
      const { readBundleEnvelope } = await import(
        "../../modules/platform_ops/infrastructure/snapshot.store"
      );
      return readBundleEnvelope(tx, stored.body.toString("utf8"));
    });
    expect(done.driftChecksum).toBe(envelope.canonicalSha256);

    // THE DRILL RECORD (the evidence log's own block — the timings
    // end-to-end, H-19's letter).
    console.log("=== RESTORE DRILL RECORD (PHASE-059 W-154 — H-19) ===");
    console.log(`source job:              ${completed.jobNo}`);
    console.log(`drill job:              ${done.jobNo}`);
    console.log(`drill target tenant:    ${launched.drillTenantId} (${launched.drillTenantName}, SANDBOX, 7-day expiry)`);
    console.log(`rows restored:           ${done.rowCount}`);
    console.log(`export phase (source):  ${String((completed.phaseTimings as { exportMs?: number }).exportMs)}ms`);
    console.log(`restore phase:          ${String(timings.restoreMs)}ms`);
    console.log(`verify phase:            ${String(timings.verifyMs)}ms`);
    console.log(`end-to-end wall:        ${String(done.durationMs)}ms`);
    console.log(`drift (rows):           ${String(done.driftRowCount)} (0 = faithful)`);
    console.log(`canonical digest:       ${done.driftChecksum}`);
    console.log(`sums parity:            true`);
    console.log(`verdict:                DRILL PASSED — row/sum parity reconciled`);
    console.log("=========================================================");
  });

  it("B5 — THE PARITY PROOFS: the drill target's rows, money sums, and the journal balance reconcile exactly", async () => {
    const drills = await withTenant(sourceTenantId, async () =>
      backupStore.listJobs({ isDrill: true, limit: 10 }),
    );
    const done = drills.find((job) => job.status === "COMPLETED")!;
    const drillTenantId = (done.phaseTimings as { drillTenantId?: string }).drillTenantId!;

    // Per-class row counts on the drill target (the superuser's own
    // independent count — never the service's word for it).
    const counts = await su.query<{ table: string; count: string }>(`
      SELECT 'partners' AS table, count(*)::text AS count FROM partners WHERE tenant_id = $1
      UNION ALL SELECT 'items', count(*)::text FROM items WHERE tenant_id = $1
      UNION ALL SELECT 'journal_entries', count(*)::text FROM journal_entries WHERE tenant_id = $1
      UNION ALL SELECT 'journal_lines', count(*)::text FROM journal_lines WHERE tenant_id = $1
      UNION ALL SELECT 'partner_subledger_entries', count(*)::text FROM partner_subledger_entries WHERE tenant_id = $1
      UNION ALL SELECT 'uoms', count(*)::text FROM uoms WHERE tenant_id = $1
      UNION ALL SELECT 'price_list_items', count(*)::text FROM price_list_items WHERE tenant_id = $1
    `, [drillTenantId]);
    const byTable = new Map(counts.rows.map((row) => [row.table, row.count]));
    expect(byTable.get("partners")).toBe("2");
    expect(byTable.get("items")).toBe("2");
    expect(byTable.get("journal_entries")).toBe("1");
    expect(byTable.get("journal_lines")).toBe("2");
    expect(byTable.get("partner_subledger_entries")).toBe("1");
    expect(byTable.get("uoms")).toBe("3");
    expect(byTable.get("price_list_items")).toBe("1");

    // The money-axis sums — exact wire text on the drill target.
    const sums = await su.query<{
      creditLimit: string | null;
      amount: string | null;
      unitPrice: string | null;
      factor: string | null;
    }>(`
      SELECT (SELECT sum(credit_limit)::text FROM partners WHERE tenant_id = $1) AS "creditLimit",
        (SELECT sum(amount)::text FROM journal_lines WHERE tenant_id = $1) AS amount,
        (SELECT sum(unit_price)::text FROM price_list_items WHERE tenant_id = $1) AS "unitPrice",
        (SELECT sum(factor)::text FROM uom_conversions WHERE tenant_id = $1) AS factor
    `, [drillTenantId]);
    expect(sums.rows[0]!.creditLimit).toBe("15000.2500");
    expect(sums.rows[0]!.amount).toBe(JE_TOTAL);
    expect(sums.rows[0]!.unitPrice).toBe("99.500000");
    expect(sums.rows[0]!.factor).toBe("2.500000");

    // INV-001: the restored journal balances exactly.
    const balance = await su.query<{ delta: string }>(`
      SELECT sum(CASE WHEN direction = 'DEBIT' THEN amount ELSE -amount END)::text AS delta
      FROM journal_lines WHERE tenant_id = $1
    `, [drillTenantId]);
    expect(balance.rows[0]!.delta).toBe("0.0000");

    // The subledger's own append-only shape survived the restore.
    const subledger = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM partner_subledger_entries WHERE tenant_id = $1`,
      [drillTenantId],
    );
    expect(subledger.rows[0]!.count).toBe("1");
  });

  it("B6 — THE NEGATIVE ARMS: scope closure, unknown classes, the not-fresh target, the cancelled ladder", async () => {
    // (a) The scope-closure refusal: 'items' without its edges.
    await expect(
      backups.create(actorId, {
        tenantId: sourceTenantId,
        kind: "ENTITY_SCOPED",
        scopeClasses: ["items"],
      }),
    ).rejects.toBeInstanceOf(BackupScopeNotClosedError);

    // (b) The unknown-class refusal.
    await expect(
      backups.create(actorId, {
        tenantId: sourceTenantId,
        kind: "ENTITY_SCOPED",
        scopeClasses: ["not_a_catalog_class"],
      }),
    ).rejects.toBeInstanceOf(BackupClassUnknownError);

    // (c) THE NOT-FRESH TARGET: a polluted drill target refuses the
    // restore with the typed error — the drill row records the failure.
    const jobs = await withTenant(sourceTenantId, async () =>
      backupStore.listJobs({ isDrill: false, limit: 10 }),
    );
    const completed = jobs.find((job) => job.status === "COMPLETED")!;
    const polluted = await backups.launchDrill(actorId, sourceTenantId, completed.id);
    await su.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name)
       VALUES ($1, $2, 'CUSTOMER', 'POLLUTED', 'Pollutes the drill target')`,
      [generateUuidV7(), polluted.drillTenantId],
    );
    await expect(
      backups.runDrillJob(polluted.job.id, sourceTenantId),
    ).rejects.toBeInstanceOf(BackupTargetNotFreshError);
    const failedRow = await withTenant(sourceTenantId, async () =>
      backupStore.findJobById(polluted.job.id),
    );
    expect(failedRow!.status).toBe("FAILED");
    expect(failedRow!.error).toContain("fresh");

    // (d) THE CANCELLED LADDER: cancel a QUEUED row, then the run and
    // the drill launch both refuse the typed state error.
    const cancellable = await backups.create(actorId, {
      tenantId: sourceTenantId,
      kind: "ENTITY_SCOPED",
      scopeClasses: ["uoms"],
    });
    const cancelled = await backups.cancel(actorId, sourceTenantId, cancellable.id);
    expect(cancelled.status).toBe("CANCELLED");
    await expect(
      backups.runBackupJob(cancellable.id, sourceTenantId),
    ).rejects.toBeInstanceOf(BackupJobStateError);
    await expect(
      backups.launchDrill(actorId, sourceTenantId, cancellable.id),
    ).rejects.toBeInstanceOf(BackupJobStateError);
  });

  it("B7 — THE ENTITY-SCOPED PATH: a closed scope exports and restores through the same machinery", async () => {
    const scoped = await backups.create(actorId, {
      tenantId: sourceTenantId,
      kind: "ENTITY_SCOPED",
      scopeClasses: ["uoms", "uom_conversions"],
    });
    expect(scoped.kind).toBe("ENTITY_SCOPED");
    expect(scoped.scopeClasses).toEqual(["uoms", "uom_conversions"]);

    const run = await backups.runBackupJob(scoped.id, sourceTenantId);
    expect(run.status).toBe("COMPLETED");
    expect(run.rowCount).toBe(4);

    const stored = await files.readObject(sourceTenantId, artifactKeyOf(run.artifactUri!));
    const envelope = await withTenant(sourceTenantId, async (tx) => {
      const { readBundleEnvelope } = await import(
        "../../modules/platform_ops/infrastructure/snapshot.store"
      );
      return readBundleEnvelope(tx, stored.body.toString("utf8"));
    });
    expect(envelope.kind).toBe("ENTITY_SCOPED");
    expect(envelope.scopeClasses).toEqual(["uoms", "uom_conversions"]);
    expect(envelope.entityCounts).toEqual({ uoms: 3, uom_conversions: 1 });

    // The scoped drill: the target carries EXACTLY the scoped classes.
    const drill = await backups.launchDrill(actorId, sourceTenantId, run.id);
    const done = await backups.runDrillJob(drill.job.id, sourceTenantId);
    expect(done.status).toBe("COMPLETED");
    expect(done.driftRowCount).toBe(0);
    const scopedTenantId = (done.phaseTimings as { drillTenantId?: string }).drillTenantId!;
    const scopedCounts = await su.query<{ partners: string; uoms: string; conversions: string }>(`
      SELECT (SELECT count(*)::text FROM partners WHERE tenant_id = $1) AS partners,
        (SELECT count(*)::text FROM uoms WHERE tenant_id = $1) AS uoms,
        (SELECT count(*)::text FROM uom_conversions WHERE tenant_id = $1) AS conversions
    `, [scopedTenantId]);
    expect(scopedCounts.rows[0]!.partners).toBe("0");
    expect(scopedCounts.rows[0]!.uoms).toBe("3");
    expect(scopedCounts.rows[0]!.conversions).toBe("1");
  });
});
