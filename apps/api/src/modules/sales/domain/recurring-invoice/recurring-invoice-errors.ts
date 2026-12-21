import { DomainError } from "@erp/domain-core";

/**
 * PHASE-068 (W-325 — T-07, CR-44): the generic recurring sales-invoice
 * template register's typed error taxonomy (the accrual-errors +
 * allocation-errors conventions: the codes are STABLE CONTRACTS,
 * ERROR_MODEL §4 — code is the enum, message is bilingual display-only,
 * details machine-readable). **THE EXACTLY-ONCE LAW (D-06/§6.6)** is
 * the family's own spine: one generated invoice per (template, period
 * key) EVER — the replay the graceful SKIPPED on the runs ledger (never
 * a duplicate invoice), the concurrent double-fire the partial-unique
 * skip (the `contract_invoices` precedent generalized).
 */

/** The authoring + act floors: a malformed template payload or run
 * request (422). */
export class RecurringTemplateInputInvalidError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "RECURRING_TEMPLATE_INPUT_INVALID",
      `The recurring invoice template input is invalid: ${detail} / إدخال قالب الفاتورة المتكررة غير صالح`,
      details ?? { detail },
    );
  }
}

/** The honest not-found (A7 parity — unknown and foreign ids render
 * identically under RLS; 404). */
export class RecurringTemplateNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "RECURRING_TEMPLATE_NOT_FOUND",
      `No recurring invoice template ${id} exists in this tenant (unknown and foreign ids are indistinguishable) / لا يوجد قالب فاتورة متكررة بهذا المعرف`,
      { id },
    );
  }
}

/** The register's status ladder guard (the standing
 * DRAFT/ACTIVE/PAUSED/RETIRED vocabulary — the sweep scans ACTIVE
 * templates; the terminals are UPDATEs, never deletes, D-03; 409). */
export class RecurringTemplateStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "RECURRING_TEMPLATE_STATUS_INVALID",
      `A ${from} recurring invoice template cannot move to ${to} (the ladder: DRAFT → ACTIVE ⇄ PAUSED → RETIRED; the sweep scans ACTIVE templates — pause stops FUTURE generations, never the standing ledger) / حالة قالب الفاتورة المتكررة لا تسمح بهذا الانتقال`,
      { from, to },
    );
  }
}
