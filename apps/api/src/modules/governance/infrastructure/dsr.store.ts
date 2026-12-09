import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-140 — T-08, CR-28/G-01, dated 2026-12-09): THE DSR STORE —
 * the ONLY writer of `data_subject_requests` (0183's own register, the
 * W-133 foundation). Every statement runs in the caller's ambient tenant
 * UoW (the stores-before pattern; the sso.store's own class).
 *
 * THE HONEST TERMINAL: this register has NO delete (the 0183 grants
 * block — SELECT/INSERT/UPDATE only). A request is REJECTED or
 * WITHDRAWN, never dropped; a FULFILLED row is frozen evidence. The
 * store carries no delete function — the law is structural, not
 * conventional.
 *
 * THE SUBJECT RESOLUTION (D-11): the polymorphic subject_ref resolves
 * against the OWNING module's own table (partner_contacts · employees —
 * both tenant-scoped; users — the platform table, resolved through the
 * membership JOIN so the register never becomes a cross-tenant probe).
 * The store only READS those tables here; the anonymization writes ride
 * the service's own narrow statements (one column set per subject type,
 * never a blanket UPDATE *).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("data subject request access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row (the register's own read face — the export artifact
 * and the anonymization evidence render verbatim; they are the request's
 * own recorded evidence). */
export interface DsrRow {
  readonly id: string;
  readonly requestNo: string;
  readonly subjectType: "PARTNER_CONTACT" | "EMPLOYEE" | "USER";
  readonly subjectRef: string;
  readonly subjectEmail: string | null;
  readonly requestType: "ACCESS" | "ERASE" | "PORTABILITY" | "RECTIFICATION";
  readonly status: "INTAKE" | "VERIFIED" | "IN_PROGRESS" | "FULFILLED" | "REJECTED" | "WITHDRAWN";
  readonly identityVerified: boolean;
  readonly legalHold: boolean;
  readonly receivedAt: string;
  readonly verifiedAt: string | null;
  readonly dueAt: string | null;
  readonly fulfilledAt: string | null;
  readonly handlerId: string | null;
  readonly exportArtifact: Record<string, unknown> | null;
  readonly anonymizationEvidence: Record<string, unknown> | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const DSR_COLUMNS = sql`id, request_no AS "requestNo", subject_type AS "subjectType",
  subject_ref AS "subjectRef", subject_email AS "subjectEmail",
  request_type AS "requestType", status, identity_verified AS "identityVerified",
  legal_hold AS "legalHold", received_at AS "receivedAt", verified_at AS "verifiedAt",
  due_at AS "dueAt", fulfilled_at AS "fulfilledAt", handler_id AS "handlerId",
  export_artifact AS "exportArtifact",
  anonymization_evidence AS "anonymizationEvidence", notes,
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

/** The next number in the tenant's DSR sequence (per-tenant, gap-free by
 * construction — the uq backstop catches any race; the `DSR-YYYY-NNNNNN`
 * shape pins the CHECK constraint). */
export async function nextRequestNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "data_subject_requests"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `DSR-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertDsrInput {
  readonly subjectType: "PARTNER_CONTACT" | "EMPLOYEE" | "USER";
  readonly subjectRef: string;
  readonly subjectEmail: string | null;
  readonly requestType: "ACCESS" | "ERASE" | "PORTABILITY" | "RECTIFICATION";
  readonly dueAt: string;
  readonly notes: string | null;
  readonly createdBy: string | null;
}

export async function insertRequest(
  tx: TenantDb,
  input: InsertDsrInput,
): Promise<string> {
  const id = generateUuidV7();
  const requestNo = await nextRequestNo(tx);
  await tx.execute(sql`
    INSERT INTO "data_subject_requests" ("id", "tenant_id", "created_by",
      "request_no", "subject_type", "subject_ref", "subject_email",
      "request_type", "status", "received_at", "due_at", "notes")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${requestNo},
      ${input.subjectType}, ${input.subjectRef}, ${input.subjectEmail},
      ${input.requestType}, 'INTAKE', now(), ${input.dueAt}::timestamptz, ${input.notes})
  `);
  return id;
}

export async function findRequestById(id: string): Promise<DsrRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DSR_COLUMNS} FROM "data_subject_requests" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as DsrRow[])[0];
}

export async function listRequests(filter?: {
  readonly status?: DsrRow["status"];
}): Promise<readonly DsrRow[]> {
  const statusClause =
    filter?.status === undefined ? sql`TRUE` : sql`status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${DSR_COLUMNS} FROM "data_subject_requests"
    WHERE ${statusClause}
    ORDER BY "received_at" DESC, "id"
  `);
  return rows.rows as unknown as DsrRow[];
}

/**
 * THE SUBJECT-LEVEL LEGAL-HOLD PROBE (INV-042's supremacy): ANY row of
 * this tenant naming the SAME subject with legal_hold = true blocks the
 * erase — the hold is subject-level through the register's own rows (no
 * new table, no new column; the W-142 retention sweep reads the same
 * probe's register face).
 */
export async function subjectIsHeld(
  subjectType: DsrRow["subjectType"],
  subjectRef: string,
): Promise<boolean> {
  const rows = await tenantTx().execute<{ held: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM "data_subject_requests"
      WHERE tenant_id = ${requireTenantContext().tenantId}
        AND subject_type = ${subjectType} AND subject_ref = ${subjectRef}
        AND legal_hold
    ) AS held
  `);
  return rows.rows[0]?.held === true;
}

export interface UpdateDsrInput {
  /** PATCH semantics (the updateDefinition house pattern): `undefined`
   * keeps the column; a provided value replaces it. */
  readonly status?: DsrRow["status"];
  readonly identityVerified?: boolean;
  readonly verifiedAt?: string;
  readonly fulfilledAt?: string;
  readonly handlerId?: string | null;
  readonly exportArtifact?: Record<string, unknown>;
  readonly anonymizationEvidence?: Record<string, unknown>;
  readonly notes?: string | null;
  readonly legalHold?: boolean;
  readonly updatedBy: string | null;
}

export async function updateRequest(id: string, input: UpdateDsrInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "data_subject_requests" SET
      status = COALESCE(${input.status ?? null}, status),
      identity_verified = COALESCE(${input.identityVerified ?? null}, identity_verified),
      verified_at = COALESCE(${input.verifiedAt === undefined ? null : sql`${input.verifiedAt}::timestamptz`}, verified_at),
      fulfilled_at = COALESCE(${input.fulfilledAt === undefined ? null : sql`${input.fulfilledAt}::timestamptz`}, fulfilled_at),
      handler_id = COALESCE(${input.handlerId ?? null}, handler_id),
      export_artifact = COALESCE(${input.exportArtifact === undefined ? null : sql`${JSON.stringify(input.exportArtifact)}::jsonb`}, export_artifact),
      anonymization_evidence = COALESCE(${input.anonymizationEvidence === undefined ? null : sql`${JSON.stringify(input.anonymizationEvidence)}::jsonb`}, anonymization_evidence),
      notes = COALESCE(${input.notes ?? null}, notes),
      legal_hold = COALESCE(${input.legalHold ?? null}, legal_hold),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

// ---------------------------------------------------------------------------
// THE SUBJECT RESOLUTION (the read faces the service's typed floors ride).
// ---------------------------------------------------------------------------

/** The resolved PARTNER_CONTACT subject (the owning module's own row). */
export interface PartnerContactSubject {
  readonly id: string;
  readonly partnerId: string;
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly role: string | null;
}

export async function findPartnerContact(id: string): Promise<PartnerContactSubject | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, partner_id AS "partnerId", name, phone, email, role
    FROM "partner_contacts" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as PartnerContactSubject[])[0];
}

/** The resolved EMPLOYEE subject (the owning module's own row — the
 * money columns ride the export as wire strings, never parsed floats). */
export interface EmployeeSubject {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly nationalId: string | null;
  readonly hireDate: string;
  readonly contractType: string;
  readonly basicSalary: string;
  readonly status: string;
  readonly bankName: string | null;
  readonly bankIban: string | null;
  readonly bankAccount: string | null;
}

export async function findEmployee(id: string): Promise<EmployeeSubject | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name, name_ar AS "nameAr", national_id AS "nationalId",
      hire_date AS "hireDate", contract_type AS "contractType",
      basic_salary::text AS "basicSalary", status,
      bank_name AS "bankName", bank_iban AS "bankIban", bank_account AS "bankAccount"
    FROM "employees" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as EmployeeSubject[])[0];
}

/**
 * The resolved USER subject (the platform's own row — resolved through
 * the membership JOIN so ONLY a member of THIS tenant resolves; the
 * register never becomes a cross-tenant probe). The credential columns
 * (password_hash, totp_secret) NEVER ride this face.
 */
export interface UserSubject {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly status: string;
  readonly locale: string;
  readonly createdAt: string;
}

export async function findTenantUser(id: string): Promise<UserSubject | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT u.id, u.email, u.full_name AS "fullName", u.phone, u.status,
      u.locale, u.created_at AS "createdAt"
    FROM "users" u
    JOIN "memberships" m ON m.user_id = u.id
      AND m.tenant_id = ${requireTenantContext().tenantId}
      AND m.status = 'ACTIVE'
    WHERE u.id = ${id} AND u.status = 'ACTIVE'
    LIMIT 1
  `);
  return (rows.rows as unknown as UserSubject[])[0];
}

// ---------------------------------------------------------------------------
// THE ANONYMIZATION WRITERS (D-11 — INV-042's own letter: the ROWS SURVIVE,
// the PII columns scrub; the service computes the hashed placeholders, the
// store owns the narrow statements — one column set per subject type,
// NEVER a blanket UPDATE *).
// ---------------------------------------------------------------------------

/**
 * The PARTNER_CONTACT scrub: name → the hashed placeholder; email · phone
 * · role → NULL. The ROW SURVIVES (the parent partner's journal-bearing
 * records keep their links — INV-042).
 */
export async function anonymizePartnerContact(
  id: string,
  placeholderName: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "partner_contacts" SET
      name = ${placeholderName}, email = NULL, phone = NULL, role = NULL,
      updated_at = now(), version = version + 1
    WHERE "id" = ${id}
  `);
}

/**
 * The EMPLOYEE scrub (the journal-bearing law): name → the hashed
 * placeholder; name_ar · national_id · bank_name · bank_iban ·
 * bank_account · note · note_ar → NULL. The ROW SURVIVES — code ·
 * hire_date · contract_type · basic_salary · status stay VERBATIM (the
 * payroll postings + the EOS balances ride them; INV-042's letter: the
 * postings + the balances survive, the PII scrubs).
 */
export async function anonymizeEmployee(
  id: string,
  placeholderName: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "employees" SET
      name = ${placeholderName}, name_ar = NULL, national_id = NULL,
      bank_name = NULL, bank_iban = NULL, bank_account = NULL,
      note = NULL, note_ar = NULL,
      updated_at = now(), version = version + 1
    WHERE "id" = ${id}
  `);
}

/** The USER-plane severance counts (the evidence's own axes). */
export interface UserAnonymizationCounts {
  readonly sessionsRevoked: number;
  readonly passkeysDeactivated: number;
  readonly mfaFactorsCleared: number;
}

/**
 * The USER scrub (the platform's own row + the credential severance):
 * email → the unique shape-valid hashed placeholder (login dies — the
 * expression index stays satisfied), full_name → the hashed placeholder,
 * phone → NULL, status → DEACTIVATED (the shipped honest terminal — the
 * login stack refuses the account), password_hash → the never-verifiable
 * marker. The id SURVIVES (the FK + audit integrity: the memberships and
 * the ledger's actor references stay valid — INV-042). The sessions
 * revoke + this tenant's passkeys deactivate + the inert TOTP factor
 * clears ride the SAME statement family (the account can never
 * authenticate again — the honest erase).
 */
export async function anonymizeUser(input: {
  readonly id: string;
  readonly placeholderEmail: string;
  readonly placeholderName: string;
  readonly passwordMarker: string;
  readonly mfaSecretMarker: string;
}): Promise<UserAnonymizationCounts> {
  const tx = tenantTx();
  await tx.execute(sql`
    UPDATE "users" SET
      email = ${input.placeholderEmail}, full_name = ${input.placeholderName},
      phone = NULL, status = 'DEACTIVATED', password_hash = ${input.passwordMarker},
      updated_at = now(), version = version + 1
    WHERE "id" = ${input.id}
  `);
  const sessions = await tx.execute(sql`
    UPDATE "sessions" SET revoked_at = now()
    WHERE "user_id" = ${input.id} AND revoked_at IS NULL
  `);
  const passkeys = await tx.execute(sql`
    UPDATE "user_passkeys" SET active = false, updated_at = now()
    WHERE "tenant_id" = ${requireTenantContext().tenantId}
      AND "user_id" = ${input.id} AND active
  `);
  const mfa = await tx.execute(sql`
    UPDATE "mfa_factors" SET
      confirmed_at = NULL, secret_enc = ${input.mfaSecretMarker},
      last_used_at = NULL, recovery_codes_hash = ARRAY[]::text[]
    WHERE "user_id" = ${input.id}
  `);
  return {
    sessionsRevoked: sessions.rowCount ?? 0,
    passkeysDeactivated: passkeys.rowCount ?? 0,
    mfaFactorsCleared: mfa.rowCount ?? 0,
  };
}

// ---------------------------------------------------------------------------
// THE EXPORT QUERIES (D-11 — the honest export: the subject's canonical
// rows, money as wire strings — numeric::text at the SQL seam, never a
// parsed float; the credential columns NEVER render).
// ---------------------------------------------------------------------------

/** The USER subject's own registers (this tenant's membership + the
 * subject's live sessions + this tenant's passkeys + the subject's own
 * action trail — the never-guessable token hashes NEVER render). */
export async function exportUserSubject(userId: string): Promise<{
  readonly membership: readonly {
    tenantId: string;
    status: string;
    createdAt: string;
  }[];
  readonly sessions: readonly {
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
    ip: string | null;
    lastSeenAt: string;
  }[];
  readonly passkeys: readonly {
    nickname: string;
    active: boolean;
    createdAt: string;
    lastUsedAt: string | null;
  }[];
  readonly auditTrail: readonly {
    action: string;
    entityType: string;
    entityId: string;
    at: string;
  }[];
}> {
  const tx = tenantTx();
  const membership = await tx.execute(sql`
    SELECT tenant_id AS "tenantId", status, created_at AS "createdAt"
    FROM "memberships"
    WHERE "user_id" = ${userId}
      AND "tenant_id" = ${requireTenantContext().tenantId}
    ORDER BY "created_at"
  `);
  // The session center's own honest list: the ACTIVE sessions (the
  // revoked count rides the artifact's summary — never the hashes).
  const sessions = await tx.execute(sql`
    SELECT created_at AS "createdAt", expires_at AS "expiresAt",
      revoked_at AS "revokedAt", ip::text AS "ip", last_seen_at AS "lastSeenAt"
    FROM "sessions"
    WHERE "user_id" = ${userId} AND revoked_at IS NULL
    ORDER BY "created_at" DESC LIMIT 50
  `);
  const passkeys = await tx.execute(sql`
    SELECT nickname, active, created_at AS "createdAt",
      last_used_at AS "lastUsedAt"
    FROM "user_passkeys"
    WHERE "tenant_id" = ${requireTenantContext().tenantId} AND "user_id" = ${userId}
    ORDER BY "created_at"
  `);
  const trail = await tx.execute(sql`
    SELECT action, entity_type AS "entityType", entity_id AS "entityId", at
    FROM "audit_events"
    WHERE "tenant_id" = ${requireTenantContext().tenantId} AND "actor_id" = ${userId}
    ORDER BY "at" DESC LIMIT 100
  `);
  return {
    membership: membership.rows as unknown as never,
    sessions: sessions.rows as unknown as never,
    passkeys: passkeys.rows as unknown as never,
    auditTrail: trail.rows as unknown as never,
  };
}

/** The EMPLOYEE subject's own registers: the employee row rides the
 * resolved subject; the payroll lines render with their money as wire
 * strings (gross · deductions · net · employer contributions · EOS
 * accrual — numeric::text, never a parsed float). */
export async function exportEmployeeLines(employeeId: string): Promise<
  readonly {
    runNo: string | null;
    runStatus: string;
    grossAmount: string;
    deductionsAmount: string;
    netAmount: string;
    employerContributions: string;
    eosAccrual: string;
    createdAt: string;
  }[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT r.run_no AS "runNo", r.status AS "runStatus",
      l.gross_amount::text AS "grossAmount",
      l.deductions_amount::text AS "deductionsAmount",
      l.net_amount::text AS "netAmount",
      l.employer_contributions::text AS "employerContributions",
      l.eos_accrual::text AS "eosAccrual",
      l.created_at AS "createdAt"
    FROM "payroll_run_lines" l
    JOIN "payroll_runs" r ON r.id = l.run_id AND r.tenant_id = l.tenant_id
    WHERE l.tenant_id = ${requireTenantContext().tenantId}
      AND l.employee_id = ${employeeId}
    ORDER BY l.created_at DESC
  `);
  return rows.rows as unknown as never;
}

/** The EMPLOYEE subject's own record trail (the payroll module's own
 * entityType — the owning module's convention, never a fabricated one). */
export async function exportEmployeeTrail(employeeId: string): Promise<
  readonly { action: string; at: string }[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT action, at FROM "audit_events"
    WHERE "tenant_id" = ${requireTenantContext().tenantId}
      AND "entity_type" = 'employee' AND "entity_id" = ${employeeId}
    ORDER BY "at" DESC LIMIT 100
  `);
  return rows.rows as unknown as never;
}

/** The PARTNER_CONTACT subject's parent partner row (the subject's
 * business card — the company they answer for; money as wire strings). */
export interface PartnerOfContactRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly taxNumber: string | null;
  readonly status: string;
  readonly creditLimit: string | null;
}

export async function exportPartnerOfContact(
  partnerId: string,
): Promise<PartnerOfContactRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name, name_ar AS "nameAr", tax_number AS "taxNumber",
      status, credit_limit::text AS "creditLimit"
    FROM "partners" WHERE "id" = ${partnerId}
  `);
  return (rows.rows as unknown as PartnerOfContactRow[])[0];
}
