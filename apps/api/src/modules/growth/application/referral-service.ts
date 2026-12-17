/**
 * PHASE-065 (W-269 — T-02 — CR-35, the referral engine): the referral
 * service — THE CODE→SIGNUP→CREDIT→INVOICE LOOP's own application
 * service (the master plan's D-07 credit-ledger law + D-08 attribution
 * law; the work order's deliverable set):
 *
 * - `generateCode` — the platform-console act (growth.referrals.manage,
 *   the console routes ride their own console waves): a cryptographically
 *   random code from the UNAMBIGUOUS alphabet over the shape floor
 *   ^[A-Z0-9]{6,24}$, the global-unique pre-check + the bounded
 *   regeneration. Exposed through the service only this wave (the
 *   keys-seed-first discipline: zero console routes before their wave).
 * - `attributeSignup` — THE ATTRIBUTION ACT (D-08): the anonymous
 *   register seam's code resolves through the 0240 pre-GUC definer
 *   projection (ACTIVE floor at the function), then ONE append-only
 *   grant line to the REFERRER tenant + the redemption increment —
 *   entered per-operation on the platform UoW (withTenantOnTx — the
 *   registration service's own cross-plane pattern), IDEMPOTENT per
 *   signup (the code × attributed-tenant pre-check returns the existing
 *   state, never a second grant).
 * - `balance` — THE SUM FOLD (D-07): grants positive − applications
 *   negative over the tenant's own ledger, a canonical numeric string
 *   (never a JS float, never a mutated balance column).
 * - `applyToInvoice` — THE APPLICATION ACT (D-07): the FULL-COVERAGE
 *   reading over the EXISTING billing seam — the negative ledger line
 *   lands first (paidReference = its id), then the payment records
 *   through the caller-bound settle port (the EXISTING
 *   settleFromInvoice path — the growth module owns NO settlement code
 *   of its own, the second-engine prohibition held structurally), then
 *   the billing_events application row on the existing append-only
 *   trail. A zero balance is a zero-overhead no-op; a partial balance
 *   (the engine settles invoices whole — OPEN→PAID only) preserves the
 *   credit for a covered invoice; a currency mismatch never converts.
 *   The plans/price tables are NEVER touched.
 */
import { randomInt } from "node:crypto";

import { Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import {
  withPlatformScope,
  withTenantOnTx,
  requireTenantContext,
} from "../../../infra/db/tenant-context";
import { childLogger } from "../../../infra/observability/logger";
import { SubscriptionInvoiceNotFoundError } from "../../tenancy/domain/subscription-errors";
import * as billingStore from "../../tenancy/infrastructure/billing.store";
import * as store from "../infrastructure/growth.store";
import {
  InvalidReferralCodeConfigError,
  ReferralCodeExhaustedError,
  ReferralCodeNotFoundError,
} from "../domain/growth-errors";
import {
  REFERRAL_CODE_ALPHABET,
  REFERRAL_CODE_LENGTH,
  REFERRAL_CODE_MAX_ATTEMPTS,
  REFERRAL_CREDIT_AMOUNT,
  REFERRAL_CREDIT_CURRENCY,
  REFERRAL_GRANT_ACTOR,
} from "./growth-config";

const log = childLogger({ module: "growth-referrals" });

/** The public code shape floor (0236's CHECK, mirrored at the service). */
export const REFERRAL_CODE_SHAPE = /^[A-Z0-9]{6,24}$/;

/**
 * One cryptographically random code from the unambiguous alphabet —
 * the pure arm (the shape test's own surface; crypto-seeded, never a
 * Math.random float).
 */
export function generateReferralCodeValue(): string {
  let code = "";
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i += 1) {
    code += REFERRAL_CODE_ALPHABET[randomInt(REFERRAL_CODE_ALPHABET.length)]!;
  }
  return code;
}

export interface GenerateCodeInput {
  /** The referrer tenant the console act targets (the platform plane's
   * own input — never derivable from the anonymous surface). */
  tenantId: string;
  label?: string | null;
  /** NULL = unlimited redemptions (the register's own reading). */
  maxRedemptions?: number | null;
}

export interface AttributionInput {
  referralCode: string;
  newTenantId: string;
}

export interface AttributionOutcome {
  /** false = the IDEMPOTENT no-op (the grant pair already exists). */
  granted: boolean;
  referralCode: string;
  referrerTenantId: string;
  attributedTenantId: string;
  amount: string;
  currencyCode: string;
  /** The grant line's id (the existing row's on the idempotent re-run). */
  ledgerRowId: string;
}

export interface BalanceView {
  /** The SUM fold as a canonical numeric string (grants − applications). */
  amount: string;
  currencyCode: string;
}

export type ApplicationSkipReason =
  | "zero-balance"
  | "insufficient-balance"
  | "currency-mismatch"
  | "invoice-not-open";

export interface ApplicationOutcome {
  applied: boolean;
  skipReason?: ApplicationSkipReason;
  invoiceNumber: string;
  /** The applied amount (the FULL invoice amount — the coverage reading). */
  appliedAmount: string;
  /** The negative ledger line's id (the invoice's paidReference). */
  ledgerRowId: string | null;
}

/**
 * The EXISTING payment path, bound at the caller's seam: the growth
 * module owns NO settlement code (the second-engine prohibition) — the
 * checkout hook binds SubscriptionService.settleFromInvoice with
 * paidVia 'reward_credit'; the port keeps the module graph acyclic
 * (tenancy → growth, never the reverse).
 */
export type RewardCreditSettlePort = (
  invoice: billingStore.SubscriptionInvoiceRow,
  paidReference: string,
  actor: string | null,
) => Promise<{ subscriptionId: string; status: string }>;

export interface ApplyToInvoiceInput {
  invoiceId: string;
  actor?: string | null;
  settle: RewardCreditSettlePort;
}

export interface TenantReferralSummary {
  codes: readonly store.ReferralCodeRow[];
  balance: BalanceView;
  history: readonly store.RewardCreditRow[];
}

@Injectable()
export class ReferralService {
  // -------------------------------------------------------------------------
  // The platform-console act (growth.referrals.manage consumers ride the
  // console waves; service + specs only this wave — keys-seed-first).

  async generateCode(input: GenerateCodeInput): Promise<store.ReferralCodeRow> {
    if (
      input.maxRedemptions !== undefined &&
      input.maxRedemptions !== null &&
      (!Number.isInteger(input.maxRedemptions) || input.maxRedemptions < 1)
    ) {
      throw new InvalidReferralCodeConfigError(
        `maxRedemptions must be a whole number >= 1 or null (unlimited), received ${String(input.maxRedemptions)}`,
      );
    }
    const label = input.label?.trim() === "" ? null : (input.label ?? null);
    return withPlatformScope(async (tx) => {
      for (let attempt = 0; attempt < REFERRAL_CODE_MAX_ATTEMPTS; attempt += 1) {
        const candidate = generateReferralCodeValue();
        if (!REFERRAL_CODE_SHAPE.test(candidate)) {
          // Defense-in-depth: the alphabet + length are inside the floor
          // by construction; a shape miss regenerates (never inserts).
          continue;
        }
        // The GLOBAL-unique pre-check (the code column's uq index is
        // cross-tenant — the own-tenant GUC alone cannot see a neighbor's
        // code, so the exact-match pre-check rides the definer
        // resolution; the 23505 unique violation remains the final
        // guard beneath it).
        const existing = await store.resolveReferralCodeByCode(candidate);
        if (existing !== undefined) {
          continue;
        }
        return withTenantOnTx(input.tenantId, tx, async () =>
          store.insertReferralCode({
            code: candidate,
            label,
            maxRedemptions: input.maxRedemptions ?? null,
          }),
        );
      }
      throw new Error(
        "referral code generation exhausted its bounded attempts — regenerate",
      );
    });
  }

  // -------------------------------------------------------------------------
  // THE ATTRIBUTION ACT (D-08) — the anonymous register seam's own
  // best-effort, idempotent act.

  async attributeSignup(input: AttributionInput): Promise<AttributionOutcome> {
    return withPlatformScope(async (tx) => {
      // The pre-GUC resolution: the anonymous signup presents only the
      // public code — the referrer's tenant is the resolution's OUTPUT
      // (the 0240 definer projection; the ACTIVE floor at the function).
      const resolved = await store.resolveReferralCodeByCode(input.referralCode);
      if (resolved === undefined) {
        throw new ReferralCodeNotFoundError(input.referralCode);
      }
      if (
        resolved.maxRedemptions !== null &&
        resolved.redemptionCount >= resolved.maxRedemptions
      ) {
        throw new ReferralCodeExhaustedError(
          input.referralCode,
          resolved.maxRedemptions,
          resolved.redemptionCount,
        );
      }
      // The grant line belongs to the REFERRER's tenant — the per-
      // operation tenant scoping on the same platform UoW (the
      // registration service's own cross-plane pattern, disclosed at the
      // wave's commit message).
      return withTenantOnTx(resolved.tenantId, tx, async () => {
        // IDEMPOTENT per signup: the code × attributed-tenant pre-check
        // returns the existing state — never a second grant (D-08's
        // registration seal's own guard).
        const prior = await store.findGrantByAttribution(
          input.referralCode,
          input.newTenantId,
        );
        if (prior !== undefined) {
          return {
            granted: false,
            referralCode: input.referralCode,
            referrerTenantId: resolved.tenantId,
            attributedTenantId: input.newTenantId,
            amount: prior.amount,
            currencyCode: prior.currencyCode,
            ledgerRowId: prior.id,
          };
        }
        const grant = await store.insertRewardCreditGrant({
          amount: REFERRAL_CREDIT_AMOUNT,
          currencyCode: REFERRAL_CREDIT_CURRENCY,
          sourceReferralCode: input.referralCode,
          attributedTenantId: input.newTenantId,
          grantedBy: REFERRAL_GRANT_ACTOR,
          note: "referral signup attribution",
        });
        // The redemption increment under the cap guard (a concurrent
        // exhaustion surfaces the typed refusal — the honest verdict).
        const bumped = await store.incrementRedemption(resolved.id);
        if (bumped === undefined) {
          throw new ReferralCodeExhaustedError(
            input.referralCode,
            resolved.maxRedemptions,
            resolved.redemptionCount,
          );
        }
        log.info(
          {
            referrer_tenant: resolved.tenantId,
            attributed_tenant: input.newTenantId,
            code: input.referralCode,
            amount: REFERRAL_CREDIT_AMOUNT,
          },
          "referral signup attributed",
        );
        return {
          granted: true,
          referralCode: input.referralCode,
          referrerTenantId: resolved.tenantId,
          attributedTenantId: input.newTenantId,
          amount: grant.amount,
          currencyCode: grant.currencyCode,
          ledgerRowId: grant.id,
        };
      });
    });
  }

  // -------------------------------------------------------------------------
  // The tenant-plane reads (the referral card's own surface)

  /** THE SUM FOLD (D-07) — the ambient tenant's own ledger. */
  async balance(): Promise<BalanceView> {
    const amount = await store.creditBalance();
    return { amount, currencyCode: REFERRAL_CREDIT_CURRENCY };
  }

  /** The tenant's own summary: the ACTIVE code board + the balance fold
   * + the recent ledger history (grants + applications). */
  async tenantSummary(): Promise<TenantReferralSummary> {
    const [codes, balance, history] = await Promise.all([
      store.listReferralCodes("ACTIVE"),
      this.balance(),
      store.listRewardCredits(50),
    ]);
    return { codes, balance, history };
  }

  // -------------------------------------------------------------------------
  // THE APPLICATION ACT (D-07) — through the EXISTING billing seam.

  async applyToInvoice(input: ApplyToInvoiceInput): Promise<ApplicationOutcome> {
    const invoice = await billingStore.findInvoiceById(input.invoiceId);
    if (invoice === undefined) {
      throw new SubscriptionInvoiceNotFoundError(input.invoiceId);
    }
    const notApplied = (skipReason: ApplicationSkipReason): ApplicationOutcome => ({
      applied: false,
      skipReason,
      invoiceNumber: invoice.number,
      appliedAmount: "0.0000",
      ledgerRowId: null,
    });
    if (invoice.status !== "OPEN") {
      return notApplied("invoice-not-open");
    }
    const balance = await store.creditBalance();
    // The zero-balance fast path: zero overhead, zero writes.
    if (new Decimal(balance).isZero()) {
      return notApplied("zero-balance");
    }
    // The currency floor: the ledger is single-currency by construction;
    // a credit NEVER silently converts (the PLACEHOLDER currency lands
    // with the OQ-002 pass — the disclosure rides the growth config).
    if (invoice.currencyCode !== REFERRAL_CREDIT_CURRENCY) {
      return notApplied("currency-mismatch");
    }
    // THE FULL-COVERAGE READING (disclosed): the EXISTING settlement
    // engine records invoices whole (OPEN→PAID via markInvoicePaid — no
    // partial-payment state exists), so the credit applies ONLY when it
    // covers the invoice fully; a partial balance is preserved for a
    // covered invoice (min(balance, amount) with the coverage floor).
    if (new Decimal(balance).comparedTo(new Decimal(invoice.amount)) < 0) {
      return notApplied("insufficient-balance");
    }
    // 1) The negative ledger line FIRST (its id is the payment's own
    //    paidReference — the application trail's anchor).
    const application = await store.insertRewardCreditApplication({
      amount: new Decimal(invoice.amount).neg().toFixed(4),
      currencyCode: REFERRAL_CREDIT_CURRENCY,
      appliedInvoiceId: invoice.id,
      note: "reward credit applied to subscription invoice",
    });
    // 2) The payment through the EXISTING path, bound at the caller's
    //    seam (paidVia 'reward_credit' + paidReference = the ledger row).
    await input.settle(invoice, application.id, input.actor ?? null);
    // 3) The billing_events application row (the existing append-only
    //    trail's own shape).
    await billingStore.recordBillingEvent({
      type: "reward_credit.applied",
      payload: {
        invoice: invoice.number,
        appliedAmount: invoice.amount,
        ledgerRow: application.id,
        currency: invoice.currencyCode,
      },
      idempotencyKey: `reward_credit:${application.id}`,
    });
    log.info(
      {
        tenant_id: requireTenantContext().tenantId,
        invoice: invoice.number,
        applied: invoice.amount,
        ledger_row: application.id,
      },
      "reward credit applied to subscription invoice",
    );
    return {
      applied: true,
      invoiceNumber: invoice.number,
      appliedAmount: invoice.amount,
      ledgerRowId: application.id,
    };
  }
}
