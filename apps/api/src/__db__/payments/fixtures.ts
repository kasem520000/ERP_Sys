/**
 * PHASE-056 · the payments DB family's fixtures (W-100 — T-05, D-09): the
 * payment-links rail's own substrate over real PostgreSQL — a DEDICATED
 * customer (S-CUST-PAY — the shared sales partners stay untouched, the
 * outbox spec's discipline verbatim) with BOTH an email and a phone
 * contact (the 041 delivery arms' recipients) + a dedicated NO-CONTACT
 * customer (the recipient-missing arm), plus the service assembly riding
 * the W-99 documented-shape harness (the fake authority — the fake-eta
 * pattern: the documented Moyasar invoice-object shapes in-process, zero
 * live-endpoint knowledge).
 */
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { SettlementCore } from "../../modules/treasury/application/fx-settlement";
import { AllocationService } from "../../modules/treasury/application/allocation-service";
import { ReceiptService } from "../../modules/treasury/application/receipt-service";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import * as partnersStore from "../../modules/partners/infrastructure/partners.store";
import { FakePaymentsProvider } from "../../modules/payments/domain/payments-port";
import type { PaymentsProviderId, PaymentsProviderPort } from "../../modules/payments/domain/payments-port";
import { PaymentLinksService } from "../../modules/payments/application/payment-links";
import { PaymentReconciliationService } from "../../modules/payments/application/payment-reconciliation";
import { PaymentRefundsService } from "../../modules/payments/application/payment-refunds";
import { withTenant } from "../../infra/db/tenant-context";
import {
  S_ACTOR,
  TENANT_S,
  setupSalesFixture,
  type SalesFixture,
} from "../sales/fixtures";

/** The payments family's dedicated customer code (the S-CUST-PAY register). */
export const PAY_CUSTOMER_CODE = "S-CUST-PAY";
/** The dedicated no-contact customer (the recipient-missing arm's own row). */
export const PAY_NO_CONTACT_CODE = "S-CUST-PAYNC";

/** The fake authority (the documented-shape harness — W-99's pattern). */
export const fakeProvider = new FakePaymentsProvider();

/**
 * The service under test, riding the fake authority's registry (the
 * documented-shape harness: the production DI never registers the fake —
 * W-99's law; the spec passes its OWN registry with it).
 */
export function buildPaymentLinksService(): PaymentLinksService {
  const audit = new AuditService(new DrizzleAuditStore());
  const inbox = new InboxService();
  const providers = new ProviderConfigService();
  const templates = new TemplateService();
  const outbox = new OutboxService(providers, inbox);
  const numbering = new NumberingService(audit);
  const registry = new Map<PaymentsProviderId, PaymentsProviderPort>([
    ["sandbox", fakeProvider],
  ]);
  return new PaymentLinksService(registry, templates, outbox, numbering, audit);
}

/**
 * The reconciliation service under test (W-101): the fake authority's
 * registry + the REAL treasury receipt/allocation services (D-08's
 * one-posting-engine law — the spec exercises the existing posting path,
 * never a parallel harness).
 */
export function buildPaymentReconciliationService(): PaymentReconciliationService {
  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(audit, new PartnerSubledgerService());
  const numbering = new NumberingService(audit);
  const settlement = new SettlementCore(audit, posting, numbering);
  const receipts = new ReceiptService(audit, settlement);
  const allocations = new AllocationService(audit);
  const registry = new Map<PaymentsProviderId, PaymentsProviderPort>([
    ["sandbox", fakeProvider],
  ]);
  // W-103: the BNPL seam rides the REAL posting service (G-74's fee entry
  // through the ONE engine, never a parallel posting path).
  return new PaymentReconciliationService(registry, receipts, allocations, audit, posting);
}

/**
 * The refunds service under test (W-102): the fake authority's registry +
 * the REAL posting service (D-08's one-posting-engine law — the reversal
 * journal posts through the ONE engine on its own source key, never a
 * parallel posting path) + the audit service.
 */
export function buildPaymentRefundsService(): PaymentRefundsService {
  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(audit, new PartnerSubledgerService());
  const registry = new Map<PaymentsProviderId, PaymentsProviderPort>([
    ["sandbox", fakeProvider],
  ]);
  return new PaymentRefundsService(registry, audit, posting);
}

export interface PaymentsFixture {
  readonly sales: SalesFixture;
  readonly payCustomerId: string;
  readonly noContactCustomerId: string;
}

let fixture: Promise<PaymentsFixture> | undefined;

/** The shared payments substrate (idempotent — the sales fixture's cache law). */
export function setupPaymentsFixture(): Promise<PaymentsFixture> {
  if (fixture !== undefined) return fixture;
  fixture = (async () => {
    const sales = await setupSalesFixture();
    let payCustomerId = "";
    let noContactCustomerId = "";
    await withTenant(TENANT_S, async () => {
      const existing = await partnersStore.findPartnerByCode(PAY_CUSTOMER_CODE);
      payCustomerId =
        existing?.id ??
        (
          await partnersStore.insertPartner({
            kind: "CUSTOMER",
            code: PAY_CUSTOMER_CODE,
            name: "Payments Customer",
            nameAr: "عميل المدفوعات",
            taxNumber: null,
            creditLimit: null,
            creditTermsId: null,
            priceListId: null,
          })
        ).id;
      await partnersStore.insertPartnerContact({
        partnerId: payCustomerId,
        name: "Payments AP",
        phone: "+966501220001",
        email: "ap@payments-customer.test",
        role: null,
        isPrimary: true,
      });
      const existingNoContact = await partnersStore.findPartnerByCode(PAY_NO_CONTACT_CODE);
      noContactCustomerId =
        existingNoContact?.id ??
        (
          await partnersStore.insertPartner({
            kind: "CUSTOMER",
            code: PAY_NO_CONTACT_CODE,
            name: "Payments No-Contact Customer",
            nameAr: "عميل بلا اتصال",
            taxNumber: null,
            creditLimit: null,
            creditTermsId: null,
            priceListId: null,
          })
        ).id;
    });
    return { sales, payCustomerId, noContactCustomerId };
  })();
  return fixture;
}

/** The family's standing actor alias (the sales fixture's own S_ACTOR). */
export const PAY_ACTOR = S_ACTOR;
