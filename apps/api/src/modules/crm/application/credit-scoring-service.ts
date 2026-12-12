import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/credit-score.store";
import * as crmStore from "../infrastructure/crm.store";
import { TaskService } from "./task-service";
import { DunningService } from "../../sales/application/dunning";
import { CreditScoreInputInvalidError, CreditScoreNotFoundError } from "../domain/crm-errors";

/**
 * The credit-scoring engine (PHASE-060 W-187 — T-14, D-15): the automated
 * score register that COMPLEMENTS — never duplicates — the 039 dunning
 * ladder (the law in one line: the dunning engine COLLECTS, the credit
 * engine SCORES + schedules reviews).
 *
 * THE FACTORS (D-15's own letter — the 0–100 score derives from three
 * documented factors, the weights the SALES_AND_CRM §10 canon records):
 *
 * - **payment behavior (40)** — the on-time share of the invoiced value:
 *   Σ settled-on-or-before-due ÷ Σ invoiced over the partner's POSTED
 *   CREDIT invoices in the trailing 365-day lookback window; a partner
 *   with no invoice history carries NO witness — the factor renders null
 *   and the score renormalizes over the present factors (never a silent
 *   zero that would punish a new customer);
 * - **exposure (30)** — the open AR balance vs the partner's credit
 *   limit: 30 × clamp01(1 − openAr ÷ limit); a partner with NO limit set
 *   renders the factor null (renormalized — never a silent full mark);
 * - **aging (30)** — the open items aged past 30 days: 30 ×
 *   clamp01(1 − aged30plus ÷ openAr); a partner with no open items
 *   carries no aged share — the full 30 lands (nothing owed, nothing
 *   aged — the honest best case, never renormalized away).
 *
 * THE CLASS BANDS (mapped to the 0057 creditScoreClass columns the BR-001
 * credit check already enforces): **A ≥ 85 · B ≥ 70 · C ≥ 50 · D < 50.**
 *
 * THE TRIGGERS (the automated review laws the BUSINESS_RULES BR-001 row
 * records — any ONE fires): exposure ≥ 90% of the limit · any open item
 * aged past 60 days (the 61-90 or 90+ buckets carry balance) · an on-time
 * share < 60% (when history exists) · the derived class lands at D. A
 * firing trigger creates ONE review task through the crm_tasks substrate
 * (TaskService — never a second task table) with the dedupe law: while an
 * OPEN credit-review task stands on the partner, a later compute never
 * mints a second one; the score row carries the created task's id.
 *
 * THE CLASS FLIP (never a second write path): when the derived class
 * DIFFERS from the partner's current creditScoreClass, the flip rides the
 * 039 service's OWN review path (DunningService.recordReview — its
 * validation, its audit event sales.credit_review_recorded, its
 * blocked-class notification); the engine never touches the partners row
 * directly. A derived class EQUAL to the standing one flips nothing (no
 * review event — the score row itself is the record).
 */

/** The lookback window (days) — the documented payment-behavior horizon. */
export const CREDIT_LOOKBACK_DAYS = 365;
/** The trigger thresholds (the BUSINESS_RULES BR-001 extension's own
 * numbers — the canon row and this derivation never drift apart). */
export const CREDIT_TRIGGER_EXPOSURE_RATIO = 0.9;
export const CREDIT_TRIGGER_ON_TIME_RATIO = 0.6;
export const CREDIT_TRIGGER_AGED_DAYS = 60;
/** The review task's due-date horizon (days from the compute). */
export const CREDIT_REVIEW_DUE_DAYS = 7;

export interface CreditFactorBundle {
  onTimeRatio: number | null;
  invoiced: string;
  settled: string;
  settledOnTime: string;
  openArBase: string;
  creditLimitBase: string | null;
  exposureRatio: number | null;
  aging: { current: string; d1_30: string; d31_60: string; d61_90: string; over90: string };
}

export interface CreditDerivation {
  score: number;
  scoreClass: "A" | "B" | "C" | "D";
  factors: CreditFactorBundle & { weights: Record<string, unknown>; triggers: string[] };
}

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Half-up at 2dp through Decimal (ADR-0009 — JS float rounding is
 * forbidden; the shares are the derivation's own recorded shape). */
function dec2(value: number): number {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * THE PURE DERIVATION (the preview-parity law's own shape — the unit spec
 * pins every arm; the service never recomputes anywhere else): the
 * weighted renormalizing fold over the PRESENT factors + the class bands
 * + the trigger evaluation. The arithmetic rides Decimal end-to-end
 * (ADR-0009): the shares record at 2dp half-up, the fold renormalizes
 * over the PRESENT weights and lands the INTEGER 0–100 score (the 0205
 * register's own column) half-up at 0dp. Exported for the unit suite.
 */
export function deriveCreditScore(
  bundle: CreditFactorBundle,
): CreditDerivation {
  // The aged-past-30 share of the open AR (0 when nothing is owed).
  const openAr = Number(bundle.openArBase);
  const aged30plus = Number(bundle.aging.d31_60) + Number(bundle.aging.d61_90) + Number(bundle.aging.over90);
  const agedShare = openAr > 0 ? clamp01(aged30plus / openAr) : 0;

  // The recorded shares — 2dp half-up (the fold and the record never
  // disagree; the spec pins the exact decimals).
  const onTimeRatio = bundle.onTimeRatio === null ? null : dec2(bundle.onTimeRatio);
  const exposureRatio = bundle.exposureRatio === null ? null : dec2(bundle.exposureRatio);

  type Present = { weight: number; points: Decimal };
  const present: Present[] = [];
  if (onTimeRatio !== null) {
    present.push({ weight: 40, points: new Decimal(40).times(clamp01(onTimeRatio)) });
  }
  if (exposureRatio !== null) {
    present.push({ weight: 30, points: new Decimal(30).times(new Decimal(1).minus(clamp01(exposureRatio))) });
  }
  // The aging factor is ALWAYS present (nothing owed → nothing aged → the
  // full 30 — the honest best case).
  present.push({ weight: 30, points: new Decimal(30).times(new Decimal(1).minus(agedShare)) });

  const weightSum = present.reduce((sum, arm) => sum + arm.weight, 0);
  const rawScore = present.reduce((sum, arm) => sum.plus(arm.points), new Decimal(0));
  // Renormalize over the PRESENT weights (absent factors never punish);
  // the integer score — half-up at 0dp (the register's own column).
  const score =
    weightSum === 0
      ? 0
      : rawScore
          .dividedBy(weightSum)
          .times(100)
          .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
          .toNumber();
  const scoreClass: "A" | "B" | "C" | "D" =
    score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";

  const triggers: string[] = [];
  if (bundle.exposureRatio !== null && bundle.exposureRatio >= CREDIT_TRIGGER_EXPOSURE_RATIO) {
    triggers.push("EXPOSURE_AT_LIMIT");
  }
  if (Number(bundle.aging.d61_90) > 0 || Number(bundle.aging.over90) > 0) {
    triggers.push(`AGED_PAST_${CREDIT_TRIGGER_AGED_DAYS}_DAYS`);
  }
  if (bundle.onTimeRatio !== null && bundle.onTimeRatio < CREDIT_TRIGGER_ON_TIME_RATIO) {
    triggers.push("ON_TIME_BELOW_FLOOR");
  }
  if (scoreClass === "D") {
    triggers.push("CLASS_D");
  }

  return {
    score,
    scoreClass,
    factors: {
      ...bundle,
      onTimeRatio,
      exposureRatio,
      weights: {
        paymentBehavior: bundle.onTimeRatio !== null ? 40 : null,
        exposure: bundle.exposureRatio !== null ? 30 : null,
        aging: 30,
        renormalizedOver: weightSum,
      },
      triggers,
    },
  };
}

@Injectable()
export class CreditScoringService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(TaskService) private readonly tasks: TaskService,
    @Inject(DunningService) private readonly dunning: DunningService,
  ) {}

  /** The console register: the latest score per partner + the 039 profile. */
  async register(limit: number): Promise<readonly store.CreditRegisterRow[]> {
    return store.latestScores(limit);
  }

  /** The per-partner append-only history (the A7 floor applies to the
   * partner read — a foreign/unknown id is the same shape). */
  async history(partnerId: string, limit: number): Promise<readonly store.CreditScoreRow[]> {
    return store.scoreHistory(partnerId, limit);
  }

  /** The one compute act: the factor fold → the derivation → the
   * append-only score row → the trigger laws (the review task through
   * the crm_tasks substrate, deduped) → the class flip through the 039
   * review path (only on a CHANGE — never a second write path). */
  async compute(input: {
    partnerId: string;
    asOf?: string;
    actorId: string | null;
    note?: string | null;
  }): Promise<{ score: store.CreditScoreRow; derivation: CreditDerivation; reviewTaskId: string | null; classFlipped: boolean }> {
    const asOf = input.asOf ?? new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
      throw new CreditScoreInputInvalidError(`asOf must be an ISO date (YYYY-MM-DD): ${asOf}`);
    }
    if (input.note !== undefined && input.note !== null && input.note.length > 2000) {
      throw new CreditScoreInputInvalidError("note must be at most 2000 characters");
    }
    const partner = await store.partnerCreditProfile(input.partnerId);
    if (partner === undefined) {
      throw new CreditScoreNotFoundError(input.partnerId);
    }

    const behavior = await store.paymentBehavior({
      partnerId: input.partnerId,
      asOf,
      lookbackDays: CREDIT_LOOKBACK_DAYS,
    });
    // The aging fold's own total (the base-currency open AR) splits from
    // the bucket set — the bundle's aging field carries the buckets ONLY.
    const { openArBase, ...agingBuckets } = await store.arAgingAsOf({
      partnerId: input.partnerId,
      asOf,
    });

    // The on-time ratio: no invoiced value in the window → NO witness.
    const invoiced = Number(behavior.invoiced);
    const onTimeRatio = invoiced > 0 ? Number(behavior.settledOnTime) / invoiced : null;
    // The exposure ratio: no limit set → NO exposure witness.
    const openAr = Number(openArBase);
    const limit = partner.creditLimit === null ? null : Number(partner.creditLimit);
    const exposureRatio = limit === null || limit <= 0 ? null : clamp01(openAr / limit);

    const derivation = deriveCreditScore({
      onTimeRatio,
      invoiced: behavior.invoiced,
      settled: behavior.settled,
      settledOnTime: behavior.settledOnTime,
      openArBase,
      creditLimitBase: partner.creditLimit,
      exposureRatio,
      aging: agingBuckets,
    });

    // The append-only register row (the LEDGER-FREE record).
    const scoreRow = await store.insertScore({
      partnerId: input.partnerId,
      score: derivation.score,
      scoreClass: derivation.scoreClass,
      factors: derivation.factors,
      computedBy: input.actorId,
      note: input.note ?? null,
      noteAr: null,
    });
    await this.audit.record({
      action: "sales.credit_score_computed",
      entityType: "partner",
      entityId: input.partnerId,
      actorId: input.actorId ?? undefined,
      after: {
        scoreId: scoreRow.id,
        score: derivation.score,
        scoreClass: derivation.scoreClass,
        triggers: derivation.factors.triggers,
      },
    });

    // THE TRIGGER LAWS: one review task through the crm_tasks substrate,
    // deduped on the OPEN-standing probe.
    let reviewTaskId: string | null = null;
    if (derivation.factors.triggers.length > 0) {
      reviewTaskId = await store.openCreditReviewTaskId(input.partnerId);
      if (reviewTaskId === null) {
        const task = await this.tasks.create({
          title: `Credit review — ${partner.code} ${partner.name}`,
          relatedType: "PARTNER",
          relatedId: input.partnerId,
          assigneeUserId: null,
          dueDate: addDaysIso(asOf, CREDIT_REVIEW_DUE_DAYS),
          remindAt: null,
          note: `Automated credit-scoring trigger (${derivation.factors.triggers.join(", ")}) — score ${derivation.score} (class ${derivation.scoreClass}); review the factors on the /partners/credit console.`,
          noteAr: `محفّز تلقائي من محرك التقييم الائتماني (${derivation.factors.triggers.join(", ")}) — النتيجة ${derivation.score} (الفئة ${derivation.scoreClass})؛ راجع العوامل في وحدة التقييم الائتماني.`,
          actorId: input.actorId,
        });
        reviewTaskId = task.id;
        await store.stampReviewTask(scoreRow.id, reviewTaskId);
      } else {
        // A task already stands OPEN — link the score row to it (the
        // dedupe law's own record: the newest score rides the standing
        // task, never a second one).
        await store.stampReviewTask(scoreRow.id, reviewTaskId);
      }
    }

    // THE CLASS FLIP — only on a CHANGE, always through the 039 path
    // (the review event IS the outcome history; the blocked-class
    // notification rides its own recordReview arm).
    let classFlipped = false;
    if (derivation.scoreClass !== partner.creditScoreClass) {
      await this.dunning.recordReview({
        partnerId: input.partnerId,
        scoreClass: derivation.scoreClass,
        nextReviewAt: null,
        note: `Automated credit-scoring flip to class ${derivation.scoreClass} (score ${derivation.score}); factors on the /partners/credit console.`,
        actorId: null,
      });
      classFlipped = true;
    }

    const after = await store.findScoreById(scoreRow.id);
    return { score: after ?? scoreRow, derivation, reviewTaskId, classFlipped };
  }

  /** The per-tenant sweep: every CUSTOMER with posted-credit invoice
   * activity gets its score recomputed (bounded — the standing job law);
   * per-partner failures never abort the pass (the sweep is idempotent —
   * the task dedupe + the flip-only-on-change are the nets). */
  async sweep(input: { asOf?: string; limit?: number; actorId?: string | null } = {}): Promise<{
    asOf: string;
    scanned: number;
    scored: number;
    triggers: number;
    flips: number;
  }> {
    const asOf = input.asOf ?? new Date().toISOString().slice(0, 10);
    const limit = input.limit ?? 200;
    const actorId = input.actorId ?? null;
    const workset = await store.customersWithCreditActivity(limit);
    let scored = 0;
    let triggers = 0;
    let flips = 0;
    for (const partnerId of workset) {
      try {
        const outcome = await this.compute({ partnerId, asOf, actorId });
        scored += 1;
        if (outcome.reviewTaskId !== null && outcome.derivation.factors.triggers.length > 0) {
          triggers += 1;
        }
        if (outcome.classFlipped) flips += 1;
      } catch {
        // One partner's refusal never aborts the pass (the dunning
        // sweep's own discipline).
      }
    }
    return { asOf, scanned: workset.length, scored, triggers, flips };
  }

  /** The idle-task-count probe the console renders (the standing OPEN
   * review tasks) — the substrate's own read. */
  async openReviewTasks(partnerId: string | null): Promise<readonly crmStore.TaskRow[]> {
    return crmStore.listTasks({
      status: "OPEN",
      relatedType: "PARTNER",
      relatedId: partnerId ?? undefined,
      limit: 50,
    });
  }
}

/** Whole-UTC day arithmetic (the aging idiom's own shape). */
function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
