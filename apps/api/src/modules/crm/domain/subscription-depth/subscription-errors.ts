import { DomainError } from "@erp/domain-core";

/**
 * PHASE-068 (W-327 — T-09, CR-44): the subscription-depth family's
 * typed error taxonomy (the W-325/W-326 convention carried: the codes
 * are STABLE CONTRACTS, ERROR_MODEL §4 — code is the enum, message is
 * bilingual display-only, details machine-readable).
 *
 * THE FAMILY'S OWN LAW (D-07/BR-120): an unrated usage event is NEVER
 * an error — it QUEUES (the unrated queue board surfaces it with its
 * reason); the typed refusals here are the authoring floors (422), the
 * A7 not-founds (404) and the contract-state conflicts (409).
 */

/** The usage-ingestion + escalation + repricing input floors (422). */
export class SubscriptionInputInvalidError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "SUBSCRIPTION_INPUT_INVALID",
      `The subscription-depth input is invalid: ${detail} / إدخال الاشتراك غير الصالح`,
      details ?? { detail },
    );
  }
}

/** The usage event's honest not-found (A7 parity — unknown and foreign
 * ids render identically under RLS, no existence oracle; 404). */
export class UsageEventNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "USAGE_EVENT_NOT_FOUND",
      `No usage event ${id} exists in this tenant (unknown and foreign ids are indistinguishable) / لا يوجد حدث استخدام بهذا المعرف في هذا المستأجر`,
      { id },
    );
  }
}

/** The escalation/clause contract-state guard (the escalation amends a
 * LIVE subscription — an ACTIVE contract; a DRAFT's prices are freely
 * editable through the shipped update path, a terminal contract never
 * escalates; 409). */
export class EscalationContractStateError extends DomainError {
  constructor(details: { contractId: string; status: string }) {
    super(
      "ESCALATION_CONTRACT_STATE_INVALID",
      `contract ${details.contractId} is ${details.status} — escalation clauses attach to ACTIVE contracts only (a DRAFT's prices edit through the shipped update path; the posted tail is untouchable history) / حالة العقد لا تسمح بإضافة بند التصاعد`,
      details,
    );
  }
}

/** **THE RENEWAL-REPRICING REFUSAL** (the reprice flag on the RENEWED
 * copy flow): the request asks for the escalation ladder on a contract
 * that carries NO clause — the copy would silently reprice from thin
 * air; the typed refusal names the contract and asks for the clause
 * first (never a guessed factor; 422). */
export class RenewalRepricingUnavailableError extends DomainError {
  constructor(details: { contractId: string; contractNo: string | null }) {
    super(
      "RENEWAL_REPRICING_UNAVAILABLE",
      `contract ${details.contractNo ?? details.contractId} carries no escalation clause — author the clause (FIXED_STEP or INDEXED) before renewing with repricing, or renew without it / لا يوجد بند تصعيد على العقد — أضف البند قبل تجديد مع إعادة التسعير`,
      details,
    );
  }
}
