/**
 * PHASE-064 (W-256 — T-08, dated 2026-12-18) — THE GL CLASSIFICATION
 * SUGGESTER (the master plan's D-06 THE DETERMINISTIC SUBSTRATE; the
 * phase doc §2 item 3's first arm + acceptance #6 + INV-045 clause (1)):
 *
 * THE PROPOSAL API: for a NEW document line (partnerId/itemId/memo as
 * typed on the line), the deterministic ranking over the TENANT'S OWN
 * posting history (journal_lines ⋈ journal_entries, the last ~500
 * lines) — the partner's historical account distribution, the item's,
 * and the bilingual memo token overlap — WITH THE LEARNING LOOP: the
 * accepted/rejected `ai_suggestions` rows of type gl_account with the
 * same target shape boost/penalize their account at ranking time (the
 * RECORDED ledger is the loop — never a silent model weight; the
 * 058 fence precedent). The proposal stages an `ai_suggestions` row
 * (status pending) the review board and the document surfaces read.
 *
 * THE DETERMINISTIC SUBSTRATE LAW (D-06, disclosed): NO model call —
 * no adapter, NO `ai_interactions` row, NO cost row. A deterministic
 * scoring over the tenant's own rows is not a billable AI call; the
 * staged suggestion row itself is the record (the D-05 staging law).
 *
 * INV-045 clause (1): the proposal NEVER bypasses the account
 * validation rules — this service writes NO financial record at all
 * (the suggester never posts; the ACCEPTING act applies the account at
 * the document surface, which posts through the existing flows under
 * the acting user's identity — the resolve below records the human
 * disposition into the ledger, which is exactly what the loop reads).
 *
 * THE SHARED RESOLVE: `resolve` is the family's shared review
 * transition (any suggestion type — the OCR drafts, the bank-match
 * accepted rows' sibling reviews, the W-258+ types): only pending rows
 * transition (the review-pair law), the reviewer is the acting human,
 * and the recorded row IS the learning signal.
 */
import { Injectable } from "@nestjs/common";

import {
  scoreClassification,
  type ClassificationLoopEntry,
  type ClassificationProposal,
  type ClassificationTarget,
} from "../domain/classification";
import { AiSuggestionNotFoundError, AiSuggestionStateError } from "../domain/ai-errors";
import * as store from "../infrastructure/ai.store";

/** The staged-suggestion type this suggester owns (the 0233 CHECK's
 * own closed member set). */
export const CLASSIFICATION_SUGGESTION_TYPE = "gl_account";

/** The history window: the last ~500 posted journal lines (the
 * deterministic arms' working set). */
export const CLASSIFICATION_HISTORY_LIMIT = 500;

/** The loop window: the recorded reviews the ranking reads. */
export const CLASSIFICATION_LOOP_LIMIT = 500;

/** The review board's queue page size. */
const QUEUE_LIMIT = 100;

/** The staged payload's own shape (the review surface renders it
 * verbatim — the proposal + the target it answers + the winning arm). */
export interface ClassificationStagedPayload {
  readonly proposal: { readonly accountId: string; readonly score: number };
  readonly target: ClassificationTarget;
  readonly arm: ClassificationProposal["arm"];
}

/** The payload shape the recorded loop rows carry (the W-256 staged
 * shape read back at the next ranking — the payload IS the loop's
 * memory). */
interface RecordedPayload {
  readonly proposal?: { readonly accountId?: unknown };
  readonly target?: {
    readonly partnerId?: unknown;
    readonly itemId?: unknown;
  };
}

/** Map the recorded ledger rows to the loop entries (the deterministic
 * loop's own projection — only rows whose payload carries a complete
 * proposal + a same-shape target contribute; a malformed legacy row
 * is skipped, never guessed). */
export function loopEntriesFromRecorded(
  rows: readonly store.AiSuggestionRow[],
): ClassificationLoopEntry[] {
  const entries: ClassificationLoopEntry[] = [];
  for (const row of rows) {
    // Only the REVIEWED rows carry a learning signal (a dismissed row is
    // the no-op act — the fresh staging never reaches this projection,
    // but the pure function stays defensive).
    if (row.status !== "accepted" && row.status !== "rejected") {
      continue;
    }
    const payload = row.payload as Partial<RecordedPayload>;
    const accountId = payload?.proposal?.accountId;
    if (typeof accountId !== "string" || accountId === "") {
      continue;
    }
    const partnerId = payload?.target?.partnerId;
    const itemId = payload?.target?.itemId;
    if (
      (partnerId !== undefined && partnerId !== null && typeof partnerId !== "string") ||
      (itemId !== undefined && itemId !== null && typeof itemId !== "string")
    ) {
      continue;
    }
    entries.push({
      partnerId: (partnerId as string | null | undefined) ?? null,
      itemId: (itemId as string | null | undefined) ?? null,
      accountId,
      accepted: row.status === "accepted",
    });
  }
  return entries;
}

@Injectable()
export class ClassificationService {
  /**
   * THE PROPOSAL: load the tenant's recent posting history + the
   * recorded gl_account reviews → the deterministic ranking → the
   * staged suggestion row (status pending). No proposal → the honest
   * empty result (nothing staged, never a guess).
   */
  async suggest(input: {
    readonly actorId: string | null;
    readonly target: ClassificationTarget;
    readonly targetEntityType?: string | null;
    readonly targetEntityId?: string | null;
  }): Promise<{
    readonly suggestionId: string | null;
    readonly proposal: ClassificationProposal | null;
  }> {
    const history = await store.listPostingHistory(CLASSIFICATION_HISTORY_LIMIT);
    const recorded = await store.listReviewedSuggestions(
      CLASSIFICATION_SUGGESTION_TYPE,
      CLASSIFICATION_LOOP_LIMIT,
    );
    const loop = loopEntriesFromRecorded(recorded);
    const proposal = scoreClassification(history, input.target, loop);
    if (proposal === null) {
      // The honest no-proposal (the fresh tenant / an unseen pattern):
      // nothing staged, the user picks the account.
      return { suggestionId: null, proposal: null };
    }
    const suggestion = await store.insertSuggestion({
      type: CLASSIFICATION_SUGGESTION_TYPE,
      payload: {
        proposal: { accountId: proposal.accountId, score: proposal.score },
        target: input.target,
        arm: proposal.arm,
      } satisfies ClassificationStagedPayload,
      status: "pending",
      confidence: proposal.score,
      targetEntityType: input.targetEntityType ?? null,
      targetEntityId: input.targetEntityId ?? null,
      aiInteractionId: null, // D-06: no model call, no interaction row
      source: "api",
    });
    return { suggestionId: suggestion.id, proposal };
  }

  /**
   * THE SHARED REVIEW TRANSITION (the family's resolve — ANY suggestion
   * type): the review-pair law (only pending rows transition to
   * accepted/rejected/dismissed), the reviewer the acting human. The
   * recorded row IS the learning signal the loop reads (and the OCR
   * drafts' own confirm/discard paths stay their surface's).
   */
  async resolve(input: {
    readonly suggestionId: string;
    readonly status: "accepted" | "rejected" | "dismissed";
    readonly actorId: string;
    readonly note?: string | null;
  }): Promise<store.AiSuggestionRow> {
    const suggestion = await store.getSuggestion(input.suggestionId);
    if (suggestion === undefined) {
      throw new AiSuggestionNotFoundError(input.suggestionId);
    }
    if (suggestion.status !== "pending") {
      throw new AiSuggestionStateError(input.suggestionId, suggestion.status);
    }
    const reviewed = await store.reviewSuggestion(input.suggestionId, {
      status: input.status,
      reviewedBy: input.actorId,
      note: input.note ?? null,
    });
    if (reviewed === undefined) {
      // The concurrent-transition race (another reviewer flipped the row
      // between the load and this act) — the typed refusal.
      throw new AiSuggestionStateError(input.suggestionId, "pending");
    }
    return reviewed;
  }

  /** The review board's queue (every type, by status — W-263's board
   * consumes this read). */
  async queue(filter: { readonly status?: string; readonly type?: string }) {
    return store.listSuggestions({
      status: filter.status,
      type: filter.type,
      limit: QUEUE_LIMIT,
    });
  }
}
