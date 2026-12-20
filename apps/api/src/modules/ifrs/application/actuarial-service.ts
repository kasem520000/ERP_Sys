/**
 * PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19) — THE ACTUARIAL-ASSUMPTIONS
 * SERVICE: the versioned assumption register's own application service —
 * **THE VERSIONED SOURCED REGISTER (D-05)** + **THE APPEND-ONLY RUN-HISTORY
 * BOARD (D-03)** + **THE ±REASONABLE-SHIFT SENSITIVITY DISCLOSURE** (the
 * master plan's W-308 row; the sbp W-306 register precedents + the W-307
 * computation surface consumed READ-ONLY — NO new tables, NO new migrations:
 * the wave over the 0262 actuarial_assumptions + actuarial_runs pair).
 *
 * - `createAssumptionVersion` — **THE AUTHORING ACT**: the discount rate ·
 *   the salary growth · the mortality-table citation · the turnover —
 *   EVERY rate SOURCED (the D-05 evidence reference on the whole row: an
 *   unsourced version is the typed refusal, never a fabricated rate — the
 *   ecl_rates/BR-113 class verbatim); lands DRAFT (a version row is born
 *   un-activated; the one-active law is reached only through the
 *   superseding act).
 * - `activateAssumptionVersion` — **THE ONE-ACTIVE SUPERSEDE ACT**: the
 *   plan's currently-ACTIVE version RETIRES (an UPDATE, never a delete)
 *   and this DRAFT activates — TWO ordered statements on the same ambient
 *   tenant transaction, with 0262 §2's partial unique index
 *   `uq_actuarial_assumptions_plan_active` as the law's own final belt.
 *   **THE SUPERSEDE ORDER LAW**: a superseding version is a NEW row with a
 *   strictly later effective_from (the migration's own letter — the
 *   version walk stays time-ordered).
 * - `retireAssumptionVersion` — the RETIRED terminal (an UPDATE, never a
 *   delete; a DRAFT that never activated retires directly, the ACTIVE
 *   version being withdrawn leaves the plan honestly assumption-less —
 *   the W-307 run act then refuses typed, never a guessed rate).
 * - `assumptionBoard`/`activeAssumption` — the version-walk board (the
 *   disclosure's own axis) + the plan's ACTIVE version read.
 * - `runBoard`/`run` — **THE APPEND-ONLY RUN-HISTORY BOARD (D-03)**: the
 *   read plane over actuarial_runs + the persisted sensitivity_results
 *   column — this service NEVER mutates history (a run row is a fact;
 *   re-runs are NEW rows, never edits).
 *
 * **THE ±SENSITIVITY DISCLOSURE (the pure fold, exported for the unit
 * battery + the W-307 run act)**: `computeActuarialSensitivity` — ±reasonable
 * shifts per assumption (the discount rate · the salary growth · the
 * mortality · the turnover), each shift carrying the actuary's MEASURED
 * closing DBO under the shifted assumption (the D-05 sourced figure — the
 * engine never fabricates an elasticity model, the register computes it
 * never advises) and EVERY shift recomputed into a full plan-position
 * estimate **VIA THE W-307 COMPUTATION SURFACE** (the injected
 * `recompute` — `computeDbPlanRun` itself, consumed READ-ONLY the way
 * W-307 consumed the payroll feed: imported + called, never
 * re-implemented; the injection keeps the module graph acyclic — the
 * depcruise no-circular law). The disclosure rides THE RUN INSERT (the
 * append-only ledger is INSERT + SELECT only, so the ±sensitivity write
 * happens exactly once, at the fact's own birth, never edited
 * afterwards — W-307 left the column shipping `[]`, this wave owns the
 * write).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import {
  ActuarialAssumptionCodeConflictError,
  ActuarialAssumptionCodeInvalidError,
  ActuarialAssumptionEvidenceRequiredError,
  ActuarialAssumptionInputInvalidError,
  ActuarialAssumptionNotFoundError,
  ActuarialAssumptionStatusInvalidError,
  ActuarialAssumptionVersionOrderError,
  ActuarialRunNotFoundError,
  ActuarialSensitivityEvidenceRequiredError,
  ActuarialSensitivityInputInvalidError,
  DbPlanNotFoundError,
  DbPlanStatusInvalidError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/db-plans.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The assumption register's code shape floor (0262 §2's varchar(40) + the
 * uq pair's own tenant-unique reading — the RelatedPartyCodeShape class). */
export const ACTUARIAL_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The canonical rate shape (nonnegative, at most six decimals — 0262 §2's
 * numeric(9,6), never a JS float). */
const RATE_SHAPE = /^\d{1,6}(?:\.\d{1,6})?$/;

/** The canonical measured-amount shape (nonnegative, at most four
 * decimals — 0262 §3's numeric(19,4)). */
const AMOUNT_SHAPE = /^\d{1,15}(?:\.\d{1,4})?$/;

/** The rate band's own bound (0262 §2's CHECK — the schema is the final
 * belt; the service floor mirrors it BEFORE the insert). */
const RATE_BAND_MAX = 100;

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip proof, the W-307 floor's own law). */
const ISO_DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** The assumption kinds 0262 §2's own columns name (the disclosure's own
 * axis — every kind a RATE except the mortality citation). */
export const ACTUARIAL_ASSUMPTION_KINDS = [
  "DISCOUNT_RATE",
  "SALARY_GROWTH",
  "MORTALITY",
  "TURNOVER",
] as const;

export type ActuarialAssumptionKind = (typeof ACTUARIAL_ASSUMPTION_KINDS)[number];

/** The sensitivity arm's own direction vocabulary (the ±pair law's own
 * axis). */
export const SENSITIVITY_DIRECTIONS = ["UP", "DOWN"] as const;

export type SensitivityDirection = (typeof SENSITIVITY_DIRECTIONS)[number];

function actuarialIsoDateFloor(value: string, field: string): string {
  const trimmed = value.trim();
  if (!ISO_DATE_SHAPE.test(trimmed)) {
    throw new ActuarialAssumptionInputInvalidError(
      `the ${field} '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new ActuarialAssumptionInputInvalidError(
      `the ${field} '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return trimmed;
}

/** The assumption register's code shape floor (the versions + the runs). */
export function actuarialCodeFloor(code: string): string {
  const trimmed = code.trim();
  if (!ACTUARIAL_CODE_SHAPE.test(trimmed)) {
    throw new ActuarialAssumptionCodeInvalidError(code);
  }
  return trimmed;
}

/** The canonical rate floor (a nonnegative decimal ≤ the 0262 §2 band, at
 * most six decimals — the schema's CHECK is the final belt). */
export function actuarialRateFloor(rate: string, field: string): string {
  const trimmed = rate.trim();
  if (!RATE_SHAPE.test(trimmed)) {
    throw new ActuarialAssumptionInputInvalidError(
      `the ${field} '${rate}' is not a canonical decimal rate (nonnegative, at most six decimals)`,
    );
  }
  if (new Decimal(trimmed).greaterThan(RATE_BAND_MAX)) {
    throw new ActuarialAssumptionInputInvalidError(
      `the ${field} '${rate}' is outside the 0…100 band (0262 §2's own CHECK — the schema is the final belt)`,
    );
  }
  return trimmed;
}

// -- the ±sensitivity disclosure (the pure fold over the W-307 surface) -------

/** The sensitivity disclosure's own input (one ±reasonable-shift arm — the
 * actuary's shifted assumption value + the MEASURED closing DBO under that
 * shift: the D-05 sourced figures, never a fabricated elasticity model). */
export interface ActuarialSensitivityArmInput {
  kind: ActuarialAssumptionKind;
  direction: SensitivityDirection;
  /** The shifted assumption value: a canonical rate for the three numeric
   * kinds · the shifted mortality-table citation for MORTALITY. */
  shiftedValue: string;
  /** The actuary's measured closing DBO under the shifted assumption (the
   * D-05 sourced figure). */
  measuredDbO: string;
}

/** The sensitivity block as it rides the valuation run act's input. */
export interface ActuarialSensitivityInput {
  /** The actuary's cited ±shift basis (e.g. "±1 percentage point on every
   * rate assumption; the next-generation mortality table"). */
  basis: string;
  /** **THE D-05 EVIDENCE LAW** — the cited valuation-report sensitivity
   * table (the measured DBO under each shift is the actuary's sourced
   * figure). */
  evidence: string;
  arms: ActuarialSensitivityArmInput[];
}

/** One recomputed plan-position estimate (the disclosure's own output —
 * every figure the W-307 computation surface's own recompute, Decimal-exact
 * at 4dp). */
export interface ActuarialSensitivityArmResult {
  kind: ActuarialAssumptionKind;
  direction: SensitivityDirection;
  /** The shifted assumption value (echoed — the disclosure is
   * self-contained). */
  assumptionValue: string;
  /** The actuary's measured closing DBO under the shift (the D-05 input,
   * echoed). */
  measuredDbO: string;
  /** The recomputed net interest (the shifted discount rate × the run's own
   * opening liability — the engine's own computation). */
  netInterest: string;
  /** The recomputed remeasurement (the balancing actuarial gain/loss under
   * the shifted assumption). */
  remeasurement: string;
  remeasurementDirection: "LOSS" | "GAIN" | "NONE";
  /** The recomputed closing position (== the measured DBO under the shift —
   * the invariant holds by construction). */
  closingPosition: string;
  /** The arm's net-interest delta vs the run's own baseline. */
  deltaNetInterest: string;
  /** The arm's remeasurement delta vs the run's own baseline. */
  deltaRemeasurement: string;
}

/** The persisted disclosure's own shape (0262 §3's sensitivity_results —
 * self-contained + reproducible: the frozen baseline + the arms carry
 * everything the pure fold needs to re-derive every figure). */
export interface ActuarialSensitivityDisclosure {
  basis: string;
  evidence: string;
  baseline: {
    discountRate: string;
    salaryGrowthRate: string;
    mortalityTable: string;
    turnoverRate: string;
    sourceEvidence: string;
    openingDbLiability: string;
    serviceCost: string;
    netInterest: string;
    remeasurement: string;
    closingDbO: string;
  };
  arms: ActuarialSensitivityArmResult[];
}

/** The W-307 computation surface's own recompute signature (the injected
 * seam — `computeDbPlanRun` itself: consumed READ-ONLY, never
 * re-implemented; the parameter keeps the module graph acyclic per the
 * depcruise no-circular law). */
export interface DbPlanRecomputeSurface {
  (input: {
    openingDbLiability: string;
    discountRate: string;
    serviceCost: string;
    closingDbO: string;
  }): {
    netInterest: string;
    remeasurement: string;
    remeasurementDirection: "LOSS" | "GAIN" | "NONE";
    closingDbO: string;
  };
}

/** The consumed assumption's own baseline (the run's frozen figures + the
 * version's own rates — the disclosure's own anchor). */
export interface SensitivityBaseline {
  discountRate: string;
  salaryGrowthRate: string;
  mortalityTable: string;
  turnoverRate: string;
  sourceEvidence: string;
  openingDbLiability: string;
  serviceCost: string;
  netInterest: string;
  remeasurement: string;
  closingDbO: string;
}

/** The numeric kinds' own baseline-value probe (the direction-consistency
 * law's own axis). */
function baselineValueForKind(
  baseline: SensitivityBaseline,
  kind: ActuarialAssumptionKind,
): string | null {
  if (kind === "DISCOUNT_RATE") return baseline.discountRate;
  if (kind === "SALARY_GROWTH") return baseline.salaryGrowthRate;
  if (kind === "TURNOVER") return baseline.turnoverRate;
  return null; // MORTALITY carries a citation, never a numeric shift
}

/**
 * **THE ±REASONABLE-SHIFT SENSITIVITY DISCLOSURE — the pure fold (IAS 19's
 * own sensitivity disclosure)**: every arm (an assumption kind × an UP/DOWN
 * direction) carries the actuary's MEASURED closing DBO under the shifted
 * assumption (the D-05 sourced figure — the engine never fabricates an
 * elasticity model), and EVERY arm is recomputed into a full plan-position
 * estimate **VIA THE W-307 COMPUTATION SURFACE** (the injected `recompute` —
 * `computeDbPlanRun` itself): the shifted discount rate × the run's own
 * opening liability for the net interest, the balancing remeasurement, and
 * the closing position == the measured DBO under the shift (the closing
 * invariant holds by construction on every arm).
 *
 * THE FLOORS (each a typed refusal — never a silently-dropped arm):
 * - the arm vocabulary (the four assumption kinds × the UP/DOWN directions)
 *   + the canonical shapes (a numeric rate for the three rate kinds, a
 *   1…160 citation for the mortality table, a nonnegative ≤4dp measured
 *   DBO);
 * - **THE SYMMETRIC ±PAIR LAW** — every assumption present carries BOTH its
 *   directions (exactly one arm per kind × direction; a lone direction is
 *   an incomplete disclosure);
 * - **THE DIRECTION-CONSISTENCY LAW** — for the numeric kinds, an UP shift
 *   is numerically above the consumed baseline and a DOWN shift below it
 *   (the mortality citation carries its shift in the basis note).
 */
export function computeActuarialSensitivity(input: {
  /** The run act's own plan id (the typed evidence refusal's own plane). */
  planId: string;
  baseline: SensitivityBaseline;
  sensitivity: ActuarialSensitivityInput;
  recompute: DbPlanRecomputeSurface;
}): ActuarialSensitivityDisclosure {
  const { baseline, sensitivity, recompute } = input;
  // THE BLOCK FLOORS — the basis note + THE D-05 EVIDENCE LAW.
  const basis = sensitivity.basis.trim();
  if (basis.length === 0 || basis.length > 2_000) {
    throw new ActuarialSensitivityInputInvalidError(
      "the shift basis is 1…2000 characters (the actuary's cited ±shift policy)",
    );
  }
  const evidence = sensitivity.evidence.trim();
  if (evidence.length === 0 || evidence.length > 2_000) {
    throw new ActuarialSensitivityEvidenceRequiredError(input.planId);
  }
  if (!Array.isArray(sensitivity.arms) || sensitivity.arms.length < 2 || sensitivity.arms.length > 8) {
    throw new ActuarialSensitivityInputInvalidError(
      "the disclosure carries 2…8 arms (at least one complete ± pair; at most the four assumption kinds × the two directions)",
    );
  }
  const seen = new Set<string>();
  for (const arm of sensitivity.arms) {
    if (!ACTUARIAL_ASSUMPTION_KINDS.includes(arm.kind)) {
      throw new ActuarialSensitivityInputInvalidError(
        `the arm kind '${String(arm.kind)}' is not one of the assumption kinds (${ACTUARIAL_ASSUMPTION_KINDS.join(" · ")})`,
      );
    }
    if (!SENSITIVITY_DIRECTIONS.includes(arm.direction)) {
      throw new ActuarialSensitivityInputInvalidError(
        `the arm direction '${String(arm.direction)}' is not one of UP/DOWN`,
      );
    }
    const key = `${arm.kind}:${arm.direction}`;
    if (seen.has(key)) {
      throw new ActuarialSensitivityInputInvalidError(
        `the arm ${key} appears more than once (exactly one arm per assumption kind × direction)`,
      );
    }
    seen.add(key);
    // THE SHIFTED VALUE'S OWN SHAPE — a canonical rate for the numeric
    // kinds, a citation for the mortality table.
    const shiftedValue = arm.shiftedValue.trim();
    if (arm.kind === "MORTALITY") {
      if (shiftedValue.length === 0 || shiftedValue.length > 160) {
        throw new ActuarialSensitivityInputInvalidError(
          "the MORTALITY arm's shifted table citation is 1…160 characters (a table citation, never a fabricated rate)",
        );
      }
    } else {
      actuarialRateFloor(
        arm.shiftedValue,
        `${arm.kind} ${arm.direction} shifted value`,
      );
      // THE DIRECTION-CONSISTENCY LAW — the numeric kinds carry honest
      // directions (the baseline value is the consumed version's own).
      const baselineValue = baselineValueForKind(baseline, arm.kind);
      if (baselineValue !== null) {
        const shifted = new Decimal(shiftedValue);
        const base = new Decimal(baselineValue);
        if (arm.direction === "UP" && !shifted.greaterThan(base)) {
          throw new ActuarialSensitivityInputInvalidError(
            `the ${arm.kind} UP arm's shifted value '${shiftedValue}' is not above the consumed baseline '${baselineValue}' (an UP shift is numerically above the baseline)`,
          );
        }
        if (arm.direction === "DOWN" && !shifted.lessThan(base)) {
          throw new ActuarialSensitivityInputInvalidError(
            `the ${arm.kind} DOWN arm's shifted value '${shiftedValue}' is not below the consumed baseline '${baselineValue}' (a DOWN shift is numerically below the baseline)`,
          );
        }
      }
    }
    // THE MEASURED DBO'S OWN SHAPE (the actuary's sourced figure).
    const measuredDbO = arm.measuredDbO.trim();
    if (!AMOUNT_SHAPE.test(measuredDbO)) {
      throw new ActuarialSensitivityInputInvalidError(
        `the ${arm.kind} ${arm.direction} arm's measured closing DBO '${String(arm.measuredDbO)}' is not a nonnegative amount with at most four decimals (the actuary's sourced figure)`,
      );
    }
  }
  // THE SYMMETRIC ±PAIR LAW — every kind present carries BOTH directions.
  for (const kind of ACTUARIAL_ASSUMPTION_KINDS) {
    if (seen.has(`${kind}:UP`) !== seen.has(`${kind}:DOWN`)) {
      throw new ActuarialSensitivityInputInvalidError(
        `the ${kind} arm appears with one direction only — every assumption present carries BOTH its UP and its DOWN shift (the symmetric ±pair law)`,
      );
    }
  }
  // THE RECOMPUTE — every arm a full plan-position estimate via the W-307
  // computation surface (read-only reuse: the same opening + the same
  // service cost; the shifted discount rate on the DISCOUNT_RATE arms; the
  // actuary's measured DBO under the shift).
  const arms: ActuarialSensitivityArmResult[] = sensitivity.arms.map((arm) => {
    const recomputed = recompute({
      openingDbLiability: baseline.openingDbLiability,
      discountRate: arm.kind === "DISCOUNT_RATE" ? arm.shiftedValue.trim() : baseline.discountRate,
      serviceCost: baseline.serviceCost,
      closingDbO: arm.measuredDbO.trim(),
    });
    return {
      kind: arm.kind,
      direction: arm.direction,
      assumptionValue: arm.shiftedValue.trim(),
      measuredDbO: arm.measuredDbO.trim(),
      netInterest: recomputed.netInterest,
      remeasurement: recomputed.remeasurement,
      remeasurementDirection: recomputed.remeasurementDirection,
      closingPosition: recomputed.closingDbO,
      deltaNetInterest: new Decimal(recomputed.netInterest)
        .minus(new Decimal(baseline.netInterest))
        .toFixed(4),
      deltaRemeasurement: new Decimal(recomputed.remeasurement)
        .minus(new Decimal(baseline.remeasurement))
        .toFixed(4),
    };
  });
  return {
    basis,
    evidence,
    baseline: {
      discountRate: baseline.discountRate,
      salaryGrowthRate: baseline.salaryGrowthRate,
      mortalityTable: baseline.mortalityTable,
      turnoverRate: baseline.turnoverRate,
      sourceEvidence: baseline.sourceEvidence,
      openingDbLiability: baseline.openingDbLiability,
      serviceCost: baseline.serviceCost,
      netInterest: baseline.netInterest,
      remeasurement: baseline.remeasurement,
      closingDbO: baseline.closingDbO,
    },
    arms,
  };
}

// -- the input shapes ----------------------------------------------------------

/** The authoring act's input (the wire carries the loose zod shape; the
 * floors here hold the real validation). */
export interface CreateActuarialAssumptionInput {
  code: string;
  effectiveFrom: string;
  discountRate: string;
  salaryGrowthRate: string;
  mortalityTable: string;
  turnoverRate: string;
  /** **THE D-05 SOURCED-RATE LAW** — every rate's cited source. */
  sourceEvidence: string;
}

@Injectable()
export class ActuarialService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  // -- the versioned sourced register (D-05) -----------------------------------

  /**
   * **THE AUTHORING ACT** — the discount rate · the salary growth · the
   * mortality-table citation · the turnover, EVERY rate SOURCED (the D-05
   * evidence reference on the whole row; an unsourced version is the typed
   * refusal, never a fabricated rate); lands DRAFT — the one-active law is
   * reached only through the superseding act.
   */
  async createAssumptionVersion(
    planId: string,
    input: CreateActuarialAssumptionInput,
    actorId: string | null,
  ): Promise<store.ActuarialAssumptionRow> {
    // THE PLAN PLANE — the register's honest not-found + the wind-down law
    // (a CLOSED/RETIRED plan accepts no new assumption versions).
    const plan = await store.findDbPlanById(planId);
    if (plan === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    if (plan.status !== "DRAFT" && plan.status !== "ACTIVE") {
      throw new DbPlanStatusInvalidError(
        plan.status,
        "DRAFT or ACTIVE (the assumption authoring act — a CLOSED/RETIRED plan accepts no new versions, the wind-down law)",
      );
    }
    // THE INPUT FLOORS.
    const code = actuarialCodeFloor(input.code);
    const effectiveFrom = actuarialIsoDateFloor(input.effectiveFrom, "effective-from date");
    const discountRate = actuarialRateFloor(input.discountRate, "discount rate");
    const salaryGrowthRate = actuarialRateFloor(input.salaryGrowthRate, "salary growth rate");
    const turnoverRate = actuarialRateFloor(input.turnoverRate, "turnover rate");
    const mortalityTable = input.mortalityTable.trim();
    if (mortalityTable.length === 0 || mortalityTable.length > 160) {
      throw new ActuarialAssumptionInputInvalidError(
        "the mortality table citation is 1…160 characters (a cited table, never a fabricated rate)",
      );
    }
    // **THE D-05 SOURCED-RATE LAW** — unsourced → the typed refusal.
    const sourceEvidence = input.sourceEvidence.trim();
    if (sourceEvidence.length === 0 || sourceEvidence.length > 2_000) {
      throw new ActuarialAssumptionEvidenceRequiredError(planId);
    }
    if ((await store.findActuarialAssumptionByCode(code)) !== undefined) {
      throw new ActuarialAssumptionCodeConflictError(code);
    }
    const assumption = await store.insertActuarialAssumptionDraft({
      code,
      planId,
      effectiveFrom,
      discountRate,
      salaryGrowthRate,
      mortalityTable,
      turnoverRate,
      sourceEvidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.actuarial_assumption_created",
      entityType: "actuarial_assumption",
      entityId: assumption.id,
      actorId: actorId ?? undefined,
      after: {
        code,
        planCode: plan.code,
        effectiveFrom,
        discountRate,
        salaryGrowthRate,
        mortalityTable,
        turnoverRate,
      },
    });
    return assumption;
  }

  /**
   * **THE ONE-ACTIVE SUPERSEDE ACT** — the plan's currently-ACTIVE version
   * RETIRES (an UPDATE, never a delete) and this DRAFT activates, on the
   * same ambient tenant transaction; **THE SUPERSEDE ORDER LAW**: the
   * activating version carries a strictly later effective_from than the
   * ACTIVE version it supersedes (the version walk stays time-ordered).
   */
  async activateAssumptionVersion(
    assumptionId: string,
    actorId: string | null,
  ): Promise<store.ActuarialAssumptionRow> {
    const assumption = await store.findActuarialAssumptionById(assumptionId);
    if (assumption === undefined) {
      throw new ActuarialAssumptionNotFoundError(assumptionId);
    }
    if (assumption.status !== "DRAFT") {
      throw new ActuarialAssumptionStatusInvalidError(
        assumption.status,
        "DRAFT (the supersede act — a RETIRED version never re-enters, the honest ladder)",
      );
    }
    // **THE SUPERSEDE ORDER LAW** — a superseding version is a NEW row with
    // a strictly later effective_from (the migration's own letter).
    const active = await store.findActiveActuarialAssumption(assumption.planId);
    if (active !== undefined && assumption.effectiveFrom <= active.effectiveFrom) {
      throw new ActuarialAssumptionVersionOrderError({
        code: assumption.code,
        effectiveFrom: assumption.effectiveFrom,
        activeFrom: active.effectiveFrom,
        activeCode: active.code,
      });
    }
    const activated = await store.supersedeActuarialAssumption(assumptionId, assumption.planId);
    if (activated === undefined) {
      // a concurrent act moved the row — the honest refusal, never a
      // silent overwrite (the partial unique index is the final belt)
      throw new ActuarialAssumptionStatusInvalidError(
        "DRAFT",
        "DRAFT (the supersede act — the row moved concurrently; the one-active partial index is the law's own final belt)",
      );
    }
    await this.audit.record({
      action: "ifrs.actuarial_assumption_activated",
      entityType: "actuarial_assumption",
      entityId: assumptionId,
      actorId: actorId ?? undefined,
      before: { status: assumption.status, version: assumption.version },
      after: {
        status: activated.status,
        version: activated.version,
        superseded: active === undefined ? null : { code: active.code, id: active.id },
      },
    });
    return activated;
  }

  /** The guarded RETIRED terminal (an UPDATE, never a delete — the honest
   * close-out: a DRAFT that never activated retires directly; the ACTIVE
   * version's withdrawal leaves the plan honestly assumption-less — the
   * W-307 run act then refuses typed, never a guessed rate). */
  async retireAssumptionVersion(
    assumptionId: string,
    actorId: string | null,
  ): Promise<store.ActuarialAssumptionRow> {
    const assumption = await store.findActuarialAssumptionById(assumptionId);
    if (assumption === undefined) {
      throw new ActuarialAssumptionNotFoundError(assumptionId);
    }
    if (assumption.status !== "DRAFT" && assumption.status !== "ACTIVE") {
      throw new ActuarialAssumptionStatusInvalidError(
        assumption.status,
        "DRAFT or ACTIVE (the retire act — a RETIRED version never re-enters)",
      );
    }
    const retired = await store.retireActuarialAssumption(assumptionId);
    if (retired === undefined) {
      throw new ActuarialAssumptionStatusInvalidError(
        assumption.status,
        "DRAFT or ACTIVE (the retire act)",
      );
    }
    await this.audit.record({
      action: "ifrs.actuarial_assumption_retired",
      entityType: "actuarial_assumption",
      entityId: assumptionId,
      actorId: actorId ?? undefined,
      before: { status: assumption.status, version: assumption.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  /** **THE VERSION-WALK BOARD** — the plan's assumption history, time-ordered
   * (the disclosure's own axis: the superseded versions stay visible with
   * their RETIRED terminals, never deleted). */
  async assumptionBoard(planId: string): Promise<store.ActuarialAssumptionRow[]> {
    if ((await store.findDbPlanById(planId)) === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    return store.listActuarialAssumptions(planId);
  }

  /** The plan's ACTIVE version read (null — the honest not-yet state the
   * W-307 run act refuses typed on). */
  async activeAssumption(
    planId: string,
  ): Promise<store.ActuarialAssumptionRow | null> {
    if ((await store.findDbPlanById(planId)) === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    return (await store.findActiveActuarialAssumption(planId)) ?? null;
  }

  // -- the append-only run-history board (D-03) ---------------------------------

  /** **THE RUN-HISTORY BOARD** — the plan's append-only ledger, read
   * chronologically (every row with its frozen snapshot + its persisted
   * ±sensitivity disclosure; this service NEVER mutates history — a run
   * row is a fact, re-runs are NEW rows). */
  async runBoard(planId: string): Promise<store.ActuarialRunRow[]> {
    if ((await store.findDbPlanById(planId)) === undefined) {
      throw new DbPlanNotFoundError(planId);
    }
    return store.listActuarialRuns(planId);
  }

  /** The single run read (the persisted ±sensitivity disclosure's own
   * source; A7: unknown and foreign render identically under RLS). */
  async run(runId: string): Promise<store.ActuarialRunRow> {
    const row = await store.findActuarialRunById(runId);
    if (row === undefined) {
      throw new ActuarialRunNotFoundError(runId);
    }
    return row;
  }
}
