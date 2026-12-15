import { Module } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { BudgetingModule } from "../budgeting/budgeting.module";
import { HrModule } from "../hr/hr.module";
import { SeasonPacksController } from "./presentation/season-packs.controller";
import { SeasonPacksService } from "./application/season-packs-service";
import { IslamicFinanceController } from "./presentation/islamic-finance.controller";
import { IslamicFinanceService } from "./application/islamic-finance-service";

/**
 * PHASE-063 (W-236 — T-06): the localization module's own Nest
 * registration — the family's FIRST controller plane (the earlier 063
 * waves were pure services consumed at other modules' seams: the
 * Umm al-Qura conversion + prayer hints + the Tafqeet platform; this
 * wave's season packs are the family's own register). The budget +
 * shift consumption seams ride the EXISTING engines' exported services
 * (BudgetingModule's version/grid planes + HrModule's roster engine —
 * imported, never re-implemented).
 *
 * PHASE-063 (W-238 — T-08): the Islamic-finance pack joins the family
 * — the murabaha/tawarruq registers' own plane. THE POSTING-ENGINE
 * MONOPOLY (ADR-0007): the recognition journal rides the STANDING
 * AccountingModule's exported PostingService (imported + injected,
 * never re-implemented — never a second posting path); the SoD law
 * (creator ≠ poster) rides the service floor + the family's two
 * 0231-seeded keys at the routes.
 */
@Module({
  imports: [AccountingModule, AuditModule, BudgetingModule, HrModule],
  controllers: [SeasonPacksController, IslamicFinanceController],
  providers: [SeasonPacksService, IslamicFinanceService],
  exports: [SeasonPacksService, IslamicFinanceService],
})
export class LocalizationModule {}
