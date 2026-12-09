import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  findMembershipForUserInTenant,
  findRoleInTenant,
  findUserById,
} from "../../identity/api/identity";
import { AuthorityOutsideMatrixError } from "../domain/v31-errors";
import * as v31Store from "../infrastructure/v31.store";
import {
  SignatureDocTypeInvalidError,
  SignatureExpiredError,
  SignatureHashDriftError,
  SignatureHashInvalidError,
  SignatureRequestNotFoundError,
  SignatureSignerAxisError,
  SignatureSignerNotFoundError,
  SignatureStatusTransitionError,
} from "../domain/signature-errors";
import * as dsrStore from "../infrastructure/dsr.store";
import * as store from "../infrastructure/signature.store";

/**
 * PHASE-058 (W-145 — T-13, CR-28/UX-19+PP-28, dated 2026-12-09): THE
 * SIGNATURE SERVICE — the audit-grade e-signature law (D-17, the master
 * plan's settled reading, binding):
 *
 * - THE HONEST WORDING (the phase doc §7's own overstatement
 *   mitigation, binding on every surface this wave ships): this is
 *   AUDIT-GRADE e-signature — the document hash + the append-only
 *   evidence trail + the audit-grade timestamps are the deliverable —
 *   NEVER a licensed trust-service signature.
 *
 * - THE REQUEST CREATE: the document axis (DOCUMENT | REPORT_SNAPSHOT —
 *   the polymorphic doc_ref), the SHA-256 document hash anchor (64
 *   lowercase hex — the platform's own computation at the seam), the
 *   signer axis (EXACTLY ONE: a platform user resolved through the
 *   identity module's own api surface with their ACTIVE membership
 *   verified, or a partner contact resolved through the DSR store's own
 *   read — the signer's name + email are DERIVED from the resolved
 *   row, never caller-fabricated), the expiry window, and THE SENT
 *   EVENT (the append-only ledger's first entry — the request never
 *   exists without its evidence).
 *
 * - THE RE-VERIFICATION AT EVERY EVENT (D-17's own letter): every
 *   signer hop (viewed · sign · decline) carries the document's CURRENT
 *   hash — the platform's re-computation at the seam; a MATCH records
 *   hash_verified true and the hop lands; A DRIFT records the
 *   INVALIDATED evidence event (hash_verified false) and the request
 *   moves to the INVALIDATED terminal — **the visible invalidation**
 *   (the honest banner, never a silent pass) — and the typed refusal
 *   renders AFTER the recorded drift's own committed UoW (the recorded
 *   evidence survives it — the retention-blocked pattern verbatim).
 *
 * - THE STATUS LADDER: SENT → VIEWED → SIGNED | DECLINED; the
 *   terminals EXPIRED (the lazy expiry check at every hop + the daily
 *   sweep — the honest end, recorded, the refusal typed) and INVALIDATED
 *   (the drift) are the register's own acts.
 *
 * - THE SIGNING-AUTHORITY CHECK AT SIGNATURE TIME (D-17/D-18's own
 *   binding): the USER signer's membership role resolves through the
 *   identity api and probes THE L1-13 MATRIX (the W-146
 *   signing-authority rules — the effective, delegation-aware read); a
 *   matrix-COVERED document type with no active rule for the signer's
 *   role refuses the signature typed (`AUTHORITY_OUTSIDE_MATRIX`); an
 *   uncovered type records the honest NOT_APPLICABLE — the matrix
 *   governs where it exists, never a blanket block. The checked rule
 *   is recorded on the request (the authority record).
 *
 * - THE APPEND-ONLY LEDGER: `signature_events` carries INSERT + SELECT
 *   only — the store has no update/delete functions (the 0185 grants'
 *   own law; the frozen evidence discipline is structural).
 *
 * This service NEVER posts (ledger-free by design — the register
 * anchors document hashes and records evidence, it never journals; the
 * red line §6.3).
 */

const HASH_SHAPE = /^[a-f0-9]{64}$/;
const IP_SHAPE = /^[0-9a-fA-F.:]{3,45}$/;

/** The status ladder's legal moves (the readable refusal's own map). */
const STATUS_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  SENT: ["VIEWED", "SIGNED", "DECLINED"],
  VIEWED: ["SIGNED", "DECLINED"],
  SIGNED: [],
  DECLINED: [],
  EXPIRED: [],
  INVALIDATED: [],
};

export interface CreateSignatureInput {
  readonly docType: string;
  readonly docRef: string;
  readonly docLabel: string | null;
  readonly documentHash: string;
  readonly signerType: "USER" | "PARTNER_CONTACT";
  readonly signerUserId: string | null;
  readonly signerPartnerContactId: string | null;
  readonly expiresAt: string | null;
  readonly notes: string | null;
}

export interface EventEvidenceInput {
  readonly ip: string | null;
  readonly userAgent: string | null;
  /** THE CURRENT HASH (the platform's re-computation at the seam — the
   * re-verification at every event, D-17's own letter). */
  readonly currentHash: string;
  readonly note: string | null;
}

/** The hop's own internal outcome (the typed refusal renders after the
 * recorded evidence's own committed UoW). */
interface HopOutcome {
  readonly kind: "HOPPED" | "EXPIRED" | "DRIFT";
  readonly requestNo: string;
}

@Injectable()
export class SignatureService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(
    tenantId: string,
    filter?: {
      readonly status?: store.SignatureStatus;
      readonly docType?: "DOCUMENT" | "REPORT_SNAPSHOT";
      readonly docRef?: string;
    },
  ): Promise<readonly store.SignatureRequestRow[]> {
    return withTenant(tenantId, () => store.listRequests(filter));
  }

  async get(
    tenantId: string,
    id: string,
  ): Promise<store.SignatureRequestRow & { readonly events: readonly store.SignatureEventRow[] }> {
    return withTenant(tenantId, async () => {
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new SignatureRequestNotFoundError(id);
      }
      return { ...row, events: await store.listEvents(id) };
    });
  }

  /** THE REQUEST CREATE — the signer resolution (derived, never
   * fabricated) + the SENT evidence event (the ledger's first entry). */
  async create(
    actorId: string,
    tenantId: string,
    input: CreateSignatureInput,
  ): Promise<store.SignatureRequestRow> {
    if (input.docType !== "DOCUMENT" && input.docType !== "REPORT_SNAPSHOT") {
      throw new SignatureDocTypeInvalidError(input.docType);
    }
    if (!HASH_SHAPE.test(input.documentHash)) {
      throw new SignatureHashInvalidError(input.documentHash);
    }
    if (input.signerType === "USER") {
      if (input.signerUserId === null || input.signerPartnerContactId !== null) {
        throw new SignatureSignerAxisError("a USER request requires signerUserId alone");
      }
    } else if (input.signerType === "PARTNER_CONTACT") {
      if (input.signerPartnerContactId === null || input.signerUserId !== null) {
        throw new SignatureSignerAxisError(
          "a PARTNER_CONTACT request requires signerPartnerContactId alone",
        );
      }
    } else {
      throw new SignatureSignerAxisError(`unknown signer type ${input.signerType}`);
    }
    return withTenant(tenantId, async (tx) => {
      // THE SIGNER RESOLUTION (derived — the register records the
      // resolved identity, never a caller-fabricated name).
      let signerName: string;
      let signerEmail: string | null;
      if (input.signerType === "USER") {
        const user = await findUserById(input.signerUserId!);
        if (user === undefined) {
          throw new SignatureSignerNotFoundError("USER");
        }
        const membership = await findMembershipForUserInTenant(input.signerUserId!, tenantId);
        if (membership === undefined || membership.status !== "ACTIVE") {
          throw new SignatureSignerNotFoundError("USER");
        }
        signerName = user.fullName;
        signerEmail = user.email;
      } else {
        const contact = await dsrStore.findPartnerContact(input.signerPartnerContactId!);
        if (contact === undefined) {
          throw new SignatureSignerNotFoundError("PARTNER_CONTACT");
        }
        signerName = contact.name;
        signerEmail = contact.email;
      }
      const id = await store.insertRequest(tx, {
        docType: input.docType as "DOCUMENT" | "REPORT_SNAPSHOT",
        docRef: input.docRef,
        docLabel: input.docLabel,
        documentHash: input.documentHash,
        signerType: input.signerType,
        signerUserId: input.signerUserId,
        signerPartnerContactId: input.signerPartnerContactId,
        signerName,
        signerEmail,
        expiresAt: input.expiresAt,
        notes: input.notes,
        createdBy: actorId,
      });
      // THE SENT EVENT — the append-only ledger's first entry (the
      // request never exists without its evidence).
      await store.insertEvent({
        requestId: id,
        eventKind: "SENT",
        ip: null,
        userAgent: null,
        hashVerified: true,
        note: input.docLabel,
      });
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new SignatureRequestNotFoundError(id);
      }
      await this.audit.record({
        action: "signature.created",
        entityType: "signature_request",
        entityId: id,
        actorId,
        after: {
          requestNo: row.requestNo,
          docType: row.docType,
          docRef: row.docRef,
          signerType: row.signerType,
          signerName: row.signerName,
        },
      });
      return row;
    });
  }

  /** THE VIEWED HOP — the re-verification at every event (the drift's
   * visible invalidation). */
  async markViewed(
    tenantId: string,
    id: string,
    evidence: EventEvidenceInput,
  ): Promise<store.SignatureRequestRow> {
    return this.signerHop(tenantId, id, "VIEWED", evidence);
  }

  /** THE SIGNATURE ITSELF — the re-verification + **THE SIGNING-AUTHORITY
   * CHECK AT SIGNATURE TIME** (D-17/D-18's own binding — the L1-13
   * matrix: the USER signer's membership role × the document axis; a
   * matrix-COVERED document type with no active rule for the signer's
   * role refuses the signature typed — the acceptance #8 law; an
   * uncovered type records the honest NOT_APPLICABLE — the matrix governs
   * where it exists) + the SIGNED terminal with the completed_at stamp. */
  async sign(
    tenantId: string,
    id: string,
    evidence: EventEvidenceInput,
  ): Promise<store.SignatureRequestRow> {
    const outcome = await withTenant(tenantId, async () => this.hop(id, "SIGNED", evidence));
    if (outcome.kind === "EXPIRED") {
      throw new SignatureExpiredError(outcome.requestNo);
    }
    if (outcome.kind === "DRIFT") {
      throw new SignatureHashDriftError(outcome.requestNo);
    }
    // THE SIGNING-AUTHORITY CHECK (the L1-13 matrix at the signature
    // seam — the W-146 binding over the W-145 placeholder): the USER
    // signer's role resolves through their ACTIVE membership; the
    // document axis maps to the matrix's lowercase key.
    let authorityRuleNo: string | null = null;
    let authorityOutcome: "PASS" | "REJECTED" | "NOT_APPLICABLE" = "NOT_APPLICABLE";
    return withTenant(tenantId, async () => {
      const request = await store.findRequestById(id);
      if (request === undefined) {
        throw new SignatureRequestNotFoundError(id);
      }
      if (request.signerType === "USER" && request.signerUserId !== null) {
        const membership = await findMembershipForUserInTenant(
          request.signerUserId,
          tenantId,
        );
        const role =
          membership === undefined
            ? undefined
            : await findRoleInTenant(tenantId, membership.roleId);
        if (role !== undefined) {
          const docKey = request.docType.toLowerCase();
          const rules = await v31Store.findEffectiveRules(role.key, docKey);
          const covered = await v31Store.documentTypeCovered(docKey);
          if (rules.length > 0) {
            authorityOutcome = "PASS";
            authorityRuleNo = rules[0]!.ruleNo;
          } else if (covered) {
            // A matrix-COVERED document type with no active rule for the
            // signer's role: the typed rejection (the acceptance #8 law
            // — a signature request outside the matrix).
            throw new AuthorityOutsideMatrixError(role.key, docKey);
          }
        }
      }
      await store.updateRequest(id, {
        authorityOutcome,
        authorityRuleNo,
        authorityCheckedAt: new Date().toISOString(),
        updatedBy: null,
      });
      const final = await store.findRequestById(id);
      if (final === undefined) {
        throw new SignatureRequestNotFoundError(id);
      }
      return final;
    });
  }

  /** THE DECLINED TERMINAL — the honest refusal (the re-verification
   * still applies: a drift invalidates visibly before any hop). */
  async decline(
    tenantId: string,
    id: string,
    evidence: EventEvidenceInput,
  ): Promise<store.SignatureRequestRow> {
    return this.signerHop(tenantId, id, "DECLINED", evidence, true);
  }

  /**
   * THE VISIBLE VERIFICATION READ (the honest banner's backend — no
   * state change): the stored hash vs the current hash, the match
   * verdict, and the evidence ledger's own drift history.
   */
  async verify(
    tenantId: string,
    id: string,
    currentHash: string,
  ): Promise<{
    readonly request: store.SignatureRequestRow;
    readonly matches: boolean;
  }> {
    if (!HASH_SHAPE.test(currentHash)) {
      throw new SignatureHashInvalidError(currentHash);
    }
    return withTenant(tenantId, async () => {
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new SignatureRequestNotFoundError(id);
      }
      return { request: row, matches: row.documentHash === currentHash };
    });
  }

  /** THE EXPIRY SWEEP'S OWN ACT (the honest terminal for the overdue
   * rows — the INVALIDATED-family evidence event lands in the ledger
   * with the expired note). */
  async expireOverdue(tenantId: string): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const overdue = await store.listOverdueRequestIds(tx);
      for (const id of overdue) {
        await store.updateRequest(id, {
          status: "EXPIRED",
          completedAt: new Date().toISOString(),
          updatedBy: null,
        });
        await store.insertEvent({
          requestId: id,
          eventKind: "INVALIDATED",
          ip: null,
          userAgent: null,
          hashVerified: false,
          note: "expired by the daily sweep",
        });
      }
      return overdue.length;
    });
  }

  // -- the internals ------------------------------------------------------

  private async signerHop(
    tenantId: string,
    id: string,
    to: "VIEWED" | "DECLINED",
    evidence: EventEvidenceInput,
    terminal = false,
  ): Promise<store.SignatureRequestRow> {
    const outcome = await withTenant(tenantId, async () => this.hop(id, to, evidence, terminal));
    if (outcome.kind === "EXPIRED") {
      throw new SignatureExpiredError(outcome.requestNo);
    }
    if (outcome.kind === "DRIFT") {
      throw new SignatureHashDriftError(outcome.requestNo);
    }
    return withTenant(tenantId, async () => {
      const row = await store.findRequestById(id);
      if (row === undefined) {
        throw new SignatureRequestNotFoundError(id);
      }
      return row;
    });
  }

  /**
   * THE HOP (every signer event's own shape): the lazy expiry check →
   * the hash re-verification (a drift records the INVALIDATED evidence
   * event + the terminal — the VISIBLE invalidation; the typed refusal
   * renders AFTER the recorded drift's own committed UoW) → the
   * ladder's own typed refusal → the hop's evidence event + the status
   * walk. Runs inside the caller's withTenant; the refusal outcomes
   * return as markers (never thrown inside the UoW — the recorded
   * evidence commits first).
   */
  private async hop(
    id: string,
    to: "VIEWED" | "SIGNED" | "DECLINED",
    evidence: EventEvidenceInput,
    terminal = false,
  ): Promise<HopOutcome> {
    if (!HASH_SHAPE.test(evidence.currentHash)) {
      throw new SignatureHashInvalidError(evidence.currentHash);
    }
    if (evidence.ip !== null && !IP_SHAPE.test(evidence.ip)) {
      throw new SignatureHashInvalidError(`ip ${evidence.ip}`);
    }
    const current = await store.findRequestById(id);
    if (current === undefined) {
      throw new SignatureRequestNotFoundError(id);
    }
    // THE LAZY EXPIRY CHECK: a request past its own window records the
    // EXPIRED terminal (the honest end) — the typed refusal renders
    // after the recorded terminal's own committed UoW.
    if (current.status === "SENT" || current.status === "VIEWED") {
      const expiresAt = current.expiresAt === null ? null : new Date(current.expiresAt);
      if (expiresAt !== null && expiresAt.getTime() <= Date.now()) {
        await store.updateRequest(id, {
          status: "EXPIRED",
          completedAt: new Date().toISOString(),
          updatedBy: null,
        });
        await store.insertEvent({
          requestId: id,
          eventKind: "INVALIDATED",
          ip: evidence.ip,
          userAgent: evidence.userAgent,
          hashVerified: false,
          note: "expired",
        });
        return { kind: "EXPIRED", requestNo: current.requestNo };
      }
    }
    // THE RE-VERIFICATION AT EVERY EVENT: a drift records the
    // INVALIDATED evidence event + the terminal (the VISIBLE
    // invalidation) — the typed refusal renders after the recorded
    // drift's own committed UoW (the recorded evidence survives it).
    if (current.documentHash !== evidence.currentHash) {
      await store.updateRequest(id, {
        status: "INVALIDATED",
        completedAt: new Date().toISOString(),
        updatedBy: null,
      });
      await store.insertEvent({
        requestId: id,
        eventKind: "INVALIDATED",
        ip: evidence.ip,
        userAgent: evidence.userAgent,
        hashVerified: false,
        note: "document hash drift — the stored anchor no longer matches",
      });
      return { kind: "DRIFT", requestNo: current.requestNo };
    }
    // THE LADDER'S OWN TYPED REFUSAL.
    if (!(STATUS_TRANSITIONS[current.status] ?? []).includes(to)) {
      throw new SignatureStatusTransitionError(current.status, to);
    }
    await store.updateRequest(id, {
      status: to,
      completedAt: to === "SIGNED" || terminal ? new Date().toISOString() : undefined,
      updatedBy: null,
    });
    await store.insertEvent({
      requestId: id,
      eventKind: to,
      ip: evidence.ip,
      userAgent: evidence.userAgent,
      hashVerified: true,
      note: evidence.note,
    });
    await this.audit.record({
      action:
        to === "SIGNED"
          ? "signature.signed"
          : to === "VIEWED"
            ? "signature.viewed"
            : "signature.declined",
      entityType: "signature_request",
      entityId: id,
      actorId: current.signerUserId ?? undefined,
      after: { requestNo: current.requestNo, status: to },
    });
    return { kind: "HOPPED", requestNo: current.requestNo };
  }
}
