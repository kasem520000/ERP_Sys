import { Decimal } from "@erp/domain-core";

import { StandingOrderInputInvalidError } from "./standing-order-errors";
// **THE REUSE LAW**: the cycle vocabulary + the calendar law are the
// W-325 recurring-cycle domain's OWN — imported and delegated to,
// never duplicated (the standing family wraps only the ERROR CONTRACT
// at its own boundary; the law itself is the sibling's).
import {
  recurringIsoDateFloor,
  requireCycle,
  type RecurringCycle,
} from "../recurring-invoice/recurring-cycle";

/**
 * PHASE-068 (W-326 — T-08, CR-44) · **THE CUSTOMER STANDING ORDER'S PURE
 * TEMPLATE DOMAIN** (infrastructure-free — the recurring-cycle +
 * blanket-discipline conventions): the order template's own floors, the
 * commitment arithmetic, and the release-cap guard.
 *
 * **THE REUSE LAW (the fences §8 letter — never a second implementation
 * where reuse is the law)**: the standing order's cycle vocabulary,
 * period-key law (DAILY `YYYY-MM-DD` · WEEKLY `YYYY-Www` · MONTHLY
 * `YYYY-MM` · QUARTERLY `YYYY-Qn` · YEARLY `YYYY` — every shape inside
 * the 0268 varchar(10) band) and clipped-cadence advance are THE
 * W-325 `recurring-cycle` domain's own — **reused here verbatim, never
 * duplicated** (the standing order's `cycle`/`next_release_date`/
 * `last_release_period_key` columns ride the exact same law the
 * recurring-invoice register rides).
 *
 * **THE RELEASE DISCIPLINE (the `blanket_orders` mirror)**: the
 * max-commitment cap guarded by the SAME pure arithmetic the blanket's
 * `blanketReleaseCheck` runs — `standingReleaseCheck` mirrors it
 * statement for statement (the remaining headroom in the refusal's own
 * answer); the conditional-UPDATE race floor lives in the store (the
 * `releaseBlanketCommitment` mirror), the typed over-release rejection
 * in the errors file (the `BlanketOverReleaseError` mirror).
 */

/** One standing-order template line — **THE SAME LINE SHAPE THE ORDER
 * AUTHORING CONSUMES** (`SalesOrderService.create`'s `OrderLineInput`):
 * the sales order line is item-only (no account axis, no one-shot
 * links) with a positive qty; the unit price may be NULL only when the
 * register is not price-locked (the standard price ladder then resolves
 * at generation — the fresh document re-runs every authoring floor,
 * never a clone of state). */
export interface StandingOrderLine {
  itemId: string;
  description: string | null;
  descriptionAr: string | null;
  qty: string;
  unitPrice: string | null;
  discountAmount: string | null;
  taxCodeId: string | null;
  note: string | null;
}

const QTY_RE = /^\d+(\.\d{1,6})?$/;
const PRICE_RE = /^\d+(\.\d{1,6})?$/;
const DISCOUNT_RE = /^\d+(\.\d{1,4})?$/;
/** The commitment figures (numeric(19,4) — the 0268 columns' own band). */
const AMOUNT_RE = /^\d+(\.\d{1,4})?$/;

/** **THE LINE PAYLOAD FLOOR** — the order authoring's own shape, floored
 * early at authoring (every authoring floor re-runs at generation
 * through the standard create — the early floor is the honest authoring
 * surface, never a bypass): at least one line, each targeting an ITEM
 * (the sales order's own law), a positive qty, a non-negative price
 * shape, a non-negative discount; **a PRICE-LOCKED order carries its
 * price on EVERY line** (the lock's whole point — the blanket
 * price-lock's own law: an unpriced locked line is the typed refusal,
 * never a ladder guess). */
export function requireStandingLines(
  lines: readonly StandingOrderLine[],
  priceLocked: boolean,
): void {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new StandingOrderInputInvalidError(
      `the standing order needs at least one line — received ${Array.isArray(lines) ? lines.length : String(lines)}`,
      { lineCount: Array.isArray(lines) ? lines.length : -1 },
    );
  }
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (typeof line.itemId !== "string" || line.itemId.trim().length === 0) {
      throw new StandingOrderInputInvalidError(
        `line ${String(index + 1)} targets no item — the sales order line is item-only (the order authoring's own law; the item floor re-runs at generation)`,
        { lineNo: index + 1 },
      );
    }
    if (typeof line.qty !== "string" || !QTY_RE.test(line.qty) || Number(line.qty) <= 0) {
      throw new StandingOrderInputInvalidError(
        `line ${String(index + 1)} qty must be positive (≤ 6dp) — received ${String(line.qty)}`,
        { lineNo: index + 1, qty: String(line.qty) },
      );
    }
    if (priceLocked && (line.unitPrice === null || line.unitPrice === undefined)) {
      throw new StandingOrderInputInvalidError(
        `line ${String(index + 1)} carries no unit price on a PRICE-LOCKED order — the lock is the agreement's whole point (the blanket price-lock's own law)`,
        { lineNo: index + 1 },
      );
    }
    if (
      line.unitPrice !== null &&
      line.unitPrice !== undefined &&
      (typeof line.unitPrice !== "string" || !PRICE_RE.test(line.unitPrice) || Number(line.unitPrice) < 0)
    ) {
      throw new StandingOrderInputInvalidError(
        `line ${String(index + 1)} unit price must be non-negative (≤ 6dp) — received ${String(line.unitPrice)}`,
        { lineNo: index + 1, unitPrice: String(line.unitPrice) },
      );
    }
    if (
      line.discountAmount !== null &&
      line.discountAmount !== undefined &&
      (typeof line.discountAmount !== "string" ||
        !DISCOUNT_RE.test(line.discountAmount) ||
        Number(line.discountAmount) < 0)
    ) {
      throw new StandingOrderInputInvalidError(
        `line ${String(index + 1)} discount must be non-negative (≤ 4dp) — received ${String(line.discountAmount)}`,
        { lineNo: index + 1, discountAmount: String(line.discountAmount) },
      );
    }
  }
}

/** **THE COMMITMENT ARITHMETIC** — the release amount of the template's
 * lines (Σ the per-line nets, each net qty × price − discount rounded
 * 4dp HALF_UP — **the standard authoring's own `salesLineNetAmount` law
 * mirrored line for line**, so the pre-check's figure equals the
 * created order's totalNet whenever the prices are explicit): computable
 * up front when every line carries its price; **NULL when a line's price
 * awaits the standard ladder** — the pre-release cap check then defers
 * to the guarded claim's own cap predicate (the authoritative floor is
 * the claim itself, the blanket race floor's own answer). */
export function standingReleaseAmountOf(lines: readonly StandingOrderLine[]): string | null {
  let amount = new Decimal(0);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (line.unitPrice === null || line.unitPrice === undefined) {
      return null; // the standard ladder resolves at generation — the claim guards the cap
    }
    const gross = new Decimal(line.qty).times(new Decimal(line.unitPrice));
    const net = gross.minus(new Decimal(line.discountAmount ?? "0"));
    if (net.lt(0)) {
      throw new StandingOrderInputInvalidError(
        `line ${String(index + 1)}'s discount exceeds the gross — the standard create's own BR-008 floor would refuse the draft; fix the template`,
        { lineNo: index + 1 },
      );
    }
    amount = amount.plus(net.toDecimalPlaces(4, Decimal.ROUND_HALF_UP));
  }
  return amount.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

/** **THE RELEASE-CAP GUARD — the `blanketReleaseCheck` mirror verbatim**
 * (the blanket_orders discipline mirrored, never re-invented): the
 * requested release against the remaining commitment — ok with the
 * remaining-after, or the refusal with the remaining headroom (the
 * typed over-release rejection's own input, never a silent cap). */
export function standingReleaseCheck(input: {
  requested: string;
  releasedAmount: string;
  maxCommitment: string;
}): { ok: true; remainingAfter: string } | { ok: false; remaining: string } {
  const requested = new Decimal(input.requested);
  const released = new Decimal(input.releasedAmount);
  const max = new Decimal(input.maxCommitment);
  const remaining = max.minus(released);
  if (requested.lte(0) || requested.comparedTo(remaining) > 0) {
    return { ok: false, remaining: remaining.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4) };
  }
  return {
    ok: true,
    remainingAfter: max
      .minus(released.plus(requested))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4),
  };
}

/** The commitment-cap shape floor (the 0268
 * `ck_standing_orders_commitment_positive` mirror — a positive
 * numeric(19,4), floored at authoring exactly as the column's own CHECK
 * floors it at the database). */
export function requireCommitmentAmount(amount: string, field = "maxCommitmentAmount"): string {
  if (typeof amount !== "string" || !AMOUNT_RE.test(amount) || Number(amount) <= 0) {
    throw new StandingOrderInputInvalidError(
      `the ${field} must be a positive decimal (≤ 4dp) — received ${String(amount)}`,
      { field, value: String(amount) },
    );
  }
  return amount;
}

/** The cycle floor — **the W-325 `requireCycle` law DELEGATED TO, never
 * duplicated** (the same five-cycle CHECK band); the standing family's
 * own typed error at its own boundary (the reused floor's contract is
 * the sibling's — the trade-order-gate precedent — but the standing
 * register surfaces its OWN code for its own authoring shape). */
export function requireStandingCycle(cycle: string): RecurringCycle {
  try {
    return requireCycle(cycle);
  } catch {
    throw new StandingOrderInputInvalidError(
      `the cycle must be one of DAILY / WEEKLY / MONTHLY / QUARTERLY / YEARLY — received ${String(cycle)}`,
      { cycle: String(cycle) },
    );
  }
}

/** The ISO-calendar-date floor — **the W-325 `recurringIsoDateFloor`
 * law DELEGATED TO** (the same shape + real-calendar round-trip); the
 * standing family's own typed error at its own boundary. */
export function standingIsoDateFloor(value: string, field: string): string {
  try {
    return recurringIsoDateFloor(value, field);
  } catch {
    throw new StandingOrderInputInvalidError(
      `the ${field} must be an ISO calendar date (YYYY-MM-DD) — received ${String(value)}`,
      { field, value: String(value) },
    );
  }
}
