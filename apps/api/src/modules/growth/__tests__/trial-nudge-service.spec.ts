import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  TRIAL_NUDGE_REGISTRY,
  TrialNudgeService,
  trialNudgeMarkFor,
} from "../application/trial-nudge-service";

/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW) ·
 * `trial-nudge-service.spec` — THE TRIAL-EXPIRY NUDGE SERVICE's unit
 * battery (the unit law: no DB, no Nest container — the
 * campaign-service.spec class verbatim: the growth store faked, the
 * tenant-context lanes mocked as pass-throughs, the 062/041 substrate
 * classes mocked with shared per-module fn seams):
 *
 * - (i) THE FROZEN REGISTRY: exactly FOUR bilingual marks
 *   (T-7/T-3/T-1/T+0), every member carrying BOTH locales of its title
 *   + body one-liner, the closed vocabulary stable;
 * - (ii) THE DAY-GRANULAR WINDOW COMPUTATION: the pure
 *   trialNudgeMarkFor over the four bands (the landing day · the ±1
 *   catch bands · the in-between days · the already-landed days · the
 *   malformed stamp) — the task's own arithmetic pinned;
 * - (iii) THE DELIVERY + THE DEDUPE KEY LAW: the per-owner inbox rows
 *   under the 'growth' category with the per-user key
 *   `growth-trial-nudge:{mark}:{tenantId}:{userId}` (the
 *   uq_notifications_dedupe law's own input) + the 041 NUDGE email leg
 *   (source_type 'NUDGE' + source_id the TENANT uuid + the composite
 *   correlation_id `trial-nudge:{mark}:{tenantId}`) + the channel-prefs
 *   law (in-app off → no row; email off → no enqueue);
 * - (iv) THE SWEEP'S ISOLATION + COUNTING: the matched/delivered/failed
 *   counts, one tenant's failure never kills the batch, a candidate
 *   outside every band matches NOTHING, and the re-run's probe guards
 *   the email leg.
 */

// The mocked seams: the growth store + the tenant-context lanes (the
// campaign spec's shape) + THE 062/041 SUBSTRATE CLASSES (the shared
// per-module fn seams make the spec the single controller of every
// record/enqueue).
const tenantContextMock = vi.hoisted(() => {
  const mockTx = { execute: vi.fn() };
  return {
    mockTx,
    withPlatformScope: <T>(fn: (tx: unknown) => Promise<T>) => fn(mockTx),
    withTenantOnTx: <T>(
      _tenantId: string,
      _tx: unknown,
      fn: (tx: unknown) => Promise<T>,
    ) => fn(mockTx),
  };
});
vi.mock("../../../infra/db/tenant-context", () => ({
  ...tenantContextMock,
  withTenant: tenantContextMock.withPlatformScope as <T>(fn: (tx: unknown) => Promise<T>) => Promise<T>,
}));

const inboxMock = vi.hoisted(() => ({
  record: vi.fn(),
  prefsFor: vi.fn(),
}));
vi.mock("../../notifications/application/inbox-service", () => ({
  InboxService: class MockInboxService {
    record = inboxMock.record;
    prefsFor = inboxMock.prefsFor;
  },
}));

const outboxMock = vi.hoisted(() => ({
  enqueue: vi.fn(),
}));
vi.mock("../../communication/application/outbox/outbox-service", () => ({
  OutboxService: class MockOutboxService {
    enqueue = outboxMock.enqueue;
  },
}));
vi.mock("../../communication/application/provider-config.service", () => ({
  ProviderConfigService: class MockProviderConfigService {},
}));

vi.mock("../infrastructure/growth.store", () => ({
  readTrialNudgeCandidates: vi.fn(),
  readTenantOwnerUsers: vi.fn(),
  trialNudgeEmailAlreadyEnqueued: vi.fn(),
}));

import * as growthStore from "../infrastructure/growth.store";

const readTrialNudgeCandidatesMock = vi.mocked(growthStore.readTrialNudgeCandidates);
const readTenantOwnerUsersMock = vi.mocked(growthStore.readTenantOwnerUsers);
const trialNudgeEmailAlreadyEnqueuedMock = vi.mocked(growthStore.trialNudgeEmailAlreadyEnqueued);

const TENANT_A = "66350000-0000-4000-8000-0000000000aa";
const TENANT_B = "66350000-0000-4000-8000-0000000000bb";
const OWNER_1 = "66350000-0000-4000-8000-0000000000u1";
const OWNER_2 = "66350000-0000-4000-8000-0000000000u2";

/** The whole spec's deterministic clock (the sweep's `now` seam). */
const NOW = new Date("2026-12-18T09:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

/** One candidate row (the store read's own shape). */
function candidate(tenantId: string, trialEndsAt: Date) {
  return {
    tenantId,
    subscriptionId: `sub-${tenantId.slice(-2)}`,
    trialEndsAt: trialEndsAt.toISOString(),
  };
}

const service = () => new TrialNudgeService();

beforeEach(() => {
  vi.clearAllMocks();
  // The substrate defaults: prefs both on, every record inserts.
  inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
  inboxMock.record.mockResolvedValue({ inserted: true, row: { id: "row-1" } });
  trialNudgeEmailAlreadyEnqueuedMock.mockResolvedValue(false);
  outboxMock.enqueue.mockResolvedValue({ id: "outbox-1" });
  readTenantOwnerUsersMock.mockResolvedValue([
    { userId: OWNER_1, email: "owner-a@w280.test", locale: "ar" },
    { userId: OWNER_2, email: "owner-b@w280.test", locale: "en" },
  ]);
});

// ---------------------------------------------------------------------------
// (i) THE FROZEN REGISTRY.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (i) — THE FROZEN REGISTRY (four bilingual marks)", () => {
  it("carries EXACTLY the four marks, in the most-urgent-first order", () => {
    expect(TRIAL_NUDGE_REGISTRY.map((member) => member.mark)).toEqual(["T+0", "T-1", "T-3", "T-7"]);
  });

  it("every member carries BOTH locales of its title + body one-liner", () => {
    for (const member of TRIAL_NUDGE_REGISTRY) {
      expect(member.title.ar.length).toBeGreaterThan(0);
      expect(member.title.en.length).toBeGreaterThan(0);
      expect(member.body.ar.length).toBeGreaterThan(0);
      expect(member.body.en.length).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// (ii) THE DAY-GRANULAR WINDOW COMPUTATION (the pure function).
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (ii) — THE DAY-GRANULAR WINDOW COMPUTATION", () => {
  it("the landing day (D == 0) resolves T+0 — any time-of-day inside the day", () => {
    // Ten minutes from now (still today) + the day's own last instant.
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 10 * 60_000).toISOString(), NOW)).toBe("T+0");
    expect(trialNudgeMarkFor("2026-12-18T23:59:59.999Z", NOW)).toBe("T+0");
    // One tick past midnight lands in the T-1 band (the day flipped).
    expect(trialNudgeMarkFor("2026-12-19T00:00:00.000Z", NOW)).toBe("T-1");
  });

  it("the T-1 band: D ∈ {1, 2} (tomorrow + the catch day)", () => {
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 1 * DAY).toISOString(), NOW)).toBe("T-1");
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 2 * DAY - 1).toISOString(), NOW)).toBe("T-1");
  });

  it("the T-3 band: D ∈ {3, 4} (the more urgent T-1 wins at D == 2)", () => {
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 3 * DAY).toISOString(), NOW)).toBe("T-3");
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 4 * DAY).toISOString(), NOW)).toBe("T-3");
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 2 * DAY + 60_000).toISOString(), NOW)).toBe("T-1");
  });

  it("the T-7 band: D ∈ {6, 7, 8} (the task's own [now+6d, now+8d] letter)", () => {
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 6 * DAY).toISOString(), NOW)).toBe("T-7");
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 7 * DAY).toISOString(), NOW)).toBe("T-7");
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 8 * DAY).toISOString(), NOW)).toBe("T-7");
  });

  it("the in-between days carry NO mark (D == 5, D == 9)", () => {
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 5 * DAY).toISOString(), NOW)).toBeNull();
    expect(trialNudgeMarkFor(new Date(NOW.getTime() + 9 * DAY).toISOString(), NOW)).toBeNull();
  });

  it("the already-landed days carry NO mark (the billing daily pass owns the transition)", () => {
    expect(trialNudgeMarkFor(new Date(NOW.getTime() - DAY).toISOString(), NOW)).toBeNull();
    expect(trialNudgeMarkFor(new Date(NOW.getTime() - 7 * DAY).toISOString(), NOW)).toBeNull();
  });

  it("a malformed stamp is the honest null (never a guessed mark)", () => {
    expect(trialNudgeMarkFor("not-a-timestamp", NOW)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// (iii) THE DELIVERY + THE DEDUPE KEY LAW.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (iii) — THE DELIVERY + THE DEDUPE KEY LAW", () => {
  it("delivers the per-owner inbox rows under the 'growth' category with the per-user dedupe keys", async () => {
    readTrialNudgeCandidatesMock.mockResolvedValue([
      candidate(TENANT_A, new Date(NOW.getTime() + 7 * DAY)),
    ]);
    const outcome = await service().sweep(NOW);
    expect(outcome).toEqual({ candidates: 1, matched: 1, delivered: 1, failed: 0 });
    expect(inboxMock.record).toHaveBeenCalledTimes(2);
    // THE DEDUPE KEY LAW: growth-trial-nudge:{mark}:{tenantId}:{userId}.
    expect(inboxMock.record).toHaveBeenNthCalledWith(1, {
      category: "growth",
      severity: "info",
      title: TRIAL_NUDGE_REGISTRY.find((m) => m.mark === "T-7")!.title,
      body: TRIAL_NUDGE_REGISTRY.find((m) => m.mark === "T-7")!.body,
      actionLabel: { ar: "عرض الخطط", en: "View plans" },
      actionUrl: "/billing",
      dedupeKey: `growth-trial-nudge:T-7:${TENANT_A}:${OWNER_1}`,
      userId: OWNER_1,
    });
    expect(inboxMock.record).toHaveBeenNthCalledWith(2, {
      category: "growth",
      severity: "info",
      title: expect.objectContaining({ ar: expect.any(String), en: expect.any(String) }),
      body: expect.any(Object),
      actionLabel: expect.any(Object),
      actionUrl: "/billing",
      dedupeKey: `growth-trial-nudge:T-7:${TENANT_A}:${OWNER_2}`,
      userId: OWNER_2,
    });
  });

  it("the last-day marks (T-1/T+0) carry the warning severity; the T+0 email leg rides the NUDGE seam with the tenant uuid + the composite correlation key", async () => {
    readTrialNudgeCandidatesMock.mockResolvedValue([
      candidate(TENANT_B, new Date(NOW.getTime() + 6 * 60 * 60 * 1000)),
    ]);
    await service().sweep(NOW);
    expect(inboxMock.record).toHaveBeenCalledTimes(2);
    expect(inboxMock.record.mock.calls[0]![0]).toMatchObject({
      category: "growth",
      severity: "warning",
      dedupeKey: `growth-trial-nudge:T+0:${TENANT_B}:${OWNER_1}`,
    });
    // THE EMAIL LEG: source_type 'NUDGE' + source_id the TENANT uuid +
    // correlation_id the composite `trial-nudge:{mark}:{tenantId}`.
    expect(outboxMock.enqueue).toHaveBeenCalledTimes(2);
    expect(outboxMock.enqueue.mock.calls[0]![0]).toMatchObject({
      channel: "EMAIL",
      recipient: "owner-a@w280.test",
      locale: "ar",
      templateKey: "growth.trial_nudge",
      module: "growth",
      sourceType: "NUDGE",
      sourceId: TENANT_B,
      correlationId: `trial-nudge:T+0:${TENANT_B}`,
      recipientUserId: OWNER_1,
    });
    // The owner's own locale drives the email leg's render.
    expect(outboxMock.enqueue.mock.calls[1]![0]).toMatchObject({
      recipient: "owner-b@w280.test",
      locale: "en",
    });
  });

  it("the channel-prefs law: in-app off → no row for that user; email off → no enqueue", async () => {
    readTrialNudgeCandidatesMock.mockResolvedValue([
      candidate(TENANT_A, new Date(NOW.getTime() + 3 * DAY)),
    ]);
    inboxMock.prefsFor.mockImplementation(async (userId: string) =>
      userId === OWNER_1 ? { inApp: false, email: true } : { inApp: true, email: false },
    );
    await service().sweep(NOW);
    // OWNER_1: no inbox row (in-app off), the email still rides.
    // OWNER_2: the inbox row, no email.
    expect(inboxMock.record).toHaveBeenCalledTimes(1);
    expect(inboxMock.record.mock.calls[0]![0]).toMatchObject({
      userId: OWNER_2,
      dedupeKey: `growth-trial-nudge:T-3:${TENANT_A}:${OWNER_2}`,
    });
    expect(outboxMock.enqueue).toHaveBeenCalledTimes(1);
    expect(outboxMock.enqueue.mock.calls[0]![0]).toMatchObject({
      recipient: "owner-a@w280.test",
    });
  });

  it("the re-run's email probe guard: an already-enqueued (mark, tenant, recipient) never double-enqueues", async () => {
    readTrialNudgeCandidatesMock.mockResolvedValue([
      candidate(TENANT_A, new Date(NOW.getTime() + 7 * DAY)),
    ]);
    trialNudgeEmailAlreadyEnqueuedMock.mockResolvedValue(true);
    const outcome = await service().sweep(NOW);
    // The in-app leg still lands (the structural dedupe owns it); the
    // email leg is probe-guarded.
    expect(outcome).toEqual({ candidates: 1, matched: 1, delivered: 1, failed: 0 });
    expect(outboxMock.enqueue).not.toHaveBeenCalled();
    expect(trialNudgeEmailAlreadyEnqueuedMock).toHaveBeenCalledWith(
      expect.anything(),
      `trial-nudge:T-7:${TENANT_A}`,
      "owner-a@w280.test",
    );
  });
});

// ---------------------------------------------------------------------------
// (iv) THE SWEEP'S ISOLATION + COUNTING.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (iv) — THE SWEEP'S ISOLATION + COUNTING", () => {
  it("a candidate outside every band matches NOTHING (no mark, no delivery)", async () => {
    readTrialNudgeCandidatesMock.mockResolvedValue([
      candidate(TENANT_A, new Date(NOW.getTime() + 5 * DAY)),
    ]);
    const outcome = await service().sweep(NOW);
    expect(outcome).toEqual({ candidates: 1, matched: 0, delivered: 0, failed: 0 });
    expect(inboxMock.record).not.toHaveBeenCalled();
    expect(outboxMock.enqueue).not.toHaveBeenCalled();
  });

  it("one tenant's failure NEVER kills the batch (the isolation law)", async () => {
    readTrialNudgeCandidatesMock.mockResolvedValue([
      candidate(TENANT_A, new Date(NOW.getTime() + 7 * DAY)),
      candidate(TENANT_B, new Date(NOW.getTime() + DAY)),
    ]);
    readTenantOwnerUsersMock.mockRejectedValueOnce(new Error("tenant A exploded"));
    const outcome = await service().sweep(NOW);
    expect(outcome).toEqual({ candidates: 2, matched: 2, delivered: 1, failed: 1 });
    expect(inboxMock.record).toHaveBeenCalledTimes(2);
  });

  it("the outer read bound: the sweep reads [start of today, end of today+8] in one platform query", async () => {
    readTrialNudgeCandidatesMock.mockResolvedValue([]);
    await service().sweep(NOW);
    expect(readTrialNudgeCandidatesMock).toHaveBeenCalledTimes(1);
    const [tx, fromIso, toIso] = readTrialNudgeCandidatesMock.mock.calls[0]!;
    expect(tx).toBe(tenantContextMock.mockTx);
    expect(fromIso).toBe("2026-12-18T00:00:00.000Z");
    expect(toIso).toBe("2026-12-26T23:59:59.999Z");
  });
});
