/**
 * PHASE-056 (W-99 — T-04): the payments module — the payment-links rail's
 * adapter set behind the payments port (DR-002 RESOLVED 2026-12-06: Moyasar
 * the production candidate + HyperPay/Tap/PayTabs the sandboxed candidates
 * + the fake authority for the documented-shape harness tests). The
 * services (the link lifecycle W-100 + the reconciliation W-101) wire this
 * module; W-99 shipped the port + the adapters + the registry, W-100 ships
 * the lifecycle service + the session-plane link-management routes + the
 * public hosted-checkout redirect.
 */
import { Module } from "@nestjs/common";

import { env } from "../../config/env";
import { AuditModule } from "../audit/audit.module";
import { AccountingModule } from "../accounting/accounting.module";
import { CommunicationModule } from "../communication/communication.module";
import { TreasuryModule } from "../treasury/treasury.module";
import {
  ConfiguredCheckoutAdapter,
  MoyasarAdapter,
  TapAdapter,
} from "./adapters/provider-adapters";
import { type PaymentsProviderId, type PaymentsProviderPort } from "./domain/payments-port";
import { PaymentLinksService } from "./application/payment-links";
import { PaymentReconciliationService } from "./application/payment-reconciliation";
import { PaymentRefundsService } from "./application/payment-refunds";
import { PaymentLinksController } from "./presentation/payment-links.controller";
import { ProviderEventsController } from "./presentation/provider-events.controller";
import { PaymentRedirectController } from "./presentation/payment-redirect.controller";
import { PaymentRefundsController } from "./presentation/payment-refunds.controller";
import { PaymentWebhookController } from "./presentation/payment-webhook.controller";

/**
 * The adapter registry (the DR-002 resolution's set): the production
 * candidate + the sandboxed candidates, built from the env configuration.
 * The fake authority (the documented-shape harness) is TEST-ONLY — never
 * registered here (no fabricated live provider in the production DI).
 */
export function buildPaymentsAdapters(): ReadonlyMap<PaymentsProviderId, PaymentsProviderPort> {
  const adapters = new Map<PaymentsProviderId, PaymentsProviderPort>();
  adapters.set(
    "moyasar",
    new MoyasarAdapter({
      baseUrl: env.PAYMENTS_MOYASAR_BASE_URL,
      credential: env.PAYMENTS_MOYASAR_SECRET_KEY ?? "",
    }),
  );
  adapters.set(
    "tap",
    new TapAdapter({
      baseUrl: env.PAYMENTS_TAP_BASE_URL,
      credential: env.PAYMENTS_TAP_SECRET_KEY ?? "",
    }),
  );
  adapters.set(
    "hyperpay",
    new ConfiguredCheckoutAdapter("hyperpay", {
      baseUrl: env.PAYMENTS_HYPERPAY_BASE_URL,
      credential: env.PAYMENTS_HYPERPAY_SECRET_KEY ?? "",
    }),
  );
  adapters.set(
    "paytabs",
    new ConfiguredCheckoutAdapter("paytabs", {
      baseUrl: env.PAYMENTS_PAYTABS_BASE_URL,
      credential: env.PAYMENTS_PAYTABS_SECRET_KEY ?? "",
    }),
  );
  return adapters;
}

@Module({
  imports: [AuditModule, AccountingModule, CommunicationModule, TreasuryModule],
  controllers: [
    PaymentLinksController,
    ProviderEventsController,
    PaymentRedirectController,
    PaymentRefundsController,
    PaymentWebhookController,
  ],
  providers: [
    {
      provide: "PAYMENTS_PROVIDER_REGISTRY",
      useFactory: buildPaymentsAdapters,
    },
    // The lifecycle service: the registry by its DI token, the template +
    // outbox + numbering + audit services by type (the imported modules'
    // own exports).
    PaymentLinksService,
    // The reconciliation service: the registry by its DI token, the
    // receipt + allocation services from the treasury module (D-08's
    // one-posting-engine law), the audit service.
    PaymentReconciliationService,
    // The refunds service: the registry by its DI token + the posting
    // service from the accounting module (D-08's one-posting-engine law —
    // the reversal journal posts through the ONE engine on its own
    // source key) + the audit service.
    PaymentRefundsService,
  ],
  exports: [
    "PAYMENTS_PROVIDER_REGISTRY",
    PaymentLinksService,
    PaymentReconciliationService,
    PaymentRefundsService,
  ],
})
export class PaymentsModule {}
