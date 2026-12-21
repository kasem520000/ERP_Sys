import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { PermissionDeniedError } from "../../modules/reporting/application/scope";
import { registrySnapshot, validateRegistry } from "../../modules/reporting/registry/runtime";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { newRunService } from "../reporting/fixtures";
import type { RunContext } from "../../modules/reporting/application/contract";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { DsrService } from "../../modules/governance/application/dsr-service";
import { FraudService } from "../../modules/governance/application/fraud-service";

/**
 * PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09) · the two governance
 * report contracts over the real registers (the analytics-reports
 * pattern, the trade-reports proof-pack precedent): every arm runs the
 * contract through the REAL RunService on the governance tenant's own
 * worlds and pins THE REGISTER-VERBATIM LAW (the DATA-SLOT law — zero
 * parallel computation; every rendered axis re-checked against the
 * registers' own rows), the SLA aging band folded at the DB's own
 * clock (DUE · DUE_SOON · ON_TRACK — the register's own due_at, never
 * a JavaScript clock), the case queue's honest face (the investigation
 * states + the disposition EXACTLY as recorded; the disposed row
 * renders closed_at, never a fabricated open age), the sealed-column
 * law (the DSR evidence payloads — export_artifact ·
 * anonymization_evidence — NEVER render; the fraud detail jsonb never
 * renders), the deny paths (one per contract), the tenant-isolation
 * floor, and the registry's own two rows.
 *
 * The worlds (built through the REAL services — the demo-of-record
 * discipline): the DSR register's own ladder (four requests at the
 * four SLA bands + the legal-hold badge + the REJECTED terminal) + the
 * W-143 engine's own case queue (two GL-threshold cases opened by the
 * deterministic evaluation, one laddered INVESTIGATING, one ESCALATED,
 * one DISPOSED with its recorded disposition).
 */

const audit = new AuditService(new DrizzleAuditStore());
const dsr = new DsrService(audit);
const fraud = new FraudService(audit);

const TENANT = generateUuidV7();
/** The isolation floor's own tenant — an EMPTY register by construction
 * (never the victim's data). */
const FOREIGN_TENANT = generateUuidV7();
const ACTOR = generateUuidV7();

function runContext(permissions: ReadonlySet<string>): RunContext {
  return {
    tenantId: TENANT,
    userId: ACTOR,
    effectiveBranchIds: null,
    baseCurrency: "SAR",
    permissions,
  };
}

async function runReport(reportKey: string, params: Record<string, unknown>) {
  const outcome = await withTenant(TENANT, () =>
    newRunService().run({
      reportKey,
      params,
      ctx: runContext(new Set(["governance.dsr", "governance.fraud"])),
    }),
  );
  expect(outcome.status).toBe("SUCCEEDED");
  return outcome.result!;
}

let su: Client;
let run36: string;

/** The four DSR rows' ids + the three cases' ids (the ladder's own
 * records, read back through the services after the world builds). */
let accessRequestId = "";
let eraseRequestId = "";
let portabilityRequestId = "";
let rectificationRequestId = "";
let investigatingCaseId = "";
let disposedCaseId = "";
let escalatedCaseId = "";

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  run36 = Date.now().toString(36);
  // A DEDICATED tenant (the W-129 shared-tenant lesson): the reports
  // world's registers live in their own tenant — no cross-spec
  // collisions, ever.
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'W-148 Governance Reports Tenant', 'مستأجر تقارير الحوكمة', 'SAR', 'SA', 'Asia/Riyadh')`,
    [TENANT],
  );
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'W-148 Foreign Governance Tenant', 'مستأجر أجنبي للحوكمة', 'SAR', 'SA', 'Asia/Riyadh')`,
    [FOREIGN_TENANT],
  );
  // The actor (the handler + the investigator whose audit trail the
  // registers record) + the two posters (the fraud cases' subjects).
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'W-148 Governance Actor', 'x-w148-fixture-not-a-real-hash', 'ACTIVE')`,
    [ACTOR, `w148-actor-${run36}@fixture.test`],
  );
  const poster1 = generateUuidV7();
  const poster2 = generateUuidV7();
  for (const [pid, n] of [
    [poster1, 1],
    [poster2, 2],
  ] as const) {
    await su.query(
      `INSERT INTO users (id, email, full_name, password_hash, status)
       VALUES ($1, $2, $3, 'x-w148-fixture-not-a-real-hash', 'ACTIVE')`,
      [pid, `w148-poster-${run36}-${n}@fixture.test`, `W-148 Poster ${n}`],
    );
  }

  // WORLD 1 — THE DSR REGISTER (the W-140 intake/ladder, built through
  // the REAL service): a partner contact subject + four requests at the
  // honest SLA bands + the legal-hold badge + the REJECTED terminal.
  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar)
     VALUES ($1, $2, 'CUSTOMER', 'W148-P-01', 'W-148 Reports Partner', 'شركة تقارير الحوكمة')
     RETURNING id`,
    [generateUuidV7(), TENANT],
  );
  const contact = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES ($1, $2, $3, 'W-148 Contact Subject', '+966501112233', 'w148.contact@fixture.test', 'Ops Lead')
     RETURNING id`,
    [generateUuidV7(), TENANT, partner.rows[0]!.id],
  );
  const contactId = contact.rows[0]!.id;
  // (a) ACCESS at the statutory 30 — ON_TRACK, verified + started.
  const accessRequest = await dsr.create(ACTOR, TENANT, {
    subjectType: "PARTNER_CONTACT",
    subjectRef: contactId,
    subjectEmail: "w148.contact@fixture.test",
    requestType: "ACCESS",
    slaDays: 30,
    notes: "the access export demo",
  });
  accessRequestId = accessRequest.id;
  await dsr.verify(ACTOR, TENANT, accessRequest.id);
  await dsr.start(ACTOR, TENANT, accessRequest.id);
  // (b) ERASE at 1 day — created through the REAL service (due =
  // received + 1 day), then the WORLD'S OWN clock backdate through the
  // superuser seam (the analytics spec's next_run_at precedent): the
  // received clock 40 days back, the due clock 10 days back — the
  // register's own CHECK order preserved (due > received), the DUE
  // (overdue) band honest at the DB's own clock + the legal-hold badge
  // (INV-042's supremacy, the honest blocked erase).
  const eraseRequest = await dsr.create(ACTOR, TENANT, {
    subjectType: "PARTNER_CONTACT",
    subjectRef: contactId,
    subjectEmail: "w148.contact@fixture.test",
    requestType: "ERASE",
    slaDays: 1,
    notes: "the overdue held erase demo",
  });
  eraseRequestId = eraseRequest.id;
  await dsr.verify(ACTOR, TENANT, eraseRequest.id);
  await su.query(
    `UPDATE data_subject_requests SET received_at = now() - interval '40 days',
       verified_at = now() - interval '39 days', due_at = now() - interval '10 days'
     WHERE id = $1`,
    [eraseRequest.id],
  );
  await dsr.setLegalHold(ACTOR, TENANT, eraseRequest.id, "the pending litigation hold (W-148)");
  // (c) PORTABILITY at 3 days — DUE_SOON (inside the seven-day window).
  const portabilityRequest = await dsr.create(ACTOR, TENANT, {
    subjectType: "PARTNER_CONTACT",
    subjectRef: contactId,
    subjectEmail: "w148.contact@fixture.test",
    requestType: "PORTABILITY",
    slaDays: 3,
    notes: "the due-soon demo",
  });
  portabilityRequestId = portabilityRequest.id;
  // (d) RECTIFICATION — the honest REJECTED terminal (the reason
  // floor's own record).
  const rectificationRequest = await dsr.create(ACTOR, TENANT, {
    subjectType: "PARTNER_CONTACT",
    subjectRef: contactId,
    subjectEmail: "w148.contact@fixture.test",
    requestType: "RECTIFICATION",
    slaDays: 30,
    notes: "the rejected terminal demo",
  });
  rectificationRequestId = rectificationRequest.id;
  await dsr.reject(ACTOR, TENANT, rectificationRequest.id, "the subject's own duplicate (W-148)");

  // WORLD 2 — THE FRAUD ENGINE'S OWN CASE QUEUE (the W-143 discipline,
  // built through the REAL service): the GL threshold rule + two large
  // balanced entries (one per poster) → the evaluation opens TWO
  // cases; the ladder carries one INVESTIGATING, one ESCALATED, one
  // DISPOSED with its recorded disposition. A third small-entry poster
  // stays under the threshold (the honest non-hit).
  // The governance.suite entitlement (the 0187-seeded flag's own row —
  // the sweep's gate; the world carries the honest entitlement).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'governance.suite', 'MANUAL')`,
    [generateUuidV7(), TENANT],
  );
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES ($1, $2, 'FY-W148-2027', '2027-01-01', '2027-12-31', 'OPEN')`,
    [generateUuidV7(), TENANT],
  );
  await su.query(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     SELECT gen_random_uuid(), $1, fy.id, 'W148-2027-06', 'REGULAR', '2027-06-01', '2027-06-30', 'OPEN'
     FROM fiscal_years fy WHERE fy.tenant_id = $1 AND fy.name = 'FY-W148-2027'`,
    [TENANT],
  );
  const account = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES (gen_random_uuid(), $1, '9402', 'W-148 Fraud Reports Probe', 'مسباح تقارير الاحتيال', 'ASSET', true)
     RETURNING id`,
    [TENANT],
  );
  const accountId = account.rows[0]!.id;
  const bigEntry = async (entryNo: string, poster: string, amount: number) => {
    const entryId = generateUuidV7();
    await su.query(
      `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
         currency_code, source_type, operation, status, posted_at, posted_by, description)
       VALUES ($1, $2, $3, CURRENT_DATE,
         (SELECT id FROM fiscal_periods WHERE tenant_id = $2 AND status = 'OPEN' LIMIT 1),
         'SAR', 'governance_reports', 'post', 'POSTED', now(), $4, 'the W-148 outlier fixture')`,
      [entryId, TENANT, entryNo, poster],
    );
    await su.query(
      `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id, direction, amount, base_amount)
       VALUES
         ($1, $2, $3, 1, $4, 'DEBIT', $5, $5),
         ($6, $2, $3, 2, $4, 'CREDIT', $5, $5)`,
      [generateUuidV7(), TENANT, entryId, accountId, amount, generateUuidV7()],
    );
  };
  await bigEntry(`W148-2027-01`, poster1, 120000);
  await bigEntry(`W148-2027-02`, poster2, 95000);
  const rule = await fraud.createRule(ACTOR, TENANT, {
    name: "W-148 large GL entry threshold",
    nameAr: "عتبة القيد الكبير W-148",
    kind: "THRESHOLD",
    target: "GL",
    params: { threshold: 50000, windowHours: 24 },
    scheduleCron: "0 */4 * * *",
    severity: "HIGH",
  });
  const evaluated = await fraud.evaluateRule(ACTOR, TENANT, rule.id);
  expect(evaluated.counts.opened).toBe(2);
  const cases = await fraud.listCases(TENANT, { ruleId: rule.id });
  expect(cases.length).toBe(2);
  // THE CASE LADDER (the queue's own honest states): case A →
  // INVESTIGATING (assigned); case B → DISPOSED (the recorded
  // disposition releases the dedupe for its subject). The second
  // evaluation re-opens ONLY the disposed subject's case (the
  // INVESTIGATING pair blocks its own subject — the dedupe's own law)
  // → case C rides its own ladder to ESCALATED.
  investigatingCaseId = cases[0]!.id;
  disposedCaseId = cases[1]!.id;
  await fraud.assignCase(ACTOR, TENANT, investigatingCaseId, ACTOR);
  await fraud.transitionCase(ACTOR, TENANT, investigatingCaseId, "INVESTIGATING", null);
  await fraud.transitionCase(ACTOR, TENANT, disposedCaseId, "DISPOSED", "SUBSTANTIATED");
  const reopened = await fraud.evaluateRule(ACTOR, TENANT, rule.id);
  expect(reopened.counts.opened).toBe(1);
  expect(reopened.counts.skippedOpen).toBe(1);
  const afterReopen = await fraud.listCases(TENANT, { ruleId: rule.id });
  const reopenedRow = afterReopen.find(
    (row) => row.id !== investigatingCaseId && row.id !== disposedCaseId,
  );
  expect(reopenedRow).toBeDefined();
  escalatedCaseId = reopenedRow!.id;
  await fraud.transitionCase(ACTOR, TENANT, escalatedCaseId, "INVESTIGATING", null);
  await fraud.transitionCase(ACTOR, TENANT, escalatedCaseId, "ESCALATED", null);
}, 180_000);

afterAll(async () => {
  await su.end();
});

describe("PHASE-058 W-148 — the two governance report contracts (registry 148 → 150 — D-22)", () => {
  it("(a) the registry carries the 150 contracts; the two governance rows validate with their own permission keys", () => {
    expect(REPORT_CONTRACTS).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment); // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — THIS reader's copy lagged the W-157 extension (the W-134 mirror class), caught by the W-170 full-sweep (chunk-b2), fixed at the claim site with the dated note; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
    const snapshot = registrySnapshot(REPORT_CONTRACTS);
    const dsrRegister = snapshot.find((row) => row.id === "governance.dsr-register");
    expect(dsrRegister).toBeDefined();
    expect(dsrRegister!.requiredPermission).toBe("governance.dsr");
    const fraudSummary = snapshot.find((row) => row.id === "governance.fraud-case-summary");
    expect(fraudSummary).toBeDefined();
    expect(fraudSummary!.requiredPermission).toBe("governance.fraud");
  });

  it("(b) dsr-register renders the register's own axes + the SLA aging bands at the DB's own clock (the DATA-SLOT law)", async () => {
    const result = await runReport("governance.dsr-register", {
      dateFrom: "2026-01-01",
      dateTo: "2030-12-31",
      locale: "en",
    });
    // The four requests (the register's own rows — the window covers
    // every received_at in the world).
    expect(result.rows).toHaveLength(4);
    const byKey = new Map(result.rows.map((row) => [row.key, row]));
    // (a) the ACCESS request: IN_PROGRESS · ON_TRACK (the 30-day
    // clock, verified + started) — no legal hold.
    const access = byKey.get(accessRequestId)!;
    expect(access.values.requestType).toBe("ACCESS");
    expect(access.values.status).toBe("IN_PROGRESS");
    expect(access.values.legalHold).toBe("NO");
    expect(access.values.slaBand).toBe("ON_TRACK");
    expect(Number(access.values.slaDaysRemaining)).toBeGreaterThan(20);
    expect(access.values.verifiedAt).not.toBe("—");
    // (b) the ERASE request: VERIFIED · the legal-hold badge YES · the
    // OVERDUE band (the 1-day clock is past — DUE at the DB's own
    // clock, negative days).
    const erase = byKey.get(eraseRequestId)!;
    expect(erase.values.requestType).toBe("ERASE");
    expect(erase.values.legalHold).toBe("YES");
    expect(erase.values.slaBand).toBe("DUE");
    expect(Number(erase.values.slaDaysRemaining)).toBeLessThan(0);
    // (c) the PORTABILITY request: DUE_SOON (inside the seven-day
    // window).
    const portability = byKey.get(portabilityRequestId)!;
    expect(portability.values.slaBand).toBe("DUE_SOON");
    expect(Number(portability.values.slaDaysRemaining)).toBeGreaterThanOrEqual(0);
    expect(Number(portability.values.slaDaysRemaining)).toBeLessThanOrEqual(7);
    // (d) the RECTIFICATION request: the honest REJECTED terminal.
    const rejected = byKey.get(rectificationRequestId)!;
    expect(rejected.values.status).toBe("REJECTED");
    // THE CLOCK-LAW ASSERTION — the block-on-fail check rides every
    // run (the bands tie to the register's own due clocks).
    const assertion = result.assertions.find((entry) => entry.id === "dsr-sla-clock-law");
    expect(assertion).toBeDefined();
    expect(assertion!.status).toBe("PASS");
    // THE SEALED-COLUMN LAW — the evidence payloads never render: the
    // whole result carries no artifact/evidence fragment (the register
    // axes alone render; the board's own viewer owns the payloads).
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("exportArtifact");
    expect(serialized).not.toContain("anonymizationEvidence");
  });

  it("(c) the status + requestType filters narrow (the register's own lifecycle axes, never a recomputation)", async () => {
    const rejectedOnly = await runReport("governance.dsr-register", {
      dateFrom: "2026-01-01",
      dateTo: "2030-12-31",
      status: "REJECTED",
      locale: "en",
    });
    expect(rejectedOnly.rows).toHaveLength(1);
    expect(rejectedOnly.rows[0]!.values.status).toBe("REJECTED");
    const erasesOnly = await runReport("governance.dsr-register", {
      dateFrom: "2026-01-01",
      dateTo: "2030-12-31",
      requestType: "ERASE",
      locale: "en",
    });
    expect(erasesOnly.rows).toHaveLength(1);
    expect(erasesOnly.rows[0]!.values.legalHold).toBe("YES");
  });

  it("(d) fraud-case-summary renders the rule briefs joined + the investigation states + the disposition exactly as recorded", async () => {
    const result = await runReport("governance.fraud-case-summary", {
      dateFrom: "2026-01-01",
      dateTo: "2030-12-31",
      locale: "en",
    });
    // The three cases (the queue's own rows — the window covers every
    // opened_at in the world).
    expect(result.rows).toHaveLength(3);
    const byKey = new Map(result.rows.map((row) => [row.key, row]));
    // The rule's own brief axes joined on EVERY row (the rules
    // register's own labels — ruleNo + name + severity, never
    // recomputed).
    for (const row of result.rows) {
      expect(String(row.values.ruleNo)).toMatch(/^FR-\d{4}-\d{6}$/);
      expect(row.values.ruleName).toBe("W-148 large GL entry threshold");
      expect(row.values.ruleSeverity).toBe("HIGH");
      expect(String(row.values.caseNo)).toMatch(/^FC-\d{4}-\d{6}$/);
    }
    // The INVESTIGATING row: the assigned investigator + the open age
    // at the DB's own clock (never the closed axes).
    const investigating = byKey.get(investigatingCaseId)!;
    expect(investigating.values.status).toBe("INVESTIGATING");
    expect(investigating.values.disposition).toBe("—");
    expect(investigating.values.openDays).not.toBe("—");
    expect(investigating.values.closedAt).toBe("—");
    // The DISPOSED row: the recorded disposition + the closed clock —
    // and NO fabricated open age (the honest absent).
    const disposed = byKey.get(disposedCaseId)!;
    expect(disposed.values.status).toBe("DISPOSED");
    expect(disposed.values.disposition).toBe("SUBSTANTIATED");
    expect(disposed.values.closedAt).not.toBe("—");
    expect(disposed.values.openDays).toBe("—");
    // The ESCALATED row (the reopened subject's own ladder).
    const escalated = byKey.get(escalatedCaseId)!;
    expect(escalated.values.status).toBe("ESCALATED");
    // THE DISPOSITION-LAW ASSERTION — the block-on-fail check rides
    // every run.
    const assertion = result.assertions.find((entry) => entry.id === "case-disposition-law");
    expect(assertion).toBeDefined();
    expect(assertion!.status).toBe("PASS");
    // THE 064 FENCE — the surface carries the deterministic engine's
    // own axes only: no scored/AI columns anywhere in the result.
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('"detail"');
    expect(serialized).not.toContain("zScore");
    // The status filter narrows to the disposed terminal alone.
    const disposedOnly = await runReport("governance.fraud-case-summary", {
      dateFrom: "2026-01-01",
      dateTo: "2030-12-31",
      status: "DISPOSED",
      locale: "en",
    });
    expect(disposedOnly.rows).toHaveLength(1);
    expect(disposedOnly.rows[0]!.values.disposition).toBe("SUBSTANTIATED");
  });

  it("(e) the §12 module-register convention: sessions without the module keys are denied (one per contract)", async () => {
    const deniedDsr = await withTenant(TENANT, () =>
      newRunService()
        .run({
          reportKey: "governance.dsr-register",
          params: { dateFrom: "2026-01-01", dateTo: "2030-12-31", locale: "en" },
          ctx: runContext(new Set(["governance.fraud"])),
        })
        .then(() => undefined)
        .catch((error: Error) => error.constructor.name),
    );
    expect(deniedDsr).toBe("PermissionDeniedError");

    const deniedFraud = await withTenant(TENANT, () =>
      newRunService()
        .run({
          reportKey: "governance.fraud-case-summary",
          params: { dateFrom: "2026-01-01", dateTo: "2030-12-31", locale: "en" },
          ctx: runContext(new Set(["governance.dsr"])),
        })
        .then(() => undefined)
        .catch((error: Error) => error.constructor.name),
    );
    expect(deniedFraud).toBe("PermissionDeniedError");
    void PermissionDeniedError;
  });

  it("(f) the tenant-isolation floor: a foreign tenant's registers read empty (the RLS law)", async () => {
    const foreign: RunContext = {
      tenantId: FOREIGN_TENANT,
      userId: ACTOR,
      effectiveBranchIds: null,
      baseCurrency: "SAR",
      permissions: new Set(["governance.dsr", "governance.fraud"]),
    };
    const dsrOutcome = await withTenant(FOREIGN_TENANT, () =>
      newRunService().run({
        reportKey: "governance.dsr-register",
        params: { dateFrom: "2026-01-01", dateTo: "2030-12-31", locale: "en" },
        ctx: foreign,
      }),
    );
    expect(dsrOutcome.status).toBe("SUCCEEDED");
    expect(dsrOutcome.result!.rows.length).toBe(0);

    const fraudOutcome = await withTenant(FOREIGN_TENANT, () =>
      newRunService().run({
        reportKey: "governance.fraud-case-summary",
        params: { dateFrom: "2026-01-01", dateTo: "2030-12-31", locale: "en" },
        ctx: foreign,
      }),
    );
    expect(fraudOutcome.status).toBe("SUCCEEDED");
    expect(fraudOutcome.result!.rows.length).toBe(0);
  });

  it("(g) the MODULE_DATA_PHASE window: the governance module is phase-58-ready (the §13 matrix seam)", async () => {
    // The registry validates every contract — this arm pins the window
    // flip (57 → 58) through the live validation of BOTH contracts (a
    // contract over an unregistered module fails its §13 cross-check;
    // both validate — zero errors).
    const validation = validateRegistry(REPORT_CONTRACTS);
    expect(validation.errors).toEqual([]);
    expect(validation.count).toBe(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment); // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history — the window 58 → 59 declared in the same increment) — THIS reader's copy lagged the W-157 extension (the W-134 mirror class), caught by the W-170 full-sweep (chunk-b2), fixed at the claim site with the dated note. // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
  });
});
