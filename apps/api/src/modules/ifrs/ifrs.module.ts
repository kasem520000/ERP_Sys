/**
 * PHASE-066 (W-287 — T-02, CR-42) — the IFRS family's module (the
 * growth.module + localization.module registration shapes): the IAS 24
 * related-party relation register's service + the tenant-plane API
 * surface (the typed taxonomy + the D-05 evidence law + the SoD
 * approval floor + THE RP TRANSACTION/BALANCE DERIVATION over the 054
 * TP extract feed). The waves that follow (W-288 the government grants,
 * W-289 the HFS/IP, W-290 the CGU/impairment, W-291 the goodwill,
 * W-292 the provisions, W-293 the going concern, W-294 the ECL) join
 * this module as they ship — each wave's own service + controller
 * registered here at its writer wave.
 *
 * THE IMPORT LAW (the localization module's own precedent): the family
 * carries exactly ONE import — TaxModule, whose exported
 * TaxStatementsService (the 054 TP extract feed, X-13) is the
 * related-party derivation's ONLY transaction-read seam (imported +
 * injected, never re-implemented — never a second extraction; TaxModule
 * imports accounting/audit/files only, never ifrs, so the graph stays
 * acyclic). The audit edge is AuditModule (the family's settings-free
 * register writes — the same standing import the localization module
 * carries): AuditModule imports NOTHING itself.
 */
import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { TaxModule } from "../tax/tax.module";
import { RelatedPartyService } from "./application/related-party-service";
import { RelatedPartyController } from "./presentation/related-party.controller";

@Module({
  imports: [AuditModule, TaxModule],
  controllers: [RelatedPartyController],
  providers: [RelatedPartyService],
  exports: [RelatedPartyService],
})
export class IfrsModule {}
