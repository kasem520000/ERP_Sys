import { DomainError } from "@erp/domain-core";

/**
 * PHASE-012 sales module domain errors. Codes are stable API contracts
 * (ERROR_MODEL §4) — the HTTP layer maps each to its status; A7-sensitive
 * not-founds render identically for unknown-vs-foreign ids (no existence
 * disclosure). Money travels as canonical decimal strings (ADR-0009).
 */

// -- documents / lifecycle -------------------------------------------------------

export class QuotationNotFoundError extends DomainError {
  constructor(id: string) {
    super("QUOTATION_NOT_FOUND", `quotation ${id} does not exist in this tenant`);
  }
}
export class SalesOrderNotFoundError extends DomainError {
  constructor(id: string) {
    super("SALES_ORDER_NOT_FOUND", `sales order ${id} does not exist in this tenant`);
  }
}
export class DeliveryNoteNotFoundError extends DomainError {
  constructor(id: string) {
    super("DELIVERY_NOTE_NOT_FOUND", `delivery note ${id} does not exist in this tenant`);
  }
}
export class SalesInvoiceNotFoundError extends DomainError {
  constructor(id: string) {
    super("SALES_INVOICE_NOT_FOUND", `sales invoice ${id} does not exist in this tenant`);
  }
}
export class CreditNoteNotFoundError extends DomainError {
  constructor(id: string) {
    super("CREDIT_NOTE_NOT_FOUND", `credit note ${id} does not exist in this tenant`);
  }
}
export class SalesRepNotFoundError extends DomainError {
  constructor(id: string) {
    super("SALES_REP_NOT_FOUND", `sales rep ${id} does not exist in this tenant`);
  }
}
export class SalesDocumentStateError extends DomainError {
  constructor(message: string) {
    super("SALES_DOCUMENT_STATE", message);
  }
}
export class EmptyDocumentError extends DomainError {
  constructor(docType: string) {
    super("EMPTY_DOCUMENT", `${docType} must carry at least one line`);
  }
}
export class CustomerNotFoundError extends DomainError {
  constructor(id: string) {
    super("CUSTOMER_NOT_FOUND", `customer ${id} does not exist in this tenant`);
  }
}
export class PartnerNotCustomerError extends DomainError {
  constructor(id: string) {
    super("PARTNER_NOT_CUSTOMER", `partner ${id} is not a customer (kind must include 'customer')`);
  }
}

// -- quotations (BR-006) ------------------------------------------------------------

export class QuotationExpiredError extends DomainError {
  constructor(details: { id: string; validUntil: string }) {
    super(
      "QUOTATION_EXPIRED",
      `quotation ${details.id} expired on ${details.validUntil} — an expired quote cannot be accepted or converted (BR-006); re-issue as a new quotation`,
    );
  }
}

// -- sales orders (thresholds, reservations) ----------------------------------------

export class OrderLineInvalidError extends DomainError {
  constructor(message: string) {
    super("ORDER_LINE_INVALID", message);
  }
}
export class ReservationInvalidError extends DomainError {
  constructor(message: string) {
    super("RESERVATION_INVALID", message);
  }
}

// -- delivery notes / invoices (BR-007, stock interplay) -----------------------------

export class DeliveryLineInvalidError extends DomainError {
  constructor(message: string) {
    super("DELIVERY_LINE_INVALID", message);
  }
}
/**
 * THE DELIVERY IDENTITY CONTRACT (the 043 hard-review round — the
 * probe's defect 2): a delivery line binding an order line must belong
 * to the delivery's OWN order, carry the order line's item, ship from
 * the order's warehouse (for bound lines), and never bind the same
 * order line twice — verified at CREATE and re-verified at POST (the
 * defense-in-depth arm: a store-written / pre-fix row dies at post,
 * never at the plan). A distinct code from DELIVERY_LINE_INVALID so
 * surfaces can name the integrity breach exactly.
 */
export class DeliveryLineIdentityError extends DomainError {
  constructor(message: string) {
    super("DELIVERY_LINE_IDENTITY", message);
  }
}
export class InvoiceLineInvalidError extends DomainError {
  constructor(message: string) {
    super("INVOICE_LINE_INVALID", message);
  }
}
export class DeliveryAlreadyInvoicedError extends DomainError {
  constructor(details: { deliveryLineId: string; delivered: string; alreadyInvoiced: string; requested: string }) {
    super(
      "DELIVERY_ALREADY_INVOICED",
      `delivery line ${details.deliveryLineId} delivered ${details.delivered} with ${details.alreadyInvoiced} already invoiced — invoice qty ${details.requested} exceeds the remainder`,
    );
  }
}
export class PriceChangedError extends DomainError {
  constructor(details: { itemId: string; resolved: string; provided: string }) {
    super(
      "PRICE_CHANGED",
      `item ${details.itemId} resolves to unit price ${details.resolved} but the document carries ${details.provided} — the draft references a stale price (re-open to recompute)`,
      // PHASE-020 C-09b: the offline client renders the current price
      // (CONFLICT_RESOLUTION §3 — resolved vs provided in details).
      { itemId: details.itemId, resolved: details.resolved, provided: details.provided },
    );
  }
}
export class ItemInactiveError extends DomainError {
  constructor(itemId: string) {
    super("ITEM_INACTIVE", `item ${itemId} is inactive and cannot receive sales documents`);
  }
}

// -- credit notes (BR-004) ------------------------------------------------------------

export class CreditNoteRefInvalidError extends DomainError {
  constructor(message: string) {
    super("CREDIT_NOTE_REF_INVALID", message);
  }
}
export class ReturnWindowExceededError extends DomainError {
  constructor(details: { invoiceId: string; invoiceDate: string; noteDate: string; windowDays: number }) {
    super(
      "RETURN_WINDOW_EXCEEDED",
      `invoice ${details.invoiceId} was posted ${details.invoiceDate}; the return dated ${details.noteDate} is outside the ${details.windowDays}-day return window (BR-004) — set sales.return_window_days = 0 to disable date checks (the reference requirement never disables)`,
    );
  }
}
export class CreditNoteExceedsInvoiceError extends DomainError {
  constructor(details: { invoiceId: string; outstanding: string; requested: string }) {
    super(
      "CREDIT_NOTE_EXCEEDS_INVOICE",
      `credit note of ${details.requested} exceeds the outstanding ${details.outstanding} on invoice ${details.invoiceId} (INV-016) — the remainder would float as an unallocated credit; issue a standalone credit note only when policy-flagged`,
    );
  }
}

// -- credit limits (BR-001) -----------------------------------------------------------

export class CreditLimitExceededError extends DomainError {
  constructor(details: {
    partnerId: string;
    openBalance: string;
    documentAmount: string;
    limit: string | null;
    overdueCount: number;
    posture: string;
    math: string;
  }) {
    super(
      "CREDIT_LIMIT_EXCEEDED",
      `credit limit exceeded for partner ${details.partnerId}: open ${details.openBalance} + this document ${details.documentAmount} vs limit ${details.limit ?? "none"} (${details.math}); overdue invoices: ${details.overdueCount}; posture ${details.posture} (BR-001) — override requires sales.credit_check.override`,
    );
  }
}

// -- receipts / re-allocations (INV-016, BR-027) --------------------------------------

export class ReallocationSourceInvalidError extends DomainError {
  constructor(message: string) {
    super("REALLOCATION_SOURCE_INVALID", message);
  }
}
export class ReallocationTargetInvalidError extends DomainError {
  constructor(message: string) {
    super("REALLOCATION_TARGET_INVALID", message);
  }
}
export class ReallocationAmountInvalidError extends DomainError {
  constructor(message: string) {
    super("REALLOCATION_AMOUNT_INVALID", message);
  }
}

// -- AR queries (aging/statement) ------------------------------------------------------

export class ArQueryInvalidError extends DomainError {
  constructor(message: string) {
    super("AR_QUERY_INVALID", message);
  }
}

// -- customer RMAs (PHASE-039 0055; BR-064, G-35/G-36/G-37) -----------------------------

export class RmaNotFoundError extends DomainError {
  constructor(id: string) {
    super("RMA_NOT_FOUND", `return authorization ${id} does not exist in this tenant`);
  }
}
export class RmaStateInvalidError extends DomainError {
  constructor(details: { current: string; attempted: string }) {
    super(
      "RMA_STATE_INVALID",
      `return authorization is ${details.current} — the ${details.attempted} transition is not valid from that state (the lifecycle is REQUESTED → APPROVED → RECEIVED → INSPECTED → RESTOCKED/SCRAPPED/REFUNDED, CANCELLED off REQUESTED/APPROVED)`,
      { current: details.current, attempted: details.attempted },
    );
  }
}
export class RmaQtyExceedsInvoicedError extends DomainError {
  constructor(details: { lineId: string; qty: string; available: string }) {
    super(
      "RMA_QTY_EXCEEDS_INVOICED",
      `return of ${details.qty} on invoice line ${details.lineId} exceeds the available ${details.available} (invoiced − already credited − open RMAs)`,
      { lineId: details.lineId, qty: details.qty, available: details.available },
    );
  }
}
export class RmaDispositionRequiredError extends DomainError {
  constructor(id: string) {
    super(
      "RMA_DISPOSITION_REQUIRED",
      `return authorization ${id} carries no disposition — inspection must record RESTOCK/SCRAP/REFUND before completion (BR-064)`,
    );
  }
}
export class ScrapLossAccountUnmappedError extends DomainError {
  constructor() {
    super(
      "SCRAP_LOSS_ACCOUNT_UNMAPPED",
      "sales.scrap_loss_account is unmapped — a SCRAP disposition cannot post its G-36 write-off (fail-closed: no fallback account exists; map the setting and retry)",
    );
  }
}

// -- managed warranties (PHASE-039 0055; S-15) ------------------------------------------

export class WarrantyNotFoundError extends DomainError {
  constructor(id: string) {
    super("WARRANTY_NOT_FOUND", `warranty registration ${id} does not exist in this tenant`);
  }
}
export class WarrantyTermsInvalidError extends DomainError {
  constructor(message: string) {
    super("WARRANTY_TERMS_INVALID", message);
  }
}

// -- supplier RMAs (PHASE-039 0059; G-38) ------------------------------------------------

export class SupplierRmaNotFoundError extends DomainError {
  constructor(id: string) {
    super("SUPPLIER_RMA_NOT_FOUND", `supplier return authorization ${id} does not exist in this tenant`);
  }
}
export class SupplierRmaStateInvalidError extends DomainError {
  constructor(details: { current: string; attempted: string }) {
    super(
      "SUPPLIER_RMA_STATE_INVALID",
      `supplier return authorization is ${details.current} — the ${details.attempted} transition is not valid from that state (the lifecycle is REQUESTED → APPROVED → SHIPPED → CREDITED, CANCELLED off REQUESTED/APPROVED)`,
      { current: details.current, attempted: details.attempted },
    );
  }
}
export class SupplierRmaQtyExceedsPurchasedError extends DomainError {
  constructor(details: { lineId: string; qty: string; available: string }) {
    super(
      "SUPPLIER_RMA_QTY_EXCEEDS_PURCHASED",
      `return of ${details.qty} on PO line ${details.lineId} exceeds the available ${details.available} (purchased − already-returned/open supplier RMAs)`,
      { lineId: details.lineId, qty: details.qty, available: details.available },
    );
  }
}
export class SupplierReturnAccountUnmappedError extends DomainError {
  constructor() {
    super(
      "SUPPLIER_RETURN_ACCOUNT_UNMAPPED",
      "purchasing.supplier_return_account is unmapped — a supplier return cannot post its inventory/G-38 legs (fail-closed: no fallback account exists; map the setting and retry)",
    );
  }
}

// -- dunning, late fees & collections (PHASE-039 0056/0057/0058; BR-065, L1-10..12) ----

export class DunningPolicyNotFoundError extends DomainError {
  constructor(id: string) {
    super("DUNNING_POLICY_NOT_FOUND", `dunning policy ${id} does not exist in this tenant`);
  }
}
export class DunningPolicyStepsInvalidError extends DomainError {
  constructor(message: string) {
    super("DUNNING_POLICY_STEPS_INVALID", message);
  }
}
export class LateFeeConfigInvalidError extends DomainError {
  constructor(message: string) {
    super("LATE_FEE_CONFIG_INVALID", message);
  }
}
export class LateFeeAlreadyChargedError extends DomainError {
  constructor(details: { invoiceId: string; letterId: string; feeAmount: string }) {
    super(
      "LATE_FEE_ALREADY_CHARGED",
      `invoice ${details.invoiceId} already carries a late fee of ${details.feeAmount} on letter ${details.letterId} — one fee per invoice (L1-12); waive it before charging another`,
      { invoiceId: details.invoiceId, letterId: details.letterId, feeAmount: details.feeAmount },
    );
  }
}
export class LateFeeNotWaivableError extends DomainError {
  constructor(message: string) {
    super("LATE_FEE_NOT_WAIVABLE", message);
  }
}
export class CollectionAgencyNotFoundError extends DomainError {
  constructor(id: string) {
    super("COLLECTION_AGENCY_NOT_FOUND", `collection agency ${id} does not exist in this tenant`);
  }
}
export class AgencyTokenInvalidError extends DomainError {
  constructor() {
    super(
      "AGENCY_TOKEN_INVALID",
      "the collection-agency callback token is invalid, suspended, or revoked",
    );
  }
}
export class ReferralNotFoundError extends DomainError {
  constructor(id: string) {
    super("REFERRAL_NOT_FOUND", `collection referral ${id} does not exist in this tenant`);
  }
}
export class ReferralStateInvalidError extends DomainError {
  constructor(details: { current: string; attempted: string }) {
    super(
      "REFERRAL_STATE_INVALID",
      `collection referral is ${details.current} — the ${details.attempted} transition is not valid from that state (the ladder is REFERRED → ACKNOWLEDGED → PARTIAL/SETTLED → COMMISSION_POSTED → CLOSED, CANCELLED off REFERRED/ACKNOWLEDGED)`,
      { current: details.current, attempted: details.attempted },
    );
  }
}
export class CommissionAccountUnmappedError extends DomainError {
  constructor() {
    super(
      "COMMISSION_ACCOUNT_UNMAPPED",
      "sales.collection_commission_account is unmapped — an agency commission cannot post its G-39 pair (fail-closed: no fallback account exists; map the setting and retry)",
    );
  }
}
export class CreditReviewInvalidError extends DomainError {
  constructor(message: string) {
    super("CREDIT_REVIEW_INVALID", message);
  }
}

// -- PHASE-060 (W-178 — T-04): targets + territories (S-03/S-04) ---------------

/** Unknown or foreign territory id (A7: no existence disclosure). */
export class TerritoryNotFoundError extends DomainError {
  constructor(id: string) {
    super("TERRITORY_NOT_FOUND", `territory ${id} does not exist in this tenant`);
  }
}
/** Territory-level input validation (the code/name shapes, the parent
 * floor, the active patch, the assignment window order, …) — the 422 class. */
export class TerritoryInputInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("TERRITORY_INPUT_INVALID", message, details);
  }
}
/** THE OVERLAP LAW (D-06): the partner/rep's assignment windows must not
 * overlap — the service-layer CHECK with the clear error naming the
 * conflicting window (the SQL floor keeps the exactly-one-target + the
 * window-order shapes; the overlap algebra is a service law). */
export class TerritoryAssignmentOverlapError extends DomainError {
  constructor(details: {
    targetType: "PARTNER" | "REP";
    territoryId: string;
    validFrom: string;
    validTo: string | null;
  }) {
    super(
      "TERRITORY_ASSIGNMENT_OVERLAP",
      `the ${details.targetType === "PARTNER" ? "partner" : "rep"} already holds an overlapping assignment window on this territory ([${details.validFrom} … ${details.validTo ?? "open"}]) — close the existing window first`,
      details,
    );
  }
}
/** The assignment laws: exactly one target per row (partner XOR rep), the
 * removed row must be on THIS territory (the A7-shaped scoping). */
export class TerritoryAssignmentError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("TERRITORY_ASSIGNMENT", message, details);
  }
}
/** Unknown or foreign sales target row (A7). */
export class SalesTargetNotFoundError extends DomainError {
  constructor(id: string) {
    super("SALES_TARGET_NOT_FOUND", `sales target ${id} does not exist in this tenant`);
  }
}
/** Target-level input validation (the axis shapes — a REP requires the
 * user id, a TEAM the label, a TERRITORY the territory id — the period
 * floors, the amount floor, the date/period shape) — the 422 class. */
export class SalesTargetInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("SALES_TARGET_INVALID", message, details);
  }
}

// -- PHASE-060 (W-179 — T-06): rebates (S-05; D-07 + G-75) ----------------------

/** Unknown or foreign rebate agreement version row (A7: no existence
 * disclosure — the id names a version row, never the whole ladder). */
export class RebateAgreementNotFoundError extends DomainError {
  constructor(id: string) {
    super("REBATE_AGREEMENT_NOT_FOUND", `rebate agreement ${id} does not exist in this tenant`);
  }
}
/** Rebate-level input validation (the agreement_no shape, the partner
 * floor, the exactly-one item-or-category scope XOR, the window order,
 * the scale tiers — ordered strictly ascending min_qty, rate 0..100,
 * at most 20 tiers — the date shapes) — the 422 class. */
export class RebateAgreementInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("REBATE_AGREEMENT_INVALID", message, details);
  }
}
/** The agreement's lifecycle law (D-07): the append-only version
 * register — only DRAFT activates, only the ACTIVE version amends (the
 * amendment = a NEW row at row_version + 1 with the previous
 * SUPERSEDED — never an in-place rewrite of an in-force scale) or
 * cancels; SUPERSEDED/CANCELLED rows are immutable history. */
export class RebateAgreementStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("REBATE_AGREEMENT_STATE", message, details);
  }
}
/** Unknown or foreign rebate accrual row (A7). */
export class RebateAccrualNotFoundError extends DomainError {
  constructor(id: string) {
    super("REBATE_ACCRUAL_NOT_FOUND", `rebate accrual ${id} does not exist in this tenant`);
  }
}
/** The accrual register's own laws: the one-row-per-(agreement, period)
 * close (a re-close of an already-accrued period refuses — INV-013's
 * register-side twin; the posting engine's (source, docId, operation)
 * key is the concurrent backstop), the settled/reversed-row immutability,
 * the zero-accrual close (nothing to accrue — no row, no journal). */
export class RebateAccrualStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("REBATE_ACCRUAL_STATE", message, details);
  }
}
/** The settlement laws (D-07): the accrual rows must be open (ACCRUED)
 * and share ONE agreement_no; the reference invoice must be the
 * agreement partner's POSTED invoice (the plane's own BR-004); the
 * settlement rides the existing credit-note plane — the plane's own
 * typed errors (the return window, INV-016, the line shape) surface
 * verbatim, never re-implemented here. */
export class RebateSettlementInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("REBATE_SETTLEMENT_INVALID", message, details);
  }
}

// -- PHASE-060 (W-180 — T-07): the price agreements (S-06/S-18; D-08) --------

/** Unknown or foreign price-agreement row (A7: no existence disclosure). */
export class PriceAgreementNotFoundError extends DomainError {
  constructor(id: string) {
    super("PRICE_AGREEMENT_NOT_FOUND", `price agreement ${id} does not exist in this tenant`);
  }
}
/** Agreement-level input validation (the no shape, the customer-axis XOR
 * — the named partner OR the tier family — the window order, the qty
 * bounds [min, max], the price floor, the priority floor, the item/tier
 * existence) — the 422 class. */
export class PriceAgreementInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("PRICE_AGREEMENT_INVALID", message, details);
  }
}
/** The agreement's lifecycle law: only DRAFT activates; EXPIRED/CANCELLED
 * are immutable history (the priced fields FROZEN — corrections
 * supersede with a new row, never a rewrite). */
export class PriceAgreementStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("PRICE_AGREEMENT_STATE", message, details);
  }
}

// -- PHASE-060 (W-181 — T-08): the price-list formula rules (S-07; D-09) ----

/** Unknown or foreign price-rule row (A7: no existence disclosure). */
export class PriceRuleNotFoundError extends DomainError {
  constructor(id: string) {
    super("PRICE_RULE_NOT_FOUND", `price rule ${id} does not exist in this tenant`);
  }
}
/** Rule-level input validation (the 0203 CHECK floors' service mirrors:
 * the kind shape — COST_PLUS requires the margin, FIXED_MARKUP the markup;
 * the rounding vocabulary; the precision floor 0..6; the position floor;
 * the list/item/category existence) — the 422 class. */
export class PriceRuleInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("PRICE_RULE_INVALID", message, details);
  }
}
/** The rule's lifecycle flag law: the no-op flips refuse (activating an
 * ACTIVE rule, deactivating an inactive one — the explicit state, never
 * an idempotent silence). */
export class PriceRuleStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("PRICE_RULE_STATE", message, details);
  }
}

// -- PHASE-060 (W-182 — T-09): the governed sales channels (S-11; D-10) --

/** Unknown or foreign sales-channel row (A7: no existence disclosure). */
export class SalesChannelNotFoundError extends DomainError {
  constructor(id: string) {
    super("SALES_CHANNEL_NOT_FOUND", `sales channel ${id} does not exist in this tenant`);
  }
}
/** Channel-level input validation (the 0203 CHECK floors' service mirrors:
 * the code shape 1..64 URL-safe, the name shape 1..200, the duplicate
 * code per tenant — the registry key is UNIQUE, the price-list link
 * existence, the inactive-channel binding refusal for NEW documents) —
 * the 422 class. */
export class SalesChannelInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("SALES_CHANNEL_INVALID", message, details);
  }
}
/** The registry's lifecycle flag law: the no-op flips refuse (activating
 * an ACTIVE channel, deactivating an inactive one — the explicit state,
 * never an idempotent silence). */
export class SalesChannelStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("SALES_CHANNEL_STATE", message, details);
  }
}

// -- PHASE-060 (W-184 — T-11): the drop-ship chain (S-21; D-12 + G-76) --

/** Unknown or foreign drop-ship link row (A7: no existence disclosure). */
export class DropShipNotFoundError extends DomainError {
  constructor(id: string) {
    super("DROP_SHIP_NOT_FOUND", `drop-ship link ${id} does not exist in this tenant`);
  }
}
/** Link-level input validation (the order line's own DROP_SHIP flag, the
 * one-link-per-order-line law — the 0204 UNIQUE per tenant, the qty ≤ the
 * line qty floor, the order's currency ≠ the tenant base refusal — the
 * drop-ship PO inherits the order's currency, the supplier existence
 * surfaces through the purchasing plane's own typed errors) — the 422
 * class. */
export class DropShipInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("DROP_SHIP_INVALID", message, details);
  }
}
/** The chain's ladder law (the 0204 status floors' service mirrors): the
 * ship-confirm requires PO_CREATED + an ISSUED PO (the tenant ran their
 * own purchasing workflow); the billing bind requires SHIPPED + a
 * POSTED invoice whose line carries the link's own item; a second
 * ship-confirm on a SHIPPED link refuses (the idempotence law); the
 * cancel refuses on the immutable shipped history. */
export class DropShipStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("DROP_SHIP_STATE", message, details);
  }
}
