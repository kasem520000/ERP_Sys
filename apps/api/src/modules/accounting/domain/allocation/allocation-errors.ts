import { DomainError } from "@erp/domain-core";

/**
 * PHASE-068 (W-320 — T-02, CR-44): the allocation-schedule engine's typed
 * error taxonomy (the posting-errors + the 067 ifrs-errors conventions:
 * the codes are STABLE CONTRACTS, ERROR_MODEL §4 — code is the enum,
 * message is bilingual display-only, details machine-readable). The
 * engine is the D-14 066/067 schedule interface's WRITER side — every
 * refusal names its own law (BR-117 the exactly-once replay, BR-118 the
 * future-only amendment, the completeness law Σ grid = amount).
 */

/** The authoring floors: a malformed schedule payload (422). */
export class ScheduleInputInvalidError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "SCHEDULE_INPUT_INVALID",
      `The allocation schedule input is invalid: ${detail} / إدخال جدول التوزيع غير صالح`,
      details ?? { detail },
    );
  }
}

/** The honest not-found (A7 parity — unknown and foreign ids render
 * identically under RLS; 404). */
export class ScheduleNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "SCHEDULE_NOT_FOUND",
      `No allocation schedule ${id} exists in this tenant (unknown and foreign ids are indistinguishable) / لا يوجد جدول توزيع بهذا المعرف`,
      { id },
    );
  }
}

/** The register's own uq (tenant, code) conflict (409). */
export class ScheduleCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "SCHEDULE_CODE_CONFLICT",
      `An allocation schedule with code ${code} already exists in this tenant (one register row per code — the amendment path, never a second register) / يوجد جدول توزيع بهذا الرمز`,
      { code },
    );
  }
}

/** The register's status ladder guard (DRAFT → ACTIVE → COMPLETED |
 * RETIRED; the terminals never re-enter — RETIRED is an UPDATE never a
 * delete, D-03; 409). */
export class ScheduleStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "SCHEDULE_STATUS_INVALID",
      `A ${from} allocation schedule cannot move to ${to} (the ladder: DRAFT → ACTIVE → COMPLETED | RETIRED; the terminals never re-enter — the posted grid's exit is the reversal movements, never a silent status move) / لا يمكن لجدول التوزيع بهذه الحالة الانتقال لتلك الحالة`,
      { from, to },
    );
  }
}

/** **THE COMPLETENESS LAW** — the period grid must sum EXACTLY to the
 * schedule amount (the typed rejection otherwise; the weighted lines'
 * Σ, the re-grid tail's Σ — every plane; 422). */
export class ScheduleGridIncompleteError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "SCHEDULE_GRID_INCOMPLETE",
      `The allocation period grid is incomplete: ${detail} (Σ the grid must equal the schedule amount EXACTLY — no partial schedules, no silent remainders) / شبكة الفترات غير مكتملة: مجموعها يجب أن يساوي مبلغ الجدول تماماً`,
      details ?? { detail },
    );
  }
}

/** **THE BR-117 EXACTLY-ONCE REPLAY REJECTION (D-06)** — the (schedule,
 * period) pair posts exactly once: one row per (schedule, period_key)
 * EVER on the grid (the partial unique's own law) and one release
 * journal per slice (the INV-013 source key); the replayed period run is
 * the typed rejection, never a second posting (409). */
export class SchedulePeriodAlreadyPostedError extends DomainError {
  constructor(details: { scheduleId: string; periodKey: string; journalId: string | null }) {
    super(
      "SCHEDULE_PERIOD_ALREADY_POSTED",
      `The allocation slice for period ${details.periodKey} of schedule ${details.scheduleId} is already posted${details.journalId === null ? "" : ` (journal ${details.journalId})`} — the (schedule, period) pair posts exactly once (BR-117; a correction is a reversal movement, never a re-post) / فترة الجدول مرحّلة بالفعل: تُرحَّل مرة واحدة فقط`,
      details,
    );
  }
}

/** **THE BR-118 AMENDMENT-PAST-PERIOD REJECTION (D-05)** — amendments
 * affect FUTURE periods only: the effective period must sit strictly
 * after every posted slice; the posted grid is immutable history (the
 * PENDING tail alone is the amendment surface; 409). */
export class AmendmentAffectsPostedPeriodError extends DomainError {
  constructor(details: {
    scheduleId: string;
    effectivePeriod: string;
    postedThrough: string | null;
  }) {
    super(
      "AMENDMENT_AFFECTS_POSTED_PERIOD",
      `The amendment's effective period ${details.effectivePeriod} does not sit strictly after the posted-through cursor ${details.postedThrough ?? "(none)"} — amendments affect FUTURE periods only; the posted grid is immutable history (BR-118; a correction is a reversal movement, never an edit) / يقع تاريخ التعديل على فترة مرحّلة: التعديلات للفترات القادمة فقط ولا يُمس السجل المرحّل`,
      details,
    );
  }
}

// -- PHASE-068 (W-322 — T-04, CR-44) — the recognition surface's own
//    typed floors (the five-step authoring's step-1 contract hook + the
//    D-15 048 output-method consistency):

/** **THE STEP-1 CONTRACT FLOOR** — the IFRS-15 five-step authoring
 * binds to a REAL service contract (the source-document link is the
 * step-1 hook): an unknown/foreign contract id is the 404-shaped typed
 * refusal (A7 parity — the recognition never authors over a contract
 * this tenant cannot see). */
export class RecognitionContractNotFoundError extends DomainError {
  constructor(contractId: string) {
    super(
      "RECOGNITION_CONTRACT_NOT_FOUND",
      `No service contract ${contractId} exists in this tenant — the five-step recognition authoring binds to a real contract (step 1) / لا يوجد عقد خدمة بهذا المعرف: يرتبط الاعتراف بخطة الخطوات الخمس بعقد حقيقي`,
      { contractId },
    );
  }
}

/** **THE D-15 048 OUTPUT-METHOD CONSISTENCY REFUSAL** — a PHASE-048
 * progress certificate whose measured output disagrees with the
 * schedule's own recognized-to-date (Σ the posted slices through the
 * certificate's period) is the typed refusal naming BOTH figures: the
 * auditor reconciles, the recognition NEVER auto-adjusts itself (a
 * correction is a reversal movement, never an edit — the D-03 ledger
 * law). Parallel-safe by construction: without a certificate the
 * schedule's own ratably/weighted grid stands (the operational
 * default). */
export class ProgressCertificateMismatchError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "PROGRESS_CERTIFICATE_MISMATCH",
      `The progress certificate does not reconcile with the recognition schedule: ${detail} (L2-15's output-method consistency — the recognition never auto-adjusts; a correction is a reversal movement) / شهادة التقدم لا تتطابق مع جدول الاعتراف: التصحيح بحركة عكسية وليس تعديلاً`,
      details ?? { detail },
    );
  }
}
