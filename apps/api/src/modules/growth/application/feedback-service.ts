import { Inject, Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import { childLogger } from "../../../infra/observability/logger";
import { withPlatformScope } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import {
  feedbackQueue,
  publicFeatureRequests,
  publicSubmitFeatureRequest,
  publicVoteFeatureRequest,
  transitionFeatureRequest,
  type FeedbackQueueRow,
  type PublicFeatureRequestRow,
} from "../infrastructure/feedback.store";

/**
 * PHASE-065 (W-279 — T-12, D-19 THE VOTE LAW, dated 2026-12-18) · THE
 * FEEDBACK SERVICE — the feature-request voting board's public lane +
 * the moderation queue over the 0238 registers:
 *
 * - THE PUBLIC LANE (the 0247 definer functions ONLY): the board read
 *   (the visible statuses — a HIDDEN or DECLINED row NEVER renders),
 *   the submit act (one OPEN row; the caps re-proven at the seam — the
 *   title ≤ 140, the body ≤ 2,000, the category ≤ 30, blanks refused),
 *   and the vote act (the fingerprint dedupe inside the function's own
 *   transaction; the maintained aggregate; the unknown/hidden/declined
 *   id the IDENTICAL no-op — no existence oracle).
 * - THE MODERATION QUEUE (growth.feedback.moderate — the console): the
 *   register read (every status) + the status-ladder transitions with
 *   the spam hide (HIDDEN — the terminal), every act audited on the
 *   platform ledger (platform.feedback.transitioned).
 *
 * THE FINGERPRINT LAW (D-19): the voter fingerprint is the SHA-256 of
 * IP + UA + day, computed AT THE EDGE (the controller) — no raw PII
 * ever crosses into the store; the submitter fingerprint rides the
 * same hash (the submit's own dedupe-able identity, never a user id).
 */

const log = childLogger({ module: "growth-feedback" });

const TITLE_MAX = 140;
const BODY_MAX = 2_000;
const CATEGORY_MAX = 30;
const BOARD_LIMIT_MAX = 100;

/** The status ladder (D-19's own vocabulary + the moderation's own
 * transitions; HIDDEN is the spam-hide terminal). */
const FEEDBACK_STATUSES = ["OPEN", "PLANNED", "IN_PROGRESS", "SHIPPED", "DECLINED", "HIDDEN"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

const TRANSITIONS: Readonly<Record<FeedbackStatus, readonly FeedbackStatus[]>> = {
  OPEN: ["PLANNED", "DECLINED", "HIDDEN"],
  PLANNED: ["IN_PROGRESS", "OPEN", "HIDDEN"],
  IN_PROGRESS: ["SHIPPED", "HIDDEN"],
  SHIPPED: [],
  DECLINED: [],
  HIDDEN: [],
};

export class FeedbackInvalidError extends DomainError {
  constructor(message: string) {
    super("feedback/invalid", message);
  }
}

export class FeedbackTransitionInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "feedback/transition-invalid",
      `the ${from} row cannot transition to ${to} (the ladder's own law)`,
    );
  }
}

export class FeedbackNotFoundError extends DomainError {
  constructor() {
    super("feedback/not-found", "no feature request for this id");
  }
}

function normalizeText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new FeedbackInvalidError(`${field} is required (a blank is not a ${field})`);
  }
  if (value.length > max) {
    throw new FeedbackInvalidError(`${field} must be at most ${max} chars`);
  }
  return value;
}

function normalizeCategory(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0 || value.length > CATEGORY_MAX) {
    throw new FeedbackInvalidError(`category must be absent or 1–${CATEGORY_MAX} chars`);
  }
  return value;
}

function normalizeStatus(value: unknown): FeedbackStatus {
  if (typeof value !== "string" || !(FEEDBACK_STATUSES as readonly string[]).includes(value)) {
    throw new FeedbackInvalidError("status must be one of the ladder's own vocabulary");
  }
  return value as FeedbackStatus;
}

export function normalizeBoardLimit(value: unknown): number {
  const raw = value === undefined || value === null || value === "" ? "50" : value;
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 1 || raw > BOARD_LIMIT_MAX) {
      throw new FeedbackInvalidError(`limit must be 1–${BOARD_LIMIT_MAX}`);
    }
    return raw;
  }
  if (typeof raw !== "string" || !/^[0-9]{1,3}$/.test(raw)) {
    throw new FeedbackInvalidError(`limit must be 1–${BOARD_LIMIT_MAX}`);
  }
  const parsed = Number.parseInt(raw, 10);
  if (parsed < 1 || parsed > BOARD_LIMIT_MAX) {
    throw new FeedbackInvalidError(`limit must be 1–${BOARD_LIMIT_MAX}`);
  }
  return parsed;
}

const FEEDBACK_TRANSITIONED_AUDIT_ACTION = "platform.feedback.transitioned";
const FEEDBACK_SUBMITTED_AUDIT_ACTION = "platform.feedback.submitted";

@Injectable()
export class FeedbackService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The public board (the visible statuses only, vote-rank order). */
  async board(limit: unknown): Promise<readonly PublicFeatureRequestRow[]> {
    return publicFeatureRequests(normalizeBoardLimit(limit));
  }

  /** THE PUBLIC SUBMIT ACT (one OPEN row; the edge-hashed fingerprint). */
  async submit(input: {
    title: unknown;
    body: unknown;
    category?: unknown;
    fingerprint: string;
  }): Promise<string> {
    const normalized = {
      title: normalizeText(input.title, "title", TITLE_MAX),
      body: normalizeText(input.body, "body", BODY_MAX),
      category: normalizeCategory(input.category),
    };
    const id = await publicSubmitFeatureRequest({ ...normalized, fingerprint: input.fingerprint });
    // The submit's own trail (no human actor — the public act; the
    // fingerprint is hashed, never an identity).
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: FEEDBACK_SUBMITTED_AUDIT_ACTION,
        entityType: "feature_request",
        entityId: id,
        after: { status: "OPEN", category: normalized.category },
      }),
    ).catch(() => undefined);
    log.info({ id }, "feature request submitted (open)");
    return id;
  }

  /** THE PUBLIC VOTE ACT (the fingerprint dedupe; the A7 no-oracle). */
  async vote(requestId: string, fingerprint: string): Promise<number> {
    return publicVoteFeatureRequest(requestId, fingerprint);
  }

  /** The moderation queue: every status, the vote-rank order. */
  async queue(): Promise<readonly FeedbackQueueRow[]> {
    return feedbackQueue();
  }

  /** THE MODERATION TRANSITION ACT (the ladder + the spam hide). */
  async transition(
    actorId: string | null,
    id: unknown,
    status: unknown,
  ): Promise<FeedbackQueueRow> {
    if (typeof id !== "string" || id.length === 0) {
      throw new FeedbackInvalidError("id must be a non-empty string");
    }
    const target = normalizeStatus(status);
    const rows = await feedbackQueue();
    const row = rows.find((candidate) => candidate.id === id);
    if (row === undefined) {
      throw new FeedbackNotFoundError();
    }
    const from = normalizeStatus(row.status);
    if (!(TRANSITIONS[from] as readonly string[]).includes(target)) {
      throw new FeedbackTransitionInvalidError(from, target);
    }
    const updated = await transitionFeatureRequest(id, target);
    if (updated === undefined) {
      throw new FeedbackNotFoundError();
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: FEEDBACK_TRANSITIONED_AUDIT_ACTION,
        entityType: "feature_request",
        entityId: id,
        actorId: actorId ?? undefined,
        before: { status: from },
        after: { status: target },
      }),
    );
    log.info({ id, from, to: target }, "feature request transitioned");
    return updated;
  }
}
