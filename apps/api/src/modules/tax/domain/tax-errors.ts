import { DomainError } from "@erp/domain-core";

/**
 * PHASE-009 tax module domain errors. Codes are stable API contracts
 * (ERROR_MODEL §4) — the HTTP layer maps each to its status; A7-sensitive
 * not-founds render identically for unknown-vs-foreign ids (no existence
 * disclosure). Money values travel as canonical decimal strings (ADR-0009).
 */

// -- tax codes (T5) --------------------------------------------------------------

export class TaxCodeNotFoundError extends DomainError {
  constructor(id: string) {
    super("TAX_CODE_NOT_FOUND", `tax code ${id} does not exist in this tenant`);
  }
}
export class TaxCodeTakenError extends DomainError {
  constructor(details: { code: string; countryCode: string }) {
    super(
      "TAX_CODE_TAKEN",
      `tax code ${details.code} already exists for jurisdiction ${details.countryCode}`,
      details,
    );
  }
}
export class TaxCodeArchivedError extends DomainError {
  constructor(id: string) {
    super("TAX_CODE_ARCHIVED", `tax code ${id} is ARCHIVED and cannot be assigned to new documents`);
  }
}
export class TaxCodeInUseError extends DomainError {
  constructor(details: { id: string; items: number; categories: number }) {
    super(
      "TAX_CODE_IN_USE",
      `tax code ${details.id} is referenced by ${details.items} item(s) and ${details.categories} category(ies) — reassign them first`,
      details,
    );
  }
}
export class TaxCodeStatusInvalidError extends DomainError {
  constructor(message: string) {
    super("TAX_CODE_STATUS_INVALID", message);
  }
}

// -- registrations (T4) ----------------------------------------------------------

export class JurisdictionNotFoundError extends DomainError {
  constructor(countryCode: string) {
    super("JURISDICTION_NOT_FOUND", `jurisdiction pack ${countryCode} is not seeded`);
  }
}
export class RegistrationNumberRequiredError extends DomainError {
  constructor(countryCode: string) {
    super(
      "REGISTRATION_NUMBER_REQUIRED",
      `a registration number is required while ${countryCode} status is REGISTERED`,
    );
  }
}
export class RegistrationNumberNotAllowedError extends DomainError {
  constructor(countryCode: string) {
    super(
      "REGISTRATION_NUMBER_NOT_ALLOWED",
      `a registration number is only valid while ${countryCode} status is REGISTERED`,
    );
  }
}
export class RegistrationDeregisteredShapeError extends DomainError {
  constructor(message: string) {
    super("REGISTRATION_DEREGISTERED_SHAPE_INVALID", message);
  }
}

// -- resolution (T3) --------------------------------------------------------------

/** The fail-closed boundary error: no asserted rate covers the document date. */
export class NoRateForDateError extends DomainError {
  constructor(details: { countryCode: string; treatment: string; documentDate: string }) {
    super(
      "NO_RATE_FOR_DATE",
      `no seeded rate row covers ${details.treatment} in ${details.countryCode} at ${details.documentDate} — the compliance file records no rate for that window (fail-closed, never guessed)`,
      details,
    );
  }
}
export class TaxLineInvalidError extends DomainError {
  constructor(message: string) {
    super("TAX_LINE_INVALID", message);
  }
}
export class PricingModeInvalidError extends DomainError {
  constructor(message: string) {
    super("PRICING_MODE_INVALID", message);
  }
}
export class CurrencyMinorUnitsUnknownError extends DomainError {
  constructor(currencyCode: string) {
    super(
      "CURRENCY_MINOR_UNITS_UNKNOWN",
      `currency ${currencyCode} has no seeded minor-unit precision (ADR-0009 rounding needs it)`,
    );
  }
}

// -- VAT returns (T9) -------------------------------------------------------------

export class VatReturnNotFoundError extends DomainError {
  constructor(id: string) {
    super("VAT_RETURN_NOT_FOUND", `VAT return ${id} does not exist in this tenant`);
  }
}
export class VatReturnWindowTakenError extends DomainError {
  constructor(details: { countryCode: string; periodStart: string; periodEnd: string }) {
    super(
      "VAT_RETURN_WINDOW_TAKEN",
      `a return for ${details.countryCode} ${details.periodStart}..${details.periodEnd} already exists`,
      details,
    );
  }
}
export class VatReturnCrossCheckFailedError extends DomainError {
  constructor(details: { outputDiff: string; inputDiff: string; expensedDiff: string }) {
    super(
      "VAT_RETURN_CROSS_CHECK_FAILED",
      `INV-012 cross-check failed — output diff ${details.outputDiff}, input diff ${details.inputDiff}, expensed diff ${details.expensedDiff}; ready-to-file is blocked until both sides agree`,
      details,
    );
  }
}
export class VatReturnStateError extends DomainError {
  constructor(message: string) {
    super("VAT_RETURN_STATE_INVALID", message);
  }
}
export class VatReturnAlreadyFiledError extends DomainError {
  constructor(id: string) {
    super("VAT_RETURN_ALREADY_FILED", `VAT return ${id} is FILED and immutable (audit preserves the filing metadata)`);
  }
}

// -- packs (T13) -------------------------------------------------------------------

export class PackBindingInvalidError extends DomainError {
  constructor(message: string) {
    super("PACK_BINDING_INVALID", message);
  }
}

// -- e-invoicing (T10) --------------------------------------------------------------

/** RISK-005: unverified regimes refuse submission — explicit stub behavior. */
export class UnverifiedRegimeError extends DomainError {
  constructor(details: { countryCode: string; adapterId: string; verificationStatus: string }) {
    super(
      "UNVERIFIED_REGIME",
      `e-invoicing submission refused: the ${details.countryCode} regime facts are ${details.verificationStatus} — adapters refuse until the compliance-matrix verification completes (RISK-005; PHASE-023)`,
      details,
    );
  }
}
export class EInvoicingSubmissionNotFoundError extends DomainError {
  constructor(id: string) {
    super("E_INVOICING_SUBMISSION_NOT_FOUND", `e-invoicing submission ${id} does not exist in this tenant`);
  }
}
export class EInvoicingStateError extends DomainError {
  constructor(message: string) {
    super("E_INVOICING_STATE_INVALID", message);
  }
}
export class AdapterNotFoundError extends DomainError {
  constructor(adapterId: string) {
    super("ADAPTER_NOT_FOUND", `no e-invoicing adapter registered under id ${adapterId}`);
  }
}

// -- CIT provisions (PHASE-054 W-68 — T-03, X-01/G-71) ------------------------------

/** The typed not-found (A7: unknown == foreign — identical shape, no disclosure). */
export class TaxProvisionRunNotFoundError extends DomainError {
  constructor(id: string) {
    super("TAX_PROVISION_RUN_NOT_FOUND", `tax provision run ${id} does not exist in this tenant`);
  }
}

/** The ladder's own floor (DRAFT → COMPUTED → POSTED; each hop typed). */
export class TaxProvisionStateError extends DomainError {
  constructor(details: {
    runId: string;
    from: string;
    to: string;
    reason?: string;
  }) {
    super(
      "TAX_PROVISION_STATE_INVALID",
      `the provision run ${details.runId} cannot move ${details.from} → ${details.to}${details.reason ? ` — ${details.reason}` : ""}`,
      details,
    );
  }
}

/**
 * THE D-05 RATE-HONESTY FLOOR (the phase's headline law): an unverified
 * jurisdiction profile REFUSES the G-71 posting — the worksheet mode is
 * its only mode (the run computes to COMPUTED, never posts). The error
 * names the jurisdiction + its verification state + the unmet items —
 * never a guess, never a fabricated rate.
 */
export class RateUnverifiedError extends DomainError {
  constructor(details: {
    runId: string;
    jurisdiction: string;
    verificationStatus: string;
    unmetItems: readonly string[];
  }) {
    super(
      "RATE_UNVERIFIED",
      `the G-71 posting is refused: the ${details.jurisdiction} rate profile is ${details.verificationStatus} — the run stays in worksheet mode until the compliance-matrix verification protocol completes (${details.unmetItems.join("; ")})`,
      details,
    );
  }
}

/** The 0147 DB floor's own service twin: the base is never negative. */
export class TaxProvisionBaseNegativeError extends DomainError {
  constructor(details: { runId: string; computedBase: string }) {
    super(
      "TAX_PROVISION_BASE_NEGATIVE",
      `the computed base is negative (${details.computedBase}) — a loss period carries no provision base (the run stays un-computed; the 0147 floor refuses the stamp)`,
      details,
    );
  }
}

/** The honest omission: nothing to accrue (a zero provision posts no journal). */
export class TaxProvisionNothingToPostError extends DomainError {
  constructor(details: { runId: string; provisionAmount: string }) {
    super(
      "TAX_PROVISION_NOTHING_TO_POST",
      `the computed provision is ${details.provisionAmount} — nothing to accrue (the posting refuses a zero-amount journal by the engine's own floor)`,
      details,
    );
  }
}

/** The worksheet adjustment's own shape floor (components + accounts). */
export class TaxProvisionAdjustmentError extends DomainError {
  constructor(message: string) {
    super("TAX_PROVISION_ADJUSTMENT_INVALID", message);
  }
}

// -- tax declarations (PHASE-054 W-69 — T-04/T-06, X-06/X-07/INV-039) ---------------

/** The typed not-found (A7: unknown == foreign — identical shape). */
export class TaxDeclarationNotFoundError extends DomainError {
  constructor(id: string) {
    super("TAX_DECLARATION_NOT_FOUND", `tax declaration ${id} does not exist in this tenant`);
  }
}

/** The filing ladder's own floor (DRAFT → PREPARED → VERIFIED → FILED → ARCHIVED). */
export class TaxDeclarationStateError extends DomainError {
  constructor(details: { declarationId: string; from: string; to: string; reason?: string }) {
    super(
      "TAX_DECLARATION_STATE_INVALID",
      `the declaration ${details.declarationId} cannot move ${details.from} → ${details.to}${details.reason ? ` — ${details.reason}` : ""}`,
      details,
    );
  }
}

/**
 * THE INV-039 IMMUTABILITY FLOOR (the service face): once FILED (or
 * ARCHIVED), a declaration is IMMUTABLE — the DB store-guard WHERE law
 * is the second floor (the invariant test proves BOTH).
 */
export class TaxDeclarationImmutableError extends DomainError {
  constructor(details: { declarationId: string; status: string }) {
    super(
      "TAX_DECLARATION_IMMUTABLE",
      `the declaration ${details.declarationId} is ${details.status} and immutable (INV-039 — the filed record never changes)`,
      details,
    );
  }
}

/** The Zakat worksheet's jurisdiction floor (the KSA worksheet — X-06). */
export class ZakatJurisdictionError extends DomainError {
  constructor(jurisdiction: string) {
    super(
      "ZAKAT_JURISDICTION_INVALID",
      `the Zakat worksheet is the KSA declaration (X-06) — jurisdiction ${jurisdiction} is out of the worksheet's scope`,
      { jurisdiction },
    );
  }
}

/** The CIT declaration's run-link law (the CIT⇔run link — 0147's own floor). */
export class CitRunLinkError extends DomainError {
  constructor(details: { runId: string; runStatus: string }) {
    super(
      "CIT_RUN_LINK_INVALID",
      `the CIT declaration requires a POSTED provision run — run ${details.runId} is ${details.runStatus}`,
      details,
    );
  }
}

/** The excise/stamp register shapes' own floors (X-04/X-05). */
export class ExcisePositionError extends DomainError {
  constructor(message: string) {
    super("EXCISE_POSITION_INVALID", message);
  }
}
export class StampRegisterError extends DomainError {
  constructor(message: string) {
    super("STAMP_REGISTER_INVALID", message);
  }
}

// -- WHT rules engine (PHASE-054 W-70 — T-05, X-03/G-72) ------------------------------

/** The register's own shape floor (the rule's jurisdictions/natures/rates/windows/accounts). */
export class WithholdingRuleError extends DomainError {
  constructor(message: string) {
    super("WHT_RULE_INVALID", message);
  }
}

/** The typed not-found (A7: unknown == foreign — identical shape). */
export class WithholdingRuleNotFoundError extends DomainError {
  constructor(id: string) {
    super("WHT_RULE_NOT_FOUND", `withholding rule ${id} does not exist in this tenant`);
  }
}

/**
 * THE AMBIGUITY FLOOR (fail-closed, never a guessed rate): multiple
 * live rules match the partner at the document date at the same
 * specificity — the tenant's overlapping windows. The posting refuses
 * too (a silent under-deduction is a compliance failure).
 */
export class WithholdingRuleAmbiguousError extends DomainError {
  constructor(details: { partnerId: string; documentDate: string; ruleNos: readonly string[] }) {
    super(
      "WHT_RULE_AMBIGUOUS",
      `multiple live WHT rules (${details.ruleNos.join(", ")}) match the partner ${details.partnerId} at ${details.documentDate} at the same specificity — the deduction refuses to guess (fix the overlapping windows or the per-partner overrides)`,
      details,
    );
  }
}

/**
 * THE OVER-APPLICATION FLOOR (the 0148 idempotence floor's own twin —
 * uq_withholding_certificates_source_rule: one certificate per
 * source+rule): the same source document never deducts twice through
 * the same rule.
 */
export class WhtAlreadyDeductedError extends DomainError {
  constructor(details: { sourceType: string; sourceId: string; ruleId: string; certificateNo: string }) {
    super(
      "WHT_ALREADY_DEDUCTED",
      `the source ${details.sourceType}:${details.sourceId} already carries a WHT certificate (${details.certificateNo}) through rule ${details.ruleId} — the deduction applies once per source+rule (G-72's own floor)`,
      details,
    );
  }
}

/**
 * THE ONE-SIDED TAMPER FLOOR (G-72's two faces — the certificate
 * WITHOUT the liability entry is refused): the certificate's issuance
 * requires the linked journal entry's OWN credit line on the rule's
 * WHT account carrying the exact deducted figure. The certificate
 * never stands alone (the payable ALWAYS balances the deductions).
 */
export class WhtJournalLinkInvalidError extends DomainError {
  constructor(details: { journalEntryId: string; ruleId: string; accountId: string }) {
    super(
      "WHT_JOURNAL_LINK_INVALID",
      `the journal entry ${details.journalEntryId} carries no credit line on the rule ${details.ruleId}'s WHT account ${details.accountId} matching the deducted amount — a certificate never stands without its liability face (G-72)`,
      details,
    );
  }
}

// -- the tax calendar + obligations tracker (PHASE-054 W-71 — T-07, X-11/G-08) ---------

/** The definition register's own shape floor (the jurisdictions/kinds/due rules/leads). */
export class TaxCalendarError extends DomainError {
  constructor(message: string) {
    super("TAX_CALENDAR_INVALID", message);
  }
}

/** The completion ladder's own floor (PENDING → COMPLETED/CANCELLED; the terminal immutable). */
export class TaxObligationStateError extends DomainError {
  constructor(details: { obligationId: string; from: string; to: string; reason?: string }) {
    super(
      "TAX_OBLIGATION_STATE_INVALID",
      `the obligation ${details.obligationId} cannot move ${details.from} → ${details.to}${details.reason ? ` — ${details.reason}` : ""}`,
      details,
    );
  }
}

// -- the multi-year statements + the TP extracts (PHASE-054 W-72 — T-08, X-10/X-13) ----

/** The statements' own shape floor (the window: ISO dates, from ≤ to; the
 * jurisdiction: the char(2) shape) — never a silently-defaulted window. */
export class TaxStatementInvalidError extends DomainError {
  constructor(message: string) {
    super("TAX_STATEMENT_INVALID", message);
  }
}

/** The TP extract's own band-ladder floor: the thresholds are TENANT DATA
 * (D-05's own law — never a shipped ladder): 1..4 entries, each strictly
 * positive, strictly ascending (a non-ascending or empty-armed ladder is a
 * wrong grouping, not a defaulted one — it refuses typed). */
export class TpBandsInvalidError extends DomainError {
  constructor(details: { reason: string; thresholds: readonly string[] }) {
    super(
      "TP_BANDS_INVALID",
      `the transfer-pricing band ladder is invalid (${details.reason}) — the thresholds are tenant data: 1..4 strictly-positive strictly-ascending amounts`,
      details,
    );
  }
}

/** The SAF-T audit-file export's own shape floor (the window: REAL ISO
 * calendar dates by the round-trip law, from ≤ to — the W-72 statements'
 * precedent verbatim). */
export class SaftExportError extends DomainError {
  constructor(message: string) {
    super("SAFT_EXPORT_INVALID", message);
  }
}

// -- equity EPS (PHASE-054 W-74 — R-05/IAS 33, the v3.2/CR-50 addition) ----------------

/**
 * PHASE-054 (W-74, R-05): the share-movement register's own shape floor —
 * the movement's signed quantity must ride its kind (the 0151
 * ck_equity_share_movements_direction law's typed twin: +ISSUE −BUYBACK),
 * the date a real ISO calendar date, the source evidence cited.
 */
export class ShareMovementInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("SHARE_MOVEMENT_INVALID", message, details);
  }
}

export class ShareMovementNotFoundError extends DomainError {
  constructor(id: string) {
    super("SHARE_MOVEMENT_NOT_FOUND", `share movement ${id} does not exist in this tenant`);
  }
}

/**
 * PHASE-054 (W-74, R-05): the EPS computation's own floors — a window
 * with a non-positive weighted-average share count never computes (a
 * zero-share company has no per-share figure; a register whose
 * movements net to zero refuses typed, never a silent divide).
 */
export class EpsWeightedSharesInvalidError extends DomainError {
  constructor(details: { dateFrom: string; dateTo: string; weightedAverageShares: string }) {
    super(
      "EPS_WEIGHTED_SHARES_INVALID",
      `the weighted-average share count over ${details.dateFrom}..${details.dateTo} is ${details.weightedAverageShares} — the EPS never computes over a non-positive weighted average (a full buyback is the register's own shape, never a per-share figure)`,
      details,
    );
  }
}

/** The EPS window's own shape floor (REAL ISO calendar dates, from ≤ to —
 * the round-trip calendar law, the W-72/W-73 precedent verbatim). */
export class EpsWindowInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("EPS_WINDOW_INVALID", message, details);
  }
}
