import { Module } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { TreasuryModule } from "../treasury/treasury.module";
import { SalesModule } from "../sales/sales.module";
import { PosTerminalService } from "./application/terminal-service";
import { PosShiftFlowService } from "./application/shift-flow-service";
import { PosFloorService } from "./application/floor-service";
import { PosReceiptService } from "./application/receipt-service";
import { PosZReportService } from "./application/zreport-service";
// PHASE-061 (W-194 — T-02): the loyalty core — the earn/redeem engine over
// the 0212 registers with the G-77 liability journals through the standing
// PostingService seam (AccountingModule already imported).
import { LoyaltyService } from "./application/loyalty-service";
import { PosController } from "./presentation/pos.controller";
import { LoyaltyController } from "./presentation/loyalty.controller";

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
  imports: [AccountingModule, AuditModule, TreasuryModule, SalesModule],
  controllers: [PosController, LoyaltyController],
  providers: [
    PosTerminalService,
    PosShiftFlowService,
    PosFloorService,
    PosReceiptService,
    PosZReportService,
    // PHASE-061 (W-194 — T-02): the loyalty engine (exported for the sale
    // path's checkout hook — the earn rides the sale UoW).
    LoyaltyService,
  ],
  exports: [PosTerminalService, PosShiftFlowService, PosFloorService, PosZReportService, LoyaltyService],
})
export class PosModule {}
