/**
 * PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) — THE IMPAIRMENT TEST
 * WORKFLOW (the master plan's W-290 row; the work order's deliverable
 * B — the acceptance criterion §6.5's own end-to-end):
 *
 * THE INDICATOR CHECKLIST → THE ALLOCATION STEP → THE RECOVERABLE
 * AMOUNT → THE LOSS POSTING → THE CAPPED REVERSAL:
 *
 * - `createTest` — **THE AUTHORING/WORKSHEET ACT** (ifrs.impairment.
 *   manage at the route): the IAS 36.12 indicator checklist as the
 *   CLOSED typed vocabulary (the standard's own external + internal
 *   sources — every indicator recorded present/absent or the typed
 *   refusal with ZERO writes, the «no checklist» failure pack) + the
 *   exactly-one-target shape law (ASSET → the asset ref; CGU/GOODWILL
 *   → the CGU ref, 0250's own CHECK) + the carrying fold (the asset's
 *   register basis − its accumulated impairment; the CGU's Σ members
 *   + Σ goodwill — the D-07 empty-capable register reads honestly) +
 *   **THE RECOVERABLE AMOUNT** (FVCTS: the tenant's evidenced figure ·
 *   VIU: the documented cash-flow projections discounted at the
 *   evidenced rate — the 053 forecasting feed's own projection shape,
 *   the tenant's own documented numbers with source evidence; **at
 *   least one leg or the typed refusal**; **the recoverable = the
 *   HIGHER of the two**, IAS 36.6's own definition) + the computed
 *   impairment (max(carrying − recoverable, 0)) + the PROPOSED
 *   allocation ladder (goodwill first, then pro-rata by carrying —
 *   IAS 36.104's own order). The row lands DRAFT — the worksheet; NO
 *   posting (the D-05 worksheet mode: the measurement is recorded, the
 *   posting waits for the approver).
 * - `postTest` — **THE COMPLETION/POSTING ACT** (ifrs.impairment.
 *   approve at the route): the SoD floor (the worksheet's own author
 *   never posts it — the D-15 pair's second arm) + the double-post
 *   guard (a worksheet posts exactly once; a re-test is a NEW
 *   worksheet — the no-last-write-wins law) + the fresh re-derivation
 *   (the current membership + carrying at the posting act's own
 *   moment) + **THE LOSS POSTING through the STANDING engine** (DR
 *   IMPAIRMENT_LOSS · CR ACCUMULATED_IMPAIRMENT at the loss — the
 *   0256 purpose pair, the golden G-81 shape; NEVER the category
 *   FA/ACCUM accounts, so the RC-10 register↔GL algebra stays intact
 *   by construction; source impairment_test:{worksheetId}:post,
 *   INV-013 single-use) — **ZERO PARTIAL WRITES: the journal, the
 *   COMPLETED fact row (the append-only ledger's own INSERT — the
 *   posting and the test status land in ONE transaction, the ambient
 *   UoW's own law: a failed posting rolls the row back with it), and
 *   the goodwill rows' accumulated adjustments all ride the same
 *   transaction**. A no-loss measurement (recoverable ≥ carrying)
 *   completes WITHOUT a journal — the honest no-impairment fact.
 * - `reverseTest` — **THE BR-109 CAPPED REVERSAL** (ifrs.impairment.
 *   approve at the route): a FRESH re-measurement against the prior
 *   posted test (the recoverable inputs re-entered with their D-05
 *   evidence) — the recovery posts through the engine (DR
 *   ACCUMULATED_IMPAIRMENT · CR IMPAIRMENT_LOSS, the golden G-82
 *   shape) **LIMITED TO the accumulated-impairment balance** (the
 *   carrying-value-absent-impairment — IAS 36.114's own letter): an
 *   above-cap recovery REFUSES typed, never a silent clamp; the
 *   recovery allocation rides the capped pro-rata ladder (each member
 *   never above its own accumulated balance); the reversal fact row is
 *   a NEW row on the append-only ledger (a re-test is a fact, never
 *   an edit).
 *
 * THE D-04 POSTING-ENGINE MONOPOLY: every IAS 36 journal rides the
 * STANDING PostingService (the G-79 suite's own pattern — imported +
 * injected, never re-implemented, never a direct journal INSERT).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { findAssetExtension } from "../infrastructure/asset-extensions.store";
import { currentBasis } from "../../fixed_assets/application/current-basis";
import { cguMembersCarrying, type CguMemberRow } from "./cgu-service";
import * as cguStore from "../infrastructure/cgu.store";
import * as store from "../infrastructure/impairment.store";
import type {
  ImpairmentAllocationRow,
  ImpairmentChecklist,
  ImpairmentTestType,
} from "../infrastructure/impairment.store";
import {
  AssetExtensionNotFoundError,
  CguNotFoundError,
  ImpairmentAmountInvalidError,
  ImpairmentChecklistIncompleteError,
  ImpairmentChecklistInvalidError,
  ImpairmentEvidenceRequiredError,
  ImpairmentReversalCapExceededError,
  ImpairmentSodRefusedError,
  ImpairmentTestNotFoundError,
  ImpairmentTestStateError,
} from "../domain/ifrs-errors";

// -- the pure validation floors (exported for the unit battery) ---------------

/**
 * IAS 36.12's own indicators as the CLOSED typed checklist vocabulary
 * (the standard's own framework — the D-05 law's framework side: the
 * criteria are the standard's, the assessment the tenant's own —
 * every indicator recorded PRESENT or ABSENT, never a required-present
 * floor: the annual-test discipline records the all-absent assessment
 * honestly):
 * - MARKET_VALUE_DECLINE — a significant decline in market value
 *   (IAS 36.12(a)(i), external);
 * - ADVERSE_ENVIRONMENT_CHANGE — significant adverse changes in
 *   technological, market, economic, or legal environment (IAS
 *   36.12(a)(ii), external);
 * - INTEREST_RATE_INCREASE — an increase in market interest rates
 *   likely to affect the discount rate (IAS 36.12(a)(iii), external);
 * - CARRYING_EXCEEDS_MARKET_CAP — the carrying amount of net assets
 *   exceeds the market capitalization (IAS 36.12(a)(iv), external);
 * - OBSOLESCENCE_OR_DAMAGE — evidence of obsolescence or physical
 *   damage (IAS 36.12(b)(i), internal);
 * - ADVERSE_USE_CHANGE — significant adverse changes in the extent or
 *   manner of use, or the physical condition (IAS 36.12(b)(ii),
 *   internal — planned discontinuation, restructuring, disposal);
 * - WORSE_THAN_EXPECTED_PERFORMANCE — internal reporting evidence the
 *   economic performance is worse than expected (IAS 36.12(b)(iii),
 *   internal).
 */
export const IMPAIRMENT_INDICATOR_CODES = [
  "MARKET_VALUE_DECLINE",
  "ADVERSE_ENVIRONMENT_CHANGE",
  "INTEREST_RATE_INCREASE",
  "CARRYING_EXCEEDS_MARKET_CAP",
  "OBSOLESCENCE_OR_DAMAGE",
  "ADVERSE_USE_CHANGE",
  "WORSE_THAN_EXPECTED_PERFORMANCE",
] as const;

export type ImpairmentIndicatorCode = (typeof IMPAIRMENT_INDICATOR_CODES)[number];

/** Money: a non-negative decimal at most 4dp (ADR-0009 — never a
 * binary float; the canonical wire shape). */
const AMOUNT_SHAPE = /^\d+(\.\d{1,4})?$/;

/** A signed money shape (a net cash-flow projection row may carry a
 * net-outflow period — the honest shape, the VIU's own fold decides). */
const SIGNED_AMOUNT_SHAPE = /^-?\d+(\.\d{1,4})?$/;

/** The 0256 purpose pair (the posting legs' own resolution — the
 * engine's account_purposes seam, the 0254/0255 precedents). */
export const IMPAIRMENT_LOSS_PURPOSE = "IMPAIRMENT_LOSS";
export const ACCUMULATED_IMPAIRMENT_PURPOSE = "ACCUMULATED_IMPAIRMENT";

/** The posting source's own docType (the INV-013 key component). */
export const IMPAIRMENT_SOURCE_TYPE = "impairment_test";

/** The test code's shape floor (the worksheets' and facts' own codes —
 * the related-party/grants code class). */
export const IMPAIRMENT_CODE_SHAPE = /^[A-Z0-9._-]{2,34}$/;

/**
 * The indicator checklist's own shape floor: {items: [{code, present}]}
 * over the closed IAS 36.12 vocabulary — unknown codes, duplicates, or
 * a malformed shape refuse typed, never a silent best-effort parse
 * (the HfsCriteriaFloor pattern verbatim).
 */
export function impairmentChecklistFloor(value: unknown): ImpairmentChecklist {
  if (value === null || value === undefined) {
    return { items: [] };
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new ImpairmentChecklistInvalidError(
      "the checklist object is {items: […]} (the jsonb column's own shape)",
    );
  }
  const items = (value as { items?: unknown }).items;
  if (items === undefined) {
    return { items: [] };
  }
  if (!Array.isArray(items)) {
    throw new ImpairmentChecklistInvalidError("items is an array of indicator rows");
  }
  const seen = new Set<string>();
  const rows: store.ImpairmentIndicatorItem[] = [];
  for (const item of items) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new ImpairmentChecklistInvalidError("every indicator row is an object");
    }
    const row = item as { code?: unknown; present?: unknown };
    if (
      typeof row.code !== "string" ||
      !(IMPAIRMENT_INDICATOR_CODES as readonly string[]).includes(row.code)
    ) {
      throw new ImpairmentChecklistInvalidError(
        `the indicator code '${String(row.code)}' is not a member of the closed IAS 36 vocabulary (${IMPAIRMENT_INDICATOR_CODES.join(" · ")})`,
      );
    }
    if (typeof row.present !== "boolean") {
      throw new ImpairmentChecklistInvalidError(
        `the indicator ${row.code} carries its present/absent flag (a boolean)`,
      );
    }
    if (seen.has(row.code)) {
      throw new ImpairmentChecklistInvalidError(
        `the indicator ${row.code} appears twice — every indicator exactly once`,
      );
    }
    seen.add(row.code);
    rows.push({ code: row.code, present: row.present });
  }
  return { items: rows };
}

/**
 * **THE COMPLETENESS DERIVATION** — the IAS 36 gate's own fold: every
 * indicator of the closed vocabulary recorded (present or absent — the
 * framework is the standard's own, the assessment the tenant's). The
 * missing + unrecorded lists feed the typed refusal (never a silent
 * partial pass).
 */
export function impairmentChecklistGap(checklist: ImpairmentChecklist): {
  missing: string[];
  unrecorded: string[];
  complete: boolean;
} {
  const byCode = new Map(checklist.items.map((item) => [item.code, item.present] as const));
  const missing: string[] = [];
  const unrecorded: string[] = [];
  for (const code of IMPAIRMENT_INDICATOR_CODES) {
    if (!byCode.has(code)) {
      missing.push(code);
    } else if (typeof byCode.get(code) !== "boolean") {
      unrecorded.push(code);
    }
  }
  return { missing, unrecorded, complete: missing.length === 0 && unrecorded.length === 0 };
}

/** **THE D-05 EVIDENCE FLOOR** at the IAS 36 plane: the FVCTS figure,
 * the VIU discount rate, and the projection set each carry their cited
 * source — absent/blank is the typed refusal, zero writes (the
 * worksheet mode refuses to post without it — no fabricated rates or
 * assumptions, ever). */
export function impairmentEvidenceFloor(evidence: string | null | undefined, label: string): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new ImpairmentEvidenceRequiredError(label);
  }
  return trimmed;
}

/** The non-negative money floor (≤4dp — the canonical wire shape). */
export function impairmentAmountFloor(value: string, field: string): string {
  const trimmed = value.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new ImpairmentAmountInvalidError(
      `the ${field} '${value}' must be a non-negative decimal with at most four decimals`,
    );
  }
  return trimmed;
}

/** The signed money floor (the VIU projection rows — a net-outflow
 * period is the honest shape). */
export function impairmentSignedAmountFloor(value: string, field: string): string {
  const trimmed = value.trim();
  if (!SIGNED_AMOUNT_SHAPE.test(trimmed)) {
    throw new ImpairmentAmountInvalidError(
      `the ${field} '${value}' must be a signed decimal with at most four decimals`,
    );
  }
  return trimmed;
}

/** The VIU projection set's own shape (the 053 forecasting feed's
 * projection row shape: the period index + the net cash flow — the
 * tenant's own documented numbers with source evidence). */
export interface ViuProjectionInput {
  period: number;
  netCashFlow: string;
}

/** The VIU measurement's own input (the documented projections + the
 * evidenced discount rate + the optional 053 forecast document
 * reference the projections derive from). */
export interface ViuInput {
  projections: ViuProjectionInput[];
  discountRate: string;
  evidence: string;
  forecastRef?: string | null;
}

/** The discount-rate floor: a positive decimal ≤ 2 with at most 6dp
 * (the annual fraction — 0 < r ≤ 2; a rate outside the band refuses
 * typed, never a guessed default). */
export function impairmentDiscountRateFloor(rate: string): string {
  const trimmed = rate.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(trimmed)) {
    throw new ImpairmentAmountInvalidError(
      `the discount rate '${rate}' must be a positive decimal fraction with at most six decimals (e.g. 0.0875 — the annual rate, never a percent)`,
    );
  }
  const parsed = new Decimal(trimmed);
  if (parsed.lessThanOrEqualTo(0) || parsed.greaterThan(2)) {
    throw new ImpairmentAmountInvalidError(
      `the discount rate '${rate}' is outside the 0 < rate ≤ 2 band (an annual decimal fraction — never a percent figure)`,
    );
  }
  return trimmed;
}

/**
 * **THE VIU FOLD** (the pure discounting — IAS 36.9's own present
 * value: Σ net_cf_t / (1 + r)^t over the projection periods): each
 * term carries the exact decimal arithmetic (decimal.js 34-digit
 * precision, never a JS float), the total rounds HALF_UP at 4dp; a
 * negative result is the typed refusal (a value in use below zero is
 * a measurement error, never a posted negative).
 */
export function viuOf(projections: ViuProjectionInput[], discountRate: string): string {
  const rate = impairmentDiscountRateFloor(discountRate);
  if (projections.length === 0) {
    throw new ImpairmentAmountInvalidError(
      "the value-in-use needs at least one projection period (the documented cash-flow projections the discounting folds)",
    );
  }
  const seen = new Set<number>();
  let total = new Decimal(0);
  for (const projection of [...projections].sort((left, right) => left.period - right.period)) {
    if (!Number.isInteger(projection.period) || projection.period < 1 || projection.period > 50) {
      throw new ImpairmentAmountInvalidError(
        `the projection period ${String(projection.period)} must be an integer 1…50 (the period index the discounting powers)`,
      );
    }
    if (seen.has(projection.period)) {
      throw new ImpairmentAmountInvalidError(
        `the projection period ${String(projection.period)} appears twice — every period exactly once`,
      );
    }
    seen.add(projection.period);
    const flow = new Decimal(impairmentSignedAmountFloor(projection.netCashFlow, "netCashFlow"));
    const factor = new Decimal(1).plus(new Decimal(rate)).pow(projection.period);
    total = total.plus(flow.div(factor));
  }
  if (total.isNegative()) {
    throw new ImpairmentAmountInvalidError(
      `the value in use of the projection set is negative (${total.toFixed(4)}) — the present value of the net cash flows cannot be below zero`,
    );
  }
  return total.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

/**
 * **THE RECOVERABLE AMOUNT** — the higher of FVCTS and VIU (IAS 36.6's
 * own definition): at least ONE leg must stand (the typed refusal —
 * the recoverable amount needs a leg to stand on); the absent legs
 * stay null on the row (the honest record of what was measured).
 */
export function recoverableOf(
  fvlcts: string | null,
  viu: string | null,
): { recoverable: string; basis: "FVCTS" | "VIU" | "BOTH_EQUAL" } {
  if (fvlcts === null && viu === null) {
    throw new ImpairmentAmountInvalidError(
      "the recoverable amount needs at least one leg — fair value less costs of disposal or value in use (IAS 36: the higher of the two, never a measurement with no legs)",
    );
  }
  if (fvlcts === null) {
    return { recoverable: viu!, basis: "VIU" };
  }
  if (viu === null) {
    return { recoverable: fvlcts, basis: "FVCTS" };
  }
  const comparison = new Decimal(fvlcts).comparedTo(new Decimal(viu));
  if (comparison === 1) {
    return { recoverable: fvlcts, basis: "FVCTS" };
  }
  if (comparison === -1) {
    return { recoverable: viu, basis: "VIU" };
  }
  return { recoverable: fvlcts, basis: "BOTH_EQUAL" };
}

// -- the pure allocation ladders (exported for the unit battery) -------------

/** One allocation ladder member (the CGU's own population at the act:
 * the goodwill rows + the member assets, each with its test carrying
 * and — for the reversal ladder — its own accumulated balance). */
export interface LadderMember {
  kind: "ASSET" | "GOODWILL";
  id: string;
  code: string;
  carrying: string;
  /** The reversal ladder's own per-member cap (Σ posted losses − Σ
   * posted reversals; absent on the loss ladder). */
  accumulated?: string;
}

/** The test target's own carrying fold (the ASSET plane: the register
 * basis − the accumulated impairment with its own balance; the
 * CGU/GOODWILL plane: the current membership + the goodwill rows with
 * their folds). */
interface TargetFold {
  code: string;
  carrying: string;
  /** The ASSET plane's own register basis (gross − accumulated
   * depreciation — the pre-impairment carrying record). */
  registerCarrying?: string;
  /** The ASSET plane's own accumulated-impairment balance. */
  accumulated?: string;
  /** The CGU plane's current membership + goodwill rows. */
  members?: readonly CguMemberRow[];
  goodwill?: readonly store.GoodwillImpairmentRow[];
  membersCarrying?: string;
  goodwillCarrying?: string;
}

/** The Σ-of-amounts-must-be-exact helper (the house release-ladder
 * law: Σ = the amount EXACTLY — never a drifting rounding tail). */
function sumExact(amounts: readonly (string | Decimal)[]): Decimal {
  return amounts.reduce<Decimal>(
    (acc, amount) => acc.plus(typeof amount === "string" ? new Decimal(amount) : amount),
    new Decimal(0),
  );
}

function round4(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

/**
 * **THE IAS 36.104 LOSS ALLOCATION LADDER** (the CGU-level loss
 * allocation order, the standard's own letter): the loss goes to
 * GOODWILL FIRST (pro-rata by carrying among the goodwill rows), the
 * remainder to the OTHER ASSETS pro-rata by their carrying amounts
 * (never below zero — the loss never exceeds the total carrying by
 * construction: loss = carrying − recoverable ≤ carrying); the last
 * row of each rung absorbs the rounding remainder so Σ allocations =
 * the loss EXACTLY.
 */
export function lossAllocationLadder(
  loss: string,
  goodwillMembers: readonly LadderMember[],
  assetMembers: readonly LadderMember[],
): ImpairmentAllocationRow[] {
  const total = new Decimal(loss);
  if (total.lessThan(0)) {
    throw new ImpairmentAmountInvalidError("the impairment loss cannot be negative");
  }
  const rows: ImpairmentAllocationRow[] = [];
  let remaining = total;
  // RUNG 1 — GOODWILL FIRST (IAS 36.104: the goodwill absorbs the loss
  // before the other assets of the unit).
  const goodwill = goodwillMembers.filter((member) => new Decimal(member.carrying).greaterThan(0));
  const goodwillTotal = sumExact(goodwill.map((member) => member.carrying));
  if (goodwill.length > 0 && goodwillTotal.greaterThan(0)) {
    const rung = Decimal.min(remaining, goodwillTotal);
    let allocated = new Decimal(0);
    goodwill.forEach((member, index) => {
      let share: Decimal;
      if (index === goodwill.length - 1) {
        // The last row absorbs the rounding remainder.
        share = rung.minus(allocated);
      } else {
        share = new Decimal(member.carrying).times(rung).div(goodwillTotal);
        share = new Decimal(round4(share));
      }
      rows.push({
        kind: "IMPAIRMENT_LOSS",
        goodwillId: member.id,
        goodwillCode: member.code,
        amount: round4(share),
      });
      allocated = allocated.plus(share);
    });
    remaining = remaining.minus(allocated);
  }
  // RUNG 2 — THE OTHER ASSETS PRO-RATA BY CARRYING.
  const assets = assetMembers.filter((member) => new Decimal(member.carrying).greaterThan(0));
  const assetsTotal = sumExact(assets.map((member) => member.carrying));
  if (remaining.greaterThan(0)) {
    if (assets.length === 0 || assetsTotal.lessThan(remaining)) {
      // Cannot happen by construction (loss ≤ the total carrying), but
      // the honest typed refusal — never a mis-allocated ladder.
      throw new ImpairmentTestStateError(
        `the allocation ladder cannot place the remaining loss ${round4(remaining)} (the members' carrying sums to ${round4(assetsTotal)})`,
        { remaining: round4(remaining), assetsTotal: round4(assetsTotal) },
      );
    }
    let allocated = new Decimal(0);
    assets.forEach((member, index) => {
      let share: Decimal;
      if (index === assets.length - 1) {
        share = remaining.minus(allocated);
      } else {
        share = new Decimal(member.carrying).times(remaining).div(assetsTotal);
        share = new Decimal(round4(share));
      }
      rows.push({
        kind: "IMPAIRMENT_LOSS",
        assetId: member.id,
        assetCode: member.code,
        amount: round4(share),
      });
      allocated = allocated.plus(share);
    });
    remaining = remaining.minus(allocated);
  }
  const checksum = sumExact(rows.map((row) => row.amount));
  if (!checksum.eq(total)) {
    throw new ImpairmentTestStateError(
      `the allocation ladder sums to ${round4(checksum)}, not the loss ${loss} (the Σ = the amount EXACTLY law)`,
      { loss, allocated: round4(checksum) },
    );
  }
  return rows;
}

/**
 * **THE CAPPED REVERSAL LADDER** (IAS 36.122's own letter): the
 * recovery allocates to the members carrying accumulated impairment
 * pro-rata by their carrying amounts, NEVER above any member's own
 * accumulated balance (the carrying-value-absent-impairment at the
 * member plane); the capped excess redistributes among the members
 * with remaining head-room; Σ allocations = the recovery EXACTLY
 * (guaranteed by the caller's total-cap check: recovery ≤ Σ
 * accumulated).
 */
export function reversalAllocationLadder(
  recovery: string,
  members: readonly LadderMember[],
): ImpairmentAllocationRow[] {
  const total = new Decimal(recovery);
  if (total.lessThanOrEqualTo(0)) {
    throw new ImpairmentTestStateError(
      `the reversal allocation needs a positive recovery (received ${recovery})`,
      { recovery },
    );
  }
  const capped = new Map<string, Decimal>();
  const pool = members.filter((member) => new Decimal(member.accumulated ?? "0").greaterThan(0));
  const totalCap = sumExact(pool.map((member) => member.accumulated!));
  if (totalCap.lessThan(total)) {
    throw new ImpairmentReversalCapExceededError({
      target: "the allocation ladder",
      requested: recovery,
      cap: round4(totalCap),
    });
  }
  let remaining = total;
  for (let pass = 0; remaining.greaterThan(0) && pass <= pool.length + 1; pass += 1) {
    const open = pool.filter(
      (member) =>
        new Decimal(member.accumulated!).minus(capped.get(member.id) ?? new Decimal(0)).greaterThan(0),
    );
    if (open.length === 0) {
      break;
    }
    const openCapacity = sumExact(
      open.map(
        (member) =>
          new Decimal(member.accumulated!).minus(capped.get(member.id) ?? new Decimal(0)) as Decimal,
      ),
    );
    let allocatedThisPass = new Decimal(0);
    open.forEach((member, index) => {
      const memberCap = new Decimal(member.accumulated!);
      const headroom = memberCap.minus(capped.get(member.id) ?? new Decimal(0));
      let share: Decimal;
      if (index === open.length - 1) {
        // The last open member absorbs this pass's remainder.
        share = Decimal.min(remaining.minus(allocatedThisPass), headroom);
      } else {
        share = new Decimal(headroom).times(remaining).div(openCapacity);
        share = Decimal.min(new Decimal(round4(share)), headroom);
      }
      capped.set(member.id, (capped.get(member.id) ?? new Decimal(0)).plus(share));
      allocatedThisPass = allocatedThisPass.plus(share);
    });
    remaining = remaining.minus(allocatedThisPass);
  }
  const rows: ImpairmentAllocationRow[] = [];
  for (const member of pool) {
    const amount = capped.get(member.id) ?? new Decimal(0);
    if (amount.greaterThan(0)) {
      rows.push(
        member.kind === "GOODWILL"
          ? {
              kind: "REVERSAL",
              goodwillId: member.id,
              goodwillCode: member.code,
              amount: round4(amount),
            }
          : {
              kind: "REVERSAL",
              assetId: member.id,
              assetCode: member.code,
              amount: round4(amount),
            },
      );
    }
  }
  const checksum = sumExact(rows.map((row) => row.amount));
  if (!checksum.eq(total)) {
    throw new ImpairmentTestStateError(
      `the reversal ladder sums to ${round4(checksum)}, not the recovery ${recovery} (the Σ = the amount EXACTLY law)`,
      { recovery, allocated: round4(checksum) },
    );
  }
  return rows;
}

// -- the input shapes ----------------------------------------------------------

/** The authoring act's input (the checklist + the target + the
 * recoverable legs — the D-05 evidence law on every leg). */
export interface CreateTestInput {
  code: string;
  testType: string;
  assetId?: string | null;
  cguId?: string | null;
  checklist?: unknown;
  fvlcts?: { amount: string; evidence: string } | null;
  viu?: ViuInput | null;
}

/** The reversal act's input (the fresh recoverable legs with their
 * D-05 evidence — the re-measurement against the prior posted test). */
export interface ReverseTestInput {
  actDate?: string;
  fvlcts?: { amount: string; evidence: string } | null;
  viu?: ViuInput | null;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// -- the service --------------------------------------------------------------

/** One measured leg (the worksheet's own record of what stood). */
interface MeasuredLegs {
  fvlctsAmount: string | null;
  viuAmount: string | null;
  recoverableAmount: string;
  basis: string;
  evidence: { fvlcts?: string; viu?: string; forecastRef?: string | null };
}

@Injectable()
export class ImpairmentService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every IAS 36
    // measurement journal rides the STANDING PostingService (the G-79
    // suite's own pattern — imported + injected, never re-implemented,
    // never a direct journal INSERT).
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- the private floors ----------------------------------------------------

  private testTypeFloor(testType: string): ImpairmentTestType {
    if (!["ASSET", "CGU", "GOODWILL"].includes(testType)) {
      throw new ImpairmentTestStateError(
        `the test type '${testType}' is not a member of the closed vocabulary (ASSET · CGU · GOODWILL)`,
        { testType },
      );
    }
    return testType as ImpairmentTestType;
  }

  private codeFloor(code: string): string {
    const trimmed = code.trim();
    if (!IMPAIRMENT_CODE_SHAPE.test(trimmed)) {
      throw new ImpairmentAmountInvalidError(
        `the test code '${code}' does not match the ^[A-Z0-9._-]{2,34}$ shape (the posted fact derives its own -P1/-REV1 suffix)`,
      );
    }
    return trimmed;
  }

  /** The measured legs' own fold: the D-05 evidence on every provided
   * leg, at least one leg, the higher-of. */
  private measureLegs(
    input: { fvlcts?: { amount: string; evidence: string } | null; viu?: ViuInput | null },
    targetCode: string,
  ): MeasuredLegs {
    let fvlctsAmount: string | null = null;
    let fvlctsEvidence: string | undefined;
    if (input.fvlcts !== undefined && input.fvlcts !== null) {
      fvlctsAmount = impairmentAmountFloor(input.fvlcts.amount, "fvlcts amount");
      fvlctsEvidence = impairmentEvidenceFloor(
        input.fvlcts.evidence,
        `the fair-value-less-costs-of-disposal of ${targetCode} (the FVCTS leg of the recoverable amount)`,
      );
    }
    let viuAmount: string | null = null;
    let viuEvidence: string | undefined;
    let forecastRef: string | null | undefined;
    if (input.viu !== undefined && input.viu !== null) {
      viuEvidence = impairmentEvidenceFloor(
        input.viu.evidence,
        `the value-in-use of ${targetCode} (the discount rate and the cash-flow projections each carry their cited source — the 053 forecasting feed's own projection shape)`,
      );
      viuAmount = viuOf(input.viu.projections, input.viu.discountRate);
      forecastRef =
        input.viu.forecastRef === undefined || input.viu.forecastRef === null
          ? null
          : input.viu.forecastRef.trim() === ""
            ? null
            : input.viu.forecastRef.trim().slice(0, 200);
    }
    const { recoverable, basis } = recoverableOf(fvlctsAmount, viuAmount);
    return {
      fvlctsAmount,
      viuAmount,
      recoverableAmount: recoverable,
      basis,
      evidence: { fvlcts: fvlctsEvidence, viu: viuEvidence, forecastRef },
    };
  }

  /** The asset-level carrying fold: the register's current basis − the
   * asset's accumulated impairment (the BR-109 fold over the COMPLETED
   * tests' own allocation rows), with the IAS 36 plane's own floors
   * (the live register; never the HFS plane's asset). */
  private async assetCarrying(assetId: string): Promise<TargetFold> {
    const asset = await findAssetExtension(assetId);
    if (asset === undefined) {
      throw new AssetExtensionNotFoundError(assetId);
    }
    if (asset.status !== "ACTIVE" && asset.status !== "FULLY_DEPRECIATED") {
      throw new ImpairmentTestStateError(
        `asset ${asset.code} is ${asset.status} — only the live register tests (INV-023's terminal states have left the population)`,
        { assetId, assetStatus: asset.status },
      );
    }
    if (asset.hfsStatus === "HELD_FOR_SALE") {
      throw new ImpairmentTestStateError(
        `asset ${asset.code} is HELD_FOR_SALE — the IFRS 5 plane owns its measurement (the held-and-used population is the IAS 36 plane's)`,
        { assetId, hfsStatus: asset.hfsStatus },
      );
    }
    const basis = await currentBasis(assetId);
    const registerCarrying = new Decimal(basis.grossValue).minus(new Decimal(basis.accumulated));
    const accumulated = new Decimal(await store.assetAccumulatedImpairment(assetId));
    return {
      code: asset.code,
      registerCarrying: registerCarrying.toFixed(4),
      accumulated: accumulated.toFixed(4),
      carrying: registerCarrying.minus(accumulated).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    };
  }

  /** The CGU-level carrying fold: Σ the current members' test carrying
   * + Σ the CGU's ACTIVE goodwill carrying (the D-07 empty-capable
   * register — zero goodwill today is the honest no-goodwill leg,
   * never a fabricated opening balance). */
  private async cguCarrying(cguId: string): Promise<TargetFold> {
    const cgu = await cguStore.findCguById(cguId);
    if (cgu === undefined) {
      throw new CguNotFoundError(cguId);
    }
    if (cgu.status !== "ACTIVE") {
      throw new ImpairmentTestStateError(
        `the cash-generating unit ${cgu.code} is ${cgu.status} — only an ACTIVE (approved) unit tests (the D-15 gate owns the definition)`,
        { cguId, cguStatus: cgu.status },
      );
    }
    const members = await cguMembersCarrying(cguId);
    const goodwill = await store.listActiveGoodwillForCgu(cguId);
    if (members.length === 0 && goodwill.length === 0) {
      throw new ImpairmentTestStateError(
        `the cash-generating unit ${cgu.code} has no allocated assets and no goodwill — there is nothing to test (the honest refusal, never a fabricated empty test)`,
        { cguId },
      );
    }
    const membersCarrying = members.reduce(
      (acc, row) => new Decimal(acc).plus(new Decimal(row.carrying)),
      new Decimal(0),
    );
    const goodwillCarrying = goodwill.reduce(
      (acc, row) => new Decimal(acc).plus(new Decimal(row.carrying)),
      new Decimal(0),
    );
    return {
      code: cgu.code,
      members,
      goodwill,
      membersCarrying: round4(membersCarrying),
      goodwillCarrying: round4(goodwillCarrying),
      carrying: round4(membersCarrying.plus(goodwillCarrying)),
    };
  }

  // -- THE AUTHORING/WORKSHEET ACT --------------------------------------------

  /**
   * THE WORKSHEET: the complete indicator checklist + the target + the
   * evidenced recoverable legs + the computed carrying/impairment/ladder
   * land as the DRAFT row — the measurement recorded, NO posting (the
   * D-05 worksheet mode; the completion is the approver's own act).
   */
  async createTest(input: CreateTestInput, actorId: string | null): Promise<store.ImpairmentTestRow> {
    const code = this.codeFloor(input.code);
    const testType = this.testTypeFloor(input.testType);
    const assetId = input.assetId?.trim() || null;
    const cguId = input.cguId?.trim() || null;
    // THE EXACTLY-ONE-TARGET SHAPE LAW (0250's own CHECK, mirrored at
    // the service BEFORE the insert — the typed refusal at the seam).
    if (testType === "ASSET" && (assetId === null || cguId !== null)) {
      throw new ImpairmentTestStateError(
        "an ASSET test carries its asset ref and no CGU ref (the exactly-one-target shape law)",
        { testType, assetId, cguId },
      );
    }
    if ((testType === "CGU" || testType === "GOODWILL") && (cguId === null || assetId !== null)) {
      throw new ImpairmentTestStateError(
        `a ${testType} test carries its CGU ref and no asset ref (the exactly-one-target shape law — the goodwill test rides the CGU, IAS 36.80)`,
        { testType, assetId, cguId },
      );
    }
    // THE INDICATOR CHECKLIST GATE (the «no checklist» failure pack).
    const checklist = impairmentChecklistFloor(input.checklist);
    const gap = impairmentChecklistGap(checklist);
    if (!gap.complete) {
      throw new ImpairmentChecklistIncompleteError({ code, missing: gap.missing, unrecorded: gap.unrecorded });
    }
    const existing = await store.findTestByCode(code);
    if (existing !== undefined) {
      throw new ImpairmentTestStateError(
        `an impairment test already exists with the code '${code}' (the append-only ledger's own uq floor)`,
        { code },
      );
    }
    // THE CARRYING FOLD + THE MEASURED LEGS.
    const target =
      testType === "ASSET"
        ? await this.assetCarrying(assetId!)
        : await this.cguCarrying(cguId!);
    const legs = this.measureLegs(input, target.code);
    const carrying = target.carrying;
    const impairment = Decimal.max(
      new Decimal(carrying).minus(new Decimal(legs.recoverableAmount)),
      new Decimal(0),
    );
    // THE PROPOSED LADDER (the current membership's own allocation —
    // goodwill first, then pro-rata by carrying).
    const proposedLadder =
      impairment.greaterThan(0) && testType !== "ASSET"
        ? lossAllocationLadder(
            round4(impairment),
            (target.goodwill ?? []).map((row) => ({
              kind: "GOODWILL" as const,
              id: row.id,
              code: row.code,
              carrying: row.carrying,
            })),
            (target.members ?? []).map((row) => ({
              kind: "ASSET" as const,
              id: row.assetId,
              code: row.assetCode,
              carrying: row.carrying,
            })),
          )
        : impairment.greaterThan(0)
          ? [
              {
                kind: "IMPAIRMENT_LOSS" as const,
                assetId: assetId!,
                assetCode: target.code,
                amount: round4(impairment),
              },
            ]
          : [];
    const worksheet = await store.insertTest({
      code,
      testType,
      assetId,
      cguId,
      indicatorChecklist: checklist,
      fvlctsAmount: legs.fvlctsAmount,
      viuAmount: legs.viuAmount,
      recoverableAmount: legs.recoverableAmount,
      carryingAmount: round4(new Decimal(carrying)),
      impairmentAmount: round4(impairment),
      reversalAmount: "0.0000",
      resultRows: { allocations: proposedLadder },
      status: "DRAFT",
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.impairment_test_created",
      entityType: "impairment_test",
      entityId: worksheet.id,
      actorId: actorId ?? undefined,
      after: {
        code: worksheet.code,
        testType,
        assetId,
        cguId,
        carrying: worksheet.carryingAmount,
        recoverable: worksheet.recoverableAmount,
        basis: legs.basis,
        proposedImpairment: worksheet.impairmentAmount,
        evidence: legs.evidence,
      },
    });
    return worksheet;
  }

  // -- THE COMPLETION/POSTING ACT ---------------------------------------------

  /**
   * THE COMPLETION ACT — the SoD floor (the worksheet's author never
   * posts it), the double-post guard, the fresh re-derivation (the
   * membership + carrying at the posting act's own moment — the
   * worksheet's evidenced recoverable stands, the register's truth is
   * live), and **THE LOSS POSTING through the engine**: the journal,
   * the COMPLETED fact row, and the goodwill rows' accumulated
   * adjustments land in ONE ambient transaction (ZERO partial writes —
   * a failed posting rolls the fact row back with it). A no-loss
   * measurement completes WITHOUT a journal (the honest no-impairment
   * fact).
   */
  async postTest(
    testId: string,
    actorId: string | null,
  ): Promise<{
    worksheet: store.ImpairmentTestRow;
    fact: store.ImpairmentTestRow;
    journalEntryId: string | null;
    entryNo: string | null;
    impairment: string;
    allocations: readonly ImpairmentAllocationRow[];
  }> {
    const worksheet = await store.findTestById(testId);
    if (worksheet === undefined) {
      throw new ImpairmentTestNotFoundError(testId);
    }
    if (worksheet.status !== "DRAFT") {
      throw new ImpairmentTestStateError(
        `only a DRAFT worksheet posts — test ${worksheet.code} is ${worksheet.status} (a posted fact is a fact; the re-test is a NEW worksheet, the no-last-write-wins law)`,
        { testId, status: worksheet.status },
      );
    }
    // THE SoD FLOOR (the D-15 pair's second arm): the worksheet's own
    // author never posts it.
    if (worksheet.createdBy !== null && worksheet.createdBy === actorId) {
      throw new ImpairmentSodRefusedError({
        testId,
        createdBy: worksheet.createdBy,
        actorId: actorId!,
      });
    }
    // THE DOUBLE-POST GUARD (the fact's own trail points back at the
    // worksheet through sourceTestId).
    const priorFact = await store.findPostedFactForWorksheet(testId);
    if (priorFact !== undefined) {
      throw new ImpairmentTestStateError(
        `the worksheet ${worksheet.code} already posted as the fact ${priorFact.code} — a re-test is a NEW worksheet, never a second post of the same measurement`,
        { testId, priorFactId: priorFact.id },
      );
    }
    // THE FRESH RE-DERIVATION: the current membership + carrying at the
    // posting act's own moment (the recoverable — the tenant's
    // evidenced measurement — stands as measured).
    const checklist = impairmentChecklistFloor(worksheet.indicatorChecklist);
    const gap = impairmentChecklistGap(checklist);
    if (!gap.complete) {
      throw new ImpairmentChecklistIncompleteError({
        code: worksheet.code,
        missing: gap.missing,
        unrecorded: gap.unrecorded,
      });
    }
    const recoverable = worksheet.recoverableAmount ?? "0.0000";
    const target =
      worksheet.testType === "ASSET"
        ? await this.assetCarrying(worksheet.assetId!)
        : await this.cguCarrying(worksheet.cguId!);
    const carrying = target.carrying;
    const impairment = Decimal.max(
      new Decimal(carrying).minus(new Decimal(recoverable)),
      new Decimal(0),
    );
    const loss = round4(impairment);
    // THE LADDER (the current membership's own allocation — goodwill
    // first, then pro-rata by carrying).
    const allocations: ImpairmentAllocationRow[] =
      loss === "0.0000"
        ? []
        : worksheet.testType === "ASSET"
          ? [
              {
                kind: "IMPAIRMENT_LOSS",
                assetId: worksheet.assetId!,
                assetCode: target.code,
                amount: loss,
              },
            ]
          : lossAllocationLadder(
              loss,
              (target.goodwill ?? []).map((row) => ({
                kind: "GOODWILL" as const,
                id: row.id,
                code: row.code,
                carrying: row.carrying,
              })),
              (target.members ?? []).map((row) => ({
                kind: "ASSET" as const,
                id: row.assetId,
                code: row.assetCode,
                carrying: row.carrying,
              })),
            );
    // THE GOODWILL RUNGS' OWN ACCUMULATED ADJUSTMENTS (the allocation
    // against the goodwill rows — the work order's READ/allocate letter;
    // the 0250 cap CHECK is the final belt).
    for (const allocation of allocations) {
      if (allocation.kind === "IMPAIRMENT_LOSS" && allocation.goodwillId !== undefined) {
        const adjusted = await store.adjustGoodwillAccumulated(allocation.goodwillId, allocation.amount);
        if (adjusted === undefined) {
          throw new ImpairmentTestStateError(
            `the goodwill row ${allocation.goodwillCode ?? allocation.goodwillId} is no longer ACTIVE — the ladder's goodwill rung cannot apply (re-derive the worksheet against the current register)`,
            { goodwillId: allocation.goodwillId },
          );
        }
      }
    }
    // THE LOSS POSTING (the G-81 shape) — only a positive loss posts
    // (a no-loss measurement completes as the honest no-impairment
    // fact, NO journal).
    let journalEntryId: string | null = null;
    let entryNo: string | null = null;
    if (loss !== "0.0000") {
      // THE BASE-CURRENCY LAW (the grants precedent): the IAS 36
      // journals post through the engine at the tenant's base currency
      // — never a guessed rate.
      const baseCurrency = await ownTenantBaseCurrency();
      const spec = this.lossJournalSpec(testId, target.code, loss, baseCurrency);
      const posted = await this.posting.post(spec, { postedBy: actorId });
      journalEntryId = posted.journalEntryId;
      entryNo = posted.entryNo;
    }
    // THE COMPLETED FACT ROW — the append-only ledger's own INSERT: the
    // posting and the test's own COMPLETED status land in ONE
    // transaction (the ambient UoW; a failed posting above rolled
    // everything back — ZERO partial writes).
    const factsSoFar = await store.countFactsForSource(testId);
    const fact = await store.insertTest({
      code: `${worksheet.code}-P${String(factsSoFar + 1)}`,
      testType: worksheet.testType,
      assetId: worksheet.assetId,
      cguId: worksheet.cguId,
      indicatorChecklist: checklist,
      fvlctsAmount: worksheet.fvlctsAmount,
      viuAmount: worksheet.viuAmount,
      recoverableAmount: worksheet.recoverableAmount,
      carryingAmount: round4(new Decimal(carrying)),
      impairmentAmount: loss,
      reversalAmount: "0.0000",
      resultRows: {
        sourceTestId: testId,
        journalEntryId: journalEntryId ?? undefined,
        entryNo: entryNo ?? null,
        allocations,
      },
      status: "COMPLETED",
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.impairment_test_posted",
      entityType: "impairment_test",
      entityId: fact.id,
      actorId: actorId ?? undefined,
      before: { worksheetCode: worksheet.code, worksheetStatus: worksheet.status },
      after: {
        code: fact.code,
        sourceTestId: testId,
        impairment: loss,
        journalEntryId,
        entryNo,
        allocations,
      },
    });
    return {
      worksheet,
      fact,
      journalEntryId,
      entryNo,
      impairment: loss,
      allocations,
    };
  }

  /** The G-81 journal shape: DR IMPAIRMENT_LOSS · CR
   * ACCUMULATED_IMPAIRMENT at the loss (source
   * impairment_test:{worksheetId}:post — INV-013 single-use; the base
   * currency law — never a guessed rate). */
  private lossJournalSpec(
    worksheetId: string,
    targetCode: string,
    loss: string,
    baseCurrency: string,
  ): JournalSpec {
    return {
      source: { docType: IMPAIRMENT_SOURCE_TYPE, docId: worksheetId, operation: "post" },
      entryDate: todayIso(),
      reference: targetCode,
      description: {
        en: `Impairment loss ${targetCode} — the carrying amount above the recoverable amount (IAS 36.59)`,
        ar: `خسارة إضمحلال ${targetCode} — تجاوز القيمة الدفترية للمبلغ القابل للاسترداد`,
      },
      currency: baseCurrency,
      lines: [
        {
          purpose: IMPAIRMENT_LOSS_PURPOSE,
          direction: "DEBIT",
          amount: loss,
          memo: {
            en: `Impairment loss — ${targetCode}`,
            ar: `خسارة إضمحلال — ${targetCode}`,
          },
        },
        {
          purpose: ACCUMULATED_IMPAIRMENT_PURPOSE,
          direction: "CREDIT",
          amount: loss,
          memo: {
            en: `Accumulated impairment — ${targetCode}`,
            ar: `مجمع إضمحلال — ${targetCode}`,
          },
        },
      ],
    };
  }

  // -- THE BR-109 CAPPED REVERSAL ----------------------------------------------

  /**
   * THE CAPPED REVERSAL — a FRESH re-measurement against the prior
   * posted test: the recovery (recoverable above the current carrying)
   * posts through the engine (the G-82 shape) **LIMITED TO the
   * accumulated-impairment balance** (the carrying-value-absent-
   * impairment — BR-109 / IAS 36.114): an above-cap recovery REFUSES
   * typed, never a silent clamp; the recovery allocation rides the
   * capped pro-rata ladder (each member never above its own
   * accumulated); the reversal fact is a NEW row on the append-only
   * ledger.
   */
  async reverseTest(
    priorTestId: string,
    input: ReverseTestInput,
    actorId: string | null,
  ): Promise<{
    prior: store.ImpairmentTestRow;
    fact: store.ImpairmentTestRow;
    journalEntryId: string;
    entryNo: string | null;
    reversal: string;
    cap: string;
    allocations: readonly ImpairmentAllocationRow[];
  }> {
    const prior = await store.findTestById(priorTestId);
    if (prior === undefined) {
      throw new ImpairmentTestNotFoundError(priorTestId);
    }
    if (prior.status !== "COMPLETED") {
      throw new ImpairmentTestStateError(
        `only a posted fact reverses — test ${prior.code} is ${prior.status} (a DRAFT worksheet has no posted loss to recover)`,
        { priorTestId, status: prior.status },
      );
    }
    if (new Decimal(prior.reversalAmount).greaterThan(0)) {
      throw new ImpairmentTestStateError(
        `test ${prior.code} is itself a reversal fact — the recovery of a recovery is the next period's own re-test`,
        { priorTestId },
      );
    }
    // THE FRESH MEASURED LEGS (the D-05 evidence law rides the fresh
    // re-measurement verbatim).
    const target =
      prior.testType === "ASSET"
        ? await this.assetCarrying(prior.assetId!)
        : await this.cguCarrying(prior.cguId!);
    const legs = this.measureLegs(input, target.code);
    const carrying = target.carrying;
    const recoverable = new Decimal(legs.recoverableAmount);
    // THE CAP (the BR-109 number): the accumulated-impairment balance
    // over the target — the per-asset fold / the CGU's Σ members + Σ
    // goodwill rows.
    let cap: Decimal;
    let ladderMembers: LadderMember[];
    if (prior.testType === "ASSET") {
      cap = new Decimal(target.accumulated ?? "0.0000");
      ladderMembers = [
        {
          kind: "ASSET",
          id: prior.assetId!,
          code: target.code,
          carrying,
          accumulated: target.accumulated ?? "0.0000",
        },
      ];
    } else {
      const members: LadderMember[] = (target.members ?? [])
        .filter((row) => new Decimal(row.accumulatedImpairment).greaterThan(0))
        .map((row) => ({
          kind: "ASSET" as const,
          id: row.assetId,
          code: row.assetCode,
          carrying: row.carrying,
          accumulated: row.accumulatedImpairment,
        }));
      const goodwill: LadderMember[] = (target.goodwill ?? [])
        .filter((row) => new Decimal(row.accumulatedImpairment).greaterThan(0))
        .map((row) => ({
          kind: "GOODWILL" as const,
          id: row.id,
          code: row.code,
          carrying: row.carrying,
          accumulated: row.accumulatedImpairment,
        }));
      ladderMembers = [...goodwill, ...members];
      cap = sumExact([...members, ...goodwill].map((member) => member.accumulated!));
    }
    // THE NO-OP REFUSAL (the recovery needs recoverable above the
    // carrying).
    const requested = recoverable.minus(new Decimal(carrying));
    if (requested.lessThanOrEqualTo(0)) {
      throw new ImpairmentTestStateError(
        `the recoverable amount ${round4(recoverable)} is not above the current carrying ${carrying} of ${target.code} — there is no recovery to reverse (the impairment direction's own re-measurement is the fresh worksheet)`,
        { priorTestId, recoverable: round4(recoverable), carrying },
      );
    }
    // **THE BR-109 TYPED REFUSAL** — the reversal is limited to the
    // accumulated-impairment balance: the above-cap recovery never
    // silently clamps.
    if (requested.greaterThan(cap)) {
      throw new ImpairmentReversalCapExceededError({
        target: target.code,
        requested: round4(requested),
        cap: round4(cap),
      });
    }
    const reversal = round4(requested);
    // THE CAPPED PRO-RATA LADDER (each member never above its own
    // accumulated balance).
    const allocations =
      prior.testType === "ASSET"
        ? [
            {
              kind: "REVERSAL" as const,
              assetId: prior.assetId!,
              assetCode: target.code,
              amount: reversal,
            },
          ]
        : reversalAllocationLadder(reversal, ladderMembers);
    // THE GOODWILL RUNGS' OWN ACCUMULATED DECREMENTS.
    for (const allocation of allocations) {
      if (allocation.kind === "REVERSAL" && allocation.goodwillId !== undefined) {
        const adjusted = await store.adjustGoodwillAccumulated(
          allocation.goodwillId,
          new Decimal(0).minus(new Decimal(allocation.amount)).toFixed(4),
        );
        if (adjusted === undefined) {
          throw new ImpairmentTestStateError(
            `the goodwill row ${allocation.goodwillCode ?? allocation.goodwillId} is no longer ACTIVE — the reversal's goodwill rung cannot apply`,
            { goodwillId: allocation.goodwillId },
          );
        }
      }
    }
    // THE REVERSAL JOURNAL (the G-82 shape) — source
    // impairment_test:{priorFactId}:reverse (the base-currency law).
    const baseCurrency = await ownTenantBaseCurrency();
    const spec: JournalSpec = {
      source: { docType: IMPAIRMENT_SOURCE_TYPE, docId: priorTestId, operation: "reverse" },
      entryDate: input.actDate ?? todayIso(),
      reference: target.code,
      description: {
        en: `Impairment reversal ${target.code} — the recovery of a prior loss, capped at the carrying-value-absent-impairment (BR-109 / IAS 36.114)`,
        ar: `قلب إضمحلال ${target.code} — استرداد خسارة سابقة في حدود القيمة الدفترية قبل الإضمحلال`,
      },
      currency: baseCurrency,
      lines: [
        {
          purpose: ACCUMULATED_IMPAIRMENT_PURPOSE,
          direction: "DEBIT",
          amount: reversal,
          memo: {
            en: `Accumulated impairment reversed — ${target.code}`,
            ar: `عكس مجمع الإضمحلال — ${target.code}`,
          },
        },
        {
          purpose: IMPAIRMENT_LOSS_PURPOSE,
          direction: "CREDIT",
          amount: reversal,
          memo: {
            en: `Impairment loss recovered — ${target.code}`,
            ar: `استرداد خسارة الإضمحلال — ${target.code}`,
          },
        },
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    // THE REVERSAL FACT ROW — the append-only ledger's own INSERT (the
    // journal + the fact row in ONE ambient transaction).
    const factsSoFar = await store.countFactsForSource(priorTestId);
    const fact = await store.insertTest({
      code: `${prior.code}-REV${String(factsSoFar + 1)}`,
      testType: prior.testType,
      assetId: prior.assetId,
      cguId: prior.cguId,
      indicatorChecklist: impairmentChecklistFloor(prior.indicatorChecklist),
      fvlctsAmount: legs.fvlctsAmount,
      viuAmount: legs.viuAmount,
      recoverableAmount: legs.recoverableAmount,
      carryingAmount: round4(new Decimal(carrying)),
      impairmentAmount: "0.0000",
      reversalAmount: reversal,
      resultRows: {
        sourceTestId: priorTestId,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        allocations,
      },
      status: "COMPLETED",
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.impairment_test_reversed",
      entityType: "impairment_test",
      entityId: fact.id,
      actorId: actorId ?? undefined,
      before: { priorCode: prior.code, priorImpairment: prior.impairmentAmount },
      after: {
        code: fact.code,
        sourceTestId: priorTestId,
        reversal,
        cap: round4(cap),
        basis: legs.basis,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        allocations,
        evidence: legs.evidence,
      },
    });
    return {
      prior,
      fact,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      reversal,
      cap: round4(cap),
      allocations,
    };
  }

  // -- the reads ----------------------------------------------------------------

  async getTest(testId: string): Promise<store.ImpairmentTestRow> {
    const test = await store.findTestById(testId);
    if (test === undefined) {
      throw new ImpairmentTestNotFoundError(testId);
    }
    return test;
  }

  async listTests(filter: {
    testType?: string;
    status?: string;
    assetId?: string;
    cguId?: string;
  }): Promise<store.ImpairmentTestRow[]> {
    const testType =
      filter.testType === undefined ? undefined : this.testTypeFloor(filter.testType);
    let status: store.ImpairmentTestStatus | undefined;
    if (filter.status !== undefined) {
      if (!["DRAFT", "IN_PROGRESS", "COMPLETED"].includes(filter.status)) {
        throw new ImpairmentTestStateError(
          `the status filter '${filter.status}' is not a member of the vocabulary (DRAFT · IN_PROGRESS · COMPLETED)`,
          { status: filter.status },
        );
      }
      status = filter.status as store.ImpairmentTestStatus;
    }
    return store.listTests({
      ...(testType === undefined ? {} : { testType }),
      ...(status === undefined ? {} : { status }),
      ...(filter.assetId === undefined || filter.assetId === "" ? {} : { assetId: filter.assetId }),
      ...(filter.cguId === undefined || filter.cguId === "" ? {} : { cguId: filter.cguId }),
    });
  }
}
