import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { DsrService } from "./application/dsr-service";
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
 * Wiring follows the layer rules: the audit trail is consumed through
 * the AuditModule's service (never direct inserts). This module NEVER
 * posts (ledger-free by design — the red line §6.3).
 */
@Module({
  imports: [AuditModule],
  controllers: [
    // PHASE-058 (W-140 — T-08): the DSR register's session-plane family
    // (feature-gated on governance.suite, permission-guarded on
    // governance.dsr — matrix §3.34; the 0187-seeded key).
    DsrController,
  ],
  providers: [
    // PHASE-058 (W-140 — T-08, D-11): the DSR service — the register's
    // lifecycle + the per-subject export + the INV-042 anonymization
    // erase (ledger-free by design, the red line §6.3).
    DsrService,
  ],
  exports: [DsrService],
})
export class GovernanceModule {}
