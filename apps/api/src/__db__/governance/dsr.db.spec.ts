import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PasswordService } from "../../modules/identity/application/password-service";
import { SessionService } from "../../modules/identity/application/session-service";
import { hashToken } from "../../modules/identity/domain/tokens";
import * as identityStore from "../../modules/identity/infrastructure/identity.store";
import { withTenant } from "../../infra/db/tenant-context";
import { DsrService } from "../../modules/governance/application/dsr-service";
import {
  DsrExportNotAvailableError,
  DsrLegalHoldError,
  DsrNotFoundError,
  DsrReasonRequiredError,
  DsrRectificationDetailRequiredError,
  DsrSlaInvalidError,
  DsrStatusTransitionError,
  DsrSubjectNotFoundError,
} from "../../modules/governance/domain/dsr-errors";

/**
 * PHASE-058 (W-140 — T-08, dated 2026-12-09) · `dsr.db.spec` — THE DSR
 * REGISTER over real PG16 (the chain 190 applied from zero by the suite's
 * own boot):
 *
 * - THE INTAKE (D-11): the subject-resolution floor (the polymorphic
 *   subject_ref resolves against the OWNING module's own table in THIS
 *   tenant — A7 parity: a foreign tenant's contact renders the SAME
 *   typed not-found, never an existence oracle) + the request-number
 *   sequence (DSR-YYYY-NNNNNN) + the SLA clocks (due = received + the
 *   documented GDPR Article 12 statutory 30 days — explicit timestamps,
 *   never the wall clock) + the honest window bounds (1–90, the typed
 *   refusal beyond).
 * - THE LADDER (D-11): INTAKE → VERIFIED → IN_PROGRESS → FULFILLED with
 *   the honest terminals REJECTED | WITHDRAWN — the typed refusals
 *   (fulfillment before verification; the reason floor; the rectification
 *   detail floor; the frozen terminals never re-open).
 * - THE ACCESS EXPORT (D-11 — the honest export): the per-subject JSON
 *   artifact — the subject's canonical rows read through the owning
 *   modules' own tables, MONEY AS WIRE STRINGS (numeric::text at the SQL
 *   seam, never a parsed float), and the WHOLE-ROW SCAN (the credential
 *   columns — password_hash · the session token hashes · the TOTP
 *   secret_enc · the passkey public keys — NEVER render).
 * - THE ERASE IS ANONYMIZATION, NEVER DELETION — INV-042's own letter:
 *   the PARTNER_CONTACT scrub (the row SURVIVES; the name → the hashed
 *   placeholder; email/phone/role → NULL; the parent partner UNTOUCHED)
 *   · the EMPLOYEE scrub (the journal-bearing law: basic_salary + the
 *   payroll lines stay VERBATIM — the postings + the balances survive,
 *   only the PII scrubs) · the USER scrub (the platform row + the
 *   credential severance: the login dies, the id SURVIVES for the FK +
 *   audit integrity).
 * - THE LEGAL-HOLD SUPREMACY (INV-042): a held subject's erase refuses
 *   TYPED, the block is RECORDED (the dsr.erase_blocked audit event
 *   COMMITS despite the refusal — the recorded block survives it), the
 *   subject's rows stay UNTOUCHED, and clearing the hold re-opens the
 *   erase.
 * - THE TENANT ISOLATION: tenant B never renders tenant DSR's register
 *   rows (RLS).
 */

const audit = new AuditService(new DrizzleAuditStore());
const password = new PasswordService();
const sessions = new SessionService();
const dsr = new DsrService(audit);

const OWN_PASSWORD = "dsr-register-passphrase-7";

let su: Client;
let tenantId: string;
let actorId: string;
let run: string;

// The subjects.
let contactId: string;
let contact2Id: string;
let foreignContactId: string;
let employeeId: string;
let userSubjectId: string;
let userSubjectEmail: string;
let userSessionToken: string;

const CONTACT_EMAIL = "hisham.contact@fixture.test";
const CONTACT_PHONE = "+966501234567";

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  run = Date.now().toString(36);
  // A DEDICATED tenant (the W-129 shared-tenant lesson): the DSR world's
  // fiscal year + periods + payroll runs live in their own tenant — no
  // cross-spec collisions, ever.
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'DSR Register Tenant', 'مستأجر سجل الطلبات', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  // The actor (the handler whose audit trail the register records).
  const actorHash = await password.hashFromNewPassword(OWN_PASSWORD);
  const actor = await identityStore.insertUser({
    email: `dsr-actor-${run}@fixture.test`,
    fullName: "DSR Register Actor",
    passwordHash: actorHash,
    status: "ACTIVE",
  });
  actorId = actor.id;
  // The role for the memberships (created once outside the loop — the
  // (tenant, key) unique's own law, the W-139 catch's class).
  const roleId = generateUuidV7();
  const template = await su.query<{ id: string }>(
    `SELECT id FROM roles WHERE tenant_id IS NULL AND key = 'viewer'`,
  );
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES ($1, $2, $3, 'DSR Viewer', 'عارض الطلبات')`,
    [roleId, tenantId, `dsr_viewer_${run}`],
  );
  await su.query(
    `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     SELECT $1, $2, rp.permission_id FROM role_permissions rp WHERE rp.role_id = $3`,
    [roleId, tenantId, template.rows[0]!.id],
  );
  const subjectUser = await identityStore.insertUser({
    email: `dsr-subject-${run}@fixture.test`,
    fullName: "DSR Subject User",
    passwordHash: actorHash,
    status: "ACTIVE",
  });
  userSubjectId = subjectUser.id;
  userSubjectEmail = subjectUser.email;
  for (const userId of [actorId, userSubjectId]) {
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id, status) VALUES ($1, $2, $3, $4, 'ACTIVE')`,
      [generateUuidV7(), tenantId, userId, roleId],
    );
  }
  // The subject's live session (the USER export renders it; the erase
  // revokes it — the presented token then fails at the next check).
  userSessionToken = `dsr-subject-token-${run}`;
  await identityStore.insertSession({
    userId: userSubjectId,
    tokenHash: hashToken(userSessionToken),
    activeTenantId: tenantId,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  // The subject's passkey (the export renders the nickname; the erase
  // deactivates it; the public key NEVER renders).
  await su.query(
    `INSERT INTO user_passkeys (id, tenant_id, user_id, credential_id, public_key, nickname, active)
     VALUES ($1, $2, $3, $4, $5, 'Subject key', true)`,
    [
      generateUuidV7(),
      tenantId,
      userSubjectId,
      `pk-cred-${run}`,
      `pub-${run}-a2V5`,
    ],
  );
  // The PARTNER_CONTACT subject (TENANT_DSR's own).
  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar)
     VALUES ($1, $2, 'CUSTOMER', 'DSR-P-01', 'DSR Register Partner', 'شركة السجل')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  const partnerId = partner.rows[0]!.id;
  const contact = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES ($1, $2, $3, 'Hisham Al-Contact', $4, $5, 'Procurement Lead')
     RETURNING id`,
    [generateUuidV7(), tenantId, partnerId, CONTACT_PHONE, CONTACT_EMAIL],
  );
  contactId = contact.rows[0]!.id;
  const contact2 = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES ($1, $2, $3, 'Second Held Contact', '+966507654321', 'second.contact@fixture.test', 'Sales')
     RETURNING id`,
    [generateUuidV7(), tenantId, partnerId],
  );
  contact2Id = contact2.rows[0]!.id;
  // The foreign subject (tenant B's own — the A7 probe never resolves it).
  const partnerB = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'DSR-P-B', 'DSR Foreign Partner')
     RETURNING id`,
    [generateUuidV7(), TENANT_B],
  );
  const foreignContact = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES ($1, $2, $3, 'Foreign Contact', '+966509999999', 'foreign@b.test', 'Ops')
     RETURNING id`,
    [generateUuidV7(), TENANT_B, partnerB.rows[0]!.id],
  );
  foreignContactId = foreignContact.rows[0]!.id;
  // The EMPLOYEE subject with the full PII set + a POSTED payroll line
  // (the INV-042 journal-bearing proof's own substrate — a private fiscal
  // year + period + run in the dedicated tenant).
  const fy = await su.query<{ id: string }>(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES ($1, $2, 'FY2026-DSR', '2026-01-01', '2026-12-31', 'OPEN')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  const period = await su.query<{ id: string }>(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     VALUES ($1, $2, $3, 'FY2026-DSR-06', 'REGULAR', '2026-06-01', '2026-06-30', 'OPEN')
     RETURNING id`,
    [generateUuidV7(), tenantId, fy.rows[0]!.id],
  );
  const employee = await su.query<{ id: string }>(
    `INSERT INTO employees (id, tenant_id, code, name, name_ar, national_id, hire_date,
       contract_type, basic_salary, bank_name, bank_iban, bank_account, note)
     VALUES ($1, $2, 'EMP-DSR-01', 'Kamal Al-Employee', 'كمال الموظف', '1098765432',
       '2020-01-01', 'FULL_TIME', 12000, 'Riyadh Bank', 'SA0380000000608010167519', '608010167519', 'the subject note')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  employeeId = employee.rows[0]!.id;
  const payrollRun = await su.query<{ id: string }>(
    `INSERT INTO payroll_runs (id, tenant_id, run_no, fiscal_period_id, status,
       gross_total, deductions_total, net_total, paid_net_total,
       employer_contributions_total, eos_accrual_total, journal_entry_id, posted_at, posted_by)
     VALUES ($1, $2, 'PR-2026-000001', $3, 'POSTED',
       12000.0000, 2000.0000, 10000.0000, 0.0000, 1200.0000, 0.0000,
       $4, now(), $5)
     RETURNING id`,
    [generateUuidV7(), tenantId, period.rows[0]!.id, generateUuidV7(), actorId],
  );
  await su.query(
    `INSERT INTO payroll_run_lines (id, tenant_id, run_id, employee_id, component_snapshot,
       gross_amount, deductions_amount, net_amount, employer_contributions, eos_accrual)
     VALUES ($1, $2, $3, $4, $5::jsonb, 12000.0000, 2000.0000, 10000.0000, 1200.0000, 0.0000)`,
    [generateUuidV7(), tenantId, payrollRun.rows[0]!.id, employeeId, JSON.stringify({ base: "12000.0000" })],
  );
  // The employee's own record trail (the owning module's entityType —
  // the export renders it; the trail is the payroll module's own
  // convention, never a fabricated one).
  await withTenant(tenantId, async () => {
    await audit.record({
      action: "employee.created",
      entityType: "employee",
      entityId: employeeId,
      actorId,
      after: { code: "EMP-DSR-01" },
    });
  });
});

afterAll(async () => {
  await su.end();
});

async function createRequest(input: {
  subjectType: "PARTNER_CONTACT" | "EMPLOYEE" | "USER";
  subjectRef: string;
  requestType: "ACCESS" | "ERASE" | "PORTABILITY" | "RECTIFICATION";
  slaDays?: number;
  subjectEmail?: string;
}) {
  return dsr.create(actorId, tenantId, {
    subjectType: input.subjectType,
    subjectRef: input.subjectRef,
    subjectEmail: input.subjectEmail ?? CONTACT_EMAIL,
    requestType: input.requestType,
    slaDays: input.slaDays,
    notes: null,
  });
}

describe("the DSR register's intake (D-11)", () => {
  it("the intake lands INTAKE with the request number + the honest 30-day SLA clock", async () => {
    const first = await createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contactId, requestType: "ACCESS" });
    expect(first.status).toBe("INTAKE");
    expect(first.requestNo).toMatch(/^DSR-\d{4}-\d{6}$/);
    expect(first.identityVerified).toBe(false);
    // The honest clock: due = received + the documented GDPR Article 12
    // statutory 30 days (explicit timestamps, never the wall clock).
    const receivedAt = Date.parse(first.receivedAt);
    const dueAt = Date.parse(first.dueAt ?? "");
    const days = (dueAt - receivedAt) / 86_400_000;
    expect(days).toBeGreaterThan(29.5);
    expect(days).toBeLessThan(30.5);
    // The audit trail started (the register's own event).
    const events = await su.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1 AND action = 'dsr.created' AND entity_id = $2`,
      [tenantId, first.id],
    );
    expect(events.rows.length).toBe(1);
    // The sequence increments (the per-tenant register's own numbering).
    const second = await createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contactId, requestType: "ERASE" });
    expect(second.requestNo).not.toBe(first.requestNo);
  });

  it("the subject-resolution floor: unknown + foreign render the SAME typed not-found (A7)", async () => {
    const unknown = generateUuidV7();
    await expect(
      createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: unknown, requestType: "ACCESS" }),
    ).rejects.toBeInstanceOf(DsrSubjectNotFoundError);
    // A FOREIGN tenant's contact — the same shape, never an oracle.
    await expect(
      createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: foreignContactId, requestType: "ACCESS" }),
    ).rejects.toBeInstanceOf(DsrSubjectNotFoundError);
    // A malformed ref — the same typed shape.
    await expect(
      createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: "not-a-uuid", requestType: "ACCESS" }),
    ).rejects.toBeInstanceOf(DsrSubjectNotFoundError);
    // A USER subject that is not a member of THIS tenant never resolves
    // (the register never becomes a cross-tenant probe).
    const stranger = await identityStore.insertUser({
      email: `dsr-stranger-${run}@fixture.test`,
      fullName: "Stranger",
      passwordHash: await password.hashFromNewPassword(OWN_PASSWORD),
      status: "ACTIVE",
    });
    await expect(
      createRequest({ subjectType: "USER", subjectRef: stranger.id, requestType: "ACCESS" }),
    ).rejects.toBeInstanceOf(DsrSubjectNotFoundError);
  });

  it("the SLA window bounds: the typed refusal beyond 1–90", async () => {
    await expect(
      createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contactId, requestType: "ACCESS", slaDays: 0 }),
    ).rejects.toBeInstanceOf(DsrSlaInvalidError);
    await expect(
      createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contactId, requestType: "ACCESS", slaDays: 91 }),
    ).rejects.toBeInstanceOf(DsrSlaInvalidError);
  });
});

describe("the ladder (D-11): INTAKE → VERIFIED → IN_PROGRESS → FULFILLED | the honest terminals", () => {
  it("the fulfillment floors: verification first; the rectification detail; the frozen terminal", async () => {
    const request = await createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contact2Id, requestType: "RECTIFICATION" });
    // Fulfillment before verification refuses typed.
    await expect(dsr.fulfill(actorId, tenantId, request.id, {})).rejects.toBeInstanceOf(DsrStatusTransitionError);
    // The reason floor on the honest terminals.
    await expect(dsr.reject(actorId, tenantId, request.id, "")).rejects.toBeInstanceOf(DsrReasonRequiredError);
    // Verify → IN_PROGRESS.
    const verified = await dsr.verify(actorId, tenantId, request.id);
    expect(verified.status).toBe("VERIFIED");
    expect(verified.identityVerified).toBe(true);
    expect(Date.parse(verified.verifiedAt ?? "0")).toBeGreaterThan(0);
    const started = await dsr.start(actorId, tenantId, request.id);
    expect(started.status).toBe("IN_PROGRESS");
    // The rectification detail floor.
    await expect(dsr.fulfill(actorId, tenantId, request.id, {})).rejects.toBeInstanceOf(
      DsrRectificationDetailRequiredError,
    );
    // The rectification fulfillment records the correction detail (the
    // owning module's own surfaces did the correction — the DATA-SLOT law).
    const fulfilled = await dsr.fulfill(actorId, tenantId, request.id, {
      rectificationDetail: "the email was corrected through the partner contact editor",
    });
    expect(fulfilled.status).toBe("FULFILLED");
    expect(fulfilled.notes).toContain("corrected through the partner contact editor");
    expect(Date.parse(fulfilled.fulfilledAt ?? "0")).toBeGreaterThan(0);
    // The frozen terminal: a FULFILLED request never moves again.
    await expect(dsr.fulfill(actorId, tenantId, request.id, {})).rejects.toBeInstanceOf(DsrStatusTransitionError);
    await expect(dsr.verify(actorId, tenantId, request.id)).rejects.toBeInstanceOf(DsrStatusTransitionError);
  });

  it("the withdrawal terminal with the recorded reason", async () => {
    const request = await createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contactId, requestType: "ACCESS" });
    const withdrawn = await dsr.withdraw(actorId, tenantId, request.id, "the subject withdrew by email");
    expect(withdrawn.status).toBe("WITHDRAWN");
    expect(withdrawn.notes).toContain("the subject withdrew by email");
    // The frozen terminal: a WITHDRAWN request never re-opens.
    await expect(dsr.verify(actorId, tenantId, request.id)).rejects.toBeInstanceOf(DsrStatusTransitionError);
  });
});

describe("THE ACCESS EXPORT (D-11 — the honest export)", () => {
  it("the USER subject's artifact: the canonical rows; the credentials NEVER render (the whole-row scan)", async () => {
    // The subject's session is live before the export (the session
    // center's own honest list — the active sessions render).
    const validated = await sessions.validate(userSessionToken).then(() => "validated").catch(() => "refused");
    expect(validated).toBe("validated");
    const request = await createRequest({ subjectType: "USER", subjectRef: userSubjectId, requestType: "ACCESS" });
    await dsr.verify(actorId, tenantId, request.id);
    const fulfilled = await dsr.fulfill(actorId, tenantId, request.id, {});
    expect(fulfilled.status).toBe("FULFILLED");
    const artifact = fulfilled.exportArtifact;
    expect(artifact).not.toBeNull();
    // The profile renders the subject's own identity.
    expect((artifact?.profile as { email: string }).email).toBe(userSubjectEmail);
    // The membership row renders (this tenant's own).
    const membership = artifact?.membership as { tenantId: string }[];
    expect(membership.some((row) => row.tenantId === tenantId)).toBe(true);
    // The live session renders (ip + the dates — never the token hash).
    const sessionRows = artifact?.sessions as { ip: string | null }[];
    expect(sessionRows.length).toBeGreaterThan(0);
    // The passkey renders its nickname (never the public key).
    const passkeyRows = artifact?.passkeys as { nickname: string; active: boolean }[];
    expect(passkeyRows.some((row) => row.nickname === "Subject key" && row.active)).toBe(true);
    // THE WHOLE-ROW SCAN: the credential columns NEVER render — not the
    // password hash, not the session token hashes, not the TOTP secret,
    // not the passkey public keys (the hashed-at-rest read-side law).
    const rendered = JSON.stringify(artifact);
    expect(rendered).not.toContain("passwordHash");
    expect(rendered).not.toContain("password_hash");
    expect(rendered).not.toContain("tokenHash");
    expect(rendered).not.toContain("token_hash");
    expect(rendered).not.toContain("secretEnc");
    expect(rendered).not.toContain("secret_enc");
    expect(rendered).not.toContain("publicKey");
    expect(rendered).not.toContain("public_key");
    // The export DELIVERABLE read renders the artifact verbatim; a
    // non-export request refuses the typed state floor.
    const deliverable = await dsr.getExportArtifact(tenantId, request.id);
    expect(deliverable).toEqual(artifact);
    const eraseRequest = await createRequest({ subjectType: "USER", subjectRef: userSubjectId, requestType: "ERASE" });
    await expect(dsr.getExportArtifact(tenantId, eraseRequest.id)).rejects.toBeInstanceOf(
      DsrExportNotAvailableError,
    );
  });

  it("the EMPLOYEE subject's artifact: money as WIRE STRINGS + the record trail", async () => {
    const request = await createRequest({ subjectType: "EMPLOYEE", subjectRef: employeeId, requestType: "PORTABILITY" });
    await dsr.verify(actorId, tenantId, request.id);
    const fulfilled = await dsr.fulfill(actorId, tenantId, request.id, {});
    const artifact = fulfilled.exportArtifact;
    // The employee row renders with its PII (the subject's own data).
    const employee = artifact?.employee as { name: string; basicSalary: string; nationalId: string };
    expect(employee.name).toBe("Kamal Al-Employee");
    expect(employee.nationalId).toBe("1098765432");
    // MONEY AS WIRE STRINGS — numeric::text at the SQL seam, never a
    // parsed float (the decimal-safe law).
    expect(employee.basicSalary).toBe("12000.0000");
    const lines = artifact?.payrollLines as { netAmount: string; grossAmount: string; runStatus: string }[];
    expect(lines.length).toBe(1);
    expect(lines[0]!.netAmount).toBe("10000.0000");
    expect(lines[0]!.grossAmount).toBe("12000.0000");
    expect(lines[0]!.runStatus).toBe("POSTED");
    // The record trail renders (the owning module's entityType).
    const trail = artifact?.auditTrail as { action: string }[];
    expect(trail.some((row) => row.action === "employee.created")).toBe(true);
  });
});

describe("THE ERASE IS ANONYMIZATION, NEVER DELETION (INV-042's own letter)", () => {
  it("the PARTNER_CONTACT scrub: the row SURVIVES; the parent partner UNTOUCHED", async () => {
    const request = await createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contactId, requestType: "ERASE" });
    await dsr.verify(actorId, tenantId, request.id);
    const fulfilled = await dsr.fulfill(actorId, tenantId, request.id, {});
    expect(fulfilled.status).toBe("FULFILLED");
    // The row SURVIVES (never a delete — the grants carry none).
    const row = await su.query<{ name: string; email: string | null; phone: string | null; role: string | null }>(
      `SELECT name, email, phone, role FROM partner_contacts WHERE id = $1`,
      [contactId],
    );
    expect(row.rows.length).toBe(1);
    // The name is the HASHED placeholder (never a plaintext marker).
    expect(row.rows[0]!.name).toMatch(/^ERASED-DSR-[0-9a-f]{16}$/);
    expect(row.rows[0]!.name).not.toContain("Hisham");
    expect(row.rows[0]!.email).toBeNull();
    expect(row.rows[0]!.phone).toBeNull();
    expect(row.rows[0]!.role).toBeNull();
    // The parent partner is UNTOUCHED (the journal-bearing register
    // keeps its own name — the postings' counterparty survives verbatim).
    const partner = await su.query<{ name: string }>(
      `SELECT p.name FROM partners p JOIN partner_contacts c ON c.partner_id = p.id WHERE c.id = $1`,
      [contactId],
    );
    expect(partner.rows[0]!.name).toBe("DSR Register Partner");
    // The evidence records the scrub + the erasedAt stamp.
    const evidence = fulfilled.anonymizationEvidence as { erasedAt: string; scrubbedColumns: string[] };
    expect(Date.parse(evidence.erasedAt)).toBeGreaterThan(0);
    expect(evidence.scrubbedColumns).toContain("name");
    expect(evidence.scrubbedColumns).toContain("email");
    // The register's own audit pair: fulfilled + anonymized.
    for (const action of ["dsr.fulfilled", "dsr.anonymized"]) {
      const events = await su.query(
        `SELECT 1 FROM audit_events WHERE tenant_id = $1 AND action = $2 AND entity_id = $3`,
        [tenantId, action, request.id],
      );
      expect(events.rows.length).toBe(1);
    }
  });

  it("the EMPLOYEE scrub: the postings + the balances SURVIVE verbatim (the journal-bearing law)", async () => {
    const request = await createRequest({ subjectType: "EMPLOYEE", subjectRef: employeeId, requestType: "ERASE" });
    await dsr.verify(actorId, tenantId, request.id);
    const fulfilled = await dsr.fulfill(actorId, tenantId, request.id, {});
    expect(fulfilled.status).toBe("FULFILLED");
    const row = await su.query<{
      name: string;
      national_id: string | null;
      bank_iban: string | null;
      note: string | null;
      basic_salary: string;
      code: string;
      hire_date: string;
      status: string;
    }>(
      `SELECT name, national_id, bank_iban, note, basic_salary::text AS basic_salary, code, hire_date::text AS hire_date, status
       FROM employees WHERE id = $1`,
      [employeeId],
    );
    expect(row.rows.length).toBe(1);
    // The PII scrubs.
    expect(row.rows[0]!.name).toMatch(/^ERASED-DSR-[0-9a-f]{16}$/);
    expect(row.rows[0]!.national_id).toBeNull();
    expect(row.rows[0]!.bank_iban).toBeNull();
    expect(row.rows[0]!.note).toBeNull();
    // THE JOURNAL-BEARING LAW (INV-042): the operational + money columns
    // stay VERBATIM — the postings + the balances survive.
    expect(row.rows[0]!.basic_salary).toBe("12000.0000");
    expect(row.rows[0]!.code).toBe("EMP-DSR-01");
    expect(row.rows[0]!.hire_date).toBe("2020-01-01");
    expect(row.rows[0]!.status).toBe("ACTIVE");
    // The POSTED payroll line is UNTOUCHED (the immutable history).
    const line = await su.query<{ net_amount: string; gross_amount: string }>(
      `SELECT net_amount::text AS net_amount, gross_amount::text AS gross_amount
       FROM payroll_run_lines WHERE employee_id = $1`,
      [employeeId],
    );
    expect(line.rows.length).toBe(1);
    expect(line.rows[0]!.net_amount).toBe("10000.0000");
    expect(line.rows[0]!.gross_amount).toBe("12000.0000");
    // The evidence records the journal-bearing disclosure.
    const evidence = fulfilled.anonymizationEvidence as { keptColumns: string[] };
    expect(evidence.keptColumns).toContain("basic_salary");
  });

  it("the USER scrub: the id SURVIVES; the login dies (the credential severance)", async () => {
    // The pre-erase session is live.
    const before = await sessions.validate(userSessionToken).then(() => "validated").catch(() => "refused");
    expect(before).toBe("validated");
    const request = await createRequest({ subjectType: "USER", subjectRef: userSubjectId, requestType: "ERASE" });
    await dsr.verify(actorId, tenantId, request.id);
    const fulfilled = await dsr.fulfill(actorId, tenantId, request.id, {});
    expect(fulfilled.status).toBe("FULFILLED");
    const row = await su.query<{ email: string; full_name: string; status: string }>(
      `SELECT email, full_name, status FROM users WHERE id = $1`,
      [userSubjectId],
    );
    // The row SURVIVES with the placeholder identity (the FK + audit
    // integrity: the id never changes — INV-042).
    expect(row.rows.length).toBe(1);
    expect(row.rows[0]!.email).toMatch(/^erased-dsr-[0-9a-f]{16}@erased\.invalid$/);
    expect(row.rows[0]!.full_name).toMatch(/^ERASED-DSR-[0-9a-f]{16}$/);
    expect(row.rows[0]!.status).toBe("DEACTIVATED");
    // The login dies: the session is revoked — the presented token fails
    // at the next check (the shipped session middleware unchanged).
    const after = await sessions.validate(userSessionToken).then(() => "validated").catch(() => "refused");
    expect(after).toBe("refused");
    // The passkey deactivated + the evidence's severance counts.
    const passkey = await su.query<{ active: boolean }>(
      `SELECT active FROM user_passkeys WHERE tenant_id = $1 AND user_id = $2`,
      [tenantId, userSubjectId],
    );
    expect(passkey.rows[0]!.active).toBe(false);
    const evidence = fulfilled.anonymizationEvidence as { sessionsRevoked: number; passkeysDeactivated: number };
    expect(evidence.sessionsRevoked).toBeGreaterThanOrEqual(1);
    expect(evidence.passkeysDeactivated).toBeGreaterThanOrEqual(1);
  });
});

describe("THE LEGAL-HOLD SUPREMACY (INV-042)", () => {
  it("a held subject's erase refuses TYPED; the block is RECORDED; the rows stay UNTOUCHED; the clear re-opens", async () => {
    const request = await createRequest({ subjectType: "PARTNER_CONTACT", subjectRef: contact2Id, requestType: "ERASE" });
    await dsr.verify(actorId, tenantId, request.id);
    // The hold lands with its recorded reason.
    const held = await dsr.setLegalHold(actorId, tenantId, request.id, "regulatory investigation 2026-11");
    expect(held.legalHold).toBe(true);
    // The erase refuses TYPED (INV-042's supremacy).
    await expect(dsr.fulfill(actorId, tenantId, request.id, {})).rejects.toBeInstanceOf(DsrLegalHoldError);
    // THE RECORDED BLOCK: the dsr.erase_blocked audit event COMMITS
    // despite the typed refusal (the evidence trail never rides the
    // rollback — the recorded block survives the refusal).
    const blocked = await su.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1 AND action = 'dsr.erase_blocked' AND entity_id = $2`,
      [tenantId, request.id],
    );
    expect(blocked.rows.length).toBe(1);
    // The subject's rows stay UNTOUCHED (never a silent skip).
    const contact = await su.query<{ name: string; email: string | null }>(
      `SELECT name, email FROM partner_contacts WHERE id = $1`,
      [contact2Id],
    );
    expect(contact.rows[0]!.name).toBe("Second Held Contact");
    expect(contact.rows[0]!.email).toBe("second.contact@fixture.test");
    // The request itself stays un-fulfilled (the block is not a
    // fulfillment).
    const still = await dsr.get(tenantId, request.id);
    expect(still.status).toBe("VERIFIED");
    // Clearing the hold re-opens the erase.
    const cleared = await dsr.clearLegalHold(actorId, tenantId, request.id, "the investigation closed");
    expect(cleared.legalHold).toBe(false);
    const fulfilled = await dsr.fulfill(actorId, tenantId, request.id, {});
    expect(fulfilled.status).toBe("FULFILLED");
    const after = await su.query<{ name: string }>(
      `SELECT name FROM partner_contacts WHERE id = $1`,
      [contact2Id],
    );
    expect(after.rows[0]!.name).toMatch(/^ERASED-DSR-[0-9a-f]{16}$/);
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the DSR tenant's register rows", async () => {
    // The dedicated tenant's own register read renders its rows.
    const own = await dsr.list(tenantId);
    expect(own.length).toBeGreaterThan(0);
    // Tenant B's read renders NONE of the DSR tenant's rows (RLS — the
    // register's own policies).
    const inB = await dsr.list(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    // And tenant B's read of a foreign DSR row's detail renders the
    // typed not-found (A7 parity — RLS at the register's own policies).
    await expect(dsr.get(TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(DsrNotFoundError);
  });
});
