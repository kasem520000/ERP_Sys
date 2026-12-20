/**
 * PHASE-066 (W-287 — T-02, CR-42) — the IFRS family's module (the
 * growth.module + localization.module registration shapes): the IAS 24
 * related-party relation register's service + the tenant-plane API
 * surface (the typed taxonomy + the D-05 evidence law + the SoD
 * approval floor + THE RP TRANSACTION/BALANCE DERIVATION over the 054
 * TP extract feed). The waves that follow (W-290 the CGU/impairment,
 * W-291 the goodwill, W-292 the provisions, W-293 the going concern,
 * W-294 the ECL) join this module as they ship — each wave's own
 * service + controller registered here at its writer wave.
 *
 * PHASE-066 (W-288 — T-03, CR-42): THE GOVERNMENT-GRANTS FAMILY joins —
 * GrantsService + GrantsController (the IAS 20 register, both
 * recognition methods, the D-06 manual-fallback release ladder, the
 * BR-111 forfeiture flip — every posting through the standing engine).
 *
 * PHASE-066 (W-289 — T-04, CR-42): THE ASSET-EXTENSIONS FAMILY joins —
 * AssetExtensionsService + AssetExtensionsController (the IFRS 5
 * held-for-sale criteria checklist + the lower-of remeasurement with
 * the BR-112 capped reversal + the IAS 40 model election riding the
 * 026 revaluation machinery + the disclosure pack; the D-08
 * discontinued-operations split itself lives in the statement engine,
 * a presentation extension over the HFS status).
 *
 * PHASE-066 (W-290 — T-05, CR-42): THE CGU + IMPAIRMENT FAMILIES join —
 * CguService + ImpairmentService + the two controller classes of
 * presentation/impairment.controller.ts (the IAS 36 pair: the CGU
 * register with the D-15 approval gate + the append-only allocation
 * ledger, and the impairment-test workflow — the indicator checklist →
 * the allocation step → the recoverable amount (FVCTS vs VIU, the
 * higher-of) → the loss posting through the engine (the G-81 shape) →
 * the BR-109 capped reversal (the G-82 shape); the goodwill rows are
 * READ/allocated against only — the register itself is W-291's own).
 *
 * PHASE-066 (W-291 — T-06, CR-42): THE GOODWILL FAMILY joins —
 * GoodwillService + GoodwillController (the IFRS 3 register: the
 * empty-capable records with the CGU allocation windows [the D-15
 * append-only ledger, the 0256 pattern verbatim] + the annual-test
 * scheduling [the tenant's own cadence + the honest no-balances
 * sweep] + the read-only tie check with the W-290 machinery; test-only,
 * NO amortization — the register posts NOTHING, the W-290 impairment
 * acts own every goodwill journal).
 *
 * PHASE-066 (W-292 — T-07, CR-42): THE PROVISIONS + CONTINGENCIES
 * FAMILY joins — ProvisionsService + the two controller classes of
 * presentation/provisions.controller.ts (the IAS 37 pair: the
 * provisions register with **THE BR-110 PRESENT-OBLIGATION CHECKLIST
 * GATE** + the D-03 append-only movement ledger [every movement
 * through the standing engine — the D-04 monopoly] + the D-06
 * manual-fallback time-release schedule + **THE D-14 WARRANTY
 * DERIVATION** [the 039 warranty rows surfaced as the register's
 * WARRANTY-type read model, reconciled never re-posted], and the
 * disclosure-only contingencies register [possible obligations without
 * recognition — no posting path exists on it anywhere]).
 *
 * PHASE-066 (W-293 — T-08, CR-42): THE GOING-CONCERN FAMILY joins —
 * GoingConcernService + GoingConcernController (the IAS 1 assessment
 * template at period close: the closed indicator vocabulary + the
 * management evaluation record + the typed evidence attachments with
 * **THE D-16 CASH-FLOW-FORECAST LINK** [the 053 register's own
 * document] + the material-uncertainty bilingual drafting surface +
 * **THE D-16 RISK-REGISTER LINKAGE** [the 058 rows — the typed
 * reference, validated to exist] + the completion gate + the close
 * board probe; the conclusion is a disclosure input, NEVER a posting
 * — no posting path exists on this family anywhere by construction,
 * 0251's own header law).
 *
 * PHASE-066 (W-294 — T-13, CR-42/R-01 — the plan-own wave, D-00's own
 * disclosure): THE IFRS 9 ECL FAMILY joins — EclService +
 * EclController (the IFRS 9 simplified-approach provision matrix: the
 * evidenced-rate register over the ar.aging buckets VERBATIM [the
 * D-13 DATA-SLOT law — never a second aging derivation] with **THE
 * D-05/BR-113 WORKSHEET LAW** [no rate without its cited source; the
 * run refuses to post without its evidenced rates — the typed
 * refusal, zero journals] + the periodic runs posting the AR ECL
 * allowance through the standing engine as **ONE journal per run**
 * [the G-84 shape — the charge OR the release vs the standing
 * allowance, never both] + the movement DISCLOSED in the provisions
 * family's movement schedule feed [the §2.10 letter — the W-295
 * ifrs.provision-movements contract's own feed, never a second
 * provisions ledger]).
 *
 * PHASE-067 (W-303 — T-02, CR-43): THE IFRS 3 COMBINATION FAMILY
 * joins — CombinationService + CombinationController (the acquisition
 * register: the IFRS 3 header with the consideration breakdown +
 * the contingent-consideration fields [the IFRS 3.32 liability/
 * equity class — the equity class never remeasured] + **THE PPA
 * ALLOCATION WORKSHEET** [the append-only ppa_allocations ledger with
 * the D-05 REQUIRES_VERIFICATION law at the line floor — no fair
 * value without its cited source, the ecl_rates class verbatim] +
 * **THE SoD APPROVAL FLOOR** [the author ≠ the approver on the
 * 0265-seeded ifrs.combinations.approve key — the typed rejection
 * with ZERO residue] + the net-identifiable-assets fold as the W-304
 * posting engine's own feed).
 *
 * PHASE-067 (W-305 — T-04): THE CONTINGENT CONSIDERATION joins —
 * ContingentConsiderationService + ContingentConsiderationController
 * (the 0260 §1 contingent fields' own writer wave: the register surface
 * [the initial recognition at the acquisition-date fair value,
 * source-evidenced D-05 + the IFRS 3.32 liability/equity class + the
 * REQUIRES_VERIFICATION posture] + **THE REMEASUREMENT LAW** [the
 * liability-class instrument remeasured through P&L via the standing
 * engine — ONE journal per run, the remeasure_{seq} ladder; the
 * equity-class instrument NEVER remeasured — the typed refusal with
 * ZERO residue]).
 *
 * PHASE-067 (W-304 — T-03): THE COMBINATION POSTING ENGINE joins —
 * CombinationPostingService (registered at the SAME controller: the
 * APPROVED → COMPLETED flip — ONE acquisition journal through the
 * standing PostingService [the G-85 shape: the consideration vs the
 * net identifiable assets → the goodwill into the 066 goodwill_records
 * register D-07 / the bargain-purchase gain P&L line; the PARTIAL arm
 * respects the header's NCI %] + the acquisition-time consolidation
 * entry into the 034 machinery's own elimination register [D-10
 * additive, INV-026 respected — a DRAFT INVESTMENT_EQUITY document
 * the machinery's own flow takes] + **THE BR-114 COMPLETENESS
 * REFUSAL** [PPA_ALLOCATION_INCOMPLETE, ZERO residue] + the
 * idempotence law [a COMPLETED combination never re-posts]). The
 * engine's only posting seam is the standing PostingService (the D-04
 * monopoly, injected); its goodwill landing rides the register's OWN
 * GoodwillService (the D-07 landing zone — the floors + the D-15
 * allocation window verbatim, never re-shaped); its elimination write
 * rides the 034 machinery's OWN store (the sanctioned additive write,
 * never a second register).
 *
 * PHASE-067 (W-306 — T-05): THE SHARE-BASED-PAYMENTS FAMILY joins —
 * SbpService + SbpController (the 0261 pair's own writer wave: the
 * plans register [the settlement class — equity-settled freezes the
 * grant-date fair value, IFRS 2.13; cash-settled remeasures through
 * the engine] + the grants register [**THE D-05 MODEL-INPUTS LAW** —
 * the grant-date fair value from sourced model inputs, never a
 * fabricated price] + the vesting-condition tracking + **THE D-06
 * MANUAL-FALLBACK VESTING LADDER** [the 068 schedule interface — the
 * SAME journals both paths; the G-86 vesting-slice line shape] + the
 * forfeiture reversal of the remaining schedule [the vested slices
 * NEVER reverse] + the cash-settled remeasurement discipline).
 *
 * PHASE-067 (W-307 — T-06): THE DEFINED-BENEFIT FAMILY joins —
 * DbPlansService + DbPlansController (the 0262 trio's own writer wave:
 * the plan register [the benefit formula per plan — the register
 * computes, it never advises; the D-03 wind-down ladder DRAFT → ACTIVE →
 * CLOSED → RETIRED, the terminals are UPDATEs never deletes] + **THE
 * NET-DB-LIABILITY COMPUTATION** [the G-87 shape: the service cost +
 * the net interest in P&L through the standing engine — ONE journal per
 * run on the single-use run_{seq} ladder; **the remeasurements in THE
 * EQUITY RESERVE, never P&L** — the OCI-style reserve account, the
 * IAS 19 law, on the remeasure_{seq} ladder] + the append-only run row
 * with the frozen assumptions snapshot [D-03] + **THE READ-ONLY
 * PAYROLL EOS RECONCILIATION** [D-16 — the 029/046 feed, never a
 * duplication: the position view presents the payroll register's OWN
 * eosb_calculations totals alongside the plan's journal-fold position,
 * read-only]). The versioned assumption register's AUTHORING act lands
 * at the W-308 writer (ifrs.actuarial.manage) — this wave's computation
 * consumes it read-only.
 *
 * PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19): THE ACTUARIAL-ASSUMPTIONS
 * FAMILY joins — ActuarialService + ActuarialController (the 0262
 * trio's own writer wave over the assumption register + the run-history
 * board: **THE VERSIONED SOURCED REGISTER** [the discount rate · the
 * salary growth · the mortality-table citation · the turnover — every
 * rate SOURCED, D-05; lands DRAFT, the ONE-ACTIVE law reached only
 * through the guarded supersede act — the currently-ACTIVE version
 * RETIRES as an UPDATE, never a delete, and the DRAFT activates on the
 * same ambient transaction, the 0262 §2 partial unique index the law's
 * own final belt; a superseding version carries a strictly later
 * effective_from] + **THE APPEND-ONLY RUN-HISTORY BOARD** [D-03 — the
 * read plane over actuarial_runs + the persisted sensitivity_results
 * column; the service NEVER mutates history] + **THE ±REASONABLE-SHIFT
 * SENSITIVITY DISCLOSURE** [the pure fold `computeActuarialSensitivity`,
 * every shift recomputed into a full plan-position estimate VIA THE
 * W-307 COMPUTATION SURFACE — `computeDbPlanRun` injected as the recompute
 * seam, consumed READ-ONLY the way the position view consumes the payroll
 * feed, never re-implemented; the write rides the valuation run act's
 * INSERT at the fact's own birth — the ledger is INSERT + SELECT only].
 * The actuarial family carries NO posting seam of its own (the
 * assumption register is a measurement-input register, never a posting
 * plane; the G-87 journals stay the W-307 run act's own).
 *
 * PHASE-067 (W-309 — T-08, CR-43, L2-10/IAS 29): THE HYPERINFLATION
 * FAMILY joins — HyperinflationService + HyperinflationController
 * (the 0263 pair's own writer wave: **THE INDEX SERIES REGISTER**
 * [the per-economy price-index series — the observations map with its
 * own observed band, the NOT-NULL official designation evidence
 * (D-08 — IAS 29's own precondition, no tenant flagged by guesswork)
 * + the official-statistics source (D-05); DRAFT → the DESIGNATION
 * ACT → RETIRED, the terminals UPDATEs never deletes, ONE active
 * series per currency (the service floor the law's own belt — 0263
 * §1 ships no partial unique index, disclosed)] + **THE VERIFIED-
 * DESIGNATION GATE (D-08/BR-115)** [a restatement run on an entity
 * whose functional-currency economy carries NO verified designation
 * is the typed refusal with ZERO residue] + **THE BOUNDED RESTATEMENT
 * RUN MODE** [the historical-cost statements' monetary items folded
 * READ-ONLY from the engine's OWN journals at the G-88 monetary
 * purposes — the hyperinflation source's own journals excluded, a
 * restatement never feeds itself — restated by the index from each
 * line's transaction date to the reporting date, the exact IAS 29
 * math Decimal-exact at 4dp; every line's transaction date AND the
 * reporting date within the consumed series' observed band] + **THE
 * NET-MONETARY-POSITION GAIN/LOSS POSTING (the G-88 shape)** [ONE
 * journal per run through the standing PostingService on the
 * single-use release_{seq} ladder: the LOSS arm DR the net-monetary
 * loss / CR the net monetary position; the GAIN arm DR the position /
 * CR the gain] + the append-only run row with the frozen series
 * snapshot + the persisted restated figures [every run reproducible]).
 *
 * PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3): THE NCI
 * FAMILY joins — NciService + NciController (the ownership register's
 * own writer wave over the 0264 §3 group_entities ADDITIVE COLUMNS,
 * D-10: **THE OWNERSHIP FORMALIZATION ACT** [EXACTLY the three columns
 * — nci_percentage + the D-05 ownership_evidence citation +
 * ownership_formalized_at; NULL stays the honest not-yet-formalized
 * state, never a fabricated zero; **THE DR-006 COMPLEMENT LAW** —
 * ownership_percent stays the 034 machinery's own single ownership
 * source, the NCI its exact complement] + **THE PARTIAL-GOODWILL
 * CONSISTENCY GATE** [the acquiree of a COMPLETED PARTIAL-arm
 * combination never formalizes a drifted NCI — the 066 register's
 * partial goodwill sits at the acquisition-time ownership split] +
 * **THE NCI SHARE OF PROFIT AND EQUITY** [the consolidated statements'
 * ownership split computed READ-ONLY over the 034 machinery's OWN
 * folds — the latest COMPLETED run's immutable snapshot; per member
 * the parent share at 4dp HALF_UP + the NCI leg the exact complement;
 * the eliminations ride the group plane as their own row;
 * ADDITIVE-ONLY presentation, never a second fold] + **THE
 * PARTIAL-GOODWILL CONSISTENCY BOARD** [the read-only probe over the
 * 0260 register's COMPLETED PARTIAL elections + the 066 register's
 * own gross + the formalized ownership — the verdicts listed, never
 * fabricated]).
 *
 * PHASE-067 (W-311 — T-10, CR-43, L2-18): THE XBRL FAMILY joins —
 * XbrlService + XbrlController (the structured-reporting layer's own
 * writer wave over the 0264 §1/§2 pair: **THE TAXONOMY MAPPING
 * REGISTER** [the statement line → taxonomy concept authoring with
 * **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** — the duplicate refuses
 * typed; the DRAFT-only content correction + the guarded ACTIVE gate
 * + the RETIRED terminal as an UPDATE] + **THE TAGGED-FACT GENERATION
 * over the SHIPPED STATEMENT ENGINE** [the reporting registry's own
 * contract run read-only over the fiscal period's own window — never
 * a second fold, never a write; the unmapped lines RECORDED as
 * unmapped — they never block generation, they block the EXPORT] +
 * **THE VALIDATION REPORT** [the fact count + the unmapped list + the
 * failing facts with their typed reasons — the append-only run row's
 * own evidence: COMPLETED ⇔ zero unmapped + zero failing, the 0264 §2
 * CHECK's own shape] + **THE EXPORT ACT (D-09/BR-116)** [the export
 * wizard's own pipeline — the 054 SAF-T precedent; refuses typed with
 * the report's own counts when ANY unmapped/failing fact sits in
 * scope, ZERO residue]).
 *
 * THE IMPORT LAW (the localization module's own precedent): the family
 * now carries FOUR module imports — TaxModule, whose exported
 * TaxStatementsService (the 054 TP extract feed, X-13) is the
 * related-party derivation's ONLY transaction-read seam (imported +
 * injected, never re-implemented — never a second extraction; TaxModule
 * imports accounting/audit/files only, never ifrs, so the graph stays
 * acyclic) + AccountingModule, whose exported PostingService is the
 * grants + asset-extensions + impairment families' ONLY posting seam
 * (the D-04 monopoly law — every grant/IFRS 5/IAS 36 journal rides the
 * standing engine, the G-79 suite's own pattern; AccountingModule
 * imports only AuditModule, so the graph stays acyclic) + FixedAssetsModule, whose
 * exported RevaluationService is the asset-extensions family's ONLY
 * revaluation seam (the 0250 §4 letter: the IP fair-value update rides
 * the EXISTING 026 machinery — imported + injected, never
 * re-implemented, never a second revaluation path; FixedAssetsModule
 * imports accounting/audit/notifications only, never ifrs, so the
 * graph stays acyclic — the W-289 documented third import) +
 * FilesModule, whose exported FilesService is the XBRL export act's
 * ONLY file-face seam (the 054 SAF-T export wizard's own pipeline
 * verbatim: writeObject under the tenant prefix + the short-lived
 * signed URL + the sha256 — imported + injected, never re-implemented;
 * FilesModule imports neither ifrs nor reporting, so the graph stays
 * acyclic — the W-311 documented fourth import). The audit
 * edge is AuditModule (the family's settings-free register writes —
 * the same standing import the localization module carries):
 * AuditModule imports NOTHING itself.
 */
import { Module } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { AuditModule } from "../audit/audit.module";
import { TaxModule } from "../tax/tax.module";
import { FixedAssetsModule } from "../fixed_assets/fixed_assets.module";
import { FilesModule } from "../files/files.module";
import { RelatedPartyService } from "./application/related-party-service";
import { GrantsService } from "./application/grants-service";
import { AssetExtensionsService } from "./application/asset-extensions-service";
import { CguService } from "./application/cgu-service";
import { ImpairmentService } from "./application/impairment-service";
import { GoodwillService } from "./application/goodwill-service";
import { ProvisionsService } from "./application/provisions-service";
import { GoingConcernService } from "./application/going-concern-service";
import { EclService } from "./application/ecl-service";
import { CombinationService } from "./application/combination-service";
import { CombinationPostingService } from "./application/combination-posting-service";
import { ContingentConsiderationService } from "./application/contingent-consideration-service";
import { SbpService } from "./application/sbp-service";
import { DbPlansService } from "./application/db-plans-service";
import { ActuarialService } from "./application/actuarial-service";
import { HyperinflationService } from "./application/hyperinflation-service";
import { NciService } from "./application/nci-service";
import { XbrlService } from "./application/xbrl-service";
import { RelatedPartyController } from "./presentation/related-party.controller";
import { GrantsController } from "./presentation/grants.controller";
import { AssetExtensionsController } from "./presentation/asset-extensions.controller";
import { CgusController, ImpairmentTestsController } from "./presentation/impairment.controller";
import { GoodwillController } from "./presentation/goodwill.controller";
import {
  ContingenciesController,
  ProvisionsController,
} from "./presentation/provisions.controller";
import { GoingConcernController } from "./presentation/going-concern.controller";
import { EclController } from "./presentation/ecl.controller";
import { CombinationController } from "./presentation/combination.controller";
import { ContingentConsiderationController } from "./presentation/contingent-consideration.controller";
import { SbpController } from "./presentation/sbp.controller";
import { DbPlansController } from "./presentation/db-plans.controller";
import { ActuarialController } from "./presentation/actuarial.controller";
import { HyperinflationController } from "./presentation/hyperinflation.controller";
import { NciController } from "./presentation/nci.controller";
import { XbrlController } from "./presentation/xbrl.controller";

@Module({
  imports: [AccountingModule, AuditModule, TaxModule, FixedAssetsModule, FilesModule],
  controllers: [
    RelatedPartyController,
    GrantsController,
    AssetExtensionsController,
    CgusController,
    ImpairmentTestsController,
    GoodwillController,
    ProvisionsController,
    ContingenciesController,
    GoingConcernController,
    EclController,
    CombinationController,
    ContingentConsiderationController,
    SbpController,
    DbPlansController,
    ActuarialController,
    HyperinflationController,
    NciController,
    XbrlController,
  ],
  providers: [
    RelatedPartyService,
    GrantsService,
    AssetExtensionsService,
    CguService,
    ImpairmentService,
    GoodwillService,
    ProvisionsService,
    GoingConcernService,
    EclService,
    CombinationService,
    CombinationPostingService,
    ContingentConsiderationService,
    SbpService,
    DbPlansService,
    ActuarialService,
    HyperinflationService,
    NciService,
    XbrlService,
  ],
  exports: [
    RelatedPartyService,
    GrantsService,
    AssetExtensionsService,
    CguService,
    ImpairmentService,
    GoodwillService,
    ProvisionsService,
    GoingConcernService,
    EclService,
  ],
})
export class IfrsModule {}
