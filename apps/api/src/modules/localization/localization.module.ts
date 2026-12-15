import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { BudgetingModule } from "../budgeting/budgeting.module";
import { HrModule } from "../hr/hr.module";
import { SeasonPacksController } from "./presentation/season-packs.controller";
import { SeasonPacksService } from "./application/season-packs-service";

/**
 * PHASE-063 (W-236 — T-06): the localization module's own Nest
 * registration — the family's FIRST controller plane (the earlier 063
 * waves were pure services consumed at other modules' seams: the
 * Umm al-Qura conversion + prayer hints + the Tafqeet platform; this
 * wave's season packs are the family's own register). The budget +
 * shift consumption seams ride the EXISTING engines' exported services
 * (BudgetingModule's version/grid planes + HrModule's roster engine —
 * imported, never re-implemented).
 */
@Module({
  imports: [AuditModule, BudgetingModule, HrModule],
  controllers: [SeasonPacksController],
  providers: [SeasonPacksService],
  exports: [SeasonPacksService],
})
export class LocalizationModule {}
