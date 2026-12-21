import { Module, OnModuleDestroy, OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { FilesModule } from "../files/files.module";
import { IdentityModule } from "../identity/identity.module";
import { PartnersModule } from "../partners/partners.module";
import { InventoryModule } from "../inventory/inventory.module";
import { PurchasingModule } from "../purchasing/purchasing.module";
import { SalesModule } from "../sales/sales.module";
import { TaxModule } from "../tax/tax.module";
import { TenancyModule } from "../tenancy/tenancy.module";
import { TreasuryModule } from "../treasury/treasury.module";
import { ReportingCoreModule } from "./reporting-core.module";
import { getBoss } from "../../infra/jobs/boss";
import { effectivePermissions } from "../identity/infrastructure/identity.store";
import {
  RunService,
  recordJobFailureAfterRollback,
  REPORT_JOB_QUEUE,
} from "./application/run-service";
import { ReportingController } from "./presentation/reporting.controller";
import { REPORT_CONTRACTS } from "./registry";
import { validateRegistry } from "./registry/runtime";
import { ContractValidationError } from "./domain/reporting-errors";
import { setRenderEngine, getRenderEngine } from "./application/render/engine-holder";
import { ChromiumRenderEngine } from "./application/render/render-engine";
import { withTenant } from "../../infra/db/tenant-context";
import { ownTenantBaseCurrency } from "../../infra/settings/setting-reader";

/**
 * PHASE-013 · the reporting module (ADR-0011; REPORTING_ARCHITECTURE §1):
 * the contract registry + execution orchestration + exports + print
 * templates. It owns ONLY report_runs/print_templates (migration 0020) —
 * all business truth is read through the imported modules' published
 * query services (RISK-016); nothing depends on reporting except the UI.
 *
 * Boot rule (§2): the registry validates every contract at boot — a
 * malformed contract fails startup (meta-tested). The known-permission
 * set is asserted against the seeded catalog by the registry meta-tests
 * (permissions-drift keeps the seed ↔ matrix parity).
 */

const KNOWN_PERMISSION_KEYS: ReadonlySet<string> = new Set([
  "reporting.reports.run",
  "reporting.reports.export",
  "reporting.templates.manage",
  "reports.financial.tb.read",
  "reports.financial.gl.read",
  "reports.financial.is.read",
  "reports.financial.bs.read",
  "reports.financial.cf.read",
  "reports.financial.close.read",
  "reports.accounting.cost-centers.read",
  "accounting.journals.read",
  "reports.ar.aging.read",
  "reports.ap.aging.read",
  "sales.statements.read",
  "purchasing.statements.read",
  "reports.ar-alloc.read",
  "partners.balances.read",
  "reports.sales.by-item.read",
  "reports.sales.by-customer.read",
  "reports.sales.by-rep.read",
  "reports.sales.by-paymethod.read",
  "reports.sales.pipeline.read",
  "reports.sales.by-branch.read",
  "reports.sales.profitability.read",
  "reports.purchasing.by-supplier.read",
  "reports.purchasing.by-item.read",
  "reports.purchasing.grni.read",
  "purchasing.po.read",
  "reports.purchasing.matching.read",
  "inventory.stock.read",
  "inventory.moves.read",
  "inventory.valuation.read",
  "inventory.batches.read",
  "inventory.counts.read",
  "inventory.serials.read",
  "treasury.cash.read",
  "treasury.receipts.read",
  "treasury.payments.read",
  "treasury.petty.read",
  "treasury.expenses.read",
  "treasury.shifts.read",
  "treasury.bankrec.read",
  "reports.treasury.fx.read",
  "reports.tax.vat-return.read",
  "reports.tax.summary.read",
  // PHASE-035 T-06: the e-invoicing submission-log report rides the module's
  // existing e-invoicing permission (the §12 module-register convention —
  // same key as every /tax/einvoicing route; zero-drift stays 245=245).
  "tax.einvoicing.manage",
  // PHASE-036 (recorded 034-tree repair): the restored-lineage consolidation
  // report contracts (consolidated TB/IS/BS + the eliminations log) ride
  // consolidation.reports.view — seeded by 0004 §x since PHASE-034 but
  // missing from this boot-time known set (the 035 evidence run covered
  // only its spec subset, so the boot rule never fired on a full-suite
  // boot; crm/billing and the other AppModule-booting specs surfaced it).
  "consolidation.reports.view",
  "platform.audit.read",
  "platform.users.read",
  "platform.reporting.read",
  "platform.tenants.read",
  // PHASE-018 (0026 seed): the manufacturing report keys
  "manufacturing.costing.read",
  "manufacturing.genealogy.read",
  "manufacturing.qc.manage",
  // PHASE-042 (0065 seed): the OEE reports' key (the work-center
  // utilization + downtime-analysis contracts)
  "manufacturing.oee.read",
  // PHASE-019 (0027 seed): the CRM services report key
  "crm.contracts.manage",
  // PHASE-026 (0037 seed): the fixed-assets report keys
  "fixed_assets.reports.view",
  // PHASE-049 (0108 §1 seed, matrix §3.27 — W-22, T-16, dated
  // 2026-11-22): the CMMS report keys (the same §12 module-register
  // convention — the four contracts ride the module's own read keys
  // the /assets routes ride: maintenance-costs + maintenance-backlog on
  // the orders key, meter-readings on the meters key, expiry-register
  // on the renewal-registers key).
  "assets.maintenance.view",
  "assets.meters.view",
  "assets.expiry.view",
  // PHASE-050 (0116 §5a seed, matrix §3.28 — W-30, T-17, dated
  // 2026-11-23): the quality report key (the same §12 module-register
  // convention — the four contracts ride the module's own finance-read
  // key the /quality routes ride).
  "quality.view",
  // PHASE-051 (0122 §5 seed, matrix §3.29 — W-40, T-15, dated
  // 2026-11-26): the trade report keys (the same §12 module-register
  // convention — the four contracts ride the module's own read keys
  // the /trade routes ride: lc-register on trade.lc.view,
  // customs-declaration-register on trade.customs.view,
  // shipment-status on trade.shipments.view, duty-drawback-status on
  // trade.view).
  "trade.lc.view",
  "trade.customs.view",
  "trade.shipments.view",
  "trade.view",
  // PHASE-052 (0130 §5 seed, matrix §3.30 — W-49, T-14, dated
  // 2026-11-28): the workflow report keys (the same §12 module-register
  // convention — the two contracts ride the module's own keys the
  // /workflow routes ride: pending-approvals on workflow.inbox.act,
  // sla-aging on workflow.escalation.manage).
  "workflow.inbox.act",
  "workflow.escalation.manage",
  // PHASE-053 (0142 §1 seed, matrix §3.30 — W-64, T-15, dated
  // 2026-12-04): the accounting-depth + treasury-depth report keys
  // (the same §12 module-register convention — the eight contracts
  // ride the modules' own keys the routes ride: segment-pnl +
  // cash-flow-indirect + dimension-analysis on
  // accounting.journal_entries.view, fx-revaluation on
  // accounting.revaluation.run, netting-statement on
  // accounting.netting.manage, cash-flow-forecast on
  // treasury.forecasts.manage, cash-position on
  // treasury.position.view, guarantees-register on
  // treasury.guarantees.manage).
  "accounting.journal_entries.view",
  "accounting.revaluation.run",
  "accounting.netting.manage",
  "treasury.forecasts.manage",
  "treasury.position.view",
  "treasury.guarantees.manage",
  // PHASE-054 (0152 §1 seed, matrix §3.7 — W-80, T-16, dated
  // 2026-12-05): the tax-compliance report keys (the same §12
  // module-register convention — the contracts ride the modules' own
  // keys the routes ride: provision-summary + multi-year-statement on
  // tax.provisions.view, withholding-statement on tax.withholding.manage,
  // calendar-obligations on tax.calendar.view, transfer-pricing-extract
  // on tax.transfer_pricing.view).
  "tax.provisions.view",
  "tax.withholding.manage",
  "tax.calendar.view",
  "tax.transfer_pricing.view",
  // PHASE-027 (0038 seed): the notes/installments report keys
  "notes.notes.view",
  "installments.plans.view",
  // PHASE-028 (0004 pre-seeded §3.13): the budgeting report key
  "budgeting.reports.view",
  // PHASE-029 (0004 pre-seeded §3.14): the payroll report key
  "payroll.reports.view",
  // PHASE-038 (0051 §9 seed): the sourcing report keys ride the RFQ read
  // permission (the §12 module-register convention — both contracts gate on
  // the same `purchasing.rfqs.read` key as the /purchasing/rfq routes).
  "purchasing.rfqs.read",
  // PHASE-039 (0056 §9 seed): the returns + collections report keys ride
  // their route permissions (the same §12 convention — the RMA register
  // gates on sales.rma.read like the /sales/returns routes; the dunning
  // status worklist on sales.dunning.manage like the dunning routes).
  "sales.rma.read",
  "sales.dunning.manage",
  // PHASE-041 (0064 seed): the communications report key — the delivery
  // log gates on communication.outbox.read (the same §12 convention —
  // the key the outbox ledger's read surface rides).
  "communication.outbox.read",
  // PHASE-042 (0065 seed): the manufacturing-execution report keys — the
  // utilization/OEE + downtime-analysis contracts gate on the OEE read key
  // the /manufacturing/oee route rides (the same §12 convention); the
  // rework-cost + cost-variance contracts ride the 0026 costing key.
  "manufacturing.oee.read",
  // PHASE-044 (0071 seed, matrix §3.21): the WMS intelligence report keys
  // — bin-contents rides the locations key, the cycle-count variance the
  // cycle_counts key, and the ABC classification the analysis-tier abc key
  // (the same §12 convention — the keys the /inventory/wms routes ride).
  "inventory.wms.locations",
  "inventory.cycle_counts",
  "inventory.abc",
  // PHASE-043 (0078 seed, matrix §3.22): the planning report keys — the
  // MRP exceptions + ATP position contracts both gate on the mrp key the
  // /manufacturing/mrp routes ride (the same §12 convention).
  "manufacturing.mrp",
  // PHASE-045 (0086 seed, matrix §3.23): the hr report keys — the three
  // workforce registers ride the module's own read keys (the same §12
  // convention): the attendance register on hr.attendance, the leave
  // balances on hr.leave, and the overtime summary on hr.overtime (the
  // keys the /hr routes ride).
  "hr.attendance",
  "hr.leave",
  "hr.overtime",
  // PHASE-047 (0098 §1 seed, matrix §3.25 — W-6, T-15): the talent report
  // keys — the four contracts ride the module's own read keys (the same
  // §12 convention): the appraisal cycle results on hr.performance.view,
  // the recruitment funnel on hr.recruitment.view, the training
  // completions on hr.training.view, and the document expiry register on
  // hr.documents.manage (the register's own permission plane — the keys
  // the /hr talent routes ride).
  "hr.performance.view",
  "hr.recruitment.view",
  "hr.training.view",
  "hr.documents.manage",
  // PHASE-048 (0103 §1 seed, matrix §3.26 — W-14, T-17, dated
  // 2026-11-22): the projects report keys — the four contracts ride the
  // module's own read keys (the same §12 convention): the EVM summary on
  // projects.evm.view, the contract progress and the retention statement
  // on projects.contracting.view (the contracting screen's own read
  // plane — the same key the certificates/retention tabs and the W-13
  // prints ride), and the field-service SLA posture on
  // projects.fieldservice.view (the dispatch board's own read key).
  "projects.evm.view",
  "projects.contracting.view",
  "projects.fieldservice.view",
  // PHASE-055 (W-93 — D-16, dated 2026-12-06): the api-platform report keys
  // (the same §12 module-register convention — the two contracts ride the
  // module's own keys the routes ride: api-usage on api.usage.view, the
  // webhook-deliveries register on api.deliveries.view).
  "api.usage.view",
  "api.deliveries.view",
  // PHASE-056 (W-111 — D-16, dated 2026-12-07; the W-113 full sweep's own
  // honest catch, fixed in the same increment — the 054 W-81 lag class: the
  // unit specs' KNOWN_PERMISSIONS copies were flipped at W-111 while THIS
  // module's own boot-validation catalog was not, and only a spec that
  // boots the REAL app module surfaced it): the payments + integrations
  // report keys (the same §12 convention — the three contracts ride the
  // modules' own keys the boards + the routes ride).
  "billing.payment_links.manage",
  "integrations.staging.manage",
  "integrations.carriers.manage",
  // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the analytics report
  // keys (the same §12 module-register convention — the two contracts ride
  // the 0179-seeded module keys the boards + the session-plane routes ride:
  // schedule-deliveries on analytics.schedules, the KPI trend export on
  // analytics.kpi_engine).
  "analytics.schedules",
  "analytics.kpi_engine",
  // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance report
  // keys (the same §12 module-register convention — the two contracts ride
  // the 0187-seeded module keys the boards + the session-plane routes ride:
  // the DSR register export on governance.dsr, the fraud case queue
  // summary on governance.fraud).
  "governance.dsr",
  "governance.fraud",
  // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops
  // report keys (the same §12 module-register convention — the two
  // contracts ride the 0195-seeded platform.* keys the consoles + the
  // evidence exports ride: the quota usage evidence on
  // platform.quotas, the backup + drill history on platform.backups;
  // the 0060 law: platform_admin ONLY, never tenant-assignable).
  "platform.quotas",
  "platform.backups",
  // PHASE-060 (W-179/W-185 — dated 2026-12-12; the W-189 gates wave's own
  // catch, the W-170 pin-site-lag class verbatim): the TWO 060 report
  // contracts ride the 0206-seeded keys — the rebate-accruals register on
  // sales.rebates, the pipeline forecast on sales.forecasts — but only the
  // reporting-unit spec's known-set copy was extended at the writer waves;
  // THIS boot-time copy was missed, so every FULL-AppModule boot (the
  // soak/fcm/webhook isolates + every registry-booting DB spec) crashed at
  // the boot rule's ContractValidationError while the writer waves' own
  // subset specs stayed green (their boots never fire the boot rule over
  // the full registry against this static set). Both keys added here; the
  // registry meta-test's copy already carried them.
  "sales.rebates",
  "sales.forecasts",
  // PHASE-063 (W-237 — T-07, dated 2026-12-15): the season-comparison
  // report's key (the same §12 module-register convention — the contract
  // rides the 0231-seeded family key the twelve /localization/season-packs
  // routes ride: localization.seasons.manage; NO new key — the sales
  // rebates one-key precedent, the master plan §0b's own bind; the
  // W-189 boot-set-lag class honored: this copy extends in the SAME
  // increment as the contract).
  "localization.seasons.manage",
  // PHASE-063 (W-241 — T-11, dated 2026-12-15): the Yemen pair's key (the
  // same §12 module-register convention — BOTH contracts ride the
  // 0231-seeded country-pack family key the /localization/jofotara routes
  // ride: localization.country-packs.manage; NO new key — the sales
  // rebates one-key precedent, the master plan §0b's own bind "the Yemen
  // pair → localization.country-packs.manage"; the W-189 boot-set-lag
  // class honored: this copy extends in the SAME increment as the
  // contracts).
  "localization.country-packs.manage",
  // PHASE-064 (W-263 — T-15, dated 2026-12-18): the activity report's key
  // (the §12 module-register convention — the contract rides the
  // 0234-seeded ai.audit.view owner key the audit + cost-ledger review
  // plane rides; NO new key — D-11's own letter, the sales.rebates
  // one-key precedent; the W-189 boot-set-lag class honored: this copy
  // extends in the SAME increment as the contract).
  "ai.audit.view",
  // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth revenue pair's
  // key (the same §12 module-register convention — BOTH contracts ride
  // the 0239-seeded growth.analytics.view key the growth console family
  // rides: the MRR/ARR overview + the churn/cohorts board; NO new key —
  // the platform.quota-usage one-key pair precedent; the W-189
  // boot-set-lag class honored: this copy extends in the SAME increment
  // as the contracts).
  "growth.analytics.view",
  // PHASE-066 (W-295 — T-09, dated 2026-12-19): the FIVE ifrs disclosure
  // contracts' key (the same §12 module-register convention — ALL FIVE
  // contracts ride the 0253-seeded ifrs.disclosures.read key, matrix
  // §3.42: OWNER + ACCOUNTANT + VIEWER, the D-10 law; NO new key — the
  // sales.rebates one-key precedent; the W-189 boot-set-lag class
  // caught LIVE by the tenancy-http DB run's app boot at this wave's
  // gates — the authoring had extended the __db__ fixtures' shared
  // catalog but not this boot copy; repaired + re-proven in the SAME
  // increment).
  "ifrs.disclosures.read",
  // PHASE-068 (W-331 — stage 1, dated 2026-12-21; the W-189 boot-set-lag
  // class AGAIN, caught by the DI-metadata repair's own verification): the
  // THREE 068/W-330 accrual-family contracts (accounting.deferred-
  // prepaid-balances · sales.recurring-billing-register · sales.rpo-
  // disclosure) ride the existing seeded keys — accounting.allocation.read
  // (the /accounting/allocation reads) · sales.recurring.manage (the
  // /sales/recurring-invoices family) · sales.contract-balances.read (the
  // /sales/contract-balances reads) — but W-330 added the contracts
  // WITHOUT extending this boot copy (every full-AppModule boot had been
  // dying at the W-327 DI crash BEFORE this init hook could fire, so the
  // lag stayed masked; the DI-metadata transform's verification is the
  // first boot to reach this validation since W-330). NO new keys — the
  // matrix already carries all three; repaired + re-proven in the SAME
  // increment, the W-295 precedent verbatim.
  "accounting.allocation.read",
  "sales.recurring.manage",
  "sales.contract-balances.read",
]);

@Module({
  // PHASE-060 (W-189 — T-16, dated 2026-12-12 — THE GATES WAVE'S OWN
  // STRUCTURAL FIX, disclosed at audit-evidence/phase060-w189/): the
  // run/export ENGINE moved DOWN into ReportingCoreModule (the depcruise
  // no-circular law — «cyclic needs move responsibility down»); this
  // module imports + re-exports the core so every existing
  // RunService/ExportService consumer keeps resolving through
  // ReportingModule unchanged (the registry/queries/boot-validation stay
  // HERE — the upper plane). The SalesModule row below reverts to the
  // plain class reference: with platform_ops re-pointed at the CORE (not
  // this module), the indirect Sales → PlatformOps → Reporting → Sales
  // loop no longer exists — the W-186 edge's cycle is broken at its
  // root, not patched over.
  imports: [
    ReportingCoreModule,
    AccountingModule,
    AuditModule,
    FilesModule,
    IdentityModule,
    InventoryModule,
    PartnersModule,
    PurchasingModule,
    SalesModule,
    TaxModule,
    TenancyModule,
    TreasuryModule,
  ],
  controllers: [ReportingController],
  providers: [
    // PHASE-060 (W-189 — T-16, dated 2026-12-12): RunService + ExportService
    // + the REPORT_JOB_ENQUEUER factory + the "REPORTING_*" aliases moved to
    // ReportingCoreModule (the engine down, the cycle broken — the module
    // header's own disclosure); this module re-exports the core below.
  ],
  exports: [ReportingCoreModule],
})
export class ReportingModule implements OnModuleDestroy, OnModuleInit {
  private jobsBound = false;

  onModuleInit(): void {
    // Boot-time registry validation (§2.1): a malformed contract, an
    // unknown permission, or a duplicate id fails startup.
    const result = validateRegistry([...REPORT_CONTRACTS], {
      knownPermissions: KNOWN_PERMISSION_KEYS,
    });
    if (!result.ok) {
      throw new ContractValidationError(
        "registry",
        `${result.errors.length} contract problems: ${result.errors.slice(0, 5).join("; ")}`,
      );
    }
    setRenderEngine(new ChromiumRenderEngine());
    void this.subscribeReportJobs();
  }

  async onModuleDestroy(): Promise<void> {
    const engine = getRenderEngine();
    if (engine instanceof ChromiumRenderEngine) {
      await engine.close().catch(() => undefined);
    }
  }

  /** The pg-boss worker subscription (both API and WORKER_MODE entries). */
  private async subscribeReportJobs(): Promise<void> {
    if (this.jobsBound) {
      return;
    }
    this.jobsBound = true;
    const boss = getBoss();
    await boss.createQueue(REPORT_JOB_QUEUE);
    await boss.work<{ tenantId: string; runId: string; reportKey: string; userId: string | null }>(
      REPORT_JOB_QUEUE,
      async (jobs) => {
        for (const job of jobs) {
          await this.handleReportJob(job.data);
        }
      },
    );
  }

  /** The job handler: permission re-resolution at execution (no TOCTOU). */
  private async handleReportJob(payload: {
    tenantId: string;
    runId: string;
    reportKey: string;
    userId: string | null;
  }): Promise<void> {
    const runs = new RunService(async (input) => {
      const boss = getBoss();
      await boss.send(input.queue, input.payload as never, { jobId: input.jobId } as never);
    });
    try {
      await withTenant(payload.tenantId, async () => {
        const permissions = await effectivePermissions(
          payload.userId ?? "00000000-0000-0000-0000-000000000000",
          payload.tenantId,
        );
        await runs.executeJob({
          runId: payload.runId,
          reportKey: payload.reportKey,
          permissions,
          tenantId: payload.tenantId,
          userId: payload.userId,
          baseCurrency: await ownTenantBaseCurrency(),
          effectiveBranchIds: null,
        });
      });
    } catch (error) {
      // The 59085a0 round (the owner's full-suite failure): a compute
      // failure rolls the worker's UoW back — together with the in-tx
      // FAILED write — leaving the row QUEUED forever (pg-boss retrying
      // into the same wall; the PHASE-013 "stayed QUEUED" disease, now on
      // the compute path too). Record the terminal state AFTER the
      // rollback, when the row lock is released, on an isolated
      // connection; never overwrite an already-terminal row; the error
      // still propagates so pg-boss's retry semantics stay intact.
      await recordJobFailureAfterRollback({
        tenantId: payload.tenantId,
        runId: payload.runId,
        reportKey: payload.reportKey,
        error,
      });
      throw error;
    }
  }
}
