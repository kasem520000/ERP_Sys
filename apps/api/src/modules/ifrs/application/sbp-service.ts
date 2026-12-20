/**
 * PHASE-067 (W-306 — T-05, CR-43, L2-07/IFRS 2) — THE SBP SERVICE: the
 * IFRS 2 share-based-payments family's own application service — the
 * plans/grants registers + THE GRANT-DATE FAIR VALUE (D-05) + THE
 * VESTING LADDER OVER THE 068 SEAM WITH THE MANUAL FALLBACK (D-06) +
 * THE FORFEITURE REVERSAL + THE CASH-SETTLED REMEASUREMENT (the master
 * plan's W-306 row; the 066 W-288 grants release-ladder + the W-305
 * contingent-consideration remeasurement precedents verbatim — NO new
 * tables, NO new migrations: the wave over the 0261 pair).
 *
 * THE POSTING-ENGINE MONOPOLY (D-04): every SBP posting — the
 * vesting-slice expense recognition (THE G-86 SHAPE) + the cash-settled
 * remeasurement + the forfeiture reversal — rides the STANDING
 * PostingService (ADR-0006/0007 — never a second posting path, never a
 * direct journal INSERT); the source keys are INV-013-idempotent
 * (`sbp_grant:{id}:recognize_{seq}` single-use per schedule row [the
 * grants release_{seq} house precedent] · `…:remeasure_{seq}` single-use
 * per run [the W-305 ladder] · `…:forfeit`).
 *
 * - `createPlan`/`activatePlan`/`retirePlan` — THE PLAN REGISTER: the
 *   settlement class (EQUITY_SETTLED freezes the grant-date fair value
 *   [the IFRS 2.13 law]; CASH_SETTLED remeasures through the engine each
 *   period) + the vesting terms (the vesting period + the conditions
 *   ladder — SERVICE rides the period, PERFORMANCE/MARKET ride the
 *   grant's conditions_met tracking) + the D-03 register law (the
 *   terminals are UPDATEs, never deletes; a plan with in-flight grants
 *   never strands them on a RETIRED register).
 * - `issueGrant` — THE AUTHORING ACT: the grant-date fair value per unit
 *   from SOURCE-EVIDENCED MODEL INPUTS (**THE D-05 WORKSHEET LAW: every
 *   valuation input carries its name, its value, and its cited evidence;
 *   an un-evidenced input is the typed refusal with ZERO writes — no
 *   fabricated prices, ever**) + the grant's own NOT-NULL source
 *   evidence + the employee link (the payroll register's own row, the
 *   read-only probe) + the vesting window (grant date + the plan's
 *   months, day-clamped). The row lands DRAFT.
 * - `recognizeGrant` — **THE D-06 MANUAL-FALLBACK VESTING LADDER**: the
 *   expense recognition over the vesting schedule, ONE row at a time
 *   (the 068 schedule-engine interface's documented contract — when the
 *   engine lands it drives the SAME computeSbpVestingSchedule rows
 *   through the SAME seam with ZERO journal-shape changes; the manual
 *   fallback ships NOW, never a blocker). The first slice flips the
 *   grant DRAFT → ACTIVE in the SAME ambient transaction (the grants
 *   recognize precedent); **THE G-86 VESTING-SLICE LINE SHAPE**: DR the
 *   purpose-mapped SBP_EXPENSE · CR the purpose-mapped SBP_EQUITY_RESERVE
 *   (the equity-settled class) / CR SBP_LIABILITY (the cash-settled
 *   class) — Σ DR == Σ CR EXACTLY, both legs the SAME slice amount.
 * - `meetGrantCondition`/`vestGrant` — **THE VESTING-CONDITION TRACKING**
 *   (the per-grant state machine unvested → vested/forfeited across the
 *   schedule): the conditions_met ladder grows one recorded fact at a
 *   time (typed refusals: the unknown condition, the already-met); the
 *   VESTED terminal requires the COMPLETE schedule + EVERY plan
 *   condition met (the SERVICE condition is satisfied by the completed
 *   vesting period — the machine's own law).
 * - `forfeitGrant` — **THE FORFEITURE ACT** (the reversal of the
 *   remaining schedule): ONE reversal journal through the engine that
 *   reverses the posted expense of the UNVESTED slices (the posted rows
 *   whose vesting dates have NOT yet passed — the remaining schedule's
 *   posted arm) and closes the remaining unposted rows (the FORFEITED
 *   terminal refuses further recognize calls); **THE VESTED-SLICE LAW:
 *   a posted slice whose vesting date has passed is VESTED — its
 *   journal NEVER reverses, ZERO residue on already-vested slices**.
 * - `remeasureGrant` — **THE CASH-SETTLED REMEASUREMENT DISCIPLINE**
 *   (the W-305 ladder verbatim): the liability-class grant remeasured
 *   to its new fair value with the movement through P&L, ONE journal per
 *   run (remeasure_{seq}); **THE IFRS 2.13 LAW** — an equity-settled
 *   grant is NEVER remeasured after the grant date (the typed refusal
 *   with ZERO residue, firing BEFORE the input floors); the D-05
 *   evidence law at the remeasurement plane; the no-op refusal.
 * - `retireGrant` — the DRAFT-only close-out terminal (a never-recognized
 *   grant leaves ZERO journals behind).
 * - `listPlans`/`listGrants`/`grantSchedule` — the register surfaces
 *   (the boards + the schedule view with the posted/pending rows + the
 *   conditions tracking + the cash-settled liability fold — all derived
 *   from the ENGINE'S OWN JOURNALS, the sanctioned read-only probes).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { grantAddMonthsClamped } from "./grants-service";
import {
  SbpConditionAlreadyMetError,
  SbpConditionUnknownError,
  SbpEmployeeNotFoundError,
  SbpEquitySettledRemeasureError,
  SbpForfeitureFlipsRecognitionError,
  SbpGrantCodeConflictError,
  SbpGrantCodeInvalidError,
  SbpGrantEvidenceRequiredError,
  SbpGrantInputInvalidError,
  SbpGrantNotFoundError,
  SbpGrantStatusInvalidError,
  SbpModelInputInvalidError,
  SbpPlanCodeConflictError,
  SbpPlanCodeInvalidError,
  SbpPlanInputInvalidError,
  SbpPlanNotFoundError,
  SbpPlanRetiresInFlightError,
  SbpPlanStatusInvalidError,
  SbpRemeasurementAmountInvalidError,
  SbpRemeasurementDateInvalidError,
  SbpRemeasurementEvidenceRequiredError,
  SbpRemeasurementNoOpError,
  SbpScheduleCompleteError,
  SbpScheduleSeqInvalidError,
  SbpSettlementInvalidError,
  SbpVestingConditionsInvalidError,
  SbpVestingIncompleteError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/sbp.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register codes' shape floor (0261's varchar(40) + the uq pairs'
 * own tenant-unique reading — the RelatedPartyCodeShape class). */
export const SBP_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The closed settlement vocabulary (0261 §1's CHECK mirrored at the
 * service BEFORE the insert — the typed refusal at the seam, the
 * constraint as the final belt). */
export const SBP_SETTLEMENT_TYPES = ["EQUITY_SETTLED", "CASH_SETTLED"] as const;

/** The vesting-period band (0261 §1's CHECK — 1…600 months). */
export const SBP_VESTING_MAX_MONTHS = 600;

/** The posting source's own docType (the INV-013 key component — the
 * 0011 ck_journal_entries_source_shape band ^[a-z_]{2,40}$ honors it). */
export const SBP_SOURCE_TYPE = "sbp_grant";

/** The vesting-slice ladder's own prefix (the grants release_{seq} house
 * pattern — one single-use operation per schedule row). */
export const SBP_RECOGNIZE_OPERATION_PREFIX = "recognize_";

/** The cash-settled remeasurement ladder's own prefix (the W-305
 * contingent-consideration pattern — one single-use operation per run). */
export const SBP_REMEASURE_OPERATION_PREFIX = "remeasure_";

/** The run's own single-use operation (the 0011
 * ck_journal_entries_operation_shape band ^[a-z_][a-z0-9_]{1,29}$ honors
 * the whole ladder). */
export function sbpRecognizeOperation(seq: number): string {
  return `${SBP_RECOGNIZE_OPERATION_PREFIX}${String(seq)}`;
}

export function sbpRemeasureOperation(seq: number): string {
  return `${SBP_REMEASURE_OPERATION_PREFIX}${String(seq)}`;
}

/** **THE G-86 PURPOSE SET** — the SBP journal's own accounting classes
 * (the tenant's own mapping surface; fail-closed PURPOSE_NOT_MAPPED
 * until the tenant maps it — the CHART_OF_ACCOUNTS §2 law, the G-85
 * purpose-set precedent): the expense leg (both classes) · the equity
 * reserve leg (the equity-settled vesting slice's credit arm — THE
 * G-86 SHAPE) · the liability leg (the cash-settled class) · the
 * remeasurement P&L leg (the cash-settled class only). */
export const G86_PURPOSES = {
  sbpExpense: "SBP_EXPENSE",
  sbpEquityReserve: "SBP_EQUITY_RESERVE",
  sbpLiability: "SBP_LIABILITY",
  sbpRemeasurementPnl: "SBP_REMEASUREMENT_PNL",
} as const;

/** Units: a positive decimal at most 4dp (0261 §2's numeric(19,4)). */
const UNITS_SHAPE = /^\d{1,15}(?:\.\d{1,4})?$/;

/** The grant-date fair value per unit: a non-negative decimal at most
 * 6dp (0261 §2's numeric(19,6)). */
const FAIR_VALUE_SHAPE = /^\d{1,13}(?:\.\d{1,6})?$/;

/** The canonical money shape at the remeasurement plane (nonnegative,
 * at most four decimals — numeric(19,4)). */
const AMOUNT_SHAPE = /^\d{1,15}(?:\.\d{1,4})?$/;

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip proof, never a guessed parse; the combination-service
 * floor's own law). */
function sbpIsoDateFloor(value: string, field: string): string {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new SbpGrantInputInvalidError(
      `the ${field} '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new SbpGrantInputInvalidError(
      `the ${field} '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return trimmed;
}

/** The register codes' shape floor (both registers — the plans + the
 * grants). */
export function sbpCodeFloor(code: string, kind: "plan" | "grant"): string {
  const trimmed = code.trim();
  if (!SBP_CODE_SHAPE.test(trimmed)) {
    throw kind === "plan"
      ? new SbpPlanCodeInvalidError(code)
      : new SbpGrantCodeInvalidError(code);
  }
  return trimmed;
}

/** The settlement-class floor (the closed two-member vocabulary — 0261
 * §1's CHECK mirrored at the seam). */
export function sbpSettlementFloor(
  settlementType: string,
): asserts settlementType is store.SbpSettlementType {
  if (!(SBP_SETTLEMENT_TYPES as readonly string[]).includes(settlementType)) {
    throw new SbpSettlementInvalidError(settlementType);
  }
}

/** **THE VESTING-CONDITIONS LADDER FLOOR** — a non-empty array of typed
 * conditions, each with its own non-blank description (0261 §1's
 * vesting_conditions jsonb shape law). */
export function sbpVestingConditionsFloor(
  conditions: unknown,
): store.SbpVestingCondition[] {
  if (!Array.isArray(conditions) || conditions.length === 0) {
    throw new SbpVestingConditionsInvalidError(
      "the ladder is a non-empty array of {type, description} rows",
    );
  }
  const ladder: store.SbpVestingCondition[] = [];
  for (const entry of conditions) {
    if (typeof entry !== "object" || entry === null) {
      throw new SbpVestingConditionsInvalidError("every condition is a {type, description} object");
    }
    const row = entry as { type?: unknown; description?: unknown };
    if (
      row.type !== "SERVICE" && row.type !== "PERFORMANCE" && row.type !== "MARKET"
    ) {
      throw new SbpVestingConditionsInvalidError(
        `the condition type '${String(row.type)}' is not a member of the closed vocabulary (SERVICE · PERFORMANCE · MARKET)`,
      );
    }
    const description = typeof row.description === "string" ? row.description.trim() : "";
    if (description.length === 0 || description.length > 300) {
      throw new SbpVestingConditionsInvalidError(
        "every condition carries its own description (1…300 characters, never a blank)",
      );
    }
    ladder.push({ type: row.type, description });
  }
  return ladder;
}

/** **THE D-05 MODEL-INPUTS LAW at the grant plane** — the grant-date
 * fair value's model inputs are the sourced worksheet: a non-empty array
 * of {name, value, evidence} rows, EVERY input carrying its cited
 * evidence (the PPA worksheet's line-floor class — an un-evidenced
 * input is the typed refusal, zero writes; no fabricated prices ever
 * post). */
export function sbpModelInputsFloor(inputs: unknown): store.SbpModelInput[] {
  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new SbpModelInputInvalidError(
      "the model inputs are a non-empty array of {name, value, evidence} rows — the grant-date fair value is sourced, never guessed",
    );
  }
  const worksheet: store.SbpModelInput[] = [];
  for (const entry of inputs) {
    if (typeof entry !== "object" || entry === null) {
      throw new SbpModelInputInvalidError("every model input is a {name, value, evidence} object");
    }
    const row = entry as { name?: unknown; value?: unknown; evidence?: unknown };
    const name = typeof row.name === "string" ? row.name.trim() : "";
    if (name.length === 0 || name.length > 80) {
      throw new SbpModelInputInvalidError(
        "every model input carries its own name (1…80 characters — e.g. 'share price at grant date', 'expected volatility')",
      );
    }
    const value = typeof row.value === "string" ? row.value.trim() : "";
    if (!/^\d{1,15}(?:\.\d{1,6})?$/.test(value)) {
      throw new SbpModelInputInvalidError(
        `the model input '${name}' carries a canonical decimal value (nonnegative, at most six decimals) — received '${String(row.value)}'`,
      );
    }
    const evidence = typeof row.evidence === "string" ? row.evidence.trim() : "";
    if (evidence.length === 0 || evidence.length > 2_000) {
      throw new SbpModelInputInvalidError(
        `the model input '${name}' carries its cited evidence (the D-05 law: the closing-price quote, the volatility study, the valuation report — no fabricated prices ever post)`,
      );
    }
    worksheet.push({ name, value, evidence });
  }
  return worksheet;
}

/** The grant's own source-evidence floor (the grant's act — the board
 * resolution, the employment agreement, the valuation report; the D-05
 * law at the grant plane). */
export function sbpGrantEvidenceFloor(evidence: unknown, planCode: string): string {
  const trimmed = typeof evidence === "string" ? evidence.trim() : "";
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new SbpGrantEvidenceRequiredError(planCode);
  }
  return trimmed;
}

/** The units floor (0261 §2's numeric(19,4) + the CHECK units > 0). */
export function sbpUnitsFloor(units: string): string {
  const trimmed = units.trim();
  if (!UNITS_SHAPE.test(trimmed) || new Decimal(trimmed).isZero()) {
    throw new SbpGrantInputInvalidError(
      `the units '${units}' is not a positive amount with at most four decimals (numeric(19,4), never a JS float)`,
    );
  }
  return trimmed;
}

/** The grant-date fair-value-per-unit floor (0261 §2's numeric(19,6) +
 * the CHECK ≥ 0). */
export function sbpFairValueFloor(fairValue: string): string {
  const trimmed = fairValue.trim();
  if (!FAIR_VALUE_SHAPE.test(trimmed)) {
    throw new SbpGrantInputInvalidError(
      `the grant-date fair value per unit '${fairValue}' is not a nonnegative amount with at most six decimals (numeric(19,6), never a JS float)`,
    );
  }
  return trimmed;
}

/** The remeasurement's new fair value floor (the W-305 amount class). */
export function sbpRemeasurementAmountFloor(amount: string): string {
  const trimmed = amount.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new SbpRemeasurementAmountInvalidError(
      `the fair value '${amount}' is not a nonnegative amount with at most four decimals (numeric(19,4), never a JS float)`,
    );
  }
  return trimmed;
}

/** The measurement date's floor (a real ISO calendar date — the
 * remeasurement journal's own entry date). */
export function sbpRemeasurementDateFloor(date: string): string {
  const trimmed = date.trim();
  const parsed = ISO_DATE_SHAPE.test(trimmed) ? new Date(`${trimmed}T00:00:00Z`) : undefined;
  if (
    parsed === undefined ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    throw new SbpRemeasurementDateInvalidError(
      `the measurement date '${date}' is not a real ISO calendar date (YYYY-MM-DD — the remeasurement's own reporting date)`,
    );
  }
  return trimmed;
}

/** The ISO date shape (the round-trip proof's own guard). */
const ISO_DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** The cash-settled remeasurement's evidence floor (the D-05 law at the
 * remeasurement plane — the W-305 contingent class verbatim). */
export function sbpRemeasurementEvidenceFloor(
  evidence: string | null | undefined,
  grantId: string,
): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new SbpRemeasurementEvidenceRequiredError(grantId);
  }
  return trimmed;
}

// -- the D-06 schedule contract (the pure computation) -------------------------

/** One vesting-schedule row — **THE D-06 SCHEDULE CONTRACT's own shape**
 * (the 068 engine will produce THESE rows identically; the manual
 * recognition ladder steps them one at a time through the SAME journal
 * shape — the seam that replaces the manual ladder, never a
 * journal-shape change; the GrantReleaseRow precedent verbatim). */
export interface SbpVestingRow {
  /** The row's own 1…N sequence — the INV-013 source key's suffix
   * (`sbp_grant:{id}:recognize_{seq}`), single-use per row. */
  readonly seq: number;
  /** The slice window's start — the grant date's month anniversaries:
   * grantDate + (seq − 1) months (row 1 starts at the grant date
   * itself; row k starts where row k−1 ended). */
  readonly periodStart: string;
  /** **The row's own VESTING DATE** — the slice's monthly vesting point
   * (grantDate + seq months, day-clamped): the slice is VESTED once
   * this date has passed; the posted slices with a future vesting date
   * are the forfeiture reversal's own arm (the vested slices NEVER
   * reverse). */
  readonly vestingDate: string;
  /** The straight-line slice amount at 4dp — the REMAINDER ON THE LAST
   * ROW (Σ rows = the grant's fair value EXACTLY, never a rounding
   * drift — the house discipline). */
  readonly amount: string;
}

/** The grant's own fair-value total (units × the grant-date fair value
 * per unit, Decimal-exact at 4dp HALF_UP — the recognition schedule's
 * own amount; exported for the unit battery). */
export function computeSbpGrantFairValue(
  units: string,
  fairValuePerUnit: string,
): string {
  return new Decimal(units)
    .times(new Decimal(fairValuePerUnit))
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
}

/**
 * **THE D-06 SCHEDULE CONTRACT — computeSchedule(grant)**: the pure
 * straight-line monthly vesting computation over the plan's vesting
 * months, anchored at the grant date (the computeGrantReleaseSchedule
 * law verbatim). THE MANUAL FALLBACK (this wave): the recognition act
 * steps these rows one at a time, each posting the SAME journal shape
 * through the standing engine. THE 068 ENGINE (when it lands): the
 * schedule engine produces THESE rows identically and drives them
 * through the SAME seam — the documented interface that replaces the
 * manual ladder with ZERO journal-shape changes (the phase doc §3's own
 * letter: «the interface is the documented schedule contract; manual
 * fallback documented if sequencing inverts»; the D-06 law — never a
 * blocker).
 *
 * The straight-line split law: rows 1…N−1 carry the fair value ÷ N at
 * 4dp (HALF_UP); the LAST row carries the remainder (fair value − Σ
 * previous) — Σ the schedule = the grant's fair value EXACTLY.
 */
export function computeSbpVestingSchedule(input: {
  grantDate: string;
  units: string;
  fairValuePerUnit: string;
  vestingMonths: number;
}): SbpVestingRow[] {
  const count = input.vestingMonths;
  if (!Number.isInteger(count) || count < 1 || count > SBP_VESTING_MAX_MONTHS) {
    throw new SbpPlanInputInvalidError(
      `computeSbpVestingSchedule: vestingMonths must be an integer 1…${String(SBP_VESTING_MAX_MONTHS)} — received ${String(count)}`,
    );
  }
  sbpIsoDateFloor(input.grantDate, "grantDate");
  sbpUnitsFloor(input.units);
  sbpFairValueFloor(input.fairValuePerUnit);
  const fairValue = new Decimal(computeSbpGrantFairValue(input.units, input.fairValuePerUnit));
  const rows: SbpVestingRow[] = [];
  let left = fairValue;
  for (let seq = 1; seq <= count; seq += 1) {
    const last = seq === count;
    const share = last
      ? left.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      : fairValue.dividedBy(count).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    if (!last) {
      left = left.minus(share);
    }
    const periodStart = seq === 1
      ? input.grantDate
      : grantAddMonthsClamped(input.grantDate, seq - 1);
    rows.push({
      seq,
      periodStart,
      vestingDate: grantAddMonthsClamped(input.grantDate, seq),
      amount: share.toFixed(4),
    });
  }
  return rows;
}

// -- the G-86 line shape + the remeasurement fold ------------------------------

/**
 * **THE G-86 VESTING-SLICE LINE SHAPE** — the recognition run's own two
 * legs, Σ DR == Σ CR EXACTLY by construction (both legs the SAME slice
 * amount): DR the purpose-mapped SBP_EXPENSE · CR the purpose-mapped
 * SBP_EQUITY_RESERVE (the equity-settled class — the equity-settled
 * slice NEVER remeasures after grant, IFRS 2.13) / CR the
 * purpose-mapped SBP_LIABILITY (the cash-settled class — the class
 * remeasures each period through the engine at W-305's ladder).
 */
export function buildSbpVestingSliceLines(
  grant: { code: string },
  plan: { settlementType: store.SbpSettlementType },
  row: SbpVestingRow,
): JournalLineSpec[] {
  const creditPurpose =
    plan.settlementType === "EQUITY_SETTLED"
      ? G86_PURPOSES.sbpEquityReserve
      : G86_PURPOSES.sbpLiability;
  return [
    {
      purpose: G86_PURPOSES.sbpExpense,
      direction: "DEBIT",
      amount: row.amount,
      memo: {
        en: `Share-based payment expense — ${grant.code} slice ${String(row.seq)}`,
        ar: `مصروف المدفوعات على أساس الأسهم — ${grant.code} الدفعة ${String(row.seq)}`,
      },
    },
    {
      purpose: creditPurpose,
      direction: "CREDIT",
      amount: row.amount,
      memo:
        plan.settlementType === "EQUITY_SETTLED"
          ? {
              en: `SBP equity reserve — ${grant.code} slice ${String(row.seq)}`,
              ar: `احتياطي المدفوعات على أساس الأسهم — ${grant.code} الدفعة ${String(row.seq)}`,
            }
          : {
              en: `SBP liability — ${grant.code} slice ${String(row.seq)}`,
              ar: `التزام المدفوعات على أساس الأسهم — ${grant.code} الدفعة ${String(row.seq)}`,
            },
    },
  ];
}

/** The cash-settled remeasurement computation's own shape (the pure
 * fold — the W-305 ContingentRemeasurementComputation law verbatim). */
export interface SbpRemeasurementComputation {
  previousCarrying: string;
  newFairValue: string;
  delta: string;
  direction: "INCREASE" | "DECREASE" | "UNCHANGED";
  pnlEffect: "LOSS" | "GAIN" | "NONE";
  currentCarrying: string;
}

/** **THE PURE FOLD** — the current liability carrying vs the new fair
 * value → the signed movement + the P&L arm (Decimal-exact at 4dp
 * HALF_UP, never a JS float): the cash-settled liability remeasures to
 * the new fair value with the movement through P&L (IFRS 2 → the
 * liability-class discipline until settled); a zero movement is the
 * no-op arm (the service's own typed refusal — a zero journal never
 * posts). */
export function computeSbpRemeasurement(input: {
  currentCarrying: string;
  newFairValue: string;
}): SbpRemeasurementComputation {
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
 * **THE CASH-SETTLED REMEASUREMENT LINE SHAPE** — the run's own two
 * legs, Σ DR == Σ CR EXACTLY by construction (both legs the SAME
 * |delta|): the liability leg on the SBP_LIABILITY purpose (the same
 * leg the vesting slices credit — the remeasurement plane posts against
 * it), the P&L leg on the SBP_REMEASUREMENT_PNL purpose — an INCREASE
 * charges the remeasurement LOSS (DR P&L / CR the liability), a
 * DECREASE credits the remeasurement GAIN (DR the liability / CR P&L).
 * ZERO-amount legs never post (the no-op arm is refused at the service
 * before this builder ever runs). The W-305 buildRemeasurementJournalLines
 * precedent verbatim.
 */
export function buildSbpRemeasurementLines(
  grant: { code: string },
  computation: SbpRemeasurementComputation,
): JournalLineSpec[] {
  const amount = new Decimal(computation.delta).abs().toFixed(4);
  if (computation.direction === "INCREASE") {
    return [
      {
        purpose: G86_PURPOSES.sbpRemeasurementPnl,
        direction: "DEBIT",
        amount,
        memo: {
          en: `SBP cash-settled remeasurement loss (IFRS 2) — ${grant.code}`,
          ar: `خسارة إعادة قياس المدفوعات النقدية — ${grant.code}`,
        },
      },
      {
        purpose: G86_PURPOSES.sbpLiability,
        direction: "CREDIT",
        amount,
        memo: {
          en: `SBP liability remeasured to fair value — ${grant.code}`,
          ar: `إعادة قياس التزام المدفوعات إلى القيمة العادلة — ${grant.code}`,
        },
      },
    ];
  }
  return [
    {
      purpose: G86_PURPOSES.sbpLiability,
      direction: "DEBIT",
      amount,
      memo: {
        en: `SBP liability remeasured to fair value — ${grant.code}`,
        ar: `إعادة قياس التزام المدفوعات إلى القيمة العادلة — ${grant.code}`,
      },
    },
    {
      purpose: G86_PURPOSES.sbpRemeasurementPnl,
      direction: "CREDIT",
      amount,
      memo: {
        en: `SBP cash-settled remeasurement gain (IFRS 2) — ${grant.code}`,
        ar: `ربح إعادة قياس المدفوعات النقدية — ${grant.code}`,
      },
    },
  ];
}

// -- the input + result shapes --------------------------------------------------

/** The plan authoring act's input (the wire carries the loose zod
 * shape; the floors here hold the real validation). */
export interface CreateSbpPlanInput {
  code: string;
  name: string;
  nameAr?: string | null;
  description: string;
  settlementType: string;
  vestingMonths: number;
  vestingConditions: unknown;
}

/** The grant issuance act's input. */
export interface IssueSbpGrantInput {
  code: string;
  planId: string;
  employeeId: string;
  grantDate: string;
  units: string;
  fairValuePerUnit: string;
  modelInputs: unknown;
  evidence: string;
}

/** The recognition act's input (the manual ladder's step). */
export interface RecognizeSbpGrantInput {
  seq?: number;
  date?: string;
}

/** The vesting-condition tracking act's input. */
export interface MeetSbpConditionInput {
  condition: string;
  metAt?: string;
}

/** The forfeiture act's input. */
export interface ForfeitSbpGrantInput {
  forfeitDate?: string;
}

/** The vesting act's input. */
export interface VestSbpGrantInput {
  vestDate?: string;
}

/** The cash-settled remeasurement act's input. */
export interface RemeasureSbpGrantInput {
  measurementDate: string;
  newFairValue: string;
  evidence: string;
}

/** One schedule-view row (the disclosures-read plane's projection). */
export interface SbpScheduleRowView {
  seq: number;
  periodStart: string;
  vestingDate: string;
  amount: string;
  posted: boolean;
  /** The posted slice journal's own entry no (present when posted — the
   * engine's own row, the auditability trail). */
  entryNo: string | null;
}

/** The schedule view (GET /api/v1/ifrs/sbp/grants/:id/schedule — the
 * vesting-schedule view on ifrs.sbp.manage): the D-06 contract's own
 * rows with their posted/pending flags + the recognized/remaining
 * totals + the conditions tracking (all derived from the ENGINE'S OWN
 * JOURNALS, never a second posting ledger). */
export interface SbpScheduleView {
  grantCode: string;
  planCode: string;
  settlementType: store.SbpSettlementType;
  grantDate: string;
  vestingStartDate: string | null;
  vestingEndDate: string | null;
  vestingMonths: number;
  units: string;
  fairValuePerUnit: string;
  /** The grant's own fair value (units × the grant-date fair value per
   * unit, at 4dp — the schedule's own total). */
  grantFairValue: string;
  status: store.SbpGrantStatus;
  /** Σ the posted slice amounts (the engine's OWN journals). */
  recognizedTotal: string;
  remainingTotal: string;
  complete: boolean;
  conditions: { type: string; description: string; met: boolean; metAt: string | null }[];
  rows: readonly SbpScheduleRowView[];
  /** The cash-settled liability fold (the cash class only — the
   * remeasurement plane's own starting point + the runs count). */
  liabilityCarrying: string | null;
  remeasurementRunCount: number;
}

/** The recognition act's own result (the row + the engine's journal). */
export interface SbpRecognizeResult {
  grant: store.SbpGrantRow;
  plan: store.SbpPlanRow;
  row: SbpVestingRow;
  journalEntryId: string;
  entryNo: string | null;
}

/** The forfeiture act's own result. */
export interface SbpForfeitResult {
  grant: store.SbpGrantRow;
  plan: store.SbpPlanRow;
  journalEntryId: string | null;
  entryNo: string | null;
  /** The reversal's own amount — the posted expense of the UNVESTED
   * slices (Σ the engine's OWN journals; ZERO when every posted slice is
   * already vested — the vested slices NEVER reverse). */
  reversalTotal: string;
  /** The posted slices that were ALREADY VESTED at the forfeit date —
   * their journals NEVER reverse (zero residue). */
  vestedSlicesKept: number;
  /** The schedule rows that never post (the remaining schedule's
   * unposted arm — closed by the FORFEITED terminal). */
  unpostedRowsClosed: number;
}

/** The remeasurement act's own result (the run + the computation — the
 * W-305 shape verbatim). */
export interface SbpRemeasureResult {
  grant: store.SbpGrantRow;
  plan: store.SbpPlanRow;
  journalEntryId: string;
  entryNo: string | null;
  seq: number;
  computation: SbpRemeasurementComputation;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

@Injectable()
export class SbpService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every SBP
    // journal rides the STANDING PostingService (the G-79 suite's own
    // pattern — imported + injected, never re-implemented, never a
    // direct journal INSERT).
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- the plan register ------------------------------------------------------

  /** THE PLAN AUTHORING ACT: the settlement class + the vesting terms +
   * the conditions ladder; the row lands DRAFT (the register's honest
   * ladder — the grants issue only on the ACTIVE register). */
  async createPlan(input: CreateSbpPlanInput, actorId: string | null): Promise<store.SbpPlanRow> {
    const code = sbpCodeFloor(input.code, "plan");
    const name = input.name.trim();
    if (name.length === 0 || name.length > 160) {
      throw new SbpPlanInputInvalidError("the plan name is 1…160 characters");
    }
    const nameAr =
      input.nameAr === undefined || input.nameAr === null
        ? null
        : input.nameAr.trim() === ""
          ? null
          : input.nameAr.trim();
    if (nameAr !== null && nameAr.length > 160) {
      throw new SbpPlanInputInvalidError("the plan's Arabic name is at most 160 characters");
    }
    const description = input.description.trim();
    if (description.length === 0 || description.length > 2_000) {
      throw new SbpPlanInputInvalidError("the description is 1…2000 characters");
    }
    sbpSettlementFloor(input.settlementType);
    if (!Number.isInteger(input.vestingMonths) || input.vestingMonths < 1 || input.vestingMonths > SBP_VESTING_MAX_MONTHS) {
      throw new SbpPlanInputInvalidError(
        `the vesting period is an integer 1…${String(SBP_VESTING_MAX_MONTHS)} months`,
      );
    }
    const vestingConditions = sbpVestingConditionsFloor(input.vestingConditions);
    if (await store.findSbpPlanByCode(code) !== undefined) {
      throw new SbpPlanCodeConflictError(code);
    }
    const plan = await store.insertSbpPlan({
      code,
      name,
      nameAr,
      description,
      settlementType: input.settlementType,
      vestingMonths: input.vestingMonths,
      vestingConditions,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.sbp_plan_created",
      entityType: "sbp_plan",
      entityId: plan.id,
      actorId: actorId ?? undefined,
      after: {
        code: plan.code,
        settlementType: plan.settlementType,
        vestingMonths: plan.vestingMonths,
        vestingConditions: plan.vestingConditions,
      },
    });
    return plan;
  }

  /** The guarded DRAFT → ACTIVE flip (the plan's grants issue only on
   * the ACTIVE register). */
  async activatePlan(planId: string, actorId: string | null): Promise<store.SbpPlanRow> {
    const plan = await store.findSbpPlanById(planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(planId);
    }
    if (plan.status !== "DRAFT") {
      throw new SbpPlanStatusInvalidError(plan.status, "DRAFT (the activation act)");
    }
    const active = await store.markSbpPlanActive(planId);
    if (active === undefined) {
      throw new SbpPlanStatusInvalidError(plan.status, "DRAFT (the activation act)");
    }
    await this.audit.record({
      action: "ifrs.sbp_plan_activated",
      entityType: "sbp_plan",
      entityId: planId,
      actorId: actorId ?? undefined,
      before: { status: plan.status, version: plan.version },
      after: { status: active.status, version: active.version },
    });
    return active;
  }

  /** The RETIRED terminal (the D-03 register law — an UPDATE, never a
   * delete): the in-flight floor first — a plan with DRAFT/ACTIVE grants
   * never retires (the register would strand live grants). */
  async retirePlan(planId: string, actorId: string | null): Promise<store.SbpPlanRow> {
    const plan = await store.findSbpPlanById(planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(planId);
    }
    if (plan.status === "RETIRED") {
      throw new SbpPlanStatusInvalidError(plan.status, "DRAFT or ACTIVE (the retire act)");
    }
    const board = await store.listSbpPlans();
    const row = board.find((entry) => entry.id === planId);
    if (row !== undefined && row.inFlightCount > 0) {
      throw new SbpPlanRetiresInFlightError({ planId, inFlight: row.inFlightCount });
    }
    const retired = await store.markSbpPlanRetired(planId);
    if (retired === undefined) {
      throw new SbpPlanStatusInvalidError(plan.status, "DRAFT or ACTIVE (the retire act)");
    }
    await this.audit.record({
      action: "ifrs.sbp_plan_retired",
      entityType: "sbp_plan",
      entityId: planId,
      actorId: actorId ?? undefined,
      before: { status: plan.status, version: plan.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  /** THE PLANS BOARD — the tenant's own plan register with the grant
   * counts (the in-flight count gates the retire act). */
  async listPlans(): Promise<store.SbpPlanBoardRow[]> {
    return store.listSbpPlans();
  }

  /** The plan read (the register's own row + the grant counts). */
  async plan(planId: string): Promise<store.SbpPlanBoardRow> {
    const board = await store.listSbpPlans();
    const row = board.find((entry) => entry.id === planId);
    if (row === undefined) {
      throw new SbpPlanNotFoundError(planId);
    }
    return row;
  }

  // -- the grant register ------------------------------------------------------

  /**
   * THE GRANT ISSUANCE ACT (**THE D-05 WORKSHEET LAW**): the grant-date
   * fair value per unit from SOURCE-EVIDENCED model inputs — every
   * valuation input carries its name, its value, and its cited evidence
   * (the typed refusal with ZERO writes on an un-evidenced input — no
   * fabricated prices ever post) + the grant's own NOT-NULL source
   * evidence + the employee link (the payroll register's own row, the
   * read-only probe) + the vesting window (grant date + the plan's
   * months, day-clamped). The row lands DRAFT (the first recognition
   * slice flips it ACTIVE — the grants recognize precedent).
   */
  async issueGrant(input: IssueSbpGrantInput, actorId: string | null): Promise<store.SbpGrantRow> {
    const code = sbpCodeFloor(input.code, "grant");
    const plan = await store.findSbpPlanById(input.planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(input.planId);
    }
    if (plan.status !== "ACTIVE") {
      throw new SbpPlanStatusInvalidError(
        plan.status,
        "ACTIVE (the grant issuance — the plan's grants issue only on the active register)",
      );
    }
    const employee = await store.findSbpEmployee(input.employeeId);
    if (employee === undefined) {
      throw new SbpEmployeeNotFoundError(input.employeeId);
    }
    const grantDate = sbpIsoDateFloor(input.grantDate, "grantDate");
    const units = sbpUnitsFloor(input.units);
    const fairValuePerUnit = sbpFairValueFloor(input.fairValuePerUnit);
    // **THE D-05 MODEL-INPUTS LAW** — the sourced worksheet floor.
    const modelInputs = sbpModelInputsFloor(input.modelInputs);
    const evidence = sbpGrantEvidenceFloor(input.evidence, plan.code);
    if (await store.findSbpGrantByCode(code) !== undefined) {
      throw new SbpGrantCodeConflictError(code);
    }
    const grant = await store.insertSbpGrant({
      code,
      planId: plan.id,
      employeeId: employee.id,
      grantDate,
      units,
      fairValuePerUnit,
      modelInputs,
      sourceEvidence: evidence,
      vestingStartDate: grantDate,
      vestingEndDate: grantAddMonthsClamped(grantDate, plan.vestingMonths),
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.sbp_grant_issued",
      entityType: "sbp_grant",
      entityId: grant.id,
      actorId: actorId ?? undefined,
      after: {
        code: grant.code,
        planCode: plan.code,
        employeeId: grant.employeeId,
        settlementType: plan.settlementType,
        grantDate,
        units,
        fairValuePerUnit,
        modelInputs,
        vestingStartDate: grant.vestingStartDate,
        vestingEndDate: grant.vestingEndDate,
      },
    });
    return grant;
  }

  /** The DRAFT-only close-out terminal (a never-recognized grant leaves
   * ZERO journals behind — the honest retire; the recognized grant's
   * undo is the forfeiture reversal, never a silent retire). */
  async retireGrant(grantId: string, actorId: string | null): Promise<store.SbpGrantRow> {
    const grant = await store.findSbpGrantById(grantId);
    if (grant === undefined) {
      throw new SbpGrantNotFoundError(grantId);
    }
    if (grant.status !== "DRAFT") {
      throw new SbpGrantStatusInvalidError(grant.status, "DRAFT (the close-out terminal)");
    }
    const retired = await store.markSbpGrantRetired(grantId);
    if (retired === undefined) {
      throw new SbpGrantStatusInvalidError(grant.status, "DRAFT (the close-out terminal)");
    }
    await this.audit.record({
      action: "ifrs.sbp_grant_retired",
      entityType: "sbp_grant",
      entityId: grantId,
      actorId: actorId ?? undefined,
      before: { status: grant.status, version: grant.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  /** THE GRANTS BOARD — the tenant's own grant register with the plan
   * join + the posted-slice progress fold (the engine's OWN journals). */
  async listGrants(): Promise<store.SbpGrantBoardRow[]> {
    return store.listSbpGrants();
  }

  /** THE SCHEDULE VIEW (the disclosures-read plane): the D-06 contract's
   * own rows with their posted/pending flags + the recognized/remaining
   * totals + the conditions tracking + the cash-settled liability fold
   * (the cash class only). */
  async grantSchedule(grantId: string): Promise<SbpScheduleView> {
    const grant = await store.findSbpGrantById(grantId);
    if (grant === undefined) {
      throw new SbpGrantNotFoundError(grantId);
    }
    const plan = await store.findSbpPlanById(grant.planId);
    if (plan === undefined) {
      // The impossible anomaly (the composite FK holds the pair) —
      // surfaced typed, never a silent best-effort.
      throw new SbpPlanNotFoundError(grant.planId);
    }
    const schedule = computeSbpVestingSchedule({
      grantDate: grant.grantDate,
      units: grant.units,
      fairValuePerUnit: grant.fairValuePerUnit,
      vestingMonths: plan.vestingMonths,
    });
    const posted = await store.listPostedSbpSlices(grantId);
    const entryNoBySeq = new Map(posted.map((row) => [row.seq, row.entryNo]));
    const postedSeqs = new Set(posted.map((row) => row.seq));
    const recognizedTotal = posted.reduce(
      (sum, row) => sum.plus(new Decimal(row.amount)),
      new Decimal(0),
    );
    const grantFairValue = computeSbpGrantFairValue(grant.units, grant.fairValuePerUnit);
    const metConditions = new Map(grant.conditionsMet.map((row) => [row.condition, row.metAt]));
    const complete = postedSeqs.size === schedule.length;
    const liabilityFold =
      plan.settlementType === "CASH_SETTLED" ? await store.foldSbpLiability(grantId) : null;
    return {
      grantCode: grant.code,
      planCode: plan.code,
      settlementType: plan.settlementType,
      grantDate: grant.grantDate,
      vestingStartDate: grant.vestingStartDate,
      vestingEndDate: grant.vestingEndDate,
      vestingMonths: plan.vestingMonths,
      units: grant.units,
      fairValuePerUnit: grant.fairValuePerUnit,
      grantFairValue,
      status: grant.status,
      recognizedTotal: recognizedTotal.toFixed(4),
      remainingTotal: new Decimal(grantFairValue).minus(recognizedTotal).toFixed(4),
      complete,
      conditions: plan.vestingConditions.map((condition) => ({
        type: condition.type,
        description: condition.description,
        // THE SERVICE CONDITION is satisfied by the COMPLETED vesting
        // period (the machine's own law); the performance/market
        // conditions are the recorded facts on the conditions_met ladder.
        met:
          (condition.type === "SERVICE" && complete) || metConditions.has(condition.description),
        metAt: metConditions.get(condition.description) ?? null,
      })),
      rows: schedule.map((row) => ({
        seq: row.seq,
        periodStart: row.periodStart,
        vestingDate: row.vestingDate,
        amount: row.amount,
        posted: postedSeqs.has(row.seq),
        entryNo: entryNoBySeq.get(row.seq) ?? null,
      })),
      liabilityCarrying: liabilityFold === null ? null : liabilityFold.carrying,
      remeasurementRunCount: liabilityFold === null ? 0 : liabilityFold.runCount,
    };
  }

  /**
   * **THE D-06 MANUAL-FALLBACK VESTING LADDER** — the expense
   * recognition over the vesting schedule, ONE row at a time (the 068
   * schedule engine, when it lands, drives the SAME
   * computeSbpVestingSchedule rows through the SAME seam — zero
   * journal-shape changes): **THE G-86 VESTING-SLICE LINE SHAPE** — DR
   * the purpose-mapped SBP_EXPENSE · CR the purpose-mapped
   * SBP_EQUITY_RESERVE (equity-settled) / SBP_LIABILITY (cash-settled),
   * both legs the SAME slice amount (Σ DR == Σ CR EXACTLY), the source
   * `sbp_grant:{id}:recognize_{seq}` INV-013 single-use per row. The
   * first slice flips the grant DRAFT → ACTIVE in the SAME ambient
   * transaction (the grants recognize precedent — a failed posting rolls
   * the flip back with it).
   */
  async recognizeGrant(
    grantId: string,
    input: RecognizeSbpGrantInput,
    actorId: string | null,
  ): Promise<SbpRecognizeResult> {
    const grant = await store.findSbpGrantById(grantId);
    if (grant === undefined) {
      throw new SbpGrantNotFoundError(grantId);
    }
    if (grant.status !== "DRAFT" && grant.status !== "ACTIVE") {
      throw new SbpGrantStatusInvalidError(
        grant.status,
        "DRAFT or ACTIVE (the recognition ladder — a FORFEITED grant's remaining schedule is closed, a VESTED grant's schedule is complete)",
      );
    }
    const plan = await store.findSbpPlanById(grant.planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(grant.planId);
    }
    const schedule = computeSbpVestingSchedule({
      grantDate: grant.grantDate,
      units: grant.units,
      fairValuePerUnit: grant.fairValuePerUnit,
      vestingMonths: plan.vestingMonths,
    });
    const posted = await store.listPostedSbpSlices(grantId);
    const postedSeqs = new Set(posted.map((row) => row.seq));
    let seq: number;
    if (input.seq === undefined) {
      // THE NEXT PENDING ROW — the manual ladder's own step.
      const next = schedule.find((row) => !postedSeqs.has(row.seq));
      if (next === undefined) {
        throw new SbpScheduleCompleteError(grant.code, schedule.length);
      }
      seq = next.seq;
    } else {
      if (!Number.isInteger(input.seq) || input.seq < 1 || input.seq > schedule.length) {
        throw new SbpScheduleSeqInvalidError(input.seq, schedule.length);
      }
      seq = input.seq;
    }
    const row = schedule[seq - 1]!;
    const baseCurrency = await ownTenantBaseCurrency();
    const fairValue = computeSbpGrantFairValue(grant.units, grant.fairValuePerUnit);
    const spec: JournalSpec = {
      source: { docType: SBP_SOURCE_TYPE, docId: grantId, operation: sbpRecognizeOperation(seq) },
      entryDate: sbpIsoDateFloor(input.date ?? row.vestingDate, "recognitionDate"),
      reference: grant.code,
      description: {
        en: `SBP grant ${grant.code} — vesting-slice expense ${String(seq)}/${String(schedule.length)} (the ${plan.settlementType} plan ${plan.code}; the grant-date fair value ${grant.units} × ${grant.fairValuePerUnit} = ${fairValue}; the manual recognition ladder over the 068 schedule interface — the SAME journals both paths)`.slice(
          0,
          2_000,
        ),
        ar: `مصروف دفعة استحقاق ${String(seq)} من ${String(schedule.length)} — منحة ${grant.code} (خطة ${plan.code})`,
      },
      currency: baseCurrency,
      lines: buildSbpVestingSliceLines(grant, plan, row),
    };
    const postedJournal = await this.posting.post(spec, { postedBy: actorId });
    let grantAfter = grant;
    if (grant.status === "DRAFT") {
      // THE FIRST SLICE — the journal + the DRAFT → ACTIVE flip in ONE
      // ambient transaction (zero partial states).
      const flipped = await store.markSbpGrantActive(grantId);
      if (flipped !== undefined) {
        grantAfter = flipped;
      }
    }
    await this.audit.record({
      action: "ifrs.sbp_grant_recognized",
      entityType: "sbp_grant",
      entityId: grantId,
      actorId: actorId ?? undefined,
      before: { status: grant.status, version: grant.version },
      after: {
        status: grantAfter.status,
        version: grantAfter.version,
        seq,
        settlementType: plan.settlementType,
        vestingDate: row.vestingDate,
        amount: row.amount,
        journalEntryId: postedJournal.journalEntryId,
        entryNo: postedJournal.entryNo,
      },
    });
    return {
      grant: grantAfter,
      plan,
      row,
      journalEntryId: postedJournal.journalEntryId,
      entryNo: postedJournal.entryNo,
    };
  }

  /**
   * **THE VESTING-CONDITION TRACKING ACT** — the per-grant state machine's
   * own recording plane: the conditions_met ladder grows one recorded
   * fact at a time (the append-only discipline — a met condition is a
   * fact once recorded). The recorded condition must sit on the PLAN's
   * own conditions ladder (never a free-text condition); the SERVICE
   * condition never records here (it is satisfied by the completed
   * vesting period — the vesting act's own law).
   */
  async meetGrantCondition(
    grantId: string,
    input: MeetSbpConditionInput,
    actorId: string | null,
  ): Promise<store.SbpGrantRow> {
    const grant = await store.findSbpGrantById(grantId);
    if (grant === undefined) {
      throw new SbpGrantNotFoundError(grantId);
    }
    if (grant.status !== "DRAFT" && grant.status !== "ACTIVE") {
      throw new SbpGrantStatusInvalidError(
        grant.status,
        "DRAFT or ACTIVE (the vesting-condition tracking)",
      );
    }
    const plan = await store.findSbpPlanById(grant.planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(grant.planId);
    }
    const condition = input.condition.trim();
    if (condition.length === 0 || condition.length > 300) {
      throw new SbpConditionUnknownError({ condition: input.condition, planCode: plan.code });
    }
    if (!plan.vestingConditions.some((row) => row.description === condition)) {
      throw new SbpConditionUnknownError({ condition, planCode: plan.code });
    }
    const already = grant.conditionsMet.find((row) => row.condition === condition);
    if (already !== undefined) {
      throw new SbpConditionAlreadyMetError({ condition, metAt: already.metAt });
    }
    const metAt = sbpIsoDateFloor(input.metAt ?? todayIso(), "metAt");
    const updated = await store.appendSbpConditionMet(grantId, [
      ...grant.conditionsMet,
      { condition, metAt },
    ]);
    if (updated === undefined) {
      throw new SbpGrantStatusInvalidError(
        grant.status,
        "DRAFT or ACTIVE (the vesting-condition tracking)",
      );
    }
    await this.audit.record({
      action: "ifrs.sbp_grant_condition_met",
      entityType: "sbp_grant",
      entityId: grantId,
      actorId: actorId ?? undefined,
      before: { conditionsMet: grant.conditionsMet },
      after: { condition, metAt, conditionsMet: updated.conditionsMet },
    });
    return updated;
  }

  /**
   * **THE VESTING ACT** — the state machine's positive terminal (ACTIVE →
   * VESTED): the COMPLETE schedule (every row posted through the engine)
   * + EVERY plan condition met (the SERVICE condition is satisfied by
   * the completed vesting period; the performance/market conditions are
   * recorded facts). The terminal is an UPDATE (the D-03 register law);
   * no journal posts (the expense was recognized over the schedule's
   * own journals — the vesting fact is the register's own act).
   */
  async vestGrant(
    grantId: string,
    input: VestSbpGrantInput,
    actorId: string | null,
  ): Promise<store.SbpGrantRow> {
    const grant = await store.findSbpGrantById(grantId);
    if (grant === undefined) {
      throw new SbpGrantNotFoundError(grantId);
    }
    if (grant.status !== "ACTIVE") {
      throw new SbpGrantStatusInvalidError(grant.status, "ACTIVE (the vesting act)");
    }
    const plan = await store.findSbpPlanById(grant.planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(grant.planId);
    }
    const schedule = computeSbpVestingSchedule({
      grantDate: grant.grantDate,
      units: grant.units,
      fairValuePerUnit: grant.fairValuePerUnit,
      vestingMonths: plan.vestingMonths,
    });
    const posted = await store.listPostedSbpSlices(grantId);
    const postedSeqs = new Set(posted.map((row) => row.seq));
    const metConditions = new Set(grant.conditionsMet.map((row) => row.condition));
    const unmet = plan.vestingConditions
      .filter((condition) => condition.type !== "SERVICE" && !metConditions.has(condition.description))
      .map((condition) => condition.description);
    if (postedSeqs.size < schedule.length || unmet.length > 0) {
      throw new SbpVestingIncompleteError({
        code: grant.code,
        posted: postedSeqs.size,
        rows: schedule.length,
        unmet,
      });
    }
    const flipped = await store.markSbpGrantVested(grantId);
    if (flipped === undefined) {
      throw new SbpGrantStatusInvalidError(grant.status, "ACTIVE (the vesting act)");
    }
    await this.audit.record({
      action: "ifrs.sbp_grant_vested",
      entityType: "sbp_grant",
      entityId: grantId,
      actorId: actorId ?? undefined,
      before: { status: grant.status, version: grant.version },
      after: {
        status: flipped.status,
        version: flipped.version,
        vestDate: sbpIsoDateFloor(input.vestDate ?? todayIso(), "vestDate"),
        postedSlices: postedSeqs.size,
        conditionsMet: flipped.conditionsMet,
      },
    });
    return flipped;
  }

  /**
   * **THE FORFEITURE ACT — THE REVERSAL OF THE REMAINING SCHEDULE**: ONE
   * reversal journal through the standing engine that reverses the
   * posted expense of the UNVESTED slices (the posted rows whose
   * VESTING DATES have not yet passed at the forfeit date — the
   * remaining schedule's posted arm: DR the credit leg [the equity
   * reserve / the cash-settled liability] · CR SBP_EXPENSE) and the
   * FORFEITED terminal closes the remaining unposted rows (further
   * recognize calls refuse typed). **THE VESTED-SLICE LAW — ZERO
   * RESIDUE ON ALREADY-VESTED SLICES**: a posted slice whose vesting
   * date has passed is VESTED — its journal NEVER reverses; when every
   * posted slice is already vested the act is the honest terminal flip
   * with ZERO journals (a zero journal never posts). The DRAFT arm
   * refuses typed (nothing posted to reverse — the close-out is the
   * retire act), the VESTED terminal never forfeits.
   */
  async forfeitGrant(
    grantId: string,
    input: ForfeitSbpGrantInput,
    actorId: string | null,
  ): Promise<SbpForfeitResult> {
    const grant = await store.findSbpGrantById(grantId);
    if (grant === undefined) {
      throw new SbpGrantNotFoundError(grantId);
    }
    if (grant.status === "DRAFT") {
      throw new SbpForfeitureFlipsRecognitionError({ grantId, status: grant.status });
    }
    if (grant.status !== "ACTIVE") {
      throw new SbpGrantStatusInvalidError(grant.status, "ACTIVE (the forfeiture act)");
    }
    const plan = await store.findSbpPlanById(grant.planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(grant.planId);
    }
    const schedule = computeSbpVestingSchedule({
      grantDate: grant.grantDate,
      units: grant.units,
      fairValuePerUnit: grant.fairValuePerUnit,
      vestingMonths: plan.vestingMonths,
    });
    const vestingDateBySeq = new Map(schedule.map((row) => [row.seq, row.vestingDate]));
    const forfeitDate = sbpIsoDateFloor(input.forfeitDate ?? todayIso(), "forfeitDate");
    const posted = await store.listPostedSbpSlices(grantId);
    // THE VESTED-SLICE LAW: a posted slice is VESTED at the forfeit date
    // iff its vesting date has passed — those NEVER reverse; the
    // UNVESTED posted slices (a future vesting date) are the reversal's
    // own arm (the engine's OWN journal amounts, never a re-derivation).
    const unvested = posted.filter(
      (row) => (vestingDateBySeq.get(row.seq) ?? "") > forfeitDate,
    );
    const vestedKept = posted.length - unvested.length;
    const reversalTotal = unvested.reduce(
      (sum, row) => sum.plus(new Decimal(row.amount)),
      new Decimal(0),
    );
    const baseCurrency = await ownTenantBaseCurrency();
    let journalEntryId: string | null = null;
    let entryNo: string | null = null;
    if (reversalTotal.greaterThan(0)) {
      const reversalPurpose =
        plan.settlementType === "EQUITY_SETTLED"
          ? G86_PURPOSES.sbpEquityReserve
          : G86_PURPOSES.sbpLiability;
      const spec: JournalSpec = {
        source: { docType: SBP_SOURCE_TYPE, docId: grantId, operation: "forfeit" },
        entryDate: forfeitDate,
        reference: grant.code,
        description: {
          en: `SBP grant ${grant.code} forfeited — the remaining schedule reversed (the ${String(unvested.length)} unvested posted slice(s) ${reversalTotal.toFixed(4)} reversed through the engine; the ${String(vestedKept)} vested slice(s) NEVER reverse; ${String(schedule.length - posted.length)} unposted row(s) closed)`.slice(
            0,
            2_000,
          ),
          ar: `مصادرة منحة ${grant.code} — عكس الجدول المتبقي (${String(unvested.length)} دفعة غير مستحقة عُكست عبر المحرك)`,
        },
        currency: baseCurrency,
        lines: [
          {
            purpose: reversalPurpose,
            direction: "DEBIT",
            amount: reversalTotal.toFixed(4),
            memo: {
              en: `SBP forfeiture — the unvested slices reversed — ${grant.code}`,
              ar: `مصادرة المدفوعات — عكس الدفعات غير المستحقة — ${grant.code}`,
            },
          },
          {
            purpose: G86_PURPOSES.sbpExpense,
            direction: "CREDIT",
            amount: reversalTotal.toFixed(4),
            memo: {
              en: `SBP expense reversed on forfeiture — ${grant.code}`,
              ar: `عكس مصروف المدفوعات عند المصادرة — ${grant.code}`,
            },
          },
        ],
      };
      const postedJournal = await this.posting.post(spec, { postedBy: actorId });
      journalEntryId = postedJournal.journalEntryId;
      entryNo = postedJournal.entryNo;
    }
    const flipped = await store.markSbpGrantForfeited(grantId);
    if (flipped === undefined) {
      throw new SbpGrantStatusInvalidError(grant.status, "ACTIVE (the forfeiture act)");
    }
    await this.audit.record({
      action: "ifrs.sbp_grant_forfeited",
      entityType: "sbp_grant",
      entityId: grantId,
      actorId: actorId ?? undefined,
      before: { status: grant.status, version: grant.version },
      after: {
        status: flipped.status,
        version: flipped.version,
        forfeitDate,
        unvestedSlicesReversed: unvested.length,
        reversalTotal: reversalTotal.toFixed(4),
        vestedSlicesKept: vestedKept,
        unpostedRowsClosed: schedule.length - posted.length,
        journalEntryId,
        entryNo,
      },
    });
    return {
      grant: flipped,
      plan,
      journalEntryId,
      entryNo,
      reversalTotal: reversalTotal.toFixed(4),
      vestedSlicesKept: vestedKept,
      unpostedRowsClosed: schedule.length - posted.length,
    };
  }

  /**
   * **THE CASH-SETTLED REMEASUREMENT ACT** (the W-305 ladder verbatim):
   * the liability-class grant remeasured to its new fair value with the
   * movement through P&L, ONE journal per run through the standing
   * engine (the source key `sbp_grant:{id}:remeasure_{seq}` — the next
   * seq = the standing runs + 1, a concurrent double-run falling to the
   * INV-013 unique index as the final belt); the liability fold (the
   * engine's OWN journals: Σ the posted liability-leg movements) is the
   * run's own starting point. **THE IFRS 2.13 LAW** — an equity-settled
   * grant is NEVER remeasured after the grant date: the typed refusal
   * with ZERO residue, firing BEFORE the input floors (the W-305 law's
   * own ordering); the D-05 evidence law + the no-op refusal at the
   * floors.
   */
  async remeasureGrant(
    grantId: string,
    input: RemeasureSbpGrantInput,
    actorId: string | null,
  ): Promise<SbpRemeasureResult> {
    const grant = await store.findSbpGrantById(grantId);
    if (grant === undefined) {
      throw new SbpGrantNotFoundError(grantId);
    }
    if (grant.status !== "ACTIVE") {
      throw new SbpGrantStatusInvalidError(
        grant.status,
        "ACTIVE (the cash-settled remeasurement — the liability runs on the live arm)",
      );
    }
    const plan = await store.findSbpPlanById(grant.planId);
    if (plan === undefined) {
      throw new SbpPlanNotFoundError(grant.planId);
    }
    // **THE IFRS 2.13 LAW** — the equity-settled grant NEVER remeasured
    // after the grant date (the grant-date fair value is final, its
    // settlement stays in equity): the typed refusal with ZERO residue —
    // no journal, no run, the liability fold untouched. The law fires
    // BEFORE the input floors: an equity-settled grant refuses even a
    // malformed remeasurement attempt.
    if (plan.settlementType === "EQUITY_SETTLED") {
      throw new SbpEquitySettledRemeasureError({ grantId, code: grant.code });
    }
    // THE INPUT FLOORS (the canonical amount + the ISO measurement date
    // + the D-05 evidence citation).
    const newFairValue = sbpRemeasurementAmountFloor(input.newFairValue);
    const measurementDate = sbpRemeasurementDateFloor(input.measurementDate);
    const evidence = sbpRemeasurementEvidenceFloor(input.evidence, grantId);
    // THE LIABILITY FOLD — Σ the posted liability-leg movements over the
    // engine's OWN journals (never a second derivation).
    const fold = await store.foldSbpLiability(grantId);
    const computation = computeSbpRemeasurement({
      currentCarrying: fold.carrying,
      newFairValue,
    });
    // THE NO-OP REFUSAL (the EclRunNoOpError class): a new fair value
    // equal to the current carrying is the typed refusal — a zero
    // journal never posts.
    if (computation.direction === "UNCHANGED") {
      throw new SbpRemeasurementNoOpError(grant.code, computation.currentCarrying);
    }
    const seq = fold.runCount + 1;
    const spec: JournalSpec = {
      source: { docType: SBP_SOURCE_TYPE, docId: grantId, operation: sbpRemeasureOperation(seq) },
      entryDate: measurementDate,
      reference: grant.code,
      description: {
        en: `SBP cash-settled remeasurement — ${grant.code} (the liability ${computation.previousCarrying} → ${computation.newFairValue}; the remeasurement ${computation.pnlEffect === "LOSS" ? "loss" : "gain"} ${new Decimal(computation.delta).abs().toFixed(4)} through profit or loss; the cited evidence: ${evidence})`.slice(
          0,
          2_000,
        ),
        ar: `إعادة قياس المدفوعات النقدية — ${grant.code} (القيمة العادلة الجديدة ${computation.newFairValue} عبر الأرباح والخسائر)`,
      },
      currency: await ownTenantBaseCurrency(),
      lines: buildSbpRemeasurementLines(grant, computation),
    };
    const postedJournal = await this.posting.post(spec, { postedBy: actorId });
    await this.audit.record({
      action: "ifrs.sbp_grant_remeasured",
      entityType: "sbp_grant",
      entityId: grantId,
      actorId: actorId ?? undefined,
      before: {
        code: grant.code,
        status: grant.status,
        version: grant.version,
        carrying: computation.previousCarrying,
      },
      after: {
        code: grant.code,
        seq,
        journalEntryId: postedJournal.journalEntryId,
        entryNo: postedJournal.entryNo,
        previousCarrying: computation.previousCarrying,
        newFairValue: computation.newFairValue,
        delta: computation.delta,
        pnlEffect: computation.pnlEffect,
        currentCarrying: computation.currentCarrying,
        evidence,
      },
    });
    return {
      grant,
      plan,
      journalEntryId: postedJournal.journalEntryId,
      entryNo: postedJournal.entryNo,
      seq,
      computation,
    };
  }
}
