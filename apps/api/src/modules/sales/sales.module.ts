import { Module, Inject, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { TaxModule } from "../tax/tax.module";
import { InventoryModule } from "../inventory/inventory.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { QuotationService } from "./application/quotations";
import { SalesOrderService } from "./application/orders";
import { DeliveryNoteService } from "./application/deliveries";
import { SalesInvoiceService } from "./application/invoices";
// PHASE-068 (W-321 — T-03, CR-44): the deferred-revenue routing seam —
// the invoice-line deferral flag's authoring + the post-time routing
// (CR deferred-liability) + the release-plane activation, over the
// standing allocation engine (AllocationScheduleService from the
// imported AccountingModule — no cycle: accounting never imports
// sales).
import { SalesDeferralRoutingService } from "./application/deferral-routing";
import { CreditNoteService } from "./application/credit-notes";
import { ReturnsService } from "./application/rma";
import { WarrantiesService } from "./application/warranties";
import { DunningService } from "./application/dunning";
import { CommunicationModule } from "../communication/communication.module";
import { ManufacturingModule } from "../manufacturing/manufacturing.module";
// PHASE-060 (W-184 — T-11, D-12): the purchasing plane — the drop-ship
// supplier PO rides the EXISTING PurchaseOrderService (never a second PO
// path); purchasing never imports sales, so no cycle (the published api
// barrel — purchasing/api/purchasing — is the application-layer seam).
import { PurchasingModule } from "../purchasing/purchasing.module";
import { SalesReallocationService } from "./application/reallocations";
import { ArQueriesService } from "./application/ar-queries";
import { SalesRepService, InvoiceOverdueService } from "./application/reps";
import { PosSaleService } from "./application/pos-channel/pos-sale-service";
import { JobCardService } from "./job-cards/application/job-card-service";
import { JobCardPosting } from "./job-cards/application/posting/job-card-posting";
import { TerritoryService } from "./application/territory-service";
import { TargetService } from "./application/target-service";
import { RebateService } from "./application/rebate-service";
import { PriceAgreementService } from "./application/price-agreement-service";
import { PriceRuleService } from "./application/price-rule-service";
import { SalesChannelsService } from "./application/sales-channels-service";
import { DropShipService } from "./application/drop-ship-service";
// PHASE-060 (W-186 — T-13, D-14): the customer-portal service + the 059
// support pipeline's own dispute arm (the platform_ops module NEVER
// imports sales — no cycle; SupportService is the exported consumer
// surface the dispute rides, never a second ticket plane).
import { PortalService } from "./application/portal-service";
// PHASE-068 (W-325 — T-07, CR-44): the generic recurring sales-invoice
// engine — the register + the generation runs (the `contract_invoices`
// idempotency precedent generalized over the 0268 registers; the
// generated invoices ride the STANDING SalesInvoiceService below —
// never a forked authoring path).
import { RecurringInvoiceService } from "./application/recurring-invoice-service";
// PHASE-068 (W-326 — T-08, CR-44): the customer standing-order engine —
// the register + the per-period releases (the `blanket_orders` release
// discipline mirrored over the 0268 §3 register; the generated orders
// ride the STANDING SalesOrderService below — never a forked authoring
// path).
import { StandingOrderService } from "./application/standing-order-service";
import { PlatformOpsModule } from "../platform_ops/platform_ops.module";
import { SalesController, PartnerCreditCheckController } from "./presentation/sales.controller";
import { JobCardsController } from "./presentation/job-cards.controller";
import { CommerceController } from "./presentation/commerce.controller";
import { ReturnsController } from "./presentation/returns.controller";
import { DunningController } from "./presentation/dunning.controller";
import { AgencyPortalController } from "./presentation/agency-portal.controller";
import { TerritoriesController } from "./presentation/territories.controller";
import { TargetsController } from "./presentation/targets.controller";
import { RebatesController } from "./presentation/rebates.controller";
import { PriceAgreementsController } from "./presentation/price-agreements.controller";
import { PriceRulesController } from "./presentation/price-rules.controller";
import { SalesChannelsController } from "./presentation/sales-channels.controller";
import { DropShipController } from "./presentation/drop-ship.controller";
import { PortalAccountsController } from "./presentation/portal-accounts.controller";
import { CustomerPortalController } from "./presentation/customer-portal.controller";
// PHASE-068 (W-325 — T-07): the recurring-invoice family's own
// controller (the W-324 accrual-controller pattern — the register +
// the ladder + the generation runs + the runs board).
import { RecurringInvoicesController } from "./presentation/recurring-invoices.controller";
// PHASE-068 (W-326 — T-08): the standing-order family's own controller
// (the W-325 recurring-controller pattern — the register + the ladder +
// the single-order release run + the tenant sweep).
import { StandingOrdersController } from "./presentation/standing-orders.controller";
import { registerWarrantyExpiryJob } from "./infrastructure/warranty-expiry.job";
import { registerDunningSweepJob } from "./infrastructure/dunning-sweep.job";
import { registerRebateAccrualCloseJob } from "./infrastructure/rebate-accrual.job";
import { getBoss } from "../../infra/jobs/boss";

/**
 * Sales module (PHASE-012): the quote-to-cash chain — quotations (BR-006
 * validity, conversion) → sales orders (optional soft reservations against
 * the PHASE-010 seam) → delivery notes (G-03 COGS via the movement core,
 * no AR; BR-007 both flows) → sales invoices (G-01 credit / G-02 cash /
 * G-03 with-goods; BR-033 snapshots; BR-001 credit limits at approval with
 * the no-TOCTOU re-verification; BR-005 policy autopost) → credit notes
 * (G-04 + the W-3 original-cost re-entry; BR-004 window + mandatory
 * reference); receipts ride the PHASE-008 treasury service (keyed
 * sales.receipts.*) with audited re-allocation documents (BR-027/INV-016);
 * AR aging + customer statements as deterministic as-of recomputations
 * (RC-10; the RC-01/RC-03 tie rides the PHASE-007 'AR' framework check);
 * the invoice.overdue exactly-once job; rep attribution (commissions are
 * PHASE-017 — none exist here).
 *
 * Dependencies (DEPENDENCY_RULES §2; the phase §4): accounting (posting
 * engine, numbering) + inventory (issueStock/re-entry — sales NEVER writes
 * stock tables) + tax (resolver + INV-012 adapter) + audit +
 * notifications (the overdue digest). Every journal flows through
 * PostingEngine.post (ADR-0007).
 */
@Module({
  // PHASE-041 (CR-11): the communication module — the dunning letters
  // ride the outbound pipeline through the channel port (BR-067; the
  // 036/039 WHATSAPP/SMS QUEUED handoff delivered).
  imports: [
    AccountingModule,
    AuditModule,
    TaxModule,
    InventoryModule,
    NotificationsModule,
    CommunicationModule,
    // PHASE-043 (T-08): the ATP service the sales order lines consume
    // (the promise-date suggestion + the over-promise warning, S-10) —
    // manufacturing never imports sales, so no cycle.
    ManufacturingModule,
    // PHASE-060 (W-184 — T-11, D-12): the EXISTING purchasing plane — the
    // drop-ship link's supplier PO mints through PurchaseOrderService
    // (the DRAFT → ISSUED ladder + the approved-vendor gate + the numbering
    // + the audit, verbatim); the chain reads the PO/PO-line rows back
    // through the service's own find/findWithLines.
    PurchasingModule,
    // PHASE-060 (W-186 — T-13, D-14): the 059 platform-operations plane —
    // the dispute arm routes onto the EXISTING support ticket pipeline
    // (SupportService.submitPortalDispute — the typed INVOICE_DISPUTE
    // category); platform_ops imports neither sales nor its dependants,
    // so no DIRECT cycle.
    //
    // PHASE-060 (W-189 — T-16, dated 2026-12-12 — THE GATES WAVE'S OWN
    // CATCH + STRUCTURAL FIX, disclosed at audit-evidence/phase060-w189/):
    // the W-186 edge above closed an INDIRECT three-module cycle —
    // Sales → PlatformOps → Reporting → Sales — that the W-186 comment's
    // own "no cycle" note missed (platform_ops imported the FULL
    // ReportingModule, whose SalesModule import completes the loop). The
    // full-AppModule boots (the soak/fcm/webhook isolates) crashed with
    // UndefinedModuleException ("ReportingModule imports[7] is undefined"
    // — the SalesModule binding read mid-evaluation) and depcruise's
    // no-circular gate flagged the loop. THE FIX (the structural one,
    // DEPENDENCY_RULES §2.1's own letter — «cyclic needs move
    // responsibility down»): the run/export ENGINE moved DOWN into the
    // new ReportingCoreModule and platform_ops re-pointed at IT — this
    // edge stays plain (no forwardRef patch-over: the loop no longer
    // exists), and the same-increment re-runs prove the full-AppModule
    // boots GREEN.
    PlatformOpsModule,
  ],
  controllers: [
    SalesController,
    PartnerCreditCheckController,
    JobCardsController,
    CommerceController,
    ReturnsController,
    DunningController,
    AgencyPortalController,
    // PHASE-060 (W-178 — T-05): the sales targets + territories surfaces
    // (the 0206-seeded sales.targets + sales.territories keys; the
    // crm.depth feature gate — the pipeline/campaign family's own flag).
    TerritoriesController,
    TargetsController,
    // PHASE-060 (W-179 — T-06): the volume-rebate plane (the 0206-seeded
    // sales.rebates key; the crm.depth gate) — the append-only agreement
    // register, the G-75 period close, and the credit-note settlement.
    RebatesController,
    // PHASE-060 (W-180 — T-07): the contract price agreements (the
    // 0206-seeded pricing.agreements key; the crm.depth gate) — the
    // register + THE RESOLUTION PRECEDENCE ENGINE's probe (D-08).
    PriceAgreementsController,
    // PHASE-060 (W-181 — T-08): the price-list formula rules (the
    // 0206-seeded pricing.rules key; the crm.depth gate) — D-09's
    // register + the preview-parity route (the same derivation the
    // engine freezes into the document).
    PriceRulesController,
    // PHASE-060 (W-182 — T-09): the governed sales-channel registry (the
    // 0206-seeded sales.channels key; the crm.depth gate) — D-10's
    // register surface: the axis NEW documents bind by id (the legacy
    // channel text rides verbatim on the historical documents).
    SalesChannelsController,
    // PHASE-060 (W-184 — T-11): the drop-ship chain console (the
    // 0210-seeded sales.drop_ship key; the crm.depth gate) — the FIVE
    // routes: list/create/get/ship-confirm/bind-billing.
    DropShipController,
    // PHASE-060 (W-186 — T-13): the customer-portal plane — the ADMIN
    // console (the 0206-seeded portal.customer_accounts key; the
    // sales.customer_portal gate; the FIVE register rows) + the
    // contact-scoped portal itself (the ONE public login + the
    // portal-session views on their OWN Bearer plane — the SCIM class,
    // never the session registry).
    PortalAccountsController,
    CustomerPortalController,
    // PHASE-068 (W-325 — T-07): the recurring-invoice family's routes
    // (the register authoring/board/read + the ladder + the
    // single-template run + the tenant sweep + the runs board) on the
    // 0270-seeded sales.recurring.manage key + the family flag
    // sales.recurring_billing.
    RecurringInvoicesController,
    // PHASE-068 (W-326 — T-08): the standing-order family's routes (the
    // register authoring/board/read + the ladder [activate/pause/
    // resume/close/retire] + the single-order release run + the tenant
    // sweep) on the 0270-seeded sales.standing-orders.manage key + the
    // family flag sales.recurring_billing.
    StandingOrdersController,
  ],
  providers: [
    QuotationService,
    SalesOrderService,
    DeliveryNoteService,
    SalesInvoiceService,
    // PHASE-068 (W-321 — T-03): the deferral routing seam (the
    // SalesInvoiceService's optional constructor arm — the AppModule DI
    // wires it; the ~40 manual-construction specs keep their shape with
    // the seam unwired, and a deferred line there is the typed
    // construction refusal).
    SalesDeferralRoutingService,
    CreditNoteService,
    // PHASE-039 (0055): the customer RMA workflow (G-35/G-36/G-37 at
    // completion) + the managed-warranty register with its expiry sweep.
    ReturnsService,
    WarrantiesService,
    // PHASE-039 (0056/0057/0058): the dunning engine — the policy ladder
    // (BR-065 monotonic), the late-fee register (L1-12) with its fee
    // invoice through SalesInvoiceService, the collection-agency layer
    // (L1-11, G-39) and the partner credit reviews (L1-10).
    DunningService,
    SalesReallocationService,
    ArQueriesService,
    SalesRepService,
    InvoiceOverdueService,
    PosSaleService,
    JobCardService,
    // PHASE-017 T4-a: the job-card posting port (issue_immediate COGS at
    // approval, completion invoicing, warranty credit notes). PostingService
    // comes from AccountingModule; ReservationService from InventoryModule
    // (both imported + exported there).
    JobCardPosting,
    // PHASE-060 (W-178 — T-05): the territory tree + assignment windows +
    // the sales targets register with the vs-actual aggregation through
    // the 057 dataset law (the governed sales dataset — never raw SQL at
    // the surface).
    TerritoryService,
    TargetService,
    // PHASE-060 (W-179 — T-06): the volume-rebate service — the
    // append-only agreements, the G-75 period close (the PostingService
    // seam; the 0207 REBATE_EXPENSE/REBATE_ACCRUAL purpose pair), and the
    // settlement through the EXISTING CreditNoteService plane (never a
    // second posting path).
    RebateService,
    // PHASE-060 (W-180 — T-07): the contract price-agreement register —
    // D-08's ladder rides the pricing seam (resolveSalesPriceTraced),
    // never a second resolution implementation.
    PriceAgreementService,
    // PHASE-060 (W-181 — T-08): the price-list formula register — D-09's
    // evaluation rides the SAME pure evaluator (evaluatePriceRule) the
    // engine's FORMULA level runs (the preview-parity law).
    PriceRuleService,
    // PHASE-060 (W-182 — T-09): the governed sales-channel registry
    // service — D-10's CRUD (the code-immutable law, the no-op flip
    // refusals) + the price-list link the channel-price layer reads.
    SalesChannelsService,
    // PHASE-060 (W-184 — T-11): the drop-ship chain service — the link
    // creation (the supplier PO through the EXISTING purchasing plane),
    // THE G-76 SHIP-CONFIRM (the COGS journal at the confirm event
    // through the standing PostingService seam), and the customer
    // billing bind.
    DropShipService,
    // PHASE-060 (W-186 — T-13): the customer-portal service — the
    // contact-scoped login plane (the 0211 definer probes + the 12h
    // HMAC session), the statement/invoice/payment-link views (the
    // EXISTING AR/sales/056 reads, partner-scoped by construction), and
    // the dispute arm (the per-account budget + the honeypot + the typed
    // routing onto the 059 support pipeline).
    // PHASE-068 (W-325 — T-07): the generic recurring sales-invoice
    // engine (the register + the idempotent generation runs — the
    // standing SalesInvoiceService consumed, never re-implemented).
    PortalService,
    RecurringInvoiceService,
    // PHASE-068 (W-326 — T-08): the customer standing-order engine (the
    // register + the per-period releases with the commitment caps —
    // the standing SalesOrderService consumed, never re-implemented).
    StandingOrderService,
  ],
  exports: [
    QuotationService,
    SalesOrderService,
    DeliveryNoteService,
    SalesInvoiceService,
    CreditNoteService,
    ReturnsService,
    WarrantiesService,
    DunningService,
    SalesReallocationService,
    ArQueriesService,
    SalesRepService,
    InvoiceOverdueService,
    PosSaleService,
    JobCardService,
    JobCardPosting,
    // PHASE-068 (W-325 — T-07): the recurring-invoice engine's export
    // (the CRM billing-run service consumes it the way it consumes
    // SalesInvoiceService — the standing cross-module seam).
    RecurringInvoiceService,
  ],
})
export class SalesModule implements OnModuleInit {
  constructor(
    @Inject(WarrantiesService) private readonly warranties: WarrantiesService,
    @Inject(DunningService) private readonly dunning: DunningService,
    @Inject(RebateService) private readonly rebates: RebateService,
  ) {}

  async onModuleInit(): Promise<void> {
    // PHASE-039 T-05: the warranty expiry sweep (2:50 UTC) — the same
    // degraded-boot discipline as the scorecard sweep (registration
    // failure never takes the module down; the schedule is an idempotent
    // replace).
    await registerWarrantyExpiryJob(getBoss(), this.warranties).catch(() => undefined);
    // PHASE-039 T-07: the dunning sweep (2:45 UTC — BEFORE the warranty
    // sweep at 2:50): the BR-065 ladder pass + the credit-review-due
    // notifications, same degraded-boot discipline.
    await registerDunningSweepJob(getBoss(), this.dunning).catch(() => undefined);
    // PHASE-060 T-06 (W-179): the monthly rebate-accrual close (day-1
    // 03:05 UTC — after the nightly sweeps, closing the month that just
    // ended): the G-75 posting per in-force agreement, the same
    // degraded-boot discipline.
    await registerRebateAccrualCloseJob(getBoss(), this.rebates).catch(() => undefined);
  }
}
