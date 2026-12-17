import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  __resetTelemetryStateForTests,
  TELEMETRY_EVENT_KEYS,
  TelemetryService,
  type TelemetryAuditPort,
  type TelemetryClock,
  type TelemetryEmitOutcome,
} from "../application/telemetry-service";
import {
  TELEMETRY_THROTTLE_WINDOW_MS,
} from "../application/growth-config";
import { TelemetryEventKeyError } from "../domain/growth-errors";

/**
 * PHASE-065 (W-272 — T-05, D-11) · `telemetry-service.spec` — THE
 * TELEMETRY SERVICE's unit battery (the unit law: no DB, no Nest
 * container — the referral-service.spec precedent: the store plane
 * faked, the tenant-context seam mocked as pass-throughs, the clock
 * INJECTED for the window arms):
 *
 * - (i) THE OPT-OUT FLOOR (the negative test's own law): an opted-out
 *   tenant produces ZERO rows (no store write, no throttle consult
 *   beyond the floor); a missing settings row is the DEFAULT state
 *   (telemetry ON);
 * - (ii) THE THROTTLE (D-11): a burst of identical emits writes ONE
 *   row per 15-minute window (the injected clock advances past the
 *   window boundary → the next emit admits); a DIFFERENT dims
 *   combination is its OWN window (the dims-digest law);
 * - (iii) THE VOCABULARY REFUSAL: an unknown event key throws the typed
 *   TelemetryEventKeyError BEFORE any store touch (belt + braces over
 *   the 0237 CHECK);
 * - (iv) THE SETTINGS ACTS: settings() (the default view + the closed
 *   vocabulary + the bilingual description — the trust-center mirror)
 *   + setOptOut (the upsert + the process-wide cache invalidation +
 *   the AUDITED write — the ai-settings law) + the fail-closed floor
 *   (the unaudited emit singleton refuses settings writes);
 * - (v) THE OPT-OUT CACHE: one settings read per TTL per tenant (the
 *   cached repeat never re-reads), the TTL expiry re-reads (the
 *   disclosed staleness bound), and the tenant's own flip invalidates
 *   the entry immediately.
 */

// The mocked seams: the growth store (the settings read/upsert + the
// usage-events insert) + the tenant-context helpers (the service's OWN
// withTenant UoW runs as a pass-through — the referral spec's shape).
const tenantContextMock = vi.hoisted(() => {
  const mockTx = { execute: vi.fn() };
  return {
    mockTx,
    withTenant: (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) => fn(mockTx),
    requireTenantContext: () => ({
      tenantId: "66030000-0000-4000-8000-0000000000aa",
      tx: mockTx,
    }),
  };
});
vi.mock("../../../infra/db/tenant-context", () => tenantContextMock);

vi.mock("../infrastructure/growth.store", () => ({
  findGrowthSettings: vi.fn(),
  upsertGrowthSettings: vi.fn(),
  insertUsageEvent: vi.fn(),
}));

import * as growthStore from "../infrastructure/growth.store";

const findGrowthSettingsMock = vi.mocked(growthStore.findGrowthSettings);
const upsertGrowthSettingsMock = vi.mocked(growthStore.upsertGrowthSettings);
const insertUsageEventMock = vi.mocked(growthStore.insertUsageEvent);

const TENANT_A = "66030000-0000-4000-8000-0000000000aa";
const TENANT_B = "66030000-0000-4000-8000-0000000000bb";
const ACTOR = "66030000-0000-4000-8000-0000000000c1";

/** The injected window clock (the RateLimiter spec class: the window
 * boundary is deterministic, no sleeps). */
function manualClock(startMs: number): TelemetryClock & { advance(ms: number): void } {
  let at = startMs;
  return {
    now: () => new Date(at),
    advance: (ms: number) => {
      at += ms;
    },
  };
}

const auditMock = (): TelemetryAuditPort & { record: ReturnType<typeof vi.fn> } => ({
  record: vi.fn().mockResolvedValue(undefined),
});

function settingsRow(tenantId: string, telemetryOptOut: boolean): growthStore.GrowthSettingsRow {
  return {
    id: "66030000-0000-4000-8000-0000000000d1",
    tenantId,
    telemetryOptOut,
    createdAt: "2026-12-17T00:00:00.000Z",
    updatedAt: "2026-12-17T00:00:00.000Z",
  };
}

function usageRow(tenantId: string, module: string): growthStore.UsageEventRow {
  return {
    id: "66030000-0000-4000-8000-0000000000e1",
    tenantId,
    eventKey: "module.activity",
    module,
    entityType: null,
    featureKey: null,
    locale: "ar",
    planKey: null,
    occurredAt: "2026-12-17T00:00:00.000Z",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  // The shared per-process opt-out cache starts every arm clean (the
  // sanctioned reset hook — the DB suite's module-state law).
  __resetTelemetryStateForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PHASE-065 W-272 (i) — THE OPT-OUT FLOOR (the negative test's own law)", () => {
  it("an opted-out tenant produces ZERO rows — the emit drops before the write", async () => {
    findGrowthSettingsMock.mockResolvedValue(settingsRow(TENANT_A, true));
    const service = new TelemetryService(undefined);
    const outcome = await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(outcome).toEqual({ emitted: false, reason: "opted-out" });
    expect(insertUsageEventMock).not.toHaveBeenCalled();
  });

  it("an opted-out tenant's BURST never consults the insert arm twice", async () => {
    findGrowthSettingsMock.mockResolvedValue(settingsRow(TENANT_A, true));
    const service = new TelemetryService(undefined);
    for (let i = 0; i < 5; i += 1) {
      const outcome = await service.record({
        tenantId: TENANT_A,
        eventKey: "module.activity",
        module: "sales",
        entityType: null,
        featureKey: null,
        locale: "ar",
        planKey: null,
      });
      expect(outcome.emitted).toBe(false);
    }
    expect(insertUsageEventMock).not.toHaveBeenCalled();
  });

  it("a MISSING settings row is the DEFAULT state — telemetry ON (0237 §1)", async () => {
    findGrowthSettingsMock.mockResolvedValue(undefined);
    insertUsageEventMock.mockResolvedValue(usageRow(TENANT_A, "sales"));
    const service = new TelemetryService(undefined);
    const outcome = await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(outcome).toEqual({ emitted: true });
    expect(insertUsageEventMock).toHaveBeenCalledTimes(1);
  });
});

describe("PHASE-065 W-272 (ii) — THE THROTTLE (D-11: one row per window)", () => {
  it("a module.activity burst writes ONE row per 15-minute window (the injected clock)", async () => {
    findGrowthSettingsMock.mockResolvedValue(undefined);
    insertUsageEventMock.mockResolvedValue(usageRow(TENANT_A, "sales"));
    const clock = manualClock(1_700_000_000_000);
    const service = new TelemetryService(undefined, clock);

    const outcomes: TelemetryEmitOutcome[] = [];
    for (let i = 0; i < 6; i += 1) {
      outcomes.push(
        await service.record({
          tenantId: TENANT_A,
          eventKey: "module.activity",
          module: "sales",
          entityType: null,
          featureKey: null,
          locale: "ar",
          planKey: null,
        }),
      );
    }
    // The burst: the FIRST emit admits, the rest are throttled — ONE row.
    expect(outcomes[0]).toEqual({ emitted: true });
    for (const throttled of outcomes.slice(1)) {
      expect(throttled).toEqual({ emitted: false, reason: "throttled" });
    }
    expect(insertUsageEventMock).toHaveBeenCalledTimes(1);

    // Advance PAST the window boundary (the injected clock): the next
    // emit admits again — two rows over two windows.
    clock.advance(TELEMETRY_THROTTLE_WINDOW_MS + 1);
    const next = await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(next).toEqual({ emitted: true });
    expect(insertUsageEventMock).toHaveBeenCalledTimes(2);
  });

  it("a DIFFERENT dims combination is its OWN window (the dims-digest law)", async () => {
    findGrowthSettingsMock.mockResolvedValue(undefined);
    insertUsageEventMock.mockResolvedValue(usageRow(TENANT_A, "sales"));
    const service = new TelemetryService(undefined, manualClock(1_700_000_000_000));

    const sales = await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    const inventory = await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "inventory",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    const otherTenant = await service.record({
      tenantId: TENANT_B,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(sales.emitted).toBe(true);
    expect(inventory.emitted).toBe(true);
    expect(otherTenant.emitted).toBe(true);
    expect(insertUsageEventMock).toHaveBeenCalledTimes(3);
  });

  it("the locale dim normalizes (trimmed + lower-cased) and an empty locale is NULL", async () => {
    findGrowthSettingsMock.mockResolvedValue(undefined);
    insertUsageEventMock.mockResolvedValue(usageRow(TENANT_A, "sales"));
    const service = new TelemetryService(undefined);
    await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: " AR ",
      planKey: null,
    });
    await service.record({
      tenantId: TENANT_A,
      eventKey: "report.run",
      module: "reporting",
      entityType: null,
      featureKey: null,
      locale: "   ",
      planKey: null,
    });
    expect(insertUsageEventMock).toHaveBeenNthCalledWith(1, {
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(insertUsageEventMock).toHaveBeenNthCalledWith(2, {
      eventKey: "report.run",
      module: "reporting",
      entityType: null,
      featureKey: null,
      locale: null,
      planKey: null,
    });
  });
});

describe("PHASE-065 W-272 (iii) — THE VOCABULARY REFUSAL (the typed guard)", () => {
  it("an unknown event key throws TelemetryEventKeyError BEFORE any store touch", async () => {
    const service = new TelemetryService(undefined);
    await expect(
      service.record({
        tenantId: TENANT_A,
        eventKey: "page.viewed",
        module: "sales",
        entityType: null,
        featureKey: null,
        locale: "ar",
        planKey: null,
      }),
    ).rejects.toBeInstanceOf(TelemetryEventKeyError);
    expect(findGrowthSettingsMock).not.toHaveBeenCalled();
    expect(insertUsageEventMock).not.toHaveBeenCalled();
  });

  it("the service mirrors the DB CHECK's exact closed set", () => {
    expect([...TELEMETRY_EVENT_KEYS]).toEqual([
      "module.activity",
      "report.run",
      "entity.created",
      "feature.adopted",
    ]);
  });
});

describe("PHASE-065 W-272 (iv) — THE SETTINGS ACTS", () => {
  it("settings() renders the DEFAULT state + the closed vocabulary + the bilingual description (the trust mirror)", async () => {
    findGrowthSettingsMock.mockResolvedValue(undefined);
    const service = new TelemetryService(undefined);
    const view = await service.settings();
    expect(view.telemetryOptOut).toBe(false);
    expect(view.collected.eventKeys).toEqual([
      "module.activity",
      "report.run",
      "entity.created",
      "feature.adopted",
    ]);
    expect(view.collected.dimensions).toEqual([
      "module",
      "entityType",
      "featureKey",
      "locale",
      "planKey",
    ]);
    expect(view.collected.payload).toBe("none");
    expect(view.collected.throttleWindowMinutes).toBe(15);
    expect(view.collected.description.en.length).toBeGreaterThan(0);
    expect(view.collected.description.ar.length).toBeGreaterThan(0);
  });

  it("setOptOut upserts ONE row + audits the write + invalidates the shared cache", async () => {
    // The base state: no row (the default, telemetry ON).
    findGrowthSettingsMock.mockResolvedValue(undefined);
    upsertGrowthSettingsMock.mockResolvedValue(settingsRow(TENANT_A, true));
    insertUsageEventMock.mockResolvedValue(usageRow(TENANT_A, "sales"));
    const audit = auditMock();
    const service = new TelemetryService(audit);

    // One emit before the flip: the settings read (call 1) warms the
    // shared cache, and the row lands (insert 1).
    await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(findGrowthSettingsMock).toHaveBeenCalledTimes(1);
    expect(insertUsageEventMock).toHaveBeenCalledTimes(1);

    const view = await service.setOptOut({ tenantId: TENANT_A, optOut: true, actor: ACTOR });
    expect(view.telemetryOptOut).toBe(true);
    expect(upsertGrowthSettingsMock).toHaveBeenCalledWith(true);
    expect(audit.record).toHaveBeenCalledWith({
      action: "growth.telemetry.opt_out",
      entityType: "growth_settings",
      entityId: "66030000-0000-4000-8000-0000000000d1",
      actorId: ACTOR,
      before: { telemetryOptOut: false },
      after: { telemetryOptOut: true },
    });
    // setOptOut's own before-read (call 2) — the audit's before/after pair.
    expect(findGrowthSettingsMock).toHaveBeenCalledTimes(2);

    // The cache was invalidated: the next emit RE-READS the settings
    // (call 3) and now sees the flipped floor — ZERO new rows after the
    // tenant's own act.
    findGrowthSettingsMock.mockResolvedValue(settingsRow(TENANT_A, true));
    const afterFlip = await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(afterFlip).toEqual({ emitted: false, reason: "opted-out" });
    expect(findGrowthSettingsMock).toHaveBeenCalledTimes(3);
    expect(insertUsageEventMock).toHaveBeenCalledTimes(1);
  });

  it("the unaudited emit singleton REFUSES settings writes (fail closed, never silently unaudited)", async () => {
    const emitOnly = new TelemetryService(undefined);
    await expect(
      emitOnly.setOptOut({ tenantId: TENANT_A, optOut: true, actor: ACTOR }),
    ).rejects.toThrow(/audited service instance/);
    expect(upsertGrowthSettingsMock).not.toHaveBeenCalled();
  });

  it("setOptOut refuses a foreign tenant scope (the caller's own active-tenant floor)", async () => {
    const service = new TelemetryService(auditMock());
    await expect(
      // The ambient context is TENANT_A (the mock); the caller claims B.
      service.setOptOut({ tenantId: TENANT_B, optOut: true, actor: ACTOR }),
    ).rejects.toThrow(/own tenant scope/);
    expect(upsertGrowthSettingsMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-272 (v) — THE OPT-OUT CACHE (the disclosed staleness bound)", () => {
  it("one settings read per TTL per tenant; the expiry re-reads (fake timers on the wall clock)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-17T00:00:00Z"));
    findGrowthSettingsMock.mockResolvedValue(undefined);
    insertUsageEventMock.mockResolvedValue(usageRow(TENANT_A, "sales"));
    const clock = manualClock(1_700_000_000_000);
    const service = new TelemetryService(undefined, clock);

    // Two emits, one throttle window apart (the clock advances, the WALL
    // clock stands still): ONE settings read serves both.
    await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    clock.advance(TELEMETRY_THROTTLE_WINDOW_MS + 1);
    await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(findGrowthSettingsMock).toHaveBeenCalledTimes(1);

    // The TTL expires on the WALL clock (60 s): the next emit re-reads.
    vi.advanceTimersByTime(61_000);
    clock.advance(TELEMETRY_THROTTLE_WINDOW_MS + 1);
    await service.record({
      tenantId: TENANT_A,
      eventKey: "module.activity",
      module: "sales",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(findGrowthSettingsMock).toHaveBeenCalledTimes(2);
  });
});
