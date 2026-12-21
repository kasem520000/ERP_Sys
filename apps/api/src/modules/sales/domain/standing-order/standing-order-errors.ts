import { DomainError } from "@erp/domain-core";

/**
 * PHASE-068 (W-326 — T-08, CR-44): the customer standing-order register's
 * typed error taxonomy — **the supplier-side `blanket_orders` family's own
 * mirror** (the fences §8 law: the release discipline MIRRORED, never
 * re-invented; the sourcing-errors convention carried: the codes are
 * STABLE CONTRACTS, ERROR_MODEL §4 — code is the enum, message is
 * bilingual display-only, details machine-readable). The register's
 * spine is **THE RELEASE DISCIPLINE**: the max-commitment cap with the
 * over-release the TYPED rejection carrying the remaining headroom —
 * never a silent truncation, never a silent cap.
 */

/** The authoring + act floors: a malformed standing-order payload or
 * release request (422). */
export class StandingOrderInputInvalidError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "STANDING_ORDER_INPUT_INVALID",
      `The standing order input is invalid: ${detail} / إدخال الأمر الدائم غير الصالح`,
      details ?? { detail },
    );
  }
}

/** The honest not-found (A7 parity — unknown and foreign ids render
 * identically under RLS, no existence oracle; 404). */
export class StandingOrderNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "STANDING_ORDER_NOT_FOUND",
      `No standing order ${id} exists in this tenant (unknown and foreign ids are indistinguishable) / لا يوجد أمر دائم بهذا المعرف في هذا المستأجر`,
      { id },
    );
  }
}

/** The register's status ladder guard (the standing DRAFT/ACTIVE/PAUSED/
 * CLOSED/RETIRED vocabulary — migration 0268 §3's own CHECK band; the
 * sweep scans ACTIVE; the terminals are UPDATEs, never deletes, D-03;
 * 409). */
export class StandingOrderStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "STANDING_ORDER_STATUS_INVALID",
      `A ${from} standing order cannot move to ${to} (the ladder: DRAFT → ACTIVE ⇄ PAUSED → CLOSED/RETIRED — the sweep scans ACTIVE orders; pause stops FUTURE releases, never the released commitment) / حالة الأمر الدائم لا تسمح بهذا الانتقال`,
      { from, to },
    );
  }
}

/** The validity-window expiry guard (the `BlanketExpiredError` mirror —
 * releases land only within the standing order's own window; the
 * expired order never generates; 409). */
export class StandingOrderWindowExpiredError extends DomainError {
  constructor(details: { standingOrderId: string; standingNo: string; validTo: string }) {
    super(
      "STANDING_ORDER_WINDOW_EXPIRED",
      `standing order ${details.standingNo} closed its validity window on ${details.validTo} — no further releases / انتهت صلاحية الأمر الدائم ${details.standingNo} بتاريخ ${details.validTo} — لا مزيد من الإفراجات`,
      details,
    );
  }
}

/** **THE OVER-RELEASE REJECTION** (the `BlanketOverReleaseError` mirror
 * — the blanket precedent's own message shape with the remaining
 * headroom): released + requested > max — the cap never silently
 * truncates an order, the typed refusal names the arithmetic and the
 * headroom; 409. */
export class StandingOrderOverReleaseError extends DomainError {
  constructor(details: {
    standingOrderId: string;
    standingNo: string;
    requested: string;
    releasedAmount: string;
    remaining: string;
    maxCommitment: string;
  }) {
    super(
      "STANDING_ORDER_OVER_RELEASE",
      `release of ${details.requested} exceeds the remaining commitment of standing order ${details.standingNo}: released ${details.releasedAmount} + requested > max ${details.maxCommitment} (remaining ${details.remaining}) / يتجاوز الإفراج بمبلغ ${details.requested} السقف المتبقي للأمر الدائم ${details.standingNo}: المتبقي ${details.remaining} من سقف ${details.maxCommitment}`,
      details,
    );
  }
}
