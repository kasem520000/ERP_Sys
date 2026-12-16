/**
 * PHASE-064 (W-260 — T-12, dated 2026-12-18) — THE ANOMALY
 * DETECTION'S PURE KERNEL (the master plan's D-06 THE DETERMINISTIC
 * SUBSTRATE; the phase doc §2 item 5 + G-07 + acceptance #6): the
 * outlier scoring of the tenant's recent journal lines against the
 * tenant's OWN posting history, on FOUR disclosed axes — amounts ·
 * accounts · timing · partners — with the combined score the MAXIMUM
 * single signal (never an arbitrary weighted blend).
 *
 * THE LAW: every axis is a deterministic function of the tenant's own
 * rows; a thin history floor guards each axis (fewer than the floor's
 * samples → that axis contributes 0, never a signal invented from a
 * handful of rows); the anomaly cut is disclosed (combined ≥ 0.75);
 * the output is ADVISORY — the caller (the service) opens cases in
 * the 058 queue; NOTHING ever blocks a posting (the run API reads the
 * POSTED ledger; the posting path is never touched).
 *
 * Determinism: no clock, no locale, no DB — the same history always
 * produces the same anomalies, in the same order; the money figures
 * ride the Decimal helpers (ADR-0009).
 */
import { Decimal } from "@erp/domain-core";

/** One history line as the run reads it (the posted journal line's own
 * projection: the account, the partner, the amount, the entry date). */
export interface AnomalyLine {
  readonly accountId: string;
  readonly partnerId: string | null;
  readonly amount: string;
  readonly entryDate: string;
}

/** The thin-history floor per axis: below this sample count the axis
 * contributes 0 (the honest disclosure — never a signal from a
 * handful of rows). */
export const AMOUNT_AXIS_FLOOR = 5;
export const PARTNER_AXIS_FLOOR = 5;
export const ACCOUNT_AXIS_FLOOR = 5;
export const TIMING_AXIS_FLOOR = 20;

/** The anomaly cut: a line whose combined (max) axis score reaches
 * this floor is an anomaly (disclosed; a single STRONG signal, never
 * a blend of weak ones). */
export const ANOMALY_CUT = 0.75;

/** The amount axis's z-band: |z| ≤ LOW → 0; |z| ≥ HIGH → 1.0 (linear
 * between — deterministic, disclosed). */
const AMOUNT_Z_LOW = 2;
const AMOUNT_Z_HIGH = 6;

/** The baseline the scorer builds once over the history window (the
 * per-account amount stats + the per-partner account distribution +
 * the per-account partner sets + the tenant's weekday distribution). */
export interface AnomalyBaseline {
  readonly accountCount: number;
  readonly partnerCount: number;
  readonly lineCount: number;
}

interface InternalBaseline {
  readonly byAccount: Map<string, { count: number; amounts: Decimal[] }>;
  readonly accountsByPartner: Map<string, Map<string, number>>;
  readonly partnersByAccount: Map<string, Map<string, number>>;
  readonly weekdayCounts: number[];
  readonly lineCount: number;
}

/** THE BASELINE (pure): the per-account amount populations, the
 * partner↔account distributions, and the weekday histogram. */
export function buildBaseline(history: readonly AnomalyLine[]): InternalBaseline {
  const byAccount = new Map<string, { count: number; amounts: Decimal[] }>();
  const accountsByPartner = new Map<string, Map<string, number>>();
  const partnersByAccount = new Map<string, Map<string, number>>();
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  for (const line of history) {
    const account = byAccount.get(line.accountId) ?? { count: 0, amounts: [] };
    account.count += 1;
    try {
      account.amounts.push(new Decimal(line.amount));
    } catch {
      // A malformed amount never enters the population (the honest
      // skip — the line was already validated at its own write seam).
    }
    byAccount.set(line.accountId, account);
    if (line.partnerId !== null) {
      const partnerAccounts = accountsByPartner.get(line.partnerId) ?? new Map<string, number>();
      partnerAccounts.set(line.accountId, (partnerAccounts.get(line.accountId) ?? 0) + 1);
      accountsByPartner.set(line.partnerId, partnerAccounts);
    }
    const accountPartners = partnersByAccount.get(line.accountId) ?? new Map<string, number>();
    const partnerKey = line.partnerId ?? "__none__";
    accountPartners.set(partnerKey, (accountPartners.get(partnerKey) ?? 0) + 1);
    partnersByAccount.set(line.accountId, accountPartners);
    const weekday = new Date(`${line.entryDate}T00:00:00Z`).getUTCDay();
    weekdayCounts[weekday] = (weekdayCounts[weekday] ?? 0) + 1;
  }
  return { byAccount, accountsByPartner, partnersByAccount, weekdayCounts, lineCount: history.length };
}

/** One axis's own score (0..1 — the disclosed per-axis evidence the
 * case detail carries). */
export interface AnomalyAxisScores {
  readonly amount: number;
  readonly account: number;
  readonly partner: number;
  readonly timing: number;
}

/** One scored line (the run's own row — the combined score is the MAX
 * single signal, each axis disclosed). */
export interface ScoredAnomalyLine extends AnomalyLine {
  readonly axes: AnomalyAxisScores;
  readonly combined: number;
}

/** The amount axis: the line's amount vs its OWN account's population
 * (the mean + σ over the account's history amounts — the deviation
 * z-band [LOW, HIGH] mapped linearly to 0..1; a thin account (< the
 * floor's samples) contributes 0). */
function amountAxisScore(
  line: AnomalyLine,
  baseline: InternalBaseline,
): number {
  const account = baseline.byAccount.get(line.accountId);
  if (account === undefined || account.amounts.length < AMOUNT_AXIS_FLOOR) {
    return 0;
  }
  let sum = new Decimal(0);
  for (const value of account.amounts) {
    sum = sum.plus(value);
  }
  const mean = sum.dividedBy(account.amounts.length);
  let sqSum = new Decimal(0);
  for (const value of account.amounts) {
    const diff = value.minus(mean);
    sqSum = sqSum.plus(diff.times(diff));
  }
  const variance = sqSum.dividedBy(account.amounts.length);
  if (variance.lessThanOrEqualTo(0)) {
    return 0;
  }
  const sigma = variance.sqrt();
  let z: Decimal;
  try {
    z = new Decimal(line.amount).minus(mean).abs().dividedBy(sigma);
  } catch {
    return 0;
  }
  if (!z.isFinite()) {
    return 0;
  }
  if (z.lessThanOrEqualTo(AMOUNT_Z_LOW)) {
    return 0;
  }
  if (z.greaterThanOrEqualTo(AMOUNT_Z_HIGH)) {
    return 1;
  }
  // The linear band (z − LOW)/(HIGH − LOW) — the Decimal arithmetic
  // with a 4dp projection (a ratio, never money).
  return z
    .minus(AMOUNT_Z_LOW)
    .dividedBy(AMOUNT_Z_HIGH - AMOUNT_Z_LOW)
    .toDecimalPlaces(4)
    .toNumber();
}

/** The account axis: the partner's OWN history never used this account
 * (a partner with ≥ the floor's history lines posting on a brand-new
 * account — the novelty signal; 1.0 or 0). */
function accountAxisScore(
  line: AnomalyLine,
  baseline: InternalBaseline,
): number {
  if (line.partnerId === null) {
    return 0;
  }
  const partnerAccounts = baseline.accountsByPartner.get(line.partnerId);
  if (partnerAccounts === undefined) {
    return 0;
  }
  let total = 0;
  for (const count of partnerAccounts.values()) {
    total += count;
  }
  if (total < PARTNER_AXIS_FLOOR) {
    return 0;
  }
  return partnerAccounts.has(line.accountId) ? 0 : 1;
}

/** The partner axis: the account's OWN history never saw this partner
 * (an account with ≥ the floor's history lines receiving a brand-new
 * partner — the mirror novelty signal; 1.0 or 0). */
function partnerAxisScore(
  line: AnomalyLine,
  baseline: InternalBaseline,
): number {
  const accountPartners = baseline.partnersByAccount.get(line.accountId);
  if (accountPartners === undefined) {
    return 0;
  }
  let total = 0;
  for (const count of accountPartners.values()) {
    total += count;
  }
  if (total < ACCOUNT_AXIS_FLOOR) {
    return 0;
  }
  return accountPartners.has(line.partnerId ?? "__none__") ? 0 : 1;
}

/** The timing axis: the rarity of the line's weekday against the
 * tenant's OWN weekday distribution (a weekday carrying none of the ≥
 * FLOOR-line history → 1.0; its share rises → the score falls; a thin
 * history → 0). */
function timingAxisScore(
  line: AnomalyLine,
  baseline: InternalBaseline,
): number {
  if (baseline.lineCount < TIMING_AXIS_FLOOR) {
    return 0;
  }
  const weekday = new Date(`${line.entryDate}T00:00:00Z`).getUTCDay();
  const count = baseline.weekdayCounts[weekday] ?? 0;
  return new Decimal(1).minus(new Decimal(count).dividedBy(baseline.lineCount)).toDecimalPlaces(4).toNumber();
}

/** THE SCORING (pure): the four axes → the combined = the MAX single
 * signal (a strong novelty or deviation alone carries the anomaly;
 * weak blended signals never do — the disclosed cut's own law). */
export function scoreAnomalyLine(
  line: AnomalyLine,
  baseline: InternalBaseline,
): ScoredAnomalyLine {
  const axes: AnomalyAxisScores = {
    amount: amountAxisScore(line, baseline),
    account: accountAxisScore(line, baseline),
    partner: partnerAxisScore(line, baseline),
    timing: timingAxisScore(line, baseline),
  };
  const combined = Math.max(axes.amount, axes.account, axes.partner, axes.timing);
  return { ...line, axes, combined };
}

/**
 * THE DETECTION (pure): the most recent `evaluateLast` lines scored
 * against the baseline built over the ENTIRE history window (the
 * lines before them — the baseline INCLUDES the evaluated lines? NO:
 * the caller passes the HISTORY window; the evaluated lines are scored
 * against it verbatim, and the anomalies are the lines whose combined
 * score ≥ the disclosed cut, in the deterministic input order).
 */
export function detectAnomalies(
  history: readonly AnomalyLine[],
  evaluate: readonly AnomalyLine[],
): readonly ScoredAnomalyLine[] {
  const baseline = buildBaseline(history);
  const anomalies: ScoredAnomalyLine[] = [];
  for (const line of evaluate) {
    const scored = scoreAnomalyLine(line, baseline);
    if (scored.combined >= ANOMALY_CUT) {
      anomalies.push(scored);
    }
  }
  return anomalies;
}

export { buildBaseline as buildAnomalyBaseline };
