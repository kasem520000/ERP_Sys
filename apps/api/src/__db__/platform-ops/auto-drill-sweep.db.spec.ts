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
import {
  AUTO_DRILL_WINDOW_DAYS,
  BackupService,
} from "../../modules/platform_ops/application/backup-service";
import { BackupDriftError } from "../../modules/platform_ops/domain/backup-errors";
import * as backupStore from "../../modules/platform_ops/infrastructure/backup.store";

/**
 * PHASE-059 (W-156 — T-04, CR-29/PL-16/G-14, dated 2026-12-10) ·
 * `auto-drill-sweep.db.spec` — THE AUTO-DR VERIFICATION DRILLS (the
 * acceptance #1's own scheduled half — H-19's standing proof + PL-16's
 * closure on recorded evidence; D-04's letter):
 *
 * - THE SCHEDULED SWEEP: every ACTIVE tenant with a LATEST COMPLETED
 *   snapshot gets ONE system-provenance verification drill per window
 *   (created_by NULL — no session actor; phase_timings.auto true) —
 *   launched onto the SAME worker queue the console's drills ride (the
 *   F-7 law), executed by the SAME runDrillJob, reconciled with the
 *   drift record + the end-to-end timings on the drill's own row.
 * - THE WINDOW DEDUPE: a second sweep inside the cadence's window
 *   launches NOTHING (a queue redelivery / a schedule re-fire never
 *   drills twice).
 * - THE DRIFT ALERT (the BCP's S4 tamper class): a TAMPERED artifact —
 *   a row value rewritten with the envelope's canonical digest left
 *   stale — is caught by the DIGEST arm (the row counts reconcile; the
 *   canonical digest does not), the drill FAILS with the drift pair
 *   recorded, and the CRITICAL alert lands in the SOURCE tenant's
 *   notification center under the 'platform' category (migration
 *   0196's first writer — D-23), the dedupe key riding the drill's own
 *   jobNo.
 * - THE FAILURE ALERT: a drill that cannot complete (the artifact
 *   object GONE) records the WARNING alert under the same category —
 *   continuity readiness unproven — and the NO-BACKUP tenant is never
 *   drilled (the eligibility floor).
 * - THE MANUAL PARITY: the console's operator-launched drill NEVER
 *   alerts (the alert is the scheduled path's own act — the operator
 *   reads the manual outcome live); the passing scheduled drill is
 *   QUIET (the row is the evidence).
 */

const audit = new AuditService(new DrizzleAuditStore());
const files = new FilesService(new S3FilesStore());
const backups = new BackupService(audit, files);
const rawStore = new S3FilesStore();

let su: Client;
let actorId: string;

/** The sweep's own fixture tenants: A the happy path, B the tamper arm,
 * C the missing-artifact arm, D the no-backup floor. */
let tenantA: string;
let tenantB: string;
let tenantC: string;
let tenantD: string;

/** The 28-row full-catalog fixture shape (the W-154 drill spec's own
 * spread verbatim — every class exercised; money exact). */
const EXPECTED_TOTAL_ROWS = 28;
const JE_AMOUNT = "678.9000";

interface FixtureIds {
  readonly tenantId: string;
  readonly itemId: string;
  readonly partnerId: string;
}

/** The 21-class fixture spread (the W-154 dedicated-tenant shape). */
async function seedDrillTenant(
  client: Client,
  name: string,
  nameAr: string,
): Promise<FixtureIds> {
  const tenantId = generateUuidV7();
  await client.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, $2, $3, 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId, name, nameAr],
  );
  const creditTerms = generateUuidV7();
  await client.query(
    `INSERT INTO credit_terms (id, tenant_id, code, name, name_ar, days)
     VALUES ($1, $2, 'NET30', 'Net 30', '٣٠ يوماً', 30)`,
    [creditTerms, tenantId],
  );
  const priceList = generateUuidV7();
  await client.query(
    `INSERT INTO price_lists (id, tenant_id, name, name_ar, kind, currency_code)
     VALUES ($1, $2, 'Retail Prices', 'أسعار التجزئة', 'SALE', 'SAR')`,
    [priceList, tenantId],
  );
  const taxCode = generateUuidV7();
  await client.query(
    `INSERT INTO tax_codes (id, tenant_id, created_by, code, name, country_code, default_treatment)
     VALUES ($1, $2, $3, 'VAT15', 'VAT 15%', 'SA', 'STANDARD_RATED')`,
    [taxCode, tenantId, actorId],
  );
  await client.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value, updated_by)
     VALUES ($1, $2, 'sales.quote_default_validity_days', '30', $3)`,
    [generateUuidV7(), tenantId, actorId],
  );
  const uoms = [generateUuidV7(), generateUuidV7(), generateUuidV7()];
  await client.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'PCS', 'Piece', 'قطعة'),
            ($3, $2, 'KG', 'Kilogram', 'كيلوغرام'),
            ($4, $2, 'G', 'Gram', 'غرام')`,
    [uoms[0], tenantId, uoms[1], uoms[2]],
  );
  await client.query(
    `INSERT INTO uom_conversions (id, tenant_id, from_uom_id, to_uom_id, factor)
     VALUES ($1, $2, $3, $4, 2.5)`,
    [generateUuidV7(), tenantId, uoms[1], uoms[2]],
  );
  const category = generateUuidV7();
  await client.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar, default_tax_code_id)
     VALUES ($1, $2, 'CAT-01', 'Raw Materials', 'المواد الخام', $3)`,
    [category, tenantId, taxCode],
  );
  const itemId = generateUuidV7();
  await client.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id,
       tax_code_id, base_price, reorder_level, reorder_qty)
     VALUES ($1, $2, 'SNAP-ITEM-01', 'Steel Rod', 'قضيب فولاذي', 'STOCK', $3, $4, $5,
       125.5, 10, 5)`,
    [itemId, tenantId, uoms[0], category, taxCode],
  );
  await client.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, category_id)
     VALUES ($1, $2, 'SNAP-SVC-01', 'Installation Service', 'SERVICE', $3, $4)`,
    [generateUuidV7(), tenantId, uoms[0], category],
  );
  await client.query(
    `INSERT INTO barcodes (id, tenant_id, item_id, uom_id, code)
     VALUES ($1, $2, $3, $4, '1234567890')`,
    [generateUuidV7(), tenantId, itemId, uoms[0]],
  );
  await client.query(
    `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
     VALUES ($1, $2, $3, $4, $5, 99.5, 1)`,
    [generateUuidV7(), tenantId, priceList, itemId, uoms[0]],
  );
  const partnerId = generateUuidV7();
  await client.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, tax_number,
       credit_limit, credit_terms_id, price_list_id)
     VALUES ($1, $2, 'CUSTOMER', 'SNAP-P-01', 'Saudi Trading Co', 'شركة تجارية',
       '310122391000003', 15000.25, $3, $4)`,
    [partnerId, tenantId, creditTerms, priceList],
  );
  await client.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'SUPPLIER', 'SNAP-S-01', 'Gulf Supply Ltd')`,
    [generateUuidV7(), tenantId],
  );
  await client.query(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role, is_primary)
     VALUES ($1, $2, $3, 'Ahmed Al-Buyer', '+966501111111', 'buyer@fixture.test', 'Buyer', true),
            ($4, $2, $3, 'Sara Al-Accounts', '+966502222222', 'accounts@fixture.test', 'AP', false)`,
    [generateUuidV7(), tenantId, partnerId, generateUuidV7()],
  );
  await client.query(
    `INSERT INTO partner_addresses (id, tenant_id, partner_id, type, line1, city, country_code)
     VALUES ($1, $2, $3, 'BILLING', 'King Fahd Rd 1', 'Riyadh', 'SA')`,
    [generateUuidV7(), tenantId, partnerId],
  );
  await client.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar, default_price_list_id)
     VALUES ($1, $2, 'BR1', 'Main Branch', 'الفرع الرئيسي', $3)`,
    [generateUuidV7(), tenantId, priceList],
  );
  const year = generateUuidV7();
  await client.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES ($1, $2, 'FY2027-SNAP', '2027-01-01', '2027-12-31', 'OPEN')`,
    [year, tenantId],
  );
  const period = generateUuidV7();
  await client.query(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     VALUES ($1, $2, $3, 'FY2027-SNAP-06', 'REGULAR', '2027-06-01', '2027-06-30', 'OPEN')`,
    [period, tenantId, year],
  );
  await client.query(
    `INSERT INTO cost_centers (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'CC01', 'Operations', 'العمليات')`,
    [generateUuidV7(), tenantId],
  );
  const cashId = generateUuidV7();
  const capitalId = generateUuidV7();
  await client.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, currency_code)
     VALUES ($1, $2, '1000', 'Cash', 'النقد', 'ASSET', true, 'SAR'),
            ($3, $2, '3000', 'Capital', 'رأس المال', 'EQUITY', true, 'SAR')`,
    [cashId, tenantId, capitalId],
  );
  const entryId = generateUuidV7();
  await client.query(
    `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
       currency_code, status, source_type, source_id, operation, description,
       posted_at, posted_by)
     VALUES ($1, $2, 'JE-SNAP-01', '2027-06-15', $3, 'SAR', 'POSTED', 'journal_entry', $4,
       'post', 'the auto-drill fixture entry', now(), $5)`,
    [entryId, tenantId, period, generateUuidV7(), actorId],
  );
  const debitLineId = generateUuidV7();
  await client.query(
    `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id,
       direction, amount, base_amount, partner_id, memo)
     VALUES ($1, $2, $3, 1, $4, 'DEBIT', $6, $6, $7, 'the debit line'),
            ($5, $2, $3, 2, $8, 'CREDIT', $6, $6, NULL, 'the credit line')`,
    [debitLineId, tenantId, entryId, cashId, generateUuidV7(), JE_AMOUNT, partnerId, capitalId],
  );
  await client.query(
    `INSERT INTO partner_subledger_entries (id, tenant_id, partner_id, journal_entry_id,
       journal_line_id, entry_date, direction, amount, base_amount, currency_code,
       source_type, source_id, memo)
     VALUES ($1, $2, $3, $4, $5, '2027-06-15', 'DEBIT', $6, $6, 'SAR', 'journal_entry', $7,
       'the subledger arm of the auto-drill fixture')`,
    [generateUuidV7(), tenantId, partnerId, entryId, debitLineId, JE_AMOUNT, entryId],
  );
  return { tenantId, itemId, partnerId };
}

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  const run = Date.now().toString(36);
  actorId = generateUuidV7();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Auto-DR Sweep Operator', 'x-auto-drill-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId, `auto-drill-actor-${run}@fixture.test`],
  );
  const a = await seedDrillTenant(su, "Auto-DR Sweep Tenant A", "مستأجر التدريب التلقائي أ");
  tenantA = a.tenantId;
  const b = await seedDrillTenant(su, "Auto-DR Sweep Tenant B (tamper)", "مستأجر التدريب التلقائي ب");
  tenantB = b.tenantId;
  // C: the bare tenant (the missing-artifact arm's 0-row snapshot).
  tenantC = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Auto-DR Sweep Tenant C (missing artifact)', 'مستأجر التدريب التلقائي ج',
       'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantC],
  );
  // D: the no-backup floor (never drilled).
  tenantD = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Auto-DR Sweep Tenant D (no backup)', 'مستأجر التدريب التلقائي د',
       'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantD],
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

/** The tenant's auto drill rows (is_drill + phase_timings.auto). */
async function autoDrillRows(
  tenantId: string,
): Promise<readonly backupStore.TenantBackupJobRow[]> {
  return withTenant(tenantId, async () =>
    backupStore.listJobs({ isDrill: true, limit: 50 }),
  ).then((rows) =>
    rows.filter((row) => (row.phaseTimings as { auto?: boolean } | null)?.auto === true),
  );
}

/** The 'platform'-category notifications recorded in the tenant's scope. */
async function platformNotifications(
  tenantId: string,
): Promise<{ severity: string; dedupeKey: string | null; body: { en: string } }[]> {
  const rows = await su.query<{ severity: string; dedupe_key: string | null; body: { en: string } }>(
    `SELECT severity, dedupe_key, body FROM notifications
     WHERE tenant_id = $1 AND category = 'platform' ORDER BY created_at`,
    [tenantId],
  );
  return rows.rows.map((row) => ({
    severity: row.severity,
    dedupeKey: row.dedupe_key,
    body: row.body,
  }));
}

describe("PHASE-059 W-156 — THE AUTO-DR VERIFICATION DRILLS (PL-16 — the scheduled sweep + the drift alerting)", () => {
  it("A1 — THE SCHEDULED SWEEP: the latest COMPLETED snapshot drills through the SAME machinery, quiet on success", async () => {
    // The migration 0196 floor: BOTH widened domains accept the member
    // (the prefs row rides the fixture actor — user_id NOT NULL).
    await su.query(
      `INSERT INTO notification_prefs (id, tenant_id, user_id, category, in_app, email)
       VALUES ($1, $2, $3, 'platform', true, true)`,
      [generateUuidV7(), tenantA, actorId],
    );

    const created = await backups.create(actorId, { tenantId: tenantA });
    const completed = await backups.runBackupJob(created.id, tenantA);
    expect(completed.status).toBe("COMPLETED");
    expect(completed.rowCount).toBe(EXPECTED_TOTAL_ROWS);

    // The sweep: A drills; B/C/D + the seeded tenants are not eligible
    // yet (no COMPLETED snapshot) — the eligibility floor itself.
    await backups.runAutoDrillSweep();

    const autosA = await autoDrillRows(tenantA);
    expect(autosA).toHaveLength(1);
    const auto = autosA[0]!;
    expect(auto.status).toBe("QUEUED");
    expect(auto.isDrill).toBe(true);
    expect(auto.createdBy).toBeNull();
    const plan = auto.phaseTimings as {
      auto?: boolean;
      drillTenantId?: string;
      sourceArtifactUri?: string;
    };
    expect(plan.auto).toBe(true);
    expect(plan.drillTenantId).toBeDefined();
    expect(plan.sourceArtifactUri).toBe(completed.artifactUri);
    expect(autoDrillWindowOk(auto.createdAt)).toBe(true);

    // The system provenance on the platform ledger (the sweep's own
    // audit act — actor NULL, via_platform_admin).
    const audited = await su.query<{ actor_id: string | null; via: boolean }>(
      `SELECT actor_id, via_platform_admin AS via FROM audit_events
       WHERE action = 'platform.backup.auto_drill_launched' AND entity_id = $1`,
      [auto.id],
    );
    expect(audited.rows).toHaveLength(1);
    expect(audited.rows[0]!.actor_id).toBeNull();
    expect(audited.rows[0]!.via).toBe(true);

    // THE SAME WORKER PATH (F-7): the queued auto row executes through
    // runBackupJob → runDrillJob — restore + verify + the drift record.
    const done = await backups.runBackupJob(auto.id, tenantA);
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
    expect(timings.drillTenantId).toBe(plan.drillTenantId);

    // The drill target: the disposable SANDBOX plane, reconciled rows.
    const reconciled = await su.query<{ n: string; kind: string }>(
      `SELECT (SELECT count(*) FROM journal_lines WHERE tenant_id = $1)::text AS n,
        (SELECT kind FROM tenants WHERE id = $1) AS kind`,
      [plan.drillTenantId],
    );
    expect(reconciled.rows[0]!.kind).toBe("SANDBOX");
    expect(reconciled.rows[0]!.n).toBe("2");

    // QUIET SUCCESS: the passing scheduled drill NEVER alerts (the
    // row is the evidence; success is not news).
    expect(await platformNotifications(tenantA)).toHaveLength(0);

    console.log("=== AUTO-DR DRILL RECORD (PHASE-059 W-156 — PL-16) ===");
    console.log(`tenant:                   ${tenantA}`);
    console.log(`source backup:            ${completed.jobNo}`);
    console.log(`auto drill job:           ${done.jobNo} (created_by NULL, auto=true)`);
    console.log(`drill target tenant:      ${String(timings.drillTenantId)} (SANDBOX)`);
    console.log(`rows restored:            ${String(done.rowCount)}`);
    console.log(`restore phase:            ${String(timings.restoreMs)}ms`);
    console.log(`verify phase:             ${String(timings.verifyMs)}ms`);
    console.log(`end-to-end wall:          ${String(done.durationMs)}ms`);
    console.log(`drift (rows):             ${String(done.driftRowCount)} (0 = faithful)`);
    console.log(`window (days):            ${String(AUTO_DRILL_WINDOW_DAYS)}`);
    console.log(`verdict:                  SCHEDULED DRILL PASSED — quiet (no alert)`);
    console.log("==========================================================");
  });

  it("A2 — THE WINDOW DEDUPE: a second sweep inside the cadence's window launches nothing", async () => {
    await backups.runAutoDrillSweep();
    expect(await autoDrillRows(tenantA)).toHaveLength(1);
    // The seeded tenants (no COMPLETED snapshot) never drill either.
    const seeded = await autoDrillRows(TENANT_B);
    expect(seeded).toHaveLength(0);
  });

  // [dated 2026-12-10 — the W-156 same-session correction's own arm]:
  // the COMPLETED-class window proof — the first run's A1 drove the
  // auto drill to COMPLETION before A2's sweep, and the autoDrillRows
  // helper (filtering phaseTimings.auto) shared the very blind spot
  // the completion-timings overwrite created (the completed row's flag
  // was wiped, the helper could not see it, and the sweep re-launched
  // inside the window — passing the old A2 count for the WRONG
  // reason). This arm counts the REGISTER ITSELF (is_drill rows,
  // directly) and proves the completed row RETAINS its plan keys.
  it("A2b — THE COMPLETED-CLASS WINDOW: after a PASSED drill the completed row retains its plan and the in-window sweep launches NOTHING (the register-level truth)", async () => {
    // THE REGISTER-LEVEL COUNT — every drill row, no flag filter: A
    // carries exactly the ONE drill A1 launched (never a second from
    // A2's sweep — the completed pass is the window's own evidence).
    const register = await withTenant(tenantA, async () =>
      backupStore.listJobs({ isDrill: true, limit: 50 }),
    );
    expect(register).toHaveLength(1);
    const completedAuto = register.find((row) => row.status === "COMPLETED");
    expect(completedAuto).toBeDefined();
    // THE REGISTER-EVIDENCE LAW: the completed row RETAINS the stashed
    // plan — the auto flag (the window-dedupe key + the alerting
    // eligibility) AND the source artifact anchor (which artifact this
    // row verified — a record that never forgets its own subject).
    const retained = completedAuto!.phaseTimings as {
      auto?: boolean;
      sourceArtifactUri?: string;
      drillTenantId?: string;
      restoreMs?: number;
      verifyMs?: number;
      sumsParity?: boolean;
    };
    expect(retained.auto).toBe(true);
    expect(retained.sourceArtifactUri).toBeDefined();
    expect(retained.restoreMs).toBeGreaterThan(0);
    expect(retained.verifyMs).toBeGreaterThan(0);
    expect(retained.sumsParity).toBe(true);
    // The anchor names the LATEST snapshot the sweep verified.
    const sources = await withTenant(tenantA, async () =>
      backupStore.listJobs({ isDrill: false, limit: 10 }),
    );
    const latestSource = sources.find((row) => row.status === "COMPLETED")!;
    expect(retained.sourceArtifactUri).toBe(latestSource.artifactUri);
    // THE IN-WINDOW RE-RUN: the sweep over the SAME tenant inside the
    // 7-day window launches NOTHING (the completed row is visible to
    // the window dedupe — latestAutoDrill finds it, the register count
    // stays exactly one).
    await backups.runAutoDrillSweep();
    const registerAfter = await withTenant(tenantA, async () =>
      backupStore.listJobs({ isDrill: true, limit: 50 }),
    );
    expect(registerAfter).toHaveLength(1);
  });

  it("A3 — THE DRIFT ALERT: a tampered artifact (the S4 class) fails the drill on the DIGEST arm and alerts CRITICAL under the 'platform' category", async () => {
    const created = await backups.create(actorId, { tenantId: tenantB });
    const completed = await backups.runBackupJob(created.id, tenantB);
    expect(completed.status).toBe("COMPLETED");

    // THE TAMPER: ONE field rewritten in the sealed bundle BYTES — the
    // envelope's canonical digest is left STALE (the BCP's S4 class:
    // backup-bucket tampering). The edit is a SURGICAL text replace,
    // never a JSON round-trip (a parse/stringify would re-render the
    // numerics through a JS float and corrupt the bundle beyond the
    // intended tamper — the wire-safe law holds even here).
    const stored = await files.readObject(tenantB, artifactKeyOf(completed.artifactUri!));
    const bundleText = stored.body.toString("utf8");
    const envelope = await withTenant(tenantB, async (tx) => {
      const { readBundleEnvelope } = await import(
        "../../modules/platform_ops/infrastructure/snapshot.store"
      );
      return readBundleEnvelope(tx, bundleText);
    });
    const originalDigest = envelope.canonicalSha256;
    expect(bundleText).toContain('"Steel Rod"');
    const tamperedText = bundleText.replace('"Steel Rod"', '"TAMPERED-BY-S4-CLASS"');
    expect(tamperedText).not.toContain('"Steel Rod"');
    await rawStore.putObject(
      artifactKeyOf(completed.artifactUri!),
      Buffer.from(tamperedText, "utf8"),
      "application/octet-stream",
    );

    await backups.runAutoDrillSweep();
    const autosB = await autoDrillRows(tenantB);
    expect(autosB).toHaveLength(1);
    const auto = autosB[0]!;

    // The run: the restore is faithful to the TAMPERED bytes (the row
    // counts + the per-class content both reconcile) — but the
    // canonical digest does NOT match the stale envelope anchor: the
    // DIGEST arm catches what counts cannot.
    await expect(backups.runBackupJob(auto.id, tenantB)).rejects.toBeInstanceOf(BackupDriftError);
    const failed = (await autoDrillRows(tenantB))[0]!;
    expect(failed.status).toBe("FAILED");
    expect(failed.driftRowCount).toBe(0);
    expect(failed.driftChecksum).toBeDefined();
    expect(failed.driftChecksum).not.toBe(originalDigest);
    expect(failed.error).toContain("drift");

    // THE CRITICAL ALERT: the 'platform' category's first writer (the
    // 0196 same-increment law's own proof) — the recorded evidence in
    // the body, the dedupe key on the drill's own jobNo.
    const alerts = await platformNotifications(tenantB);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.severity).toBe("critical");
    expect(alerts[0]!.dedupeKey).toBe(`auto-drill-drift-${failed.jobNo}`);
    expect(alerts[0]!.body.en).toContain(failed.jobNo);
    expect(alerts[0]!.body.en).toContain(originalDigest);
    expect(alerts[0]!.body.en).toContain(failed.driftChecksum!);

    console.log("=== AUTO-DRIFT ALERT RECORD (PHASE-059 W-156 — the S4 tamper class) ===");
    console.log(`tenant:                   ${tenantB}`);
    console.log(`auto drill job:           ${failed.jobNo} — FAILED (drift)`);
    console.log(`drift (rows):             0 (the digest arm's own catch)`);
    console.log(`expected digest:          ${originalDigest}`);
    console.log(`recorded digest:          ${String(failed.driftChecksum)}`);
    console.log(`alert:                    category=platform severity=critical`);
    console.log(`dedupe key:               ${String(alerts[0]!.dedupeKey)}`);
    console.log("=================================================================");
  });

  it("A4 — THE FAILURE ALERT + THE ELIGIBILITY FLOOR: a missing artifact warns; a no-backup tenant never drills", async () => {
    // Tenant C: a 0-row snapshot whose artifact is then GONE — the
    // sweep launches (the register row is COMPLETED), the run fails at
    // the artifact read, the WARNING alert records.
    const created = await backups.create(actorId, { tenantId: tenantC });
    const completed = await backups.runBackupJob(created.id, tenantC);
    expect(completed.status).toBe("COMPLETED");
    expect(completed.rowCount).toBe(0);
    await rawStore.deleteObjects([artifactKeyOf(completed.artifactUri!)]);

    await backups.runAutoDrillSweep();
    const autosC = await autoDrillRows(tenantC);
    expect(autosC).toHaveLength(1);
    const auto = autosC[0]!;
    await expect(backups.runBackupJob(auto.id, tenantC)).rejects.toThrow();
    const failed = (await autoDrillRows(tenantC))[0]!;
    expect(failed.status).toBe("FAILED");
    expect(failed.completedAt).not.toBeNull();

    const alertsC = await platformNotifications(tenantC);
    expect(alertsC).toHaveLength(1);
    expect(alertsC[0]!.severity).toBe("warning");
    expect(alertsC[0]!.dedupeKey).toBe(`auto-drill-failed-${failed.jobNo}`);
    expect(alertsC[0]!.body.en).toContain(failed.jobNo);

    // THE ELIGIBILITY FLOOR: D (no snapshot at all) NEVER drills — and
    // the batch survived C's failure (the isolation law: the sweep's
    // per-tenant launches never kill one another).
    expect(await autoDrillRows(tenantD)).toHaveLength(0);
  });

  it("A5 — THE MANUAL PARITY: the console's operator-launched drill NEVER alerts (the alert is the scheduled path's own act)", async () => {
    const sources = await withTenant(tenantA, async () =>
      backupStore.listJobs({ isDrill: false, limit: 10 }),
    );
    const source = sources.find((job) => job.status === "COMPLETED")!;

    const launched = await backups.launchDrill(actorId, tenantA, source.id);
    expect(launched.job.isDrill).toBe(true);
    expect(
      (launched.job.phaseTimings as { auto?: boolean } | null)?.auto ?? false,
    ).toBe(false);
    const done = await backups.runBackupJob(launched.job.id, tenantA);
    expect(done.status).toBe("COMPLETED");
    expect(done.driftRowCount).toBe(0);

    // The manual drill's success AND the earlier scheduled pass: still
    // zero 'platform' notifications for tenant A — the operator reads
    // the manual outcome live; the alert is the scheduled path's own.
    expect(await platformNotifications(tenantA)).toHaveLength(0);
  });
});

/** The window check (the sweep's own eligibility guard). */
function autoDrillWindowOk(createdAt: string): boolean {
  const ageMs = Date.now() - new Date(createdAt).getTime();
  return ageMs < AUTO_DRILL_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}
