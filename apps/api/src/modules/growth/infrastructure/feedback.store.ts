import { sql } from "drizzle-orm";

import { getDb } from "../../../infra/db/client";
import { withPlatformScope } from "../../../infra/db/tenant-context";

/**
 * PHASE-065 (W-279 — T-12, D-19 — dated 2026-12-18) ·
 * `feedback.store` — THE FEATURE-REQUEST VOTING BOARD's reads + writes
 * over the 0238 registers (feature_requests + feature_request_votes —
 * the platform-scoped plane).
 *
 * THE READ LAW, two lanes:
 * - THE PUBLIC LANE (the pre-session class): the board + the submit +
 *   the vote ride the 0247 SECURITY DEFINER functions ONLY (the base
 *   connection, NO GUC — the visible statuses render, a HIDDEN or
 *   DECLINED row NEVER does; the vote dedupes per fingerprint inside
 *   the function's own transaction).
 * - THE OPERATOR LANE: the moderation queue reads EVERY status through
 *   the platform scope (withPlatformScope — the growth.feedback.moderate
 *   console's own register).
 *
 * THE WRITE LAW: the moderation transitions (the status ladder + the
 * spam hides) ride the platform scope's own lane — never a definer
 * write (the definer plane serves the PUBLIC acts only); every act
 * audited at the service (the platform ledger's platform.feedback.*
 * family).
 */

/** The public board row (the 0247 projection's own shape). */
export interface PublicFeatureRequestRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: string | null;
  readonly status: string;
  readonly voteCount: number;
  readonly createdAt: string;
}

/** The moderation queue's row (every status — the operator's view). */
export interface FeedbackQueueRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: string | null;
  readonly status: string;
  readonly voteCount: number;
  readonly createdAt: string;
}

/** The public board read (the 0247 definer projection — the public lane). */
export async function publicFeatureRequests(
  limit: number,
): Promise<readonly PublicFeatureRequestRow[]> {
  const rows = await getDb().execute<PublicFeatureRequestRow>(
    sql`SELECT * FROM erp.public_feature_requests(${limit})`,
  );
  return rows.rows;
}

/** THE PUBLIC SUBMIT ACT (the 0247 definer write — one OPEN row with
 * the edge-hashed submitter fingerprint). Returns the new row id. */
export async function publicSubmitFeatureRequest(input: {
  title: string;
  body: string;
  category: string | null;
  fingerprint: string;
}): Promise<string> {
  const rows = await getDb().execute<{ id: string }>(
    sql`SELECT erp.public_feature_request_submit(
      ${input.title}, ${input.body}, ${input.category}, ${input.fingerprint}) AS id`,
  );
  return rows.rows[0]!.id;
}

/** THE PUBLIC VOTE ACT (the 0247 definer write — the fingerprint
 * dedupe + the maintained aggregate + the A7 no-oracle). Returns the
 * row's vote_count after the act (0 for the unknown/hidden/declined
 * id — the identical no-op). */
export async function publicVoteFeatureRequest(
  requestId: string,
  fingerprint: string,
): Promise<number> {
  const rows = await getDb().execute<{ count: number }>(
    sql`SELECT erp.public_feature_request_vote(${requestId}, ${fingerprint}) AS count`,
  );
  return rows.rows[0]?.count ?? 0;
}

/** The moderation queue: every status, the vote-rank order. */
export async function feedbackQueue(): Promise<readonly FeedbackQueueRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<FeedbackQueueRow>(sql`
      SELECT id, title, body, category, status,
        vote_count AS "voteCount", created_at AS "createdAt"
      FROM feature_requests
      ORDER BY vote_count DESC, created_at
      LIMIT 200`);
    return rows.rows;
  });
}

/** THE MODERATION TRANSITION ACT (the status ladder; the spam hide is
 * the HIDDEN terminal). Returns the updated row, or undefined when the
 * id is unknown (the typed not-found at the service). */
export async function transitionFeatureRequest(
  id: string,
  status: string,
): Promise<FeedbackQueueRow | undefined> {
  return withPlatformScope(async (tx) => {
    const updated = await tx.execute<FeedbackQueueRow>(sql`
      UPDATE feature_requests
      SET status = ${status}, updated_at = now()
      WHERE id = ${id}
      RETURNING id, title, body, category, status,
        vote_count AS "voteCount", created_at AS "createdAt"`);
    return updated.rows[0];
  });
}
