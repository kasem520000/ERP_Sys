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
import { registerLoyaltyJobs } from "./infrastructure/loyalty-expiry.job";
import { registerGiftCardJobs } from "./infrastructure/gift-card-expiry.job";
import { PosController } from "./presentation/pos.controller";
import { LoyaltyController } from "./presentation/loyalty.controller";
import { GiftCardsController } from "./presentation/gift-cards.controller";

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
  controllers: [PosController, LoyaltyController, GiftCardsController],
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
