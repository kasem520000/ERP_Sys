import { Decimal } from "@erp/domain-core";

/**
 * PHASE-054 (W-68 — T-03, X-01/G-71, D-05/D-06): THE CIT PROVISION
 * MATH — the pure fold over the GL's own trial-balance figures (the
 * worksheet mode's computation, never a posting path):
 *
 * - THE BASE: the sum of the GL-derived component lines (REVENUE
 *   accounts contribute their net CREDIT movement, EXPENSE accounts
 *   their net DEBIT movement as a NEGATIVE contribution — the signed
 *   convention the 0147 `tax_provision_lines.amount` column carries)
 *   plus the tenant-entered DEDUCTION/ADJUSTMENT worksheet lines, each
 *   its signed contribution verbatim;
 * - THE PROVISION: the rate-profile percentage applied to the base —
 *   `roundHalfUp(base × rate / 100)` at exactly 4dp (ADR-0009; the
 *   money rounds ONCE, never twice);
 * - THE REFUSALS: a NEGATIVE base refuses typed (the 0147 DB floor's
 *   own service twin — the base is a loss year's zero-or-positive
 *   figure, never a signed one); a NON-POSITIVE provision refuses the
 *   posting typed (nothing to accrue — the honest omission, never a
 *   zero-amount journal).
 *
 * THE RATE-HONESTY FLOOR (D-05 — the phase's headline law): this fold
 * is RATE-BLIND. It applies whatever percentage the run row carries —
 * the rate's verification state is the SERVICE's own gate (the typed
 * RATE_UNVERIFIED refusal), never this fold's business. Zero numeric
 * tax rates live anywhere in this file — the percentage is tenant data
 * on the run row, sourced only from the verified compliance matrices.
 */

/** One GL-derived figure (the journal store's own trial-balance row). */
export interface TrialBalanceFigure {
  readonly accountId: string;
  readonly code: string;
  readonly name: string;
  readonly type: string;
  /** The net DEBIT movement over the window (canonical 4dp string). */
  readonly debit: string;
  /** The net CREDIT movement over the window (canonical 4dp string). */
  readonly credit: string;
}

/** One tenant-entered worksheet adjustment (DEDUCTION or ADJUSTMENT). */
export interface WorksheetAdjustment {
  readonly component: "DEDUCTION" | "ADJUSTMENT";
  readonly accountId: string;
  readonly amount: string;
  readonly description?: string | null;
  readonly descriptionAr?: string | null;
}

/** One computed provision-line draft (the signed evidence of the base). */
export interface ProvisionLineDraft {
  readonly component: "REVENUE" | "EXPENSE" | "DEDUCTION" | "ADJUSTMENT";
  readonly accountId: string;
  readonly amount: string;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

/** The fold's typed refusals (the service converts each to its error). */
export type ProvisionRefusal =
  | { readonly kind: "BASE_NEGATIVE"; readonly computedBase: string }
  | { readonly kind: "NOTHING_TO_POST"; readonly provisionAmount: string };

export interface BaseFold {
  readonly lines: readonly ProvisionLineDraft[];
  readonly computedBase: string;
  readonly refusal: ProvisionRefusal | null;
}

export interface ProvisionFold {
  readonly provisionAmount: string;
  readonly refusal: ProvisionRefusal | null;
}

/** `+credit − debit` at exactly 4dp (a REVENUE account's contribution). */
function netCredit(figure: TrialBalanceFigure): string {
  return new Decimal(figure.credit).minus(new Decimal(figure.debit)).toFixed(4);
}

/** `debit − credit` at exactly 4dp (an EXPENSE account's magnitude). */
function netDebit(figure: TrialBalanceFigure): string {
  return new Decimal(figure.debit).minus(new Decimal(figure.credit)).toFixed(4);
}

/**
 * THE BASE FOLD: the GL-derived REVENUE/EXPENSE lines (ordered by
 * account code — the deterministic re-run law) + the tenant-entered
 * DEDUCTION/ADJUSTMENT lines (input order) + the signed sum. Zero
 * contributions are honestly omitted (the 0147 `amount <> 0` floor's
 * own twin — never a zero line). A negative base refuses typed; the
 * fold is total, the caller decides.
 */
export function buildProvisionBase(
  figures: readonly TrialBalanceFigure[],
  adjustments: readonly WorksheetAdjustment[],
): BaseFold {
  const lines: ProvisionLineDraft[] = [];
  let base = new Decimal(0);
  // The GL-derived components: REVENUE accounts first (code order), then
  // EXPENSE accounts (code order) — the deterministic worksheet order.
  const revenue = figures
    .filter((figure) => figure.type === "REVENUE")
    .sort((a, b) => a.code.localeCompare(b.code));
  const expense = figures
    .filter((figure) => figure.type === "EXPENSE")
    .sort((a, b) => a.code.localeCompare(b.code));
  for (const figure of revenue) {
    const contribution = netCredit(figure);
    if (new Decimal(contribution).isZero()) continue; // the honest omission
    lines.push({
      component: "REVENUE",
      accountId: figure.accountId,
      amount: contribution,
      description: `GL revenue — ${figure.code} ${figure.name}`,
      descriptionAr: null,
    });
    base = base.plus(new Decimal(contribution));
  }
  for (const figure of expense) {
    const magnitude = netDebit(figure);
    if (new Decimal(magnitude).isZero()) continue; // the honest omission
    const contribution = new Decimal(magnitude).neg().toFixed(4);
    lines.push({
      component: "EXPENSE",
      accountId: figure.accountId,
      amount: contribution,
      description: `GL expense — ${figure.code} ${figure.name}`,
      descriptionAr: null,
    });
    base = base.plus(new Decimal(contribution));
  }
  for (const adjustment of adjustments) {
    if (new Decimal(adjustment.amount).isZero()) continue; // the honest omission
    lines.push({
      component: adjustment.component,
      accountId: adjustment.accountId,
      amount: new Decimal(adjustment.amount).toFixed(4),
      description: adjustment.description ?? null,
      descriptionAr: adjustment.descriptionAr ?? null,
    });
    base = base.plus(new Decimal(adjustment.amount));
  }
  const computedBase = base.toFixed(4);
  return {
    lines,
    computedBase,
    refusal: base.isNegative() ? { kind: "BASE_NEGATIVE", computedBase } : null,
  };
}

/**
 * THE PROVISION FOLD: the rate percentage applied to the computed base,
 * rounded half-up at exactly 4dp (the money rounds ONCE). A non-positive
 * provision refuses the posting typed (nothing to accrue — the honest
 * omission; a zero-amount journal line is illegal by the engine's own
 * floor). This fold is RATE-BLIND by design (D-05): the verification
 * state is the service's gate, never the math's business.
 */
export function provisionFor(
  computedBase: string,
  ratePercent: string,
): ProvisionFold {
  const base = new Decimal(computedBase);
  const rate = new Decimal(ratePercent);
  const provision = base.times(rate).div(100).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const provisionAmount = provision.toFixed(4);
  return {
    provisionAmount,
    refusal: provision.isPositive()
      ? null
      : { kind: "NOTHING_TO_POST", provisionAmount },
  };
}

/**
 * THE G-71 JOURNAL FOLD: the balanced accrual pair — DR the provision
 * expense purpose, CR the provision liability purpose, the SAME amount
 * both legs (ΣDR = ΣCR by construction; the posting engine's own
 * verification loop is the proof at post time — G-71's golden). The
 * source key: `tax_provision:{run}:post`.
 */
export function buildProvisionJournal(input: {
  readonly provisionAmount: string;
  readonly expenseAccountId: string;
  readonly liabilityAccountId: string;
}): { readonly direction: "DEBIT" | "CREDIT"; readonly accountId: string; readonly amount: string }[] {
  return [
    { direction: "DEBIT", accountId: input.expenseAccountId, amount: input.provisionAmount },
    { direction: "CREDIT", accountId: input.liabilityAccountId, amount: input.provisionAmount },
  ];
}
