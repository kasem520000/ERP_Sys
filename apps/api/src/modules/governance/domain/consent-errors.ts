import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-141 — T-09, CR-28/G-02, dated 2026-12-09) consent domain
 * errors. Codes are stable API contracts (ERROR_MODEL §4) — the HTTP
 * layer maps each to its status; A7-sensitive not-founds render
 * identically for unknown-vs-foreign ids (no existence disclosure). The
 * family follows the D-12 settled reading: the marketing-consent register
 * per partner contact (the purpose × channel matrix, the granted/
 * withdrawn timestamps, the evidence source) + the 041 suppression hook
 * (the ADDITIVE filter class of the W-121 channel-declaration law: a send
 * fires only when BOTH the consent matrix enables it AND the existing
 * declarations hold — absent consent rows NEVER widen an existing
 * behavior).
 *
 * This module NEVER posts (ledger-free by design — the consent register
 * gates and records marketing permissions, it never journals; the red
 * line §6.3).
 */

export class ConsentNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("CONSENT_NOT_FOUND", `consent record ${id} does not exist in this tenant`);
  }
}

/**
 * The grant's contact floor: the partner contact must resolve in THIS
 * tenant (A7 parity — a foreign tenant's contact never resolves; the
 * register never becomes a cross-tenant probe).
 */
export class ConsentContactNotFoundError extends DomainError {
  constructor(contactId: string) {
    super(
      "CONSENT_CONTACT_NOT_FOUND",
      `the partner contact ${contactId} does not exist in this tenant`,
    );
  }
}

/** The purpose shape floor (the DB CHECK's own service-side face — the
 * lowercase snake_case vocabulary, 2..64). */
export class ConsentPurposeInvalidError extends DomainError {
  constructor(purpose: string) {
    super(
      "CONSENT_PURPOSE_INVALID",
      `the consent purpose ${purpose} is not a valid purpose key (lowercase snake_case, 2..64 chars — e.g. marketing)`,
      { purpose },
    );
  }
}

/** The closed channel axis (EMAIL | WHATSAPP | SMS — the 041 channel
 * set, the DB CHECK's own service-side face). */
export class ConsentChannelInvalidError extends DomainError {
  constructor(channel: string) {
    super(
      "CONSENT_CHANNEL_INVALID",
      `the consent channel ${channel} is not one of EMAIL | WHATSAPP | SMS`,
      { channel },
    );
  }
}

/**
 * The evidence floor (the GDPR's own demonstrability law): a grant lands
 * ONLY with its recorded evidence source — consent must be demonstrable
 * ("demonstrably informed consent", GDPR Art. 7(1)); an unevidenced
 * grant is never shipped.
 */
export class ConsentEvidenceRequiredError extends DomainError {
  constructor() {
    super(
      "CONSENT_EVIDENCE_REQUIRED",
      "the grant requires its recorded evidence source (where and how the consent was obtained — the GDPR demonstrability law)",
    );
  }
}

/**
 * The suppression hook's typed refusal at the outbox seam (D-12 — the
 * ADDITIVE filter class): a send whose declared purpose is WITHDRAWN for
 * the resolved contact + channel refuses typed — never a silent drop (the
 * caller reports the suppression; the ledger never fabricates a send).
 */
export class ConsentWithdrawnError extends DomainError {
  constructor(channel: string, purpose: string) {
    super(
      "CONSENT_WITHDRAWN",
      `the ${purpose} consent for this contact on the ${channel} channel is withdrawn — the send is suppressed`,
      { channel, purpose },
    );
  }
}
