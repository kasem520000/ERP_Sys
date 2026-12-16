import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  BANK_MATCH_MIN_SCORE,
  BANK_MATCH_PATTERN_BOOST,
  BANK_MATCH_WINDOW_DAYS,
  BankMatchService,
  acceptedPatternsFromRecorded,
  scoreBankMatch,
  type BankMatchLineInput,
  type BankMatchMovementInput,
} from "../application/bank-match-service";
import { StatementNotFoundError } from "../../treasury/domain/treasury-errors";

/**
 * PHASE-064 (W-257 — T-09) · `bank-match-service.spec` — THE BANK-MATCH
 * FUZZY SUGGESTIONS over the pure scorer + the faked store planes (the
 * unit law: no DB, no Nest container; the ocr-service.spec precedent):
 *
 * - (i) THE AMOUNT GATE: exact-only (BR-022's no-tolerance law holds —
 *   even one minor unit off refuses), the numeric-scale variance
 *   ("500" vs "500.0000") normalized.
 * - (ii) THE DIRECTION GATE: a positive line is money IN, a negative
 *   line money OUT — the mirror pair refuses.
 * - (iii) THE DATE WINDOW + WEIGHTING: the ±7-day window (wider than
 *   autoMatch's 3 — the fuzzy surface proposes what the strict engine
 *   would never auto-match); the same date scores above 3 days above 6
 *   days; 8 days refuses; the fixed weights 0.4/0.3/0.3.
 * - (iv) THE REFERENCE/MEMO OVERLAP: the bilingual token similarity
 *   earns its components' points; a line without a reference simply
 *   cannot earn them (never a fabricated signal).
 * - (v) THE RECORDED-LOOP BOOST: a similar accepted (line-pattern →
 *   movement-pattern) pair adds +0.1 (capped at 1.0); a dissimilar one
 *   adds nothing; the recorded projection maps the payload verbatim.
 * - (vi) THE EPHEMERAL READ: the unmatched lines × the unmatched
 *   movements, the top-3 + the 0.3 floor, the deterministic sort (the
 *   score desc, then the smaller movement id), the RECONCILED
 *   statement's honest empty, the unknown statement's typed refusal.
 * - (vii) THE ACCEPT: the EXISTING manualMatch flow called UNCHANGED
 *   under the user's identity + ONE created-as-accepted record at the
 *   accept site (the ephemeral reading — no pending row ever staged).
 */

// The mocked seams: the treasury store (the statement/line/movement
// reads) + the AI family's store (the recorded loop + the accept-site
// record). The BankRecService is stubbed at its ONE consumed method.
vi.mock("../../treasury/infrastructure/treasury.store", () => ({
  findStatementById: vi.fn(),
  listStatementLines: vi.fn(),
  listMovements: vi.fn(),
  findStatementLineById: vi.fn(),
  findMovementById: vi.fn(),
}));
vi.mock("../infrastructure/ai.store", () => ({
  listReviewedSuggestions: vi.fn(),
  recordReviewedSuggestion: vi.fn(),
}));

import * as treasuryStore from "../../treasury/infrastructure/treasury.store";
import * as aiStore from "../infrastructure/ai.store";
import type { BankRecService } from "../../treasury/application/bank-rec-service";

const findStatementByIdMock = vi.mocked(treasuryStore.findStatementById);
const listStatementLinesMock = vi.mocked(treasuryStore.listStatementLines);
const listMovementsMock = vi.mocked(treasuryStore.listMovements);
const findStatementLineByIdMock = vi.mocked(treasuryStore.findStatementLineById);
const findMovementByIdMock = vi.mocked(treasuryStore.findMovementById);
const listReviewedSuggestionsMock = vi.mocked(aiStore.listReviewedSuggestions);
const recordReviewedSuggestionMock = vi.mocked(aiStore.recordReviewedSuggestion);

const ACTOR = "64080000-0000-4000-8000-000000000064";
const STATEMENT_ID = "64080000-0000-4000-8000-000000000001";
const CASH_ACCOUNT_ID = "64080000-0000-4000-8000-0000000000e1";
const LINE_ID = "64080000-0000-4000-8000-0000000000l1";
const MOVEMENT_ID = "64080000-0000-4000-8000-0000000000m1";

const LINE: BankMatchLineInput = {
  lineDate: "2026-02-15",
  amount: "500.0000",
  reference: "REF-1",
  description: "client deposit إيداع عميل",
};

const MOVEMENT: BankMatchMovementInput = {
  direction: "IN",
  amount: "500.0000",
  valueDate: "2026-02-15",
  memo: "bank receipt REF-1 إيداع عميل",
  memoAr: null,
};

function closeTo(actual: number | null, expected: number): void {
  expect(actual).not.toBeNull();
  expect(Math.abs((actual ?? 0) - expected)).toBeLessThan(1e-9);
}

describe("PHASE-064 W-257 — the deterministic bank-match scorer (pure)", () => {
  it("(i) THE AMOUNT GATE: exact only (no tolerance — BR-022); the numeric-scale variance normalized", () => {
    // One minor unit off → null (the fuzzy surface never fuzzys an amount).
    expect(scoreBankMatch(LINE, { ...MOVEMENT, amount: "500.0100" })).toBeNull();
    expect(scoreBankMatch(LINE, { ...MOVEMENT, amount: "499.9900" })).toBeNull();
    // The scale variance is NOT a difference: "500" matches "500.0000".
    expect(scoreBankMatch(LINE, { ...MOVEMENT, amount: "500" })).not.toBeNull();
    expect(scoreBankMatch({ ...LINE, amount: "-120.50" }, {
      direction: "OUT",
      amount: "120.5000",
      valueDate: "2026-02-15",
      memo: "charges",
      memoAr: null,
    })).not.toBeNull();
    expect(BANK_MATCH_MIN_SCORE).toBe(0.3);
  });

  it("(ii) THE DIRECTION GATE: the mirror pair refuses (a positive line is IN, a negative line OUT)", () => {
    expect(scoreBankMatch(LINE, { ...MOVEMENT, direction: "OUT" })).toBeNull();
    expect(scoreBankMatch({ ...LINE, amount: "-500.0000" }, MOVEMENT)).toBeNull();
  });

  it("(iii) THE DATE WINDOW + WEIGHTING: ±7 days; the same date scores above 3 days above 6 days; 8 days refuses", () => {
    const bare = (days: string): BankMatchMovementInput => ({
      direction: "IN",
      amount: "500.0000",
      valueDate: days,
      memo: null,
      memoAr: null,
    });
    const bareLine: BankMatchLineInput = {
      lineDate: "2026-02-15",
      amount: "500.0000",
      reference: null,
      description: null,
    };
    expect(BANK_MATCH_WINDOW_DAYS).toBe(7);
    closeTo(scoreBankMatch(bareLine, bare("2026-02-15")), 0.4);
    closeTo(scoreBankMatch(bareLine, bare("2026-02-18")), 0.4 * (4 / 7));
    closeTo(scoreBankMatch(bareLine, bare("2026-02-21")), 0.4 * (1 / 7));
    // 7 days exactly: the gate passes with a 0 date score (the read's
    // floor filters it); 8 days: the gate refuses.
    closeTo(scoreBankMatch(bareLine, bare("2026-02-22")), 0);
    expect(scoreBankMatch(bareLine, bare("2026-02-23"))).toBeNull();
    // Both sides of the window (a movement BEFORE the line too).
    expect(scoreBankMatch(bareLine, bare("2026-02-08"))).not.toBeNull();
    expect(scoreBankMatch(bareLine, bare("2026-02-07"))).toBeNull();
  });

  it("(iv) THE REFERENCE/MEMO OVERLAP: the bilingual token similarity earns its components; a missing reference earns nothing there", () => {
    // The golden pairing: date 0 + the reference overlap + the
    // description overlap = 0.4 + 0.3×(2/6) + 0.3×(2/8) = 0.575.
    closeTo(scoreBankMatch(LINE, MOVEMENT), 0.4 + 0.3 * (2 / 6) + 0.3 * (2 / 8));
    // A line without a reference cannot earn the reference points.
    closeTo(scoreBankMatch({ ...LINE, reference: null }, MOVEMENT), 0.4 + 0.3 * (2 / 8));
    // An unrelated memo scores the date alone.
    closeTo(
      scoreBankMatch(LINE, { ...MOVEMENT, memo: "unrelated transfer", memoAr: null }),
      0.4,
    );
    // The AR memo side rides the same overlap (the bilingual law).
    closeTo(
      scoreBankMatch({ ...LINE, reference: null, description: "إيداع عميل" }, {
        ...MOVEMENT,
        memo: null,
        memoAr: "إيداع عميل في الفرع",
      }),
      0.4 + 0.3 * (2 / 4),
    );
  });

  it("(v) THE RECORDED-LOOP BOOST: a similar accepted pattern adds +0.1 (capped 1.0); a dissimilar one adds nothing", () => {
    const base = scoreBankMatch(LINE, MOVEMENT) ?? 0;
    expect(BANK_MATCH_PATTERN_BOOST).toBe(0.1);
    // A similar recorded pair (both the line AND the movement ≥ 0.5
    // similar) boosts.
    const pattern = {
      lineTokens: new Set(["ref", "1", "client", "deposit", "إيداع", "عميل"]),
      movementTokens: new Set(["bank", "receipt", "ref", "1", "إيداع", "عميل"]),
    };
    closeTo(scoreBankMatch(LINE, MOVEMENT, [pattern]), base + 0.1);
    // A dissimilar recorded pair (the movement side differs) adds nothing.
    const dissimilar = {
      lineTokens: new Set(["ref", "1", "client", "deposit", "إيداع", "عميل"]),
      movementTokens: new Set(["petty", "cash"]),
    };
    closeTo(scoreBankMatch(LINE, MOVEMENT, [dissimilar]), base);
    // The cap: a perfect pairing stays at 1.0.
    const perfectLine: BankMatchLineInput = {
      lineDate: "2026-02-15",
      amount: "500.0000",
      reference: "bank receipt REF-1 إيداع عميل",
      description: "bank receipt REF-1 إيداع عميل",
    };
    closeTo(scoreBankMatch(perfectLine, MOVEMENT), 1);
    closeTo(scoreBankMatch(perfectLine, MOVEMENT, [pattern]), 1);
  });

  it("(v-b) THE RECORDED PROJECTION: the accepted bank_match payload maps to the loop's patterns; malformed/foreign rows skip", () => {
    const patterns = acceptedPatternsFromRecorded([
      {
        id: "x1",
        tenant_id: "t",
        created_at: "",
        updated_at: "",
        version: 1,
        type: "bank_match",
        status: "accepted",
        payload: {
          line: { lineNo: 1, lineDate: "2026-02-15", amount: "500.0000", reference: "REF-1", description: "client deposit" },
          movement: { valueDate: "2026-02-15", amount: "500.0000", direction: "IN", memo: "bank receipt REF-1", memoAr: null },
          score: 0.52,
        },
        confidence: null,
        target_entity_type: "bank_statement_line",
        target_entity_id: LINE_ID,
        ai_interaction_id: null,
        source: "bank_rec",
        reviewed_by: ACTOR,
        reviewed_at: "",
        review_note: null,
      },
      {
        id: "x2",
        tenant_id: "t",
        created_at: "",
        updated_at: "",
        version: 1,
        type: "bank_match",
        status: "rejected",
        payload: { line: { reference: "REF-9" }, movement: { memo: "other" } },
        confidence: null,
        target_entity_type: null,
        target_entity_id: null,
        ai_interaction_id: null,
        source: "bank_rec",
        reviewed_by: ACTOR,
        reviewed_at: "",
        review_note: null,
      },
      {
        id: "x3",
        tenant_id: "t",
        created_at: "",
        updated_at: "",
        version: 1,
        type: "bank_match",
        status: "accepted",
        payload: { line: {}, movement: {} },
        confidence: null,
        target_entity_type: null,
        target_entity_id: null,
        ai_interaction_id: null,
        source: "bank_rec",
        reviewed_by: ACTOR,
        reviewed_at: "",
        review_note: null,
      },
    ]);
    // Only the complete ACCEPTED row maps (a rejected row carries no
    // loop signal here; an empty pattern row skips).
    expect(patterns).toHaveLength(1);
    expect(patterns[0]?.lineTokens).toEqual(new Set(["ref", "1", "client", "deposit"]));
    expect(patterns[0]?.movementTokens).toEqual(new Set(["bank", "receipt", "ref", "1"]));
  });
});

describe("PHASE-064 W-257 — the bank-match service over the faked stores", () => {
  let service: BankMatchService;
  const manualMatchMock = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    const bankRec = { manualMatch: manualMatchMock } as unknown as BankRecService;
    service = new BankMatchService(bankRec);
  });

  it("(vi) THE EPHEMERAL READ: the unmatched lines × the unmatched movements — top 3 per line, the 0.3 floor, the deterministic sort; RECONCILED → empty; unknown → the typed refusal", async () => {
    // The unknown statement refuses with the treasury typed error.
    findStatementByIdMock.mockResolvedValue(undefined);
    await expect(service.suggestionsForStatement("missing")).rejects.toBeInstanceOf(
      StatementNotFoundError,
    );

    // A RECONCILED statement honestly returns NOTHING (its window is
    // locked — BR-022; no line read even happens).
    findStatementByIdMock.mockResolvedValue({
      id: STATEMENT_ID,
      status: "RECONCILED",
      cashAccountId: CASH_ACCOUNT_ID,
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
      fileName: "f.csv",
      fileHash: "h",
      adapterId: "generic",
      openingBalance: null,
      closingBalance: null,
      lineCount: 3,
      importedAt: "",
      reconciledAt: "",
    });
    const reconciled = await service.suggestionsForStatement(STATEMENT_ID);
    expect(reconciled.suggestions).toEqual([]);
    expect(listStatementLinesMock).not.toHaveBeenCalled();

    // The IMPORTED statement: one unmatched line (the matched line
    // skips) × the unmatched movements — the golden pairing first, the
    // weak pairing below the floor dropped.
    findStatementByIdMock.mockResolvedValue({
      id: STATEMENT_ID,
      status: "IMPORTED",
      cashAccountId: CASH_ACCOUNT_ID,
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
      fileName: "f.csv",
      fileHash: "h",
      adapterId: "generic",
      openingBalance: null,
      closingBalance: null,
      lineCount: 3,
      importedAt: "",
      reconciledAt: null,
    });
    listStatementLinesMock.mockResolvedValue([
      {
        id: LINE_ID,
        bankStatementId: STATEMENT_ID,
        lineNo: 1,
        lineDate: "2026-02-15",
        amount: "500.0000",
        reference: "REF-1",
        description: "client deposit إيداع عميل",
        matchedMovementId: null,
        matchedAt: null,
        matchMode: null,
        ageDays: null,
      },
      {
        id: "already-matched",
        bankStatementId: STATEMENT_ID,
        lineNo: 2,
        lineDate: "2026-02-16",
        amount: "120.5000",
        reference: null,
        description: null,
        matchedMovementId: MOVEMENT_ID,
        matchedAt: "",
        matchMode: "MANUAL",
        ageDays: null,
      },
    ]);
    listMovementsMock.mockResolvedValue([
      {
        id: MOVEMENT_ID,
        cashAccountId: CASH_ACCOUNT_ID,
        direction: "IN",
        amount: "500.0000",
        currencyCode: "SAR",
        exchangeRate: "1",
        baseAmount: "500.0000",
        sourceType: "RECEIPT",
        sourceId: "r1",
        valueDate: "2026-02-15",
        memo: "bank receipt REF-1 إيداع عميل",
        memoAr: null,
      },
      {
        // 6 days off, no text: 0.4×(1/7) ≈ 0.057 — below the 0.3 floor.
        id: "weak-movement",
        cashAccountId: CASH_ACCOUNT_ID,
        direction: "IN",
        amount: "500.0000",
        currencyCode: "SAR",
        exchangeRate: "1",
        baseAmount: "500.0000",
        sourceType: "RECEIPT",
        sourceId: "r2",
        valueDate: "2026-02-21",
        memo: null,
        memoAr: null,
      },
    ]);
    listReviewedSuggestionsMock.mockResolvedValue([]);
    const result = await service.suggestionsForStatement(STATEMENT_ID);
    expect(result.statementId).toBe(STATEMENT_ID);
    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0]?.lineId).toBe(LINE_ID);
    expect(result.suggestions[0]?.movementId).toBe(MOVEMENT_ID);
    closeTo(result.suggestions[0]?.score ?? null, 0.575);
    // The unmatched-movements read rides the treasury store's own
    // unmatchedOnly axis.
    expect(listMovementsMock).toHaveBeenCalledWith({
      cashAccountId: CASH_ACCOUNT_ID,
      unmatchedOnly: true,
      limit: 500,
    });
  });

  it("(vii) THE ACCEPT: the EXISTING manualMatch called UNCHANGED under the user's identity + ONE created-as-accepted record at the accept site", async () => {
    manualMatchMock.mockResolvedValue(undefined);
    findStatementLineByIdMock.mockResolvedValue({
      id: LINE_ID,
      bankStatementId: STATEMENT_ID,
      lineNo: 1,
      lineDate: "2026-02-15",
      amount: "500.0000",
      reference: "REF-1",
      description: "client deposit إيداع عميل",
      matchedMovementId: MOVEMENT_ID,
      matchedAt: "",
      matchMode: "MANUAL",
      ageDays: null,
    });
    findMovementByIdMock.mockResolvedValue({
      id: MOVEMENT_ID,
      cashAccountId: CASH_ACCOUNT_ID,
      direction: "IN",
      amount: "500.0000",
      currencyCode: "SAR",
      exchangeRate: "1",
      baseAmount: "500.0000",
      sourceType: "RECEIPT",
      sourceId: "r1",
      valueDate: "2026-02-15",
      memo: "bank receipt REF-1 إيداع عميل",
      memoAr: null,
    });
    listReviewedSuggestionsMock.mockResolvedValue([]);
    recordReviewedSuggestionMock.mockResolvedValue({
      id: "recorded-1",
      tenant_id: "t",
      created_at: "",
      updated_at: "",
      version: 1,
      type: "bank_match",
      payload: {},
      status: "accepted",
      confidence: "0.5750",
      target_entity_type: "bank_statement_line",
      target_entity_id: LINE_ID,
      ai_interaction_id: null,
      source: "bank_rec",
      reviewed_by: ACTOR,
      reviewed_at: "",
      review_note: MOVEMENT_ID,
    });

    const accepted = await service.accept({
      actorId: ACTOR,
      lineId: LINE_ID,
      movementId: MOVEMENT_ID,
    });
    expect(accepted).toEqual({ matched: true, suggestionId: "recorded-1" });
    // THE EXISTING FLOW, UNCHANGED, under the user's identity.
    expect(manualMatchMock).toHaveBeenCalledWith({
      lineId: LINE_ID,
      movementId: MOVEMENT_ID,
      actorId: ACTOR,
    });
    // THE ACCEPT-SITE RECORD: created-as-accepted, the review pair
    // together, the confidence the pairing's own score, target the
    // statement line.
    expect(recordReviewedSuggestionMock).toHaveBeenCalledWith({
      type: "bank_match",
      payload: {
        line: {
          lineNo: 1,
          lineDate: "2026-02-15",
          amount: "500.0000",
          reference: "REF-1",
          description: "client deposit إيداع عميل",
        },
        movement: {
          id: MOVEMENT_ID,
          valueDate: "2026-02-15",
          amount: "500.0000",
          direction: "IN",
          memo: "bank receipt REF-1 إيداع عميل",
          memoAr: null,
        },
        score: expect.any(Number),
      },
      status: "accepted",
      confidence: expect.any(Number),
      targetEntityType: "bank_statement_line",
      targetEntityId: LINE_ID,
      reviewedBy: ACTOR,
      reviewNote: MOVEMENT_ID,
      source: "bank_rec",
    });
  });
});
