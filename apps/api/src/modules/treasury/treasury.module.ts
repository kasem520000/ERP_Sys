import { Module, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { TaxModule } from "../tax/tax.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AccountService } from "./application/account-service";
import { AllocationService } from "./application/allocation-service";
import { ReceiptService } from "./application/receipt-service";
import { PaymentService } from "./application/payment-service";
import { PettyCashGuard } from "./application/petty-cash-service";
import { TransferService } from "./application/transfer-service";
import { ExpenseService } from "./application/expense-service";
import { ShiftService } from "./application/shift-service";
import { StatementImportService } from "./application/statement-import-service";
import { BankRecService } from "./application/bank-rec-service";
import { TreasuryReconciliationService } from "./application/treasury-reconciliation-service";
import { SettlementCore } from "./application/fx-settlement";
import { ForecastService } from "./application/forecast-service";
import { CashPositionService } from "./application/position-service";
import { GuaranteesService } from "./application/guarantees-service";
import { VaultsService } from "./application/vaults-service";
import { CustodyService } from "./application/custody-service";
import { SpendService } from "./application/spend-service";
import { CardsService } from "./application/cards-service";
import { registerGuaranteesJob } from "./infrastructure/guarantees-sweep.job";
import { getBoss } from "../../infra/jobs/boss";
import { TreasuryController } from "./presentation/treasury.controller";

/**
 * Treasury module (PHASE-008): cash/bank/petty accounts, receipts &
 * payments with partner allocations, petty cash, transfers with charges,
 * expenses, cashier shifts, bank statement import + matching + the
 * per-account period lock, and the INV-019 reconciliation check registered
 * into the PHASE-007 framework.
 *
 * Dependencies (DEPENDENCY_RULES §2; the phase §4): accounting (posting
 * engine, periods, numbering, reconciliation framework) + audit — treasury
 * never writes GL tables directly; every journal flows through
 * PostingEngine.post/reverse (ADR-0007). cash_movements is written ONLY by
 * treasury services (MODULE_BOUNDARIES write matrix).
 */
@Module({
  // PHASE-009: + TaxModule (the G-11 expense VAT leg consumes the resolver
  // + posting adapter — the phase doc §4's "consumed by treasury" edge).
  // PHASE-053 (W-60): + NotificationsModule — the guarantees expiry
  // sweep's inbox writer (the asset-expiry-sweep wiring precedent).
  imports: [AccountingModule, AuditModule, TaxModule, NotificationsModule],
  controllers: [TreasuryController],
  providers: [
    SettlementCore,
    AccountService,
    AllocationService,
    ReceiptService,
    PaymentService,
    PettyCashGuard,
    TransferService,
    ExpenseService,
    ShiftService,
    StatementImportService,
    BankRecService,
    TreasuryReconciliationService,
    // PHASE-053 (W-59 — T-09/T-02, A-08/D-11): the cash-flow forecast
    // assembly (the three feeds) + the daily cash-position drill-down.
    ForecastService,
    CashPositionService,
    // PHASE-053 (W-60 — T-10, D-12): the bank-guarantees register + the
    // expiry sweep (THE EIGHTH standing isolate).
    GuaranteesService,
    // PHASE-053 (W-60 — T-07/T-08, D-12): the vault registers + the
    // multi-currency cash boxes (the ledger face rides cash_movements —
    // the 0144 source widening's writer).
    VaultsService,
    // PHASE-053 (W-61 — T-11, D-13): the employee custody/advance
    // documents — the 038 pattern applied to employees (the 0145
    // settlements ledger + the custody_document source widening's
    // writer).
    CustodyService,
    // PHASE-053 (W-61 — T-11 + items 13–15, D-13): the employee-spend
    // family — the travel requests (the BR-023 bridged path) + the
    // per-diem/mileage rate registers + the settlement reconciliation
    // read (ledger-free: the registers gate and record).
    SpendService,
    // PHASE-053 (W-61 — T-11 + items 13–15, D-13): the corporate cards —
    // the register + the statement-line → claim splitting + the
    // reconciliation surfaces + the split-payment allocments (T-13).
    CardsService,
  ],
  exports: [
    AccountService,
    // PHASE-056 (W-109 — T-14, D-13): the statement-import surface joined the
    // exports — the aggregator bank feeds ride the EXISTING import machinery
    // (never a new engine; the integrations module's bank-feed service
    // consumes it through the module boundary).
    StatementImportService,
    // PHASE-064 (W-257 — T-09, dated 2026-12-18): BankRecService joined the
    // exports — the AI family's bank-match suggestions ACCEPT through the
    // EXISTING manualMatch flow UNCHANGED (never a second match engine;
    // the module boundary stays the only seam — treasury never imports
    // the AI family, no circular edge).
    BankRecService,
    AllocationService,
    ReceiptService,
    PaymentService,
    TransferService,
    ExpenseService,
    ShiftService,
    PettyCashGuard,
  ],
})
export class TreasuryModule implements OnModuleInit {
  constructor(private readonly guarantees: GuaranteesService) {}

  async onModuleInit(): Promise<void> {
    // THE EIGHTH STANDING ISOLATE (W-60): the guarantees expiry sweep —
    // the registration is idempotent (the catch-and-continue shape;
    // the queue + the named schedule never double-register).
    await registerGuaranteesJob(getBoss(), this.guarantees).catch((error) => {
      void error;
    });
  }
}
