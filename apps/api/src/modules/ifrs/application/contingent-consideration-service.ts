/**
 * PHASE-067 (W-305 — T-04, CR-43, L2-06/IFRS 3) — THE CONTINGENT
 * CONSIDERATION (the master plan's W-305 row: «the initial recognition
 * at acquisition-date fair value [source-evidenced, D-05] + the
 * subsequent remeasurement rules per instrument type [the
 * equity-classified class NEVER remeasured — the IFRS 3.32 law; the P&L
 * class remeasured] + the API + the specs»; the 066 W-294 ECL engine +
 * the W-296 grants release-ladder precedents verbatim — the wave over
 * the W-303/W-304 contingent fields, NO new tables: the surface reads
 * the 0260 §1 columns + the engine's OWN journals):
 *
 * - **THE REGISTER SURFACE** — every contingent consideration on the
 *   tenant's own combinations: the initial recognition at the
 *   acquisition-date fair value (the W-303 authoring act's own fields,
 *   carried NOT-NULL by the 0260 §1 contingent shape law) + the IFRS
 *   3.32 instrument classification (LIABILITY vs EQUITY) + the cited
 *   evidence + the REQUIRES_VERIFICATION posture (the PPA worksheet's
 *   own pattern: an unapproved combination's fair value floats — the
 *   approver never saw it) + the carrying fold + the runs ledger over
 *   the engine's OWN journals (the sanctioned read-only probes, the
 *   grants.store precedent);
 * - **THE REMEASUREMENT LAW** (IFRS 3.32): the liability-class
 *   instrument remeasures at every measurement date until settled —
 *   the fair-value movement through P&L via the STANDING PostingService
 *   (the D-04 monopoly; **ONE journal per run**, the source key
 *   `contingent_consideration:{id}:remeasure_{seq}` — the grants
 *   release_{seq} house ladder, INV-013 single-use per run, the next
 *   seq = the standing runs + 1 so a concurrent double-run falls to
 *   the unique index as the final belt); the equity-class instrument is
 *   NEVER remeasured after acquisition (the acquisition-date
 *   classification is final — the attempted remeasurement is the typed
 *   ContingentConsiderationEquityClassError with ZERO residue);
 * - **THE D-05 EVIDENCE LAW at the remeasurement plane** — no new fair
 *   value without its cited source (the PPA worksheet's line-floor
 *   class: the typed refusal, zero journals, no fabricated fair value
 *   ever posts);
 * - **THE PRECONDITIONS**: the combination must be COMPLETED (the
 *   remeasurement adjusts the POSTED G-85 acquisition entry's contingent
 *   leg — before the posting there is no liability in the books to
 *   remeasure) and the instrument must EXIST (a zero acquisition-date
 *   fair value carries no instrument at all); the base-currency law
 *   (the grants-wave class — never a guessed exchange rate);
 * - **THE NO-OP REFUSAL** (the EclRunNoOpError class): a new fair value
 *   equal to the current carrying is the typed refusal — a zero journal
 *   never posts;
 * - ZERO PARTIAL WRITES: the one journal per run is the act's ONLY
 *   write (the engine's own transaction; the runs ledger + the carrying
 *   fold are reads over what posted) — a failed run leaves ZERO
 *   journals behind.
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { G85_PURPOSES } from "./combination-posting-service";
import {
  CombinationCurrencyUnsupportedError,
  CombinationNotFoundError,
  CombinationStatusInvalidError,
  ContingentConsiderationAbsentError,
  ContingentConsiderationAmountInvalidError,
  ContingentConsiderationDateInvalidError,
  ContingentConsiderationEquityClassError,
  ContingentConsiderationEvidenceRequiredError,
  ContingentConsiderationNoOpError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/combination.store";

// -- the pure computation floors (exported for the unit battery) ---------------

/** The remeasurement journal's own docType (the INV-013 key component —
 * the 0011 ck_journal_entries_source_shape band ^[a-z_]{2,40}$ honors
 * it). */
export const CONTINGENT_REMEASURE_SOURCE_TYPE = "contingent_consideration";

/** The remeasurement operation ladder's own prefix (the grants
 * release_{seq} house pattern — one single-use operation per run, the
 * next seq = the standing runs + 1). */
export const CONTINGENT_REMEASURE_OPERATION_PREFIX = "remeasure_";

/** The run's own single-use operation (the 0011
 * ck_journal_entries_operation_shape band ^[a-z_][a-z0-9_]{1,29}$
 * honors the whole ladder). */
export function contingentRemeasureOperation(seq: number): string {
  return `${CONTINGENT_REMEASURE_OPERATION_PREFIX}${seq}`;
}

/** **THE W-305 P&L PURPOSE** — the remeasurement gain/loss line's own
 * accounting class (the tenant's own mapping surface; fail-closed
 * PURPOSE_NOT_MAPPED until the tenant maps it — the CHART_OF_ACCOUNTS
 * §2 law, the G-85 purpose-set precedent: the liability leg posts on
 * the G-85 set's OWN CONTINGENT_CONSIDERATION purpose, the P&L leg on
 * this one; NO new template markers this wave — the mapping is the
 * tenant's own act). */
export const CONTINGENT_REMEASUREMENT_PNL_PURPOSE = "CONTINGENT_REMEASUREMENT_PNL";

/** The canonical money shape at the remeasurement plane (the
 * combination-service floor's own band — nonnegative, at most four
 * decimals, never over-scale). */
const AMOUNT_SHAPE = /^\d{1,15}(?:\.\d{1,4})?$/;

/** The ISO calendar-date shape (the round-trip proof, never a guessed
 * parse). */
const ISO_DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** The new fair value's own floor. */
export function contingentAmountFloor(amount: string): string {
  const trimmed = amount.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new ContingentConsiderationAmountInvalidError(
      `the fair value '${amount}' is not a nonnegative amount with at most four decimals (numeric(19,4), never a JS float)`,
    );
  }
  return trimmed;
}

/** The measurement date's own floor (the remeasurement journal's entry
 * date — the reporting date; the real-calendar round-trip proof, never a
 * guessed parse). */
export function contingentDateFloor(date: string): string {
  const trimmed = date.trim();
  const parsed = ISO_DATE_SHAPE.test(trimmed) ? new Date(`${trimmed}T00:00:00Z`) : undefined;
  if (
    parsed === undefined ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    throw new ContingentConsiderationDateInvalidError(
      `the measurement date '${date}' is not a real ISO calendar date (YYYY-MM-DD — the remeasurement's own reporting date)`,
    );
  }
  return trimmed;
}

/** **THE D-05 EVIDENCE FLOOR at the remeasurement plane** (the PPA
 * worksheet line-floor class — absent/blank/over-long is the typed
 * refusal, zero journals). */
export function contingentEvidenceFloor(
  evidence: string | null | undefined,
  combinationId: string,
): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new ContingentConsiderationEvidenceRequiredError(combinationId);
  }
  return trimmed;
}

/** The remeasurement computation's own shape (the pure fold —
 * Decimal-exact at 4dp, never a JS float; exported for the unit
 * battery + the W-314 G-85 writer's contingent companion). */
export interface ContingentRemeasurementComputation {
  /** The instrument's carrying BEFORE the run (the acquisition-date FV
   * + Σ the prior posted movements — the fold's own number). */
  previousCarrying: string;
  newFairValue: string;
  /** The signed fair-value movement (new − previous), canonical at
   * 4dp — the remeasurement amount. */
  delta: string;
  /** The liability movement's own arm: INCREASE (the fair value up) ·
   * DECREASE (down) · UNCHANGED (the no-op arm the service refuses). */
  direction: "INCREASE" | "DECREASE" | "UNCHANGED";
  /** The P&L effect (the IAS 37/IFRS 9 class of the movement): an
   * INCREASE is a remeasurement LOSS charged · a DECREASE a GAIN
   * credited · NONE on the no-op arm. */
  pnlEffect: "LOSS" | "GAIN" | "NONE";
  /** The instrument's carrying AFTER the run (== the new fair value —
   * the fold's next starting point). */
  currentCarrying: string;
}

/**
 * **THE PURE FOLD** — the current carrying vs the new fair value → the
 * signed movement + the P&L arm (Decimal-exact at 4dp HALF_UP, never a
 * JS float): the liability-class instrument remeasures to the new fair
 * value with the movement through P&L (IFRS 3.32 → IAS 37/IFRS 9 until
 * settled); a zero movement is the no-op arm (the service's own typed
 * refusal — a zero journal never posts).
 */
export function computeContingentRemeasurement(input: {
  currentCarrying: string;
  newFairValue: string;
}): ContingentRemeasurementComputation {
  const previousCarrying = new Decimal(input.currentCarrying).toDecimalPlaces(
    4,
    Decimal.ROUND_HALF_UP,
  );
  const newFairValue = new Decimal(input.newFairValue).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const delta = newFairValue.minus(previousCarrying);
  const direction: "INCREASE" | "DECREASE" | "UNCHANGED" = delta.greaterThan(0)
    ? "INCREASE"
    : delta.lessThan(0)
      ? "DECREASE"
      : "UNCHANGED";
  return {
    previousCarrying: previousCarrying.toFixed(4),
    newFairValue: newFairValue.toFixed(4),
    delta: delta.toFixed(4),
    direction,
    pnlEffect: direction === "INCREASE" ? "LOSS" : direction === "DECREASE" ? "GAIN" : "NONE",
    currentCarrying: newFairValue.toFixed(4),
  };
}

/**
 * **THE REMEASUREMENT LINE SHAPE** — the run's own two legs, Σ DR == Σ CR
 * EXACTLY by construction (both legs the SAME |delta|): the liability
 * leg on the G-85 set's OWN CONTINGENT_CONSIDERATION purpose (the
 * acquisition entry's own leg — the remeasurement plane posts against
 * it), the P&L leg on the W-305 CONTINGENT_REMEASUREMENT_PNL purpose —
 * an INCREASE charges the remeasurement LOSS (DR P&L / CR the
 * liability), a DECREASE credits the remeasurement GAIN (DR the
 * liability / CR P&L). ZERO-amount legs never post (the no-op arm is
 * refused at the service before this builder ever runs).
 */
export function buildRemeasurementJournalLines(
  combination: { code: string },
  computation: ContingentRemeasurementComputation,
): JournalLineSpec[] {
  const amount = new Decimal(computation.delta).abs().toFixed(4);
  if (computation.direction === "INCREASE") {
    return [
      {
        purpose: CONTINGENT_REMEASUREMENT_PNL_PURPOSE,
        direction: "DEBIT",
        amount,
        memo: {
          en: `Contingent consideration remeasurement loss (IFRS 3.32) — ${combination.code}`,
          ar: `خسارة إعادة قياس البدل المشروط — ${combination.code}`,
        },
      },
      {
        purpose: G85_PURPOSES.contingentConsideration,
        direction: "CREDIT",
        amount,
        memo: {
          en: `Contingent consideration remeasured to fair value — ${combination.code}`,
          ar: `إعادة قياس البدل المشروط إلى القيمة العادلة — ${combination.code}`,
        },
      },
    ];
  }
  return [
    {
      purpose: G85_PURPOSES.contingentConsideration,
      direction: "DEBIT",
      amount,
      memo: {
        en: `Contingent consideration remeasured to fair value — ${combination.code}`,
        ar: `إعادة قياس البدل المشروط إلى القيمة العادلة — ${combination.code}`,
      },
    },
    {
      purpose: CONTINGENT_REMEASUREMENT_PNL_PURPOSE,
      direction: "CREDIT",
      amount,
      memo: {
        en: `Contingent consideration remeasurement gain (IFRS 3.32) — ${combination.code}`,
        ar: `ربح إعادة قياس البدل المشروط — ${combination.code}`,
      },
    },
  ];
}

// -- the input + result shapes --------------------------------------------------

/** The remeasurement act's input (the wire carries the loose zod shape;
 * the floors here hold the real validation). */
export interface RemeasureContingentInput {
  /** The measurement date — the remeasurement's own reporting date (the
   * journal's entry date; the engine resolves its OPEN period). */
  measurementDate: string;
  /** The instrument's new fair value at the measurement date. */
  newFairValue: string;
  /** THE D-05 EVIDENCE LAW: the new fair value's citation is required. */
  evidence: string;
}

/** The remeasurement act's own result — the run + the computation (the
 * fold's own numbers; the W-314 golden writer's contingent companion
 * reads this same shape). */
export interface RemeasureContingentResult {
  combination: store.CombinationRow;
  journalEntryId: string;
  entryNo: string | null;
  /** The run's own sequence (the operation ladder's height — the
   * single-use remeasure_{seq} key's own seq component). */
  seq: number;
  computation: ContingentRemeasurementComputation;
}

/** The instrument read's own shape (the 0260 contingent fields + the
 * carrying fold + the runs ledger — the surface's single-row read). */
export interface ContingentConsiderationInstrument {
  combinationId: string;
  code: string;
  acquisitionDate: string;
  status: store.CombinationStatus;
  contingentClass: store.ContingentClass;
  currencyCode: string;
  /** The initial recognition at the acquisition-date fair value (the
   * G-85 acquisition entry's own contingent leg). */
  acquisitionDateFv: string;
  contingentEvidence: string | null;
  /** The D-05 posture (the PPA worksheet pattern): true while the
   * combination carries no approval act — the fair value the approver
   * never saw. */
  requiresVerification: boolean;
  currentCarrying: string;
  runCount: number;
  runs: readonly store.ContingentRemeasurementRunRow[];
}

@Injectable()
export class ContingentConsiderationService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  /**
   * THE REGISTER BOARD — every contingent consideration on the tenant's
   * own combinations (the nonzero acquisition-date fair values), with
   * the IFRS 3.32 class + the cited evidence + the carrying fold + the
   * runs count + the REQUIRES_VERIFICATION posture.
   */
  async listContingentConsiderations(): Promise<store.ContingentConsiderationBoardRow[]> {
    return store.listContingentConsiderationBoard();
  }

  /**
   * THE INSTRUMENT READ — the 0260 contingent fields + the carrying fold
   * + the runs ledger (the remeasurement history over the engine's OWN
   * journals, read-only). A combination without a contingent
   * consideration is the honest absent-instrument refusal (A7 parity:
   * unknown and foreign ids render identically under RLS).
   */
  async contingentConsideration(
    combinationId: string,
  ): Promise<ContingentConsiderationInstrument> {
    const combination = await store.findCombinationById(combinationId);
    if (combination === undefined) {
      throw new CombinationNotFoundError(combinationId);
    }
    if (new Decimal(combination.contingentConsiderationFv).isZero()) {
      throw new ContingentConsiderationAbsentError(combination.code);
    }
    const fold = await store.foldContingentCarrying(combinationId);
    const runs = await store.listContingentRemeasurementRuns(combinationId);
    return {
      combinationId,
      code: combination.code,
      acquisitionDate: combination.acquisitionDate,
      status: combination.status,
      contingentClass: combination.contingentClass!,
      currencyCode: combination.currencyCode,
      acquisitionDateFv: fold.acquisitionDateFv,
      contingentEvidence: combination.contingentEvidence,
      requiresVerification: combination.approvedAt === null,
      currentCarrying: fold.currentCarrying,
      runCount: fold.runCount,
      runs,
    };
  }

  /**
   * **THE REMEASUREMENT ACT** — the liability-class instrument remeasured
   * to its new fair value with the movement through P&L: ONE journal per
   * run through the STANDING engine (the D-04 monopoly; the source key
   `contingent_consideration:{id}:remeasure_{seq}`, INV-013 single-use per
   * run), the carrying fold the run's own starting point (the
   * acquisition-date FV + Σ the prior posted movements), and the typed
   * refusals with ZERO residue: **THE IFRS 3.32 LAW** (the equity class
   * NEVER remeasured), the absent instrument, the D-05 evidence law, the
   * input floors, the base-currency law, and the no-op arm.
   */
  async remeasure(
    combinationId: string,
    input: RemeasureContingentInput,
    actorId: string | null,
  ): Promise<RemeasureContingentResult> {
    const combination = await store.findCombinationById(combinationId);
    if (combination === undefined) {
      throw new CombinationNotFoundError(combinationId);
    }
    // THE INITIAL-RECOGNITION PRECONDITION: the remeasurement adjusts the
    // POSTED G-85 acquisition entry's contingent leg — a combination that
    // has not posted carries no contingent liability in the books yet.
    if (combination.status !== "COMPLETED") {
      throw new CombinationStatusInvalidError(
        combination.status,
        "COMPLETED (the contingent-consideration remeasurement — the acquisition entry posts first)",
      );
    }
    // THE ABSENT INSTRUMENT — a zero acquisition-date fair value carries
    // no instrument at all (the 0260 §1 shape law holds the pair NULL).
    if (new Decimal(combination.contingentConsiderationFv).isZero()) {
      throw new ContingentConsiderationAbsentError(combination.code);
    }
    // **THE IFRS 3.32 LAW** — the equity class NEVER remeasured after
    // acquisition (the acquisition-date classification is final; its
    // settlement stays in equity): the typed refusal with ZERO residue —
    // no journal, no run, the carrying fold untouched. The law fires
    // BEFORE the input floors: an equity-class instrument refuses even a
    // malformed remeasurement attempt.
    if (combination.contingentClass === "EQUITY") {
      throw new ContingentConsiderationEquityClassError({
        combinationId,
        code: combination.code,
      });
    }
    // THE INPUT FLOORS (the canonical amount + the ISO measurement date
    // + the D-05 evidence citation).
    const newFairValue = contingentAmountFloor(input.newFairValue);
    const measurementDate = contingentDateFloor(input.measurementDate);
    const evidence = contingentEvidenceFloor(input.evidence, combinationId);
    // THE BASE-CURRENCY LAW (the grants-wave class): the remeasurement
    // journal posts at the tenant's base — never a guessed rate.
    const baseCurrency = await ownTenantBaseCurrency();
    if (combination.currencyCode !== baseCurrency) {
      throw new CombinationCurrencyUnsupportedError(combination.currencyCode, baseCurrency);
    }
    // THE CARRYING FOLD — the acquisition-date FV + Σ the posted
    // remeasurement movements (the SQL's own fold over the engine's OWN
    // journals — never a second derivation).
    const fold = await store.foldContingentCarrying(combinationId);
    const computation = computeContingentRemeasurement({
      currentCarrying: fold.currentCarrying,
      newFairValue,
    });
    // THE NO-OP REFUSAL (the EclRunNoOpError class): a new fair value
    // equal to the current carrying is the typed refusal — a zero
    // journal never posts.
    if (computation.direction === "UNCHANGED") {
      throw new ContingentConsiderationNoOpError(
        combination.code,
        computation.currentCarrying,
      );
    }
    // THE RUN'S OWN SEQUENCE — the grants release_{seq} ladder: the next
    // seq = the standing runs + 1; a concurrent double-run falls to the
    // INV-013 unique index as the final belt (zero residue on the
    // loser).
    const seq = fold.runCount + 1;
    const spec: JournalSpec = {
      source: {
        docType: CONTINGENT_REMEASURE_SOURCE_TYPE,
        docId: combinationId,
        operation: contingentRemeasureOperation(seq),
      },
      entryDate: measurementDate,
      reference: combination.code,
      description: {
        en: `Contingent consideration remeasurement — ${combination.code} (the liability-class fair value ${computation.previousCarrying} → ${computation.newFairValue}; the remeasurement ${computation.pnlEffect === "LOSS" ? "loss" : "gain"} ${new Decimal(computation.delta).abs().toFixed(4)} through profit or loss; the cited evidence: ${evidence})`.slice(
          0,
          2_000,
        ),
        ar: `إعادة قياس البدل المشروط — ${combination.code} (القيمة العادلة الجديدة ${computation.newFairValue} عبر الأرباح والخسائر)`,
      },
      currency: baseCurrency,
      lines: buildRemeasurementJournalLines(combination, computation),
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    await this.audit.record({
      action: "ifrs.contingent_consideration_remeasured",
      entityType: "business_combination",
      entityId: combinationId,
      actorId: actorId ?? undefined,
      before: {
        code: combination.code,
        status: combination.status,
        version: combination.version,
        carrying: computation.previousCarrying,
      },
      after: {
        code: combination.code,
        seq,
        contingentClass: combination.contingentClass,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        previousCarrying: computation.previousCarrying,
        newFairValue: computation.newFairValue,
        delta: computation.delta,
        pnlEffect: computation.pnlEffect,
        currentCarrying: computation.currentCarrying,
        evidence,
      },
    });
    return {
      combination,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      seq,
      computation,
    };
  }
}
