import { DomainError } from "@erp/domain-core";

/**
 * PHASE-007 accounting module domain errors (non-engine surfaces: CoA,
 * calendar, rates, journals, approvals, GL, numbering, close, checklist).
 * Codes are stable API contracts (ERROR_MODEL §4) — the HTTP layer maps
 * each to its status; A7-sensitive not-founds render identically for
 * unknown-vs-foreign ids (no existence disclosure).
 */

// -- CoA (T3) ----------------------------------------------------------------

export class AccountNotFoundError extends DomainError {
  constructor(id: string) {
    super("ACCOUNT_NOT_FOUND", `account ${id} does not exist in this tenant`);
  }
}

/** PHASE-053 (W-53 — T-03): foreign/unknown dimension definition — the
 * A7-parity typed 404 (unknown == foreign, no existence disclosure). */
export class DimensionDefinitionNotFoundError extends DomainError {
  constructor(id: string) {
    super("DIMENSION_DEFINITION_NOT_FOUND", `dimension definition ${id} does not exist in this tenant`);
  }
}

/** PHASE-053 (W-53 — T-04, A-02/D-06): a parentId chain that revisits a
 * node — the data corruption the closure maintenance refuses typed (the
 * W-52 closure fold's own law, surfaced at the write/refresh face). */
export class CostCenterCycleError extends DomainError {
  constructor(offendingNodeId: string) {
    super(
      "COST_CENTER_CYCLE",
      `the cost-center parent chain revisits node ${offendingNodeId} — a cycle is a corruption the closure maintenance refuses (repair the parent chain first)`,
      { offendingNodeId },
    );
  }
}
export class AccountCodeTakenError extends DomainError {
  constructor(code: string) {
    super("ACCOUNT_CODE_TAKEN", `account code ${code} is already in use`);
  }
}
export class AccountCycleError extends DomainError {
  constructor() {
    super("ACCOUNT_CYCLE", "account parent chain would form a cycle");
  }
}
export class AccountTypeMismatchError extends DomainError {
  constructor(parentType: string, childType: string) {
    super("ACCOUNT_TYPE_MISMATCH", `parent type ${parentType} cannot host child type ${childType} (V3 homogeneous tree)`);
  }
}
export class AccountHasChildrenError extends DomainError {
  constructor(id: string) {
    super("ACCOUNT_HAS_CHILDREN", `account ${id} has children and cannot be deleted (INV-015)`);
  }
}
export class AccountHasPostingsError extends DomainError {
  constructor(id: string) {
    super("ACCOUNT_HAS_POSTINGS", `account ${id} has postings and cannot be deleted (INV-015)`);
  }
}
export class AccountArchivedError extends DomainError {
  constructor(id: string) {
    super("ACCOUNT_ARCHIVED", `account ${id} is archived`);
  }
}
export class AccountMappedToPurposeError extends DomainError {
  constructor(id: string) {
    super("ACCOUNT_MAPPED_TO_PURPOSE", `account ${id} is mapped to a required purpose and cannot be archived (INV-015)`);
  }
}
export class AccountTypeLockedError extends DomainError {
  constructor(id: string) {
    super("ACCOUNT_TYPE_LOCKED", `account ${id} has postings — its type cannot change (V2)`);
  }
}
export class PurposeAlreadyMappedError extends DomainError {
  constructor(purposeKey: string) {
    super("PURPOSE_ALREADY_MAPPED", `purpose ${purposeKey} already has an active mapping (V1 — supersede first)`);
  }
}

// -- fiscal calendar (T4) ------------------------------------------------------

export class FiscalYearNotFoundError extends DomainError {
  constructor(id: string) {
    super("FISCAL_YEAR_NOT_FOUND", `fiscal year ${id} does not exist in this tenant`);
  }
}
export class FiscalYearExistsError extends DomainError {
  constructor(name: string) {
    super("FISCAL_YEAR_EXISTS", `fiscal year ${name} already exists`);
  }
}
export class FiscalYearOverlapError extends DomainError {
  constructor(name: string) {
    super("FISCAL_YEAR_OVERLAP", `fiscal year ${name} overlaps an existing year's REGULAR periods`);
  }
}
export class PeriodNotFoundError extends DomainError {
  constructor(id: string) {
    super("PERIOD_NOT_FOUND", `fiscal period ${id} does not exist in this tenant`);
  }
}
export class PeriodStateError extends DomainError {
  constructor(message: string) {
    super("PERIOD_STATE_INVALID", message);
  }
}
export class PeriodReopenReasonRequiredError extends DomainError {
  constructor() {
    super("REOPEN_REASON_REQUIRED", "reopening a period requires a reason (INV-020)");
  }
}
export class SoftCloseReasonRequiredError extends DomainError {
  constructor() {
    super("SOFT_CLOSE_REASON_REQUIRED", "posting into a soft-closed period requires a reason (PC-02)");
  }
}

// -- FX (T5) ------------------------------------------------------------------

export class ExchangeRateInvalidError extends DomainError {
  constructor(message: string) {
    super("EXCHANGE_RATE_INVALID", message);
  }
}

// -- manual journals / approvals (T9/T11) ---------------------------------------

export class JournalDraftNotFoundError extends DomainError {
  constructor(id: string) {
    super("JOURNAL_DRAFT_NOT_FOUND", `manual journal ${id} does not exist in this tenant`);
  }
}
export class JournalStateError extends DomainError {
  constructor(message: string) {
    super("JOURNAL_STATE_INVALID", message);
  }
}
export class JournalUnbalancedError extends DomainError {
  constructor() {
    super("ENTRY_NOT_BALANCED", "draft lines must balance before submission");
  }
}
export class SelfApprovalBlockedError extends DomainError {
  constructor() {
    super("SELF_APPROVAL_BLOCKED", "the creator cannot approve their own document (SoD, BR-034 — allow_self_approval is OFF)");
  }
}
export class ApprovalLimitExceededError extends DomainError {
  constructor(details: { total: string; limit: string }) {
    super(
      "APPROVAL_LIMIT_EXCEEDED",
      `document total ${details.total} exceeds the approver's base-currency limit ${details.limit} (BR-034)`,
      details,
    );
  }
}
export class ApprovalPolicyInvalidError extends DomainError {
  constructor(message: string) {
    super("APPROVAL_POLICY_INVALID", message);
  }
}
export class ApprovalsPendingError extends DomainError {
  constructor() {
    super("APPROVAL_PENDING", "document is awaiting approval and cannot proceed");
  }
}

// -- recurring (T10) -----------------------------------------------------------

export class RecurringJournalNotFoundError extends DomainError {
  constructor(id: string) {
    super("RECURRING_JOURNAL_NOT_FOUND", `recurring journal ${id} does not exist in this tenant`);
  }
}
export class RecurringTemplateInvalidError extends DomainError {
  constructor(message: string) {
    super("RECURRING_TEMPLATE_INVALID", message);
  }
}

// -- GL / drill-down (T12) ------------------------------------------------------

export class GlAccountNotFoundError extends DomainError {
  constructor(id: string) {
    super("GL_ACCOUNT_NOT_FOUND", `account ${id} does not exist in this tenant`);
  }
}

// -- opening balances / year-end (T14/T15) --------------------------------------

export class OpeningBalanceNotPostableError extends DomainError {
  constructor(message: string) {
    super("OPENING_BALANCE_NOT_POSTABLE", message);
  }
}
export class YearEndCloseError extends DomainError {
  constructor(message: string) {
    super("YEAR_END_CLOSE_INVALID", message);
  }
}
export class FxRevaluationDisabledError extends DomainError {
  constructor() {
    super("FX_REVALUATION_DISABLED", "FX revaluation is disabled for this tenant (BR-036 — accounting.fx_revaluation_enabled)");
  }
}
export class FxRevaluationError extends DomainError {
  constructor(message: string) {
    super("FX_REVALUATION_INVALID", message);
  }
}

/** PHASE-053 (W-54 — T-05): foreign/unknown revaluation run — the A7
 * parity typed 404 (unknown == foreign, no existence disclosure). */
export class FxRunNotFoundError extends DomainError {
  constructor(id: string) {
    super("FX_RUN_NOT_FOUND", `fx revaluation run ${id} does not exist in this tenant`);
  }
}

/** The run lifecycle's state-machine conflicts (409 — the lifecycle
 * class; the D-10 vocabulary DRAFT → PENDING_APPROVAL → APPROVED →
 * POSTED, with CANCELLED the terminal side). */
export class FxRunStateError extends DomainError {
  constructor(details: { runId: string; from: string; to: string; reason?: string }) {
    super(
      "FX_RUN_STATE_INVALID",
      `fx revaluation run ${details.runId} cannot move ${details.from} → ${details.to}${details.reason ? `: ${details.reason}` : ""}`,
      details,
    );
  }
}

/** The period-end rate missing from the FX core — fail-closed (never a
 * fabricated rate, the INV-005 family law). */
export class FxRunPeriodRateMissingError extends DomainError {
  constructor(currencyCode: string, asOf: string) {
    super(
      "FX_RUN_PERIOD_RATE_MISSING",
      `no exchange rate exists for ${currencyCode} at the period end (${asOf}) — the revaluation fails closed, never a fabricated rate`,
      { currencyCode, asOf },
    );
  }
}

/** The NEXT period absent — the auto-reversal has nowhere to land (the
 * honest floor: a run cannot post without its paired reversal). */
export class FxRunNoNextPeriodError extends DomainError {
  constructor(periodEndDate: string) {
    super(
      "FX_RUN_NO_NEXT_PERIOD",
      `no fiscal period follows ${periodEndDate} — the auto-reversal pair has no landing period; create the next year first`,
      { periodEndDate },
    );
  }
}

/** G-68's surfaced refusal (the fold's typed unbalance — the arithmetic
 * that cannot balance is a bug, never a posted run). */
export class FxRunG68RefusedError extends DomainError {
  constructor(debitTotal: string, creditTotal: string) {
    super(
      "FX_RUN_G68_REFUSED",
      `the run's journal does not balance (ΣDR ${debitTotal} ≠ ΣCR ${creditTotal}) — G-68 refuses, never posted`,
      { debitTotal, creditTotal },
    );
  }
}

// -- segment statements (PHASE-053 W-55 — T-06, A-06/D-16) -----------------------

/**
 * THE SEGMENT FILTER REFUSALS (all 422-class — a query-INPUT refusal, not
 * a resource not-found: the A7 not-found law guards resource ids; a
 * statement's dimension filter key failing to resolve against the 0132
 * register is a typed validation failure, the same fail-closed class the
 * completeness fold's resolution failures live in). Every refusal names
 * the failing code — never a silent consolidated fallback (a filter the
 * tenant asked for and the register cannot resolve MUST refuse; rendering
 * the unfiltered statement would be a wrong answer with a 200 face).
 */

/** The dimension code is not in the tenant's 0132 register. */
export class SegmentDimensionUnknownError extends DomainError {
  constructor(code: string) {
    super(
      "SEGMENT_DIMENSION_UNKNOWN",
      `the dimension ${JSON.stringify(code)} is not in the dimension definitions register — the segment filter refuses, never a silent consolidated fallback`,
      { dimensionCode: code },
    );
  }
}

/** The definition exists but is INACTIVE (deactivated registers cannot
 * slice statements — the audited-configuration lifecycle's own law). */
export class SegmentDimensionInactiveError extends DomainError {
  constructor(code: string) {
    super(
      "SEGMENT_DIMENSION_INACTIVE",
      `the dimension ${JSON.stringify(code)} is INACTIVE — an inactive definition cannot slice statements`,
      { dimensionCode: code },
    );
  }
}

/** The value is not registered on the definition (or, on the EMPLOYEE
 * slot, is not an ACTIVE employee — the posting engine's own check
 * mirrored; no existence disclosure beyond the typed refusal). */
export class SegmentValueUnknownError extends DomainError {
  constructor(details: { dimensionCode: string; valueId: string }) {
    super(
      "SEGMENT_VALUE_UNKNOWN",
      `the value ${JSON.stringify(details.valueId)} is not a registered value of dimension ${JSON.stringify(details.dimensionCode)} — the segment filter refuses, never a silent consolidated fallback`,
      details,
    );
  }
}

// -- partner netting (PHASE-053 W-56 — T-07, A-09/D-08, G-69) --------------------

/** Foreign/unknown netting document — the A7-parity typed 404
 * (unknown == foreign, no existence disclosure). */
export class NettingNotFoundError extends DomainError {
  constructor(id: string) {
    super("NETTING_NOT_FOUND", `netting document ${id} does not exist in this tenant`);
  }
}

/** The lifecycle's state-machine conflicts (409 — the journal-class
 * vocabulary DRAFT → PENDING_APPROVAL → APPROVED → POSTED, with
 * CANCELLED the terminal side). */
export class NettingStateError extends DomainError {
  constructor(details: { docId: string; from: string; to: string; reason?: string }) {
    super(
      "NETTING_STATE_INVALID",
      `netting document ${details.docId} cannot move ${details.from} → ${details.to}${details.reason ? `: ${details.reason}` : ""}`,
      details,
    );
  }
}

/** G-69's surfaced refusal (the fold's typed mismatch — the sums named,
 * never a silent trim, never a fabricated balancing row). */
export class NettingG69RefusedError extends DomainError {
  constructor(details: { arSum: string; apSum: string; delta: string }) {
    super(
      "NETTING_G69_REFUSED",
      `the netting applications do not sum to zero on both subledgers (ΣAR ${details.arSum} ≠ ΣAP ${details.apSum}, delta ${details.delta}) — G-69 refuses`,
      details,
    );
  }
}

/** The pairing law's refusal (D-08: every application is a PAIR — one
 * AR row + one AP row sharing the pair key). */
export class NettingPairingError extends DomainError {
  constructor(details: { reason: string }) {
    super("NETTING_PAIRING_INVALID", details.reason, details);
  }
}

/** The over-application refusal (the partial carry's own floor: the
 * applied total may never exceed the open item's remaining). */
export class NettingOverApplicationError extends DomainError {
  constructor(details: { sourceType: string; sourceId: string; openAmount: string; appliedTotal: string }) {
    super(
      "NETTING_OVER_APPLICATION",
      `the applications against ${details.sourceType}:${details.sourceId} exceed the open item (open ${details.openAmount}, applied ${details.appliedTotal}) — the remaining balances age on, never over-applied`,
      details,
    );
  }
}

/** The dual-role law (D-08: netting offsets a BOTH-kind partner's AR
 * and AP — a customer-only or supplier-only partner has no two sides). */
export class NettingPartnerNotDualRoleError extends DomainError {
  constructor(details: { partnerId: string; kind: string }) {
    super(
      "NETTING_PARTNER_NOT_DUAL_ROLE",
      `partner ${details.partnerId} is ${details.kind} — netting offsets a dual-role (BOTH) partner's AR and AP`,
      details,
    );
  }
}

/** The period guard (both sides' open items in OPEN periods — the
 * typed refusal; SOFT_CLOSED/LOCKED items cannot net). */
export class NettingPeriodClosedError extends DomainError {
  constructor(details: { sourceType: string; sourceId: string; periodName: string; periodStatus: string }) {
    super(
      "NETTING_PERIOD_CLOSED",
      `the open item ${details.sourceType}:${details.sourceId} sits in period ${details.periodName} (${details.periodStatus}) — both sides' open items must be in OPEN periods`,
      details,
    );
  }
}

/** An application naming a source item that is not in the partner's
 * open set (fail-closed — never a fabricated open item). */
export class NettingItemUnknownError extends DomainError {
  constructor(details: { sourceType: string; sourceId: string }) {
    super(
      "NETTING_ITEM_UNKNOWN",
      `the open item ${details.sourceType}:${details.sourceId} is not in this partner's open set`,
      details,
    );
  }
}

// -- intercompany vouchers (PHASE-053 W-57 — T-08, A-10/D-09, G-70) --------------

/** Foreign/unknown intercompany voucher — the A7-parity typed 404
 * (identical shape for unknown-vs-foreign ids, no existence
 * disclosure). */
export class IcVoucherNotFoundError extends DomainError {
  constructor(id: string) {
    super("IC_VOUCHER_NOT_FOUND", `intercompany voucher ${id} does not exist in this tenant`);
  }
}

/** The lifecycle's state-machine conflicts (409 — the journal-class
 * vocabulary DRAFT → PENDING_APPROVAL → APPROVED → POSTED, with
 * CANCELLED the terminal side; the mid-chain shape returns the
 * current row, never a refusal). */
export class IcVoucherStateError extends DomainError {
  constructor(details: { voucherId: string; from: string; to: string; reason?: string }) {
    super(
      "IC_VOUCHER_STATE_INVALID",
      `intercompany voucher ${details.voucherId} cannot move ${details.from} → ${details.to}${details.reason ? `: ${details.reason}` : ""}`,
      details,
    );
  }
}

/** G-70's surfaced refusal (the fold's typed mismatch — the broken law
 * named, never a silent repair, never a fabricated balancing leg). */
export class IcG70RefusedError extends DomainError {
  constructor(details: { reason: string }) {
    super("IC_G70_REFUSED", `${details.reason} — G-70 refuses`, details);
  }
}

/** The counterparty is not resolvable through the issuer's own
 * consolidation group registry (D-09: the counterparty resolution
 * rides the existing multi-entity substrate — an ungrouped pair has
 * no intercompany plane). */
export class IcCounterpartyNotGroupedError extends DomainError {
  constructor(details: { counterpartyTenantId: string }) {
    super(
      "IC_COUNTERPARTY_NOT_GROUPED",
      `tenant ${details.counterpartyTenantId} is not an ACTIVE member of any of this tenant's ACTIVE consolidation groups — the intercompany pair requires a common group`,
      details,
    );
  }
}

/** The tenant's intercompany partner map has no entry for the
 * counterparty (fail-closed — the control lines need their partner
 * stamp, INV-009; never a fabricated partner). */
export class IcPartnerUnmappedError extends DomainError {
  constructor(details: { tenantId: string; counterpartyTenantId: string }) {
    super(
      "IC_PARTNER_UNMAPPED",
      `this tenant's accounting.ic_partner_map has no partner for counterparty tenant ${details.counterpartyTenantId} — the IC control lines need their partner stamp (INV-009)`,
      details,
    );
  }
}

/** The tenant's intercompany charge account is unset or foreign
 * (fail-closed — the voucher's non-control side balances against it;
 * never a fallback account). */
export class IcChargeAccountUnmappedError extends DomainError {
  constructor(details: { tenantId: string }) {
    super(
      "IC_CHARGE_ACCOUNT_UNMAPPED",
      `this tenant's accounting.ic_charge_account is unset or not one of its accounts — the voucher leg's allocation side needs it (fail-closed, no fallback)`,
      details,
    );
  }
}

/** A leg already exists for the pair's role in this tenant (the 0136
 * partial unique's typed face — one leg per role per pair). */
export class IcLegConflictError extends DomainError {
  constructor(details: { correlationKey: string; role: string }) {
    super(
      "IC_LEG_CONFLICT",
      `a ${details.role} leg already exists for the intercompany pair ${details.correlationKey} in this tenant`,
      details,
    );
  }
}

// -- intercompany trade (PHASE-053 W-57 — item 18/R-07/D-15) ---------------------

/** Foreign/unknown IC trade link — the A7-parity typed 404. */
export class IcTradeLinkNotFoundError extends DomainError {
  constructor(correlationKey: string) {
    super(
      "IC_TRADE_LINK_NOT_FOUND",
      `no intercompany trade link ${correlationKey} exists in this tenant`,
    );
  }
}

/** The link lifecycle's state-machine conflicts (409 — PROPOSED →
 * MATCHED → IN_TRANSIT → RECEIVED, with CANCELLED the terminal side). */
export class IcTradeStateError extends DomainError {
  constructor(details: { correlationKey: string; from: string; to: string; reason?: string }) {
    super(
      "IC_TRADE_STATE_INVALID",
      `the intercompany trade link ${details.correlationKey} cannot move ${details.from} → ${details.to}${details.reason ? `: ${details.reason}` : ""}`,
      details,
    );
  }
}

/** The buying tenant's default branch for mirrored POs is unset or
 * foreign (fail-closed tenant DATA — never a guessed branch). */
export class IcBranchUnmappedError extends DomainError {
  constructor(details: { tenantId: string }) {
    super(
      "IC_BRANCH_UNMAPPED",
      `this tenant's accounting.ic_default_branch is unset or not one of its active branches — the mirrored purchase order needs it (fail-closed, no fallback)`,
      details,
    );
  }
}

/** A selling-side line's item has no SKU match in the buying tenant
 * (fail-closed — never a fabricated item, never a silent skip). */
export class IcItemUnmappedError extends DomainError {
  constructor(details: { sku: string }) {
    super(
      "IC_ITEM_UNMAPPED",
      `no item with SKU ${details.sku} exists in the buying tenant — every mirrored line needs its SKU match (fail-closed)`,
      details,
    );
  }
}

/** The tolerance law's refusal (D-15: the quantity/price tolerance
 * rules are tenant DATA — the deltas named on refusal, never a silent
 * trim). */
export class IcMatchToleranceExceededError extends DomainError {
  constructor(details: {
    correlationKey: string;
    qtyDeltaPct: string;
    priceDeltaPct: string;
    qtyTolerancePct: string;
    priceTolerancePct: string;
  }) {
    super(
      "IC_MATCH_TOLERANCE_EXCEEDED",
      `the pair ${details.correlationKey} exceeds the match tolerances (qty Δ ${details.qtyDeltaPct}% > ${details.qtyTolerancePct}%, price Δ ${details.priceDeltaPct}% > ${details.priceTolerancePct}%) — human review, never a silent match`,
      details,
    );
  }
}

// -- closing checklist + the group close (PHASE-053 W-62 — T-12, PP-09/A-04) ----

/** The plan's 404 family (the A7-parity shape: unknown == foreign). */
export class ClosingChecklistNotFoundError extends DomainError {
  constructor(id: string) {
    super("CLOSING_CHECKLIST_NOT_FOUND", `closing checklist ${id} does not exist in this tenant`);
  }
}
export class ClosingChecklistItemNotFoundError extends DomainError {
  constructor(id: string) {
    super("CLOSING_CHECKLIST_ITEM_NOT_FOUND", `closing checklist item ${id} does not exist in this tenant`);
  }
}

/** The plan's own ladder (PP-09's state machine): the wrong-state acts
 * refuse typed — the plan is OPEN while worked, COMPLETED by the close
 * act alone, and a COMPLETED plan over a LOCKED period never re-arms. */
export class ClosingChecklistStateError extends DomainError {
  constructor(message: string) {
    super("CLOSING_CHECKLIST_STATE", message);
  }
}

/** The item's terminal stamps: both VERIFIED and WAIVED are terminal —
 * the re-verify/re-waive acts refuse typed (the evidence trail is
 * append-once; a changed world re-closes through a fresh plan). */
export class ClosingItemStateError extends DomainError {
  constructor(message: string) {
    super("CLOSING_ITEM_STATE", message);
  }
}

/** The waives carry their reason — a blank reason is the typed refusal
 * (never a silent pass, the 0146 CHECK floor's own service-side twin). */
export class ClosingWaiveReasonRequiredError extends DomainError {
  constructor() {
    super(
      "CLOSING_WAIVE_REASON_REQUIRED",
      "waiving a checklist item requires a reason (the audit trail's own floor — never a silent pass)",
    );
  }
}

/** The RECONCILIATION verify act: the live run read refuses the stamp —
 * NOT_RUN (no run of the kind as-of the period end) or BROKEN (the run
 * carries diffs). The actor's path is to fix the diff and re-attempt, or
 * to waive with the documented reason. */
export class ClosingVerificationRefusedError extends DomainError {
  constructor(details: {
    reconKind: string;
    runState: "NOT_RUN" | "BROKEN";
    diffCount?: number;
  }) {
    super(
      "CLOSING_VERIFICATION_REFUSED",
      `reconciliation ${details.reconKind} is ${details.runState}${
        details.diffCount !== undefined ? ` (${details.diffCount} diffs)` : ""
      } as-of the period end — verify a green run or waive with the documented reason`,
      details,
    );
  }
}

/** The group-close read's 404 (the consolidation group plane — the
 * A7-parity shape over the owner's own group registry). */
export class ClosingGroupNotFoundError extends DomainError {
  constructor(id: string) {
    super("CLOSING_GROUP_NOT_FOUND", `consolidation group ${id} does not exist for this tenant`);
  }
}


// -- numbering (T13) ------------------------------------------------------------

export class NumberingFormatInvalidError extends DomainError {
  constructor(message: string) {
    super("NUMBERING_FORMAT_INVALID", message);
  }
}
export class NumberAlreadyVoidedError extends DomainError {
  constructor(number: string) {
    super("NUMBER_ALREADY_VOIDED", `official number ${number} is already voided`);
  }
}

// -- reconciliation / checklist (T16) --------------------------------------------

export class ReconciliationBrokenError extends DomainError {
  constructor(details: { kind: string; diffCount: number }) {
    super(
      "RECONCILIATION_BROKEN",
      `core reconciliation ${details.kind} is BROKEN (${details.diffCount} diffs) — period cannot lock (PC-04)`,
      details,
    );
  }
}
export class ChecklistNotSatisfiedError extends DomainError {
  constructor(message: string) {
    super("CHECKLIST_NOT_SATISFIED", message);
  }
}

// -- projects (PHASE-019 §8, T44) -------------------------------------------------
// The controller surface of the projects dimension: resource not-found on
// PATCH (the module's 404 shape — A7 parity, no existence disclosure) and
// the tenant-unique natural key on POST (the code-taken 409 family —
// PartnerCodeTakenError/TierCodeDuplicateError pattern; the DB constraint
// uq_projects_tenant_code stays the source of truth, surfaced typed).
// The ENGINE's stamp validation (PROJECT_NOT_FOUND/PROJECT_CLOSED as
// PostingError codes at post time) is a different, T42-shipped plane.

export class ProjectNotFoundError extends DomainError {
  constructor(id: string) {
    super("PROJECT_NOT_FOUND", `project ${id} does not exist in this tenant`);
  }
}
export class ProjectCodeTakenError extends DomainError {
  constructor(code: string) {
    super("PROJECT_CODE_TAKEN", `project code ${code} is already in use`);
  }
}

export const ACCOUNTING_NOT_FOUND_ERRORS: readonly (new (...args: never[]) => DomainError)[] = [
  AccountNotFoundError,
  FiscalYearNotFoundError,
  PeriodNotFoundError,
  JournalDraftNotFoundError,
  RecurringJournalNotFoundError,
  GlAccountNotFoundError,
  ProjectNotFoundError,
];
