/**
 * PHASE-067 (W-304 — T-03, CR-43, L2-06/IFRS 3) — THE COMBINATION POSTING
 * ENGINE (the master plan's W-304 row; the work order's deliverable set —
 * the 066 W-294 ECL one-journal-per-run engine + the W-290 impairment
 * posting-act precedents verbatim):
 *
 * - `postCombination` — **THE POSTING ACT** (APPROVED → COMPLETED): the
 *   net-identifiable-assets fold (the SQL's own SUMs over the LIVE
 *   ORIGINAL lines — the SAME foldPpaTotals the worksheet read rides,
 *   never a second derivation) vs the consideration (cash + equity +
 *   other + the contingent at acquisition-date FV) → **ONE journal per
 *   run through the STANDING PostingService** (the D-04 monopoly; source
 *   `business_combination:{id}:post`, INV-013 single-use — the G-85 line
 *   shape) with the difference landing as:
 *   - **GOODWILL → THE 066 goodwill_records REGISTER** (D-07 — the
 *     landing zone: the writer POPULATES via the register's own service
 *     [the code/description/CGU/amount/reason floors + the D-15 initial
 *     allocation window + the audit trail, verbatim], never re-shapes,
 *     never a fabricated opening balance — accumulated stays 0, the
 *     W-290 postings own its every move) — THE FULL ARM: goodwill =
 *     consideration − net identifiable assets (the whole difference; the
 *     NCI-at-fair-value refinement is not carried by the 0260 header —
 *     the NCI presentation rides the W-310 ownership register over the
 *     034 machinery);
 *   - **THE BARGAIN-PURCHASE GAIN** (the negative difference — IFRS 3.34
 *     reclassified into profit or loss; the BARGAIN_PURCHASE_GAIN P&L
 *     line per the tenant's own chart mapping);
 *   - **THE PARTIAL ARM** (PARTIAL goodwill, the 066-register-consistent
 *     election, D-07/D-10): goodwill = consideration − (net identifiable
 *     assets × the acquirer's share) — the NCI % on the header RESPECTED:
 *     the NCI leg = net identifiable assets − the acquirer's share (the
 *     EXACT complement — the last row absorbs the rounding remainder so
 *     the journal balances EXACTLY, the house ladder law), landing on the
 *     NCI_EQUITY purpose (the W-310 presentation's own ledger substrate).
 * - **THE BR-114 COMPLETENESS GATE** (the failure pack): the posting
 *   REFUSES typed `PPA_ALLOCATION_INCOMPLETE` when the PPA fold is
 *   incomplete — NO live ORIGINAL lines (the originalCount − reversedCount
 *   mismatch: an empty ledger, or every ORIGINAL negated) or ANY live
 *   ORIGINAL line still floating on the D-05 REQUIRES_VERIFICATION
 *   posture (a fair value the approver never saw) — ZERO residue: no
 *   journal, no goodwill row, no consolidation entry, the combination
 *   stays APPROVED (no partial combinations, no goodwill from an
 *   incomplete allocation).
 * - **THE IDEMPOTENCE LAW** (the 066 engine class): a COMPLETED
 *   combination never re-posts — the typed refusal naming the standing
 *   journal link, ZERO residue; the guarded completeCombination UPDATE
 *   (WHERE status = 'APPROVED') is the concurrent belt.
 * - **THE CONSOLIDATION ENTRY INTO THE 034 MACHINERY** (D-10 — additive,
 *   INV-026 respected: consolidated = Σ members − eliminations, cited
 *   never re-numbered; the standing consolidation logic UNTOUCHED): the
 *   acquisition-time INVESTMENT_EQUITY elimination document lands as a
 *   DRAFT row in the machinery's OWN elimination_entries register (the
 *   sanctioned additive write through the machinery's own store) — DR
 *   the acquiree's identifiable net assets at fair value + DR the
 *   goodwill / CR the bargain gain, CR the parent's investment at the
 *   consideration, CR the NCI share (every line on the machinery's own
 *   CONSOLIDATION_ADJUSTMENT purpose — the kind's only legal purpose)
 *   with the parties as the member pair; the machinery's own approve/
 *   post flow (the SoD gate + the EL-{YYYY}-{SEQ:6} numbering) takes it
 *   from there — this engine never posts the parent's consolidation
 *   books itself.
 * - **THE BASE-CURRENCY LAW** (the grants-wave class): the acquisition
 *   journal posts at the tenant's base currency — a combination
 *   denominated otherwise refuses typed (never a guessed exchange rate;
 *   the FX translation rides the 034 machinery's own dated-rate
 *   substrate).
 *
 * THE G-85 PURPOSE SET (the tenant's own mapping surface — fail-closed
 * PURPOSE_NOT_MAPPED until the tenant maps each, the CHART_OF_ACCOUNTS
 * §2 law): every leg of the acquisition entry is its own accounting
 * class, so the tenant maps each to its own account — the contingent
 * consideration leg is its OWN purpose (the W-305 remeasurement plane
 * posts against it), the NCI leg its own (the W-310 presentation), the
 * bargain gain its own (the P&L line per the house chart).
 *
 * ZERO PARTIAL WRITES: the journal + the goodwill landing + the
 * consolidation entry + the COMPLETED flip all ride ONE ambient tenant
 * transaction (the caller's UoW) — a failed posting (an unmapped
 * purpose, a superseded mapping) rolls everything back with it: the
 * combination stays APPROVED, zero journals, zero goodwill rows, zero
 * elimination documents.
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { insertElimination } from "../../consolidation/infrastructure/consolidation.store";
import { GoodwillService } from "./goodwill-service";
import { GOODWILL_CODE_SHAPE } from "./goodwill-service";
import {
  CombinationAlreadyPostedError,
  CombinationConsolidationStateError,
  CombinationCurrencyUnsupportedError,
  CombinationNotFoundError,
  CombinationPostingInputError,
  CombinationStatusInvalidError,
  PpaAllocationIncompleteError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/combination.store";

// -- the pure computation floors (exported for the unit battery) ---------------

/** The posting source's own docType (the INV-013 key component — the
 * 0011 ck_journal_entries_source_shape band ^[a-z_]{2,40}$ honors it). */
export const COMBINATION_POSTING_SOURCE_TYPE = "business_combination";

/** The posting source's own operation (the standing vocabulary — the
 * once-per-combination single-use key, the 0011
 * ck_journal_entries_operation_shape band ^[a-z_][a-z0-9_]{1,29}$). */
export const COMBINATION_POSTING_OPERATION = "post";

/**
 * **THE G-85 PURPOSE SET** — every leg of the acquisition entry its own
 * accounting class (the tenant's own mapping surface; fail-closed
 * PURPOSE_NOT_MAPPED until mapped — the CHART_OF_ACCOUNTS §2 law, the
 * 0256/0259 purpose-pair precedent extended to the acquisition entry's
 * own legs; NO new template markers this wave — the mapping is the
 * tenant's own act):
 * - ACQUISITION_ASSETS — the identifiable assets acquired, at the
 *   worksheet's fair-value aggregate;
 * - ACQUISITION_LIABILITIES — the liabilities assumed, likewise;
 * - GOODWILL — the positive difference (the 066 register's own GL leg);
 * - BARGAIN_PURCHASE_GAIN — the negative difference (IFRS 3.34, the P&L
 *   line per the house chart);
 * - CONSIDERATION_CASH / CONSIDERATION_EQUITY / CONSIDERATION_OTHER —
 *   the settled consideration classes;
 * - CONTINGENT_CONSIDERATION — the IFRS 3.32 acquisition-date fair
 *   value (the W-305 remeasurement plane's own leg);
 * - NCI_EQUITY — the PARTIAL arm's non-controlling-interest share (the
 *   W-310 presentation's ledger substrate).
 */
export const G85_PURPOSES = {
  acquisitionAssets: "ACQUISITION_ASSETS",
  acquisitionLiabilities: "ACQUISITION_LIABILITIES",
  goodwill: "GOODWILL",
  bargainPurchaseGain: "BARGAIN_PURCHASE_GAIN",
  considerationCash: "CONSIDERATION_CASH",
  considerationEquity: "CONSIDERATION_EQUITY",
  considerationOther: "CONSIDERATION_OTHER",
  contingentConsideration: "CONTINGENT_CONSIDERATION",
  nciEquity: "NCI_EQUITY",
} as const;

/** The consolidation entry's own purpose (the 034 machinery's
 * INVESTMENT_EQUITY kind's ONLY legal purpose — the machinery's own
 * register shape, consumed never re-registered). */
const CONSOLIDATION_ADJUSTMENT_PURPOSE = "CONSOLIDATION_ADJUSTMENT";

/** The consideration-vs-net-assets computation's own shape (the pure
 * fold — Decimal-exact at 4dp, never a JS float; exported for the unit
 * battery + the W-314 G-85 golden writer). */
export interface CombinationEntryComputation {
  /** cash + equity + other + the contingent at acquisition-date FV. */
  considerationTotal: string;
  assetsFv: string;
  liabilitiesFv: string;
  netIdentifiableAssets: string;
  /** The arm the engine ran: PARTIAL (the NCI % respected in the
   * goodwill formula) or FULL (the whole difference). */
  arm: "PARTIAL" | "FULL";
  /** The acquirer's share of the net identifiable assets (the PARTIAL
   * arm's own measurement basis; equals NIA on the FULL arm). */
  acquirerShareOfNetAssets: string;
  /** The NCI leg (NIA − the acquirer's share — the EXACT complement;
   * "0.0000" on the FULL arm). */
  nciShare: string;
  /** consideration − the acquirer's share of NIA (negative = the
   * bargain arm). */
  difference: string;
  /** max(difference, 0) — the goodwill into the 066 register. */
  goodwill: string;
  /** max(−difference, 0) — IFRS 3.34's gain reclassified into P&L. */
  bargainPurchaseGain: string;
}

/**
 * **THE PURE FOLD** — the consideration vs the net identifiable assets →
 * the goodwill / the bargain-purchase gain (IFRS 3.32's own arithmetic,
 * Decimal-exact at 4dp HALF_UP):
 * - the FULL arm (no NCI, or the FULL election): goodwill = the whole
 *   difference (consideration − NIA); no NCI leg (the NCI-at-fair-value
 *   input is not carried by the 0260 header — the NCI presentation
 *   rides the W-310 ownership register, disclosed);
 * - the PARTIAL arm (a NONZERO NCI + the PARTIAL election — the
 *   066-register-consistent method): goodwill = consideration − (NIA ×
 *   the acquirer's share); the NCI leg = NIA − the acquirer's share (the
 *   EXACT complement — the last row absorbs the rounding remainder so
 *   Σ DR == Σ CR EXACTLY, never a rounding residual line).
 */
export function computeCombinationEntry(input: {
  cashConsideration: string;
  equityConsideration: string;
  otherConsideration: string;
  contingentConsiderationFv: string;
  assetsFv: string;
  liabilitiesFv: string;
  netIdentifiableAssets: string;
  nciPercentageAtAcquisition: string | null;
  goodwillMethod: store.GoodwillMethod | null;
}): CombinationEntryComputation {
  const considerationTotal = new Decimal(input.cashConsideration)
    .plus(new Decimal(input.equityConsideration))
    .plus(new Decimal(input.otherConsideration))
    .plus(new Decimal(input.contingentConsiderationFv))
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
  const netIdentifiableAssets = new Decimal(input.netIdentifiableAssets)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
  const nci =
    input.nciPercentageAtAcquisition === null
      ? new Decimal(0)
      : new Decimal(input.nciPercentageAtAcquisition);
  const arm: "PARTIAL" | "FULL" =
    nci.greaterThan(0) && input.goodwillMethod === "PARTIAL" ? "PARTIAL" : "FULL";
  let acquirerShare: Decimal;
  let nciShare: Decimal;
  if (arm === "PARTIAL") {
    // THE NCI % RESPECTED: the acquirer's share rounds at 4dp HALF_UP,
    // the NCI leg takes the EXACT complement (the house ladder law —
    // the last row absorbs the remainder, the entry balances EXACTLY).
    acquirerShare = new Decimal(netIdentifiableAssets)
      .times(new Decimal(100).minus(nci).dividedBy(100))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    nciShare = new Decimal(netIdentifiableAssets).minus(acquirerShare);
  } else {
    acquirerShare = new Decimal(netIdentifiableAssets);
    nciShare = new Decimal(0);
  }
  const difference = new Decimal(considerationTotal).minus(acquirerShare);
  const goodwill = difference.greaterThan(0) ? difference : new Decimal(0);
  const bargain = difference.lessThan(0) ? difference.negated() : new Decimal(0);
  return {
    considerationTotal,
    assetsFv: input.assetsFv,
    liabilitiesFv: input.liabilitiesFv,
    netIdentifiableAssets,
    arm,
    acquirerShareOfNetAssets: acquirerShare.toFixed(4),
    nciShare: nciShare.toFixed(4),
    difference: difference.toFixed(4),
    goodwill: goodwill.toFixed(4),
    bargainPurchaseGain: bargain.toFixed(4),
  };
}

/**
 * **THE G-85 LINE SHAPE** (the golden's own builder — exported for the
 * unit battery + the W-314 writer): the acquisition entry's legs, each
 * its own purpose, ZERO-amount legs omitted (the engine never posts a
 * zero line), Σ DR == Σ CR EXACTLY by construction (the computation's
 * own complement law above). THE BALANCE PROOF: DR assets + DR goodwill
 * == CR liabilities + CR the consideration legs + CR the NCI leg (the
 * FULL arm's goodwill = consideration − NIA absorbs the whole
 * difference; the PARTIAL arm's NCI leg is the exact complement of the
 * acquirer's share).
 */
export function buildAcquisitionJournalLines(
  combination: {
    code: string;
    cashConsideration: string;
    equityConsideration: string;
    otherConsideration: string;
    contingentConsiderationFv: string;
  },
  computation: CombinationEntryComputation,
): JournalLineSpec[] {
  const lines: JournalLineSpec[] = [];
  const push = (
    purpose: string,
    direction: "DEBIT" | "CREDIT",
    amount: Decimal,
    memoEn: string,
    memoAr: string,
  ): void => {
    if (amount.isZero()) {
      // A zero leg never posts (the honest omission — no zero lines).
      return;
    }
    lines.push({
      purpose,
      direction,
      amount: amount.toFixed(4),
      memo: { en: memoEn, ar: memoAr },
    });
  };
  push(
    G85_PURPOSES.acquisitionAssets,
    "DEBIT",
    new Decimal(computation.assetsFv),
    `Identifiable assets acquired at fair value — ${combination.code}`,
    `الأصول المحددة المُستحوذة بالقيمة العادلة — ${combination.code}`,
  );
  push(
    G85_PURPOSES.acquisitionLiabilities,
    "CREDIT",
    new Decimal(computation.liabilitiesFv),
    `Liabilities assumed at fair value — ${combination.code}`,
    `الالتزامات المُتحمَّلة بالقيمة العادلة — ${combination.code}`,
  );
  push(
    G85_PURPOSES.goodwill,
    "DEBIT",
    new Decimal(computation.goodwill),
    `Goodwill on acquisition — ${combination.code}`,
    `شهرة الشراء — ${combination.code}`,
  );
  push(
    G85_PURPOSES.bargainPurchaseGain,
    "CREDIT",
    new Decimal(computation.bargainPurchaseGain),
    `Bargain-purchase gain (IFRS 3.34) — ${combination.code}`,
    `ربح الشراء بخاصية (المعيار ٣٫٣٤) — ${combination.code}`,
  );
  push(
    G85_PURPOSES.considerationCash,
    "CREDIT",
    new Decimal(combination.cashConsideration),
    `Cash consideration — ${combination.code}`,
    `المقابل النقدي — ${combination.code}`,
  );
  push(
    G85_PURPOSES.considerationEquity,
    "CREDIT",
    new Decimal(combination.equityConsideration),
    `Equity instruments issued as consideration — ${combination.code}`,
    `أدوات حقوق ملكية أُصدرت كمقابل — ${combination.code}`,
  );
  push(
    G85_PURPOSES.considerationOther,
    "CREDIT",
    new Decimal(combination.otherConsideration),
    `Other consideration (assets transferred) — ${combination.code}`,
    `مقابل آخر (أصول مُحوَّلة) — ${combination.code}`,
  );
  push(
    G85_PURPOSES.contingentConsideration,
    "CREDIT",
    new Decimal(combination.contingentConsiderationFv),
    `Contingent consideration at acquisition-date fair value — ${combination.code}`,
    `البدل المشروط بالقيمة العادلة بتاريخ الاستحواذ — ${combination.code}`,
  );
  push(
    G85_PURPOSES.nciEquity,
    "CREDIT",
    new Decimal(computation.nciShare),
    `Non-controlling interest in the acquiree's net identifiable assets — ${combination.code}`,
    `الحصص غير المسيطرة في صافي أصول المستحوذ عليه — ${combination.code}`,
  );
  return lines;
}

// -- the input + result shapes --------------------------------------------------

/** The posting act's input: the acquiring CGU (the D-07 goodwill
 * landing's own home — the IAS 36.80-88 impairment-testing unit the
 * acquired goodwill joins; required on the goodwill arm) + the optional
 * goodwill code (defaulted `GW-{combination.code}` when the caller
 * supplies none). */
export interface PostCombinationInput {
  cguId?: string | null;
  goodwillCode?: string | null;
}

/** The posting act's own result — the flip + the landing links + the
 * computation (the G-85 golden's own numbers). */
export interface PostCombinationResult {
  combination: store.CombinationRow;
  journalEntryId: string;
  entryNo: string | null;
  computation: CombinationEntryComputation;
  /** The 066 register row the goodwill landed into (null on the bargain
   * arm — a bargain purchase creates no goodwill). */
  goodwillRecordId: string | null;
  /** The 034 machinery's acquisition-time elimination document (a
   * DRAFT row — the machinery's own approve/post flow takes it). */
  eliminationId: string;
}

@Injectable()
export class CombinationPostingService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(GoodwillService) private readonly goodwill: GoodwillService,
  ) {}

  /**
   * **THE POSTING ACT** — ONE journal per combination through the
   * standing engine (the G-85 shape), the goodwill into the 066 register
   * (D-07 — only on the goodwill arm; a bargain purchase creates no
   * goodwill), the acquisition-time consolidation entry into the 034
   * machinery (D-10 additive — a DRAFT elimination document), and the
   * COMPLETED flip with both links — ONE ambient tenant transaction,
   * ZERO partial writes.
   */
  async postCombination(
    combinationId: string,
    input: PostCombinationInput,
    actorId: string | null,
  ): Promise<PostCombinationResult> {
    const combination = await store.findCombinationById(combinationId);
    if (combination === undefined) {
      throw new CombinationNotFoundError(combinationId);
    }
    // THE IDEMPOTENCE LAW: a COMPLETED combination never re-posts (the
    // typed refusal naming the standing journal link, ZERO residue — the
    // 066 engine class; the re-post never reaches the engine's source
    // key, the INV-013 single-use is the belt beneath).
    if (combination.status === "COMPLETED") {
      throw new CombinationAlreadyPostedError(combination.code, combination.journalId);
    }
    if (combination.status !== "APPROVED") {
      throw new CombinationStatusInvalidError(
        combination.status,
        "APPROVED (the posting act — the SoD approval floor precedes it)",
      );
    }
    // **THE BR-114 COMPLETENESS GATE** — the journal balances only
    // against a COMPLETE allocation (the typed refusal with ZERO
    // residue; the failure pack the W-303 worksheet posture feeds).
    const totals = await store.foldPpaTotals(combinationId);
    const lines = await store.listPpaLinesWithVerification(combinationId);
    const reversedIds = new Set(
      lines.filter((line) => line.lineKind === "REVERSAL").map((line) => line.reversesLineId),
    );
    const liveLines = lines.filter(
      (line) => line.lineKind === "ORIGINAL" && !reversedIds.has(line.id),
    );
    const liveCount = totals.originalCount - totals.reversedCount;
    if (liveLines.length === 0) {
      throw new PpaAllocationIncompleteError(
        `the worksheet carries no live ORIGINAL line (${totals.originalCount} written, ${totals.reversedCount} reversed — the net-identifiable-assets fold would sum an empty allocation)`,
      );
    }
    if (liveLines.length !== liveCount) {
      throw new PpaAllocationIncompleteError(
        `the fold's live count (${liveCount}) does not reconcile with the ledger's live ORIGINAL lines (${liveLines.length}) — the allocation is not complete`,
      );
    }
    const floating = liveLines.filter((line) => line.requiresVerification);
    if (floating.length > 0) {
      throw new PpaAllocationIncompleteError(
        `${floating.length} live worksheet line(s) still REQUIRES_VERIFICATION (a fair value the approver never saw — lines appended after the approval re-flag; complete the measurement period before posting)`,
      );
    }
    // THE BASE-CURRENCY LAW (the grants-wave class): the acquisition
    // journal posts at the tenant's base — never a guessed rate.
    const baseCurrency = await ownTenantBaseCurrency();
    if (combination.currencyCode !== baseCurrency) {
      throw new CombinationCurrencyUnsupportedError(combination.currencyCode, baseCurrency);
    }
    // THE PURE FOLD — the consideration vs the net identifiable assets.
    const computation = computeCombinationEntry({
      cashConsideration: combination.cashConsideration,
      equityConsideration: combination.equityConsideration,
      otherConsideration: combination.otherConsideration,
      contingentConsiderationFv: combination.contingentConsiderationFv,
      assetsFv: totals.assetsFv,
      liabilitiesFv: totals.liabilitiesFv,
      netIdentifiableAssets: totals.netIdentifiableAssets,
      nciPercentageAtAcquisition: combination.nciPercentageAtAcquisition,
      goodwillMethod: combination.goodwillMethod,
    });
    // THE CONSOLIDATION PRECONDITIONS (D-10 — the 034 machinery's own
    // register shape, resolved BEFORE any write: the parties must share
    // ONE ACTIVE consolidation group + the acquisition date must sit in
    // an OPEN bookkeeping period; the typed refusal with ZERO residue —
    // no journal, no goodwill row, no elimination document).
    const consolidation = await this.resolveConsolidationContext(combination);
    // THE D-07 GOODWILL LANDING (only the goodwill arm — a bargain
    // purchase creates no goodwill): the 066 register's OWN service
    // carries the floors (the code shape, the uq conflict, the ACTIVE
    // CGU gate, the D-15 initial allocation window, the audit trail) —
    // the writer populates, never re-shapes, never a fabricated opening
    // balance (accumulated stays 0 — the W-290 postings own its moves).
    let goodwillRecordId: string | null = null;
    if (!new Decimal(computation.goodwill).isZero()) {
      const cguId = input.cguId === undefined || input.cguId === null ? null : input.cguId.trim();
      if (cguId === null || cguId.length === 0) {
        throw new CombinationPostingInputError(
          "the goodwill landing requires the acquiring CGU (cguId) — the IAS 36 impairment-testing unit the acquired goodwill joins; the register's own ACTIVE floor holds at the landing",
        );
      }
      const goodwillCode =
        input.goodwillCode === undefined || input.goodwillCode === null || input.goodwillCode.trim().length === 0
          ? `GW-${combination.code}`
          : input.goodwillCode.trim();
      if (!GOODWILL_CODE_SHAPE.test(goodwillCode)) {
        throw new CombinationPostingInputError(
          `the goodwill code '${goodwillCode}' does not match the register's ^[A-Z0-9._-]{2,40}$ shape (the derived default is GW-{combination code} — supply goodwillCode when the combination code overflows it)`,
        );
      }
      const landed = await this.goodwill.createGoodwill(
        {
          code: goodwillCode,
          description: `the goodwill from the business combination ${combination.code} (acquired ${combination.acquisitionDate}) — the IFRS 3 acquisition posting`,
          cguId,
          grossAmount: computation.goodwill,
          reason: `the business combination ${combination.code} at ${combination.acquisitionDate} — the acquisition posting created this goodwill (the cited agreement: ${combination.sourceEvidence})`.slice(0, 2_000),
        },
        actorId,
      );
      goodwillRecordId = landed.id;
    }
    // THE G-85 JOURNAL — ONE per combination through the STANDING
    // engine (the D-04 monopoly; INV-013 single-use).
    const spec: JournalSpec = {
      source: {
        docType: COMBINATION_POSTING_SOURCE_TYPE,
        docId: combinationId,
        operation: COMBINATION_POSTING_OPERATION,
      },
      entryDate: combination.acquisitionDate,
      reference: combination.code,
      description: {
        en: `Business combination ${combination.code} — the IFRS 3 acquisition entry (consideration ${computation.considerationTotal} vs net identifiable assets ${computation.netIdentifiableAssets}${new Decimal(computation.goodwill).isZero() ? "" : `, goodwill ${computation.goodwill}`}${new Decimal(computation.bargainPurchaseGain).isZero() ? "" : `, bargain-purchase gain ${computation.bargainPurchaseGain}`})`,
        ar: `اندماج الأعمال ${combination.code} — قيد الاستحواذ (المقابل مقابل صافي الأصول المحددة)`,
      },
      currency: baseCurrency,
      lines: buildAcquisitionJournalLines(combination, computation),
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    // THE CONSOLIDATION ENTRY (D-10 additive, INV-026 respected): the
    // acquisition-time INVESTMENT_EQUITY elimination document lands as a
    // DRAFT row in the 034 machinery's OWN register — the resolved
    // context (the group + the member pair + the OPEN period), every
    // line on the machinery's own CONSOLIDATION_ADJUSTMENT purpose (the
    // kind's only legal purpose); the machinery's own approve/post flow
    // takes it from there (this engine never posts the consolidation
    // books).
    const eliminationId = await this.landConsolidationEntry(
      combination,
      computation,
      consolidation,
      actorId,
    );
    // THE FLIP — the guarded UPDATE lands both links atomically with
    // the COMPLETED status (a concurrent move falls to the WHERE as the
    // final belt; the whole act rides ONE ambient transaction — the
    // failed flip rolls the journal + the goodwill + the entry back).
    const completed = await store.completeCombination(
      combinationId,
      posted.journalEntryId,
      goodwillRecordId,
    );
    if (completed === undefined) {
      throw new CombinationStatusInvalidError(
        combination.status,
        "COMPLETED (the concurrent-move belt — the guarded UPDATE matched no APPROVED row)",
      );
    }
    await this.audit.record({
      action: "ifrs.combination_posted",
      entityType: "business_combination",
      entityId: combinationId,
      actorId: actorId ?? undefined,
      before: { status: combination.status, version: combination.version },
      after: {
        code: combination.code,
        status: completed.status,
        version: completed.version,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        goodwillRecordId,
        eliminationId,
        arm: computation.arm,
        considerationTotal: computation.considerationTotal,
        netIdentifiableAssets: computation.netIdentifiableAssets,
        goodwill: computation.goodwill,
        bargainPurchaseGain: computation.bargainPurchaseGain,
        nciShare: computation.nciShare,
      },
    });
    return {
      combination: completed,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      computation,
      goodwillRecordId,
      eliminationId,
    };
  }

  /**
   * **THE CONSOLIDATION PRECONDITIONS** (the 034 machinery's own register
   * shape — resolved BEFORE any write, the typed refusal with ZERO
   * residue): the acquirer and the acquiree must share ONE ACTIVE
   * consolidation group (the acquisition-time entry pairs them as the
   * member pair) and the acquisition date must sit in an OPEN
   * bookkeeping period (the elimination register's own fiscal anchor).
   */
  private async resolveConsolidationContext(
    combination: store.CombinationRow,
  ): Promise<{
    groupId: string;
    fiscalPeriodId: string;
    acquirerMemberTenantId: string;
    acquireeMemberTenantId: string;
  }> {
    const acquirer = await store.findGroupEntityById(combination.acquirerEntityId);
    const acquiree = await store.findGroupEntityById(combination.acquireeEntityId);
    if (acquirer === undefined || acquiree === undefined) {
      throw new CombinationConsolidationStateError(
        "a party is no longer a group entity of this tenant (the parties are the consolidation machinery's own members — a REMOVED member cannot pair)",
      );
    }
    if (acquirer.status !== "ACTIVE" || acquiree.status !== "ACTIVE") {
      throw new CombinationConsolidationStateError(
        `a party is not an ACTIVE group member (the acquirer is ${acquirer.status}, the acquiree is ${acquiree.status})`,
      );
    }
    if (acquirer.groupId !== acquiree.groupId) {
      throw new CombinationConsolidationStateError(
        `the acquirer and the acquiree sit in DIFFERENT consolidation groups ('${acquirer.groupId}' vs '${acquiree.groupId}') — the acquisition-time entry pairs members of ONE group`,
      );
    }
    const period = await store.findOpenPeriodByDate(combination.acquisitionDate);
    if (period === undefined) {
      throw new CombinationConsolidationStateError(
        `no OPEN bookkeeping period covers the acquisition date ${combination.acquisitionDate} (the elimination register's own fiscal anchor — open the period before posting the combination)`,
      );
    }
    return {
      groupId: acquirer.groupId,
      fiscalPeriodId: period.id,
      acquirerMemberTenantId: acquirer.memberTenantId,
      acquireeMemberTenantId: acquiree.memberTenantId,
    };
  }

  /**
   * **THE ACQUISITION-TIME CONSOLIDATION ENTRY** (D-10 — additive into
   * the 034 machinery's OWN elimination_entries register; INV-026
   * respected — the entry is the acquisition-time investment-equity
   * elimination: DR the acquiree's identifiable net assets at fair value
   * + DR the goodwill / CR the bargain gain, CR the parent's investment
   * at the consideration, CR the NCI share; Σ DR == Σ CR EXACTLY by the
   * computation's own complement law). The row lands DRAFT for the
   * machinery's own SoD approve/post flow — this engine never posts the
   * consolidation books.
   */
  private async landConsolidationEntry(
    combination: store.CombinationRow,
    computation: CombinationEntryComputation,
    consolidation: {
      groupId: string;
      fiscalPeriodId: string;
      acquirerMemberTenantId: string;
      acquireeMemberTenantId: string;
    },
    actorId: string | null,
  ): Promise<string> {
    // THE ACQUISITION-TIME LINES — every line on the machinery's own
    // CONSOLIDATION_ADJUSTMENT purpose (the INVESTMENT_EQUITY kind's
    // only legal purpose), the acquiree's member tenant on the
    // net-assets/goodwill/NCI legs (its equity is what the entry
    // replaces), the acquirer's on the investment leg.
    const lines = [
      {
        purposeKey: CONSOLIDATION_ADJUSTMENT_PURPOSE,
        direction: "DEBIT" as const,
        amount: computation.netIdentifiableAssets,
        memberTenantId: consolidation.acquireeMemberTenantId,
        memoEn: `The acquiree's identifiable net assets at acquisition fair value — ${combination.code}`,
        memoAr: `صافي أصول المستحوذ عليه بالقيمة العادلة — ${combination.code}`,
      },
      {
        purposeKey: CONSOLIDATION_ADJUSTMENT_PURPOSE,
        direction: new Decimal(computation.goodwill).isZero() ? "CREDIT" : ("DEBIT" as const),
        amount: new Decimal(computation.goodwill).isZero()
          ? computation.bargainPurchaseGain
          : computation.goodwill,
        memberTenantId: consolidation.acquireeMemberTenantId,
        memoEn: new Decimal(computation.goodwill).isZero()
          ? `Bargain-purchase gain on acquisition (IFRS 3.34) — ${combination.code}`
          : `Goodwill on acquisition — ${combination.code}`,
        memoAr: new Decimal(computation.goodwill).isZero()
          ? `ربح الشراء بخاصية — ${combination.code}`
          : `شهرة الشراء — ${combination.code}`,
      },
      {
        purposeKey: CONSOLIDATION_ADJUSTMENT_PURPOSE,
        direction: "CREDIT" as const,
        amount: computation.considerationTotal,
        memberTenantId: consolidation.acquirerMemberTenantId,
        memoEn: `The parent's investment in the acquiree eliminated at the consideration — ${combination.code}`,
        memoAr: `استثمار الشركة الأم لدى المستحوذ عليه يُستبعد بالمقابل — ${combination.code}`,
      },
      {
        purposeKey: CONSOLIDATION_ADJUSTMENT_PURPOSE,
        direction: "CREDIT" as const,
        amount: computation.nciShare,
        memberTenantId: consolidation.acquireeMemberTenantId,
        memoEn: `The non-controlling interest's share of the acquiree's net identifiable assets — ${combination.code}`,
        memoAr: `حصة الحصص غير المسيطرة من صافي أصول المستحوذ عليه — ${combination.code}`,
      },
    ].filter((line) => !new Decimal(line.amount).isZero());
    // The machinery's own balanced law, asserted at the seam (the
    // machinery's post act re-validates when the tenant approves the
    // document — this engine inserts a well-formed DRAFT only).
    const debitTotal = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum.plus(new Decimal(line.amount)), new Decimal(0));
    const creditTotal = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum.plus(new Decimal(line.amount)), new Decimal(0));
    if (!debitTotal.minus(creditTotal).isZero()) {
      throw new CombinationConsolidationStateError(
        `the acquisition-time lines do not balance (DR ${debitTotal.toFixed(4)} vs CR ${creditTotal.toFixed(4)}) — the entry is never inserted unbalanced`,
      );
    }
    const elimination = await insertElimination({
      groupId: consolidation.groupId,
      fiscalPeriodId: consolidation.fiscalPeriodId,
      kind: "INVESTMENT_EQUITY",
      description: `The acquisition-time entry — the business combination ${combination.code} (${combination.acquisitionDate})`,
      memberATenantId: consolidation.acquireeMemberTenantId,
      memberBTenantId: consolidation.acquirerMemberTenantId,
      lines,
      note: `the business combination ${combination.id} (the W-304 posting engine's acquisition-time entry)`,
      noteAr: `اندماج الأعمال ${combination.code} — قيد الاستحواذ في التوحيد`,
      createdBy: actorId,
    });
    return elimination.id;
  }
}
