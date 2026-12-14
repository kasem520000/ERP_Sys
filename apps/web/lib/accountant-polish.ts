/**
 * PHASE-062 (W-217 — T-09, D-16): THE ACCOUNTANT POLISH PACK's pure
 * helpers — the deterministic surfaces over the EXISTING seams (zero
 * new posting behavior, the phase doc's own law):
 *
 * - PP-08 THE DETERMINISTIC ENTRY NARRATIVE — the template renders the
 *   document's OWN fields (no AI — its AI-assisted extension is PP-16 in
 *   PHASE-064): a bilingual paragraph a reader can audit against the row
 *   beneath it, every token traceable to a field.
 * - PP-06 THE OUTLIER BAND — a configurable min/max lens over the GL
 *   trial-balance rows (the accountant's OWN threshold, applied to the
 *   rows IN HAND; the figures themselves are the engine's own words).
 * - PP-07 THE WHAT-IF SCRATCH SIMULATION — the per-account-type P&L
 *   effect + the balanced check of a HYPOTHETICAL adjustment set, exact
 *   BigInt 4-dp minor-units arithmetic over canonical decimal STRINGS
 *   (ADR-0009 — never floats; the same discipline @erp/ui's internal
 *   exact-decimal rides, kept local here because the package does not
 *   export it — the W-215 ./money subpath precedent consciously NOT
 *   widened by this wave, disclosed). NEVER a posted row: the caller
 *   renders the outcome beside the "scratch simulation" notice; no
 *   write path exists.
 * - PP-18 THE RECENTLY-CHANGED SET — the audit_events at-stamps fold to
 *   the row-id set changed since the visitor's last stamp (the
 *   highlight's own data, pure).
 */
import type { ManualJournalRow } from "./api-types";

// -- exact 4-dp decimal arithmetic (the ADR-0009 discipline) ---------------------

function toMinor(value: string): bigint {
  const negative = value.startsWith("-");
  const [int = "0", frac = ""] = value.replace("-", "").split(".");
  const minor = BigInt(int === "" ? "0" : int) * 10_000n + BigInt(frac.slice(0, 4).padEnd(4, "0"));
  return negative ? -minor : minor;
}

function fromMinor(minor: bigint): string {
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const whole = abs / 10_000n;
  const frac = (abs % 10_000n).toString().padStart(4, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

/** Exact 4-dp addition over canonical decimal strings. */
export function addExact(a: string, b: string): string {
  return fromMinor(toMinor(a) + toMinor(b));
}

/** Exact 4-dp comparison (-1 | 0 | 1). */
export function compareExact(a: string, b: string): -1 | 0 | 1 {
  const diff = toMinor(a) - toMinor(b);
  if (diff < 0n) return -1;
  if (diff > 0n) return 1;
  return 0;
}

// -- PP-08: the deterministic entry narrative ------------------------------------

/** The narrative's own words — the dictionary keys the renderer joins;
 * kept here so the helper's contract is self-describing. */
export interface NarrativeDictionary {
  readonly narrativeDraft: string;
  readonly narrativePending: string;
  readonly narrativeApproved: string;
  readonly narrativePosted: string;
  readonly narrativeDated: string;
  readonly narrativeIn: string;
  readonly narrativeLines: string;
  readonly narrativeTotals: string;
  readonly narrativeReference: string;
}

/** The doc's own fields the template renders (never a fabricated token). */
export interface NarrativeInput {
  readonly status: ManualJournalRow["status"];
  readonly entryDate: string;
  readonly currencyCode: string;
  readonly exchangeRate: string | null;
  readonly reference: string | null;
  readonly lineCount: number;
  readonly totalDebit: string;
  readonly totalCredit: string;
}

/** PP-08 — one deterministic bilingual-template paragraph. `locale`
 * picks the clause order; every value is the row's own field. */
export function journalNarrative(
  d: NarrativeDictionary,
  locale: "ar" | "en",
  input: NarrativeInput,
): string {
  const statusWord =
    input.status === "DRAFT"
      ? d.narrativeDraft
      : input.status === "PENDING_APPROVAL"
        ? d.narrativePending
        : input.status === "APPROVED"
          ? d.narrativeApproved
          : d.narrativePosted;
  const rate = input.exchangeRate === null ? "" : ` @ ${input.exchangeRate}`;
  const reference = input.reference === null ? "" : ` · ${d.narrativeReference}: ${input.reference}`;
  if (locale === "ar") {
    return (
      `${statusWord} · ${d.narrativeDated} ${input.entryDate} · ${d.narrativeIn} ` +
      `${input.currencyCode}${rate} · ${d.narrativeLines}: ${input.lineCount} · ` +
      `${d.narrativeTotals}: ${input.totalDebit} / ${input.totalCredit}${reference}`
    );
  }
  return (
    `${statusWord}, ${d.narrativeDated} ${input.entryDate}, ${d.narrativeIn} ` +
    `${input.currencyCode}${rate} · ${d.narrativeLines}: ${input.lineCount} · ` +
    `${d.narrativeTotals}: ${input.totalDebit} / ${input.totalCredit}${reference}`
  );
}

// -- PP-06: the outlier band ------------------------------------------------------

export interface OutlierBand {
  /** The inclusive floor of the "interesting" band (|balance| ≥ min). */
  readonly min: string;
  /** The inclusive ceiling of the "interesting" band (|balance| ≤ max). */
  readonly max: string;
  /** An empty band disables the lens (the plain table returns). */
  readonly enabled: boolean;
}

/** PP-06 — is this balance OUTSIDE the configured band (the outlier the
 * lens flags)? The |balance| compares against the band; a disabled band
 * never flags anything — and a MALFORMED band (the accountant typing)
 * disables the lens honestly, never a crash from a user input. */
export function isOutlier(band: OutlierBand, balance: string): boolean {
  if (!band.enabled) {
    return false;
  }
  const magnitude = balance.startsWith("-") ? balance.slice(1) : balance;
  try {
    return compareExact(magnitude, band.min) < 0 || compareExact(magnitude, band.max) > 0;
  } catch {
    return false;
  }
}

// -- PP-07: the what-if scratch simulation ---------------------------------------

/** One hypothetical adjustment line (the accountant's scratch input). */
export interface WhatIfLine {
  readonly accountId: string;
  readonly direction: "DEBIT" | "CREDIT";
  /** Canonical decimal string > 0 (ADR-0009). */
  readonly amount: string;
}

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";

/** The simulation's outcome — every figure exact, every field derivable
 * by hand from the inputs (the auditability floor). */
export interface WhatIfOutcome {
  /** Σ debits of the scratch set. */
  readonly totalDebit: string;
  /** Σ credits of the scratch set. */
  readonly totalCredit: string;
  /** The classic balanced check (Σ debit = Σ credit). */
  readonly balanced: boolean;
  /**
   * The scratch P&L effect: REVENUE credits − debits, minus EXPENSE
   * debits − credits (revenue up ⇒ net income up). The asset/equity/
   * liability lines do not move it (the P&L's own boundary).
   */
  readonly netIncomeEffect: string;
  /** The per-type fold (the render's own groups). */
  readonly byType: Readonly<Record<AccountType, { debit: string; credit: string }>>;
}

const ZERO = "0.0000";

/** PP-07 — the scratch math: exact, deterministic, NEVER a posted row. */
export function whatIfSimulation(
  accountTypes: ReadonlyMap<string, AccountType>,
  lines: readonly WhatIfLine[],
): WhatIfOutcome {
  const byType: Record<AccountType, { debit: string; credit: string }> = {
    ASSET: { debit: ZERO, credit: ZERO },
    LIABILITY: { debit: ZERO, credit: ZERO },
    EQUITY: { debit: ZERO, credit: ZERO },
    REVENUE: { debit: ZERO, credit: ZERO },
    EXPENSE: { debit: ZERO, credit: ZERO },
  };
  let totalDebit = ZERO;
  let totalCredit = ZERO;
  for (const line of lines) {
    const type = accountTypes.get(line.accountId) ?? "EXPENSE";
    const bucket = byType[type];
    if (line.direction === "DEBIT") {
      bucket.debit = addExact(bucket.debit, line.amount);
      totalDebit = addExact(totalDebit, line.amount);
    } else {
      bucket.credit = addExact(bucket.credit, line.amount);
      totalCredit = addExact(totalCredit, line.amount);
    }
  }
  // net income effect = (revenue credit − revenue debit) − (expense debit − expense credit)
  const revenueEffect = fromMinorDiff(byType.REVENUE.credit, byType.REVENUE.debit);
  const expenseEffect = fromMinorDiff(byType.EXPENSE.debit, byType.EXPENSE.credit);
  const netIncomeEffect = fromMinorDiff(revenueEffect, expenseEffect);
  return {
    totalDebit,
    totalCredit,
    balanced: compareExact(totalDebit, totalCredit) === 0,
    netIncomeEffect,
    byType,
  };
}

/** credit − debit (the sign-aware difference of two canonical strings). */
function fromMinorDiff(a: string, b: string): string {
  return fromMinor(toMinor(a) - toMinor(b));
}

// -- PP-18: the recently-changed set ----------------------------------------------

/** One audit_events row the highlight folds (the W-216 timeline read's
 * own wire shape, the fields the fold needs). */
export interface RecentEventRow {
  readonly entityId: string;
  readonly at: string;
}

/** PP-18 — the row-id set changed since the visitor's last stamp. Pure:
 * ids whose latest at is strictly newer than the stamp. */
export function recentlyChangedIds(
  events: readonly RecentEventRow[],
  lastVisitStamp: string | null,
): ReadonlySet<string> {
  if (lastVisitStamp === null) {
    return new Set();
  }
  const changed = new Map<string, string>();
  for (const event of events) {
    const existing = changed.get(event.entityId);
    if (existing === undefined || event.at > existing) {
      changed.set(event.entityId, event.at);
    }
  }
  const ids = new Set<string>();
  for (const [id, at] of changed) {
    if (at > lastVisitStamp) {
      ids.add(id);
    }
  }
  return ids;
}
