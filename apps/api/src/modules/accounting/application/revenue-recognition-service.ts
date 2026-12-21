import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { findContractExists } from "../../sales/infrastructure/sales.store";
import { purposeNotMapped } from "../domain/posting-engine/posting-errors";
import { findActivePurpose } from "../infrastructure/accounting.store";
import {
  allocationAmountFloor,
  equalsExact,
  requireGridComplete,
  splitByShares,
  sumExact,
  type AllocationLineInput,
} from "../domain/allocation/allocation-grid";
import {
  ProgressCertificateMismatchError,
  RecognitionContractNotFoundError,
  ScheduleGridIncompleteError,
  ScheduleInputInvalidError,
} from "../domain/allocation/allocation-errors";
import * as store from "../infrastructure/allocation.store";
import { AllocationScheduleService } from "./allocation-schedule-service";

/**
 * PHASE-068 (W-322 — T-04, CR-44) · **THE REVENUE-RECOGNITION SERVICE —
 * THE IFRS-15 FIVE-STEP OPERATIONAL LAYER over the standing
 * allocation-schedule engine** (the master plan's W-322 row: «the
 * performance-obligation model + the recognition schedules [over time /
 * milestones / deliverables] + the IFRS-15 five-step alignment hooks [the
 * operational layer]»). THE MODEL BINDS OVER THE 0267 REGISTERS — no new
 * table, no second authoring path, no second posting path:
 *
 * **STEP 1 — THE CONTRACT** = the schedule register's source-document
 * link (`SERVICE_CONTRACT` → the service-contract id; the authoring
 * floors the contract REAL through the sales-store probe — an
 * unknown/foreign contract is the 404-shaped typed refusal, A7 parity).
 * **STEP 2 — THE PERFORMANCE OBLIGATIONS** = the schedule's own grid
 * lines with their labels (the `allocation_schedule_lines` bilingual
 * label columns): BY_MILESTONES / BY_DELIVERABLES carry ONE
 * obligation-labeled line per obligation (each due in its own monthly
 * period — the partial unique's own law); the over-time rule
 * (RATABLY_OVER_PERIODS) carries THE WINDOW ITSELF as the single
 * over-time obligation (the monthly grid rows are its satisfaction
 * slices, never obligations — the authoring refuses obligation labels
 * on this rule: one over-time obligation per schedule, sibling
 * obligations author sibling schedules).
 * **STEP 3 — THE TRANSACTION PRICE** = the register's amount.
 * **STEP 4 — THE ALLOCATION** = the obligation line weights: the price
 * is allocated across the obligations as price × weight ÷ Σweights per
 * obligation (the standing `splitByShares` residue law — the LAST
 * obligation absorbs the rounding residue), and **THE COMPLETENESS
 * LAW** holds by construction AND by the explicit five-step fold: Σ the
 * allocated slices = the transaction price EXACTLY (the typed
 * SCHEDULE_GRID_INCOMPLETE refusal otherwise — never a partial
 * allocation, never a silent remainder).
 * **STEP 5 — THE RECOGNITION** = the standing period-run's postings
 * (BR-117 exactly-once per (schedule, period)): each due slice posts
 * through the standing PostingService — **DR the register's debit
 * account (the contract-asset / unearned clearing position — the
 * account the tenant clears as the obligations satisfy; the house chart
 * carries no CONTRACT_ASSET purpose [the 0269 `contract_balances`
 * register is the IFRS-15 DERIVED disclosure plane, W-328 — never a GL
 * purpose], so the caller binds the position account) / CR the revenue
 * account (explicit, or the purpose-resolved SERVICE_REVENUE default —
 * the service-contract family's own revenue line)**. This service
 * COMPUTES AND NEVER POSTS (D-04 — the W-320 PeriodRunService is the
 * recognition entry's only posting path, re-used never re-implemented).
 *
 * **THE D-15 048 INTERFACE CONTRACT (parallel-safe, never a blocker)**:
 * the PHASE-048 progress certificates (the output-method measurements)
 * feed the recognition through the exported
 * `RecognitionProgressCertificate` interface when their fixtures exist.
 * The recognition HONORS the certificate interface —
 * `reconcileProgressCertificate` reconciles the certificate's measured
 * progress against the schedule's own recognized-to-date (Σ the posted
 * slices through the certificate's period): a tie renders the
 * reconciled view, a disagreement is the typed
 * PROGRESS_CERTIFICATE_MISMATCH refusal naming BOTH figures (L2-15's
 * output-method consistency — the auditor reconciles; the recognition
 * NEVER auto-adjusts itself; without a certificate the schedule's own
 * ratably/weighted grid stands, the operational default).
 *
 * THE AMENDMENTS ride the standing W-320 future-only law (BR-118/D-05)
 * verbatim — nothing here re-implements them: a posted slice is an
 * untouchable fact; the unposted tail alone re-grids.
 *
 * THE BASE-CURRENCY LAW (the W-321 authoring precedent): the
 * recognition slices post at the tenant's base currency — a
 * foreign-currency transaction price refuses typed at authoring, never
 * an unrecognizable schedule stranded on the register.
 */
@Injectable()
export class RevenueRecognitionService {
  constructor(
    @Inject(AllocationScheduleService)
    private readonly schedules: AllocationScheduleService,
  ) {}

  /**
   * **THE FIVE-STEP AUTHORING ACT** — one REVENUE_RECOGNITION schedule
   * per act, authored through the STANDING
   * `AllocationScheduleService.create` (the register's own floors + the
   * grid generation + the completeness law all re-run — never a second
   * authoring path): kind REVENUE_RECOGNITION, source link
   * SERVICE_CONTRACT → the contract, amount = the transaction price,
   * the obligations as the grid's explicit lines (the weighted rules),
   * and THE POSTING ACCOUNT PAIR = the contract position → the revenue
   * account (the step-5 recognition entry's own routing, D-04).
   */
  async author(
    actorId: string | null,
    input: {
      code: string;
      name: string;
      nameAr?: string | null;
      description: string;
      /** STEP 1 — the source service contract. */
      contractId: string;
      /** The recognition pattern: over time (ratable) / milestones / deliverables. */
      rule: string;
      /** STEP 3 — the transaction price (the register's amount). */
      transactionPrice: string;
      /** STEP 2 (+ STEP 4) — the performance obligations (labels + the
       * allocation weights + the due dates; the weighted rules only). */
      obligations: readonly RevenueRecognitionObligationInput[];
      startDate: string;
      endDate: string;
      currencyCode: string;
      /** THE STEP-5 DR SIDE — the contract-asset / unearned clearing
       * position account (the house chart carries no CONTRACT_ASSET
       * purpose; the caller binds the position account). */
      contractAssetAccountId: string;
      /** The CR side — an explicit revenue account wins over the purpose. */
      revenueAccountId?: string;
      /** The CR-side purpose when no explicit account (the SERVICE_REVENUE default). */
      revenuePurpose?: string;
    },
  ): Promise<AuthoredRecognition> {
    // THE THREE-PATTERN LADDER — the recognition rule vocabulary (the
    // plan's own «over time / milestones / deliverables»): the
    // STRAIGHT_LINE_UNITS rule is the prepaid-expense amortization
    // pattern (W-323), never a recognition pattern — refused typed.
    if (!(RECOGNITION_RULES as readonly string[]).includes(input.rule)) {
      throw new ScheduleInputInvalidError(
        `the recognition rule must be one of ${RECOGNITION_RULES.join(" / ")} — received ${input.rule} (STRAIGHT_LINE_UNITS is the prepaid amortization pattern, not a recognition pattern)`,
        { rule: input.rule },
      );
    }
    const rule = input.rule as (typeof RECOGNITION_RULES)[number];

    // STEP 1 — THE CONTRACT: the source link binds to a REAL contract.
    if (!(await findContractExists(input.contractId))) {
      throw new RecognitionContractNotFoundError(input.contractId);
    }

    // STEP 2 — THE OBLIGATIONS: the over-time rule carries the WINDOW
    // as its single obligation (its monthly rows are satisfaction
    // slices, never obligations); the weighted rules carry ONE
    // obligation-labeled line per obligation.
    const lines: AllocationLineInput[] = [];
    if (rule === "RATABLY_OVER_PERIODS") {
      if (input.obligations.length > 0) {
        throw new ScheduleInputInvalidError(
          `an over-time (RATABLY_OVER_PERIODS) schedule carries the satisfaction window itself as its single performance obligation — the obligation labels ride the milestone/deliverable rules (sibling over-time obligations author sibling schedules)`,
          { obligationCount: input.obligations.length },
        );
      }
    } else {
      if (input.obligations.length === 0) {
        throw new ScheduleGridIncompleteError(
          `the ${rule} recognition requires the explicit obligation lines (label + allocation weight + due date each) — none were supplied`,
          { rule, obligationCount: 0 },
        );
      }
      for (const obligation of input.obligations) {
        // The obligation's own floors surfaced HERE (typed, ahead of the
        // standing create's identical floors — the five-step surface
        // names its step): a weightless or undated obligation cannot
        // allocate (step 4) nor satisfy (step 2).
        if (obligation.weight === undefined) {
          throw new ScheduleInputInvalidError(
            `the obligation ${obligation.label} requires its allocation weight (step 4 — the relative standalone-selling-price share)`,
          );
        }
        if (new Decimal(obligation.weight).lessThanOrEqualTo(0)) {
          throw new ScheduleInputInvalidError(
            `the obligation ${obligation.label} weight must be > 0 — received ${obligation.weight}`,
          );
        }
        if (obligation.dueDate === undefined) {
          throw new ScheduleInputInvalidError(
            `the obligation ${obligation.label} requires its due date (step 2 — the calendar month it satisfies in)`,
          );
        }
        lines.push({
          label: obligation.label,
          ...(obligation.labelAr === undefined ? {} : { labelAr: obligation.labelAr }),
          weight: obligation.weight,
          dueDate: obligation.dueDate,
        });
      }
    }

    // STEP 3 — THE TRANSACTION PRICE (the register's own money floor).
    allocationAmountFloor(input.transactionPrice, "transactionPrice");

    // STEP 4 — THE ALLOCATION: the price allocated across the
    // obligations as price × weight ÷ Σweights (the standing residue
    // law) — THE COMPLETENESS FOLD: Σ the allocated slices = the
    // transaction price EXACTLY (the belt to the engine's own
    // construction; the typed refusal otherwise — never a partial
    // allocation).
    const allocated =
      rule === "RATABLY_OVER_PERIODS"
        ? [] // the single over-time obligation carries the whole price.
        : splitByShares(
            input.transactionPrice,
            input.obligations.map((obligation) => obligation.weight!),
          );
    if (allocated.length > 0) {
      requireGridComplete(
        allocated.map((amount, index) => ({
          periodKey: "",
          periodStart: "",
          periodEnd: "",
          sequence: index + 1,
          amount,
          weight: null,
          units: null,
          label: null,
          labelAr: null,
        })),
        input.transactionPrice,
        `the step-4 allocation of ${input.code} across ${String(input.obligations.length)} obligations`,
      );
    }

    // THE BASE-CURRENCY LAW — the slices post at the tenant's base
    // (the engine's own release floor surfaced at authoring).
    const baseCurrency = await ownTenantBaseCurrency();
    if (input.currencyCode !== baseCurrency) {
      throw new ScheduleInputInvalidError(
        `the transaction price is in ${input.currencyCode} — the recognition slices post at the tenant's base currency ${baseCurrency} (never a guessed rate); a foreign-currency contract cannot recognize on this engine`,
        { currencyCode: input.currencyCode, baseCurrency },
      );
    }

    // THE POSTING ACCOUNT PAIR (the step-5 entry's own routing, D-04):
    // DR the contract position / CR revenue — the revenue side
    // resolves explicit-first, then the purpose fail-closed
    // (PURPOSE_NOT_MAPPED — the J-DEF convention).
    let revenueAccountId = input.revenueAccountId;
    if (revenueAccountId === undefined) {
      const purposeKey =
        input.revenuePurpose === undefined ? DEFAULT_REVENUE_PURPOSE : input.revenuePurpose;
      if (!(REVENUE_PURPOSES as readonly string[]).includes(purposeKey)) {
        throw new ScheduleInputInvalidError(
          `the revenuePurpose must be one of ${REVENUE_PURPOSES.join(" / ")} — received ${purposeKey}`,
          { revenuePurpose: purposeKey },
        );
      }
      const mapping = await findActivePurpose(purposeKey);
      if (mapping === undefined) {
        throw purposeNotMapped({ purposeKey });
      }
      revenueAccountId = mapping.accountId;
    }

    // THE SCHEDULE — through the standing authoring act (never a
    // second path: the register's floors + the grid generation + the
    // completeness law all re-run inside the standing create).
    const { schedule, lines: grid } = await this.schedules.create(actorId, {
      code: input.code,
      name: input.name,
      nameAr: input.nameAr ?? null,
      description: input.description,
      sourceDocType: "SERVICE_CONTRACT",
      sourceDocId: input.contractId,
      scheduleKind: "REVENUE_RECOGNITION",
      rule,
      amount: input.transactionPrice,
      startDate: input.startDate,
      endDate: input.endDate,
      currencyCode: input.currencyCode,
      debitAccountId: input.contractAssetAccountId,
      creditAccountId: revenueAccountId,
      lines,
    });

    return {
      schedule,
      lines: grid,
      obligations:
        rule === "RATABLY_OVER_PERIODS"
          ? [
              {
                label: `${input.name} — the over-time service obligation ${input.startDate}…${input.endDate}`,
                labelAr: null,
                weight: "1",
                duePeriod: null,
                allocatedAmount: schedule.amount,
              },
            ]
          : grid.map((line, index) => ({
              label: line.label ?? input.obligations[index]?.label ?? "",
              labelAr: line.labelAr,
              weight: line.weight,
              duePeriod: line.periodKey,
              allocatedAmount: line.amount ?? "0",
            })),
    };
  }

  /**
   * **THE FIVE-STEP READ** — the IFRS-15 alignment view over an
   * authored recognition schedule: the contract (the source link) · the
   * obligations (the labeled/weighted grid lines; the over-time window
   * itself on the ratably rule) · the transaction price (the amount) ·
   * the allocation (Σ the obligation slices = the price EXACTLY — the
   * tie re-proven at the read, the typed integrity refusal otherwise) ·
   * the recognition (the posted-vs-pending fold + the D-15 048
   * certificate reconciliation when a fixture feeds it). The optional
   * certificate carries the 048 measurement (its period + its measured
   * progress) — parallel-safe: absent, the schedule's own grid stands.
   */
  async fiveStep(
    id: string,
    certificate?: { periodKey: string; measuredProgress: string },
  ): Promise<RecognitionFiveStepView> {
    const { schedule, lines } = await this.schedules.get(id);
    if (schedule.scheduleKind !== "REVENUE_RECOGNITION") {
      throw new ScheduleInputInvalidError(
        `the five-step view is the REVENUE_RECOGNITION surface — schedule ${schedule.code} is ${schedule.scheduleKind} (the standing board reads every kind)`,
        { scheduleId: id, scheduleKind: schedule.scheduleKind },
      );
    }
    // STEP 4's tie re-proven at the read (the W-320 completeness law —
    // an anomaly is the typed integrity refusal, never a fabricated
    // five-step view).
    requireGridComplete(
      lines.map((line) => ({
        periodKey: line.periodKey,
        periodStart: line.periodStart,
        periodEnd: line.periodEnd,
        sequence: line.sequence,
        amount: line.amount ?? "0",
        weight: line.weight,
        units: line.units,
        label: line.label,
        labelAr: line.labelAr,
      })),
      schedule.amount,
      `the live recognition grid of ${schedule.code} at the five-step read`,
    );

    const posted = lines.filter((line) => line.status !== "PENDING");
    const pending = lines
      .filter((line) => line.status === "PENDING")
      .sort((a, b) => a.periodKey.localeCompare(b.periodKey));
    const recognizedToDate = sumExact(posted.map((line) => line.amount ?? "0"));

    let reconciled: null | {
      periodKey: string;
      measuredProgress: string;
      impliedRecognized: string;
      recognizedToDate: string;
    } = null;
    if (certificate !== undefined) {
      const tie = reconcileProgressCertificate({
        certificate: {
          contractId: schedule.sourceDocId,
          obligationScheduleId: schedule.id,
          periodKey: certificate.periodKey,
          measuredProgress: certificate.measuredProgress,
        },
        schedule: { id: schedule.id, sourceDocId: schedule.sourceDocId, amount: schedule.amount },
        lines,
      });
      reconciled = {
        periodKey: tie.periodKey,
        measuredProgress: tie.measuredProgress,
        impliedRecognized: tie.impliedRecognized,
        recognizedToDate: tie.recognizedToDate,
      };
    }

    return {
      schedule,
      contract: { sourceDocType: schedule.sourceDocType, contractId: schedule.sourceDocId },
      obligations:
        schedule.rule === "RATABLY_OVER_PERIODS"
          ? [
              {
                label: `${schedule.name} — the over-time service obligation ${schedule.startDate}…${schedule.endDate}`,
                labelAr: schedule.nameAr,
                weight: "1",
                periodKey: null,
                allocatedAmount: schedule.amount,
                status: null,
              },
            ]
          : lines.map((line) => ({
              label: line.label ?? "",
              labelAr: line.labelAr,
              weight: line.weight,
              periodKey: line.periodKey,
              allocatedAmount: line.amount ?? "0",
              status: line.status,
            })),
      transactionPrice: schedule.amount,
      allocation: {
        obligationsCount:
          schedule.rule === "RATABLY_OVER_PERIODS" ? 1 : lines.length,
        totalAllocated: sumExact(lines.map((line) => line.amount ?? "0")),
        ties: true,
      },
      recognition: {
        rule: schedule.rule,
        recognizedToDate,
        remaining: sumExact(pending.map((line) => line.amount ?? "0")),
        postedCount: posted.length,
        pendingCount: pending.length,
        postedThrough: schedule.postedThrough,
        nextPeriodKey: pending[0]?.periodKey ?? null,
        progressCertificate: reconciled,
      },
    };
  }

  /**
   * **THE RECOGNITION BOARD** — the REVENUE_RECOGNITION register rows
   * (the status + contract filters riding the register's own
   * vocabulary) + the per-schedule step-5 fold (the recognized-to-date
   * vs the remaining, the tie re-proven per row through the standing
   * progress read — never a mutated column). The W-330 web board's own
   * data plane.
   */
  async board(input: {
    status?: string;
    contractId?: string;
    limit?: number;
  }): Promise<readonly RecognitionBoardRow[]> {
    const rows = await this.schedules.list({
      scheduleKind: "REVENUE_RECOGNITION",
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(input.contractId === undefined ? {} : { sourceDocId: input.contractId }),
      ...(input.limit === undefined ? {} : { limit: input.limit }),
    });
    const board: RecognitionBoardRow[] = [];
    for (const row of rows) {
      const progress = await this.schedules.progress(row.id);
      board.push({
        schedule: row,
        obligationsCount:
          row.rule === "RATABLY_OVER_PERIODS" ? 1 : progress.postedCount + progress.pendingCount,
        recognizedToDate: progress.postedTotal,
        remaining: progress.pendingTotal,
        postedThrough: row.postedThrough,
      });
    }
    return board;
  }
}

// -- the exported five-step vocabulary ---------------------------------------

/** The three recognition patterns (the plan's own «over time /
 * milestones / deliverables» ladder — STRAIGHT_LINE_UNITS is the
 * prepaid amortization pattern [W-323], refused on this surface). */
export const RECOGNITION_RULES = ["RATABLY_OVER_PERIODS", "BY_MILESTONES", "BY_DELIVERABLES"] as const;

/** The CR-side purpose vocabulary (the service-contract family's own
 * revenue line is the default). */
export const REVENUE_PURPOSES = ["SERVICE_REVENUE", "SALES_REVENUE"] as const;
export const DEFAULT_REVENUE_PURPOSE = "SERVICE_REVENUE";

/** STEP 2 (+ STEP 4) — one performance obligation on the authoring
 * wire: the bilingual label, the allocation weight (the relative
 * standalone-selling-price share), and the due date (the calendar month
 * the obligation satisfies in — the weighted rules only). */
export interface RevenueRecognitionObligationInput {
  label: string;
  labelAr?: string | null;
  weight?: string;
  dueDate?: string;
}

/** The five-step authoring act's own return: the schedule (DRAFT) + its
 * generated grid (PENDING) + the obligations fold (step 2 + step 4 —
 * the labels, the weights, the allocated slices). */
export interface AuthoredRecognition {
  schedule: store.AllocationScheduleRow;
  lines: store.AllocationScheduleLineRow[];
  obligations: readonly {
    label: string;
    labelAr: string | null;
    weight: string | null;
    duePeriod: string | null;
    allocatedAmount: string;
  }[];
}

/** THE FIVE-STEP READ VIEW — each field its IFRS-15 step (the doc
 * comment above maps them). */
export interface RecognitionFiveStepView {
  schedule: store.AllocationScheduleRow;
  /** STEP 1 — the contract (the source-document link). */
  contract: { sourceDocType: string; contractId: string };
  /** STEP 2 — the performance obligations (the labeled/weighted grid
   * lines; the over-time window itself on the ratably rule). */
  obligations: readonly {
    label: string;
    labelAr: string | null;
    weight: string | null;
    periodKey: string | null;
    allocatedAmount: string;
    status: string | null;
  }[];
  /** STEP 3 — the transaction price (the register's amount). */
  transactionPrice: string;
  /** STEP 4 — the allocation fold (Σ the obligation slices = the price
   * EXACTLY — the tie re-proven at the read). */
  allocation: { obligationsCount: number; totalAllocated: string; ties: boolean };
  /** STEP 5 — the recognition (the posted-vs-pending fold + the D-15
   * 048 certificate reconciliation when a fixture feeds it). */
  recognition: {
    rule: string;
    recognizedToDate: string;
    remaining: string;
    postedCount: number;
    pendingCount: number;
    postedThrough: string | null;
    nextPeriodKey: string | null;
    progressCertificate: null | {
      periodKey: string;
      measuredProgress: string;
      impliedRecognized: string;
      recognizedToDate: string;
    };
  };
}

/** One board row (the register row + the step-5 fold). */
export interface RecognitionBoardRow {
  schedule: store.AllocationScheduleRow;
  obligationsCount: number;
  recognizedToDate: string;
  remaining: string;
  postedThrough: string | null;
}

// -- THE D-15 048 INTERFACE CONTRACT (parallel-safe, never a blocker) --------

/** **THE PHASE-048 PROGRESS-CERTIFICATE INPUT** — the output-method
 * measurement the 048 fixtures will feed the recognition when live
 * (L2-15's output-method consistency binds from the 048 side; this
 * interface is the documented input contract — the recognition HONORS
 * it, it never waits for it): the certificate names ITS schedule (the
 * obligation schedule) + ITS contract + the measured period + the
 * measured progress (a canonical decimal in [0, 1]). */
export interface RecognitionProgressCertificate {
  contractId: string;
  obligationScheduleId: string;
  periodKey: string;
  measuredProgress: string;
}

/**
 * **THE D-15 OUTPUT-METHOD RECONCILIATION** — the certificate's
 * measured progress must TIE the schedule's own recognized-to-date
 * (Σ the posted slices through the certificate's period): the implied
 * recognition (price × measuredProgress at 4dp HALF_UP) equal to the
 * recognized-to-date EXACTLY renders the reconciled view; a
 * disagreement is the typed PROGRESS_CERTIFICATE_MISMATCH refusal
 * naming BOTH figures — the recognition NEVER auto-adjusts itself (a
 * correction is a reversal movement, never an edit). Pure: no store,
 * no posting, no write — the hook computes and refuses, nothing else.
 */
export function reconcileProgressCertificate(input: {
  certificate: RecognitionProgressCertificate;
  schedule: { id: string; sourceDocId: string; amount: string };
  lines: readonly { periodKey: string; amount: string | null; status: string }[];
}): {
  periodKey: string;
  measuredProgress: string;
  impliedRecognized: string;
  recognizedToDate: string;
} {
  const { certificate, schedule } = input;
  // THE SHAPE FLOOR — a canonical decimal in [0, 1].
  if (
    typeof certificate.measuredProgress !== "string" ||
    !/^\d{1}(\.\d{1,6})?$/.test(certificate.measuredProgress) ||
    Number(certificate.measuredProgress) < 0 ||
    Number(certificate.measuredProgress) > 1
  ) {
    throw new ProgressCertificateMismatchError(
      `the measured progress must be a canonical decimal in [0, 1] — received ${String(certificate.measuredProgress)}`,
      { measuredProgress: String(certificate.measuredProgress) },
    );
  }
  // THE IDENTITY FLOORS — the certificate names THIS schedule's own
  // contract + obligation schedule (the step-1/step-2 consistency).
  if (certificate.obligationScheduleId !== schedule.id) {
    throw new ProgressCertificateMismatchError(
      `the certificate's obligation schedule ${certificate.obligationScheduleId} is not this schedule ${schedule.id}`,
      { certificateScheduleId: certificate.obligationScheduleId, scheduleId: schedule.id },
    );
  }
  if (certificate.contractId !== schedule.sourceDocId) {
    throw new ProgressCertificateMismatchError(
      `the certificate's contract ${certificate.contractId} is not the schedule's contract ${schedule.sourceDocId}`,
      { certificateContractId: certificate.contractId, contractId: schedule.sourceDocId },
    );
  }
  const periodKeys = new Set(input.lines.map((line) => line.periodKey));
  if (!periodKeys.has(certificate.periodKey)) {
    throw new ProgressCertificateMismatchError(
      `the certificate's period ${certificate.periodKey} is not one of the schedule's own grid periods`,
      { periodKey: certificate.periodKey },
    );
  }
  // THE OUTPUT-METHOD CONSISTENCY (L2-15): the certificate's measured
  // progress × the transaction price must equal the recognized-to-date
  // through the certificate's period — EXACTLY (4dp, the house law).
  const recognizedToDate = sumExact(
    input.lines
      .filter((line) => line.status !== "PENDING" && line.periodKey <= certificate.periodKey)
      .map((line) => line.amount ?? "0"),
  );
  const implied = new Decimal(schedule.amount)
    .times(new Decimal(certificate.measuredProgress))
    .toDecimalPlaces(4)
    .toFixed(4);
  if (!equalsExact(recognizedToDate, implied)) {
    throw new ProgressCertificateMismatchError(
      `the certificate's measured progress ${certificate.measuredProgress} implies ${implied} recognized through ${certificate.periodKey}, but the schedule's own posted slices carry ${recognizedToDate}`,
      {
        impliedRecognized: implied,
        recognizedToDate,
        measuredProgress: certificate.measuredProgress,
        periodKey: certificate.periodKey,
      },
    );
  }
  return {
    periodKey: certificate.periodKey,
    measuredProgress: certificate.measuredProgress,
    impliedRecognized: implied,
    recognizedToDate,
  };
}
