import { z } from "zod";

import { DomainError } from "@erp/domain-core";

/**
 * Tenant-settings typed key registry (PHASE-004 T8;
 * CONFIGURATION_ENGINE.md §4 "keys are dot-namespaced `<module>.<name>`
 * with a versioned JSON schema per module; writes are validated
 * server-side. Unknown or unvalidated keys are rejected").
 *
 * PHASE-004 registers the phase-scoped keys (phase §4): locale +
 * numeral system, the onboarding-written keys (fiscal preference,
 * numbering defaults, jurisdiction binding), the provisional
 * `tax.registration.*` pair (migrated by PHASE-009 per
 * expand-migrate-contract), and the support-access opt-in toggle
 * (matrix §7 rule 1). Domain-module keys (sales.*, inventory.*,
 * treasury.*) land with their owning phases — adding a key = phase
 * scope + schema version bump (§4 governance).
 *
 * Reconciliation note (documented in the completion report): the
 * `general.numeral_system` default is `latn` — LOCALIZATION_ARCHITECTURE
 * §7, RTL_AND_LTR §5, CURRENCY_AND_PRECISION §8 and the SA pack example
 * all say `latn` (Western) is the default with `arab` as the display
 * option; the CONFIGURATION_ENGINE table's `arab` default is the
 * minority reading and is corrected in this phase's docs sync.
 */

export interface SettingDefinition {
  readonly key: string;
  readonly schema: z.ZodType<unknown>;
  /** Default written at provisioning when absent. */
  readonly default: unknown;
  readonly description: string;
}

export const SETTINGS_REGISTRY: Readonly<Record<string, SettingDefinition>> = Object.freeze({
  // PHASE-055 (W-85 — T-05, D-10, dated 2026-12-05): THE API RATE-LIMIT
  // WINDOWS — the plan-tiered per-key windows, SETTINGS-PLANE PRODUCT
  // DATA (never scattered literals; the tenant-tunable plane — the write
  // path validates through this very schema, and the limiter's own read
  // re-validates through parseSettingValue: FAIL-CLOSED on a malformed
  // stored row, the typed refusal — never an unbounded pass). The
  // per-minute window is the primary limiter (the 429's Retry-After
  // carries the seconds to its reset); the per-hour window is the
  // sustained-usage bound. The documented defaults — STARTER 60/min +
  // 1,000/hour · BUSINESS 300/min + 5,000/hour · ENTERPRISE 1,200/min +
  // 20,000/hour — are declared product decisions (not tax rates: the
  // no-fabricated-rates law is the TAX plane's own, D-05 — these are the
  // platform's own quotas).
  "api.rate_limit_windows": Object.freeze({
    key: "api.rate_limit_windows",
    schema: z.object({
      STARTER: z.object({
        perMinute: z.number().int().min(1).max(1_000_000),
        perHour: z.number().int().min(1).max(10_000_000),
      }),
      BUSINESS: z.object({
        perMinute: z.number().int().min(1).max(1_000_000),
        perHour: z.number().int().min(1).max(10_000_000),
      }),
      ENTERPRISE: z.object({
        perMinute: z.number().int().min(1).max(1_000_000),
        perHour: z.number().int().min(1).max(10_000_000),
      }),
    }),
    default: {
      STARTER: { perMinute: 60, perHour: 1_000 },
      BUSINESS: { perMinute: 300, perHour: 5_000 },
      ENTERPRISE: { perMinute: 1_200, perHour: 20_000 },
    },
    description:
      "PHASE-055 (W-85, T-05/D-10): the per-key rate-limit windows by tier — the sliding-window counters' limits (the minute/hour pair; the 429's Retry-After carries the seconds to the minute window's reset; the usage surfaces render the same rows verbatim — the DATA-SLOT law).",
  }),
  // PHASE-055 (W-88 — T-08, D-12, dated 2026-12-05): THE WEBHOOK
  // DELIVERY QUOTA — the per-endpoint trailing-hour delivery budget,
  // SETTINGS-PLANE PRODUCT DATA (never scattered literals; the storm
  // guard D-12's own knob). Counted from the delivery ledger's rows (no
  // quota column by design — the budget IS the ledger read); the
  // fan-out reads it through the standing effective-setting merge and
  // re-validates through parseSettingValue: FAIL-CLOSED on a malformed
  // stored row (the W-85 law — never an unbounded pass; the typed
  // refusal degrades the feature, never the platform).
  "api.webhook_quota": Object.freeze({
    key: "api.webhook_quota",
    schema: z.object({
      perEndpointPerHour: z.number().int().min(1).max(1_000_000),
    }),
    default: { perEndpointPerHour: 1000 },
    description:
      "PHASE-055 (W-88, T-08/D-12): the per-endpoint webhook delivery budget — the trailing-hour delivery count an endpoint's fan-out may create before the storm guard skips it (counted from the delivery ledger; fail-closed on a malformed row).",
  }),
  "general.default_locale": Object.freeze({
    key: "general.default_locale",
    schema: z.enum(["ar", "en"]),
    default: "ar",
    description: "Tenant default UI locale (NFR-001; ar = Arabic-first).",
  }),
  "general.numeral_system": Object.freeze({
    key: "general.numeral_system",
    schema: z.enum(["latn", "arab"]),
    default: "latn",
    description: "Display numeral system; ledger amounts stay latn always.",
  }),
  "general.hijri_display": Object.freeze({
    key: "general.hijri_display",
    schema: z.boolean(),
    default: true,
    description: "Display-only Hijri overlay; fiscal years stay Gregorian (A-004).",
  }),
  "fiscal_calendar.start_month": Object.freeze({
    key: "fiscal_calendar.start_month",
    schema: z.number().int().min(1).max(12),
    default: 1,
    description: "Fiscal year start month preference (years/periods created in PHASE-007).",
  }),
  "numbering.defaults": Object.freeze({
    key: "numbering.defaults",
    schema: z.object({
      assign_at: z.enum(["approval", "posting"]).default("posting"),
    }),
    default: { assign_at: "posting" },
    description:
      "BR-029 document-numbering policy default (per-type rows + the numbering service land in PHASE-007).",
  }),
  "platform.support.opt_in": Object.freeze({
    key: "platform.support.opt_in",
    schema: z.boolean(),
    default: false,
    description: "Tenant toggle enabling platform support sessions (matrix §7 rule 1).",
  }),
  // PHASE-024 T4 (ADR-0015 §4 "mandatory-able per role/plan"): the
  // tenant-level MFA policy. mode "plan" (default) inherits the plan's
  // mfa_required_role_keys; mode "custom" overrides it — an explicitly
  // empty custom list makes MFA optional even when the plan mandates it.
  // Enforcement lands in the login flow (423 MFA_REQUIRED with
  // enrollmentRequired until the bootstrap enrollment completes).
  "identity.mfa.policy": Object.freeze({
    key: "identity.mfa.policy",
    schema: z.object({
      mode: z.enum(["plan", "custom"]),
      required_roles: z.array(z.string().min(1).max(100)).max(20),
      // PHASE-058 (W-138 — T-06, D-08 — the additive ladder, the 0172
      // lesson): the tenant-wide enforcement mode + the exception user
      // list. ABSENT (or "optional") rides the shipped plan/custom role
      // resolution UNCHANGED — the additive default; "none" makes MFA
      // optional tenant-wide; "required" mandates it for every user
      // except the listed ids (both passkey and TOTP satisfy).
      enforcement: z.enum(["none", "optional", "required"]).optional(),
      except_user_ids: z.array(z.string().uuid()).max(200).optional(),
    }),
    default: { mode: "plan", required_roles: [] },
    description:
      "MFA enforcement policy: inherit the plan's mandatory roles or override with an explicit tenant list; the additive enforcement ladder (none/optional/required with the exception user list) rides the same object — absent enforcement keeps the shipped behavior unchanged.",
  }),
  // PHASE-058 (W-136 — T-04, CR-28/IN-30): the SCIM group→role rules
  // (D-05 — the provisioning plane's own vocabulary): a group displayName
  // the IdP pushes maps to a platform role key; a group WITHOUT a rule
  // refuses typed at the provisioning seam (never a silent default role).
  "identity.scim.group_roles": Object.freeze({
    key: "identity.scim.group_roles",
    schema: z.record(z.string().min(1).max(200), z.string().min(1).max(100)),
    default: {},
    description:
      "SCIM provisioning rules: the IdP group displayName → the platform role key assigned on user creation (a group without a rule is a typed provisioning refusal).",
  }),
  // PHASE-014 T8: onboarding journey completion state (Journey A steps
  // A1–A9; skip is honest and resumable — the state records exactly where
  // the tenant stopped, never a fabricated "done").
  "platform.onboarding.journey_state": Object.freeze({
    key: "platform.onboarding.journey_state",
    schema: z.object({
      step: z.enum([
        "registered",
        "activity_picked",
        "workspace_provisioned",
        "opening_balances_done",
        "first_item_created",
        "first_customer_created",
        "first_invoice_posted",
        "first_invoice_printed",
        "completed",
        "skipped",
      ]),
      completed_at: z.string().nullable(),
    }),
    default: { step: "registered", completed_at: null },
    description:
      "PHASE-014 Journey A completion tracking (USER_JOURNEYS A1–A9); 'skipped' is resumable, never blocking.",
  }),
  "tax.registration.status": Object.freeze({
    key: "tax.registration.status",
    schema: z.enum(["REGISTERED", "NOT_REGISTERED", "DEREGISTERED"]),
    default: "NOT_REGISTERED",
    description:
      "Provisional tax-registration status (TAX_ENGINE §1); the tax_registrations table (PHASE-009) migrates this key.",
  }),
  "tax.registration.number": Object.freeze({
    key: "tax.registration.number",
    schema: z.string().min(3).max(50),
    default: null,
    description:
      "Provisional tax-registration number (required while status = REGISTERED); migrated by PHASE-009.",
  }),
  "tax.jurisdiction.binding": Object.freeze({
    key: "tax.jurisdiction.binding",
    schema: z.object({
      country_code: z.string().length(2),
      pack_key: z.string().min(2).max(60),
      bound_at: z.string(),
    }),
    default: null,
    description:
      "Provisional primary-jurisdiction pack binding (ADR-0010 concept); the versioned jurisdictions registry (PHASE-009) formalizes it.",
  }),
  "sales.credit_limit_action": Object.freeze({
    key: "sales.credit_limit_action",
    schema: z.enum(["warn", "block", "allow"]),
    default: "warn",
    description:
      "BR-001 posture when a credit sale would exceed the limit or the partner is overdue: warn (default) / block / allow. The enforcement point is sales document approval (PHASE-012); PHASE-006 ships the credit-check interface over opening-balance drafts.",
  }),
  "sales.price_override_allowed": Object.freeze({
    key: "sales.price_override_allowed",
    schema: z.boolean(),
    default: true,
    description:
      "BR-002/BR-003: manual price overrides allowed (ceilings enforced at sales time, PHASE-012). Exposed by the pricing resolution service as an allowance flag.",
  }),
  // PHASE-012 sales keys (BR-004/BR-005/BR-006/BR-007; the phase §2 policy
  // surface).
  "sales.quote_default_validity_days": Object.freeze({
    key: "sales.quote_default_validity_days",
    schema: z.number().int().min(1).max(365),
    default: 30,
    description:
      "BR-006: default quotation validity window in days — an expired quote cannot be accepted or converted; re-issue as a new quotation.",
  }),
  "sales.doc_flow": Object.freeze({
    key: "sales.doc_flow",
    schema: z.enum(["delivery_then_invoice", "invoice_then_delivery"]),
    default: "delivery_then_invoice",
    description:
      "BR-007: the document-chain policy — deliveries may precede invoicing (retail/distribution default) or invoices precede delivery (contracting); both orders are first-class and stock/AR effects post at their own documents.",
  }),
  "sales.cash_autopost": Object.freeze({
    key: "sales.cash_autopost",
    schema: z.boolean(),
    default: false,
    description:
      "BR-005: cash invoices may auto-post on save (the APPROVED→POSTED states still occur, recorded as policy-driven with approved_by = 'policy'); back-office default off — POS terminals set their own (PHASE-016).",
  }),
  "sales.return_window_days": Object.freeze({
    key: "sales.return_window_days",
    schema: z.number().int().min(0).max(3650),
    default: 14,
    description:
      "BR-004: the return window in days for credit notes referencing an invoice (0 = unlimited dates); the invoice reference requirement itself NEVER disables.",
  }),
  "sales.credit_note_standalone_allowed": Object.freeze({
    key: "sales.credit_note_standalone_allowed",
    schema: z.boolean(),
    default: false,
    description:
      "RECEIVABLES_AND_PAYABLES §3.4: standalone credit notes (no stock/revenue reference semantics) only when policy-flagged — default OFF keeps the invoice reference mandatory (BR-004).",
  }),
  // PHASE-031 healthcare keys (§2 item 3 — the claim-ref capture discipline).
  "sales.claim_ref_required_for_insured": Object.freeze({
    key: "sales.claim_ref_required_for_insured",
    schema: z.boolean(),
    default: true,
    description:
      "PHASE-031 healthcare (ED-07): an invoice saved with insurance billing selected but an empty claim ref (sales_invoices.claim_ref, migration 0042) is rejected with the typed CLAIM_REF_REQUIRED error — self-pay invoices save the field null. Default ON is the capture invariant (an insured invoice carries its external insurer reference, exactly what the industry.healthcare manifest ships as its L1 default); an explicit tenant setting (L5) relaxes it. Capture behavior ONLY: the policy never touches posting — claim_ref is metadata that never enters a journal line (INV-022, machine-checked by the negative ledger proof).",
  }),
  "accounting.fx_revaluation_enabled": Object.freeze({
    key: "accounting.fx_revaluation_enabled",
    schema: z.boolean(),
    default: false,
    description:
      "BR-036: optional unrealized FX revaluation run — default OFF; when ON, the dated run posts a self-reversing adjusting pair (G-19).",
  }),
  // PHASE-053 (W-57 — T-08, A-10/D-09, G-70): the intercompany plane's
  // tenant DATA — the partner map + the charge account (both fail-closed
  // typed at the voucher's POST; the voucher register itself records and
  // gates, the engine posts — the 0136 register's own law).
  "accounting.ic_partner_map": Object.freeze({
    key: "accounting.ic_partner_map",
    schema: z.record(z.string().uuid(), z.string().uuid()),
    default: {},
    description:
      "PHASE-053 (W-57, D-09): the intercompany partner map — counterparty tenant id → this tenant's own partner record for that entity (the partner the IC control lines stamp, INV-009). Fail-closed typed IC_PARTNER_UNMAPPED at the voucher's POST when the counterparty is absent from the map.",
  }),
  "accounting.ic_charge_account": Object.freeze({
    key: "accounting.ic_charge_account",
    schema: z.string().uuid().or(z.literal("")),
    default: "",
    description:
      "PHASE-053 (W-57, D-09): this tenant's own allocation account for intercompany voucher legs — the charged side's allocation DR balances its IC AP control; the charging side's allocation CR balances its IC AR control. The empty string is the UNSET sentinel (fail-closed typed IC_CHARGE_ACCOUNT_UNMAPPED at the voucher's POST; never a fallback account).",
  }),
  // PHASE-053 (W-57 — item 18/R-07/D-15): the IC trade plane's tenant
  // DATA — the mirrored-PO defaults + the tolerance rules.
  "accounting.ic_default_branch": Object.freeze({
    key: "accounting.ic_default_branch",
    schema: z.string().uuid().or(z.literal("")),
    default: "",
    description:
      "PHASE-053 (W-57, D-15): the buying tenant's default branch for mirrored intercompany purchase orders. The empty string is the UNSET sentinel (fail-closed typed IC_BRANCH_UNMAPPED at the proposal; never a guessed branch).",
  }),
  "accounting.ic_qty_tolerance_pct": Object.freeze({
    key: "accounting.ic_qty_tolerance_pct",
    schema: z.string().regex(/^\d+\.\d{2,4}$/, "canonical percent decimal string"),
    default: "0.00",
    description:
      "PHASE-053 (W-57, D-15): the quantity-match tolerance between the SO and its mirrored PO, in percent — 0.00 demands the exact quantity; a delta beyond the tolerance refuses the match typed (IC_MATCH_TOLERANCE_EXCEEDED — human review, never a silent match).",
  }),
  "accounting.ic_price_tolerance_pct": Object.freeze({
    key: "accounting.ic_price_tolerance_pct",
    schema: z.string().regex(/^\d+\.\d{2,4}$/, "canonical percent decimal string"),
    default: "0.00",
    description:
      "PHASE-053 (W-57, D-15): the price-match tolerance between the SO and its mirrored PO, in percent — 0.00 demands the exact price; a delta beyond the tolerance refuses the match typed (IC_MATCH_TOLERANCE_EXCEEDED — human review, never a silent match).",
  }),
  // PHASE-008 treasury keys (§2.4/§2.6/§2.7 defaults per BUSINESS_RULES §8).
  // Canonical decimal strings (ADR-0009) — never JS numbers.
  "treasury.petty_cash.single_tx_limit": Object.freeze({
    key: "treasury.petty_cash.single_tx_limit",
    schema: z.string().regex(/^\d+\.\d{4}$/, "canonical 4-dp decimal string"),
    default: "5000.0000",
    description:
      "BR-020 per-transaction petty-cash disbursement cap (PLACEHOLDER default pending the OQ-002 pricing/limits pass — documented in PHASE-008).",
  }),
  "treasury.petty_cash.max_balance": Object.freeze({
    key: "treasury.petty_cash.max_balance",
    schema: z.string().regex(/^\d+\.\d{4}$/, "canonical 4-dp decimal string"),
    default: "20000.0000",
    description:
      "BR-020 petty-cash fund balance cap — inflows beyond it require reimbursement or an accountant override (PLACEHOLDER default pending OQ-002).",
  }),
  "treasury.shift_variance_tolerance": Object.freeze({
    key: "treasury.shift_variance_tolerance",
    schema: z.string().regex(/^\d+\.\d{4}$/, "canonical 4-dp decimal string"),
    default: "0.0000",
    description:
      "BR-021: |counted − expected| at or below this tolerance may auto-post; anything larger requires supervisor id + PIN + reason before close.",
  }),
  "treasury.shift_auto_post_small_variance": Object.freeze({
    key: "treasury.shift_auto_post_small_variance",
    schema: z.boolean(),
    default: true,
    description:
      "BR-021: when true, an explained within-tolerance (or PIN-attested above-tolerance) shift difference posts automatically with the shift as source.",
  }),
  "treasury.shift_supervisor_pin": Object.freeze({
    key: "treasury.shift_supervisor_pin",
    schema: z.string().regex(/^$|^\d{4,8}$/, "4–8 digits, or empty to fail closed"),
    default: "",
    description:
      "BR-021 above-tolerance close attestation PIN. Empty (default) = fail closed: no above-tolerance close is possible until an owner sets a PIN.",
  }),
  "treasury.expense_receipt_threshold": Object.freeze({
    key: "treasury.expense_receipt_threshold",
    schema: z.string().regex(/^\d+\.\d{4}$/, "canonical 4-dp decimal string"),
    default: "0.0000",
    description:
      "BR-023: expense claims at or above this amount require a receipt attachment (0 = always required).",
  }),
  // PHASE-009 tax keys (§2.7 pricing policy; TAX_ENGINE §5 configuration
  // surface). The provisional tax.registration.* keys above stay registered
  // for the expand→dual-read→contract migration window (MIGRATION_STRATEGY
  // §3): the registration service reads/writes tax_registrations and only
  // falls back to them while no row exists.
  "tax.pricing_inclusive_default": Object.freeze({
    key: "tax.pricing_inclusive_default",
    schema: z.boolean(),
    default: false,
    description:
      "PHASE-009 §2.7: default pricing mode for tax resolution — false = prices are net (tax added); true = prices are gross (tax extracted within the same rounding rules). Per-document overrides travel on the sales documents (PHASE-012).",
  }),
  // PHASE-010 inventory keys (BR-013/BR-015; the phase §2.7/§2.10 policy
  // surface). Canonical decimal strings (ADR-0009) — never JS numbers.
  "inventory.allow_negative_stock": Object.freeze({
    key: "inventory.allow_negative_stock",
    schema: z.boolean(),
    default: false,
    description:
      "BR-013: issuing below zero is forbidden by default; when explicitly enabled, issues price at the last known average and reports flag the negative state. The stock ledger balance always holds.",
  }),
  "inventory.count_variance_tolerance": Object.freeze({
    key: "inventory.count_variance_tolerance",
    schema: z.string().regex(/^\d+\.\d{4}$/, "canonical 4-dp decimal string"),
    default: "0.0000",
    description:
      "BR-015: count-variance value impact at or below this tolerance may post with plain approval; anything larger requires a recount or supervisor approval.",
  }),
  // PHASE-015 (CONFIGURATION_ENGINE §4 row; PHASE-015 §4 "Accounting
  // implications" names it an L1-default/L5-override key): FEFO picking for
  // expiry-tracked items. Industry templates set the L1 default via
  // manifest inventory_policy_defaults.fefo_picking (grocery/restaurant
  // true, retail false) — workflow_policies deliberately has NO fefo key.
  "inventory.fefo_for_expiry_items": Object.freeze({
    key: "inventory.fefo_for_expiry_items",
    schema: z.boolean(),
    default: true,
    description:
      "BR-017: expiry-tracked stock issues FEFO (nearest expiry first) as the default pick posture; batch/expiry capture itself is per-item tracking flags.",
  }),
  // PHASE-044 §2.8 (BR-077): the quarantine-status posting policy — the
  // G-43 distinct-account leg is the explicit opt-in (the G-15 mirror:
  // the same-account default posts NOTHING on a status transition).
  "inventory.quarantine_posting": Object.freeze({
    key: "inventory.quarantine_posting",
    schema: z.enum(["off", "distinct"]),
    default: "off",
    description:
      "PHASE-044 §2.8 (G-43/BR-077): 'off' (default) — an AVAILABLE ↔ QUARANTINE transition is a structural slot move with NO journal (the same-account G-15 mirror); 'distinct' — each transition posts the G-43 leg (DR 1290 QUARANTINE_INVENTORY · CR the warehouse INVENTORY at qty × avg cost, the mirror on release), fail-closed PURPOSE_NOT_MAPPED until 1290 is mapped.",
  }),
  // PHASE-011 purchasing keys (BR-009/BR-011/BR-012; the phase §2.5/§2.2
  // policy surface). Canonical decimal strings (ADR-0009).
  "purchasing.allow_po_less_grn": Object.freeze({
    key: "purchasing.allow_po_less_grn",
    schema: z.boolean(),
    default: true,
    description:
      "BR-012: goods receipts without a PO (direct purchase) require an explicit permission and reason; tenants may forbid them entirely by setting this to false.",
  }),
  "purchasing.match.qty_tolerance_pct": Object.freeze({
    key: "purchasing.match.qty_tolerance_pct",
    schema: z.string().regex(/^\d+(\.\d{1,4})?$/, "non-negative decimal string"),
    default: "0",
    description:
      "BR-009: three-way-match quantity tolerance as a percentage — 0 (default) means exact; variances within tolerance auto-pass with the variance recorded.",
  }),
  "purchasing.match.price_tolerance_pct": Object.freeze({
    key: "purchasing.match.price_tolerance_pct",
    schema: z.string().regex(/^\d+(\.\d{1,4})?$/, "non-negative decimal string"),
    default: "0",
    description:
      "BR-009: three-way-match price tolerance as a percentage — 0 (default) means exact; above-tolerance variances require buyer disposition before approval.",
  }),
  "purchasing.duplicate_invoice_behavior": Object.freeze({
    key: "purchasing.duplicate_invoice_behavior",
    schema: z.enum(["block", "warn"]),
    default: "block",
    description:
      "BR-011: a supplier invoice whose (supplier, number, amount) triple already exists is blocked; 'warn' downgrades the same-triple case to a warning (the (supplier, number) different-amount case always warns).",
  }),
  "purchasing.input_vat_default": Object.freeze({
    key: "purchasing.input_vat_default",
    schema: z.enum(["recoverable", "expensed"]),
    default: "recoverable",
    description:
      "PHASE-011 §2.4 (TAX_ENGINE §1): default input-VAT recoverability for eligible STANDARD_RATED supplier-invoice lines — inputs related to exempt supplies are expensed by setting this to 'expensed' or flagging individual lines.",
  }),
  "purchasing.po_approval_threshold": Object.freeze({
    key: "purchasing.po_approval_threshold",
    schema: z.string().regex(/^\d+\.\d{4}$/, "canonical 4-dp decimal string").nullable(),
    default: null,
    description:
      "BR-010: purchase orders above this base-currency gross amount require approval (null = no threshold — the single-owner MVP default).",
  }),
  // PHASE-038 sourcing keys (BR-062/BR-063 + the phase §2 policy
  // surface). The 3-bid rule is a tenant policy: a configurable minimum
  // quote count before award, advisory or enforced (both modes tested).
  "purchasing.rfq.min_quote_count": Object.freeze({
    key: "purchasing.rfq.min_quote_count",
    schema: z.number().int().min(0).max(100),
    default: 0,
    description:
      "BR-062: the minimum number of SUBMITTED supplier quotes required before an RFQ award; 0 (default) disables the floor.",
  }),
  "purchasing.rfq.three_bid_mode": Object.freeze({
    key: "purchasing.rfq.three_bid_mode",
    schema: z.enum(["OFF", "ADVISORY", "ENFORCED"]),
    default: "OFF",
    description:
      "BR-062: the 3-bid rule posture — OFF ignores the minimum, ADVISORY warns (one inbox notification) and lets the award proceed, ENFORCED rejects the award typed when the quote count is below purchasing.rfq.min_quote_count.",
  }),
  // P-04: the approved-vendor-per-item gate on vendor suggestions.
  "purchasing.approved_vendor_list.mode": Object.freeze({
    key: "purchasing.approved_vendor_list.mode",
    schema: z.enum(["OFF", "FLAG", "BLOCK"]),
    default: "OFF",
    description:
      "PHASE-038 (P-04): the approved-vendor-list posture on purchase price resolution — OFF ignores the list, FLAG flags unapproved vendors in the resolved price provenance, BLOCK rejects PO lines whose supplier is not approved for the item.",
  }),
  // P-12 (G-33): the tenant-mapped supplier-advance control account
  // (fail-closed when unmapped — the payroll loan-account precedent).
  "purchasing.supplier_advance_control_account": Object.freeze({
    key: "purchasing.supplier_advance_control_account",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "G-33: the GL account the ADVANCES-TO-SUPPLIERS control posts to (uuid of a tenant gl account); disbursement and application fail typed when unmapped — no fallback account exists.",
  }),
  // P-13 (G-34): the tenant-mapped early-payment discount income account.
  "purchasing.early_discount_income_account": Object.freeze({
    key: "purchasing.early_discount_income_account",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "G-34: the income account early-payment discount captures post to (uuid of a tenant gl account); capture fails typed when unmapped — no fallback account exists.",
  }),
  // PHASE-039 (0055; G-36): the tenant-mapped scrap-loss account a SCRAP
  // return disposition writes off to (fail-closed when unmapped — the
  // supplier-advance control precedent).
  "sales.scrap_loss_account": Object.freeze({
    key: "sales.scrap_loss_account",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "G-36: the expense account scrapped customer-return dispositions write off to (uuid of a tenant gl account); a SCRAP RMA completion fails typed when unmapped — no fallback account exists.",
  }),
  // PHASE-039 (0059; G-38): the tenant-mapped purchase-returns account the
  // supplier-return legs post through (fail-closed when unmapped).
  "purchasing.supplier_return_account": Object.freeze({
    key: "purchasing.supplier_return_account",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "G-38: the account supplier-return shipments debit and the AP credit leg credits (uuid of a tenant gl account); supplier RMA ship/credit fail typed when unmapped — no fallback account exists.",
  }),
  // PHASE-039 (0056; L1-12): the fee item the late-fee invoice's single
  // line carries (fail-closed when unmapped — the scrap-account precedent).
  "sales.late_fee_item": Object.freeze({
    key: "sales.late_fee_item",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "L1-12: the sellable item the late-fee invoice's single line charges on (uuid of a tenant item); a late-fee charge fails typed when unmapped — the fee invoice is never built on a fallback item.",
  }),
  // PHASE-056 (W-101 — D-08): the treasury cash account the provider-settled
  // receipt posts against (the reconciled payment posts through the EXISTING
  // treasury receipt service — the one-posting-engine law; the settlement
  // destination is the tenant's OWN designation, never a guessed account).
  "payments.links.settlement_cash_account": Object.freeze({
    key: "payments.links.settlement_cash_account",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "PHASE-056 (D-08): the treasury cash account (uuid) the provider-settled payment-link receipts post against through the existing receipt service; a provider payment fails typed when unmapped — the posting engine never picks a fallback account (the sales.late_fee_item fail-closed precedent).",
  }),
  // PHASE-039 (0058; G-39): the tenant-mapped collection-commission
  // expense account (fail-closed when unmapped).
  "sales.collection_commission_account": Object.freeze({
    key: "sales.collection_commission_account",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "G-39: the expense account collection-agency commissions debit (uuid of a tenant gl account; the credit leg is AP_CONTROL on the agency partner); commission posting fails typed when unmapped — no fallback account exists.",
  }),
  // PHASE-039 (0057; L1-10): the credit class that behaves exactly like an
  // over-limit block in the BR-001 credit check.
  "sales.credit_block_class": Object.freeze({
    key: "sales.credit_block_class",
    schema: z.enum(["A", "B", "C", "D"]),
    default: "D",
    description:
      "L1-10: the partner credit score class that triggers the BR-001 credit-check posture (reason CREDIT_CLASS_BLOCKED); default D.",
  }),
  // P-11: the banded tolerance surface on the existing matching engine
  // (the flat pct keys above stay the default; bands refine by line
  // amount — no new tables).
  "purchasing.match.tolerance_bands": Object.freeze({
    key: "purchasing.match.tolerance_bands",
    schema: z.array(
      z.object({
        /** Inclusive upper bound of the invoice LINE amount this band governs. */
        maxLineAmount: z.string().regex(/^\d+(\.\d{1,4})?$/, "canonical decimal string"),
        qtyPct: z.string().regex(/^\d+(\.\d{1,4})?$/, "non-negative decimal string"),
        pricePct: z.string().regex(/^\d+(\.\d{1,4})?$/, "non-negative decimal string"),
      }),
    ),
    default: [],
    description:
      "P-11: amount-banded three-way-match tolerances — the first band whose maxLineAmount ≥ the invoice line amount governs that line (empty default = the flat pct keys govern). Example: [{maxLineAmount: '1000.0000', qtyPct: '2', pricePct: '3'}].",
  }),
  // PHASE-018 manufacturing keys (the PHASE-018 §6 policy surface; the
  // food_manufacturing manifest sets the same four as L1 defaults via
  // workflow_policies, and the manufacturing services read them from the
  // resolved effective config's policies map).
  "manufacturing.qc_gate": Object.freeze({
    key: "manufacturing.qc_gate",
    schema: z.enum(["required", "off"]),
    default: "off",
    description:
      "PHASE-018 §4: with 'required' order completion creates the FG batch in QUARANTINED status until a QC inspection releases it (PASS+ACCEPT) or scraps it (FAIL+SCRAP); 'off' (platform default) lands the batch ACTIVE directly — explicit-batch issues on a QUARANTINED batch fail closed (BATCH_QUARANTINED).",
  }),
  "manufacturing.scrap_reason_required": Object.freeze({
    key: "manufacturing.scrap_reason_required",
    schema: z.boolean(),
    default: true,
    description:
      "PHASE-018 §1: production scrap calls (pre-completion WIP scrap and post-completion QC-fail scrap) require a reason code on the DR PRODUCTION_SCRAP journal line.",
  }),
  "manufacturing.fg_batch_expiry_from_shelf_life": Object.freeze({
    key: "manufacturing.fg_batch_expiry_from_shelf_life",
    schema: z.boolean(),
    default: true,
    description:
      "PHASE-018 §1: at order completion the finished-goods batch expiry = completedAt + item.shelf_life_days when the item carries a shelf life.",
  }),
  "manufacturing.consumption_variance_threshold_pct": Object.freeze({
    key: "manufacturing.consumption_variance_threshold_pct",
    schema: z.number().min(0).max(100),
    default: 5,
    description:
      "PHASE-018 §5: after each consumption, cumulative consumed quantity above planned × (1 + threshold/100) flags the order line (over_plan) and raises the stock-category review notification — consumption is never blocked.",
  }),
  "manufacturing.downtime_posting": Object.freeze({
    key: "manufacturing.downtime_posting",
    schema: z.enum(["off", "post"]),
    default: "off",
    description:
      "PHASE-042 §2.7 (BR-070): downtime records are record-only by default ('off' — the availability input of OEE, no ledger effect); 'post' makes closing a record post the non-value cost leg (G-42: DR DOWNTIME_EXPENSE · CR PRODUCTION_OVERHEAD at the work center's rates × idle hours) — the explicit opt-in.",
  }),
  "hr.leave_accrual_posting": Object.freeze({
    key: "hr.leave_accrual_posting",
    schema: z.enum(["off", "post"]),
    default: "off",
    description:
      "PHASE-045 (G-50, BR-055 discipline): the period-end leave-accrual posting is OFF by default — no fabricated ledger effect; 'post' lets the leave officer post the period's earned-leave value (DR SALARIES_EXPENSE · CR SALARIES_PAYABLE at the monthly slice days × basic/30 — the 029 EOS daily-rate convention) through the engine, exactly-once per (type, period month).",
  }),
  // PHASE-046 (D-08 — the variable-line knobs, the BR-055 discipline): the
  // two deduction gates are OFF by default — no employee's pay is docked
  // until the tenant explicitly turns the gate on. The overtime hourly
  // divisor (payroll.variable.overtime_hours_per_day) is a TENANT SETTING
  // with NO default (the hr.overtime.weekend_days precedent): while unset
  // the overtime line lands UNPRICED with an explicit run warning, never
  // a fabricated rate.
  "payroll.variable.absence_deduction": Object.freeze({
    key: "payroll.variable.absence_deduction",
    schema: z.enum(["off", "on"]),
    default: "off",
    description:
      "PHASE-046 (D-08, BR-055): the absence deduction is OFF by default — the feed's absenceDays never dock pay until the tenant turns the gate on (then: absenceDays × basic/30, exact 4dp, folded into the INV-025 deductions).",
  }),
  "payroll.variable.late_deduction": Object.freeze({
    key: "payroll.variable.late_deduction",
    schema: z.enum(["off", "on"]),
    default: "off",
    description:
      "PHASE-046 (D-08, BR-055): the late-arrival deduction is OFF by default — the feed's lateMinutes never dock pay until the tenant turns the gate on (then: lateMinutes × basic/30/hoursPerDay/60, exact 4dp, folded into the INV-025 deductions).",
  }),
  // PHASE-046 (W-4, T-08/IN-06 — the GOSI integration-profile READINESS
  // surface): the tenant's GOSI establishment number. NO default ships (the
  // BR-055 discipline — the platform fabricates no authority identifiers);
  // while unset the remittance export carries the honest not-configured
  // note, never a refusal (readiness only — IN-06: the export + the
  // PHASE-055 integration platform are the path; NO live-government-API
  // claim exists anywhere). The null default is pin-neutral by construction
  // (a null value is omitted from the §5 policies map — precedence.ts).
  "payroll.statutory.gosi_establishment_no": Object.freeze({
    key: "payroll.statutory.gosi_establishment_no",
    schema: z.string().min(1).max(40).nullable(),
    default: null,
    description:
      "PHASE-046 (T-08, IN-06): the tenant's GOSI establishment number (الرقم المنشأة لدى التأمينات الاجتماعية) for the remittance-ready export header. NO default — while unset the export honestly states the not-configured state (readiness only; no live government API — the integration platform is PHASE-055).",
  }),
  // PHASE-019 professional-services keys (the §9 policy surface; the
  // professional_services manifest sets the six as L1 defaults via
  // workflow_policies, and the crm services read them from the resolved
  // effective config's policies map).
  "crm.contract_billing_mode": Object.freeze({
    key: "crm.contract_billing_mode",
    schema: z.enum(["retainer_or_milestones", "retainer", "milestones", "hourly"]),
    default: "retainer_or_milestones",
    description:
      "PHASE-019 §9: the fee-model family (retainer / milestones / hourly; the combined retainer_or_milestones default) — gates the schedule grid the contract editor expands.",
  }),
  "crm.time_entries_require_case": Object.freeze({
    key: "crm.time_entries_require_case",
    schema: z.boolean(),
    default: true,
    description:
      "PHASE-019 §6: recording a time entry requires a project (case) — typed TIME_ENTRY_CASE_REQUIRED; off allows non-project time.",
  }),
  "crm.unbilled_time_review_before_invoice": Object.freeze({
    key: "crm.unbilled_time_review_before_invoice",
    schema: z.boolean(),
    default: true,
    description:
      "PHASE-019 §6: the weekly review (DRAFT → APPROVED) gates billing — only APPROVED time entries are pullable into an invoice.",
  }),
  "crm.invoice_approval_required": Object.freeze({
    key: "crm.invoice_approval_required",
    schema: z.boolean(),
    default: true,
    description:
      "PHASE-019 §5: recurring-billing drafts stay DRAFT for manual approve+post (BR-034 SoD); off auto-submits them to PENDING_APPROVAL, never auto-posts.",
  }),
  "crm.invoice_numbering_per_series": Object.freeze({
    key: "crm.invoice_numbering_per_series",
    schema: z.boolean(),
    default: false,
    description:
      "PHASE-019 §9 documented posture v1: numbering stays the standard series (no per-contract-series fork); informational key, ships false.",
  }),
  "crm.narrative_required_on_time_billing": Object.freeze({
    key: "crm.narrative_required_on_time_billing",
    schema: z.boolean(),
    default: true,
    description:
      "PHASE-019 §5: hourly billing pulls only entries with a non-empty narrative (the honest timeslip); empty-narrative entries are listed needsNarrative and skipped.",
  }),
  // PHASE-019 platform-only key (§9): NOT in the manifest — the advance
  // deferral reclass is a tenant-level L5 decision (golden tests set it
  // true); services read it via readEffectiveSetting.
  "crm.defer_advance_recognition": Object.freeze({
    key: "crm.defer_advance_recognition",
    schema: z.boolean(),
    default: false,
    description:
      "PHASE-019 §4: when true, tagging a contract advance posts the reclass journal (DR AR control · CR DEFERRED_REVENUE, projectId-stamped) and posting a contract invoice releases it (DR DEFERRED · CR AR, allocated); false (platform default) keeps advances as plain on-account credits (BR-027 pure link-only).",
  }),
  // PHASE-028 budgeting control keys (BR-051 — the advisory-by-default
  // policy surface; DR-004 option A): mode ADVISORY (default) warns at/over
  // budget on DRAFT-stage saves; ENFORCE_DRAFT is the explicit tenant
  // opt-in that blocks ONLY the DRAFT save with a typed, audited
  // BUDGET_EXCEEDED reason — never a posted document, never the engine.
  // PHASE-053 (W-53 — A-11, the owner's approval 2026-11-30; DR-004's
  // dated amendment): ENFORCE_POSTING extends the opt-in to the posting
  // plane — per-account only (an account with no ACTIVE budget row is
  // never blocked), typed + audited (budgeting.posting_block), the PURE
  // engine still budget-free (the guard lives at the application layer).
  "budgeting.controls.mode": Object.freeze({
    key: "budgeting.controls.mode",
    schema: z.enum(["ADVISORY", "ENFORCE_DRAFT", "ENFORCE_POSTING"]),
    default: "ADVISORY",
    description:
      "PHASE-028 BR-051 (amended PHASE-053 A-11): budget controls are advisory by default (over-budget DRAFT saves succeed with a warning); ENFORCE_DRAFT is the explicit hard-block opt-in at the DRAFT-stage save/approval step with a typed, visible, audited BUDGET_EXCEEDED reason; ENFORCE_POSTING (PHASE-053) additionally enforces the availability at posting time — per-account only (accounts without an ACTIVE budget row are never blocked), never a global ledger gate, the refusal typed and audited / نمط رقابة الموازنة: استشاري افتراضيًا، أو حجب صريح عند حفظ المسودة، أو إلزام متاحية الموازنة عند الترحيل لكل حساب مزوَّد بموازنة نشطة فقط",
  }),
  "budgeting.controls.warn_threshold_percent": Object.freeze({
    key: "budgeting.controls.warn_threshold_percent",
    schema: z.number().int().min(1).max(1000),
    default: 100,
    description:
      "PHASE-028 BR-051: the at/over-budget warning threshold in percent of the period line (100 = warn at parity; PLACEHOLDER default pending the OQ-002 pricing pass) — evaluation only, the ledger is never blocked by budgets.",
  }),
  // PHASE-029 payroll policy keys (BR-054/BR-055 — the tenant-policy
  // surface; DR-005/ED-05). The loan cap default is 25% PLACEHOLDER (the
  // OQ-002 family — documented, never silent); the loan control account
  // and the EOS accrual basis ship NULL on purpose: an EXPLICIT tenant
  // value is required (LOAN_ACCOUNT_UNMAPPED / the accrual stays off) —
  // the platform fabricates no jurisdiction rates (BR-055).
  "payroll.loans.max_deduction_percent": Object.freeze({
    key: "payroll.loans.max_deduction_percent",
    schema: z.number().int().min(1).max(90),
    default: 25,
    description:
      "PHASE-029 BR-054: the per-period loan-deduction cap as a percent of the employee's net (run lines clamp above-cap schedules with an explicit warning; net-floor never negative). PLACEHOLDER default 25 pending the OQ-002 pricing pass.",
  }),
  "payroll.loans.control_account_id": Object.freeze({
    key: "payroll.loans.control_account_id",
    schema: z.string().uuid().nullable(),
    default: null,
    description:
      "PHASE-029 item 5: the tenant-mapped employee-loan control account (سلف الموظفين). NULL = unmapped (loan disbursement/deduction flows die typed LOAN_ACCOUNT_UNMAPPED) — deliberately NOT a canonical CoA purpose (the §E list stays closed); the tenant maps their own account.",
  }),
  "payroll.eos.enabled": Object.freeze({
    key: "payroll.eos.enabled",
    schema: z.boolean(),
    default: false,
    description:
      "PHASE-029 BR-055: the end-of-service provision toggle — disabled by default; enabling WITHOUT an explicit accrual basis is rejected (EOS_BASIS_REQUIRED).",
  }),
  "payroll.eos.accrual_days_per_service_year": Object.freeze({
    key: "payroll.eos.accrual_days_per_service_year",
    schema: z.number().int().min(0).max(365).nullable(),
    default: null,
    description:
      "PHASE-029 BR-055: the tenant's EOS accrual basis in days per service year. NO default ships — an explicit tenant value is required to enable accrual (the platform fabricates no jurisdiction rates; onboarding templates may pre-create empty component shells with documentation pointers, never rates).",
  }),
  // PHASE-048 (CR-18, the W-8 foundation wave, 2026-11-20 — D-11/R-04,
  // the v3.2/CR-50 addition): the IAS 23 borrowing-costs capitalization
  // rate register — the plan D-02's "config row" (NOT a table; the
  // gosi_establishment_no no-default precedent). REQUIRES_VERIFICATION
  // is the law: NO rate ships, NO default ships — the posting (W-14)
  // refuses while the register is unset or unverified (red line 5: no
  // fabricated compliance content). The tenant enters the weighted-
  // average rate WITH the source evidence and the explicit verified
  // flag; the register is pin-neutral by construction (a null default
  // is omitted from the §5 policies map — precedence.ts).
  "projects.ias23_capitalization_rate": Object.freeze({
    key: "projects.ias23_capitalization_rate",
    schema: z
      .object({
        rate: z.number().min(0).max(1),
        source_evidence: z.string().min(1).max(500),
        verified: z.literal(true),
      })
      .nullable(),
    default: null,
    description:
      "PHASE-048 (D-11/R-04 — IAS 23, added by v3.2/CR-50): the tenant's borrowing-costs capitalization rate register — the weighted-average rate over borrowings for qualifying construction assets, entered WITH source evidence (the citation/text the rate derives from) and the explicit verified:true acknowledgement. REQUIRES_VERIFICATION: while unset (null) or unverified the capitalization posting REFUSES (the W-14 engine's typed law — never a fabricated rate); the qualifying window is driven by the WBS schedule start/end.",
  }),
  // PHASE-048 (W-9 — T-07/D-05, 2026-11-20): the labor cost-rate divisor —
  // the tenant's standard monthly hours the hourly employee cost rate
  // derives from (monthly employer cost ÷ standard hours, the rate
  // snapshotted at valuation — D-01: payroll read-only). NO default ships
  // (the payroll.variable.overtime_hours_per_day precedent): while unset
  // the labor collector lands the entry UNPRICED with the explicit
  // warning — never a fabricated rate (red line 5). Pin-neutral by
  // construction (null default omitted from the §5 policies map).
  "projects.labor_standard_monthly_hours": Object.freeze({
    key: "projects.labor_standard_monthly_hours",
    schema: z.number().int().min(1).max(744).nullable(),
    default: null,
    description:
      "PHASE-048 (W-9, D-05/D-01): the tenant's standard monthly hours — the divisor the hourly employee cost rate derives from (the ACTIVE salary structure's monthly employer cost ÷ this divisor, read-only from the payroll data; the rate is snapshotted at valuation). NO default: while unset the labor actual collector lands entries UNPRICED with the explicit warning (the overtime_hours_per_day precedent — never a fabricated rate).",
  }),
  // PHASE-048 (W-9 — T-07/D-05, 2026-11-20): the overhead distributor —
  // the tenant-configured allocation driver + the indirect-cost pool
  // accounts. The collector reads the pool (the accounts' net GL carry)
  // and distributes it over the projects by the driver share
  // (LABOR_HOURS = the approved-class WBS-dimensioned hours;
  // DIRECT_COST = labor + materials + subcontract). NO default ships:
  // while unset the overhead leg is the honest zero with the degraded
  // note (red line 5 — no fabricated allocation). Pin-neutral by
  // construction (a structured setting never enters the §5 flat map;
  // null is omitted).
  "projects.overhead_distributor": Object.freeze({
    key: "projects.overhead_distributor",
    schema: z
      .object({
        driver: z.enum(["LABOR_HOURS", "DIRECT_COST"]),
        pool_account_ids: z.array(z.string().uuid()).min(1).max(50),
      })
      .nullable(),
    default: null,
    description:
      "PHASE-048 (W-9, D-05): the tenant's overhead distributor — the allocation driver (LABOR_HOURS or DIRECT_COST) and the indirect-cost pool accounts whose net GL carry distributes over the projects by the driver share (exact 4-dp arithmetic, one half-up rounding per project — the posting reads the SAME fold). While unset (null) the overhead actual is the honest zero with the degraded note, never a fabricated allocation.",
  }),
  // PHASE-048 (W-12 — T-13/D-12, BR-096): the field-service SLA targets —
  // the tenant's response/resolution target hours the single clock
  // service evaluates against. NO default ships (the ias23 register
  // precedent): while unset (null) the SLA evaluation reports the honest
  // NO_TARGET absence — never a fabricated target and never a breach
  // claim (red line 5's fail-closed reading); a malformed register is
  // the typed refusal. Pin-neutral by construction (null default omitted
  // from the §5 policies map).
  "projects.fieldservice_sla_targets": Object.freeze({
    key: "projects.fieldservice_sla_targets",
    schema: z
      .object({
        response_target_hours: z.number().min(0.01).max(8760),
        resolution_target_hours: z.number().min(0.01).max(8760),
      })
      .nullable(),
    default: null,
    description:
      "PHASE-048 (W-12, D-12/BR-096): the tenant's field-service SLA targets — the response clock (dispatch → first response) and the resolution clock (dispatch → completion) target HOURS (fractional hours allowed, e.g. 1.5 = 90 minutes). Both clocks are pause-aware (the paused time never counts). While unset (null) the evaluation reports the honest NO_TARGET absence and asserts no breach — never a fabricated target (red line 5).",
  }),
  // PHASE-049 (W-19 — T-12, D-10): THE FIRST 049 SETTINGS KEYS — the
  // asset-expiry sweep's threshold ladder (the owner's W-19 order: «مفاتيح
  // عتبات الكنس — أول مفاتيح settings في 049»). The documented fail-closed
  // default [30,7,0] (red line 5: tenant-configurable DATA, never
  // hard-coded law — the 0099 hr_alert_jobs precedent's thresholds, now on
  // the typed settings registry); the pure normalize fold (integer ≥ 0,
  // dedup, sort descending; an empty/garbage residue reads as the default
  // — a tenant who registers garbage never silently disables the sweep)
  // is the fixed_assets domain's, unit-tested FIRST. One ladder governs
  // all four classes (warranty, insurance, license, inspection — the
  // inspection class is the R-10 fleet-light fourth, used where a tenant
  // tracks it). Written through the sweep's typed config surface (the
  // assets.expiry.manage key) or the generic tenancy settings write.
  "assets.expiry_sweep_thresholds": Object.freeze({
    key: "assets.expiry_sweep_thresholds",
    schema: z
      .array(z.number().int().min(0))
      .min(1)
      .max(12),
    default: [30, 7, 0],
    description:
      "PHASE-049 (W-19, D-10): the asset-expiry sweep's threshold ladder — the day-values before each expiry date at which the sweep alerts (the documented default [30,7,0]; the dedupe is per asset per class per threshold pass, so an item descends band by band across nights). One ladder governs all four classes: warranty, insurance, license, inspection.",
  }),
  // PHASE-050 (W-26 — T-08, D-08): THE FIRST 050 SETTINGS KEYS — the
  // quality-calibration-due sweep's threshold ladder (the 0111
  // precedent's own settings keys, the owner's standing order that the
  // expiry-sweep pattern extends to calibration due dates). The
  // documented fail-closed default [30,7,0] (tenant-configurable DATA,
  // never hard-coded law); the pure normalize fold lives in the quality
  // module's own domain (calibration-sweep-math — this module's own
  // home, no cross-module domain import); the dedupe is per instrument
  // per window per due-date cycle, so an instrument descends band by
  // band across nights AND re-alerts in its next calibration cycle
  // (the day axis is the due date the alert names — never the current
  // day; the convergence law holds within a cycle).
  "quality.calibration_sweep_thresholds": Object.freeze({
    key: "quality.calibration_sweep_thresholds",
    schema: z
      .array(z.number().int().min(0))
      .min(1)
      .max(12),
    default: [30, 7, 0],
    description:
      "PHASE-050 (W-26, T-08/D-08): the quality-calibration-due sweep's threshold ladder — the day-values before each instrument's calibration due date at which the sweep alerts (the documented default [30,7,0]; the dedupe is per instrument per threshold pass per due-date cycle, so an instrument descends band by band across nights and re-alerts after each re-calibration). One ladder governs every instrument asset.",
  }),
  // PHASE-051 (W-34 — T-06, D-09): THE FIRST 051 TRADE SETTINGS KEYS —
  // the trade-expiry-sweep's threshold ladder (the 0111/calibration
  // pattern's 051 extension, BR-105's own dependency). The documented
  // fail-closed default [30,14,7,1] — BR-105's own ladder (the phase
  // doc §2's verbatim days; red line 5: tenant-configurable DATA, never
  // hard-coded law); the pure normalize fold lives in the trade
  // module's own domain (lc-sweep-math — this module's own home, no
  // cross-module domain import); the dedupe is per LC per threshold
  // pass per expiry-date cycle, so an LC descends band by band across
  // nights AND re-alerts after each validity amendment (the day axis is
  // the expiry date the alert names — never the current day; the
  // convergence law holds within a cycle); the discrepancy family rides
  // the same axes with its own marker.
  "trade.lc_expiry_sweep_thresholds": Object.freeze({
    key: "trade.lc_expiry_sweep_thresholds",
    schema: z
      .array(z.number().int().min(0))
      .min(1)
      .max(12),
    default: [30, 14, 7, 1],
    description:
      "PHASE-051 (W-34, T-06/D-09): the trade-expiry-sweep's threshold ladder — the day-values before each letter of credit's expiry date at which the sweep alerts (BR-105's own documented default [30,14,7,1]; the dedupe is per LC per threshold pass per expiry-date cycle, so an instrument descends band by band across nights and re-alerts after each validity amendment). One ladder governs every LC; the discrepancy alerts ride the same bands.",
  }),
  // PHASE-052 (W-45 — T-04, D-08): THE FIRST 052 WORKFLOW SETTINGS KEY —
  // the escalation sweep's recurring-reminder cadence (the 0111/
  // calibration/trade pattern's 052 extension, acceptance #5's own
  // dependency). The documented fail-closed default [24] — ONE reminder
  // per breached step, one day (24h) after the due instant (the
  // DEFAULT_ESCALATION_REMINDER_HOURS constant's own declaration, the
  // 0099 precedent's one-source law); the pure normalize fold lives in
  // the workflow module's own domain (sla-fold — this module's own
  // home, no cross-module domain import); the garbage never disables
  // (an empty or garbage residue reads as the documented default —
  // the fail-closed direction, the lc-sweep-math precedent verbatim).
  "workflow.escalation_reminder_hours": Object.freeze({
    key: "workflow.escalation_reminder_hours",
    schema: z
      .array(z.number().int().min(1))
      .min(1)
      .max(12),
    default: [24],
    description:
      "PHASE-052 (W-45, T-04/D-08): the workflow-escalation-sweep's recurring-reminder cadence — the hour-values after a breached step's due instant at which the sweep reminds the assignee (the documented fail-closed default [24]: one reminder per breached step, one day after the due instant; the escalation event's structural dedupe is per step per kind per due-date cycle, so re-runs, the nightly cron, and a raced concurrent pass all converge within a cycle).",
  }),
  // PHASE-052 (W-47 — T-07's rules half, UX-13): THE RULES-ENGINE ALERT
  // RULES — the configurable threshold/condition rules the bus consumer
  // evaluates at every chain open (raising the matching alerts into the
  // notifications inbox — never a parallel evaluation path: the D-06
  // fold is the conditions' one validator, the engine's own context
  // assembly the one reader). The ENVELOPE's shape is this schema's own
  // law (the name, the audience, the severity, and that the conditions
  // field is a present object); the CONDITIONS' shape is the workflow
  // domain's own (the alert-rules fold normalizes fail-closed — a
  // malformed rule is dropped, never an alert, never a crash of the
  // emitting request). The documented default [] — the plane is OPT-IN
  // by configuration: a tenant who configures nothing gets no alerts.
  "workflow.alert_rules": Object.freeze({
    key: "workflow.alert_rules",
    schema: z
      .array(
        z.object({
          name: z.string().min(1).max(200),
          conditions: z.record(z.string(), z.unknown()),
          audience: z.enum(["owner", "creator"]).default("owner"),
          severity: z.enum(["info", "warning"]).default("warning"),
        }),
      )
      .max(20),
    default: [],
    description:
      "PHASE-052 (W-47, T-07's rules half — UX-13): the rules-engine alert rules — the configurable threshold/condition rules evaluated at every workflow chain open (the D-06 condition shape on amountBase/departmentId/customFields/native, the same context the chain's own entry conditions saw); a matching rule raises one inbox alert to its audience (the tenant owner or the document's creator) with the rule's severity. The default [] is the documented opt-in: no rules configured, no alerts.",
  }),
  // PHASE-061 (W-198 — T-06, D-15): THE E-RECEIPT DEFAULT TOGGLE — the
  // tenant-level default the checkout resolves when a sale carries NO
  // explicit eReceipt field (the sale's own field always wins — the
  // per-sale toggle; this row is the honest settings re-bind the plan's
  // §0b disclosed: a tenant_settings row, never a column). The
  // documented fail-closed default "NONE" — a tenant that configures
  // nothing never sends an e-receipt; the cashier's per-sale toggle
  // opts in. The e-receipt sends are TRANSACTIONAL (no consent purpose
  // ever declared — the 058 seam's own letter).
  "pos.e_receipt_default": Object.freeze({
    key: "pos.e_receipt_default",
    schema: z.enum(["NONE", "EMAIL", "WHATSAPP", "BOTH"]),
    default: "NONE",
    description:
      "PHASE-061 (W-198, T-06/D-15): the POS e-receipt default toggle — the tenant-level default resolved when a counter sale carries no explicit eReceipt field (the per-sale field wins; this row is the fallback). The documented default NONE (fail-closed): no e-receipt without the cashier's toggle or this setting. The dispatch rides the 041 channel ports (BR-067) with the POS_E_RECEIPT source type; the sends are transactional — never a consent-marketing send.",
  }),
  // PHASE-061 (W-201 — T-10, D-12/D-15): THE SCALE PREFIX RULES — the
  // per-tenant EAN-13 weight-barcode prefix rules (the D-15 honest
  // re-bind: a tenant_settings row, NEVER a table). The documented
  // default [] is the opt-in floor: a tenant that configures nothing
  // parses NOTHING — every scanned 13-digit code falls to the standing
  // SKU/barcode lookup (the parse plane never intercepts an unconfigured
  // tenant's scans).
  "pos.scale_prefix_rules": Object.freeze({
    key: "pos.scale_prefix_rules",
    schema: z
      .array(
        z.object({
          // The leading 2-digit system code (e.g. "20", "21", "29").
          prefix: z.string().regex(/^\d{2}$/, "a 2-digit system prefix"),
          // The embedded field: WEIGHT (grams → qty) or PRICE (cents → the line's own price).
          embedded: z.enum(["WEIGHT", "PRICE"]),
          // The divisor: 1000 (grams → qty) · 100 (price-cents → currency).
          divisor: z.number().int().positive(),
          // The item-code window: 5 digits (a 5-digit embedded value) or 6 (a 4-digit one).
          itemCodeDigits: z.union([z.literal(5), z.literal(6)]),
        }),
      )
      .max(10),
    default: [],
    description:
      "PHASE-061 (W-201, T-10/D-12): the scale prefix rules — the tenant's configured EAN-13 weight-barcode prefixes (prefix(2) + item code(5|6) + embedded value(5|4) + GTIN check digit). A scanned 13-digit code matching a configured prefix parses to a priced POS line (WEIGHT: qty = grams ÷ divisor at the item's price; PRICE: the embedded cents ÷ divisor as the line's own price at qty 1); anything else falls back to the standing lookup. The item code resolves through the items' barcodes first, the sku fallback.",
  }),
  // PHASE-061 (W-204 — T-14, D-13): THE OFFLINE REDEMPTION CEILING — the
  // documented cap the OFFLINE CLIENT enforces as a UI floor (the phase
  // doc §7's mitigation); the SERVER NEVER TRUSTS it — the server-side
  // floors are INV-044's re-validation + AUTO-REVERSAL inside the sale's
  // UoW at submitOffline (D-13). A client ceiling is UX, never a control.
  // The default null = NO tenant-configured ceiling (the honest opt-in
  // posture: the registers stay online-first, the device never holds a
  // balance copy — D-17); a NULL default is PIN-NEUTRAL to the golden
  // effective-config hashes (null defaults are omitted from the resolved
  // policies map — the precedence law).
  "pos.offline_redemption_ceiling": Object.freeze({
    key: "pos.offline_redemption_ceiling",
    schema: z
      .string()
      .regex(/^\d+\.\d{4}$/, "canonical 4-dp decimal string")
      .nullable(),
    default: null,
    description:
      "PHASE-061 (W-204, T-14/D-13): the offline redemption ceiling — the tenant's documented cap on the total gift-card + loyalty tender value a single offline POS session may accept. The OFFLINE CLIENT enforces it as a UI floor (the tender builder refuses beyond the cap while offline); the SERVER never trusts it — the server-side floors are INV-044's re-validation and AUTO-REVERSAL at submitOffline. Default null = no tenant-configured ceiling.",
  }),
});

export const SETTING_KEYS: readonly string[] = Object.keys(SETTINGS_REGISTRY);

/** Unknown or unvalidated setting key/value (fail loud, §4). */
export class UnknownSettingKeyError extends DomainError {
  constructor(key: string) {
    super(
      "tenancy/unknown-setting-key",
      `Unknown tenant setting key: ${key} (CONFIGURATION_ENGINE §4 — keys are schema-registered)`,
    );
  }
}

export class InvalidSettingValueError extends DomainError {
  constructor(key: string, message: string) {
    super(
      "tenancy/invalid-setting-value",
      `Invalid value for tenant setting ${key}: ${message}`,
    );
  }
}

/** Validate a settings write; throws the typed §4 errors on failure. */
export function parseSettingValue(key: string, value: unknown): unknown {
  const definition = SETTINGS_REGISTRY[key];
  if (definition === undefined) {
    throw new UnknownSettingKeyError(key);
  }
  const parsed = definition.schema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new InvalidSettingValueError(
      key,
      issue === undefined ? "schema validation failed" : `${issue.message} at ${issue.path.join(".")}`,
    );
  }
  return parsed.data;
}

/**
 * Registration-time cross-key rule (TAX_ENGINE §1): a REGISTERED tenant
 * must carry a registration number; NOT_REGISTERED/DEREGISTERED must not.
 */
export function validateTaxRegistrationPair(
  status: string,
  number: string | null,
): void {
  if (status === "REGISTERED" && (number === null || number.length === 0)) {
    throw new InvalidSettingValueError(
      "tax.registration.number",
      "a registration number is required while tax.registration.status = REGISTERED",
    );
  }
  if (status !== "REGISTERED" && number !== null && number.length > 0) {
    throw new InvalidSettingValueError(
      "tax.registration.number",
      "a registration number is only valid while tax.registration.status = REGISTERED",
    );
  }
}
