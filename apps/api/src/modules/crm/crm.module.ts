import { Inject, Module, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { PartnersModule } from "../partners/partners.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ConfigurationModule } from "../configuration/configuration.module";
import { AuditModule } from "../audit/audit.module";
import { SalesModule } from "../sales/sales.module";
import { SalesInvoiceService } from "../sales/application/invoices";
import { InventoryModule } from "../inventory/inventory.module";
import { getBoss } from "../../infra/jobs/boss";
import { LeadService } from "./application/lead-service";
import { TaskService } from "./application/task-service";
import { ActivityService } from "./application/activity-service";
import { ContractService } from "./application/contract-service";
import { TimeEntryService } from "./application/time-entry-service";
import { BillingRunService } from "./application/billing-run-service";
// PHASE-068 (W-327 — T-09, CR-44): the subscription-depth family — the
// metered-usage engine (D-07/BR-120) + the escalation-clause engine over
// the 0269/0271 registers (the service-contract cluster EXTENDED,
// never re-implemented — the fences §8 law).
import { UsageService } from "./application/usage-service";
import { EscalationService } from "./application/escalation-service";
// PHASE-068 (W-328 — T-10, CR-44): the IFRS-15 contract-balance
// derivation engine (the recognized-vs-billed fold + the append-only
// computation stamps + the RPO disclosure + the D-15 048 hook).
import { ContractBalancesService } from "./application/contract-balances-service";
import { DeferralService } from "./application/deferral-service";
import { ServiceOrderService } from "./application/service-order-service";
import { ServiceOrderPosting } from "./application/service-order-posting";
import { ProjectActualsService } from "./application/project-actuals-service";
import { ProjectBudgetService } from "./application/project-budget-service";
import { WbsService } from "./application/wbs-service";
import { EvmService } from "./application/evm-service";
import { ChangeOrderService } from "./application/change-order-service";
import { Ias23Service } from "./application/ias23-service";
import { SubcontractService } from "./application/subcontract-service";
import { RetentionService } from "./application/retention-service";
import { ProgressBillingService } from "./application/progress-billing-service";
import { FieldserviceService } from "./application/fieldservice-service";
import { PipelineService } from "./application/pipeline-service";
import { CampaignService } from "./application/campaign-service";
import { ForecastService } from "./application/forecast-service";
import { LeadsController } from "./presentation/leads.controller";
import { TasksController } from "./presentation/tasks.controller";
import { ContractsController } from "./presentation/contracts.controller";
import { TimeController } from "./presentation/time.controller";
import { BillingController } from "./presentation/billing.controller";
import { ServiceOrdersController } from "./presentation/service-orders.controller";
import { ProjectsActualsController } from "./presentation/projects-actuals.controller";
import { ProjectsBudgetsController } from "./presentation/projects-budgets.controller";
import { ProjectsWbsController } from "./presentation/projects-wbs.controller";
import { ProjectsEvmController } from "./presentation/projects-evm.controller";
import { ChangeOrdersController } from "./presentation/change-orders.controller";
import { ProjectsIas23Controller } from "./presentation/projects-ias23.controller";
import { ProjectsContractingController } from "./presentation/projects-contracting.controller";
import { ProjectsFieldserviceController } from "./presentation/projects-fieldservice.controller";
import { OpportunitiesController } from "./presentation/opportunities.controller";
import { CampaignsController } from "./presentation/campaigns.controller";
import { ForecastsController } from "./presentation/forecasts.controller";
// PHASE-060 (W-187 — T-14, D-15): the credit-scoring plane lives in the
// CRM module (the W-185 forecast path settlement, verbatim): the review
// tasks ride THIS module's TaskService substrate (never a cross-module
// task write), the class flip rides the 039 DunningService.recordReview
// path (crm already imports sales — the graph stays acyclic), while the
// routes ride the SALES family prefix on the 0206-seeded
// partners.credit_scoring key.
import { CreditScoringController } from "./presentation/credit-scoring.controller";
import { CreditScoringService } from "./application/credit-scoring-service";
// PHASE-068 (W-327 — T-09): the subscription-depth console routes (the
// 0270-seeded sales.usage.manage + sales.subscriptions.manage keys; the
// sales.subscriptions_depth family flag — the W-187 credit-scoring
// placement precedent: the family lives in the CRM module it extends,
// the routes ride the SALES prefix).
import { SubscriptionDepthController } from "./presentation/subscription-depth.controller";
// PHASE-068 (W-328 — T-10, CR-44): the IFRS-15 contract-balance routes
// (the derivation run + the board + the history walk + the RPO
// disclosure — the sales prefix on the 0270-seeded keys).
import { ContractBalancesController } from "./presentation/contract-balances.controller";
import { registerCreditScoringSweepJob } from "./infrastructure/credit-scoring-sweep.job";
import * as store from "./infrastructure/crm.store";

/**
 * The task-reminder sweep's queue name (ADR-0008; MASTER-PLAN §3): the
 * pg-boss schedule with this name enqueues into it daily, and the handler
 * below drains it on BOTH the API and worker processes (the
 * inventory.reservations-sweep registration shape).
 */
export const CRM_TASK_REMINDERS_SWEEP_QUEUE = "crm.task-reminders-sweep";

/** Daily at 05:30 UTC — the documented reminder window (MASTER-PLAN §3). */
export const CRM_TASK_REMINDERS_SWEEP_CRON = "30 5 * * *";

/** The system sweep job's payload: no tenant id — the handler iterates
 * ACTIVE tenants itself (the reservation-sweep contract). */
export interface CrmTaskRemindersSweepJobPayload {
  system: true;
}

/**
 * The recurring contract-billing run's queue name (MASTER-PLAN §5): the
 * monthly pg-boss schedule enqueues here; the handler runs the billing run
 * for every ACTIVE tenant (asOf = today) — idempotent by the
 * contract_invoices partial uniques (INV-013).
 */
export const CRM_CONTRACT_BILLING_RUN_QUEUE = "crm.contract-billing-run";

/** Monthly, the 1st at 03:00 UTC (MASTER-PLAN §5). */
export const CRM_CONTRACT_BILLING_RUN_CRON = "0 3 1 * *";

/** The system billing job's payload (the reminder-sweep contract). */
export interface CrmContractBillingRunJobPayload {
  system: true;
}

/**
 * CRM module (PHASE-019 T45 + T46 + T47 + T48 — the core slice: leads, tasks,
 * activities, the reminder sweep, and the dashboard summary; T46's service
 * contracts + schedule + advances + time entries; T47's recurring billing
 * runs + the deferred-revenue release; T48's service orders — the job-card
 * generalization: the SO- lifecycle with the two parts policies, invoicing
 * through the ordinary sales chain, and the posting port wired at the
 * ServiceOrdersController constructor (the JobCardsController precedent).
 * Leads are the intake pipeline (NEW → CONVERTED/LOST; conversion links a
 * partner forever — provenance, no ledger effects); tasks are future work
 * with the 05:30 reminder sweep (in-app inbox + owner email); activities
 * are the logged-past timeline. Contracts carry the CT- lifecycle + the §4
 * billing-schedule grid + the policy-gated advance reclass; time entries
 * feed contract billing only. The billing run drafts through the ordinary
 * sales chain (never auto-posts) and the advance release fires at contract
 * invoice posting through the §11 contract-billing port.
 *
 * Dependencies (DEPENDENCY_RULES §2): partners (PartnerService — lead
 * conversion creates/links the customer record, BR-025) + notifications
 * (InboxService + the email service — the reminder sweep's two legs + the
 * release-failure critical row) + audit (transactional audit events) +
 * accounting (PostingService / NumberingService / the projects + period
 * reads) + configuration (ResolveEffectiveConfigService — the §9 policy
 * reads) + sales (SalesInvoiceService — the billing run's draft chain; the
 * contract-billing port wiring below. Sales does NOT import crm — no
 * circularity, the JobCardsController port precedent) + inventory
 * (ReservationService — T48's `reserve`-mode holds + the posting port's
 * hold consumption; the SalesModule InventoryModule precedent — no
 * cycle, inventory never imports crm).
 */
@Module({
  imports: [
    AccountingModule,
    PartnersModule,
    NotificationsModule,
    ConfigurationModule,
    AuditModule,
    SalesModule,
    InventoryModule,
  ],
  controllers: [
    LeadsController,
    TasksController,
    ContractsController,
    TimeController,
    BillingController,
    ServiceOrdersController,
    ProjectsWbsController,
    ProjectsBudgetsController,
    ProjectsActualsController,
    ProjectsEvmController,
    ChangeOrdersController,
    ProjectsIas23Controller,
    ProjectsContractingController,
    ProjectsFieldserviceController,
    OpportunitiesController,
    CampaignsController,
    ForecastsController,
    // PHASE-060 (W-187 — T-14): the credit-scoring console routes (the
    // 0206-seeded partners.credit_scoring key; the crm.depth gate) — the
    // score register + the append-only history + the compute act + the
    // bounded sweep, on the sales family prefix (the W-185 settlement).
    CreditScoringController,
    // PHASE-068 (W-327 — T-09): the subscription-depth routes — the usage
    // ingestion + the unrated queue board + the escalation authoring +
    // the renewal-with-repricing (the RENEWED copy flow extended).
    SubscriptionDepthController,
    // PHASE-068 (W-328 — T-10): the IFRS-15 contract-balance routes —
    // the derivation run + the balance register board + the history
    // walk + the RPO disclosure read (the W-322 recognition surfaces +
    // the crm billed folds consumed read-only; the W-327 placement
    // precedent: the family lives in the CRM module, the routes ride
    // the sales prefix).
    ContractBalancesController,
  ],
  providers: [
    LeadService,
    TaskService,
    ActivityService,
    ContractService,
    TimeEntryService,
    BillingRunService,
    DeferralService,
    ServiceOrderService,
    ServiceOrderPosting,
    WbsService,
    ProjectActualsService,
    ProjectBudgetService,
    EvmService,
    ChangeOrderService,
    Ias23Service,
    SubcontractService,
    RetentionService,
    ProgressBillingService,
    FieldserviceService,
    PipelineService,
    CampaignService,
    // PHASE-060 (W-185 — T-12): the forecast plane — the weighted pipeline
    // + the trailing baseline + the per-period snapshot register (the
    // 0202 append-only table) on the 0206-seeded sales.forecasts key.
    ForecastService,
    // PHASE-060 (W-187 — T-14, D-15): the credit-scoring engine — the
    // factor fold + the append-only score register + the trigger laws
    // (the review task through THIS module's TaskService; the class flip
    // through the 039 DunningService.recordReview path — never a second
    // write path) on the 0206-seeded partners.credit_scoring key.
    CreditScoringService,
    // PHASE-068 (W-327 — T-09, CR-44): the subscription-depth family —
    // the metered-usage engine (the ingestion + the unrated queue board
    // + the rating arm the billing run calls) + the escalation-clause
    // engine (the authoring + the future-only tail re-price).
    UsageService,
    EscalationService,
    // PHASE-068 (W-328 — T-10, CR-44): the IFRS-15 contract-balance
    // derivation engine — the recognized-vs-billed fold + the
    // append-only computation stamps (D-03) + the RPO disclosure fold
    // + the D-15 048 certificate hook (the W-322 surfaces consumed
    // read-only, never re-implemented).
    ContractBalancesService,
  ],
  exports: [LeadService, TaskService, ActivityService, ContractService, TimeEntryService, BillingRunService, WbsService, ProjectActualsService, ProjectBudgetService, EvmService, ChangeOrderService, Ias23Service, SubcontractService, RetentionService, ProgressBillingService],
})
export class CrmModule implements OnModuleInit {
  constructor(
    @Inject(TaskService) private readonly tasks: TaskService,
    @Inject(SalesInvoiceService) private readonly invoices: SalesInvoiceService,
    @Inject(DeferralService) private readonly deferral: DeferralService,
    @Inject(BillingRunService) private readonly billingRuns: BillingRunService,
    @Inject(CreditScoringService) private readonly creditScoring: CreditScoringService,
  ) {
    // PHASE-019 (§11): the contract-billing port — wired at the composition
    // root exactly like the JobCardsController posting port (avoids circular
    // module imports). `validateContract` replaces the raw existence read
    // for contractId on sales-invoice create; `onContractInvoicePosted`
    // fires the J-REL advance release inside the posting UoW after the
    // POSTED flip (§1 row 5).
    this.invoices.setContractBillingPort({
      validateContract: async (contractId: string) =>
        (await store.findContractById(contractId)) !== undefined,
      onContractInvoicePosted: (contractId: string, invoiceId: string, actorId: string | null) =>
        this.deferral.onContractInvoicePosted(contractId, invoiceId, actorId),
    });
  }

  /**
   * Register the sweeps: the task-reminder queue (daily 05:30) + the
   * contract-billing run (monthly, the 1st at 03:00). Worker subscriptions
   * on BOTH the API and worker processes; the schedule registrations are
   * idempotent upserts by name — re-booting the app (or running API +
   * worker side by side) replaces, never duplicates. Failures never block
   * module init (a down queue at boot must not kill the HTTP plane); the
   * next boot re-registers.
   */
  async onModuleInit(): Promise<void> {
    const boss = getBoss();
    await boss.createQueue(CRM_TASK_REMINDERS_SWEEP_QUEUE).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!/exist/i.test(message)) throw error;
    });
    await boss.work<CrmTaskRemindersSweepJobPayload>(CRM_TASK_REMINDERS_SWEEP_QUEUE, async (jobs) => {
      // Every job is the same idempotent full pass — one run per delivery,
      // retries are safe (notifiedAt + the dedupe key are the nets).
      for (let index = 0; index < jobs.length; index += 1) {
        await this.tasks.sweepAllReminders();
      }
    });
    await boss
      .schedule(CRM_TASK_REMINDERS_SWEEP_QUEUE, CRM_TASK_REMINDERS_SWEEP_CRON, {
        system: true,
      } satisfies CrmTaskRemindersSweepJobPayload)
      .catch(() => undefined);

    await boss.createQueue(CRM_CONTRACT_BILLING_RUN_QUEUE).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!/exist/i.test(message)) throw error;
    });
    await boss.work<CrmContractBillingRunJobPayload>(CRM_CONTRACT_BILLING_RUN_QUEUE, async (jobs) => {
      // One idempotent full pass per delivery: the contract_invoices
      // guards make a retried sweep converge (0 new drafts).
      for (let index = 0; index < jobs.length; index += 1) {
        await this.billingRuns.sweepAllTenants();
      }
    });
    await boss
      .schedule(CRM_CONTRACT_BILLING_RUN_QUEUE, CRM_CONTRACT_BILLING_RUN_CRON, {
        system: true,
      } satisfies CrmContractBillingRunJobPayload)
      .catch(() => undefined);

    // PHASE-060 (W-187 — T-14): the credit-scoring sweep (2:55 UTC —
    // after the dunning 2:45 + warranty 2:50 sweeps, before the task
    // reminders at 5:30 — a review task minted here gets its reminder
    // the same morning): the nightly factor recompute per entitled
    // tenant, the same degraded-boot discipline (a down queue at boot
    // never kills the HTTP plane; the next boot re-registers).
    await registerCreditScoringSweepJob(boss, this.creditScoring).catch(() => undefined);
  }
}
