import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-145 — T-13, CR-28/UX-19+PP-28, dated 2026-12-09): THE
 * SIGNATURE STORE — the ONLY writer of `signature_requests` (0185's own
 * register, the W-133 foundation) and the ONLY appender of
 * `signature_events` (THE APPEND-ONLY EVIDENCE LEDGER — INSERT + SELECT
 * only, the 055 webhook-deliveries class verbatim: no update function,
 * no delete function; the frozen evidence discipline is structural, not
 * conventional). Every statement runs in the caller's ambient tenant
 * UoW (the stores-before pattern; the sod store's own class).
 *
 * THE HONEST WORDING: audit-grade e-signature, NEVER a licensed
 * trust-service signature — hash + evidence trail is the deliverable
 * (the phase doc §7's own overstatement mitigation).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("signature access requires an ambient tenant scope");
  }
  return context.tx;
}

export type SignatureStatus =
  | "SENT"
  | "VIEWED"
  | "SIGNED"
  | "DECLINED"
  | "EXPIRED"
  | "INVALIDATED";

export type SignatureEventKind = "SENT" | "VIEWED" | "SIGNED" | "DECLINED" | "INVALIDATED";

/** The request row. */
export interface SignatureRequestRow {
  readonly id: string;
  readonly requestNo: string;
  readonly docType: "DOCUMENT" | "REPORT_SNAPSHOT";
  readonly docRef: string;
  readonly docLabel: string | null;
  readonly documentHash: string;
  readonly signerType: "USER" | "PARTNER_CONTACT";
  readonly signerUserId: string | null;
  readonly signerPartnerContactId: string | null;
  readonly signerName: string;
  readonly signerEmail: string | null;
  readonly status: SignatureStatus;
  readonly authorityRuleNo: string | null;
  readonly authorityCheckedAt: string | null;
  readonly authorityOutcome: "PASS" | "REJECTED" | "NOT_APPLICABLE" | null;
  readonly expiresAt: string | null;
  readonly completedAt: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

/** The append-only evidence row. */
export interface SignatureEventRow {
  readonly id: string;
  readonly requestId: string;
  readonly eventKind: SignatureEventKind;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly hashVerified: boolean;
  readonly note: string | null;
  readonly createdAt: string;
}

const REQUEST_COLUMNS = sql`id, request_no AS "requestNo", doc_type AS "docType",
  doc_ref AS "docRef", doc_label AS "docLabel", document_hash AS "documentHash",
  signer_type AS "signerType", signer_user_id AS "signerUserId",
  signer_partner_contact_id AS "signerPartnerContactId", signer_name AS "signerName",
  signer_email AS "signerEmail", status, authority_rule_no AS "authorityRuleNo",
  authority_checked_at AS "authorityCheckedAt", authority_outcome AS "authorityOutcome",
  expires_at AS "expiresAt", completed_at AS "completedAt", notes,
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

const EVENT_COLUMNS = sql`id, request_id AS "requestId", event_kind AS "eventKind",
  ip, user_agent AS "userAgent", hash_verified AS "hashVerified", note,
  created_at AS "createdAt"`;

/** The next number in the tenant's request sequence (per-tenant,
 * gap-free by construction — the uq backstop catches any race; the
 * `SG-YYYY-NNNNNN` shape pins the CHECK constraint). */
export async function nextRequestNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "signature_requests"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `SG-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertRequestInput {
  readonly docType: "DOCUMENT" | "REPORT_SNAPSHOT";
  readonly docRef: string;
  readonly docLabel: string | null;
  readonly documentHash: string;
  readonly signerType: "USER" | "PARTNER_CONTACT";
  readonly signerUserId: string | null;
  readonly signerPartnerContactId: string | null;
  readonly signerName: string;
  readonly signerEmail: string | null;
  readonly expiresAt: string | null;
  readonly notes: string | null;
  readonly createdBy: string | null;
}

export async function insertRequest(
  tx: TenantDb,
  input: InsertRequestInput,
): Promise<string> {
  const id = generateUuidV7();
  const requestNo = await nextRequestNo(tx);
  await tx.execute(sql`
    INSERT INTO "signature_requests" ("id", "tenant_id", "created_by", "request_no",
      "doc_type", "doc_ref", "doc_label", "document_hash", "signer_type",
      "signer_user_id", "signer_partner_contact_id", "signer_name", "signer_email",
      "expires_at", "notes")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${requestNo},
      ${input.docType}, ${input.docRef}, ${input.docLabel}, ${input.documentHash},
      ${input.signerType}, ${input.signerUserId}, ${input.signerPartnerContactId},
      ${input.signerName}, ${input.signerEmail},
      ${input.expiresAt === null ? null : sql`${input.expiresAt}::timestamptz`},
      ${input.notes})
  `);
  return id;
}

export async function findRequestById(
  id: string,
): Promise<SignatureRequestRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${REQUEST_COLUMNS} FROM "signature_requests" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as SignatureRequestRow[])[0];
}

export async function listRequests(filter?: {
  readonly status?: SignatureStatus;
  readonly docType?: "DOCUMENT" | "REPORT_SNAPSHOT";
  readonly docRef?: string;
}): Promise<readonly SignatureRequestRow[]> {
  const clauses = [sql`TRUE`];
  if (filter?.status !== undefined) {
    clauses.push(sql`status = ${filter.status}`);
  }
  if (filter?.docType !== undefined) {
    clauses.push(sql`doc_type = ${filter.docType}`);
  }
  if (filter?.docRef !== undefined) {
    clauses.push(sql`doc_ref = ${filter.docRef}`);
  }
  const rows = await tenantTx().execute(sql`
    SELECT ${REQUEST_COLUMNS} FROM "signature_requests"
    WHERE ${sql.join(clauses, sql` AND `)}
    ORDER BY "created_at" DESC, "id"
  `);
  return rows.rows as unknown as SignatureRequestRow[];
}

export interface UpdateRequestInput {
  /** PATCH semantics: `undefined` keeps the column. */
  readonly status?: SignatureStatus;
  readonly authorityRuleNo?: string | null;
  readonly authorityCheckedAt?: string;
  readonly authorityOutcome?: "PASS" | "REJECTED" | "NOT_APPLICABLE";
  readonly completedAt?: string;
  readonly updatedBy: string | null;
}

export async function updateRequest(id: string, input: UpdateRequestInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "signature_requests" SET
      status = COALESCE(${input.status ?? null}, status),
      authority_rule_no = COALESCE(${input.authorityRuleNo ?? null}, authority_rule_no),
      authority_checked_at = COALESCE(${input.authorityCheckedAt === undefined ? null : sql`${input.authorityCheckedAt}::timestamptz`}, authority_checked_at),
      authority_outcome = COALESCE(${input.authorityOutcome ?? null}, authority_outcome),
      completed_at = COALESCE(${input.completedAt === undefined ? null : sql`${input.completedAt}::timestamptz`}, completed_at),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

// ---------------------------------------------------------------------------
// THE APPEND-ONLY EVIDENCE LEDGER (INSERT + SELECT only — no update, no
// delete; the frozen evidence discipline is structural).
// ---------------------------------------------------------------------------

export interface InsertEventInput {
  readonly requestId: string;
  readonly eventKind: SignatureEventKind;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly hashVerified: boolean;
  readonly note: string | null;
}

export async function insertEvent(input: InsertEventInput): Promise<string> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO "signature_events" ("id", "tenant_id", "request_id", "event_kind",
      "ip", "user_agent", "hash_verified", "note")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.requestId},
      ${input.eventKind}, ${input.ip}, ${input.userAgent}, ${input.hashVerified},
      ${input.note})
  `);
  return id;
}

export async function listEvents(
  requestId: string,
): Promise<readonly SignatureEventRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EVENT_COLUMNS} FROM "signature_events"
    WHERE "request_id" = ${requestId}
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as SignatureEventRow[];
}

/** The expiry sweep's own read: the tenant's SENT/VIEWED requests past
 * their expiry window (the honest terminal's candidates). */
export async function listOverdueRequestIds(
  tx: TenantDb,
): Promise<readonly string[]> {
  const rows = await tx.execute<{ id: string }>(sql`
    SELECT id FROM signature_requests
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND status IN ('SENT', 'VIEWED')
      AND expires_at IS NOT NULL AND expires_at < now()
    ORDER BY created_at
  `);
  return rows.rows.map((row) => row.id);
}
