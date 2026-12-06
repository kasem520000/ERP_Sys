/**
 * PHASE-056 (W-99 — T-04): the payments module — the payment-links rail's
 * adapter set behind the payments port (DR-002 RESOLVED 2026-12-06: Moyasar
 * the production candidate + HyperPay/Tap/PayTabs the sandboxed candidates
 * + the fake authority for the documented-shape harness tests). The
 * services (the link lifecycle W-100 + the reconciliation W-101) wire this
 * module; this wave ships the port + the adapters + the registry.
 */
import { Module } from "@nestjs/common";

import { env } from "../../config/env";
import {
  ConfiguredCheckoutAdapter,
  MoyasarAdapter,
  TapAdapter,
} from "./adapters/provider-adapters";
import { type PaymentsProviderId, type PaymentsProviderPort } from "./domain/payments-port";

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
  providers: [
    {
      provide: "PAYMENTS_PROVIDER_REGISTRY",
      useFactory: buildPaymentsAdapters,
    },
  ],
  exports: ["PAYMENTS_PROVIDER_REGISTRY"],
})
export class PaymentsModule {}
