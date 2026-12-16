import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ClassificationService,
  CLASSIFICATION_SUGGESTION_TYPE,
  loopEntriesFromRecorded,
} from "../application/classification-service";
import {
  CLASSIFICATION_ACCEPTED_BOOST,
  CLASSIFICATION_LOOP_BASE,
  CLASSIFICATION_REJECTED_PENALTY,
  memoTokens,
  scoreClassification,
  type ClassificationHistoryLine,
  type ClassificationLoopEntry,
} from "../domain/classification";
import { AiSuggestionNotFoundError, AiSuggestionStateError } from "../domain/ai-errors";

/**
 * PHASE-064 (W-256 — T-08) · `classification-service.spec` — THE GL
 * CLASSIFICATION SUGGESTER over the faked store plane (the unit law:
 * no DB, no Nest container; the ocr-service.spec precedent), the pure
 * scorer exported for its own battery:
 *
 * - (i) THE PARTNER ARM: the partner's historical account distribution —
 *   the most frequent account weighted by count; the deterministic tie
 *   on the smaller account id.
 * - (ii) THE ITEM ARM + the arm precedence (partner > item > memo on
 *   equal scores).
 * - (iii) THE MEMO ARM: the bilingual token overlap (the Arabic +
 *   English Jaccard over the historical memos; the tokenizer's
 *   punctuation/diacritics/tatweel folds).
 * - (iv) THE LEARNING LOOP (the recorded ledger, never silent weights):
 *   the accepted rows BOOST their account (+0.25 each, the cap 1.0),
 *   an account NO history arm proposed opens at the accepted-loop base
 *   (the arm "accepted-loop"), and the rejected rows PENALIZE (−0.25
 *   each, the ≤ 0 drop — a rejected account never rides its own
 *   rejections back in).
 * - (v) THE NO-PROPOSAL CASE: the fresh tenant (no history, no loop)
 *   proposes NOTHING — the honest null, never a guess.
 * - (vi) THE SERVICE: the staged row's own shape (type gl_account,
 *   status pending, the score confidence, the payload = the proposal +
 *   the target + the arm, NO ai_interaction_id — D-06: no model call)
 *   + the no-proposal pass-through + the shared resolve's typed
 *   refusals (unknown id, the non-pending row — the review-pair law).
 */

// The SINGLE mocked seam: the AI family's store (the ocr-service.spec
// precedent — the suggestion register + this suggester's own reads).
vi.mock("../infrastructure/ai.store", () => ({
  listPostingHistory: vi.fn(),
  listReviewedSuggestions: vi.fn(),
  insertSuggestion: vi.fn(),
  getSuggestion: vi.fn(),
  reviewSuggestion: vi.fn(),
  listSuggestions: vi.fn(),
}));

import * as store from "../infrastructure/ai.store";

const listPostingHistoryMock = vi.mocked(store.listPostingHistory);
const listReviewedSuggestionsMock = vi.mocked(store.listReviewedSuggestions);
const insertSuggestionMock = vi.mocked(store.insertSuggestion);
const getSuggestionMock = vi.mocked(store.getSuggestion);
const reviewSuggestionMock = vi.mocked(store.reviewSuggestion);
const listSuggestionsMock = vi.mocked(store.listSuggestions);

const PARTNER_A = "64070000-0000-4000-8000-0000000000a1";
const PARTNER_B = "64070000-0000-4000-8000-0000000000a2";
const ITEM_X = "64070000-0000-4000-8000-0000000000b1";
const ACCOUNT_EXPENSE = "64070000-0000-4000-8000-0000000000e1";
const ACCOUNT_RENT = "64070000-0000-4000-8000-0000000000e2";
const ACCOUNT_UTILITIES = "64070000-0000-4000-8000-0000000000e3";

function historyLine(
  overrides: Partial<ClassificationHistoryLine> = {},
): ClassificationHistoryLine {
  return {
    accountId: ACCOUNT_EXPENSE,
    partnerId: null,
    itemId: null,
    memo: null,
    memoAr: null,
    ...overrides,
  };
}

function suggestionRow(overrides: {
  status: string;
  payload: Record<string, unknown>;
}): store.AiSuggestionRow {
  return {
    id: "64070000-0000-4000-8000-0000000000f1",
    tenant_id: "64070000-0000-4000-8000-000000000001",
    created_at: "2026-12-18T00:00:00Z",
    updated_at: "2026-12-18T00:00:00Z",
    version: 1,
    type: CLASSIFICATION_SUGGESTION_TYPE,
    payload: overrides.payload,
    status: overrides.status,
    confidence: null,
    target_entity_type: null,
    target_entity_id: null,
    ai_interaction_id: null,
    source: "api",
    reviewed_by: "64070000-0000-4000-8000-000000000064",
    reviewed_at: "2026-12-18T00:00:00Z",
    review_note: null,
  };
}

describe("PHASE-064 W-256 — the deterministic classification scorer (pure)", () => {
  it("(i) THE PARTNER ARM: the most frequent account for the partner, weighted by count; ties break on the smaller account id", () => {
    const history = [
      historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_EXPENSE }),
      historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_EXPENSE }),
      historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_RENT }),
      historyLine({ partnerId: PARTNER_B, accountId: ACCOUNT_UTILITIES }),
    ];
    const proposal = scoreClassification(history, { partnerId: PARTNER_A });
    expect(proposal).toEqual({ accountId: ACCOUNT_EXPENSE, score: 2 / 3, arm: "partner" });
    // A partner with an even split ties deterministically on the
    // smaller account id.
    const tied = scoreClassification(
      [
        historyLine({ partnerId: PARTNER_B, accountId: ACCOUNT_UTILITIES }),
        historyLine({ partnerId: PARTNER_B, accountId: ACCOUNT_RENT }),
      ],
      { partnerId: PARTNER_B },
    );
    expect(tied?.accountId).toBe(ACCOUNT_RENT);
    expect(tied?.score).toBe(0.5);
  });

  it("(ii) THE ITEM ARM + the arm precedence: partner > item > memo on equal scores", () => {
    const history = [
      historyLine({ partnerId: PARTNER_A, itemId: ITEM_X, accountId: ACCOUNT_EXPENSE }),
      historyLine({ itemId: ITEM_X, accountId: ACCOUNT_RENT }),
      historyLine({ itemId: ITEM_X, accountId: ACCOUNT_RENT }),
    ];
    // The item arm alone: ITEM_X → RENT at 2/3.
    const itemOnly = scoreClassification(history, { itemId: ITEM_X });
    expect(itemOnly).toEqual({ accountId: ACCOUNT_RENT, score: 2 / 3, arm: "item" });
    // The partner arm alone: PARTNER_A → EXPENSE at 1.0 — when BOTH
    // match at the same score the PARTNER arm wins the precedence.
    const both = scoreClassification(history, { partnerId: PARTNER_A, itemId: ITEM_X });
    expect(both).toEqual({ accountId: ACCOUNT_EXPENSE, score: 1, arm: "partner" });
  });

  it("(iii) THE MEMO ARM: the bilingual token overlap (Arabic + English), the punctuation/diacritics/tatweel folds", () => {
    // The tokenizer: whitespace/punctuation splits; the Arabic
    // diacritics + tatweel fold to the bare letters.
    expect(memoTokens("صيانة سنوية — سنوية!")).toEqual(new Set(["صيانة", "سنوية"]));
    expect(memoTokens("Rent - Q4")).toEqual(new Set(["rent", "q4"]));
    expect(memoTokens("دفــع الكهــرباء")).toEqual(new Set(["دفع", "الكهرباء"]));
    const history = [
      historyLine({ memo: "quarterly rent", accountId: ACCOUNT_RENT }),
      historyLine({ memoAr: "إيجار ربع سنوي", accountId: ACCOUNT_RENT }),
      historyLine({ memo: "coffee supplies", accountId: ACCOUNT_EXPENSE }),
    ];
    // The EN target overlaps the EN memo fully: {quarterly, rent} ∩
    // {quarterly, rent} / {quarterly, rent} = Jaccard 1.0 on that line.
    const enProposal = scoreClassification(history, { memo: "rent quarterly" });
    expect(enProposal?.accountId).toBe(ACCOUNT_RENT);
    expect(enProposal?.arm).toBe("memo");
    expect(enProposal?.score).toBe(1);
    // The AR target rides the AR memo (the bilingual overlap).
    const arProposal = scoreClassification(history, { memoAr: "إيجار ربع سنوي" });
    expect(arProposal).toEqual({ accountId: ACCOUNT_RENT, score: 1, arm: "memo" });
    // A token-bearing target with NO overlap proposes nothing.
    expect(scoreClassification(history, { memo: "legal fees" })).toBeNull();
  });

  it("(iv) THE LEARNING LOOP: accepted rows boost (+0.25, capped 1.0), the loop-only account opens at the accepted-loop arm, rejected rows penalize and drop at ≤ 0", () => {
    const history = [
      historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_EXPENSE }),
      historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_EXPENSE }),
      historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_RENT }),
    ];
    // (a) one accepted (PARTNER_A → EXPENSE) row boosts 2/3 → 11/12.
    const boosted = scoreClassification(
      history,
      { partnerId: PARTNER_A },
      [{ partnerId: PARTNER_A, itemId: null, accountId: ACCOUNT_EXPENSE, accepted: true }],
    );
    expect(boosted).toEqual({
      accountId: ACCOUNT_EXPENSE,
      score: 2 / 3 + CLASSIFICATION_ACCEPTED_BOOST,
      arm: "partner",
    });
    // (b) a loop entry for an account NO history arm proposed opens at
    // the accepted-loop base (0.60 + 0.25 = 0.85) with its own arm.
    const loopOnly = scoreClassification(
      history,
      { partnerId: PARTNER_A },
      [{ partnerId: PARTNER_A, itemId: null, accountId: ACCOUNT_UTILITIES, accepted: true }],
    );
    expect(loopOnly).toEqual({
      accountId: ACCOUNT_UTILITIES,
      score: CLASSIFICATION_LOOP_BASE + CLASSIFICATION_ACCEPTED_BOOST,
      arm: "accepted-loop",
    });
    // (c) the rejected penalty: two rejections drop EXPENSE 2/3 − 0.5 →
    // RENT (1/3) wins — the recorded sequence changed the proposal.
    const penalized = scoreClassification(
      history,
      { partnerId: PARTNER_A },
      [
        { partnerId: PARTNER_A, itemId: null, accountId: ACCOUNT_EXPENSE, accepted: false },
        { partnerId: PARTNER_A, itemId: null, accountId: ACCOUNT_EXPENSE, accepted: false },
      ],
    );
    expect(penalized).toEqual({ accountId: ACCOUNT_RENT, score: 1 / 3, arm: "partner" });
    // (d) a fully-penalized account is DROPPED (≤ 0) — never re-proposed
    // through its own rejections: EXPENSE at 0.25 − 0.25 = 0 falls away
    // and the runner-up UTILITIES (0.75) takes the proposal.
    const dropped = scoreClassification(
      [
        historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_EXPENSE }),
        historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_UTILITIES }),
        historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_UTILITIES }),
        historyLine({ partnerId: PARTNER_A, accountId: ACCOUNT_UTILITIES }),
      ],
      { partnerId: PARTNER_A },
      [{ partnerId: PARTNER_A, itemId: null, accountId: ACCOUNT_EXPENSE, accepted: false }],
    );
    expect(dropped).toEqual({ accountId: ACCOUNT_UTILITIES, score: 0.75, arm: "partner" });
    // And the pure-null case: a rejected-only loop NEVER opens a
    // candidate (no history + no accepted row → nothing proposes).
    expect(
      scoreClassification(
        [],
        { partnerId: PARTNER_A },
        [{ partnerId: PARTNER_A, itemId: null, accountId: ACCOUNT_EXPENSE, accepted: false }],
      ),
    ).toBeNull();
    // (e) a DIFFERENT shape's loop rows never contribute (the same-shape
    // law: the partner/item must match the target).
    const otherPartner: ClassificationLoopEntry[] = [
      { partnerId: PARTNER_B, itemId: null, accountId: ACCOUNT_UTILITIES, accepted: true },
    ];
    expect(scoreClassification(history, { partnerId: PARTNER_A }, otherPartner)?.accountId).toBe(
      ACCOUNT_EXPENSE,
    );
  });

  it("(v) THE NO-PROPOSAL CASE: the fresh tenant (no history, no loop) proposes NOTHING", () => {
    expect(scoreClassification([], { partnerId: PARTNER_A })).toBeNull();
    expect(scoreClassification([], { memo: "anything" })).toBeNull();
    expect(scoreClassification([], {})).toBeNull();
    expect(CLASSIFICATION_REJECTED_PENALTY).toBe(0.25);
  });
});

describe("PHASE-064 W-256 — the classification service over the faked store", () => {
  let service: ClassificationService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new ClassificationService();
  });

  it("(vi-a) THE STAGED ROW'S OWN SHAPE: type gl_account, status pending, the score confidence, the payload {proposal, target, arm}, NO ai_interaction_id (D-06)", async () => {
    listPostingHistoryMock.mockResolvedValue([
      { accountId: ACCOUNT_EXPENSE, partnerId: PARTNER_A, itemId: null, memo: null, memoAr: null, entryDate: "2026-12-01" },
      { accountId: ACCOUNT_EXPENSE, partnerId: PARTNER_A, itemId: null, memo: null, memoAr: null, entryDate: "2026-12-02" },
      { accountId: ACCOUNT_RENT, partnerId: PARTNER_A, itemId: null, memo: null, memoAr: null, entryDate: "2026-12-03" },
    ]);
    listReviewedSuggestionsMock.mockResolvedValue([]);
    insertSuggestionMock.mockResolvedValue(
      suggestionRow({ status: "pending", payload: {} }),
    );

    const result = await service.suggest({
      actorId: "64070000-0000-4000-8000-000000000064",
      target: { partnerId: PARTNER_A, memo: "supplies" },
    });

    expect(result.proposal).toEqual({ accountId: ACCOUNT_EXPENSE, score: 2 / 3, arm: "partner" });
    expect(insertSuggestionMock).toHaveBeenCalledWith({
      type: CLASSIFICATION_SUGGESTION_TYPE,
      payload: {
        proposal: { accountId: ACCOUNT_EXPENSE, score: 2 / 3 },
        target: { partnerId: PARTNER_A, memo: "supplies" },
        arm: "partner",
      },
      status: "pending",
      confidence: 2 / 3,
      targetEntityType: null,
      targetEntityId: null,
      aiInteractionId: null,
      source: "api",
    });
    expect(result.suggestionId).toBe("64070000-0000-4000-8000-0000000000f1");
    // The deterministic substrate (D-06): the suggestion row is the ONLY
    // record — no interaction id ever links.
  });

  it("(vi-b) THE NO-PROPOSAL PASS-THROUGH: nothing staged, the honest null", async () => {
    listPostingHistoryMock.mockResolvedValue([]);
    listReviewedSuggestionsMock.mockResolvedValue([]);
    const result = await service.suggest({
      actorId: null,
      target: { partnerId: PARTNER_A },
    });
    expect(result).toEqual({ suggestionId: null, proposal: null });
    expect(insertSuggestionMock).not.toHaveBeenCalled();
  });

  it("(vi-c) THE SHARED RESOLVE: the pending row transitions with the reviewer; the non-pending and the unknown id refuse (the review-pair law)", async () => {
    const pending = suggestionRow({ status: "pending", payload: {} });
    getSuggestionMock.mockResolvedValue(pending);
    reviewSuggestionMock.mockResolvedValue({
      ...pending,
      status: "accepted",
    });
    const resolved = await service.resolve({
      suggestionId: pending.id,
      status: "accepted",
      actorId: "64070000-0000-4000-8000-000000000064",
      note: "النمط صحيح",
    });
    expect(resolved.status).toBe("accepted");
    expect(reviewSuggestionMock).toHaveBeenCalledWith(pending.id, {
      status: "accepted",
      reviewedBy: "64070000-0000-4000-8000-000000000064",
      note: "النمط صحيح",
    });
    // The non-pending row refuses (the review-pair law).
    const accepted = suggestionRow({ status: "accepted", payload: {} });
    getSuggestionMock.mockResolvedValue(accepted);
    await expect(
      service.resolve({ suggestionId: accepted.id, status: "rejected", actorId: "u" }),
    ).rejects.toBeInstanceOf(AiSuggestionStateError);
    // The unknown id refuses.
    getSuggestionMock.mockResolvedValue(undefined);
    await expect(
      service.resolve({ suggestionId: "missing", status: "dismissed", actorId: "u" }),
    ).rejects.toBeInstanceOf(AiSuggestionNotFoundError);
  });

  it("(vi-d) THE QUEUE READ: the board's filter passes through to the store", async () => {
    listSuggestionsMock.mockResolvedValue({ rows: [], total: 0 });
    await service.queue({ status: "pending", type: CLASSIFICATION_SUGGESTION_TYPE });
    expect(listSuggestionsMock).toHaveBeenCalledWith({
      status: "pending",
      type: CLASSIFICATION_SUGGESTION_TYPE,
      limit: 100,
    });
  });

  it("(vi-e) THE LOOP PROJECTION: the recorded rows map to the loop entries; the malformed/foreign payloads skip, never guess", () => {
    const entries = loopEntriesFromRecorded([
      suggestionRow({
        status: "accepted",
        payload: {
          proposal: { accountId: ACCOUNT_EXPENSE, score: 0.75 },
          target: { partnerId: PARTNER_A, itemId: null },
          arm: "partner",
        },
      }),
      suggestionRow({
        status: "rejected",
        payload: {
          proposal: { accountId: ACCOUNT_RENT, score: 0.5 },
          target: { partnerId: PARTNER_B, itemId: ITEM_X },
          arm: "item",
        },
      }),
      suggestionRow({ status: "accepted", payload: { proposal: {}, target: {} } }),
      suggestionRow({ status: "dismissed", payload: { proposal: { accountId: ACCOUNT_UTILITIES } } }),
    ]);
    expect(entries).toEqual([
      { partnerId: PARTNER_A, itemId: null, accountId: ACCOUNT_EXPENSE, accepted: true },
      { partnerId: PARTNER_B, itemId: ITEM_X, accountId: ACCOUNT_RENT, accepted: false },
    ]);
  });
});
