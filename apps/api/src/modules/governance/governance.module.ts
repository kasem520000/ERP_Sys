import { Inject, Module, type OnModuleInit } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { CommunicationModule } from "../communication/communication.module";
import { getBoss } from "../../infra/jobs/boss";
import { OutboxService } from "../communication/application/outbox/outbox-service";
import { AuditProgramService } from "./application/audit-program-service";
import { ConsentService } from "./application/consent-service";
import { DsrService } from "./application/dsr-service";
import { FraudService } from "./application/fraud-service";
import { RetentionService } from "./application/retention-service";
import { RiskService } from "./application/risk-service";
import { SodService } from "./application/sod-service";
import { SignatureService } from "./application/signature-service";
import { V31RegistersService } from "./application/v31-registers-service";
import { registerFraudEvalSweepJob } from "./infrastructure/fraud-eval.job";
import { registerRetentionSweepJob } from "./infrastructure/retention-sweep.job";
import { registerObligationAlertSweepJob } from "./infrastructure/obligation-alert.job";
import { registerSignatureExpirySweepJob } from "./infrastructure/signature-expiry.job";
import { AuditProgramController } from "./presentation/audit-program.controller";
import { ConsentController } from "./presentation/consent.controller";
import { DsrController } from "./presentation/dsr.controller";
import { FraudController } from "./presentation/fraud.controller";
import { RetentionController } from "./presentation/retention.controller";
import { RiskController } from "./presentation/risk.controller";
import { SodController } from "./presentation/sod.controller";
import { SignatureController } from "./presentation/signature.controller";
import {
  AuthorityController,
  ObligationController,
  ResolutionController,
} from "./presentation/v31.controller";

/**
 * PHASE-058 (W-140 — T-08, CR-28/G-01): the governance module — the
 * GDPR/CCPA data-subject-request register first (the D-11 settled
 * reading: intake → verification → fulfillment with the SLA clocks and
 * the full audit trail; the erase fulfillment is ANONYMIZATION, never
 * deletion — INV-042's own letter). The later 058 waves join this
 * module as they ship (consent W-141 · retention W-142 · the audit/
 * risk/fraud family W-143 · SoD W-144 · the signatures W-145 · the
 * v3.1 registers W-146).
 *
 * PHASE-058 (W-141 — T-09, CR-28/G-02): the marketing-consent register
 * joins (the D-12 settled reading: the purpose × channel matrix per
 * partner contact + the 041 suppression hook — the ADDITIVE filter
 * class of the W-121 channel-declaration law: absent consent rows
 * NEVER widen an existing behavior).
 *
 * PHASE-058 (W-142 — T-10, CR-28/G-03): the retention law joins (the
 * D-13 settled reading: the closed class catalog pinned to ANONYMIZE —
 * INV-042's validation seam; the dry-run preview + the audited
 * execution through the SAME DSR-store anonymization writers; the
 * legal-hold override; the daily sweep).
 *
 * PHASE-058 (W-143 — T-11, CR-28/G-05+G-06+G-07): the audit/risk/fraud
 * family joins (the D-14/D-15 settled readings: the internal-audit
 * register with the depth ladder PROGRAM → ENGAGEMENT → FINDING + the
 * corporate-risk catalog with the review cycles feeding the audit
 * program (L1-18) + the DETERMINISTIC fraud engine (threshold +
 * deviation heuristics over GL and user behavior — the 064 fence: no
 * AI here) with the case queue's honest terminal and the evaluation
 * sweep).
 *
 * PHASE-058 (W-144 — T-12, CR-28/G-10): the SoD matrix joins (the D-16
 * settled reading: the role-pair conflict matrix beyond
 * SELF_APPROVAL_BLOCKED with the exception approval path — approver +
 * reason + expiry, auto-lapsing; the evaluation at role-grant time
 * through the users-service assignment seam — the BLOCKING pair's typed
 * refusal carries the readable explanation; the exception never weakens
 * the shipped §4 matrix rows).
 *
 * PHASE-058 (W-145 — T-13, CR-28/UX-19+PP-28): the e-signature law
 * joins (the D-17 settled reading: the document hash anchor + the
 * append-only evidence ledger with the re-verification at EVERY event
 * + the visible invalidation on drift — audit-grade, NEVER a licensed
 * trust-service signature; the signing-authority seam ships with the
 * honest NOT_APPLICABLE — D-18's matrix binds at W-146).
 *
 * PHASE-058 (W-146 — T-13b, CR-46 L1-13/L1-17/L1-19): the v3.1
 * registers join (the D-18 settled reading: the consolidated
 * signing-authority matrix with the time-boxed delegation — checked at
 * e-signature time, the acceptance #8 law; the board-resolutions
 * register with the append-only amendments; the contract-obligations
 * register with the renewal alerts feeding the notification center
 * through the 'governance' category the 0191 widening added).
 *
 * Wiring follows the layer rules: the audit trail is consumed through
 * the AuditModule's service (never direct inserts); the 041 suppression
 * probe registers with the outbox at boot (the identity module's
 * senders pattern). This module NEVER posts (ledger-free by design —
 * the red line §6.3).
 */
@Module({
  imports: [AuditModule, CommunicationModule],
  controllers: [
    // PHASE-058 (W-140 — T-08): the DSR register's session-plane family
    // (feature-gated on governance.suite, permission-guarded on
    // governance.dsr — matrix §3.34; the 0187-seeded key).
    DsrController,
    // PHASE-058 (W-141 — T-09): the consent register's session-plane
    // family (feature-gated on governance.suite, permission-guarded on
    // governance.consent — matrix §3.34; the 0187-seeded key).
    ConsentController,
    // PHASE-058 (W-142 — T-10): the retention register's session-plane
    // family (feature-gated on governance.suite, permission-guarded on
    // governance.retention — matrix §3.34; the 0187-seeded key).
    RetentionController,
    // PHASE-058 (W-143 — T-11): the internal-audit register's session-
    // plane family (feature-gated on governance.suite, permission-
    // guarded on governance.audit — matrix §3.34; the 0187-seeded key).
    AuditProgramController,
    // PHASE-058 (W-143 — T-11): the corporate-risk register's session-
    // plane family (feature-gated on governance.suite, permission-
    // guarded on governance.risk — matrix §3.34; the 0187-seeded key).
    RiskController,
    // PHASE-058 (W-143 — T-11): the fraud engine's session-plane family
    // (feature-gated on governance.suite, permission-guarded on
    // governance.fraud — matrix §3.34; the 0187-seeded key).
    FraudController,
    // PHASE-058 (W-144 — T-12): the SoD matrix's session-plane family
    // (feature-gated on governance.suite, permission-guarded on
    // governance.sod — matrix §3.34; the 0187-seeded key).
    SodController,
    // PHASE-058 (W-145 — T-13): the e-signature register's session-plane
    // family (feature-gated on governance.suite, permission-guarded on
    // governance.signatures — matrix §3.34; the 0187-seeded key).
    SignatureController,
    // PHASE-058 (W-146 — T-13b, CR-46): the v3.1 registers' session-plane
    // families (feature-gated on governance.suite, permission-guarded on
    // governance.authority / governance.resolutions / governance.contracts
    // — matrix §3.34; the 0187-seeded keys).
    AuthorityController,
    ResolutionController,
    ObligationController,
  ],
  providers: [
    // PHASE-058 (W-140 — T-08, D-11): the DSR service — the register's
    // lifecycle + the per-subject export + the INV-042 anonymization
    // erase (ledger-free by design, the red line §6.3).
    DsrService,
    // PHASE-058 (W-141 — T-09, D-12): the consent service — the
    // marketing-consent register + the 041 suppression probe
    // (ledger-free by design, the red line §6.3).
    ConsentService,
    // PHASE-058 (W-142 — T-10, D-13): the retention service — the
    // retention law's own lifecycle + the dry-run/execution pair riding
    // the SAME DSR-store anonymization writers (ledger-free by design,
    // the red line §6.3).
    RetentionService,
    // PHASE-058 (W-143 — T-11, D-14): the internal-audit service — the
    // programs/engagements/findings depth ladder with the typed
    // refusals (ledger-free by design, the red line §6.3).
    AuditProgramService,
    // PHASE-058 (W-143 — T-11, D-14): the risk service — the
    // corporate-risk catalog with the review cycles feeding the audit
    // program (ledger-free by design, the red line §6.3).
    RiskService,
    // PHASE-058 (W-143 — T-11, D-15): the fraud service — the
    // deterministic engine + the case queue (ledger-free by design —
    // the engine READS the GL and opens cases, it never journals; the
    // red line §6.3).
    FraudService,
    // PHASE-058 (W-144 — T-12, D-16): the SoD service — the role-pair
    // conflict matrix + the exception approval path + the evaluation at
    // the users-service assignment seam (ledger-free by design, the red
    // line §6.3).
    SodService,
    // PHASE-058 (W-145 — T-13, D-17): the signature service — the
    // audit-grade e-signature law (ledger-free by design, the red line
    // §6.3).
    SignatureService,
    // PHASE-058 (W-146 — T-13b, D-18): the v3.1 registers service — the
    // authority matrix + the resolutions + the obligations (ledger-free
    // by design, the red line §6.3).
    V31RegistersService,
  ],
  exports: [
    DsrService,
    ConsentService,
    RetentionService,
    AuditProgramService,
    RiskService,
    FraudService,
    SodService,
    SignatureService,
    V31RegistersService,
  ],
})
export class GovernanceModule implements OnModuleInit {
  constructor(
    @Inject(OutboxService) private readonly outbox: OutboxService,
    @Inject(ConsentService) private readonly consent: ConsentService,
    @Inject(RetentionService) private readonly retention: RetentionService,
    @Inject(FraudService) private readonly fraud: FraudService,
    @Inject(SignatureService) private readonly signatures: SignatureService,
  ) {}

  async onModuleInit(): Promise<void> {
    // PHASE-058 (W-141 — T-09, D-12): the 041 suppression hook's wiring
    // — the ConsentService registers with the outbox at boot (the
    // identity module's senders pattern). The probe is ADDITIVE: without
    // the registration no send is ever suppressed; with it, only a
    // caller-DECLARED consent purpose on a partner-carrying send can
    // refuse (the W-121 onlyChannels law's own class).
    this.outbox.registerConsentProbe(this.consent);
    // PHASE-058 (W-142 — T-10, D-13): the retention sweep (daily at
    // 03:15 UTC — each ACTIVE policy through the SAME implementation
    // the run-now button rides) — the LDAP-sync-sweep's degraded-boot
    // discipline (registration failure never takes the module down;
    // the entitlement gate + the per-policy isolation live in the sweep
    // itself).
    await registerRetentionSweepJob(getBoss(), this.retention).catch(() => undefined);
    // PHASE-058 (W-143 — T-11, D-15): the fraud evaluation sweep (every
    // fifteen minutes — each ACTIVE rule through the SAME implementation
    // the run-now button rides, the rule's OWN schedule deciding whether
    // it is due) — the LDAP-sync-sweep's degraded-boot discipline
    // verbatim (the entitlement gate + the per-rule isolation live in
    // the sweep itself).
    await registerFraudEvalSweepJob(getBoss(), this.fraud).catch(() => undefined);
    // PHASE-058 (W-145 — T-13, D-17): the signature expiry sweep (daily
    // at 04:15 UTC — the overdue rows' honest terminal; the
    // retention-sweep's own degraded-boot discipline verbatim).
    await registerSignatureExpirySweepJob(getBoss(), this.signatures).catch(
      () => undefined,
    );
    // PHASE-058 (W-146 — T-13b, D-18): the contract-obligation renewal
    // alert sweep (daily at 05:15 UTC — the due-soon obligations' alerts
    // feeding the notification center through the 'governance' category;
    // the retention-sweep's own degraded-boot discipline verbatim).
    await registerObligationAlertSweepJob(getBoss()).catch(() => undefined);
  }
}
