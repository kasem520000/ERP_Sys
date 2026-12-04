import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import * as accounting from "../../accounting/infrastructure/accounting.store";
import * as journal from "../../accounting/infrastructure/journal.store";
import type { JournalLineSpec } from "../../accounting/domain/posting-engine/journal-spec";
import {
  JurisdictionNotFoundError,
  RateUnverifiedError,
  TaxProvisionAdjustmentError,
  TaxProvisionBaseNegativeError,
  TaxProvisionNothingToPostError,
  TaxProvisionRunNotFoundError,
  TaxProvisionStateError,
} from "../domain/tax-errors";
import {
  buildProvisionBase,
  buildProvisionJournal,
  provisionFor,
  type WorksheetAdjustment,
} from "../domain/tax-provision-math";
import {
  fixedAssetTaxExtract,
  type FixedAssetTaxExtract,
} from "../../fixed_assets/application/fixed-asset-tax-extract";
import * as store from "../infrastructure/tax.store";
import * as provisionStore from "../infrastructure/tax-provision.store";

/**
 * PHASE-054 (W-68 — T-03, X-01/G-71, D-05/D-06): THE CIT PROVISION
 * SERVICE — the corporate income tax provisioning per jurisdiction
 * profile:
 *
 * - THE RATE-HONESTY FLOOR (D-05 — the phase's headline law): the rate
 *   profile is TENANT DATA on the run row (the rate + its source
 *   citation, `REQUIRES_VERIFICATION` the shipped default — the
 *   matrices' own state on the delivered tree); the WORKSHEET MODE is
 *   the only mode an unverified profile runs (create → compute to
 *   COMPUTED, the GL-derived base + the provision lines); the G-71
 *   posting REFUSES typed `RATE_UNVERIFIED` naming the jurisdiction +
 *   its verification state + the unmet protocol items until the
 *   verification-protocol act (recordVerification — the archived
 *   official-source evidence, the compliance-matrix README §4 protocol)
 *   flips the profile VERIFIED. Zero fabricated rates anywhere: the
 *   service never carries a numeric tax rate, never invents a source.
 *
 * - THE GL-DERIVED BASE (D-06): the provision lines over the posting
 *   engine's OWN reads — the journal store's trial-balance read for the
 *   period's window (REVENUE accounts' net credit as the positive
 *   contributions, EXPENSE accounts' net debit as the negative ones)
 *   + the tenant-entered DEDUCTION/ADJUSTMENT worksheet lines, each
 *   its signed contribution verbatim; the base = the signed sum (the
 *   0147 `tax_provision_lines` columns carry the ordered evidence).
 *
 * - THE G-71 POSTING: the balanced accrual pair (DR provision expense /
 *   CR provision liability — the same amount both legs, the
 *   purpose-mapping machinery the 0153 marker rows instantiate for
 *   fresh tenants; fail-closed `PURPOSE_NOT_MAPPED` never a fallback)
 *   through the REAL posting engine at the source key
 *   `tax_provision:{run}:post`; the run's journal link + the posted
 *   stamps land in ONE transaction (the 0147 posted-shape floor is the
 *   backstop).
 *
 * The ladder: DRAFT → COMPUTED (the worksheet's own terminal for an
 * unverified profile) → POSTED (VERIFIED profiles only). The worksheet
 * is amendable while DRAFT (update) and re-computable while un-posted
 * (the deterministic re-run law — a correction is a re-compute, never
 * a second run on the same period: the one-live-run floor).
 */
const SOURCE_DOC_TYPE = "tax_provision";

@Injectable()
export class TaxProvisionService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  private async requireRun(id: string): Promise<provisionStore.TaxProvisionRunRow> {
    const run = await provisionStore.findRunById(id);
    if (run === undefined) {
      throw new TaxProvisionRunNotFoundError(id);
    }
    return run;
  }

  private async requirePeriod(periodId: string) {
    const period = await accounting.findPeriodById(periodId);
    if (period === undefined) {
      throw new TaxProvisionRunNotFoundError(periodId);
    }
    return period;
  }

  /**
   * CREATE (DRAFT): the jurisdiction must be a SEEDED pack (the typed
   * not-found, never a silent default) + the one-live-run floor (typed
   * ahead of the 0147 partial unique — a second un-posted run on the
   * same (period, jurisdiction) refuses) + the rate profile landed as
   * tenant data (`REQUIRES_VERIFICATION` the shipped default — the
   * verification-protocol act flips it, never this create).
   */
  async create(
    actorId: string | null,
    input: {
      fiscalPeriodId: string;
      jurisdiction: string;
      rate: string;
      rateSource: string;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<provisionStore.TaxProvisionRunRow> {
    const jurisdiction = input.jurisdiction.toUpperCase();
    const pack = await store.findJurisdictionByCountry(jurisdiction);
    if (pack === undefined) {
      throw new JurisdictionNotFoundError(jurisdiction);
    }
    const period = await this.requirePeriod(input.fiscalPeriodId);
    // ONE LIVE RUN per (period, jurisdiction) — typed ahead of the floor.
    const existing = await provisionStore.listRuns({
      fiscalPeriodId: period.id,
      jurisdiction,
    });
    if (existing.some((run) => run.status !== "POSTED")) {
      throw new TaxProvisionStateError({
        runId: input.fiscalPeriodId,
        from: `${jurisdiction}/PERIOD`,
        to: "RUN",
        reason:
          "a live run already stands on this (period, jurisdiction) — a correction is a re-compute or a new period's run (the one-live-run floor)",
      });
    }
    const year = period.startDate.slice(0, 4);
    const acquired = await accounting.acquireNumber({
      docType: "tax_provision_run",
      branchId: null,
      periodKey: year,
      format: "TPR-{YYYY}-{SEQ:4}",
      prefix: "TPR",
      year,
    });
    const run = await provisionStore.insertRun({
      runNo: acquired.number,
      fiscalPeriodId: period.id,
      jurisdiction,
      rate: input.rate,
      rateSource: input.rateSource,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment("tax_provision_run", acquired.number, run.id);
    await this.audit.record({
      action: "tax.provision_run_created",
      entityType: "tax_provision_run",
      entityId: run.id,
      actorId: actorId ?? undefined,
      after: { runNo: run.runNo, jurisdiction, period: period.id, rate: run.rate },
    });
    return run;
  }

  async get(
    id: string,
  ): Promise<{
    run: provisionStore.TaxProvisionRunRow;
    lines: provisionStore.TaxProvisionLineRow[];
    /** PHASE-054 (W-74 — L1-22, the F-10 consumed-from law): the class-
     * aware fixed-asset tax extract over the run's period (the
     * depreciation/amortization fold per category + the indefinite-life
     * impairment-tested members) — CONSUMED FROM the fixed-asset
     * surfaces (never re-implemented here): the worksheet's own evidence
     * section the DEDUCTION/ADJUSTMENT lines draw on. */
    fixedAssetExtract: FixedAssetTaxExtract;
  }> {
    const run = await this.requireRun(id);
    const lines = await provisionStore.listRunLines(run.id);
    const fixedAssetExtract = await fixedAssetTaxExtract(run.fiscalPeriodId);
    return { run, lines, fixedAssetExtract };
  }

  async list(filter?: {
    fiscalPeriodId?: string;
    jurisdiction?: string;
  }): Promise<provisionStore.TaxProvisionRunRow[]> {
    return provisionStore.listRuns(filter);
  }

  /**
   * THE WORKSHEET AMEND (DRAFT only): the profile's own fields — the
   * rate + its source citation + the descriptions. The verification
   * family NEVER moves here (the verification-protocol act owns it);
   * a COMPUTED/POSTED run is immutable this way (the typed floor).
   */
  async update(
    actorId: string | null,
    id: string,
    input: {
      rate?: string;
      rateSource?: string;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<provisionStore.TaxProvisionRunRow> {
    const run = await this.requireRun(id);
    if (run.status !== "DRAFT") {
      throw new TaxProvisionStateError({
        runId: id,
        from: run.status,
        to: "AMENDED",
        reason: "the worksheet is amendable only while DRAFT (the re-compute path owns the rest)",
      });
    }
    const updated = await provisionStore.updateRunProfile({
      id,
      rate: input.rate ?? run.rate,
      rateSource: input.rateSource ?? run.rateSource,
      description: input.description !== undefined ? input.description : run.description,
      descriptionAr: input.descriptionAr !== undefined ? input.descriptionAr : run.descriptionAr,
      updatedBy: actorId,
    });
    await this.audit.record({
      action: "tax.provision_run_amended",
      entityType: "tax_provision_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { rate: run.rate, rateSource: run.rateSource },
      after: { rate: updated!.rate, rateSource: updated!.rateSource },
    });
    return updated!;
  }

  /**
   * COMPUTE (DRAFT → COMPUTED — the worksheet mode's own act): the
   * GL-derived base over the journal store's OWN trial-balance read
   * for the period's window + the tenant-entered DEDUCTION/ADJUSTMENT
   * lines + the provision at the profile's rate. THE ONE-SHOT
   * WORKSHEET LAW (the 0147 evidence discipline's own consequence —
   * the no-DELETE grant on the lines, the append-only ordered
   * evidence): the compute is a DRAFT-only act; the ordered evidence
   * NEVER gets silently replaced (a wrong worksheet is amended while
   * DRAFT, before the compute — never after). A NEGATIVE base refuses
   * typed (the 0147 floor's own twin); a NON-POSITIVE provision is
   * recorded honestly (the post act refuses it typed — nothing to
   * accrue).
   */
  async compute(
    actorId: string | null,
    id: string,
    input: {
      adjustments?: readonly {
        component: "DEDUCTION" | "ADJUSTMENT";
        accountId: string;
        amount: string;
        description?: string | null;
        descriptionAr?: string | null;
      }[];
    } = {},
  ): Promise<{
    run: provisionStore.TaxProvisionRunRow;
    lines: provisionStore.TaxProvisionLineRow[];
  }> {
    const run = await this.requireRun(id);
    if (run.status !== "DRAFT") {
      throw new TaxProvisionStateError({
        runId: id,
        from: run.status,
        to: "COMPUTED",
        reason:
          "the one-shot worksheet law (the 0147 evidence discipline — the append-only ordered evidence): amend while DRAFT, compute once; a POSTED run is immutable and a COMPUTED run's evidence stands",
      });
    }
    const period = await this.requirePeriod(run.fiscalPeriodId);
    // The adjustments' own shape floor: each account must exist + be
    // postable, each amount nonzero (typed ahead of the DB floors).
    const adjustments: WorksheetAdjustment[] = [];
    for (const adjustment of input.adjustments ?? []) {
      const account = await accounting.findAccountById(adjustment.accountId);
      if (account === undefined || !account.isPostable) {
        throw new TaxProvisionAdjustmentError(
          `the worksheet adjustment's account ${adjustment.accountId} is not a postable account in this tenant`,
        );
      }
      if (Number(adjustment.amount) === 0) {
        throw new TaxProvisionAdjustmentError(
          "a worksheet adjustment's amount must be nonzero (the ordered-evidence floor)",
        );
      }
      adjustments.push({
        component: adjustment.component,
        accountId: adjustment.accountId,
        amount: adjustment.amount,
        description: adjustment.description ?? null,
        descriptionAr: adjustment.descriptionAr ?? null,
      });
    }
    // THE GL-DERIVED FIGURES — the posting engine's own trial-balance
    // read for the period's window (the delivered GL's own surface).
    // PHASE-054 (W-69, the in-flight refinement disclosed in the wave's
    // envelope): the statutory CIT basis is the IFRS book EXPLICITLY
    // (the 053 W-58 ruling (د)'s own convention — the ZAKAT book's
    // tenant-authored reconciling entries belong to the Zakat basis,
    // never the statutory CIT base; identical on a ZAKAT-free world).
    const figures = await journal.trialBalances({
      fromDate: period.startDate,
      toDate: period.endDate,
      book: { kind: "IFRS" },
    });
    const base = buildProvisionBase(
      figures.map((figure) => ({
        accountId: figure.accountId,
        code: figure.code,
        name: figure.name,
        type: figure.type,
        debit: figure.debit,
        credit: figure.credit,
      })),
      adjustments,
    );
    if (base.refusal?.kind === "BASE_NEGATIVE") {
      throw new TaxProvisionBaseNegativeError({ runId: id, computedBase: base.refusal.computedBase });
    }
    const provision = provisionFor(base.computedBase, run.rate);
    const stamped = await provisionStore.stampRunComputed({
      id,
      computedBase: base.computedBase,
      provisionAmount: provision.provisionAmount,
    });
    if (stamped === undefined) {
      throw new TaxProvisionStateError({
        runId: id,
        from: run.status,
        to: "COMPUTED",
        reason: "the concurrent compute already landed",
      });
    }
    await provisionStore.insertRunLines(id, base.lines);
    const lines = await provisionStore.listRunLines(id);
    await this.audit.record({
      action: "tax.provision_run_computed",
      entityType: "tax_provision_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: run.status, computedBase: run.computedBase },
      after: {
        status: "COMPUTED",
        computedBase: base.computedBase,
        provisionAmount: provision.provisionAmount,
        lines: lines.length,
      },
    });
    return { run: stamped, lines };
  }

  /**
   * THE VERIFICATION-PROTOCOL ACT (the D-05 flip — the compliance-matrix
   * README §4 protocol's own product surface): the profile turns
   * VERIFIED with its archived official-source evidence TOGETHER (the
   * verified-shape floor's writer). The evidence citation is mandatory
   * — never a seed, never a guess; the act refuses a POSTED run (its
   * profile is already VERIFIED by the post's own floor) and an
   * already-VERIFIED profile (idempotence refused typed — the protocol
   * records ONE flip, the re-verification path is a new run's profile).
   */
  async recordVerification(
    actorId: string | null,
    id: string,
    input: { evidence: string },
  ): Promise<provisionStore.TaxProvisionRunRow> {
    const run = await this.requireRun(id);
    if (run.status === "POSTED" || run.verificationStatus === "VERIFIED") {
      throw new TaxProvisionStateError({
        runId: id,
        from: run.verificationStatus,
        to: "VERIFIED",
        reason:
          "the profile is already VERIFIED (the protocol records one flip — a re-verification is a new run's profile)",
      });
    }
    const updated = await provisionStore.recordRunVerification({
      id,
      verifiedBy: actorId,
      evidence: input.evidence,
    });
    await this.audit.record({
      action: "tax.provision_run_verified",
      entityType: "tax_provision_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { verificationStatus: "REQUIRES_VERIFICATION" },
      after: { verificationStatus: "VERIFIED", evidence: input.evidence },
    });
    return updated!;
  }

  /**
   * POST (COMPUTED → POSTED — G-71): the balanced accrual journal
   * through the REAL posting engine at the source key
   * `tax_provision:{run}:post`. THE RATE-HONESTY FLOOR refuses an
   * unverified profile typed (RATE_UNVERIFIED — the worksheet mode is
   * its only mode); the purpose pair resolves fail-closed (the 0153
   * marker rows instantiate 2155/5970 for fresh tenants; existing
   * tenants map via account_purposes — PURPOSE_NOT_MAPPED never a
   * fallback); the run's journal link + the posted stamps land in ONE
   * transaction with the posting (the INV-013 idempotent source key
   * guards the double-post; the 0147 CAS floor is the backstop).
   */
  async post(actorId: string | null, id: string): Promise<provisionStore.TaxProvisionRunRow> {
    const run = await this.requireRun(id);
    if (run.status !== "COMPUTED") {
      throw new TaxProvisionStateError({
        runId: id,
        from: run.status,
        to: "POSTED",
        reason: "only a COMPUTED run posts (the worksheet's compute act precedes)",
      });
    }
    // THE D-05 RATE-HONESTY FLOOR: an unverified profile REFUSES the
    // posting — the worksheet mode is its only mode.
    if (run.verificationStatus !== "VERIFIED") {
      throw new RateUnverifiedError({
        runId: id,
        jurisdiction: run.jurisdiction,
        verificationStatus: run.verificationStatus,
        unmetItems: [
          "the compliance-matrix verification protocol (README §4) — the archived official-source evidence recorded through the verification act",
        ],
      });
    }
    const provision = provisionFor(run.computedBase, run.rate);
    if (provision.refusal?.kind === "NOTHING_TO_POST") {
      throw new TaxProvisionNothingToPostError({
        runId: id,
        provisionAmount: provision.refusal.provisionAmount,
      });
    }
    // The purpose pair — fail-closed, never a fallback (the FX precedent).
    const expenseMapping = await accounting.findActivePurpose("TAX_PROVISION_EXPENSE");
    const liabilityMapping = await accounting.findActivePurpose("TAX_PROVISION_LIABILITY");
    if (expenseMapping === undefined || liabilityMapping === undefined) {
      throw new TaxProvisionStateError({
        runId: id,
        from: "COMPUTED",
        to: "POSTED",
        reason:
          "the TAX_PROVISION_EXPENSE/TAX_PROVISION_LIABILITY purposes are unmapped (CHART_OF_ACCOUNTS §2 — fail-closed, no fallback)",
      });
    }
    const period = await this.requirePeriod(run.fiscalPeriodId);
    const { ownTenantBaseCurrency } = await import("../../../infra/settings/setting-reader");
    const base = await ownTenantBaseCurrency();
    const journalLines = buildProvisionJournal({
      provisionAmount: provision.provisionAmount,
      expenseAccountId: expenseMapping.accountId,
      liabilityAccountId: liabilityMapping.accountId,
    });
    const posted = await this.posting.post(
      {
        source: { docType: SOURCE_DOC_TYPE, docId: run.id, operation: "post" },
        entryDate: period.endDate,
        fiscalPeriodId: run.fiscalPeriodId,
        description: {
          en: `CIT provision run ${run.runNo} — ${run.jurisdiction} @ ${run.rate}%`,
          ar: `دورة احتياطي ضريبة أرباح الشركات ${run.runNo} — ${run.jurisdiction} بنسبة ${run.rate}٪`,
        },
        currency: base,
        lines: journalLines.map(
          (line): JournalLineSpec => ({
            accountId: line.accountId,
            direction: line.direction,
            amount: line.amount,
          }),
        ),
      },
      { postedBy: actorId },
    );
    const stamped = await provisionStore.stampRunPosted({
      id,
      journalEntryId: posted.journalEntryId,
      postedBy: actorId,
    });
    if (stamped === undefined) {
      throw new TaxProvisionStateError({
        runId: id,
        from: "COMPUTED",
        to: "POSTED",
        reason: "the concurrent post already landed",
      });
    }
    await this.audit.record({
      action: "tax.provision_run_posted",
      entityType: "tax_provision_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "COMPUTED" },
      after: {
        status: "POSTED",
        journalEntryNo: posted.entryNo,
        provisionAmount: provision.provisionAmount,
        jurisdiction: run.jurisdiction,
      },
    });
    return stamped;
  }
}
