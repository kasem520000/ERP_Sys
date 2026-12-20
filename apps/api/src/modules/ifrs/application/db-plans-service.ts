/**
 * PHASE-067 (W-307 — T-06, CR-43, L2-08/IAS 19) — THE DB-PLANS SERVICE:
 * the defined-benefit family's own application service — the plan
 * register (the benefit formula per plan) + **THE NET-DB-LIABILITY
 * COMPUTATION** + **THE READ-ONLY PAYROLL EOS RECONCILIATION** (the
 * master plan's W-307 row; the sbp W-306 register/journal precedents
 * verbatim — NO new tables, NO new migrations: the wave over the 0262
 * trio).
 *
 * THE POSTING-ENGINE MONOPOLY (D-04): every DB posting — **THE G-87
 * SERVICE+INTEREST JOURNAL** (the P&L arm) + **THE G-87 REMEASUREMENT
 * JOURNAL** (the equity-reserve arm) — rides the STANDING PostingService
 * (ADR-0006/0007 — never a second posting path, never a direct journal
 * INSERT); the source keys are INV-013-idempotent (`db_plan:{id}:run_{seq}`
 * single-use per valuation run [the grants release_{seq} house ladder] ·
 * `…:remeasure_{seq}` single-use per reserve arm [the W-305/W-306
 * remeasure ladder]).
 *
 * - `createPlan`/`activatePlan`/`closePlan`/`retirePlan` — **THE PLAN
 *   REGISTER**: the benefit formula per plan (the register computes, it
 *   never advises — the spec §2's own out-of-scope letter) + the
 *   presentation currency + the D-03 wind-down ladder (DRAFT → ACTIVE →
 *   CLOSED → RETIRED; the terminals are UPDATEs, never deletes; an
 *   ACTIVE plan CLOSES before it retires — the valuation runs compute
 *   only on the ACTIVE register).
 * - `runValuation` — **THE NET-DB-LIABILITY COMPUTINATION** (one run per
 *   call, the append-only D-03 run row): the plan's ACTIVE assumption
 *   version consumed READ-ONLY (the versioned register's authoring act
 *   lands at the W-308 writer — the honest seam; the consumed version
 *   frozen into the run's assumptions_snapshot at run time) + the
 *   actuary's D-05-sourced figures (the service cost + the measured
 *   closing DBO, every run citing its valuation report) + the opening
 *   net-DB-liability from the ENGINE'S OWN JOURNALS (never a second
 *   derivation) → **THE IAS 19 SPLIT LAW**: the service cost + the net
 *   interest → P&L (ONE journal per run — DR the purpose-mapped
 *   DB_SERVICE_EXPENSE + DB_NET_INTEREST_EXPENSE / CR DB_LIABILITY) ·
 *   the remeasurement (the balancing actuarial gain/loss) → **THE
 *   EQUITY RESERVE, NEVER P&L** (the OCI-style reserve account — the
 *   remeasurement journal debits/credits the purpose-mapped
 *   DB_REMEASUREMENT_RESERVE). A zero-movement run is the typed no-op
 *   refusal (a zero journal never posts).
 * - `planPosition` — **THE POSITION VIEW + THE READ-ONLY RECONCILIATION**
 *   (D-16 — the feed, never a duplication): the net-DB-liability fold
 *   over the ENGINE'S OWN JOURNALS (the liability carrying + the
 *   recognized service/interest totals + the reserve carrying) + the
 *   029/046 payroll EOS feed's own totals (the eosb_calculations
 *   register's latest row per employee — the read-only probe, never a
 *   write, never a second EOS register) + the reconciliation delta the
 *   auditor explains — the honest two-sided view, never a forced
 *   equality.
 *
 * PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19) — **THE ±SENSITIVITY
 * WRITE JOINS THE RUN ACT** (this wave owns it): the valuation run's
 * input gains the OPTIONAL actuary's ±shift block (every shift carrying
 * the MEASURED closing DBO under the shifted assumption — the D-05
 * sourced figure); the run act computes the disclosure through the
 * W-308-owned pure fold `computeActuarialSensitivity` — **reusing THE
 * W-307 COMPUTATION SURFACE ITSELF** (`computeDbPlanRun`, injected as
 * the recompute seam — consumed READ-ONLY the way the position view
 * consumes the payroll feed, never re-implemented) — and persists it
 * with the run row at the fact's own birth (the append-only ledger is
 * INSERT + SELECT only: the disclosure is written exactly once, never
 * edited afterwards; a run without the block keeps the honest `[]`).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  DbPlanAssumptionsMissingError,
  DbPlanCodeConflictError,
  DbPlanCodeInvalidError,
  DbPlanCurrencyInvalidError,
  DbPlanCurrencyUnsupportedError,
  DbPlanInputInvalidError,
  DbPlanNotFoundError,
  DbPlanStatusInvalidError,
  DbRunCodeConflictError,
  DbRunCodeInvalidError,
  DbRunEvidenceRequiredError,
  DbRunInputInvalidError,
  DbRunNoOpError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/db-plans.store";
import {
  computeActuarialSensitivity,
  type ActuarialSensitivityDisclosure,
  type ActuarialSensitivityInput,
} from "./actuarial-service";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The registers' code shape floor (0262 §1/§3's varchar(40) + the uq
 * pairs' own tenant-unique reading — the RelatedPartyCodeShape class). */
export const DB_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The posting source's own docType (the INV-013 key component — the
 * 0011 ck_journal_entries_source_shape band ^[a-z_]{2,40}$ honors it). */
export const DB_SOURCE_TYPE = "db_plan";

/** **THE G-87 P&L LADDER** — one single-use `run_{seq}` operation per
 * valuation run (the grants release_{seq} house pattern). */
export const DB_RUN_OPERATION_PREFIX = "run_";

/** **THE G-87 RESERVE LADDER** — one single-use `remeasure_{seq}`
 * operation per remeasurement arm (the W-305/W-306 remeasure ladder). */
export const DB_REMEASURE_OPERATION_PREFIX = "remeasure_";

export function dbPlanRunOperation(seq: number): string {
  return `${DB_RUN_OPERATION_PREFIX}${String(seq)}`;
}

export function dbPlanRemeasureOperation(seq: number): string {
  return `${DB_REMEASURE_OPERATION_PREFIX}${String(seq)}`;
}

/** **THE G-87 PURPOSE SET** — the DB-plan journals' own accounting
 * classes (the tenant's own mapping surface; fail-closed
 * PURPOSE_NOT_MAPPED until the tenant maps it — the CHART_OF_ACCOUNTS §2
 * law, the G-85/G-86 purpose-set precedent): the P&L service-cost leg ·
 * the P&L net-interest leg · the balance-sheet net-DB-liability leg ·
 * **THE OCI-STYLE EQUITY RESERVE** (the actuarial remeasurements land
 * here, NEVER in P&L — the IAS 19 law). */
export const G87_PURPOSES = {
  dbServiceExpense: "DB_SERVICE_EXPENSE",
  dbNetInterestExpense: "DB_NET_INTEREST_EXPENSE",
  dbLiability: "DB_LIABILITY",
  dbRemeasurementReserve: "DB_REMEASUREMENT_RESERVE",
} as const;

/** The canonical money shape (nonnegative, at most four decimals — 0262
 * §3's numeric(19,4), never a JS float). */
const AMOUNT_SHAPE = /^\d{1,15}(?:\.\d{1,4})?$/;

/** The canonical rate shape (nonnegative, at most six decimals — 0262
 * §2's numeric(9,6)). */
const RATE_SHAPE = /^\d{1,6}(?:\.\d{1,6})?$/;

/** The presentation currency's shape floor (0262 §1's varchar(3) — a
 * 3-letter ISO code). */
const CURRENCY_SHAPE = /^[A-Z]{3}$/;

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip proof, never a guessed parse; the combination-service
 * floor's own law). */
const ISO_DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

function dbIsoDateFloor(value: string, field: string): string {
  const trimmed = value.trim();
  if (!ISO_DATE_SHAPE.test(trimmed)) {
    throw new DbRunInputInvalidError(
      `the ${field} '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new DbRunInputInvalidError(
      `the ${field} '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return trimmed;
}

/** The registers' code shape floor (the plans + the runs). */
export function dbCodeFloor(code: string, kind: "plan" | "run"): string {
  const trimmed = code.trim();
  if (!DB_CODE_SHAPE.test(trimmed)) {
    throw kind === "plan"
      ? new DbPlanCodeInvalidError(code)
      : new DbRunCodeInvalidError(code);
  }
  return trimmed;
}

/** The canonical amount floor (the actuary's sourced figures — the
 * service cost + the measured closing DBO; nonnegative, at most 4dp). */
export function dbAmountFloor(amount: string, field: string): string {
  const trimmed = amount.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new DbRunInputInvalidError(
      `the ${field} '${amount}' is not a nonnegative amount with at most four decimals (numeric(19,4), never a JS float)`,
    );
  }
  return trimmed;
}

/** The consumed assumption's rate floor (the discount rate as consumed
 * from the register — nonnegative, at most 6dp; the register's own band
 * is the schema's final belt). */
export function dbRateFloor(rate: string, field: string): string {
  const trimmed = rate.trim();
  if (!RATE_SHAPE.test(trimmed)) {
    throw new DbRunInputInvalidError(
      `the ${field} '${rate}' is not a canonical decimal rate (nonnegative, at most six decimals)`,
    );
  }
  return trimmed;
}

// -- the pure net-DB-liability computation (the IAS 19 split law) ---------------

/** The valuation run's own pure computation shape (every amount a
 * canonical 4dp string — the Decimal-exact fold, never a JS float). */
export interface DbPlanRunComputation {
  /** The opening net DB liability — Σ the posted liability-leg movements
   * over the engine's OWN journals (never a second derivation). */
  openingDbLiability: string;
  /** The actuary's sourced current-period service cost (the D-05
   * input). */
  serviceCost: string;
  /** **THE ENGINE'S OWN NET INTEREST** — the discount rate × the opening
   * net DB liability (Decimal-exact at 4dp HALF_UP; the unwinding of the
   * liability's financing — P&L). */
  netInterest: string;
  /** **THE REMEASUREMENT** — the IAS 19 balancing figure: the measured
   * closing DBO − the opening − the service cost − the net interest (the
   * actuarial gain/loss — SIGNED: a positive figure is a LOSS [the
   * liability grew beyond the P&L components], a negative a GAIN). */
  remeasurement: string;
  /** The measured closing DBO (the actuary's sourced figure — the D-05
   * input; the journals carry the position to it EXACTLY). */
  closingDbO: string;
  /** The remeasurement arm's own direction (the reserve journal's
   * shape decider). */
  remeasurementDirection: "LOSS" | "GAIN" | "NONE";
  /** The P&L journal's own total (the service cost + the net interest —
   * the credit leg's amount). */
  pnlTotal: string;
}

/**
 * **THE NET-DB-LIABILITY COMPUTATION — the pure fold (IAS 19's own split
 * law)**: the net interest = the discount rate × the opening net DB
 * liability (the engine's own computation, Decimal-exact at 4dp HALF_UP);
 * the remeasurement = the measured closing DBO − the opening − the
 * service cost − the net interest (the balancing actuarial gain/loss —
 * the figure that lands in the EQUITY RESERVE, never P&L). The closing
 * invariant holds EXACTLY: opening + service + interest + remeasurement ==
 * the measured closing DBO (the journals carry the position to the actuary's
 * measured figure with zero residue).
 */
export function computeDbPlanRun(input: {
  openingDbLiability: string;
  discountRate: string;
  serviceCost: string;
  closingDbO: string;
}): DbPlanRunComputation {
  dbRateFloor(input.discountRate, "discount rate (as consumed from the assumption register)");
  const opening = new Decimal(input.openingDbLiability).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const serviceCost = new Decimal(input.serviceCost).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const closingDbO = new Decimal(input.closingDbO).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  // THE NET INTEREST — the discount rate × the opening net DB liability
  // (the pure engine computation; a 6dp rate over a 4dp base, HALF_UP at
  // 4dp — never a JS float).
  const netInterest = opening
    .times(new Decimal(input.discountRate))
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  // THE REMEASUREMENT — the IAS 19 balancing figure (the actuarial
  // gain/loss): what the measured movement leaves after the P&L
  // components explain their share.
  const remeasurement = closingDbO.minus(opening).minus(serviceCost).minus(netInterest);
  const pnlTotal = serviceCost.plus(netInterest);
  const remeasurementDirection: "LOSS" | "GAIN" | "NONE" = remeasurement.greaterThan(0)
    ? "LOSS"
    : remeasurement.lessThan(0)
      ? "GAIN"
      : "NONE";
  return {
    openingDbLiability: opening.toFixed(4),
    serviceCost: serviceCost.toFixed(4),
    netInterest: netInterest.toFixed(4),
    remeasurement: remeasurement.toFixed(4),
    closingDbO: closingDbO.toFixed(4),
    remeasurementDirection,
    pnlTotal: pnlTotal.toFixed(4),
  };
}

/**
 * **THE G-87 SERVICE+INTEREST JOURNAL LINE SHAPE** — the P&L arm's own
 * legs, Σ DR == Σ CR EXACTLY by construction: DR the purpose-mapped
 * DB_SERVICE_EXPENSE (the service cost) + DR the purpose-mapped
 * DB_NET_INTEREST_EXPENSE (the net interest) / CR the purpose-mapped
 * DB_LIABILITY (the P&L total). Zero-amount legs never post (the engine's
 * own law) — a service-only run carries its two-leg shape, an
 * interest-only run its own.
 */
export function buildDbPlanPnlLines(
  plan: { code: string },
  computation: DbPlanRunComputation,
): JournalLineSpec[] {
  const lines: JournalLineSpec[] = [];
  if (!new Decimal(computation.serviceCost).isZero()) {
    lines.push({
      purpose: G87_PURPOSES.dbServiceExpense,
      direction: "DEBIT",
      amount: computation.serviceCost,
      memo: {
        en: `Defined-benefit service cost (IAS 19) — ${plan.code}`,
        ar: `تكلفة الخدمة للمزايا المحددة — ${plan.code}`,
      },
    });
  }
  if (!new Decimal(computation.netInterest).isZero()) {
    lines.push({
      purpose: G87_PURPOSES.dbNetInterestExpense,
      direction: "DEBIT",
      amount: computation.netInterest,
      memo: {
        en: `Defined-benefit net interest (IAS 19) — ${plan.code}`,
        ar: `الفائدة الصافية للمزايا المحددة — ${plan.code}`,
      },
    });
  }
  lines.push({
    purpose: G87_PURPOSES.dbLiability,
    direction: "CREDIT",
    amount: computation.pnlTotal,
    memo: {
      en: `Net defined-benefit liability — ${plan.code}`,
      ar: `التزام المزايا المحددة الصافي — ${plan.code}`,
    },
  });
  return lines;
}

/**
 * **THE G-87 REMEASUREMENT JOURNAL LINE SHAPE** — the equity-reserve
 * arm's own two legs, Σ DR == Σ CR EXACTLY by construction (both legs the
 * SAME |remeasurement|): the LOSS arm (the liability grew beyond the P&L
 * components) DR the purpose-mapped DB_REMEASUREMENT_RESERVE / CR
 * DB_LIABILITY; the GAIN arm DR DB_LIABILITY / CR the reserve. **THE IAS
 * 19 LAW: the actuarial remeasurements land in the EQUITY RESERVE (the
 * OCI-style reserve account), NEVER in P&L** — a zero movement never
 * posts this journal at all (the service's own no-op arm).
 */
export function buildDbPlanRemeasurementLines(
  plan: { code: string },
  computation: DbPlanRunComputation,
): JournalLineSpec[] {
  const amount = new Decimal(computation.remeasurement).abs().toFixed(4);
  if (computation.remeasurementDirection === "LOSS") {
    return [
      {
        purpose: G87_PURPOSES.dbRemeasurementReserve,
        direction: "DEBIT",
        amount,
        memo: {
          en: `Defined-benefit remeasurement loss (IAS 19 — the equity reserve) — ${plan.code}`,
          ar: `خسارة إعادة قياس المزايا في الاحتياطي — ${plan.code}`,
        },
      },
      {
        purpose: G87_PURPOSES.dbLiability,
        direction: "CREDIT",
        amount,
        memo: {
          en: `Net defined-benefit liability remeasured — ${plan.code}`,
          ar: `إعادة قياس التزام المزايا المحددة — ${plan.code}`,
        },
      },
    ];
  }
  return [
    {
      purpose: G87_PURPOSES.dbLiability,
      direction: "DEBIT",
      amount,
      memo: {
        en: `Net defined-benefit liability remeasured — ${plan.code}`,
        ar: `إعادة قياس التزام المزايا المحددة — ${plan.code}`,
      },
    },
    {
      purpose: G87_PURPOSES.dbRemeasurementReserve,
      direction: "CREDIT",
      amount,
      memo: {
        en: `Defined-benefit remeasurement gain (IAS 19 — the equity reserve) — ${plan.code}`,
        ar: `ربح إعادة قياس المزايا في الاحتياطي — ${plan.code}`,
      },
    },
  ];
}

// -- the input + result shapes --------------------------------------------------

/** The plan authoring act's input (the wire carries the loose zod
 * shape; the floors here hold the real validation). */
export interface CreateDbPlanInput {
  code: string;
  name: string;
  nameAr?: string | null;
  description: string;
  benefitFormula: string;
  currencyCode: string;
}

/** The valuation run act's input. */
export interface RunDbPlanValuationInput {
  code: string;
  asOf: string;
  /** The actuary's sourced current-period service cost (the D-05 input
   * — cite the valuation report in the evidence field). */
  serviceCost: string;
  /** The actuary's measured closing defined-benefit obligation (the
   * D-05 input). */
  closingDbO: string;
  /** **THE D-05 EVIDENCE LAW** — the cited actuarial valuation report. */
  evidence: string;
  /** **THE ±SENSITIVITY DISCLOSURE (W-308's own plane)** — the OPTIONAL
   * actuary's ±shift block (every shift carrying the measured closing
   * DBO under the shifted assumption — the D-05 sourced figure); absent →
   * the honest `[]` (a run without the actuary's shifted table). */
  sensitivity?: ActuarialSensitivityInput;
}

/** The valuation run act's own result (the run + the computation + the
 * engine's journals). */
export interface DbPlanRunResult {
  plan: store.DbPlanRow;
  run: store.ActuarialRunRow;
  computation: DbPlanRunComputation;
  /** The G-87 P&L journal (the service+interest arm — present whenever
   * the P&L total > 0). */
  pnlJournalEntryId: string | null;
  pnlEntryNo: string | null;
  /** The G-87 remeasurement journal (the equity-reserve arm — present
   * whenever the remeasurement ≠ 0; the actuarial gain/loss lands in the
   * reserve, NEVER P&L). */
  remeasureJournalEntryId: string | null;
  remeasureEntryNo: string | null;
}

/** The position view (GET /api/v1/ifrs/db-plans/plans/:id/position — the
 * net-DB-liability position + the read-only payroll EOS reconciliation,
 * D-16: the feed, never a duplication). */
export interface DbPlanPositionView {
  planCode: string;
  benefitFormula: string;
  currencyCode: string;
  status: store.DbPlanStatus;
  /** The net defined-benefit liability — Σ the posted liability-leg
   * movements over the engine's OWN journals. */
  netDbLiability: string;
  /** The P&L-recognized service cost since the plan's first run (the
   * engine's OWN journals). */
  serviceRecognized: string;
  /** The P&L-recognized net interest since the plan's first run. */
  interestRecognized: string;
  /** The OCI-style remeasurement reserve carrying — Σ the posted
   * reserve-leg movements (CR − DR; the actuarial gains/losses land
   * here, never P&L). */
  remeasurementReserve: string;
  runCount: number;
  /** The latest valuation run's own trio (the append-only ledger's own
   * head). */
  latestRun: {
    code: string;
    asOf: string;
    serviceCost: string;
    netInterest: string;
    remeasurement: string;
    journalId: string | null;
  } | null;
  /** **THE READ-ONLY PAYROLL EOS FEED** (D-16 — the 029/046 registers'
   * OWN data, consumed read-only: the eosb_calculations register's latest
   * row per employee — the feed, never a duplication). */
  payrollEosFeed: {
    employeeCount: number;
    entitlementTotal: string;
    provisionTotal: string;
  };
  /** The reconciliation delta — the net DB liability vs the payroll EOS
   * entitlement total (the honest two-sided view the auditor explains;
   * never a forced equality, never a write to the payroll plane). */
  reconciliationDelta: string;
}

@Injectable()
export class DbPlansService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every G-87
    // journal rides the STANDING PostingService (imported + injected,
    // never re-implemented, never a direct journal INSERT).
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- the plan register ------------------------------------------------------

  /** THE PLAN AUTHORING ACT: the benefit formula per plan (the register
   * computes, it never advises) + the presentation currency; the row
   * lands DRAFT (the honest ladder — the valuation runs compute only on
   * the ACTIVE register). */
  async createPlan(input: CreateDbPlanInput, actorId: string | null): Promise<store.DbPlanRow> {
    const code = dbCodeFloor(input.code, "plan");
    const name = input.name.trim();
    if (name.length === 0 || name.length > 160) {
      throw new DbPlanInputInvalidError("the plan name is 1…160 characters");
    }
    const nameAr =
      input.nameAr === undefined || input.nameAr === null
        ? null
        : input.nameAr.trim() === ""
          ? null
          : input.nameAr.trim();
    if (nameAr !== null && nameAr.length > 160) {
      throw new DbPlanInputInvalidError("the plan's Arabic name is at most 160 characters");
    }
    const description = input.description.trim();
    if (description.length === 0 || description.length > 2_000) {
      throw new DbPlanInputInvalidError("the description is 1…2000 characters");
    }
    const benefitFormula = input.benefitFormula.trim();
    if (benefitFormula.length === 0 || benefitFormula.length > 2_000) {
      throw new DbPlanInputInvalidError(
        "the benefit formula is 1…2000 characters (the formula per plan — the register computes it, it never advises)",
      );
    }
    const currencyCode = input.currencyCode.trim();
    if (!CURRENCY_SHAPE.test(currencyCode)) {
      throw new DbPlanCurrencyInvalidError(input.currencyCode);
    }
    if ((await store.findDbPlanByCode(code)) !== undefined) {
      throw new DbPlanCodeConflictError(code);
    }
    const plan = await store.insertDbPlan({
      code,
      name,
      nameAr,
      description,
      benefitFormula,
      currencyCode,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.db_plan_created",
      entityType: "db_plan",
      entityId: plan.id,
      actorId: actorId ?? undefined,
      after: { code: plan.code, benefitFormula, currencyCode },
    });
    return plan;
  }

  /** The guarded DRAFT → ACTIVE flip (the plan's valuation runs compute
   * only on the ACTIVE register). */
  async activatePlan(planId: string, actorId: string | null): Promise<store.DbPlanRow> {
    const plan = await store.findDbPlanById(planId);
    if (plan === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    if (plan.status !== "DRAFT") {
      throw new DbPlanStatusInvalidError(plan.status, "DRAFT (the activation act)");
    }
    const active = await store.markDbPlanActive(planId);
    if (active === undefined) {
      throw new DbPlanStatusInvalidError(plan.status, "DRAFT (the activation act)");
    }
    await this.audit.record({
      action: "ifrs.db_plan_activated",
      entityType: "db_plan",
      entityId: planId,
      actorId: actorId ?? undefined,
      before: { status: plan.status, version: plan.version },
      after: { status: active.status, version: active.version },
    });
    return active;
  }

  /** The guarded ACTIVE → CLOSED terminal (the no-new-runs wind-down —
   * the D-03 register law: an UPDATE, never a delete). */
  async closePlan(planId: string, actorId: string | null): Promise<store.DbPlanRow> {
    const plan = await store.findDbPlanById(planId);
    if (plan === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    if (plan.status !== "ACTIVE") {
      throw new DbPlanStatusInvalidError(plan.status, "ACTIVE (the close act)");
    }
    const closed = await store.markDbPlanClosed(planId);
    if (closed === undefined) {
      throw new DbPlanStatusInvalidError(plan.status, "ACTIVE (the close act)");
    }
    await this.audit.record({
      action: "ifrs.db_plan_closed",
      entityType: "db_plan",
      entityId: planId,
      actorId: actorId ?? undefined,
      before: { status: plan.status, version: plan.version },
      after: { status: closed.status, version: closed.version },
    });
    return closed;
  }

  /** The guarded RETIRED terminal (the full wind-down ladder: an ACTIVE
   * plan CLOSES first — the honest close-out; a never-activated DRAFT
   * retires directly; an UPDATE, never a delete). */
  async retirePlan(planId: string, actorId: string | null): Promise<store.DbPlanRow> {
    const plan = await store.findDbPlanById(planId);
    if (plan === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    if (plan.status !== "DRAFT" && plan.status !== "CLOSED") {
      throw new DbPlanStatusInvalidError(
        plan.status,
        "DRAFT or CLOSED (the retire act — an ACTIVE plan closes first: the wind-down ladder DRAFT → ACTIVE → CLOSED → RETIRED)",
      );
    }
    const retired = await store.markDbPlanRetired(planId);
    if (retired === undefined) {
      throw new DbPlanStatusInvalidError(plan.status, "DRAFT or CLOSED (the retire act)");
    }
    await this.audit.record({
      action: "ifrs.db_plan_retired",
      entityType: "db_plan",
      entityId: planId,
      actorId: actorId ?? undefined,
      before: { status: plan.status, version: plan.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  /** THE PLANS BOARD — the tenant's own plan register with the run
   * counts (the closed-plan watch list's own axis). */
  async listPlans(): Promise<store.DbPlanBoardRow[]> {
    return store.listDbPlans();
  }

  /** The plan read (the register's own row + the run count). */
  async plan(planId: string): Promise<store.DbPlanBoardRow> {
    const board = await store.listDbPlans();
    const row = board.find((entry) => entry.id === planId);
    if (row === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    return row;
  }

  // -- the net-DB-liability computation ---------------------------------------

  /**
   * **THE NET-DB-LIABILITY COMPUTINATION ACT** (IAS 19's own split law —
   * THE G-87 SHAPE): one valuation run per call — the plan's ACTIVE
   * assumption version consumed READ-ONLY (frozen into the run's
   * assumptions_snapshot at run time; the versioned register's authoring
   * act lands at W-308) + the actuary's D-05-sourced figures (the service
   * cost + the measured closing DBO, every run citing its valuation
   * report) + the opening net-DB-liability from the ENGINE'S OWN JOURNALS
   * → **the service cost + the net interest → P&L** (ONE journal per run,
   * the single-use `db_plan:{id}:run_{seq}` key — DR the service +
   * interest expense legs / CR the DB liability) · **the remeasurement →
   * THE EQUITY RESERVE, NEVER P&L** (the OCI-style reserve account — the
   * single-use `…:remeasure_{seq}` key, DR the reserve on the loss arm /
   * CR it on the gain arm) + **THE APPEND-ONLY RUN ROW** (D-03 — the
   * computed trio + the engine journal link + the frozen snapshot; re-runs
   * are NEW rows, never edits). A zero-movement run is the typed no-op
   * refusal (a zero journal never posts).
   */
  async runValuation(
    planId: string,
    input: RunDbPlanValuationInput,
    actorId: string | null,
  ): Promise<DbPlanRunResult> {
    const plan = await store.findDbPlanById(planId);
    if (plan === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    if (plan.status !== "ACTIVE") {
      throw new DbPlanStatusInvalidError(
        plan.status,
        "ACTIVE (the valuation run — a CLOSED plan accepts no new runs, a DRAFT plan activates first)",
      );
    }
    // **THE SINGLE-CURRENCY LAW** — the G-87 journals post through the
    // engine at the tenant's base; a plan presented in another currency
    // refuses typed (never a guessed rate — the grants-wave class).
    const baseCurrency = await ownTenantBaseCurrency();
    if (plan.currencyCode !== baseCurrency) {
      throw new DbPlanCurrencyUnsupportedError(plan.currencyCode, baseCurrency);
    }
    // THE INPUT FLOORS (the run code + the ISO as-of + the canonical
    // sourced amounts + the D-05 evidence citation).
    const code = dbCodeFloor(input.code, "run");
    const asOf = dbIsoDateFloor(input.asOf, "as-of date");
    const serviceCost = dbAmountFloor(input.serviceCost, "service cost");
    const closingDbO = dbAmountFloor(input.closingDbO, "closing DBO");
    const evidence = input.evidence.trim();
    if (evidence.length === 0 || evidence.length > 2_000) {
      throw new DbRunEvidenceRequiredError(planId);
    }
    if ((await store.findActuarialRunByCode(code)) !== undefined) {
      throw new DbRunCodeConflictError(code);
    }
    // **THE ASSUMPTION CONSUMPTION** (read-only — the versioned
    // register's authoring act lands at W-308; never a guessed rate).
    const assumption = await store.findActiveActuarialAssumption(planId);
    if (assumption === undefined) {
      throw new DbPlanAssumptionsMissingError({ planId, planCode: plan.code });
    }
    // THE OPENING FOLD — the engine's OWN journals (never a second
    // derivation).
    const fold = await store.foldDbPlanPosition(planId);
    // THE PURE COMPUTATION (the IAS 19 split law).
    const computation = computeDbPlanRun({
      openingDbLiability: fold.liabilityCarrying,
      discountRate: assumption.discountRate,
      serviceCost,
      closingDbO,
    });
    // THE NO-OP REFUSAL (the EclRunNoOpError class): a run whose every
    // component is zero posts nothing — a zero journal never posts.
    if (new Decimal(computation.serviceCost).isZero() &&
        new Decimal(computation.netInterest).isZero() &&
        computation.remeasurementDirection === "NONE") {
      throw new DbRunNoOpError(plan.code);
    }
    const pnlPosts = new Decimal(computation.pnlTotal).greaterThan(0);
    const reservePosts = computation.remeasurementDirection !== "NONE";
    // **THE ±SENSITIVITY COMPUTATION (W-308's own write)** — the optional
    // actuary's ±shift block recomputed through the W-308 pure fold, which
    // reuses THE W-307 COMPUTATION SURFACE ITSELF (`computeDbPlanRun`
    // injected as the recompute seam — consumed READ-ONLY, never
    // re-implemented); computed BEFORE any posting so a malformed block is
    // the typed refusal with ZERO residue (zero journals, zero run rows).
    let sensitivityResults: ActuarialSensitivityDisclosure | undefined;
    if (input.sensitivity !== undefined) {
      sensitivityResults = computeActuarialSensitivity({
        planId,
        baseline: {
          discountRate: assumption.discountRate,
          salaryGrowthRate: assumption.salaryGrowthRate,
          mortalityTable: assumption.mortalityTable,
          turnoverRate: assumption.turnoverRate,
          sourceEvidence: assumption.sourceEvidence,
          openingDbLiability: computation.openingDbLiability,
          serviceCost: computation.serviceCost,
          netInterest: computation.netInterest,
          remeasurement: computation.remeasurement,
          closingDbO: computation.closingDbO,
        },
        sensitivity: input.sensitivity,
        recompute: computeDbPlanRun,
      });
    }
    let pnlJournalEntryId: string | null = null;
    let pnlEntryNo: string | null = null;
    let remeasureJournalEntryId: string | null = null;
    let remeasureEntryNo: string | null = null;
    // **THE G-87 SERVICE+INTEREST JOURNAL — the P&L arm** (one journal
    // per run, the single-use run_{seq} ladder — the next seq = the
    // standing runs + 1, a concurrent double-run falling to the INV-013
    // unique index as the final belt).
    if (pnlPosts) {
      const seq = fold.runCount + 1;
      const spec: JournalSpec = {
        source: { docType: DB_SOURCE_TYPE, docId: planId, operation: dbPlanRunOperation(seq) },
        entryDate: asOf,
        reference: code,
        description: {
          en: `DB valuation run ${code} — the service cost ${computation.serviceCost} + the net interest ${computation.netInterest} through profit or loss (the plan ${plan.code}; the discount rate ${assumption.discountRate} over the opening ${computation.openingDbLiability}; the cited valuation report: ${evidence})`.slice(
            0,
            2_000,
          ),
          ar: `تشغيل تقييم المزايا ${code} — تكلفة الخدمة والفائدة الصافية عبر الأرباح والخسائر (الخطة ${plan.code})`,
        },
        currency: baseCurrency,
        lines: buildDbPlanPnlLines(plan, computation),
      };
      const posted = await this.posting.post(spec, { postedBy: actorId });
      pnlJournalEntryId = posted.journalEntryId;
      pnlEntryNo = posted.entryNo;
    }
    // **THE G-87 REMEASUREMENT JOURNAL — the equity-reserve arm** (the
    // OCI-style reserve account; the actuarial gains/losses land here,
    // NEVER P&L; the single-use remeasure_{seq} ladder).
    if (reservePosts) {
      const seq = fold.remeasureCount + 1;
      const spec: JournalSpec = {
        source: {
          docType: DB_SOURCE_TYPE,
          docId: planId,
          operation: dbPlanRemeasureOperation(seq),
        },
        entryDate: asOf,
        reference: code,
        description: {
          en: `DB valuation run ${code} — the remeasurement ${new Decimal(computation.remeasurement).abs().toFixed(4)} ${computation.remeasurementDirection === "LOSS" ? "loss" : "gain"} into the equity reserve (IAS 19 — never profit or loss; the plan ${plan.code} moves from ${computation.openingDbLiability} to the measured ${computation.closingDbO})`.slice(
            0,
            2_000,
          ),
          ar: `تشغيل تقييم المزايا ${code} — إعادة القياس في الاحتياطي وفق المعيار الدولي ١٩ (الخطة ${plan.code})`,
        },
        currency: baseCurrency,
        lines: buildDbPlanRemeasurementLines(plan, computation),
      };
      const posted = await this.posting.post(spec, { postedBy: actorId });
      remeasureJournalEntryId = posted.journalEntryId;
      remeasureEntryNo = posted.entryNo;
    }
    // **THE APPEND-ONLY RUN ROW** (D-03 — the computed trio + the engine
    // journal link + the frozen assumptions snapshot; the COMPLETED ⇔
    // journal shape holds by construction: at least one journal posted).
    const journalId = pnlJournalEntryId ?? remeasureJournalEntryId;
    const run = await store.insertActuarialRun({
      code,
      planId,
      assumptionsId: assumption.id,
      asOf,
      serviceCost: computation.serviceCost,
      netInterest: computation.netInterest,
      remeasurement: computation.remeasurement,
      journalId,
      assumptionsSnapshot: {
        assumptionsCode: assumption.code,
        effectiveFrom: assumption.effectiveFrom,
        discountRate: assumption.discountRate,
        salaryGrowthRate: assumption.salaryGrowthRate,
        mortalityTable: assumption.mortalityTable,
        turnoverRate: assumption.turnoverRate,
        sourceEvidence: assumption.sourceEvidence,
        status: assumption.status,
      },
      sensitivityResults,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.db_plan_run_completed",
      entityType: "db_plan",
      entityId: planId,
      actorId: actorId ?? undefined,
      before: { openingDbLiability: computation.openingDbLiability },
      after: {
        runCode: code,
        runId: run.id,
        asOf,
        serviceCost: computation.serviceCost,
        netInterest: computation.netInterest,
        remeasurement: computation.remeasurement,
        remeasurementDirection: computation.remeasurementDirection,
        closingDbO: computation.closingDbO,
        assumptionsCode: assumption.code,
        pnlJournalEntryId,
        remeasureJournalEntryId,
        sensitivityArms: sensitivityResults === undefined ? 0 : sensitivityResults.arms.length,
      },
    });
    return {
      plan,
      run,
      computation,
      pnlJournalEntryId,
      pnlEntryNo,
      remeasureJournalEntryId,
      remeasureEntryNo,
    };
  }

  // -- the position view + the read-only payroll reconciliation ----------------

  /**
   * **THE POSITION VIEW** — the net-DB-liability position over the
   * ENGINE'S OWN JOURNALS + **THE READ-ONLY PAYROLL EOS RECONCILIATION**
   * (D-16 — the feed, never a duplication): the 029/046 payroll EOS data
   * (the eosb_calculations register's latest row per employee — the
   * entitlement + the provision totals) is consumed READ-ONLY and
   * presented alongside the plan's own journal-fold position with the
   * reconciliation delta the auditor explains — the honest two-sided
   * view, never a forced equality, never a write to the payroll plane.
   */
  async planPosition(planId: string): Promise<DbPlanPositionView> {
    const plan = await store.findDbPlanById(planId);
    if (plan === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    const fold = await store.foldDbPlanPosition(planId);
    const latest = await store.findLatestActuarialRun(planId);
    const feed = await store.foldPayrollEosFeed();
    const delta = new Decimal(fold.liabilityCarrying)
      .minus(new Decimal(feed.entitlementTotal))
      .toFixed(4);
    return {
      planCode: plan.code,
      benefitFormula: plan.benefitFormula,
      currencyCode: plan.currencyCode,
      status: plan.status,
      netDbLiability: fold.liabilityCarrying,
      serviceRecognized: fold.serviceRecognized,
      interestRecognized: fold.interestRecognized,
      remeasurementReserve: fold.reserveCarrying,
      runCount: fold.runCount,
      latestRun:
        latest === undefined
          ? null
          : {
              code: latest.code,
              asOf: latest.asOf,
              serviceCost: latest.serviceCost,
              netInterest: latest.netInterest,
              remeasurement: latest.remeasurement,
              journalId: latest.journalId,
            },
      payrollEosFeed: {
        employeeCount: feed.employeeCount,
        entitlementTotal: feed.entitlementTotal,
        provisionTotal: feed.provisionTotal,
      },
      reconciliationDelta: delta,
    };
  }
}
