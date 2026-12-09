import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-145 — T-13, CR-28/UX-19+PP-28, dated 2026-12-09)
 * signature domain errors. Codes are stable API contracts (ERROR_MODEL
 * §4) — the HTTP layer maps each to its status; A7-sensitive not-founds
 * render identically for unknown-vs-foreign ids (no existence
 * disclosure). The family follows the D-17 settled reading: the
 * audit-grade e-signature law — the document hash anchor, the append-
 * only evidence ledger, the re-verification at EVERY event, and the
 * visible invalidation on drift.
 *
 * THE HONEST WORDING (the phase doc §7's own overstatement mitigation,
 * binding): this is AUDIT-GRADE e-signature — hash + evidence trail is
 * the deliverable — NEVER a licensed trust-service signature. The
 * wording carries to the UI, GOVERNANCE.md, and the completion report.
 *
 * This module NEVER posts (ledger-free by design — the register anchors
 * document hashes and records evidence, it never journals; the red line
 * §6.3).
 */

export class SignatureRequestNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("SIGNATURE_REQUEST_NOT_FOUND", `signature request ${id} does not exist in this tenant`);
  }
}

/**
 * THE SIGNER XOR FLOOR (exactly one signer axis — the 0185 CHECK's
 * service face): a request carries EXACTLY ONE signer — a platform
 * user OR a partner contact, never both, never neither.
 */
export class SignatureSignerAxisError extends DomainError {
  constructor(detail: string) {
    super(
      "SIGNATURE_SIGNER_AXIS_INVALID",
      `the signer axis is invalid: ${detail} (exactly one signer — a platform user OR a partner contact, never both, never neither)`,
      { detail },
    );
  }
}

/** The signer's own resolution (A7 parity — unknown and foreign ids
 * render the same typed refusal). */
export class SignatureSignerNotFoundError extends DomainError {
  constructor(signerType: string) {
    super(
      "SIGNATURE_SIGNER_NOT_FOUND",
      `the ${signerType} signer does not resolve as an active signer in this tenant`,
      { signerType },
    );
  }
}

/** The document hash floor (the SHA-256 hex anchor — 64 lowercase hex
 * characters, the 0185 CHECK's service face). */
export class SignatureHashInvalidError extends DomainError {
  constructor(hash: string) {
    super(
      "SIGNATURE_HASH_INVALID",
      `the document hash must be a 64-character lowercase hex SHA-256 anchor (got ${hash.slice(0, 12)}…)`,
      { hash },
    );
  }
}

/** The document axis floor (DOCUMENT | REPORT_SNAPSHOT). */
export class SignatureDocTypeInvalidError extends DomainError {
  constructor(docType: string) {
    super(
      "SIGNATURE_DOC_TYPE_INVALID",
      `the signature document type ${docType} is not in the closed catalog (DOCUMENT | REPORT_SNAPSHOT)`,
      { docType },
    );
  }
}

/**
 * THE STATUS LADDER: SENT → VIEWED → SIGNED | DECLINED (the terminal
 * family: EXPIRED | INVALIDATED the register's own honest ends) — every
 * illegal move refuses typed with the readable ladder.
 */
export class SignatureStatusTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "SIGNATURE_STATUS_TRANSITION_INVALID",
      `the signature request status ${from} cannot move to ${to} (the ladder: SENT → VIEWED → SIGNED | DECLINED; the terminals EXPIRED | INVALIDATED are the register's own acts)`,
      { from, to },
    );
  }
}

/**
 * THE EXPIRY REFUSAL: a request past its own expiry window refuses the
 * signer's hop typed — the EXPIRED terminal is recorded (the honest
 * end, never a silent pass).
 */
export class SignatureExpiredError extends DomainError {
  constructor(requestNo: string) {
    super(
      "SIGNATURE_EXPIRED",
      `the signature request ${requestNo} is past its expiry window — the request is expired (the honest terminal, recorded)`,
      { requestNo },
    );
  }
}

/**
 * THE VISIBLE INVALIDATION (D-17's own carrier — the honest banner,
 * never a silent pass): the document changed after the request — the
 * stored hash no longer matches; the request moves to INVALIDATED, the
 * INVALIDATED evidence event records the drift (hash_verified false),
 * and the typed refusal renders with the honest wording. A later
 * signature attempt NEVER lands on a drifted document.
 */
export class SignatureHashDriftError extends DomainError {
  constructor(requestNo: string) {
    super(
      "SIGNATURE_HASH_DRIFT",
      `the document changed after the signature request ${requestNo} was sent — the stored hash no longer matches, the request is INVALIDATED visibly (the honest banner, never a silent pass)`,
      { requestNo },
    );
  }
}
