import { Module, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { HrModule } from "../hr/hr.module";
import { getBoss } from "../../infra/jobs/boss";
import { ApprovalWorkflow } from "./application/approval-workflow";
import { EmployeeService } from "./application/employee-service";
import { EosService } from "./application/eos-service";
import { EosbService } from "./application/eosb-service";
import { LoanService } from "./application/loan-service";
import { PitEngine } from "./application/pit-engine";
import { PayoutService } from "./application/payout-service";
import { RunCalculationService } from "./application/run-calculation-service";
import { RunPostingService } from "./application/run-posting-service";
import { StatutoryProfileService } from "./application/statutory-profile-service";
import { StructureService } from "./application/structure-service";
import { registerPayrollJobs } from "./infrastructure/run-calculation.job";
import { RemittanceExportService } from "./application/remittance-export-service";
import { PayrollController } from "./presentation/payroll.controller";

/**
 * Payroll module (PHASE-029; DR-005/ED-05 — financial scope only): the
 * PII-restricted employee financial file, versioned salary structures
 * (BR-052), monthly runs posting exactly one G-29 journal through the
 * PHASE-007 engine (BR-053 engine-only payroll accounts; INV-025
 * totals law; INV-013 idempotency), G-30 payouts + treasury movements
 * (INV-019), BR-054-capped employee loans against the tenant-mapped
 * control account, and the BR-055 tenant-policy EOS provision with the
 * G-31 termination settlement.
 *
 * Dependencies (DEPENDENCY_RULES §2; phase §4): accounting (the posting
 * engine owns every journal — ADR-0007; periods, numbering, purposes) +
 * audit. PHASE-046 (W-3, D-08): the HR module joins as the READ-side
 * feed boundary — the run calculation calls FeedService.variableFeed ONCE
 * per run (the 045 handoff contract's single consumption boundary; BR-084's
 * read-only law enforced in its SQL — hr grants payroll nothing but the
 * feed read; D-09's atomicity floor is imported directly from
 * hr/infrastructure — the same cross-module infra precedent, dep-cruise
 * clean at W-3: no cycle, no layering rule crossed, recorded in the W-3
 * evidence). Cross-module READ refs: tenancy branches, cost centers,
 * projects, treasury cash accounts. cash_movements is written ONLY
 * through the treasury store API (treasury-owned). Nothing writes the
 * payroll tables but payroll services (MODULE_BOUNDARIES write matrix);
 * no other module reads employee PII.
 *
 * The bounded run-calculation job (ADR-0008 — ids-only payloads, no PII
 * in jobs per TENANT_ISOLATION §3) registers tolerant at boot
 * (degrade-the-feature-never-the-platform).
 *
 * PHASE-062 (W-218 — T-10, FD-23): PayoutService joins the exports — the
 * ux print studio composes the payslips() READ seam (the same masked
 * per-run batch the payroll surface renders; the ux module import is
 * the partners-module cross-module-service precedent shape).
 */
@Module({
  imports: [AccountingModule, AuditModule, HrModule],
  controllers: [PayrollController],
  providers: [
    EmployeeService,
    StructureService,
    RunCalculationService,
    ApprovalWorkflow,
    RunPostingService,
    PayoutService,
    LoanService,
    EosService,
    // PHASE-046 (W-2): the statutory-compliance engines (T-03/T-04/T-06).
    StatutoryProfileService,
    PitEngine,
    EosbService,
    // PHASE-046 (W-4, T-08): the remittance export (the 028 exceljs
    // pattern — read-only + audited, BR-086).
    RemittanceExportService,
  ],
  exports: [
    EmployeeService,
    RunCalculationService,
    EosService,
    StatutoryProfileService,
    PitEngine,
    EosbService,
    // PHASE-062 (W-218 — T-10, FD-23): the payslip print's read seam.
    PayoutService,
  ],
})
export class PayrollModule implements OnModuleInit {
  async onModuleInit(): Promise<void> {
    await registerPayrollJobs(getBoss()).catch((error) => {
      void error;
    });
  }
}
