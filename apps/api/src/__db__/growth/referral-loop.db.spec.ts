import { randomInt } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";
import { reloadEnv } from "../../config/env";
import { closeDb } from "../../infra/db/client";
import { startBoss, stopBoss, JobsService } from "../../infra/jobs/boss";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { EmailService } from "../../modules/notifications/application/email-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { LifecycleService } from "../../modules/tenancy/application/lifecycle-service";
import { SupportAccessService } from "../../modules/tenancy/application/support-access-service";
import {
  RegistrationService,
  __resetRegistrationLimitersForTests,
} from "../../modules/tenancy/application/registration-service";
import { SubscriptionService } from "../../modules/tenancy/application/billing/subscription-service";
import { PasswordService } from "../../modules/identity/api/identity";
import * as billingStore from "../../modules/tenancy/infrastructure/billing.store";
import { ReferralService } from "../../modules/growth/application/referral-service";
import {
  REFERRAL_CREDIT_AMOUNT,
  REFERRAL_CREDIT_CURRENCY,
} from "../../modules/growth/application/growth-config";
import * as growthStore from "../../modules/growth/infrastructure/growth.store";
import {
  ReferralCodeExhaustedError,
  ReferralCodeNotFoundError,
} from "../../modules/growth/domain/growth-errors";

/**
 * PHASE-065 (W-269 — T-02, CR-35) · `referral-loop.db.spec` — THE
 * REFERRAL LOOP END-TO-END on real PostgreSQL 16 (the acceptance #2 own
 * shape: "a code attributed to a new signup produces a reward credit,
 * the credit applies to a subscription invoice through the existing
 * billing engine (price tables untouched), the application logged"):
 *
 * - L1 THE ATTRIBUTION LOOP (D-08): a real public registration carrying
 *   the referrer's code → ONE +25.0000 grant row to the REFERRER tenant
 *   (REFERRAL_GRANT, the code, attributed = the signup) + the
 *   redemption_count increment; the IDEMPOTENT second call returns the
 *   existing state; the unknown code never fails the signup; the
 *   exhausted cap refuses typed;
 * - L2 THE RLS TEETH (A2): the signup's tenant plane never reads the
 *   referrer's reward_credits;
 * - L3 THE CHECKOUT HOOK (D-07): the seeded PLACEHOLDER prices are ZERO
 *   (0008 ⚠ OQ-002) — the checkout-created invoice carries amount
 *   0.0000 and the hook's zero-amount floor is the honest no-op (the
 *   application arm proves the real path on a covered invoice);
 * - L4 THE APPLICATION ACT (D-07): the credit applies to a covered
 *   subscription invoice through the EXISTING settlement engine —
 *   paidVia 'reward_credit', paidReference = the ledger row id, the
 *   −amount INVOICE_APPLICATION line, the billing_events application
 *   row, the balance fold = 0 after;
 * - L5 THE PRICE-TABLE NEGATIVE: plans.price_amount byte-unchanged
 *   across the whole loop (the D-07 law's own acceptance arm).
 */

const audit = new AuditService(new DrizzleAuditStore());
let email: EmailService;
let inbox: InboxService;
let referrals: ReferralService;
let registration: RegistrationService;
let subscriptions: SubscriptionService;

const OWNER_PASSWORD = "an-extremely-strong-passphrase-1";

let referrerTenantId = "";
let referrerCode = "";
let cappedCode = "";
let signupTenantId = "";

/** The plans' seeded prices captured BEFORE the loop (the D-07 negative). */
let pricesBefore: Map<string, string> = new Map();

async function countRows(sql: string, params: unknown[]): Promise<number> {
  const su = await superuserClient();
  const result = await su.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${sql}) q`, params);
  await su.end();
  return result.rows[0]?.n ?? 0;
}

async function registerTenant(
  suffix: string,
  referralCode: string | null,
): Promise<{ tenantId: string; ownerUserId: string }> {
  return registration.register({
    businessName: `Referral Loop ${suffix}`,
    businessNameAr: null,
    countryCode: "SA",
    baseCurrency: "SAR",
    industryTemplateKey: "industry.retail",
    taxRegistrationStatus: "NOT_REGISTERED",
    taxRegistrationNumber: null,
    ownerEmail: `w269-${suffix}-${Date.now()}@referral-loop.test`,
    ownerFullName: `Loop Owner ${suffix}`,
    ownerPassword: OWNER_PASSWORD,
    referralCode,
    ip: `10.42.${randomInt(1, 250)}.${randomInt(1, 250)}`,
  });
}

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  await startBoss();
  const jobs = new JobsService();
  email = new EmailService({
    jobs,
    webBaseUrl: "http://localhost:3000",
    fromAddress: "no-reply@erp.local",
  });
  inbox = new InboxService();
  const support = new SupportAccessService(audit);
  const lifecycle = new LifecycleService(audit, support);
  referrals = new ReferralService();
  // The real production wiring: both services carry the referral engine
  // (the checkout hook's optional seam is PRESENT — the hook executes).
  const passwords = new PasswordService();
  registration = new RegistrationService(passwords, audit, email, referrals);
  subscriptions = new SubscriptionService(audit, inbox, email, lifecycle, referrals);
  // The public route's in-memory budgets are shared across the whole DB
  // suite's single-fork process — this spec registers its own fleet, so
  // the sanctioned reset hook runs around it (the PHASE-040 fixture law).
  __resetRegistrationLimitersForTests();

  const su = await superuserClient();
  const prices = await su.query<{ key: string; price_amount: string }>(
    `SELECT key, price_amount::text AS price_amount FROM plans
      WHERE key IN ('starter', 'business', 'enterprise') ORDER BY key`,
  );
  pricesBefore = new Map(prices.rows.map((row) => [row.key, row.price_amount]));
  await su.end();

  // The referrer tenant — a REAL public registration (the loop's own
  // shape: the referrer is a tenant, never a hand-seeded row).
  const referrer = await registerTenant("referrer", null);
  referrerTenantId = referrer.tenantId;
  // The platform-console act (service-level this wave — the console
  // routes ride their own waves): ONE uncapped code + ONE capped code.
  const uncapped = await referrals.generateCode({
    tenantId: referrerTenantId,
    label: "the loop probe",
    maxRedemptions: null,
  });
  referrerCode = uncapped.code;
  const capped = await referrals.generateCode({
    tenantId: referrerTenantId,
    label: "the capped probe",
    maxRedemptions: 1,
  });
  cappedCode = capped.code;
}, 180_000);

afterAll(async () => {
  await stopBoss();
  await closeDb();
});

describe("PHASE-065 W-269 L1 — THE ATTRIBUTION LOOP (D-08)", () => {
  it("a signup carrying the referrer's code produces ONE grant row + the redemption increment", async () => {
    const signup = await registerTenant("signup", referrerCode);
    signupTenantId = signup.tenantId;

    const grants = await countRows(
      `SELECT 1 FROM reward_credits
        WHERE tenant_id = $1 AND source_type = 'REFERRAL_GRANT'
          AND source_referral_code = $2 AND attributed_tenant_id = $3
          AND amount::text = $4 AND currency_code = $5 AND granted_by = 'SYSTEM'`,
      [referrerTenantId, referrerCode, signupTenantId, REFERRAL_CREDIT_AMOUNT, REFERRAL_CREDIT_CURRENCY],
    );
    expect(grants).toBe(1);

    const redemptions = await countRows(
      `SELECT 1 FROM referral_codes
        WHERE tenant_id = $1 AND code = $2 AND redemption_count = 1 AND status = 'ACTIVE'`,
      [referrerTenantId, referrerCode],
    );
    expect(redemptions).toBe(1);
  });

  it("the IDEMPOTENT second call for the same signup returns the existing state — never a second grant", async () => {
    const outcome = await referrals.attributeSignup({
      referralCode: referrerCode,
      newTenantId: signupTenantId,
    });
    expect(outcome.granted).toBe(false);
    expect(outcome.ledgerRowId).toBeTruthy();
    const grants = await countRows(
      `SELECT 1 FROM reward_credits
        WHERE tenant_id = $1 AND source_referral_code = $2 AND attributed_tenant_id = $3`,
      [referrerTenantId, referrerCode, signupTenantId],
    );
    expect(grants).toBe(1);
    const stillOne = await countRows(
      `SELECT 1 FROM referral_codes WHERE tenant_id = $1 AND code = $2 AND redemption_count = 1`,
      [referrerTenantId, referrerCode],
    );
    expect(stillOne).toBe(1);
  });

  it("an UNKNOWN code NEVER fails the signup (best-effort) and grants nothing", async () => {
    const signup = await registerTenant("unknown-code", "ZZZZZZ");
    expect(signup.tenantId).toBeTruthy();
    const grants = await countRows(
      `SELECT 1 FROM reward_credits WHERE source_referral_code = 'ZZZZZZ'`,
      [],
    );
    expect(grants).toBe(0);
  });

  it("the capped code: the first signup grants; a second signup refuses typed ReferralCodeExhaustedError", async () => {
    const first = await registerTenant("capped-1", cappedCode);
    const grants = await countRows(
      `SELECT 1 FROM reward_credits
        WHERE tenant_id = $1 AND source_referral_code = $2 AND attributed_tenant_id = $3`,
      [referrerTenantId, cappedCode, first.tenantId],
    );
    expect(grants).toBe(1);
    const second = await registerTenant("capped-2", cappedCode);
    // The best-effort seam swallowed the typed refusal (the signup stands)
    // — the direct act surfaces it for the record:
    await expect(
      referrals.attributeSignup({ referralCode: cappedCode, newTenantId: second.tenantId }),
    ).rejects.toBeInstanceOf(ReferralCodeExhaustedError);
    const total = await countRows(
      `SELECT 1 FROM reward_credits WHERE tenant_id = $1 AND source_referral_code = $2`,
      [referrerTenantId, cappedCode],
    );
    expect(total).toBe(1);
  });

  it("the direct act surfaces the typed not-found for an unknown code (A7 parity)", async () => {
    await expect(
      referrals.attributeSignup({ referralCode: "ZZZZZZ", newTenantId: signupTenantId }),
    ).rejects.toBeInstanceOf(ReferralCodeNotFoundError);
  });
});

describe("PHASE-065 W-269 L2 — the RLS teeth (A2)", () => {
  it("the signup's tenant plane never reads the referrer's reward_credits", async () => {
    // The referrer's own fold: two grants (the uncapped + the capped).
    const referrerBalance = await withTenant(referrerTenantId, () => referrals.balance());
    expect(referrerBalance.amount).toBe("50.0000");
    expect(referrerBalance.currencyCode).toBe(REFERRAL_CREDIT_CURRENCY);
    // The signup's own plane: ZERO rows — the referrer's ledger is
    // invisible (the tenant_isolation policy's own teeth).
    const signupView = await withTenant(signupTenantId, () =>
      growthStore.listRewardCredits(50),
    );
    expect(signupView).toHaveLength(0);
    const signupCodes = await withTenant(signupTenantId, () =>
      growthStore.listReferralCodes(),
    );
    expect(signupCodes).toHaveLength(0);
  });
});

describe("PHASE-065 W-269 L3 — the checkout hook (D-07)", () => {
  it("the PLACEHOLDER zero prices: the checkout-created invoice stays OPEN — the zero-amount floor is the honest no-op", async () => {
    const outcome = await withTenant(referrerTenantId, () =>
      subscriptions.changePlan({ planKey: "enterprise" }),
    );
    expect(outcome.action).toBe("checkout_created");
    expect(outcome.invoiceNumber).toMatch(/^BI-\d{4}-\d{4}$/);
    // The seeded prices are the ⚠ PLACEHOLDER zeros (0008 — OQ-002 owns
    // the real numbers), so the checkout invoice carries amount 0.0000
    // and the credit application's amount floor no-ops: NO ledger row,
    // NO payment, the invoice stays OPEN (the honest reading, disclosed
    // in the wave's commit message).
    const applications = await countRows(
      `SELECT 1 FROM reward_credits WHERE tenant_id = $1 AND source_type = 'INVOICE_APPLICATION'`,
      [referrerTenantId],
    );
    expect(applications).toBe(0);
    const open = await countRows(
      `SELECT 1 FROM subscription_invoices
        WHERE tenant_id = $1 AND status = 'OPEN' AND source = 'checkout' AND plan_key = 'enterprise'`,
      [referrerTenantId],
    );
    expect(open).toBe(1);
    // The credit balance is untouched by the no-op.
    const balance = await withTenant(referrerTenantId, () => referrals.balance());
    expect(balance.amount).toBe("50.0000");
  });
});

describe("PHASE-065 W-269 L4 — THE APPLICATION ACT (D-07)", () => {
  it("the credit covers the invoice → the EXISTING settlement engine records it (paidVia reward_credit + the negative ledger row + the billing event) and the fold lands at 0", async () => {
    const application = await withTenant(referrerTenantId, async () => {
      const current = await billingStore.currentSubscriptionRow();
      expect(current).toBeDefined();
      const number = await billingStore.nextInvoiceNumber();
      const invoice = await billingStore.insertSubscriptionInvoice({
        subscriptionId: current!.id,
        number,
        planKey: "enterprise",
        periodStart: "2026-12-17",
        periodEnd: "2027-01-16",
        amount: "50.0000",
        currencyCode: REFERRAL_CREDIT_CURRENCY,
        source: "manual",
        providerRef: null,
        dueDate: "2026-12-24",
        placeholderPrice: true,
      });
      expect(invoice.status).toBe("OPEN");
      return referrals.applyToInvoice({
        invoiceId: invoice.id,
        actor: null,
        // THE EXISTING PAYMENT PATH, bound at the seam (the checkout
        // hook's own binding — paidVia 'reward_credit'):
        settle: (invoiceRow, paidReference, actor) =>
          subscriptions.settleFromInvoice(
            invoiceRow,
            "reward_credit",
            paidReference,
            actor,
            "the W-269 referral loop spec",
          ),
      });
    });

    expect(application.applied).toBe(true);
    expect(application.appliedAmount).toBe("50.0000");
    expect(application.ledgerRowId).toBeTruthy();

    // The invoice: PAID through the EXISTING channel, paidReference =
    // the ledger row id.
    const paid = await countRows(
      `SELECT 1 FROM subscription_invoices
        WHERE tenant_id = $1 AND status = 'PAID' AND paid_via = 'reward_credit'
          AND paid_reference = $2 AND amount::text = '50.0000'`,
      [referrerTenantId, application.ledgerRowId!],
    );
    expect(paid).toBe(1);

    // The negative ledger line: the D-07 application shape.
    const ledgerRow = await countRows(
      `SELECT 1 FROM reward_credits
        WHERE tenant_id = $1 AND id = $2 AND source_type = 'INVOICE_APPLICATION'
          AND amount::text = '-50.0000' AND currency_code = $3`,
      [referrerTenantId, application.ledgerRowId!, REFERRAL_CREDIT_CURRENCY],
    );
    expect(ledgerRow).toBe(1);

    // The billing_events application row (the existing append-only trail).
    const events = await countRows(
      `SELECT 1 FROM billing_events
        WHERE tenant_id = $1 AND type = 'reward_credit.applied'
          AND payload->>'ledgerRow' = $2`,
      [referrerTenantId, application.ledgerRowId!],
    );
    expect(events).toBe(1);

    // THE BALANCE FOLD = 0 (the grants fully applied).
    const balance = await withTenant(referrerTenantId, () => referrals.balance());
    expect(balance.amount).toBe("0.0000");
  });
});

describe("PHASE-065 W-269 L5 — the price-table negative (the D-07 law)", () => {
  it("plans.price_amount is byte-unchanged across the whole loop", async () => {
    const su = await superuserClient();
    const prices = await su.query<{ key: string; price_amount: string }>(
      `SELECT key, price_amount::text AS price_amount FROM plans
        WHERE key IN ('starter', 'business', 'enterprise') ORDER BY key`,
    );
    await su.end();
    expect(new Map(prices.rows.map((row) => [row.key, row.price_amount]))).toEqual(pricesBefore);
  });
});
