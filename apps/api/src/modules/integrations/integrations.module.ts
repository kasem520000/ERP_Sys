/**
 * PHASE-056 (W-104 — T-09): the integrations module — the commerce
 * connections rail's module boundary (the payments module's own shape):
 * the four platform adapters behind the PHASE-023 commerce-port contract,
 * the sealed-token store, and the session-plane connection-management
 * routes. The staging import (W-105) + the push jobs (W-106) + the
 * carriers (W-108) + the bank feeds (W-109) wire into this module's
 * boundary per the phase's own plan.
 */
import { Module, type OnModuleInit } from "@nestjs/common";
import { Inject } from "@nestjs/common";

import { env } from "../../config/env";
import { getBoss } from "../../infra/jobs/boss";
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
import {
  AramexCarrierAdapter,
  DhlCarrierAdapter,
  SmsaCarrierAdapter,
  type CarrierId,
  type ShippingCarrierPort,
} from "./adapters/carrier-adapters";
import type { CommercePlatform } from "./domain/commerce-oauth";
import { CommerceConnectionsService } from "./application/commerce-connections";
import { StoreOrderStagingService } from "./application/store-order-staging";
import { FulfillmentWriteBackService } from "./application/fulfillment-writeback";
import { CarrierShipmentsService } from "./application/carrier-shipments";
import { registerCommercePushJob } from "./infrastructure/commerce-push.job";
import { SalesInvoiceService } from "../sales/application/invoices";
import { NumberingService } from "../accounting/application/numbering-service";
import { AuditService } from "../audit/api/audit";
import { OutboxService } from "../communication/application/outbox/outbox-service";
import { TemplateService } from "../communication/application/template-service";
import { CommunicationModule } from "../communication/communication.module";
import { TreasuryModule } from "../treasury/treasury.module";
import { StatementImportService } from "../treasury/application/statement-import-service";
import { BankFeedService } from "./application/bank-feeds";
import { BankFeedsController } from "./presentation/bank-feeds.controller";
import { CommerceConnectionsController } from "./presentation/commerce-connections.controller";
import { StoreOrderStagingController } from "./presentation/store-order-staging.controller";
import { CarrierShipmentsController } from "./presentation/carrier-shipments.controller";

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

/**
 * The carrier registry (the three the canon names): DHL's documented REST
 * adapter (the env-gated base + the API key) + the Aramex/SMSA honest-limit
 * adapters (the typed wire-not-validated refusals until the pre-production
 * checklist validates the wires). The documented-shape harness fake is
 * TEST-ONLY (never registered here — W-99's law).
 */
export function buildCarrierAdapters(): ReadonlyMap<CarrierId, ShippingCarrierPort> {
  const carriers = new Map<CarrierId, ShippingCarrierPort>();
  if (env.INTEGRATION_DHL_API_KEY !== undefined) {
    carriers.set(
      "dhl",
      new DhlCarrierAdapter({
        baseUrl: env.INTEGRATION_DHL_API_BASE_URL,
        apiKey: env.INTEGRATION_DHL_API_KEY,
      }),
    );
  }
  carriers.set("aramex", new AramexCarrierAdapter());
  carriers.set("smsa", new SmsaCarrierAdapter());
  return carriers;
}

@Module({
  imports: [AccountingModule, AuditModule, SalesModule, CommunicationModule, TreasuryModule],
  controllers: [
    CommerceConnectionsController,
    StoreOrderStagingController,
    CarrierShipmentsController,
    BankFeedsController,
  ],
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
    // The fulfillment write-back service (W-106 — T-11): the registry +
    // the audit service.
    {
      provide: FulfillmentWriteBackService,
      useFactory: (
        adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
        audit: AuditService,
      ) => new FulfillmentWriteBackService(adapters, audit),
      inject: ["COMMERCE_ADAPTER_REGISTRY", AuditService],
    },
    // The bank feed service (W-109 — T-14): the EXISTING statement-import
    // service from the treasury module (never a new engine) + the numbering
    // + the audit services.
    {
      provide: BankFeedService,
      useFactory: (
        statements: StatementImportService,
        numbering: NumberingService,
        audit: AuditService,
      ) => new BankFeedService(statements, numbering, audit),
      inject: [StatementImportService, NumberingService, AuditService],
    },
    // The carrier registry (W-108 — T-13): DHL's documented REST adapter +
    // the honest-limit pair.
    {
      provide: "CARRIER_ADAPTER_REGISTRY",
      useFactory: buildCarrierAdapters,
    },
    // The carrier shipments service (W-108 — T-13): the carrier registry +
    // the numbering + the outbox + the template services (the milestone
    // notifications through the 041 channels) + the audit service.
    {
      provide: CarrierShipmentsService,
      useFactory: (
        carriers: ReadonlyMap<CarrierId, ShippingCarrierPort>,
        numbering: NumberingService,
        outbox: OutboxService,
        templates: TemplateService,
        audit: AuditService,
      ) => new CarrierShipmentsService(carriers, numbering, outbox, templates, audit),
      inject: [
        "CARRIER_ADAPTER_REGISTRY",
        NumberingService,
        OutboxService,
        TemplateService,
        AuditService,
      ],
    },
  ],
  exports: [
    "COMMERCE_ADAPTER_REGISTRY",
    BankFeedService,
    CommerceConnectionsService,
    StoreOrderStagingService,
    FulfillmentWriteBackService,
  ],
})
export class IntegrationsModule implements OnModuleInit {
  constructor(
    @Inject("COMMERCE_ADAPTER_REGISTRY")
    private readonly adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    // PHASE-056 (W-106 — T-11): the product/stock push job (03:15 UTC —
    // after the dunning 02:45 + warranty 02:50 sweeps) — the degraded-boot
    // discipline verbatim (a registration failure never takes the module
    // down; the schedule is an idempotent replace).
    await registerCommercePushJob(getBoss(), this.adapters, this.audit).catch(
      () => undefined,
    );
  }
}
