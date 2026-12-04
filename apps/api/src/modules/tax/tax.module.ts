import { Inject, Module, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { FilesModule } from "../files/files.module";
import { TaxCodesService } from "./application/codes-service";
import { RegistrationService } from "./application/registration-service";
import { TaxResolverService } from "./application/tax-resolver-service";
import { VatReturnService } from "./application/vat-return-service";
import { TaxProvisionService } from "./application/tax-provision-service";
import { TaxDeclarationService } from "./application/tax-declaration-service";
import { WithholdingService } from "./application/withholding-service";
import { TaxCalendarService } from "./application/tax-calendar-service";
import { TaxStatementsService } from "./application/tax-statements-service";
import { SaftExportService } from "./application/saft-export-service";
// PHASE-054 (W-74 — R-05/IAS 33, the v3.2/CR-50 addition): the EPS
// service — the equity share register's write path + the weighted-average
// basic-EPS fold + the cleanly-omitted diluted layer (the PHASE-067
// instruments interface).
import { EpsService } from "./application/eps-service";
// PHASE-054 (W-75 — T-10, X-08/D-14): the UBL 2.1 assembly service — the
// standard-invoice source assembly over the REAL read model into the
// pure generator (the Phase-1 stamp carried INTACT on the artifact).
import { UblService } from "./application/zatca/ubl-service";
// PHASE-054 (W-76 — T-11, X-08/D-14): the CSID lifecycle service (the
// 0150 register's write path — the private key sealed through the
// AES-256-GCM artifact envelope + the files module, never a column).
import { CsidService } from "./application/zatca/csid-service";
// PHASE-054 (W-77 — T-12, X-08/D-14): the ZATCA-2 clearance/reporting
// pipeline — the 0150 zatca_submissions register's write path (the
// status pipeline SUBMITTED → CLEARED/REPORTED + the structured
// rejection triage + the resubmission chaining + the hardened
// PIH/ICV counters) over the W-74…W-76 artifacts, under the
// regimeVerified-gated client (the live call refuses with the
// explicit UNVERIFIED error naming the unmet gate items).
import { ZatcaSubmissionService } from "./application/zatca/submission-service";
import { ZatcaClearanceClient } from "./application/zatca/clearance-client";
import { ZatcaGenerationAdapter } from "./adapters/zatca/zatca-stub";
// PHASE-054 (W-78 — T-13, X-09/D-15): the Egypt ETA submission pipeline —
// the 0150 eta_submissions MIRROR register's write path (the provider-swap
// law: the same pipeline shape over the mirror — the status ladder
// SUBMITTED → ACCEPTED/REJECTED/FAILED + the retry chain + the one-live +
// re-drive laws) under the regimeVerified-gated client over the
// DOCUMENTED STUB (the live submission refuses with the explicit
// UNVERIFIED error naming DR-003's unmet gate items until the
// verification log's ETA rows turn VERIFIED — DR-003 standing).
import { EtaSubmissionService } from "./application/eta/eta-submission-service";
import { EtaSubmissionClient } from "./application/eta/eta-client";
import { EtaStubAdapter } from "./adapters/eta/eta-stub";
import { StatementQueries } from "../accounting/application/statement-queries";
import { PackService } from "./application/pack-service";
import { EInvoicingService } from "./application/einvoicing-service";
import { TaxReconciliationService } from "./application/tax-reconciliation-service";
import { ZatcaPhase1Service } from "./application/zatca/zatca-phase1-service";
import { SubmissionRegistryService } from "./submissions/registry-service";
import { registerSubmissionJobs } from "./submissions/jobs";
import { registerZatcaBackfillJob } from "./infrastructure/zatca-backfill.job";
import { getBoss } from "../../infra/jobs/boss";
import { TaxController } from "./presentation/tax.controller";

/**
 * Tax module (PHASE-009): the six-treatment engine, jurisdiction packs
 * (global read-only reference data — ADR-0010/ADR-0005 §3), tenant tax
 * codes + registrations, deterministic line→tax resolution with rate
 * snapshots (BR-033), the inclusive/exclusive pricing policy, the
 * NOT_REGISTERED / NO_VAT modes, the VAT return v1 with the INV-012
 * cross-check, and the EInvoicingAdapter port + fake adapter.
 *
 * PHASE-023 additions: the OPERATIONAL submission registry (state machine
 * + encrypted artifacts + pg-boss pipeline + monitoring —
 * submissions/registry-service), the certificate S-10 registry
 * (certs/certificate-service), the per-tenant rollout flags
 * (rollout/adapter-settings, default OFF), and the ZATCA UNVERIFIED
 * refusing stub (adapters/zatca — the RISK-005 discipline: no adapter
 * ships against unverified official specs; DR-001 OPEN).
 *
 * PHASE-037 additions: the ZATCA Phase-1 GENERATION service
 * (application/zatca — the TLV QR payload, the ICV/PIH chain, the
 * verification walk, the backfill) — ZERO external calls; the adapter
 * file evolves to the honest GENERATION mode (BR-061) while the
 * Phase-2 submission surface stays a typed NOT_IMPLEMENTED (054).
 *
 * Dependencies (DEPENDENCY_RULES §2; the phase §4): accounting (posting
 * engine, purposes — tax posts only via the engine, ADR-0007) + audit +
 * files (encrypted submission artifacts + VAT return exports). Consumed BY
 * treasury (the G-11 expense leg), then sales/purchasing from their
 * phases via the published resolver + snapshot/summary contracts. Pack
 * tables are seed-only: the module NEVER writes
 * jurisdictions/jurisdiction_tax_rates.
 */
@Module({
  imports: [AccountingModule, AuditModule, FilesModule],
  controllers: [TaxController],
  providers: [
    TaxResolverService,
    TaxCodesService,
    RegistrationService,
    VatReturnService,
    PackService,
    EInvoicingService,
    TaxReconciliationService,
    SubmissionRegistryService,
    // PHASE-037: the ZATCA Phase-1 GENERATION service (devices + chain
    // stamping + verification + backfill) — exported for the sales module
    // (the invoice post stamps through it) and the controller routes.
    ZatcaPhase1Service,
    // PHASE-054 (W-68 — T-03, X-01/G-71): the CIT provision service —
    // the jurisdiction rate profiles (D-05's rate-honesty floor: the
    // worksheet mode + the typed RATE_UNVERIFIED refusal) + the GL-
    // derived base + G-71's balanced accrual posting through the REAL
    // engine (the exported PostingService — the 053 purpose-mapping
    // machinery, never a new posting path).
    TaxProvisionService,
    // PHASE-054 (W-69 — T-04/T-06, X-06/X-07 + X-04/X-05): the non-VAT
    // declaration family — the Zakat worksheet (the dual-book ZAKAT
    // register's own reads) + the CIT⇔run-link declarations + the
    // excise/stamp feeds + the filing workflow through the WorkflowGateway
    // (the 0154 trigger) + INV-039's immutability floors.
    TaxDeclarationService,
    // PHASE-054 (W-70 — T-05, X-03/G-72, D-08): the WHT rules engine —
    // the rule-matched deduction at the supplier-invoice posting's own
    // seam (the posting adapter's WHT extension, exported for the
    // purchasing module's constructor wiring) + the certificate issuance
    // per deduction with G-72's two floors (the one-sided tamper + the
    // over-application refusals).
    WithholdingService,
    // PHASE-054 (W-71 — T-07, X-11/G-08, D-09/D-17): the tax calendar —
    // the obligation definitions + the materialized tracker (the
    // completion states + the filed-declaration link) + the reminder
    // ladder sweep through the `tax` notifications category (the
    // 22nd member — the 0155 widening's own writer, the same-increment
    // law; the candidate NINTH standing isolate).
    TaxCalendarService,
    // PHASE-054 (W-72 — T-08, X-10/X-13, D-10): the multi-year tax
    // statements + the transfer-pricing disclosure extracts — the
    // engines' own reads (the POSTED runs · the FILED/ARCHIVED
    // declarations · the WHT certificates folded per fiscal year inside
    // the SQL + the per-counterparty fold over the 053 dimension filters
    // riding the segment book picker law) — the query surface the two
    // report contracts read at W-80 (the DATA-SLOT law; zero client-side
    // recomputation).
    TaxStatementsService,
    // PHASE-054 (W-73 — T-09, X-12, D-11): the SAF-T-style audit-file
    // export wizard's own engine — the structured XML generation per the
    // documented schema map (docs/localization/SAF-T-SCHEMA.md) over the
    // reporting engine's document-generation pattern (the file face:
    // stored through the files module + the signed URL + the audited
    // issuance; the schema validation IN the test suite).
    SaftExportService,
    // PHASE-054 (W-74 — R-05/IAS 33): the EPS service — the equity share
    // register (tenant-entered with source evidence — the
    // REQUIRES_VERIFICATION law: the share data is tenant data, never a
    // seed) + the IAS 33 weighted-average/basic-EPS fold + the
    // CLEANLY-OMITTED diluted layer (the PHASE-067 instruments interface
    // — computed when present, never a guess); the net income rides the
    // statements' existing reads (StatementQueries.incomeStatement — the
    // registry's own stateless news-up shape; never a parallel
    // computation; the EPS is a statement computation, NEVER a posting).
    { provide: StatementQueries, useValue: new StatementQueries() },
    EpsService,
    // PHASE-054 (W-75 — T-10, X-08/D-14): the UBL 2.1 assembly service —
    // the pure generation the W-77 clearance/reporting pipeline consumes
    // (the Phase-1 QR/ICV/PIH carried INTACT on the generated artifact;
    // the rate-honesty law: every line's category percent reads the
    // line's OWN stamped taxSnapshot).
    UblService,
    // PHASE-054 (W-76 — T-11, X-08/D-14): the CSID lifecycle service —
    // the EIAS enrollment/renewal/status register (the recorded-
    // enrollment surface under the GATE law: the live EIAS API calls
    // ride W-77's regimeVerified-gated client, never here).
    CsidService,
    // PHASE-054 (W-77 — T-12, X-08/D-14): THE GATED CLIENT — the
    // live-call boundary over the versioned adapter port. The
    // production transport is the honest declared-unverified stub
    // (regimeVerified = false — the gate refuses every live call with
    // the explicit UNVERIFIED error naming the unmet gate items; the
    // fake-authority harness rides the same seam in tests); a future
    // verified wire adapter is a TRANSPORT SWAP at this injection —
    // never a pipeline rework.
    { provide: ZatcaClearanceClient, useValue: new ZatcaClearanceClient(new ZatcaGenerationAdapter()) },
    // PHASE-054 (W-77 — T-12, X-08/D-14): the clearance/reporting
    // pipeline — the zatca_submissions state machine over the pure
    // generation + the REAL crypto artifacts.
    ZatcaSubmissionService,
    // PHASE-054 (W-78 — T-13, X-09/D-15): THE GATED CLIENT — the mirror
    // of the W-77 seam. The production transport is the DOCUMENTED
    // STUB (regimeVerified = false — DR-003's DEFERRED recommendation
    // stands; the gate refuses every live submission with the explicit
    // UNVERIFIED error naming the unmet gate items until the
    // verification log's ETA rows turn VERIFIED; the fake-eta harness
    // rides the same seam in tests); a future verified wire adapter
    // (after DR-003's gates close) is a TRANSPORT SWAP at this injection
    // — never a pipeline rework (the provider-swap law).
    { provide: EtaSubmissionClient, useValue: new EtaSubmissionClient(new EtaStubAdapter()) },
    // PHASE-054 (W-78 — T-13, X-09/D-15): the eta_submissions state
    // machine — the ZATCA pipeline shape over the 0150 mirror register.
    EtaSubmissionService,
  ],
  exports: [
    TaxResolverService,
    TaxCodesService,
    RegistrationService,
    VatReturnService,
    PackService,
    EInvoicingService,
    TaxReconciliationService,
    SubmissionRegistryService,
    ZatcaPhase1Service,
    TaxProvisionService,
    TaxDeclarationService,
    WithholdingService,
    TaxCalendarService,
    TaxStatementsService,
    SaftExportService,
    EpsService,
    UblService,
    CsidService,
    ZatcaSubmissionService,
    EtaSubmissionService,
  ],
})
export class TaxModule implements OnModuleInit {
  async onModuleInit(): Promise<void> {
    // PHASE-023 T2/T13: the submission pipeline + monitoring jobs register
    // on module boot (the ZATCA stub is registered by the registry service
    // itself — T4). Registration failure degrades the async pipeline,
    // never module boot (the API surface stays up — circuit-breaker
    // discipline); the queue schedules are idempotent replaces.
    await registerSubmissionJobs().catch((error) => {
      void error;
    });
    // PHASE-037 T-08: the daily chain backfill sweep (3:15 UTC) — the
    // same degraded-boot discipline (registration failure never takes
    // the module down; schedules are idempotent replaces).
    await registerZatcaBackfillJob(getBoss(), this.zatca).catch((error) => {
      void error;
    });
  }

  constructor(@Inject(ZatcaPhase1Service) private readonly zatca: ZatcaPhase1Service) {}
}
