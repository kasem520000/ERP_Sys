/**
 * PHASE-056 (W-104 — T-09): the integrations module — the commerce
 * connections rail's module boundary (the payments module's own shape):
 * the four platform adapters behind the PHASE-023 commerce-port contract,
 * the sealed-token store, and the session-plane connection-management
 * routes. The staging import (W-105) + the push jobs (W-106) + the
 * carriers (W-108) + the bank feeds (W-109) wire into this module's
 * boundary per the phase's own plan.
 */
import { Module } from "@nestjs/common";

import { env } from "../../config/env";
import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { SalesModule } from "../sales/sales.module";
import {
  SallaCommerceAdapter,
  ShopifyCommerceAdapter,
  WooCommerceCommerceAdapter,
  ZidCommerceAdapter,
  type CommerceAdapter,
} from "./adapters/commerce-adapters";
import type { CommercePlatform } from "./domain/commerce-oauth";
import { CommerceConnectionsService } from "./application/commerce-connections";
import { StoreOrderStagingService } from "./application/store-order-staging";
import { SalesInvoiceService } from "../sales/application/invoices";
import { AuditService } from "../audit/api/audit";
import { CommerceConnectionsController } from "./presentation/commerce-connections.controller";
import { StoreOrderStagingController } from "./presentation/store-order-staging.controller";

/**
 * The adapter registry (the four the canon names): built from the env
 * configuration — an adapter whose client credentials are unset is NOT
 * registered (the typed connect refusal discloses the env gap; never a
 * half-configured live adapter). The documented-shape harness fake is
 * TEST-ONLY — never registered here (no fabricated live platform in the
 * production DI — W-99's law).
 */
export function buildCommerceAdapters(): ReadonlyMap<CommercePlatform, CommerceAdapter> {
  const adapters = new Map<CommercePlatform, CommerceAdapter>();
  if (env.INTEGRATION_SALLA_CLIENT_ID !== undefined && env.INTEGRATION_SALLA_CLIENT_SECRET !== undefined) {
    adapters.set(
      "salla",
      new SallaCommerceAdapter({
        oauthBaseUrl: env.INTEGRATION_SALLA_OAUTH_BASE_URL,
        apiBaseUrl: env.INTEGRATION_SALLA_API_BASE_URL,
        clientId: env.INTEGRATION_SALLA_CLIENT_ID,
        clientSecret: env.INTEGRATION_SALLA_CLIENT_SECRET,
      }),
    );
  }
  if (env.INTEGRATION_ZID_CLIENT_ID !== undefined && env.INTEGRATION_ZID_CLIENT_SECRET !== undefined) {
    adapters.set(
      "zid",
      new ZidCommerceAdapter({
        oauthBaseUrl: env.INTEGRATION_ZID_OAUTH_BASE_URL,
        apiBaseUrl: env.INTEGRATION_ZID_API_BASE_URL,
        clientId: env.INTEGRATION_ZID_CLIENT_ID,
        clientSecret: env.INTEGRATION_ZID_CLIENT_SECRET,
      }),
    );
  }
  if (env.INTEGRATION_SHOPIFY_CLIENT_ID !== undefined && env.INTEGRATION_SHOPIFY_CLIENT_SECRET !== undefined) {
    adapters.set(
      "shopify",
      new ShopifyCommerceAdapter({
        apiVersion: env.INTEGRATION_SHOPIFY_API_VERSION,
        clientId: env.INTEGRATION_SHOPIFY_CLIENT_ID,
        clientSecret: env.INTEGRATION_SHOPIFY_CLIENT_SECRET,
      }),
    );
  }
  // WooCommerce: no env credentials to gate — the consumer keys are
  // per-connection (admin-created in the store); the adapter is stateless.
  adapters.set("woocommerce", new WooCommerceCommerceAdapter());
  return adapters;
}

@Module({
  imports: [AccountingModule, AuditModule, SalesModule],
  controllers: [CommerceConnectionsController, StoreOrderStagingController],
  providers: [
    {
      provide: "COMMERCE_ADAPTER_REGISTRY",
      useFactory: buildCommerceAdapters,
    },
    // The numbering + audit services resolve through the imported modules'
    // own exports (the payments module's wiring shape verbatim).
    CommerceConnectionsService,
    // The staging service: the registry by its DI token + the EXISTING
    // sales-invoice service from the sales module (the draft mapping —
    // never a parallel writer) + the audit service.
    {
      provide: StoreOrderStagingService,
      useFactory: (
        adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
        salesInvoices: SalesInvoiceService,
        audit: AuditService,
      ) => new StoreOrderStagingService(adapters, salesInvoices, audit),
      inject: ["COMMERCE_ADAPTER_REGISTRY", SalesInvoiceService, AuditService],
    },
  ],
  exports: ["COMMERCE_ADAPTER_REGISTRY", CommerceConnectionsService, StoreOrderStagingService],
})
export class IntegrationsModule {}
