import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  FeedbackInvalidError,
  FeedbackNotFoundError,
  FeedbackService,
  FeedbackTransitionInvalidError,
} from "../application/feedback-service";

/**
 * PHASE-065 (W-279 — T-12, D-19) · `feedback-service.spec` — THE
 * FEATURE-REQUEST VOTING BOARD's unit battery (the unit law: no DB, no
 * Nest container — the campaign-service.spec class: the store plane
 * faked, the tenant-context lanes mocked as pass-throughs, the audit
 * class mocked with a shared fn seam):
 *
 * - (i) THE TEXT FLOORS — the trim-aware title/body/category caps (a
 *   blank is not a title/body; the 0238 register's own varchar limits
 *   re-proven at the seam);
 * - (ii) THE BOARD LIMIT LAW — the default 50, 1–100, the rest refuse
 *   typed;
 * - (iii) THE TRANSITION LADDER — the legal moves pass (OPEN →
 *   PLANNED/DECLINED/HIDDEN · PLANNED → IN_PROGRESS/OPEN/HIDDEN ·
 *   IN_PROGRESS → SHIPPED/HIDDEN), the illegal moves refuse typed
 *   (authoring a SHIPPED row straight from OPEN · reviving a HIDDEN
 *   row · the unknown status · the terminals), and the unknown id
 *   renders the typed not-found;
 * - (iv) THE VOTE ACT — the pass-through to the 0247 definer function
 *   (the A7 no-oracle lives at the function; the service adds no
 *   oracle of its own);
 * - (v) THE AUDIT TRAIL — every transition records on the platform
 *   ledger (platform.feedback.transitioned with before/after).
 */

const tenantContextMock = vi.hoisted(() => {
  const mockTx = { execute: vi.fn() };
  return {
    mockTx,
    // The real withPlatformScope returns a PROMISE (the transaction) —
    // the async mock mirrors the signature (a bare fn() return would
    // break promise-method chaining at the service's fire-and-forget
    // audit seam).
    withPlatformScope: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(mockTx),
  };
});
vi.mock("../../../infra/db/tenant-context", () => ({
  withPlatformScope: tenantContextMock.withPlatformScope,
  withTenant: vi.fn(async <T>(_tenantId: string, fn: (tx: unknown) => Promise<T>): Promise<T> => fn(tenantContextMock.mockTx)),
  withTenantOnTx: vi.fn(async <T>(_t: string, _tx: unknown, fn: (tx: unknown) => Promise<T>): Promise<T> => fn(tenantContextMock.mockTx)),
}));

vi.mock("../infrastructure/feedback.store", () => ({
  publicFeatureRequests: vi.fn(),
  publicSubmitFeatureRequest: vi.fn(),
  publicVoteFeatureRequest: vi.fn(),
  feedbackQueue: vi.fn(),
  transitionFeatureRequest: vi.fn(),
}));

import * as store from "../infrastructure/feedback.store";

const boardMock = vi.mocked(store.publicFeatureRequests);
const submitMock = vi.mocked(store.publicSubmitFeatureRequest);
const voteMock = vi.mocked(store.publicVoteFeatureRequest);
const queueMock = vi.mocked(store.feedbackQueue);
const transitionMock = vi.mocked(store.transitionFeatureRequest);

const auditMock = vi.hoisted(() => ({ recordPlatform: vi.fn() }));

function makeService(): FeedbackService {
  const audit = { recordPlatform: auditMock.recordPlatform } as unknown as ConstructorParameters<
    typeof FeedbackService
  >[0];
  return new FeedbackService(audit);
}

const QUEUE_ROW = {
  id: "fr-1",
  title: "A request",
  body: "The body",
  category: null,
  status: "OPEN",
  voteCount: 3,
  createdAt: "2026-12-18T00:00:00Z",
};

const FINGERPRINT = "a".repeat(64);

describe("PHASE-065 W-279 — the feedback service (the voting board's floors)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // (i) THE TEXT FLOORS — the trim-aware caps.
  it("refuses blanks and over-caps typed; accepts the honest shapes", async () => {
    const service = makeService();
    submitMock.mockResolvedValue("fr-new");
    await service.submit({ title: "A title", body: "A body", fingerprint: FINGERPRINT });
    expect(submitMock).toHaveBeenCalledWith({
      title: "A title",
      body: "A body",
      category: null,
      fingerprint: FINGERPRINT,
    });

    for (const bad of [
      { title: "   ", body: "A body" },
      { title: "A title", body: "   " },
      { title: "x".repeat(141), body: "A body" },
      { title: "A title", body: "y".repeat(2001) },
      { title: "A title", body: "A body", category: "z".repeat(31) },
    ]) {
      await expect(
        service.submit({ ...bad, fingerprint: FINGERPRINT }),
      ).rejects.toBeInstanceOf(FeedbackInvalidError);
    }
    expect(submitMock).toHaveBeenCalledTimes(1);
  });

  // (ii) THE BOARD LIMIT LAW.
  it("normalizes the board limit (the default 50, 1–100, the rest refuse)", async () => {
    const service = makeService();
    boardMock.mockResolvedValue([]);
    await service.board(undefined);
    expect(boardMock).toHaveBeenCalledWith(50);
    await service.board("25");
    expect(boardMock).toHaveBeenLastCalledWith(25);
    for (const bad of [0, 101, "abc", 500]) {
      await expect(service.board(bad)).rejects.toBeInstanceOf(FeedbackInvalidError);
    }
  });

  // (iii) THE TRANSITION LADDER.
  it("passes the legal moves, refuses the illegal ones and the unknown id typed", async () => {
    const service = makeService();

    // OPEN → PLANNED (legal).
    queueMock.mockResolvedValue([{ ...QUEUE_ROW, status: "OPEN" }]);
    transitionMock.mockResolvedValue({ ...QUEUE_ROW, status: "PLANNED" });
    await service.transition("actor-1", "fr-1", "PLANNED");
    expect(transitionMock).toHaveBeenCalledWith("fr-1", "PLANNED");

    // PLANNED → IN_PROGRESS (legal) and IN_PROGRESS → SHIPPED (legal).
    queueMock.mockResolvedValue([{ ...QUEUE_ROW, status: "PLANNED" }]);
    transitionMock.mockResolvedValue({ ...QUEUE_ROW, status: "IN_PROGRESS" });
    await service.transition("actor-1", "fr-1", "IN_PROGRESS");
    queueMock.mockResolvedValue([{ ...QUEUE_ROW, status: "IN_PROGRESS" }]);
    transitionMock.mockResolvedValue({ ...QUEUE_ROW, status: "SHIPPED" });
    await service.transition("actor-1", "fr-1", "SHIPPED");

    // OPEN → SHIPPED (illegal — skips the ladder).
    queueMock.mockResolvedValue([{ ...QUEUE_ROW, status: "OPEN" }]);
    await expect(service.transition("actor-1", "fr-1", "SHIPPED")).rejects.toBeInstanceOf(
      FeedbackTransitionInvalidError,
    );
    // HIDDEN is terminal (the spam hide never revives).
    queueMock.mockResolvedValue([{ ...QUEUE_ROW, status: "HIDDEN" }]);
    await expect(service.transition("actor-1", "fr-1", "OPEN")).rejects.toBeInstanceOf(
      FeedbackTransitionInvalidError,
    );
    // The unknown status refuses typed.
    queueMock.mockResolvedValue([{ ...QUEUE_ROW }]);
    await expect(service.transition("actor-1", "fr-1", "ARCHIVED")).rejects.toBeInstanceOf(
      FeedbackInvalidError,
    );
    // The unknown id renders the typed not-found.
    queueMock.mockResolvedValue([]);
    await expect(service.transition("actor-1", "fr-9", "PLANNED")).rejects.toBeInstanceOf(
      FeedbackNotFoundError,
    );
    expect(transitionMock).toHaveBeenCalledTimes(3);
  });

  // (iv) THE VOTE ACT — the pass-through (the A7 no-oracle at the function).
  it("passes the vote through to the definer function unchanged", async () => {
    const service = makeService();
    voteMock.mockResolvedValue(4);
    const count = await service.vote("fr-1", FINGERPRINT);
    expect(count).toBe(4);
    expect(voteMock).toHaveBeenCalledWith("fr-1", FINGERPRINT);
  });

  // (v) THE AUDIT TRAIL — every transition records on the platform ledger.
  it("records the platform audit trail on every transition", async () => {
    const service = makeService();
    queueMock.mockResolvedValue([{ ...QUEUE_ROW, status: "OPEN", voteCount: 3 }]);
    transitionMock.mockResolvedValue({ ...QUEUE_ROW, status: "HIDDEN", voteCount: 3 });
    await service.transition("actor-1", "fr-1", "HIDDEN");
    expect(auditMock.recordPlatform).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "platform.feedback.transitioned",
        entityType: "feature_request",
        entityId: "fr-1",
        actorId: "actor-1",
        before: { status: "OPEN" },
        after: { status: "HIDDEN" },
      }),
    );
  });
});
