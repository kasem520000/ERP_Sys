/**
 * PHASE-064 (W-256 — T-08, dated 2026-12-18) — THE GL CLASSIFICATION
 * SUGGESTER'S DETERMINISTIC SCORER (the master plan's D-06 THE
 * DETERMINISTIC SUBSTRATE, the phase doc §2 item 3's first arm +
 * acceptance #6): pure, model-free scoring over the TENANT'S OWN posting
 * history — never a model call, never a silent weight (the 058 fence
 * precedent). Three history arms each produce candidate
 * (accountId, score 0..1) pairs:
 *
 * 1. THE PARTNER ARM: the partner's historical account distribution —
 *    the most frequent account for that partner, the score weighted by
 *    count (count(account) / count(the partner's lines)).
 * 2. THE ITEM ARM: the item's own distribution, the same weighting.
 * 3. THE MEMO ARM: the memo token overlap — the target's bilingual
 *    tokens (memo + memoAr) vs each historical line's tokens, the
 *    Jaccard ratio; an account's memo score is its best line's ratio
 *    (only > 0 ratios propose).
 *
 * THE LEARNING LOOP (the recorded ledger, never silent weights): the
 * accepted/rejected `ai_suggestions` rows of type gl_account with the
 * SAME target shape boost/penalize their account at ranking time — each
 * accepted (partner/item → account) row adds +0.25 to that account's
 * candidate (or opens an accepted-loop candidate at 0.60 when no
 * history arm proposed it); each rejected row subtracts 0.25 (a
 * candidate that falls to ≤ 0 is dropped — a rejected account is never
 * re-proposed through its own rejections). The loop-originated
 * candidates carry the arm "accepted-loop" (the recorded sequence IS
 * the loop — acceptance #6's "improve over a recorded accept/reject
 * sequence" is the ledger read, nothing else).
 *
 * Determinism: every tie breaks on the lexicographically smaller
 * account id; the arm precedence on equal scores is
 * partner > item > memo (the ranking's own declared order). The
 * combined proposal is the best-scoring candidate; null when nothing
 * proposes (the honest no-proposal — the user picks the account, never
 * a guess).
 *
 * INV-045 floor: the proposal is DATA ONLY — it never bypasses the
 * account validation rules (the accepting act posts through the
 * existing document flows; this scorer never writes anything).
 */

/** One historical posting line (the tenant's own journal history —
 * journal_lines ⋈ journal_entries read at the service). */
export interface ClassificationHistoryLine {
  readonly accountId: string;
  readonly partnerId?: string | null;
  readonly itemId?: string | null;
  readonly memo?: string | null;
  readonly memoAr?: string | null;
}

/** The new line the suggester proposes an account for (the user's own
 * draft context — partner/item/memo as typed on the document line). */
export interface ClassificationTarget {
  readonly partnerId?: string;
  readonly itemId?: string;
  readonly memo?: string;
  readonly memoAr?: string;
}

/** One recorded review row feeding the loop (the ai_suggestions ledger
 * of type gl_account — accepted or rejected, the payload's own target
 * shape). */
export interface ClassificationLoopEntry {
  readonly partnerId?: string | null;
  readonly itemId?: string | null;
  readonly accountId: string;
  readonly accepted: boolean;
}

/** The ranking's arms: the three history arms + the recorded-ledger
 * loop arm. */
export type ClassificationArm = "partner" | "item" | "memo" | "accepted-loop";

/** The deterministic proposal (the best-scoring candidate). */
export interface ClassificationProposal {
  readonly accountId: string;
  readonly score: number;
  readonly arm: ClassificationArm;
}

/** The loop's own constants (disclosed, deterministic — never tuned
 * per tenant): the accepted boost, the rejected penalty, and the
 * accepted-loop candidate's opening weight (an accepted pattern with
 * NO history arm still proposes — the recorded human disposition is a
 * signal of its own). */
export const CLASSIFICATION_ACCEPTED_BOOST = 0.25;
export const CLASSIFICATION_REJECTED_PENALTY = 0.25;
export const CLASSIFICATION_LOOP_BASE = 0.6;

/** The bilingual memo tokenizer: normalize (case-fold + strip the
 * Arabic tatweel/diacritics that carry no lexical meaning for
 * matching) + split on whitespace/punctuation — the Arabic and Latin
 * scripts share the one splitter (deterministic; the OCR name-token
 * precedent extended to punctuation). */
export function memoTokens(value: string | null | undefined): ReadonlySet<string> {
  if (value === null || value === undefined) {
    return new Set();
  }
  const normalized = value
    .toLowerCase()
    .replace(/[\u0640]/g, "") // tatweel (ـ) — joining, not lexical
    .replace(/[\u064b-\u065f\u0670]/g, ""); // diacritics — marks, not letters
  const tokens = normalized.split(/[^\p{L}\p{N}]+/u).filter((token) => token.length > 0);
  return new Set(tokens);
}

/** The combined token set of a bilingual pair (memo + memoAr). */
function bilingualTokens(
  memo: string | null | undefined,
  memoAr: string | null | undefined,
): ReadonlySet<string> {
  return new Set([...memoTokens(memo), ...memoTokens(memoAr)]);
}

/** The Jaccard ratio over two token sets (0 when either is empty —
 * no shared text proposes nothing). */
function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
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

/** The candidate accumulator: per account the best (score, arm) with
 * the arm precedence on ties (partner > item > memo > accepted-loop). */
const ARM_PRECEDENCE: readonly ClassificationArm[] = ["partner", "item", "memo", "accepted-loop"];

function precedes(candidate: { score: number; arm: ClassificationArm }, incumbent: {
  score: number;
  arm: ClassificationArm;
}): boolean {
  if (candidate.score !== incumbent.score) {
    return candidate.score > incumbent.score;
  }
  return ARM_PRECEDENCE.indexOf(candidate.arm) < ARM_PRECEDENCE.indexOf(incumbent.arm);
}

/** The distribution arm (the partner/item arms share the shape): the
 * counts over the matching history lines; EVERY account in the
 * distribution is offered at its own share (count / total — the
 * runner-up must stay visible so a penalized top account can yield to
 * it through the recorded loop); ties break on the smaller account id
 * (deterministic). Returns an empty map when the arm has no lines. */
function distributionArm(
  history: readonly ClassificationHistoryLine[],
  arm: "partner" | "item",
  matchId: string | null,
): Map<string, number> {
  const scores = new Map<string, number>();
  if (matchId === null) {
    return scores;
  }
  const key = arm === "partner" ? "partnerId" : "itemId";
  const counts = new Map<string, number>();
  let total = 0;
  for (const line of history) {
    if (line[key] === matchId) {
      counts.set(line.accountId, (counts.get(line.accountId) ?? 0) + 1);
      total += 1;
    }
  }
  if (total === 0) {
    return scores;
  }
  for (const [accountId, count] of counts) {
    scores.set(accountId, count / total);
  }
  return scores;
}

/**
 * THE DETERMINISTIC CLASSIFICATION SCORER (pure — the unit battery's
 * own arm): the three history arms + the recorded-loop adjustments →
 * the best candidate, or null when nothing proposes. The `loop`
 * parameter is the RECORDED ledger (the accepted/rejected gl_account
 * suggestions with the same target shape) — absent/empty means no
 * recorded reviews yet (the fresh-tenant case).
 */
export function scoreClassification(
  history: readonly ClassificationHistoryLine[],
  target: ClassificationTarget,
  loop?: readonly ClassificationLoopEntry[],
): ClassificationProposal | null {
  // (1) the candidate map — the best (score, arm) per account.
  const candidates = new Map<string, { score: number; arm: ClassificationArm }>();
  const offer = (accountId: string, score: number, arm: ClassificationArm): void => {
    if (score <= 0) {
      return;
    }
    const incumbent = candidates.get(accountId);
    if (incumbent === undefined || precedes({ score, arm }, incumbent)) {
      candidates.set(accountId, { score, arm });
    }
  };

  // (2) THE PARTNER ARM: the partner's account distribution — every
  // account at its own share.
  for (const [accountId, score] of distributionArm(history, "partner", target.partnerId ?? null)) {
    offer(accountId, score, "partner");
  }

  // (3) THE ITEM ARM: the item's own distribution — the same shape.
  for (const [accountId, score] of distributionArm(history, "item", target.itemId ?? null)) {
    offer(accountId, score, "item");
  }

  // (4) THE MEMO ARM: the bilingual token overlap over the historical
  // memos — an account's memo score is its best line's Jaccard ratio.
  const targetTokens = bilingualTokens(target.memo, target.memoAr);
  if (targetTokens.size > 0) {
    for (const line of history) {
      const ratio = jaccard(targetTokens, bilingualTokens(line.memo, line.memoAr));
      if (ratio > 0) {
        offer(line.accountId, ratio, "memo");
      }
    }
  }

  // (5) THE RECORDED LOOP (the learning loop — D-06: the ledger read,
  // never a silent weight): the same-shape accepted/rejected rows
  // boost/penalize their account. The accepted-loop base opens a
  // candidate for an account NO history arm proposed (the recorded
  // human disposition proposes on its own); the penalty drops a
  // candidate at ≤ 0 (a rejected account never rides its own
  // rejections back in).
  if (loop !== undefined && loop.length > 0) {
    const boosts = new Map<string, number>();
    for (const entry of loop) {
      const samePartner =
        target.partnerId !== undefined && entry.partnerId === target.partnerId;
      const sameItem = target.itemId !== undefined && entry.itemId === target.itemId;
      if (!samePartner && !sameItem) {
        continue;
      }
      boosts.set(
        entry.accountId,
        (boosts.get(entry.accountId) ?? 0) + (entry.accepted ? 1 : -1),
      );
    }
    for (const [accountId, net] of boosts) {
      const incumbent = candidates.get(accountId);
      if (incumbent === undefined) {
        if (net > 0) {
          offer(accountId, Math.min(1, CLASSIFICATION_LOOP_BASE + net * CLASSIFICATION_ACCEPTED_BOOST), "accepted-loop");
        }
        continue;
      }
      const boosted = Math.max(0, Math.min(1, incumbent.score + net * CLASSIFICATION_ACCEPTED_BOOST));
      if (boosted <= 0) {
        candidates.delete(accountId);
      } else {
        candidates.set(accountId, { score: boosted, arm: incumbent.arm });
      }
    }
  }

  // (6) THE COMBINED PROPOSAL: the best candidate — the arm precedence
  // on equal scores, then the smaller account id (deterministic).
  let best: { accountId: string; score: number; arm: ClassificationArm } | null = null;
  for (const [accountId, candidate] of candidates) {
    if (best === null || precedes(candidate, best) || (candidate.score === best.score && candidate.arm === best.arm && accountId < best.accountId)) {
      best = { accountId, score: candidate.score, arm: candidate.arm };
    }
  }
  if (best === null) {
    return null;
  }
  return { accountId: best.accountId, score: best.score, arm: best.arm };
}
