/**
 * PHASE-062 (W-221 — T-13, D-12): THE GUIDANCE SERVICE — the guidance
 * family's validation floor (TB-15/TB-22/FD-34):
 *
 * - THE CHECKLIST (TB-15): the first-10-minutes trio — create an item,
 *   post an invoice, run a report — the caller's OWN state (the userId
 *   from the session, never the body). The stamp posture is the
 *   wizard's own journey_state precedent disclosed: the SURFACES stamp
 *   their own acts at their success moments (the wizard's milestone
 *   PUTs); the checklist is GUIDANCE state — it never gates a
 *   permission, an entitlement, or a compliance path, so the
 *   self-report is the honest floor the phase doc itself records.
 * - THE CHANGELOG (TB-22): the published-only read (the authoring
 *   plane rides PHASE-065's public-feed binding — no key was seeded at
 *   0228 and the wave adds none; the zero-drift law).
 * - THE PROBLEM REPORTS (FD-34): the report-a-problem register's
 *   insert floor — the screen route, the user agent, the context
 *   snapshot (a jsonb object, size-capped), and the description (the
 *   0224 CHECK shapes re-expressed at the seam).
 */
import { Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import * as store from "../infrastructure/guidance.store";

export class GuidanceInvalidError extends DomainError {
  constructor(message: string) {
    super("GUIDANCE_INVALID", message);
  }
}

/** The context snapshot's honest ceiling — the report carries the
 * screen's own state (route, locale, flags), never a memory dump. */
export const PROBLEM_CONTEXT_MAX_BYTES = 16_384;
/** The user agent's cap (the 0224 register's own reading). */
export const USER_AGENT_MAX_LENGTH = 300;

const SCREEN_ROUTE_MAX = 200;
const DESCRIPTION_MIN = 5;
const DESCRIPTION_MAX = 5000;
const CHANGELOG_LIMIT_MAX = 100;

function normalizeAct(value: unknown): store.GuidanceAct {
  if (
    value !== "ITEM_CREATED" &&
    value !== "INVOICE_POSTED" &&
    value !== "REPORT_RUN"
  ) {
    throw new GuidanceInvalidError(
      "act must be one of ITEM_CREATED, INVOICE_POSTED, REPORT_RUN",
    );
  }
  return value;
}

function normalizeScreenRoute(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 || value.length > SCREEN_ROUTE_MAX) {
    throw new GuidanceInvalidError(
      `screenRoute must be a string of 1–${SCREEN_ROUTE_MAX} chars`,
    );
  }
  return value;
}

function normalizeDescription(value: unknown): string {
  if (typeof value !== "string" || value.length < DESCRIPTION_MIN || value.length > DESCRIPTION_MAX) {
    throw new GuidanceInvalidError(
      `description must be a string of ${DESCRIPTION_MIN}–${DESCRIPTION_MAX} chars`,
    );
  }
  return value;
}

function normalizeUserAgent(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.length > USER_AGENT_MAX_LENGTH) {
    throw new GuidanceInvalidError(
      `userAgent must be absent or a string of at most ${USER_AGENT_MAX_LENGTH} chars`,
    );
  }
  return value;
}

function normalizeContext(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new GuidanceInvalidError("context must be a jsonb object");
  }
  const serialized = JSON.stringify(value);
  if (serialized.length > PROBLEM_CONTEXT_MAX_BYTES) {
    throw new GuidanceInvalidError(
      `context exceeds the snapshot budget (${PROBLEM_CONTEXT_MAX_BYTES} bytes serialized)`,
    );
  }
  return value as Record<string, unknown>;
}

function normalizeLimit(value: unknown): number {
  const raw = value === undefined || value === null || value === "" ? "50" : value;
  // The integer floor WITHOUT any float rounding (ADR-0009's own law —
  // the lint ban on Math.* rounding): a non-integer string form is
  // rejected outright; a numeric form must be a whole number.
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 1 || raw > CHANGELOG_LIMIT_MAX) {
      throw new GuidanceInvalidError(`limit must be 1–${CHANGELOG_LIMIT_MAX}`);
    }
    return raw;
  }
  if (typeof raw !== "string" || !/^[0-9]{1,3}$/.test(raw)) {
    throw new GuidanceInvalidError(`limit must be 1–${CHANGELOG_LIMIT_MAX}`);
  }
  const parsed = Number.parseInt(raw, 10);
  if (parsed < 1 || parsed > CHANGELOG_LIMIT_MAX) {
    throw new GuidanceInvalidError(`limit must be 1–${CHANGELOG_LIMIT_MAX}`);
  }
  return parsed;
}

/** The caller's own checklist (an all-false zero state when the user
 * has stamped nothing — the honest first-open shape, never a 404). */
export async function readChecklist(userId: string): Promise<store.OnboardingChecklistRow> {
  const row = await store.findChecklist(userId);
  return (
    row ?? {
      itemCreated: false,
      itemCompletedAt: null,
      invoicePosted: false,
      invoiceCompletedAt: null,
      reportRun: false,
      reportCompletedAt: null,
      completedAt: null,
    }
  );
}

export async function stampAct(
  userId: string,
  act: unknown,
): Promise<store.OnboardingChecklistRow> {
  return store.stampChecklistAct(userId, normalizeAct(act));
}

export async function readChangelog(
  limit: unknown,
): Promise<readonly store.ChangelogEntryRow[]> {
  return store.listPublishedChangelog(normalizeLimit(limit));
}

export async function submitProblemReport(input: {
  userId: string;
  screenRoute: unknown;
  userAgent?: unknown;
  context?: unknown;
  description: unknown;
}): Promise<store.ProblemReportRow> {
  return store.insertProblemReport({
    userId: input.userId,
    screenRoute: normalizeScreenRoute(input.screenRoute),
    userAgent: normalizeUserAgent(input.userAgent),
    context: normalizeContext(input.context ?? {}),
    description: normalizeDescription(input.description),
  });
}

/** Injectable wrapper (the Nest DI shape; the pure functions above stay
 * unit-testable without the container). */
@Injectable()
export class GuidanceService {
  async readChecklist(userId: string): Promise<store.OnboardingChecklistRow> {
    return readChecklist(userId);
  }

  async stampAct(
    userId: string,
    act: unknown,
  ): Promise<store.OnboardingChecklistRow> {
    return stampAct(userId, act);
  }

  async readChangelog(limit?: unknown): Promise<readonly store.ChangelogEntryRow[]> {
    return readChangelog(limit);
  }

  async submitProblemReport(input: {
    userId: string;
    screenRoute: unknown;
    userAgent?: unknown;
    context?: unknown;
    description: unknown;
  }): Promise<store.ProblemReportRow> {
    return submitProblemReport(input);
  }
}
