import { Module, type OnModuleInit } from "@nestjs/common";
import { Inject } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { TreasuryModule } from "../treasury/treasury.module";
import { SalesModule } from "../sales/sales.module";
// PHASE-061 (W-195 — T-03): the tier-flip + expiry-notice inbox legs ride
// the notifications module's InboxService (the notes-module precedent —
// the shared inbox plane; no new module edge beyond the standing sweep
// consumers' own shape).
import { NotificationsModule } from "../notifications/notifications.module";
import { getBoss } from "../../infra/jobs/boss";
import { PosTerminalService } from "./application/terminal-service";
import { PosShiftFlowService } from "./application/shift-flow-service";
import { PosFloorService } from "./application/floor-service";
import { PosReceiptService } from "./application/receipt-service";
import { PosZReportService } from "./application/zreport-service";
// PHASE-061 (W-194 — T-02): the loyalty core — the earn/redeem engine over
// the 0212 registers with the G-77 liability journals through the standing
// PostingService seam (AccountingModule already imported).
import { LoyaltyService } from "./application/loyalty-service";
// PHASE-061 (W-195 — T-03): the FIFO expiry sweep — the pg-boss nightly job
// (the notes-calendar registration shape) + the tier engine's own sweep.
import { LoyaltyExpirySweepService } from "./application/loyalty-expiry-sweep-service";
// PHASE-061 (W-196 — T-04): the gift-card core — the register + the
// APPEND-ONLY ledger + the INV-044 floors (the checkout redemption rides
// the sale UoW through the pos-channel bridge).
import { GiftCardService } from "./application/gift-card-service";
// PHASE-061 (W-197 — T-05): the gift-card expiry sweep — the EXPIRE kind's
// own writer (the register flip + the breakage journal + G-78's expiry
// leg, the pg-boss nightly pass).
import { GiftCardExpirySweepService } from "./application/gift-card-expiry-sweep-service";
// PHASE-061 (W-199 — T-07, D-07): the external-POS API — the scoped-token
// lifecycle (the 055 api-keys shape adapted: the hash-only issuance, the
// show-once reveal, the rotation pair, the per-token rate window) + the
// order-push service (the SAME PosSaleService.submitOffline seam — never
// a second sale path).
import { PosApiTokenService } from "./application/pos-api-token-service";
import { PosExternalOrderService } from "./application/pos-external-order-service";
// PHASE-061 (W-201 — T-10, D-12/D-15): the scale parse — the scanned
// 13-digit weight barcode parsed to a priced POS line through the
// tenant's pos.scale_prefix_rules settings rows (the settings plane,
// never a table; a query, never a mutation).
import { ScaleParseService } from "./application/scale-parse-service";
// PHASE-061 (W-202 — T-11/T-12, D-11): the hardware profile register —
// the 0214 pos_hardware_profiles table's FIRST writer (the CRUD + the
// test-ack stamp; the panel's test actions run client-side over the
// W-200 web service).
import { HardwareProfileService } from "./application/hardware-profile-service";
import { registerLoyaltyJobs } from "./infrastructure/loyalty-expiry.job";
import { registerGiftCardJobs } from "./infrastructure/gift-card-expiry.job";
import { PosController } from "./presentation/pos.controller";
import { LoyaltyController } from "./presentation/loyalty.controller";
import { GiftCardsController } from "./presentation/gift-cards.controller";
// PHASE-061 (W-199 — T-07): the token admin console (the session plane —
// the 0215-seeded pos.api_tokens key) + the public order-push endpoint
// (the token plane — PUBLIC_ROUTES 31 → 32).
import { PosApiTokensController } from "./presentation/pos-api-tokens.controller";
import { PosExternalController } from "./presentation/pos-external.controller";
// PHASE-061 (W-202 — T-11/T-12): the hardware profile console (the
// session plane — the 0215-seeded pos.hardware key).
import { HardwareProfilesController } from "./presentation/hardware-profiles.controller";
// PHASE-061 (W-203 — T-13): the reporting registry's own pos query engine
// joins the module's providers — the gift-card console's LIABILITY READ
// (D-14: the G-78 GL-vs-register tie rendered verbatim by the register's
// console; the SAME derivation the pos.gift-card-liability report asserts
// block-on-fail — never a second SQL copy, the ONE store-backed read).
import { PosQueriesService } from "./application/pos-queries";

/**
 * POS module (PHASE-016): the terminal layer over sales — terminal
 * registry + device enrollment, POS-grade shift UX over the treasury
 * shift model, the table-service floor (ledger-free until payment),
 * receipts through the PHASE-013 print templates, and the Z report.
 *
 * The SALE itself posts through the sales module's PosSaleService
 * (`sales/application/pos-channel` — a POS sale IS a sales invoice);
 * this module imports SalesModule for that service and exposes the
 * terminal/floor/receipt surfaces. The narrow sync slice lives in
 * SyncModule (same phase; §11 boundary).
 */
@Module({
  imports: [AccountingModule, AuditModule, TreasuryModule, SalesModule, NotificationsModule],
  controllers: [
    PosController,
    LoyaltyController,
    GiftCardsController,
    // PHASE-061 (W-199 — T-07): the token admin console + the public push.
    PosApiTokensController,
    PosExternalController,
    // PHASE-061 (W-202 — T-11/T-12): the hardware profile console.
    HardwareProfilesController,
  ],
  providers: [
    PosTerminalService,
    PosShiftFlowService,
    PosFloorService,
    PosReceiptService,
    PosZReportService,
    // PHASE-061 (W-194 — T-02): the loyalty engine (exported for the sale
    // path's checkout hook — the earn rides the sale UoW).
    LoyaltyService,
    // PHASE-061 (W-195 — T-03): the expiry sweep engine (the pg-boss job's
    // own body; plain-callable for the specs).
    LoyaltyExpirySweepService,
    // PHASE-061 (W-196 — T-04): the gift-card engine (the register + the
    // INV-044 floors; exported for the pos-channel checkout bridge).
    GiftCardService,
    // PHASE-061 (W-197 — T-05): the gift-card expiry sweep engine (the
    // pg-boss job's own body; plain-callable for the specs).
    GiftCardExpirySweepService,
    // PHASE-061 (W-199 — T-07): the external-POS token lifecycle (the
    // 0214 register's ONLY writer) + the order-push service (the same
    // PosSaleService.submitOffline seam the sync plane rides).
    PosApiTokenService,
    PosExternalOrderService,
    // PHASE-061 (W-201 — T-10): the scale parse engine (the checkout's
    // scanned-weight-barcode query — a lookup the counter consumes).
    ScaleParseService,
    // PHASE-061 (W-202 — T-11/T-12): the hardware profile engine (the
    // 0214 register's CRUD + the test-ack stamp).
    HardwareProfileService,
    // PHASE-061 (W-203 — T-13): the pos query engine (stateless — the
    // ambient tenant UoW; the gift-card console's liability read rides
    // its G-78 tie, the reporting registry's own derivation).
    PosQueriesService,
  ],
  exports: [PosTerminalService, PosShiftFlowService, PosFloorService, PosZReportService, LoyaltyService, GiftCardService],
})
export class PosModule implements OnModuleInit {
  constructor(
    // PHASE-061 (W-195 — T-03): the nightly expiry sweep's registration.
    @Inject(LoyaltyExpirySweepService)
    private readonly loyaltyExpirySweep: LoyaltyExpirySweepService,
    // PHASE-061 (W-197 — T-05): the gift-card expiry sweep's registration.
    @Inject(GiftCardExpirySweepService)
    private readonly giftCardExpirySweep: GiftCardExpirySweepService,
  ) {}

  /**
   * The daily retail-sweep jobs (ADR-0008 — the notes-calendar
   * registration shape): the loyalty FIFO expiry sweep (cron 03:05) +
   * the gift-card expiry sweep (cron 03:20, G-78's own kind writer).
   * Degrade-the-feature-never-the-platform (a failing queue never
   * blocks the boot).
   */
  async onModuleInit(): Promise<void> {
    await registerLoyaltyJobs(getBoss(), this.loyaltyExpirySweep).catch((error) => {
      void error;
    });
    await registerGiftCardJobs(getBoss(), this.giftCardExpirySweep).catch((error) => {
      void error;
    });
  }
}
