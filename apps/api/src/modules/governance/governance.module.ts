import { Inject, Module, type OnModuleInit } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { CommunicationModule } from "../communication/communication.module";
import { OutboxService } from "../communication/application/outbox/outbox-service";
import { ConsentService } from "./application/consent-service";
import { DsrService } from "./application/dsr-service";
import { ConsentController } from "./presentation/consent.controller";
import { DsrController } from "./presentation/dsr.controller";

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
 * partner contact + the 041 suppression hook — the ADDITIVE filter class
 * of the W-121 channel-declaration law: absent consent rows NEVER widen
 * an existing behavior).
 *
 * Wiring follows the layer rules: the audit trail is consumed through
 * the AuditModule's service (never direct inserts); the 041 suppression
 * probe registers with the outbox at boot (the identity module's
 * senders pattern — the registerSourceHandler wiring class). This module
 * NEVER posts (ledger-free by design — the red line §6.3).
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
  ],
  exports: [DsrService, ConsentService],
})
export class GovernanceModule implements OnModuleInit {
  constructor(
    @Inject(OutboxService) private readonly outbox: OutboxService,
    @Inject(ConsentService) private readonly consent: ConsentService,
  ) {}

  async onModuleInit(): Promise<void> {
    // PHASE-058 (W-141 — T-09, D-12): the 041 suppression hook's wiring
    // — the ConsentService registers with the outbox at boot (the
    // identity module's senders pattern). The probe is ADDITIVE: without
    // the registration no send is ever suppressed; with it, only a
    // caller-DECLARED consent purpose on a partner-carrying send can
    // refuse (the W-121 onlyChannels law's own class).
    this.outbox.registerConsentProbe(this.consent);
  }
}
