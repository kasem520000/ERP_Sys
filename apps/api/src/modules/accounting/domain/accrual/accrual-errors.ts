import { DomainError } from "@erp/domain-core";

/**
 * PHASE-068 (W-324 — T-06, CR-44): the accrual auto-reversal engine's
 * typed error taxonomy (the allocation-errors + posting-errors
 * conventions: the codes are STABLE CONTRACTS, ERROR_MODEL §4 — code is
 * the enum, message is bilingual display-only, details
 * machine-readable). **THE PAIR LAW (BR-119/D-06)** is the family's own
 * spine: the accrue-at-close/reverse-first-day-next-period pair posts
 * each leg EXACTLY ONCE, the reversal NEVER without its posted accrual
 * — every refusal below names its own law.
 */

/** The authoring floors: a malformed accrual-template payload (422). */
export class AccrualTemplateInputInvalidError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "ACCRUAL_TEMPLATE_INPUT_INVALID",
      `The accrual template input is invalid: ${detail} / إدخال قالب الاستحقاق غير صالح`,
      details ?? { detail },
    );
  }
}

/** The honest not-found (A7 parity — unknown and foreign ids render
 * identically under RLS; 404). */
export class AccrualTemplateNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "ACCRUAL_TEMPLATE_NOT_FOUND",
      `No accrual template ${id} exists in this tenant (unknown and foreign ids are indistinguishable) / لا يوجد قالب استحقاق بهذا المعرف`,
      { id },
    );
  }
}

/** The register's status ladder guard (the standing ACTIVE/PAUSED
 * vocabulary — the close-run scans ACTIVE templates; 409). */
export class AccrualTemplateStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "ACCRUAL_TEMPLATE_STATUS_INVALID",
      `A ${from} accrual template cannot move to ${to} (the close-run scans ACTIVE templates — pause stops FUTURE accruals, never the standing pair discipline) / حالة قالب الاستحقاق لا تسمح بهذا الإجراء`,
      { from, to },
    );
  }
}

/** **THE BR-119 ACCRUAL-LEG EXACTLY-ONCE REPLAY REJECTION (D-06)** — the
 * (template, period) pair generates its accrual DRAFT exactly once: a
 * replayed close run over an already-generated period is the typed
 * rejection naming the standing draft — never a second accrual (409). */
export class AccrualPeriodAlreadyGeneratedError extends DomainError {
  constructor(details: {
    templateId: string;
    periodKey: string;
    draftId: string | null;
  }) {
    super(
      "ACCRUAL_PERIOD_ALREADY_GENERATED",
      `The accrual for period ${details.periodKey} of template ${details.templateId} is already generated${details.draftId === null ? " (a concurrent run holds the period)" : ` (draft ${details.draftId})`} — the (template, period) pair accrues exactly once (BR-119; a correction is a reversal movement, never a re-generation) / استحقاق الفترة مولّد بالفعل: يُولَّد مرة واحدة فقط`,
      details,
    );
  }
}

/** **THE BR-119 REVERSAL-LEG EXACTLY-ONCE REPLAY REJECTION (D-06)** —
 * the reversal posts exactly once paired with its accrual: the
 * replayed reversal run is the typed rejection naming the standing
 * reversal journal — never a second reversal leg (409). */
export class AccrualReversalAlreadyPostedError extends DomainError {
  constructor(details: {
    templateId: string;
    periodKey: string;
    journalId: string;
  }) {
    super(
      "ACCRUAL_REVERSAL_ALREADY_POSTED",
      `The reversal of the period ${details.periodKey} accrual of template ${details.templateId} is already posted (journal ${details.journalId}) — the reversal leg posts exactly once paired with its accrual (BR-119) / القيد العكسي مرحّل بالفعل: يُرحَّل مرة واحدة فقط`,
      details,
    );
  }
}

/** **THE BR-119 ORPHAN-REVERSAL REJECTION (D-06)** — the reversal NEVER
 * posts without its accrual: a reversal run over an accrual draft that
 * has not yet ridden the approval path to POSTED is the typed rejection
 * naming the draft and its standing status (409). */
export class AccrualReversalOrphanedError extends DomainError {
  constructor(details: {
    templateId: string;
    periodKey: string;
    draftId: string;
    draftStatus: string;
  }) {
    super(
      "ACCRUAL_REVERSAL_ORPHANED",
      `The period ${details.periodKey} accrual of template ${details.templateId} is still ${details.draftStatus} (draft ${details.draftId}) — the reversal NEVER posts without its posted accrual (BR-119: the draft must ride the standing approval path to POSTED first) / القيد العكسي لا يُرحَّل قبل ترحيل الاستحقاق نفسه`,
      details,
    );
  }
}
