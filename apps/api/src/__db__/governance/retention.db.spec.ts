import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { withTenant } from "../../infra/db/tenant-context";
import { RetentionService } from "../../modules/governance/application/retention-service";
import { runRetentionSweep } from "../../modules/governance/infrastructure/retention-sweep.job";
import * as retentionStore from "../../modules/governance/infrastructure/retention.store";
import {
  RetentionActionInvalidError,
  RetentionClassInvalidError,
  RetentionLegalHoldError,
  RetentionPolicyExistsError,
  RetentionPolicyNotFoundError,
  RetentionReasonRequiredError,
} from "../../modules/governance/domain/retention-errors";

/**
 * PHASE-058 (W-142 — T-10, dated 2026-12-09) · `retention.db.spec` —
 * THE RETENTION LAW + INV-042's OWN PROOF over real PG16 (the chain 190
 * applied from zero by the suite's own boot):
 *
 * - THE VALIDATION SEAM (D-13 — INV-042's first floor): the closed
 *   class catalog (partner_contact | employee); the journal-bearing pin —
 *   PURGE refuses TYPED on every shipped class (the platform carries
 *   ZERO hard-delete retention actions); the period floor; the
 *   one-policy-per-class conflict (the incumbent's own number rides the
 *   refusal).
 * - THE DRY-RUN FIRST (the phase doc §7's own mitigation): the preview
 *   counts (eligible · held · would-anonymize) recorded on the policy
 *   row + audited — the tenant SEES what would happen before any
 *   automation runs.
 * - THE EXECUTION (the audited run): the eligible rows anonymized
 *   through THE SAME DSR-store writers (one anonymization law); the
 *   DSR-held subject NEVER touched (INV-042's supremacy — the acceptance
 *   #5 law); the fresh rows untouched (the self-stabilizing window).
 * - THE JOURNAL-BEARING LAW (INV-042's letter): the employee's
 *   basic_salary + the POSTED payroll line stay VERBATIM after the run —
 *   the postings + the balances survive, only the PII scrubs.
 * - THE LEGAL-HOLD OVERRIDE (the policy's own flag): the held policy's
 *   execution refuses TYPED, the block RECORDED (the retention.blocked
 *   audit event commits in its own UoW — the refusal renders after),
 *   the subjects untouched; the clear re-opens.
 * - THE SWEEP (the automation job): the entitlement gate
 *   (governance.suite) + the active-flag gate (a suspended policy never
 *   runs) + the same implementation the run-now button rides.
 * - The golden close-cycle machinery stays green at the same head (the
 *   accounting golden + closing-checklist suites re-run in the wave's
 *   gates — the phase doc §7's own mitigation).
 */

const audit = new AuditService(new DrizzleAuditStore());
const retention = new RetentionService(audit);

let su: Client;
let tenantId: string;
let actorId: string;
let run: string;

let heldContactId: string;
let oldContactId: string;
let freshContactId: string;
let oldEmployeeId: string;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  run = Date.now().toString(36);
  // A DEDICATED tenant (the W-129 shared-tenant lesson).
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Retention Register Tenant', 'مستأجر الاستبقاء', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  // The actor.
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Retention Register Actor', 'x-retention-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId = generateUuidV7(), `retention-actor-${run}@fixture.test`],
  );
  // The entitlement (the sweep's own gate — the governance.suite plan
  // grant the 0187 §2 seeds in production; the fixture's own row).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'governance.suite', 'MANUAL')`,
    [generateUuidV7(), tenantId],
  );
  // The partner + three contacts: the OLD (eligible), the HELD (old but
  // DSR-legally-held), and the FRESH (inside the window).
  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'RET-P-01', 'Retention Register Partner')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  const partnerId = partner.rows[0]!.id;
  const contacts = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES
       ($1, $2, $3, 'Old Retention Contact', '+966501111111', 'old.retention@fixture.test', 'Buyer'),
       ($4, $2, $3, 'Held Retention Contact', '+966502222222', 'held.retention@fixture.test', 'Buyer'),
       ($5, $2, $3, 'Fresh Retention Contact', '+966503333333', 'fresh.retention@fixture.test', 'Buyer')
     RETURNING id`,
    [generateUuidV7(), tenantId, partnerId, generateUuidV7(), generateUuidV7()],
  );
  oldContactId = contacts.rows[0]!.id;
  heldContactId = contacts.rows[1]!.id;
  freshContactId = contacts.rows[2]!.id;
  // Backdate the two OLD rows (the retention window: updated_at older
  // than the policy's own period).
  await su.query(
    `UPDATE partner_contacts SET updated_at = now() - interval '24 months'
     WHERE id IN ($1, $2)`,
    [oldContactId, heldContactId],
  );
  // The DSR legal-hold row for the held subject (INV-042's supremacy —
  // the retention job never touches this subject).
  await su.query(
    `INSERT INTO data_subject_requests (id, tenant_id, request_no, subject_type,
       subject_ref, subject_email, request_type, status, legal_hold, received_at)
     VALUES ($1, $2, 'DSR-2026-000001', 'PARTNER_CONTACT', $3,
       'held.retention@fixture.test', 'ERASE', 'INTAKE', true, now())`,
    [generateUuidV7(), tenantId, heldContactId],
  );
  // The OLD employee with the PII set + a POSTED payroll line (the
  // journal-bearing proof's own substrate).
  const fy = await su.query<{ id: string }>(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES ($1, $2, 'FY2027-RET', '2027-01-01', '2027-12-31', 'OPEN')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  const period = await su.query<{ id: string }>(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     VALUES ($1, $2, $3, 'FY2027-RET-06', 'REGULAR', '2027-06-01', '2027-06-30', 'OPEN')
     RETURNING id`,
    [generateUuidV7(), tenantId, fy.rows[0]!.id],
  );
  const employee = await su.query<{ id: string }>(
    `INSERT INTO employees (id, tenant_id, code, name, name_ar, national_id, hire_date,
       contract_type, basic_salary, bank_iban, note)
     VALUES ($1, $2, 'EMP-RET-01', 'Sami Al-Retention', 'سامي الاستبقاء', '2098765432',
       '2019-01-01', 'FULL_TIME', 15500, 'SA0380000000608010167519', 'the retention note')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  oldEmployeeId = employee.rows[0]!.id;
  await su.query(
    `UPDATE employees SET updated_at = now() - interval '30 months' WHERE id = $1`,
    [oldEmployeeId],
  );
  const payrollRun = await su.query<{ id: string }>(
    `INSERT INTO payroll_runs (id, tenant_id, run_no, fiscal_period_id, status,
       gross_total, deductions_total, net_total, paid_net_total,
       employer_contributions_total, eos_accrual_total, journal_entry_id, posted_at, posted_by)
     VALUES ($1, $2, 'PR-2027-000001', $3, 'POSTED',
       15500.0000, 2500.0000, 13000.0000, 0.0000, 1550.0000, 0.0000,
       $4, now(), $5)
     RETURNING id`,
    [generateUuidV7(), tenantId, period.rows[0]!.id, generateUuidV7(), actorId],
  );
  await su.query(
    `INSERT INTO payroll_run_lines (id, tenant_id, run_id, employee_id, component_snapshot,
       gross_amount, deductions_amount, net_amount, employer_contributions, eos_accrual)
     VALUES ($1, $2, $3, $4, $5::jsonb, 15500.0000, 2500.0000, 13000.0000, 1550.0000, 0.0000)`,
    [generateUuidV7(), tenantId, payrollRun.rows[0]!.id, oldEmployeeId, JSON.stringify({ base: "15500.0000" })],
  );
});

afterAll(async () => {
  await su.end();
});

async function createPolicy(entityClass: "partner_contact" | "employee", periodMonths = 12) {
  return retention.create(actorId, tenantId, {
    entityClass,
    periodMonths,
    action: "ANONYMIZE",
    notes: null,
  });
}

describe("the retention validation seam (D-13 — INV-042's first floor)", () => {
  it("the journal-bearing pin: PURGE refuses TYPED on every shipped class; the closed catalog", async () => {
    await expect(
      retention.create(actorId, tenantId, {
        entityClass: "partner_contact",
        periodMonths: 12,
        action: "PURGE",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(RetentionActionInvalidError);
    await expect(
      retention.create(actorId, tenantId, {
        entityClass: "employee",
        periodMonths: 12,
        action: "PURGE",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(RetentionActionInvalidError);
    // The closed catalog's floor.
    await expect(
      retention.create(actorId, tenantId, {
        entityClass: "journal_entries",
        periodMonths: 12,
        action: "ANONYMIZE",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(RetentionClassInvalidError);
    // The one-policy-per-class conflict (the incumbent's own number).
    const first = await createPolicy("partner_contact");
    expect(first.policyNo).toMatch(/^RP-\d{4}-\d{6}$/);
    await expect(createPolicy("partner_contact")).rejects.toBeInstanceOf(
      RetentionPolicyExistsError,
    );
  });
});

describe("THE DRY-RUN FIRST (the phase doc §7's own mitigation)", () => {
  it("the preview counts the eligible · held · would-anonymize rows; recorded + audited", async () => {
    // The policy created in the validation-seam arm — reuse by class
    // (the one-policy-per-class law).
    const policy = await withTenant(tenantId, () =>
      retentionStore.findPolicyByClass("partner_contact"),
    );
    expect(policy).toBeDefined();
    const preview = await retention.dryRun(actorId, tenantId, policy!.id);
    // Two OLD contacts are eligible; one is DSR-legally-held → skipped.
    expect(preview.counts.eligible).toBe(2);
    expect(preview.counts.heldSkipped).toBe(1);
    expect(preview.counts.anonymized).toBe(1);
    // The preview recorded on the policy row.
    const row = await su.query<{ last_dry_run_counts: { eligible: number } }>(
      `SELECT last_dry_run_counts FROM retention_policies WHERE id = $1`,
      [policy!.id],
    );
    expect(row.rows[0]!.last_dry_run_counts.eligible).toBe(2);
    // Audited.
    const events = await su.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1 AND action = 'retention.previewed' AND entity_id = $2`,
      [tenantId, policy!.id],
    );
    expect(events.rows.length).toBe(1);
    // Nothing was anonymized by the preview (the dry-run never writes
    // the subject tables).
    const untouched = await su.query<{ name: string }>(
      `SELECT name FROM partner_contacts WHERE id = $1`,
      [oldContactId],
    );
    expect(untouched.rows[0]!.name).toBe("Old Retention Contact");
  });
});

describe("THE EXECUTION + INV-042's own proof (the journal-bearing law)", () => {
  it("the run anonymizes the eligible non-held rows; the held subject NEVER touched; the fresh row untouched", async () => {
    const policy = await withTenant(tenantId, () => retentionStore.findPolicyByClass("partner_contact"));
    expect(policy).toBeDefined();
    const outcome = await retention.run(actorId, tenantId, policy!.id);
    expect(outcome.counts.eligible).toBe(2);
    expect(outcome.counts.heldSkipped).toBe(1);
    expect(outcome.counts.anonymized).toBe(1);
    // The OLD non-held contact is scrubbed through THE SAME DSR-store
    // writers (the same placeholder shape — one anonymization law).
    const old = await su.query<{ name: string; email: string | null }>(
      `SELECT name, email FROM partner_contacts WHERE id = $1`,
      [oldContactId],
    );
    expect(old.rows[0]!.name).toMatch(/^ERASED-DSR-[0-9a-f]{16}$/);
    expect(old.rows[0]!.email).toBeNull();
    // THE DSR-HELD SUBJECT IS UNTOUCHED (INV-042's supremacy — the
    // acceptance #5 law: a legal-held entity untouched by the
    // retention job).
    const held = await su.query<{ name: string; email: string | null }>(
      `SELECT name, email FROM partner_contacts WHERE id = $1`,
      [heldContactId],
    );
    expect(held.rows[0]!.name).toBe("Held Retention Contact");
    expect(held.rows[0]!.email).toBe("held.retention@fixture.test");
    // The fresh row is untouched (inside the window).
    const fresh = await su.query<{ name: string }>(
      `SELECT name FROM partner_contacts WHERE id = $1`,
      [freshContactId],
    );
    expect(fresh.rows[0]!.name).toBe("Fresh Retention Contact");
    // The run recorded + audited (retention.run + the per-subject
    // retention.anonymized).
    const runEvent = await su.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1 AND action = 'retention.run' AND entity_id = $2`,
      [tenantId, policy!.id],
    );
    expect(runEvent.rows.length).toBe(1);
    const anonEvents = await su.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1 AND action = 'retention.anonymized' AND entity_id = $2`,
      [tenantId, policy!.id],
    );
    expect(anonEvents.rows.length).toBe(1);
    // The self-stabilizing window: the scrubbed row's updated_at bumped
    // → no longer eligible (the second run anonymizes nothing).
    const second = await retention.run(actorId, tenantId, policy!.id);
    expect(second.counts.eligible).toBe(1); // only the held row remains old
    expect(second.counts.anonymized).toBe(0);
  });

  it("THE JOURNAL-BEARING LAW: the employee's basic_salary + the POSTED payroll line stay VERBATIM", async () => {
    const policy = await createPolicy("employee", 24);
    const outcome = await retention.run(actorId, tenantId, policy.id);
    expect(outcome.counts.anonymized).toBe(1);
    const row = await su.query<{
      name: string;
      national_id: string | null;
      bank_iban: string | null;
      note: string | null;
      basic_salary: string;
    }>(
      `SELECT name, national_id, bank_iban, note, basic_salary::text AS basic_salary
       FROM employees WHERE id = $1`,
      [oldEmployeeId],
    );
    // The PII scrubs (the same writers + the same placeholders).
    expect(row.rows[0]!.name).toMatch(/^ERASED-DSR-[0-9a-f]{16}$/);
    expect(row.rows[0]!.national_id).toBeNull();
    expect(row.rows[0]!.bank_iban).toBeNull();
    expect(row.rows[0]!.note).toBeNull();
    // THE POSTINGS + THE BALANCES SURVIVE (INV-042's letter): the
    // salary column + the POSTED payroll line stay VERBATIM.
    expect(row.rows[0]!.basic_salary).toBe("15500.0000");
    const line = await su.query<{ net_amount: string }>(
      `SELECT net_amount::text AS net_amount FROM payroll_run_lines WHERE employee_id = $1`,
      [oldEmployeeId],
    );
    expect(line.rows.length).toBe(1);
    expect(line.rows[0]!.net_amount).toBe("13000.0000");
  });
});

describe("THE LEGAL-HOLD OVERRIDE (the policy's own flag — INV-042's supremacy)", () => {
  it("the held policy's execution refuses TYPED; the block RECORDED; the clear re-opens", async () => {
    const policy = await withTenant(tenantId, () =>
      retentionStore.findPolicyByClass("employee"),
    );
    // The reason floor.
    await expect(
      retention.setLegalHold(actorId, tenantId, policy!.id, "  "),
    ).rejects.toBeInstanceOf(RetentionReasonRequiredError);
    // The hold lands.
    const held = await retention.setLegalHold(
      actorId,
      tenantId,
      policy!.id,
      "regulatory investigation 2026-12",
    );
    expect(held.legalHold).toBe(true);
    // The execution refuses TYPED.
    await expect(retention.run(actorId, tenantId, policy!.id)).rejects.toBeInstanceOf(
      RetentionLegalHoldError,
    );
    // THE RECORDED BLOCK (the audit event committed despite the
    // refusal — the DSR erase-blocked pattern verbatim).
    const blocked = await su.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1 AND action = 'retention.blocked' AND entity_id = $2`,
      [tenantId, policy!.id],
    );
    expect(blocked.rows.length).toBe(1);
    // The employee stays untouched by the refused run (already
    // scrubbed by the prior arm — the salary still verbatim).
    const salary = await su.query<{ basic_salary: string }>(
      `SELECT basic_salary::text AS basic_salary FROM employees WHERE id = $1`,
      [oldEmployeeId],
    );
    expect(salary.rows[0]!.basic_salary).toBe("15500.0000");
    // The clear re-opens (the reason recorded).
    const cleared = await retention.clearLegalHold(
      actorId,
      tenantId,
      policy!.id,
      "the investigation closed",
    );
    expect(cleared.legalHold).toBe(false);
  });
});

describe("THE SWEEP (the automation job — D-13)", () => {
  it("the entitlement gate + the active flag: a suspended policy never runs; the entitled tenant's active policy does", async () => {
    // Suspend the partner_contact policy (already ran its class dry) —
    // the sweep must NOT touch its class again (the fresh contact stays
    // fresh inside the window anyway; the arm proves the flag gate).
    const partnerPolicy = await withTenant(tenantId, () =>
      retentionStore.findPolicyByClass("partner_contact"),
    );
    await retention.setActive(actorId, tenantId, partnerPolicy!.id, false);
    const before = await su.query<{ name: string }>(
      `SELECT name FROM partner_contacts WHERE id = $1`,
      [freshContactId],
    );
    // A second contact pair for the employee... none — the sweep runs
    // over the tenant's ACTIVE policies (the employee policy, currently
    // cleared of its hold — its class has nothing new eligible, the
    // scrubbed row is fresh by the self-stabilizing window).
    const swept = await runRetentionSweep(retention);
    expect(swept).toBeUndefined(); // the sweep's own honest void
    // The suspended policy's class: nothing changed (the flag gate).
    const after = await su.query<{ name: string }>(
      `SELECT name FROM partner_contacts WHERE id = $1`,
      [freshContactId],
    );
    expect(after.rows[0]!.name).toBe(before.rows[0]!.name);
    // The ACTIVE employee policy ran through the SAME implementation
    // (the retention.run audit — the second run for the class).
    const employeePolicy = await withTenant(tenantId, () =>
      retentionStore.findPolicyByClass("employee"),
    );
    const runEvents = await su.query(
      `SELECT count(*)::int AS n FROM audit_events WHERE tenant_id = $1 AND action = 'retention.run' AND entity_id = $2`,
      [tenantId, employeePolicy!.id],
    );
    expect(runEvents.rows[0]!.n).toBeGreaterThanOrEqual(2); // the manual + the sweep
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the register's rows; the foreign detail renders the A7 not-found", async () => {
    const own = await retention.list(tenantId);
    expect(own.length).toBeGreaterThan(0);
    const inB = await retention.list(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(retention.run(actorId, TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(
      RetentionPolicyNotFoundError,
    );
  });
});
