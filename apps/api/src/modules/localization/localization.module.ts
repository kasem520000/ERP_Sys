import { Module } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { BudgetingModule } from "../budgeting/budgeting.module";
import { HrModule } from "../hr/hr.module";
import { SeasonPacksController } from "./presentation/season-packs.controller";
import { SeasonPacksService } from "./application/season-packs-service";
import { IslamicFinanceController } from "./presentation/islamic-finance.controller";
import { IslamicFinanceService } from "./application/islamic-finance-service";
import { JofotaraController } from "./presentation/jofotara.controller";
import { JofotaraStubService } from "./application/jofotara-service";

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
 *
 * PHASE-063 (W-240 — T-10, D-08): the JoFotara (Jordan) e-invoicing
 * STUB joins the family — THE ZATCA GATE DISCIPLINE (stub-until-
 * verified): the generation side (the UBL payload shapes + the
 * counter stamp + the QR over the 037 real-QR substrate — PURE
 * computation reusing the standing TaxModule substrates through the
 * cross-module seam, imported never re-implemented) + the
 * fail-closed typed REQUIRES_VERIFICATION refusals on every
 * clearance surface. ZERO tables (nothing persisted — the GATE
 * law), zero credentials, zero live calls.
 */
@Module({
  imports: [AccountingModule, AuditModule, BudgetingModule, HrModule],
  controllers: [SeasonPacksController, IslamicFinanceController, JofotaraController],
  providers: [SeasonPacksService, IslamicFinanceService, JofotaraStubService],
  exports: [SeasonPacksService, IslamicFinanceService, JofotaraStubService],
})
export class LocalizationModule {}
