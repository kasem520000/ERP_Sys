import { Decimal } from "@erp/domain-core";

/**
 * PHASE-054 (W-70 — T-05, X-03/G-72, D-08): THE WHT RULE MATH — the
 * pure fold over the tenant's own rule set (the rule-matched deduction's
 * own resolution + computation, never a posting path):
 *
 * - THE MOST-SPECIFIC-WINS LAW (the 0148 §1 letter: "partner >
 *   jurisdiction+nature"): a PARTNER-SPECIFIC rule (partner_id set)
 *   overrides every general rule (partner_id NULL) for that partner —
 *   the rule's own (jurisdiction, nature) is its classification face
 *   (the certificate's evidence + the WHT declaration feed's own
 *   grouping), never a lookup key the posting guesses.
 *
 * - THE AMBIGUITY FLOOR (fail-closed, never a guessed rate): when
 *   MULTIPLE rules live at the SAME specificity for the same date
 *   (the tenant's overlapping windows), the fold refuses typed — the
 *   posting refuses too (a silent under-deduction is a compliance
 *   failure, never an option).
 *
 * - THE DEDUCTION (the tax engine's own convention — taxFromNet's
 *   /100): `roundHalfUp(net × rate / 100)` at exactly 4dp (ADR-0009;
 *   the money rounds ONCE, never twice) over the invoice's NET figure.
 *
 * - THE OVER-APPLICATION FLOOR: a deduction exceeding the base
 *   refuses typed (the rate's own 0..100 CHECK makes it unreachable
 *   through honest rows — the floor is the fold's own backstop).
 *
 * THE RATE-HONESTY FLOOR (D-05): this fold applies whatever rate the
 * RULE ROW carries — tenant-configured data, sourced only from the
 * verified compliance matrices; zero numeric tax rates live anywhere
 * in this file.
 */

/** The rule row's resolver-facing shape (the 0148 columns). */
export interface WithholdingRuleCandidate {
  readonly id: string;
  readonly ruleNo: string;
  readonly jurisdiction: string;
  readonly nature: string;
  readonly partnerId: string | null;
  readonly rate: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly status: "ACTIVE" | "INACTIVE";
}

/** The fold's typed refusals (the service converts each to its error). */
export type WithholdingRefusal =
  | {
      readonly kind: "RULE_AMBIGUOUS";
      readonly partnerId: string;
      readonly documentDate: string;
      readonly ruleNos: readonly string[];
    }
  | {
      readonly kind: "DEDUCTION_EXCEEDS_BASE";
      readonly baseAmount: string;
      readonly deductionAmount: string;
    };

export interface RuleResolution {
  readonly rule: WithholdingRuleCandidate | null;
  readonly refusal: WithholdingRefusal | null;
}

/** The rule's own window covers the document date (the boundary law). */
function windowCovers(rule: WithholdingRuleCandidate, documentDate: string): boolean {
  return rule.effectiveFrom <= documentDate && (rule.effectiveTo === null || rule.effectiveTo >= documentDate);
}

/**
 * THE RULE RESOLUTION: the tenant's ACTIVE rules for the date → the
 * most-specific class (partner-specific first — the override law) →
 * exactly one rule, or the typed AMBIGUOUS refusal (fail-closed).
 * Zero candidates = NO rule matched (the honest absence — null, the
 * posting deducts nothing; a rule-less partner is a legal world).
 */
export function resolveWithholdingRule(
  rules: readonly WithholdingRuleCandidate[],
  input: { partnerId: string; documentDate: string },
): RuleResolution {
  const live = rules.filter((rule) => rule.status === "ACTIVE" && windowCovers(rule, input.documentDate));
  const partnerSpecific = live.filter((rule) => rule.partnerId === input.partnerId);
  const general = live.filter((rule) => rule.partnerId === null);
  // THE OVERRIDE LAW: the partner-specific class wins outright — the
  // general rules never apply to a partner with their own override
  // (the 0148 §1 letter: partner > jurisdiction+nature).
  const candidates = partnerSpecific.length > 0 ? partnerSpecific : general;
  if (candidates.length === 0) {
    return { rule: null, refusal: null };
  }
  if (candidates.length > 1) {
    return {
      rule: null,
      refusal: {
        kind: "RULE_AMBIGUOUS",
        partnerId: input.partnerId,
        documentDate: input.documentDate,
        ruleNos: candidates.map((rule) => rule.ruleNo).sort(),
      },
    };
  }
  return { rule: candidates[0]!, refusal: null };
}

export interface DeductionFold {
  readonly deductionAmount: string;
  readonly refusal: WithholdingRefusal | null;
}

/**
 * THE DEDUCTION FOLD: the rate percentage applied to the invoice's
 * NET figure, rounded half-up at exactly 4dp (the money rounds ONCE).
 * A NON-POSITIVE deduction folds to "0.0000" (the honest absence —
 * the posting records no WHT leg and issues no certificate; a
 * zero-amount journal line is illegal by the engine's own floor).
 */
export function withholdingDeduction(netAmount: string, ratePercent: string): DeductionFold {
  const net = new Decimal(netAmount);
  const rate = new Decimal(ratePercent);
  const deduction = net.times(rate).div(100).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const deductionAmount = deduction.toFixed(4);
  return {
    deductionAmount,
    refusal:
      deduction.isNegative() || deduction.gt(net)
        ? { kind: "DEDUCTION_EXCEEDS_BASE", baseAmount: netAmount, deductionAmount }
        : null,
  };
}
