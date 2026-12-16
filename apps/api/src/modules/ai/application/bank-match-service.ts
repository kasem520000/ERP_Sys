/**
 * PHASE-064 (W-257 — T-09, dated 2026-12-18) — THE BANK-MATCH FUZZY
 * SUGGESTIONS (the master plan's D-06 THE DETERMINISTIC SUBSTRATE; the
 * phase doc §2 item 3's second arm + acceptance #6): on the
 * reconciliation screen, PROBABLE statement-line ↔ open-movement
 * pairings with scores — pure deterministic scoring, no model call.
 *
 * THE READING THIS WAVE IMPLEMENTS (disclosed — the task's own letter
 * carries both readings and asks for the choice to be disclosed): the
 * bank-match suggestions are EPHEMERAL PER READ — the suggestions API
 * COMPUTES the scored pairings on demand over the CURRENT unmatched
 * state and stages NOTHING (a reconciliation screen's suggestions are
 * a view over live data, not durable artifacts; staging every read
 * would flood the ledger with ephemeral noise). THE ACCEPTING ACT
 * executes the EXISTING BankRecService.manualMatch FLOW UNCHANGED
 * under the user's identity (never a second match engine — the accept
 * carries the same hard floors manualMatch owns: the exact amount,
 * the consistent direction, the same account, the period lock) and
 * records ONE ai_suggestions row of type bank_match AT THE ACCEPT
 * SITE — status accepted, created-as-reviewed (reviewed_by the acting
 * user, the review pair landing together). THE DETERMINISTIC LOOP:
 * the recorded accepted (line-pattern → movement-pattern) pairs boost
 * similar future pairings at ranking time (the memo/reference token
 * similarity) — the recorded ledger IS the loop, never a silent
 * weight (D-06).
 *
 * THE DETERMINISTIC SUBSTRATE LAW (D-06, disclosed): NO model call —
 * no adapter, no ai_interactions row, no cost row. The scoring is a
 * deterministic function of the tenant's own rows.
 *
 * INV-045 clause (1): the suggestion proposes ONLY — no financial
 * record is ever written by the read; the accept executes the
 * EXISTING flow under the HUMAN's identity (clause (2)).
 */
import { Decimal } from "@erp/domain-core";
import { Injectable } from "@nestjs/common";

import { BankRecService } from "../../treasury/application/bank-rec-service";
import * as treasuryStore from "../../treasury/infrastructure/treasury.store";
import { StatementNotFoundError } from "../../treasury/domain/treasury-errors";
import { memoTokens } from "../domain/classification";
import * as store from "../infrastructure/ai.store";

/** The ephemeral suggestion's type + source (the accept-site record). */
export const BANK_MATCH_SUGGESTION_TYPE = "bank_match";
export const BANK_MATCH_SUGGESTION_SOURCE = "bank_rec";

/** The unmatched-movement window the ranking reads. */
const UNMATCHED_MOVEMENT_LIMIT = 500;

/** The recorded accepted pairs the loop reads. */
const ACCEPTED_PATTERN_LIMIT = 200;

/**
 * THE ±7-DAY WINDOW (wider than autoMatch's 3 — the plan's own letter:
 * the fuzzy surface proposes what the strict engine would never
 * auto-match; the ACCEPTING act still runs the existing flow, whose
 * own date semantics belong to the human's judgment).
 */
export const BANK_MATCH_WINDOW_DAYS = 7;

/** The proposal floor: pairings below this score are noise, not
 * proposals (the plan's own letter: "min score 0.3"). */
export const BANK_MATCH_MIN_SCORE = 0.3;

/** The top-K pairings per line. */
export const BANK_MATCH_TOP_K = 3;

/** The loop's similarity floor + boost (one recorded accepted pair
 * with a similar line AND movement pattern adds this much, capped at
 * 1.0 — deterministic, disclosed). */
export const BANK_MATCH_PATTERN_FLOOR = 0.5;
export const BANK_MATCH_PATTERN_BOOST = 0.1;

/** The scoring's fixed weights: the date proximity is the anchor; the
 * reference + memo similarities refine (a line without a reference or
 * a description simply cannot earn that component's points — honest,
 * deterministic, never a fabricated signal). */
const WEIGHT_DATE = 0.4;
const WEIGHT_REFERENCE = 0.3;
const WEIGHT_MEMO = 0.3;

/** One recorded accepted pairing the loop reads (the accept-site
 * record's own payload projection). */
export interface AcceptedBankMatchPattern {
  readonly lineTokens: ReadonlySet<string>;
  readonly movementTokens: ReadonlySet<string>;
}

/** The pure scorer's line shape (the statement line — the treasury
 * store's own row projected to the scoring's needs). */
export interface BankMatchLineInput {
  readonly lineDate: string;
  readonly amount: string;
  readonly reference: string | null;
  readonly description: string | null;
}

/** The pure scorer's movement shape. */
export interface BankMatchMovementInput {
  readonly direction: "IN" | "OUT";
  readonly amount: string;
  readonly valueDate: string;
  readonly memo: string | null;
  readonly memoAr: string | null;
}

/** Canonical decimal-string comparison (numeric(19,4) strings may
 * carry differing scales: "500" vs "500.0000" — the SQL side's numeric
 * equality normalized into the JS plane). */
function canonicalAmount(value: string): string {
  const stripped = value.replace("-", "").trim();
  const [whole, fraction = ""] = stripped.split(".");
  const padded = (fraction + "0000").slice(0, 4);
  return `${whole}.${padded}`;
}

/** Whole UTC calendar days between two ISO dates (absolute). */
export function dateDaysApart(a: string, b: string): number {
  const from = new Date(`${a}T00:00:00Z`).getTime();
  const to = new Date(`${b}T00:00:00Z`).getTime();
  // UTC date boundaries are exact 86,400,000ms multiples; the count
  // rides the sanctioned Decimal helper (the ADR-0009 lint floor bans
  // every JS floating rounding — even the exact-by-construction ones).
  return new Decimal(Math.abs(to - from)).div(86_400_000).toDecimalPlaces(0).toNumber();
}

/** The Jaccard token ratio (the classification scorer's own shape). */
function tokenRatio(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) {
      intersection += 1;
    }
  }
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

/**
 * THE DETERMINISTIC BANK-MATCH SCORER (pure — the unit battery's own
 * arm): null when a GATE fails — the amount NOT exact (BR-022's no
 * tolerance law holds here too: a fuzzy date/memo never fuzzys an
 * amount), the direction inconsistent, or the value date outside the
 * ±7-day window; otherwise the weighted score 0..1:
 *
 *   score = 0.4 × (1 − daysApart/7)         — the date proximity
 *         + 0.3 × Jaccard(reference, memo)  — the reference similarity
 *         + 0.3 × Jaccard(description, memo+memoAr) — the memo tokens
 *
 * plus the recorded-loop boost: each accepted pattern whose line AND
 * movement tokens are both ≥ 0.5 similar to the current pair adds
 * +0.1 (capped at 1.0) — the recorded ledger read at ranking time.
 */
export function scoreBankMatch(
  line: BankMatchLineInput,
  movement: BankMatchMovementInput,
  acceptedPatterns?: readonly AcceptedBankMatchPattern[],
): number | null {
  // (1) THE AMOUNT GATE — exact, no tolerance (BR-022).
  if (canonicalAmount(line.amount) !== canonicalAmount(movement.amount)) {
    return null;
  }
  // (2) THE DIRECTION GATE — a positive line is money IN, a negative
  // line money OUT (the manualMatch convention, mirrored exactly).
  const lineDirection = line.amount.startsWith("-") ? "OUT" : "IN";
  if (movement.direction !== lineDirection) {
    return null;
  }
  // (3) THE DATE WINDOW — ±7 days (wider than autoMatch's 3).
  const days = dateDaysApart(line.lineDate, movement.valueDate);
  if (days > BANK_MATCH_WINDOW_DAYS) {
    return null;
  }
  const movementTokens = new Set([
    ...memoTokens(movement.memo),
    ...memoTokens(movement.memoAr),
  ]);
  const dateScore = 1 - days / BANK_MATCH_WINDOW_DAYS;
  const referenceScore =
    line.reference === null ? 0 : tokenRatio(memoTokens(line.reference), movementTokens);
  const memoScore =
    line.description === null ? 0 : tokenRatio(memoTokens(line.description), movementTokens);
  let score = WEIGHT_DATE * dateScore + WEIGHT_REFERENCE * referenceScore + WEIGHT_MEMO * memoScore;
  // (4) THE RECORDED LOOP — the accepted (line-pattern →
  // movement-pattern) pairs with a similar shape boost this pairing.
  if (acceptedPatterns !== undefined && acceptedPatterns.length > 0) {
    const lineTokens = new Set([...memoTokens(line.reference), ...memoTokens(line.description)]);
    const currentPattern: AcceptedBankMatchPattern = {
      lineTokens,
      movementTokens,
    };
    for (const pattern of acceptedPatterns) {
      const lineSimilarity = tokenRatio(currentPattern.lineTokens, pattern.lineTokens);
      const movementSimilarity = tokenRatio(currentPattern.movementTokens, pattern.movementTokens);
      if (
        lineSimilarity >= BANK_MATCH_PATTERN_FLOOR &&
        movementSimilarity >= BANK_MATCH_PATTERN_FLOOR
      ) {
        score = Math.min(1, score + BANK_MATCH_PATTERN_BOOST);
      }
    }
  }
  return Math.max(0, Math.min(1, score));
}

/** One proposed pairing (the ephemeral read's own row — the board
 * renders it; the accept carries the ids to the EXISTING flow). */
export interface BankMatchSuggestion {
  readonly lineId: string;
  readonly lineNo: number;
  readonly movementId: string;
  readonly movementDate: string;
  readonly movementDirection: "IN" | "OUT";
  readonly movementAmount: string;
  readonly movementMemo: string | null;
  readonly score: number;
  /** The display percentage (a Decimal-derived string — the ADR-0009
   * floor bans JS floating rounding everywhere, the web included; the
   * API computes it once and the web renders the string verbatim). */
  readonly scorePct: string;
}

/** The accept-site record's payload (the recorded ledger's own shape
 * — the loop reads it back at the next ranking). */
interface RecordedBankMatchPayload {
  readonly line?: {
    readonly lineNo?: unknown;
    readonly lineDate?: unknown;
    readonly amount?: unknown;
    readonly reference?: unknown;
    readonly description?: unknown;
  };
  readonly movement?: {
    readonly valueDate?: unknown;
    readonly amount?: unknown;
    readonly direction?: unknown;
    readonly memo?: unknown;
    readonly memoAr?: unknown;
  };
  readonly score?: unknown;
}

/** Map the recorded accepted bank_match rows to the loop's patterns
 * (the payload's own token projections; a malformed row skips, never
 * guesses). */
export function acceptedPatternsFromRecorded(
  rows: readonly store.AiSuggestionRow[],
): AcceptedBankMatchPattern[] {
  const patterns: AcceptedBankMatchPattern[] = [];
  for (const row of rows) {
    if (row.status !== "accepted") {
      continue;
    }
    const payload = row.payload as Partial<RecordedBankMatchPayload>;
    const line = payload?.line;
    const movement = payload?.movement;
    if (line === undefined || movement === undefined) {
      continue;
    }
    const lineTokens = new Set([
      ...memoTokens(typeof line.reference === "string" ? line.reference : null),
      ...memoTokens(typeof line.description === "string" ? line.description : null),
    ]);
    const movementTokens = new Set([
      ...memoTokens(typeof movement.memo === "string" ? movement.memo : null),
      ...memoTokens(typeof movement.memoAr === "string" ? movement.memoAr : null),
    ]);
    if (lineTokens.size === 0 || movementTokens.size === 0) {
      continue;
    }
    patterns.push({ lineTokens, movementTokens });
  }
  return patterns;
}

@Injectable()
export class BankMatchService {
  constructor(private readonly bankRec: BankRecService) {}

  /**
   * THE EPHEMERAL READ (the reconciliation screen's suggestions): the
   * statement's UNMATCHED lines × the account's UNMATCHED movements →
   * the scored pairings (top 3 per line, min score 0.3) — computed on
   * demand, NOTHING staged (the disclosed reading). A RECONCILED
   * statement honestly returns no suggestions (matching inside its
   * window is locked anyway — BR-022).
   */
  async suggestionsForStatement(statementId: string): Promise<{
    readonly statementId: string;
    readonly suggestions: readonly BankMatchSuggestion[];
  }> {
    const statement = await treasuryStore.findStatementById(statementId);
    if (statement === undefined) {
      throw new StatementNotFoundError(statementId);
    }
    if (statement.status === "RECONCILED") {
      return { statementId, suggestions: [] };
    }
    const lines = (await treasuryStore.listStatementLines(statementId)).filter(
      (line) => line.matchedMovementId === null,
    );
    if (lines.length === 0) {
      return { statementId, suggestions: [] };
    }
    const movements = await treasuryStore.listMovements({
      cashAccountId: statement.cashAccountId,
      unmatchedOnly: true,
      limit: UNMATCHED_MOVEMENT_LIMIT,
    });
    if (movements.length === 0) {
      return { statementId, suggestions: [] };
    }
    const acceptedPatterns = acceptedPatternsFromRecorded(
      await store.listReviewedSuggestions(BANK_MATCH_SUGGESTION_TYPE, ACCEPTED_PATTERN_LIMIT),
    );
    const suggestions: BankMatchSuggestion[] = [];
    for (const line of lines) {
      const scored: BankMatchSuggestion[] = [];
      for (const movement of movements) {
        const score = scoreBankMatch(
          {
            lineDate: line.lineDate,
            amount: line.amount,
            reference: line.reference,
            description: line.description,
          },
          {
            direction: movement.direction,
            amount: movement.amount,
            valueDate: movement.valueDate,
            memo: movement.memo,
            memoAr: movement.memoAr,
          },
          acceptedPatterns,
        );
        if (score === null || score < BANK_MATCH_MIN_SCORE) {
          continue;
        }
        scored.push({
          lineId: line.id,
          lineNo: line.lineNo,
          movementId: movement.id,
          movementDate: movement.valueDate,
          movementDirection: movement.direction,
          movementAmount: movement.amount,
          movementMemo: movement.memo,
          score,
          scorePct: new Decimal(score).times(100).toDecimalPlaces(0).toString(),
        });
      }
      scored.sort((a, b) => b.score - a.score || (a.movementId < b.movementId ? -1 : 1));
      suggestions.push(...scored.slice(0, BANK_MATCH_TOP_K));
    }
    return { statementId, suggestions };
  }

  /**
   * THE ACCEPTING ACT (acceptance #6 — "a bank-match suggestion
   * executes the existing reconciliation flow"): BankRecService.
   * manualMatch UNCHANGED under the user's identity (its own floors
   * stand: the exact amount, the direction, the account, the period
   * lock, the double-match refusal), then ONE ai_suggestions row of
   * type bank_match recorded AT THE ACCEPT SITE — status accepted,
   * created-as-reviewed (reviewed_by the acting user — the ephemeral
   * suggestions never stage a pending row; the completed disposition
   * is the record), the confidence the pairing's own score at the
   * accept moment (null when the user paired outside the scorer's
   * window — honest, never a fabricated confidence).
   */
  async accept(input: {
    readonly actorId: string;
    readonly lineId: string;
    readonly movementId: string;
  }): Promise<{ readonly matched: true; readonly suggestionId: string }> {
    // (1) THE EXISTING FLOW, UNCHANGED, under the human's identity —
    // every refusal it owns propagates (the typed treasury errors).
    await this.bankRec.manualMatch({
      lineId: input.lineId,
      movementId: input.movementId,
      actorId: input.actorId,
    });
    // (2) The recorded row's own payload: the line + the movement as
    // matched (the loop's pattern source).
    const line = await treasuryStore.findStatementLineById(input.lineId);
    const movement = await treasuryStore.findMovementById(input.movementId);
    if (line === undefined || movement === undefined) {
      // manualMatch just matched both — unreachable in practice; the
      // typed refusal keeps the read honest.
      throw new StatementNotFoundError(input.lineId);
    }
    const acceptedPatterns = acceptedPatternsFromRecorded(
      await store.listReviewedSuggestions(BANK_MATCH_SUGGESTION_TYPE, ACCEPTED_PATTERN_LIMIT),
    );
    const score = scoreBankMatch(
      {
        lineDate: line.lineDate,
        amount: line.amount,
        reference: line.reference,
        description: line.description,
      },
      {
        direction: movement.direction,
        amount: movement.amount,
        valueDate: movement.valueDate,
        memo: movement.memo,
        memoAr: movement.memoAr,
      },
      acceptedPatterns,
    );
    // (3) THE ACCEPT-SITE RECORD — created-as-reviewed (the ephemeral
    // reading disclosed at this file's head).
    const suggestion = await store.recordReviewedSuggestion({
      type: BANK_MATCH_SUGGESTION_TYPE,
      payload: {
        line: {
          lineNo: line.lineNo,
          lineDate: line.lineDate,
          amount: line.amount,
          reference: line.reference,
          description: line.description,
        },
        movement: {
          id: movement.id,
          valueDate: movement.valueDate,
          amount: movement.amount,
          direction: movement.direction,
          memo: movement.memo,
          memoAr: movement.memoAr,
        },
        score,
      },
      status: "accepted",
      confidence: score,
      targetEntityType: "bank_statement_line",
      targetEntityId: line.id,
      reviewedBy: input.actorId,
      reviewNote: movement.id,
      source: BANK_MATCH_SUGGESTION_SOURCE,
    });
    return { matched: true, suggestionId: suggestion.id };
  }
}
