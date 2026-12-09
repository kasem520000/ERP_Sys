import { Inject, Injectable } from "@nestjs/common";
import { createHmac } from "node:crypto";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  DsrExportNotAvailableError,
  DsrIdentityNotVerifiedError,
  DsrLegalHoldError,
  DsrNotFoundError,
  DsrReasonRequiredError,
  DsrRectificationDetailRequiredError,
  DsrRequestTypeInvalidError,
  DsrSlaInvalidError,
  DsrStatusTransitionError,
  DsrSubjectNotFoundError,
  DsrSubjectTypeInvalidError,
} from "../domain/dsr-errors";
import * as store from "../infrastructure/dsr.store";

/**
 * PHASE-058 (W-140 — T-08, CR-28/G-01, dated 2026-12-09): THE DSR SERVICE —
 * the GDPR/CCPA data-subject-request register's own lifecycle (D-11, the
 * master plan's settled reading, binding):
 *
 * - THE LADDER: INTAKE → VERIFIED → IN_PROGRESS → FULFILLED, with the
 *   honest terminals REJECTED | WITHDRAWN (never a silent skip; the DB
 *   CHECK family pins the shape, this seam renders the readable refusal);
 *   every transition is audited (`dsr.*` — the register's own trail).
 *
 * - THE SLA CLOCKS: received → verified → due → fulfilled — the due clock
 *   starts AT INTAKE (the GDPR Article 12 statutory one-month window — the
 *   documented seed, 30 days; a tenant may tighten or extend within 1–90 —
 *   never an invented default), displayed honestly on every row.
 *
 * - THE ACCESS/PORTABILITY FULFILLMENT: the per-subject JSON artifact —
 *   the subject's canonical rows (the owning modules' own tables read
 *   verbatim), MONEY AS WIRE STRINGS (numeric::text at the SQL seam,
 *   never a parsed float), the credential columns NEVER render
 *   (password_hash · totp secret_enc · session token hashes — the
 *   show-once/hashed-at-rest disciplines' own read-side law).
 *
 * - THE ERASE FULFILLMENT IS ANONYMIZATION, NEVER DELETION — INV-042's
 *   own letter: the journal-bearing records keep their postings +
 *   balances (the employee's basic salary + payroll lines stay verbatim;
 *   the parent partner stays verbatim); the PII columns are scrubbed
 *   (hashed placeholders — HMAC-SHA256 under the platform salt), the
 *   evidence recorded on the request row (`anonymization_evidence` with
 *   the erasedAt stamp + the scrubbed column set), and the rows SURVIVE
 *   (the register's grants carry no DELETE — the law is structural).
 *
 * - THE LEGAL-HOLD SUPREMACY (INV-042): a held subject's erase is BLOCKED
 *   and the block is RECORDED (the `dsr.erase_blocked` audit event lands
 *   inside the SAME committed UoW as the probe; the typed refusal renders
 *   AFTER the commit — the recorded block survives the refusal); the
 *   subject's rows stay untouched, never a silent skip.
 *
 * - THE RECTIFICATION FULFILLMENT: the owning modules' own edit surfaces
 *   do the correction; the register records the fulfillment with the
 *   correction detail (never a second write path into the subject
 *   tables — the DATA-SLOT law).
 *
 * This service NEVER posts (ledger-free by design — the register gates
 * and records privacy actions, it never journals; the red line §6.3).
 */

/**
 * The GDPR Article 12 statutory default — the one-month window (30 days),
 * the DOCUMENTED seed (never an invented default; the no-fabricated-rates
 * law's own exemption: the statutory period IS the documented constant).
 */
export const DSR_SLA_DEFAULT_DAYS = 30;

const DSR_SLA_MIN_DAYS = 1;
const DSR_SLA_MAX_DAYS = 90;

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The DSR pseudonymization salt — the purge-hash-key pattern verbatim
 * (a dedicated env key first; the identity key as the documented
 * fallback; fail-open only weakens linkability, never confidentiality). */
function dsrHashKey(): string {
  const dedicated = process.env.DSR_HASH_KEY;
  if (dedicated !== undefined && dedicated !== "") {
    return dedicated;
  }
  const identity = process.env.IDENTITY_SECRET_KEY;
  if (identity !== undefined && identity !== "") {
    return identity;
  }
  return "dsr-hash-key-development-fallback";
}

/** HMAC-SHA256(subjectRef:column) under the platform salt — the hashed
 * placeholder (the D-11 letter: hashed placeholders, never a plaintext
 * marker that could leak a counter or a sequence). */
function hashedPlaceholder(subjectRef: string, column: string): string {
  return createHmac("sha256", dsrHashKey())
    .update(`${subjectRef}:${column}`)
    .digest("hex")
    .slice(0, 16);
}

/** The scrubbed subject's name placeholder (the CHECK floors stay
 * satisfied: 1–200 chars for the partners/employees/users shapes). */
function erasedNamePlaceholder(subjectRef: string): string {
  return `ERASED-DSR-${hashedPlaceholder(subjectRef, "name")}`;
}

/**
 * The scrubbed USER's email placeholder: lowercase, contains '@', and
 * unique by construction (the HMAC of the user's own id — the
 * expression index on lower(email) stays satisfied; login dies with the
 * DEACTIVATED terminal anyway).
 */
function erasedEmailPlaceholder(userId: string): string {
  return `erased-dsr-${hashedPlaceholder(userId, "email")}@erased.invalid`;
}

export interface CreateDsrInput {
  readonly subjectType: "PARTNER_CONTACT" | "EMPLOYEE" | "USER";
  readonly subjectRef: string;
  readonly subjectEmail: string | null;
  readonly requestType: "ACCESS" | "ERASE" | "PORTABILITY" | "RECTIFICATION";
  /** The SLA window in days (defaults to the GDPR Article 12 statutory
   * 30; validated 1–90 — the honest clock floor). */
  readonly slaDays?: number;
  readonly notes: string | null;
}

export interface FulfillDsrInput {
  /** The rectification's recorded detail (REQUIRED for RECTIFICATION —
   * what was corrected and where; the owning module's own surfaces did
   * the correction). */
  readonly rectificationDetail?: string;
}

@Injectable()
export class DsrService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(
    tenantId: string,
    filter?: { readonly status?: store.DsrRow["status"] },
  ): Promise<readonly store.DsrRow[]> {
    return withTenant(tenantId, () => store.listRequests(filter));
  }

  async get(tenantId: string, id: string): Promise<store.DsrRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new DsrNotFoundError(id);
      }
      return row;
    });
  }

  /**
   * THE INTAKE: the request lands INTAKE with the SLA clock started at
   * receipt (due = received + slaDays — the honest GDPR window). The
   * subject MUST resolve in this tenant (the polymorphic floor — the
   * owning module's own table; A7 parity: a foreign tenant's row never
   * resolves, the register never becomes a cross-tenant probe).
   */
  async create(
    actorId: string | null,
    tenantId: string,
    input: CreateDsrInput,
  ): Promise<store.DsrRow> {
    const slaDays = input.slaDays ?? DSR_SLA_DEFAULT_DAYS;
    if (
      !Number.isInteger(slaDays) ||
      slaDays < DSR_SLA_MIN_DAYS ||
      slaDays > DSR_SLA_MAX_DAYS
    ) {
      throw new DsrSlaInvalidError();
    }
    if (
      input.requestType !== "ACCESS" &&
      input.requestType !== "ERASE" &&
      input.requestType !== "PORTABILITY" &&
      input.requestType !== "RECTIFICATION"
    ) {
      throw new DsrRequestTypeInvalidError(String(input.requestType));
    }
    return withTenant(tenantId, async (tx) => {
      // The subject-resolution floor (D-11 — the service's own typed
      // validation the 0183 comment names).
      await this.requireSubject(input.subjectType, input.subjectRef);
      const dueAt = new Date(Date.now() + slaDays * 86_400_000).toISOString();
      const id = await store.insertRequest(tx, {
        subjectType: input.subjectType,
        subjectRef: input.subjectRef,
        subjectEmail: input.subjectEmail,
        requestType: input.requestType,
        dueAt,
        notes: input.notes,
        createdBy: actorId,
      });
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new DsrNotFoundError(id);
      }
      await this.audit.record({
        action: "dsr.created",
        entityType: "data_subject_request",
        entityId: id,
        actorId: actorId ?? undefined,
        after: {
          requestNo: row.requestNo,
          subjectType: row.subjectType,
          subjectRef: row.subjectRef,
          requestType: row.requestType,
          dueAt: row.dueAt,
        },
      });
      return row;
    });
  }

  /** THE VERIFICATION: INTAKE → VERIFIED — the identity-verified floor
   * (fulfillment requires it; the DB CHECK pins the shape). */
  async verify(actorId: string, tenantId: string, id: string): Promise<store.DsrRow> {
    return this.transition(actorId, tenantId, id, async (row) => {
      if (row.status !== "INTAKE") {
        throw new DsrStatusTransitionError(row.status, "VERIFIED");
      }
      return {
        patch: {
          status: "VERIFIED" as const,
          identityVerified: true,
          verifiedAt: new Date().toISOString(),
          handlerId: actorId,
        },
        audit: {
          action: "dsr.verified",
          after: { identityVerified: true, verifiedAt: true },
        },
      };
    });
  }

  /** The operator takes the verified request (VERIFIED → IN_PROGRESS). */
  async start(actorId: string, tenantId: string, id: string): Promise<store.DsrRow> {
    return this.transition(actorId, tenantId, id, async (row) => {
      if (row.status !== "VERIFIED") {
        throw new DsrStatusTransitionError(row.status, "IN_PROGRESS");
      }
      return {
        patch: { status: "IN_PROGRESS" as const, handlerId: actorId },
        audit: { action: "dsr.started", after: { handlerAssigned: true } },
      };
    });
  }

  /** THE HONEST TERMINAL: REJECTED with the recorded reason (never a
   * delete — the register's grants carry none; frozen evidence). */
  async reject(
    actorId: string,
    tenantId: string,
    id: string,
    reason: string,
  ): Promise<store.DsrRow> {
    return this.transition(actorId, tenantId, id, async (row) => {
      if (reason.trim().length === 0) {
        throw new DsrReasonRequiredError("reject the request");
      }
      if (row.status !== "INTAKE" && row.status !== "VERIFIED") {
        throw new DsrStatusTransitionError(row.status, "REJECTED");
      }
      return {
        patch: { status: "REJECTED" as const, notes: reason.trim() },
        audit: { action: "dsr.rejected", after: { reason: reason.trim() } },
      };
    });
  }

  /** The subject's own withdrawal (INTAKE/VERIFIED → WITHDRAWN). */
  async withdraw(
    actorId: string,
    tenantId: string,
    id: string,
    reason: string,
  ): Promise<store.DsrRow> {
    return this.transition(actorId, tenantId, id, async (row) => {
      if (reason.trim().length === 0) {
        throw new DsrReasonRequiredError("record the withdrawal");
      }
      if (row.status !== "INTAKE" && row.status !== "VERIFIED") {
        throw new DsrStatusTransitionError(row.status, "WITHDRAWN");
      }
      return {
        patch: { status: "WITHDRAWN" as const, notes: reason.trim() },
        audit: { action: "dsr.withdrawn", after: { reason: reason.trim() } },
      };
    });
  }

  /**
   * THE FULFILLMENT (the single seam — the request's OWN type decides,
   * never the operator's guess): ACCESS/PORTABILITY → the per-subject
   * export artifact; ERASE → the INV-042 anonymization (the legal-hold
   * probe FIRST — a held subject's erase is blocked and the block
   * recorded IN THE SAME UoW; the typed refusal renders AFTER the
   * commit so the recorded block survives it); RECTIFICATION → the
   * recorded correction detail.
   */
  async fulfill(
    actorId: string,
    tenantId: string,
    id: string,
    input: FulfillDsrInput = {},
  ): Promise<store.DsrRow> {
    const outcome = await withTenant(tenantId, async () => {
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new DsrNotFoundError(id);
      }
      if (row.status !== "VERIFIED" && row.status !== "IN_PROGRESS") {
        throw new DsrStatusTransitionError(row.status, "FULFILLED");
      }
      if (!row.identityVerified) {
        throw new DsrIdentityNotVerifiedError();
      }
      // INV-042's supremacy — THE LEGAL-HOLD PROBE: the subject-level
      // hold blocks the erase, the block is RECORDED (the audit event
      // lands in THIS UoW — the commit survives the typed refusal).
      if (row.requestType === "ERASE" && (await store.subjectIsHeld(row.subjectType, row.subjectRef))) {
        await this.audit.record({
          action: "dsr.erase_blocked",
          entityType: "data_subject_request",
          entityId: id,
          actorId,
          after: {
            requestNo: row.requestNo,
            subjectType: row.subjectType,
            subjectRef: row.subjectRef,
            legalHold: true,
          },
        });
        return { blocked: true as const, subjectRef: row.subjectRef };
      }
      const fulfilledAt = new Date().toISOString();
      if (row.requestType === "ACCESS" || row.requestType === "PORTABILITY") {
        const artifact = await this.buildExportArtifact(row);
        await store.updateRequest(id, {
          status: "FULFILLED",
          fulfilledAt,
          handlerId: actorId,
          exportArtifact: artifact,
          updatedBy: actorId,
        });
        await this.audit.record({
          action: "dsr.fulfilled",
          entityType: "data_subject_request",
          entityId: id,
          actorId,
          after: { requestType: row.requestType, export: true },
        });
      } else if (row.requestType === "ERASE") {
        const evidence = await this.anonymizeSubject(row);
        await store.updateRequest(id, {
          status: "FULFILLED",
          fulfilledAt,
          handlerId: actorId,
          anonymizationEvidence: evidence,
          updatedBy: actorId,
        });
        await this.audit.record({
          action: "dsr.fulfilled",
          entityType: "data_subject_request",
          entityId: id,
          actorId,
          after: { requestType: "ERASE", anonymized: true },
        });
        if (evidence.subjectRowAbsent !== true) {
          await this.audit.record({
            action: "dsr.anonymized",
            entityType: "data_subject_request",
            entityId: id,
            actorId,
            after: {
              subjectType: evidence.subjectType,
              subjectRef: evidence.subjectRef,
              scrubbedColumns: evidence.scrubbedColumns,
              erasedAt: evidence.erasedAt,
            },
          });
        }
      } else if (row.requestType === "RECTIFICATION") {
        const detail = (input.rectificationDetail ?? "").trim();
        if (detail.length === 0) {
          throw new DsrRectificationDetailRequiredError();
        }
        await store.updateRequest(id, {
          status: "FULFILLED",
          fulfilledAt,
          handlerId: actorId,
          notes: detail,
          updatedBy: actorId,
        });
        await this.audit.record({
          action: "dsr.fulfilled",
          entityType: "data_subject_request",
          entityId: id,
          actorId,
          after: { requestType: "RECTIFICATION" },
        });
      } else {
        throw new DsrRequestTypeInvalidError(String(row.requestType));
      }
      const final = await store.findRequestById(id);
      if (final === undefined) {
        throw new DsrNotFoundError(id);
      }
      return { blocked: false as const, row: final };
    });
    if (outcome.blocked) {
      // The typed refusal AFTER the UoW committed — the recorded block
      // survives it (the evidence trail never rides the rollback).
      throw new DsrLegalHoldError(outcome.subjectRef);
    }
    return outcome.row;
  }

  /** THE LEGAL HOLD — subject-level through the register's own rows (ANY
   * row naming the same subject blocks the erase — INV-042's supremacy;
   * the reason is recorded, never a silent flag flip). */
  async setLegalHold(
    actorId: string,
    tenantId: string,
    id: string,
    reason: string,
  ): Promise<store.DsrRow> {
    return this.transition(actorId, tenantId, id, async (row) => {
      if (reason.trim().length === 0) {
        throw new DsrReasonRequiredError("place the legal hold");
      }
      return {
        patch: { legalHold: true, notes: `LEGAL HOLD: ${reason.trim()}` },
        audit: {
          action: "dsr.legal_hold.set",
          after: { subjectRef: row.subjectRef, reason: reason.trim() },
        },
      };
    });
  }

  async clearLegalHold(
    actorId: string,
    tenantId: string,
    id: string,
    reason: string,
  ): Promise<store.DsrRow> {
    return this.transition(actorId, tenantId, id, async (row) => {
      if (reason.trim().length === 0) {
        throw new DsrReasonRequiredError("clear the legal hold");
      }
      return {
        patch: { legalHold: false, notes: `LEGAL HOLD CLEARED: ${reason.trim()}` },
        audit: {
          action: "dsr.legal_hold.cleared",
          after: { subjectRef: row.subjectRef, reason: reason.trim() },
        },
      };
    });
  }

  /**
   * The stored export artifact's own deliverable read (the operator
   * hands the subject their data — the artifact renders VERBATIM from
   * the request row; never a rebuild, never a fabrication).
   */
  async getExportArtifact(
    tenantId: string,
    id: string,
  ): Promise<Record<string, unknown>> {
    return withTenant(tenantId, async () => {
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new DsrNotFoundError(id);
      }
      if (row.exportArtifact === null) {
        throw new DsrExportNotAvailableError();
      }
      return row.exportArtifact;
    });
  }

  // -- the internals ------------------------------------------------------

  /**
   * The common transition shape: load → validate → write → audit →
   * reload (one UoW — the transition and its audit land atomically).
   */
  private async transition(
    actorId: string,
    tenantId: string,
    id: string,
    decide: (
      row: store.DsrRow,
    ) => Promise<{
      readonly patch: Partial<store.UpdateDsrInput>;
      readonly audit: { readonly action: string; readonly after: Record<string, unknown> };
    }>,
  ): Promise<store.DsrRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new DsrNotFoundError(id);
      }
      const decision = await decide(row);
      await store.updateRequest(id, { ...decision.patch, updatedBy: actorId });
      await this.audit.record({
        action: decision.audit.action,
        entityType: "data_subject_request",
        entityId: id,
        actorId,
        before: { status: row.status, legalHold: row.legalHold },
        after: decision.audit.after,
      });
      const final = await store.findRequestById(id);
      if (final === undefined) {
        throw new DsrNotFoundError(id);
      }
      return final;
    });
  }

  /** The subject-resolution floor (A7 parity: unknown == foreign). */
  private async requireSubject(
    subjectType: CreateDsrInput["subjectType"],
    subjectRef: string,
  ): Promise<void> {
    if (
      subjectType !== "PARTNER_CONTACT" &&
      subjectType !== "EMPLOYEE" &&
      subjectType !== "USER"
    ) {
      throw new DsrSubjectTypeInvalidError(String(subjectType));
    }
    if (!UUID_SHAPE.test(subjectRef)) {
      throw new DsrSubjectNotFoundError(subjectType, subjectRef);
    }
    if (subjectType === "PARTNER_CONTACT") {
      const subject = await store.findPartnerContact(subjectRef);
      if (subject === undefined) {
        throw new DsrSubjectNotFoundError(subjectType, subjectRef);
      }
    } else if (subjectType === "EMPLOYEE") {
      const subject = await store.findEmployee(subjectRef);
      if (subject === undefined) {
        throw new DsrSubjectNotFoundError(subjectType, subjectRef);
      }
    } else {
      const subject = await store.findTenantUser(subjectRef);
      if (subject === undefined) {
        throw new DsrSubjectNotFoundError(subjectType, subjectRef);
      }
    }
  }

  /**
   * THE EXPORT ARTIFACT (D-11 — the honest export): the subject's
   * canonical rows read through the owning modules' own tables, money
   * as wire strings, the credential columns NEVER rendered.
   */
  private async buildExportArtifact(row: store.DsrRow): Promise<Record<string, unknown>> {
    const generatedAt = new Date().toISOString();
    if (row.subjectType === "USER") {
      const subject = await store.findTenantUser(row.subjectRef);
      if (subject === undefined) {
        return { subjectType: row.subjectType, generatedAt, subjectRowAbsent: true };
      }
      const own = await store.exportUserSubject(row.subjectRef);
      return {
        subjectType: row.subjectType,
        generatedAt,
        profile: subject,
        membership: own.membership,
        sessions: own.sessions,
        passkeys: own.passkeys,
        auditTrail: own.auditTrail,
      };
    }
    if (row.subjectType === "EMPLOYEE") {
      const subject = await store.findEmployee(row.subjectRef);
      if (subject === undefined) {
        return { subjectType: row.subjectType, generatedAt, subjectRowAbsent: true };
      }
      const lines = await store.exportEmployeeLines(row.subjectRef);
      const trail = await store.exportEmployeeTrail(row.subjectRef);
      return {
        subjectType: row.subjectType,
        generatedAt,
        employee: subject,
        payrollLines: lines,
        auditTrail: trail,
      };
    }
    const subject = await store.findPartnerContact(row.subjectRef);
    if (subject === undefined) {
      return { subjectType: row.subjectType, generatedAt, subjectRowAbsent: true };
    }
    const partner = await store.exportPartnerOfContact(subject.partnerId);
    return {
      subjectType: row.subjectType,
      generatedAt,
      contact: subject,
      partner,
    };
  }

  /**
   * THE ANONYMIZATION (INV-042's own letter): the row SURVIVES, the PII
   * columns scrub (hashed placeholders), the evidence records the
   * scrubbed set + the kept journal-bearing set + the erasedAt stamp.
   */
  private async anonymizeSubject(
    row: store.DsrRow,
  ): Promise<
    Record<string, unknown> & {
      readonly subjectType: string;
      readonly subjectRef: string;
      readonly erasedAt: string;
      readonly scrubbedColumns: readonly string[];
      readonly subjectRowAbsent?: boolean;
    }
  > {
    const erasedAt = new Date().toISOString();
    if (row.subjectType === "PARTNER_CONTACT") {
      const subject = await store.findPartnerContact(row.subjectRef);
      if (subject === undefined) {
        return {
          subjectType: row.subjectType,
          subjectRef: row.subjectRef,
          erasedAt,
          scrubbedColumns: [],
          subjectRowAbsent: true,
        };
      }
      await store.anonymizePartnerContact(
        row.subjectRef,
        erasedNamePlaceholder(row.subjectRef),
      );
      return {
        subjectType: row.subjectType,
        subjectRef: row.subjectRef,
        erasedAt,
        scrubbedColumns: ["name", "email", "phone", "role"],
        keptColumns: ["partner_id", "is_primary"],
        rowsSurvive: true,
      };
    }
    if (row.subjectType === "EMPLOYEE") {
      const subject = await store.findEmployee(row.subjectRef);
      if (subject === undefined) {
        return {
          subjectType: row.subjectType,
          subjectRef: row.subjectRef,
          erasedAt,
          scrubbedColumns: [],
          subjectRowAbsent: true,
        };
      }
      await store.anonymizeEmployee(row.subjectRef, erasedNamePlaceholder(row.subjectRef));
      return {
        subjectType: row.subjectType,
        subjectRef: row.subjectRef,
        erasedAt,
        scrubbedColumns: [
          "name",
          "name_ar",
          "national_id",
          "bank_name",
          "bank_iban",
          "bank_account",
          "note",
          "note_ar",
        ],
        keptColumns: [
          "code",
          "hire_date",
          "contract_type",
          "basic_salary",
          "status",
          "eos_settled_amount",
        ],
        rowsSurvive: true,
        inv042:
          "the postings + the balances survive (the payroll lines stay verbatim — only the PII scrubs)",
      };
    }
    const subject = await store.findTenantUser(row.subjectRef);
    if (subject === undefined) {
      return {
        subjectType: row.subjectType,
        subjectRef: row.subjectRef,
        erasedAt,
        scrubbedColumns: [],
        subjectRowAbsent: true,
      };
    }
    const counts = await store.anonymizeUser({
      id: row.subjectRef,
      placeholderEmail: erasedEmailPlaceholder(row.subjectRef),
      placeholderName: erasedNamePlaceholder(row.subjectRef),
      passwordMarker: `!erased-${hashedPlaceholder(row.subjectRef, "password")}`,
      mfaSecretMarker: `!erased-${hashedPlaceholder(row.subjectRef, "mfa")}`,
    });
    return {
      subjectType: row.subjectType,
      subjectRef: row.subjectRef,
      erasedAt,
      scrubbedColumns: ["email", "full_name", "phone", "password_hash"],
      keptColumns: ["id"],
      rowsSurvive: true,
      sessionsRevoked: counts.sessionsRevoked,
      passkeysDeactivated: counts.passkeysDeactivated,
      mfaFactorsCleared: counts.mfaFactorsCleared,
      inv042:
        "the id survives (the memberships + the ledger's actor references stay valid); the account never authenticates again",
    };
  }
}
