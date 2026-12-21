import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { PartnerSubledgerService } from "../partners/application/subledger-service";
import { PostingBudgetGuard } from "../budgeting/application/posting-guard";
import { CoaService } from "./application/coa-service";
import { PeriodService } from "./application/period-service";
import { FxService } from "./application/fx-service";
import { PostingService } from "./application/posting-service";
import { JournalService } from "./application/journal-service";
import { GlQueries } from "./application/gl-queries";
import { NumberingService } from "./application/numbering-service";
import { OpeningBalancesPostingService } from "./application/opening-balances-service";
import { YearEndService } from "./application/year-end-service";
import { ReconciliationService } from "./application/reconciliation-service";
import { DimensionDefinitionsService } from "./application/dimension-definitions-service";
import { CostCenterHierarchyService } from "./application/cost-center-hierarchy.service";
import { FxRevaluationService } from "./application/fx-revaluation-service";
import { SegmentStatementsService } from "./application/segment-statements.service";
import { PartnerNettingService } from "./application/partner-netting-service";
import { IntercompanyVoucherService } from "./application/intercompany-voucher-service";
import { IcTradeService } from "./application/ic-trade-service";
import { DualBookService } from "./application/dual-book.service";
// PHASE-053 (W-62 — T-12): the closing checklist + group close service
// (the persisted close plan driving the standing period machinery + the
// A-04 orchestration read).
import { ClosingChecklistService } from "./application/closing-checklist-service";
// PHASE-068 (W-320 — T-02, CR-44): the allocation-schedule engine — the
// register + the period-grid generation + the future-only amendments
// + the period-run job (the D-14 066/067 schedule interface's writer
// side; every posting rides the standing PostingService, D-04).
import { AllocationScheduleService } from "./application/allocation-schedule-service";
import { AllocationAmendmentService } from "./application/allocation-amendment-service";
import { AllocationPeriodRunService } from "./application/allocation-period-run-service";
// PHASE-068 (W-321 — T-03, CR-44): the deferred-revenue liability
// balances read service (the §2.2 balance report's + the W-330/W-331
// contracts' own data plane — a pure fold over the W-320 register,
// never a mutated column).
import { DeferredBalancesService } from "./application/deferred-balances-service";
// PHASE-068 (W-323 — T-05, CR-44): the prepaid-expense coverage
// balances read service (the coverage balance report's + the
// W-330/W-331 contracts' own data plane — the deferred twin's
// supplier-side mirror, a pure fold over the W-320 register, never a
// mutated column).
import { PrepaidBalancesService } from "./application/prepaid-balances-service";
// PHASE-068 (W-322 — T-04, CR-44): the revenue-recognition service —
// the IFRS-15 five-step operational layer over the standing engine
// (the performance-obligation model + the recognition authoring + the
// five-step read + the board + the D-15 048 interface hook; it computes
// and never posts — the W-320 PeriodRunService stays the recognition
// entry's only posting path, D-04).
import { RevenueRecognitionService } from "./application/revenue-recognition-service";
// PHASE-068 (W-324 — T-06, CR-44): the accrual auto-reversal engine —
// the recurring_journals machinery extended with the auto-reversal
// pair (accrue at close, reverse first day of the next period,
// BR-119/D-06): the accrual DRAFT through the standing recurring
// machinery + the approval path from DRAFT riding the standing
// lifecycle + the mirror reversal through the standing engine (D-04)
// + the close-checklist section fold.
import { AccrualService } from "./application/accrual-service";
import { AccountingController } from "./presentation/accounting.controller";
import { JournalsController } from "./presentation/journals.controller";
import { GlController } from "./presentation/gl.controller";
import { AllocationController } from "./presentation/allocation.controller";
// PHASE-068 (W-324 — T-06): the accrual family's own controller (the
// W-320 allocation-controller pattern — the recurring_journals surface
// extended with the auto-reversal pair + the runs + the close-checklist
// section read).
import { AccrualController } from "./presentation/accrual.controller";
import { PARTNER_SUBLEDGER_PORT } from "./application/partner-subledger-port";
import { BUDGET_AVAILABILITY_PORT } from "./application/budget-availability-port";

/**
 * Accounting module (PHASE-007): the posting engine + fiscal calendar + GL.
 * The partner-subledger port (declared in THIS module's application layer)
 * is bound here to the partners module's implementation — the sanctioned
 * MODULE_BOUNDARIES seam (partners owns the subledger table; the posting
 * transaction calls the port so entry + subledger rows commit atomically,
 * INV-009). The engine itself imports nothing (ADR-0007); no accounting
 * layer file imports any business module (DEPENDENCY_RULES §2 — this
 * binding is the module's composition point, above the layers).
 */
@Module({
  imports: [AuditModule],
  controllers: [AccountingController, JournalsController, GlController, AllocationController, AccrualController],
  providers: [
    { provide: PARTNER_SUBLEDGER_PORT, useClass: PartnerSubledgerService },
    // PHASE-053 (W-53 — T-03, A-11): the budget-availability seam — the
    // budgeting module's PostingBudgetGuard (the second composition-point
    // binding, the partner-subledger precedent's own class; DR-004's
    // letter holds: the PURE engine stays budget-free).
    { provide: BUDGET_AVAILABILITY_PORT, useClass: PostingBudgetGuard },
    CoaService,
    PeriodService,
    FxService,
    PostingService,
    JournalService,
    GlQueries,
    NumberingService,
    OpeningBalancesPostingService,
    YearEndService,
    ReconciliationService,
    DimensionDefinitionsService,
    CostCenterHierarchyService,
    FxRevaluationService,
    SegmentStatementsService,
    PartnerNettingService,
    IntercompanyVoucherService,
    IcTradeService,
    DualBookService,
    ClosingChecklistService,
    AllocationScheduleService,
    AllocationAmendmentService,
    AllocationPeriodRunService,
    DeferredBalancesService,
    // PHASE-068 (W-323 — T-05): the coverage balances fold (the prepaid
    // read — the deferred twin's supplier-side mirror).
    PrepaidBalancesService,
    RevenueRecognitionService,
    // PHASE-068 (W-324 — T-06): the accrual auto-reversal engine (the
    // recurring machinery extended with the pair — the standing
    // JournalService + PostingService consumed, never re-implemented).
    AccrualService,
  ],
  exports: [
    CoaService,
    PeriodService,
    FxService,
    PostingService,
    JournalService,
    GlQueries,
    NumberingService,
    OpeningBalancesPostingService,
    YearEndService,
    ReconciliationService,
    DimensionDefinitionsService,
    CostCenterHierarchyService,
    FxRevaluationService,
    SegmentStatementsService,
    PartnerNettingService,
    IntercompanyVoucherService,
    IcTradeService,
    DualBookService,
    ClosingChecklistService,
    AllocationScheduleService,
    AllocationAmendmentService,
    AllocationPeriodRunService,
    DeferredBalancesService,
    // PHASE-068 (W-323 — T-05): the coverage balances fold (the prepaid
    // read — the deferred twin's supplier-side mirror).
    PrepaidBalancesService,
    RevenueRecognitionService,
    // PHASE-068 (W-324 — T-06): the accrual auto-reversal engine (the
    // recurring machinery extended with the pair).
    AccrualService,
  ],
})
export class AccountingModule {}
