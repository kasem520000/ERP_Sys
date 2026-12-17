import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  CampaignService,
} from "../application/campaign-service";
import { evaluateTips, TIPS_REGISTRY, TIPS_REGISTRY_SIZE } from "../application/tips-service";
import {
  CampaignContentInvalidError,
  CampaignNotFoundError,
  CampaignStatusInvalidError,
} from "../domain/growth-errors";

/**
 * PHASE-065 (W-276 — T-09, D-16) · `campaign-service.spec` — THE
 * ANNOUNCEMENT CAMPAIGN SERVICE + THE TIPS ENGINE's unit battery (the
 * unit law: no DB, no Nest container — the health-service.spec class:
 * the store plane faked, the tenant-context lanes mocked as
 * pass-throughs, the 062/041 substrate classes mocked with shared
 * per-module fn seams):
 *
 * - (i) THE BILINGUAL PAIR VALIDATION: BOTH locales required (a
 *   missing/empty member refuses typed), the caps, the segment's
 *   closed arms (an unknown arm refuses);
 * - (ii) THE STATUS LADDER: the typed refusals for every illegal move
 *   (authoring a non-DRAFT row · activating a RETIRED row · retiring
 *   a DRAFT row · delivering an un-activated row) + the not-found;
 * - (iii) THE SEGMENT MATCHING (the five arms): plan · locale · usage
 *   · feature-key · tenant-kind — each arm's match + miss;
 * - (iv) THE DELIVERY: the per-tenant inbox rows (the 'growth'
 *   category + the per-user dedupe key), the email channel (the
 *   GROWTH_CAMPAIGN evidence enqueue + the probe's guard), the
 *   delivered_count increment, THE IDEMPOTENT RE-RUN (zero doubles,
 *   no increment), and the COMPLETED transition;
 * - (v) THE TIPS REGISTRY EVALUATION (the frozen registry's trigger
 *   cases: 3+ members proven over the pure evaluateTips).
 */

// The mocked seams: the growth store + the tenant-context lanes (the
// health spec's shape) + THE 062/041 SUBSTRATE CLASSES (the campaign
// service instantiates them at module scope — the shared per-module fn
// seams make the spec the single controller of every record/enqueue).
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
  insertCampaign: vi.fn(),
  findCampaignById: vi.fn(),
  listCampaigns: vi.fn(),
  updateCampaignDraft: vi.fn(),
  activateCampaign: vi.fn(),
  retireCampaign: vi.fn(),
  completeCampaign: vi.fn(),
  incrementCampaignDelivered: vi.fn(),
  readDueScheduledCampaigns: vi.fn(),
  listActiveCampaigns: vi.fn(),
  readCampaignFleetBatch: vi.fn(),
  readTenantPlanKey: vi.fn(),
  readTenantPlanFeatureKeys: vi.fn(),
  readTenantLocale: vi.fn(),
  readTenantOwnerUsers: vi.fn(),
  campaignEmailAlreadyEnqueued: vi.fn(),
  readActiveModuleCount: vi.fn(),
  readTipUsageSignals: vi.fn(),
  readTenantHasPostedInvoice: vi.fn(),
  readTenantStockCountCount: vi.fn(),
  readTenantActiveUserCount: vi.fn(),
}));

import * as growthStore from "../infrastructure/growth.store";
import type { CampaignRow } from "../infrastructure/growth.store";

const insertCampaignMock = vi.mocked(growthStore.insertCampaign);
const findCampaignByIdMock = vi.mocked(growthStore.findCampaignById);
const updateCampaignDraftMock = vi.mocked(growthStore.updateCampaignDraft);
const activateCampaignMock = vi.mocked(growthStore.activateCampaign);
const retireCampaignMock = vi.mocked(growthStore.retireCampaign);
const completeCampaignMock = vi.mocked(growthStore.completeCampaign);
const incrementCampaignDeliveredMock = vi.mocked(growthStore.incrementCampaignDelivered);
const readCampaignFleetBatchMock = vi.mocked(growthStore.readCampaignFleetBatch);
const readTenantPlanKeyMock = vi.mocked(growthStore.readTenantPlanKey);
const readTenantPlanFeatureKeysMock = vi.mocked(growthStore.readTenantPlanFeatureKeys);
const readTenantLocaleMock = vi.mocked(growthStore.readTenantLocale);
const readTenantOwnerUsersMock = vi.mocked(growthStore.readTenantOwnerUsers);
const campaignEmailAlreadyEnqueuedMock = vi.mocked(growthStore.campaignEmailAlreadyEnqueued);
const readActiveModuleCountMock = vi.mocked(growthStore.readActiveModuleCount);

const CAMPAIGN_ID = "66340000-0000-4000-8000-0000000000c1";
const TENANT_A = "66340000-0000-4000-8000-0000000000aa";
const TENANT_B = "66340000-0000-4000-8000-0000000000bb";
const OWNER_1 = "66340000-0000-4000-8000-0000000000u1";
const OWNER_2 = "66340000-0000-4000-8000-0000000000u2";
const NOW = new Date("2026-12-18T09:00:00.000Z");

const TITLE = { ar: "إعلان", en: "Announcement" };
const BODY = { ar: "نص الإعلان", en: "The announcement body" };

/** A campaign row factory (the status is the caller's axis). */
function campaignRow(overrides: Partial<CampaignRow> = {}): CampaignRow {
  return {
    id: CAMPAIGN_ID,
    kind: "ANNOUNCEMENT",
    title: TITLE,
    body: BODY,
    segment: {},
    status: "ACTIVE",
    channel: "IN_APP",
    scheduledAt: null,
    publishedAt: "2026-12-18T08:00:00.000Z",
    completedAt: null,
    deliveredCount: 0,
    createdBy: "operator-1",
    createdAt: "2026-12-18T07:00:00.000Z",
    updatedAt: "2026-12-18T08:00:00.000Z",
    ...overrides,
  };
}

/** One fleet page (the keyset page's own shape). */
const fleetPage = (tenants: ReadonlyArray<{ tenantId: string; kind: string }>) =>
  tenants.map((tenant, index) => ({
    tenantId: tenant.tenantId,
    createdAt: new Date(NOW.getTime() - index * 60_000).toISOString(),
    kind: tenant.kind,
  }));

/** The default per-tenant arm reads: the business plan · the ar locale ·
 * 5 distinct modules · the growth-featured plan · a single owner. */
function seedArms(overrides: {
  planKey?: string | null;
  locale?: string;
  modules?: number;
  featureKeys?: string[];
  owners?: ReadonlyArray<{ userId: string; email: string; locale: string }>;
} = {}): void {
  readTenantPlanKeyMock.mockResolvedValue(overrides.planKey ?? "business");
  readTenantLocaleMock.mockResolvedValue(overrides.locale ?? "ar");
  readActiveModuleCountMock.mockResolvedValue(overrides.modules ?? 5);
  readTenantPlanFeatureKeysMock.mockResolvedValue(overrides.featureKeys ?? ["growth.referrals"]);
  readTenantOwnerUsersMock.mockResolvedValue(
    (overrides.owners ?? [
      { userId: OWNER_1, email: "owner@w276.test", locale: "ar" },
    ]) as unknown as growthStore.TenantOwnerUser[],
  );
}

const service = () => new CampaignService();

beforeEach(() => {
  vi.clearAllMocks();
  // The substrate defaults: prefs both on, every record inserts.
  inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
  inboxMock.record.mockResolvedValue({ inserted: true, row: { id: "row-1" } });
  campaignEmailAlreadyEnqueuedMock.mockResolvedValue(false);
  outboxMock.enqueue.mockResolvedValue({ id: "outbox-1" });
});

// ---------------------------------------------------------------------------
// (i) THE BILINGUAL PAIR VALIDATION + THE SEGMENT'S CLOSED ARMS.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-276 (i) — THE AUTHORING FLOORS (the bilingual pair + the segment)", () => {
  it("a missing 'en' title member refuses typed (BOTH locales required)", async () => {
    await expect(
      service().create({
        kind: "ANNOUNCEMENT",
        title: { ar: "إعلان" },
        body: BODY,
        segment: {},
        channel: "IN_APP",
        createdBy: "operator-1",
      }),
    ).rejects.toBeInstanceOf(CampaignContentInvalidError);
    expect(insertCampaignMock).not.toHaveBeenCalled();
  });

  it("an empty 'ar' body member refuses typed (a blank is not a body)", async () => {
    await expect(
      service().create({
        kind: "TIP",
        title: TITLE,
        body: { ar: "   ", en: "A body" },
        segment: {},
        channel: "IN_APP",
        createdBy: "operator-1",
      }),
    ).rejects.toBeInstanceOf(CampaignContentInvalidError);
  });

  it("an over-cap title refuses typed (the 200-char cap)", async () => {
    await expect(
      service().create({
        kind: "ANNOUNCEMENT",
        title: { ar: "ط".repeat(201), en: "x".repeat(201) },
        body: BODY,
        segment: {},
        channel: "IN_APP",
        createdBy: "operator-1",
      }),
    ).rejects.toBeInstanceOf(CampaignContentInvalidError);
  });

  it("an unknown segment arm refuses typed (the closed five arms)", async () => {
    await expect(
      service().create({
        kind: "ANNOUNCEMENT",
        title: TITLE,
        body: BODY,
        segment: { plans: ["business"], mysteryArm: true },
        channel: "IN_APP",
        createdBy: "operator-1",
      }),
    ).rejects.toBeInstanceOf(CampaignContentInvalidError);
    // The EMPTY segment is lawful (it matches the whole fleet).
    insertCampaignMock.mockResolvedValue(campaignRow({ status: "DRAFT", publishedAt: null }));
    await expect(
      service().create({
        kind: "ANNOUNCEMENT",
        title: TITLE,
        body: BODY,
        segment: {},
        channel: "IN_APP",
        createdBy: "operator-1",
      }),
    ).resolves.toBeDefined();
  });

  it("a bound schedule lands SCHEDULED; the DRAFT carries no published_at", async () => {
    insertCampaignMock.mockResolvedValue(
      campaignRow({ status: "SCHEDULED", publishedAt: null, scheduledAt: "2026-12-19T06:00:00.000Z" }),
    );
    const row = await service().create({
      kind: "ANNOUNCEMENT",
      title: TITLE,
      body: BODY,
      segment: {},
      channel: "IN_APP",
      scheduledAt: "2026-12-19T06:00:00.000Z",
      createdBy: "operator-1",
    });
    expect(row.status).toBe("SCHEDULED");
    expect(row.publishedAt).toBeNull();
    expect(insertCampaignMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ scheduledAt: "2026-12-19T06:00:00.000Z" }),
    );
  });
});

// ---------------------------------------------------------------------------
// (ii) THE STATUS LADDER (the typed refusals for every illegal move).
// ---------------------------------------------------------------------------

describe("PHASE-065 W-276 (ii) — THE STATUS LADDER (the typed refusals)", () => {
  it("the authoring update refuses a non-DRAFT row", async () => {
    findCampaignByIdMock.mockResolvedValue(campaignRow({ status: "ACTIVE" }));
    await expect(service().update(CAMPAIGN_ID, { channel: "IN_APP" })).rejects.toBeInstanceOf(
      CampaignStatusInvalidError,
    );
    expect(updateCampaignDraftMock).not.toHaveBeenCalled();
  });

  it("activate refuses a RETIRED row (the honest terminal never re-enters)", async () => {
    findCampaignByIdMock.mockResolvedValue(campaignRow({ status: "RETIRED" }));
    await expect(service().activate(CAMPAIGN_ID)).rejects.toBeInstanceOf(
      CampaignStatusInvalidError,
    );
    expect(activateCampaignMock).not.toHaveBeenCalled();
  });

  it("retire refuses a DRAFT row (an unpublished campaign has nothing to retire)", async () => {
    findCampaignByIdMock.mockResolvedValue(campaignRow({ status: "DRAFT", publishedAt: null }));
    await expect(service().retire(CAMPAIGN_ID)).rejects.toBeInstanceOf(
      CampaignStatusInvalidError,
    );
    expect(retireCampaignMock).not.toHaveBeenCalled();
  });

  it("deliver refuses a SCHEDULED row (the activation act is the door)", async () => {
    findCampaignByIdMock.mockResolvedValue(campaignRow({ status: "SCHEDULED", publishedAt: null }));
    await expect(service().deliver(CAMPAIGN_ID, NOW)).rejects.toBeInstanceOf(
      CampaignStatusInvalidError,
    );
    expect(readCampaignFleetBatchMock).not.toHaveBeenCalled();
  });

  it("the honest not-found: an unknown campaign id refuses typed on every act", async () => {
    findCampaignByIdMock.mockResolvedValue(undefined);
    await expect(service().activate(CAMPAIGN_ID)).rejects.toBeInstanceOf(CampaignNotFoundError);
    await expect(service().retire(CAMPAIGN_ID)).rejects.toBeInstanceOf(CampaignNotFoundError);
    await expect(service().deliver(CAMPAIGN_ID, NOW)).rejects.toBeInstanceOf(CampaignNotFoundError);
  });
});

// ---------------------------------------------------------------------------
// (iii) THE SEGMENT MATCHING (the five arms, each arm's match + miss).
// ---------------------------------------------------------------------------

describe("PHASE-065 W-276 (iii) — THE SEGMENT (the five arms)", () => {
  /** Delivers an empty-segment-status ACTIVE campaign over one fleet page
   * and returns the pass's counts (the segment's own axis: the overrides
   * carry the per-tenant arm values). */
  async function deliverOver(
    segment: Record<string, unknown>,
    tenantKind = "STANDARD",
  ): Promise<{ matched: number; delivered: number }> {
    findCampaignByIdMock.mockResolvedValue(campaignRow({ segment }));
    readCampaignFleetBatchMock.mockResolvedValue(fleetPage([{ tenantId: TENANT_A, kind: tenantKind }]));
    const outcome = await service().deliver(CAMPAIGN_ID, NOW);
    return { matched: outcome.matched, delivered: outcome.delivered };
  }

  it("(1) THE PLAN ARM: the current plan matches; a different plan misses", async () => {
    seedArms({ planKey: "business" });
    await expect(deliverOver({ plans: ["business"] })).resolves.toMatchObject({ matched: 1 });
    vi.clearAllMocks();
    inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
    seedArms({ planKey: "starter" });
    await expect(deliverOver({ plans: ["business"] })).resolves.toMatchObject({ matched: 0 });
  });

  it("(2) THE LOCALE ARM: the tenant's own setting matches; the other misses", async () => {
    seedArms({ locale: "ar" });
    await expect(deliverOver({ locales: ["ar"] })).resolves.toMatchObject({ matched: 1 });
    vi.clearAllMocks();
    inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
    seedArms({ locale: "en" });
    await expect(deliverOver({ locales: ["ar"] })).resolves.toMatchObject({ matched: 0 });
  });

  it("(3) THE USAGE ARM: the W-273 module-breadth floor (>= minUsageModules)", async () => {
    seedArms({ modules: 5 });
    await expect(deliverOver({ minUsageModules: 5 })).resolves.toMatchObject({ matched: 1 });
    vi.clearAllMocks();
    inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
    seedArms({ modules: 4 });
    await expect(deliverOver({ minUsageModules: 5 })).resolves.toMatchObject({ matched: 0 });
  });

  it("(4) THE FEATURE ARM: the plan's feature_keys carry the key", async () => {
    seedArms({ featureKeys: ["growth.referrals", "growth.tips"] });
    await expect(deliverOver({ featureKeys: ["growth.tips"] })).resolves.toMatchObject({
      matched: 1,
    });
    vi.clearAllMocks();
    inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
    seedArms({ featureKeys: ["growth.referrals"] });
    await expect(deliverOver({ featureKeys: ["growth.tips"] })).resolves.toMatchObject({
      matched: 0,
    });
  });

  it("(5) THE KIND ARM: STANDARD matches the STANDARD segment; SANDBOX misses it", async () => {
    seedArms();
    await expect(deliverOver({ tenantKinds: ["STANDARD"] }, "STANDARD")).resolves.toMatchObject({
      matched: 1,
    });
    vi.clearAllMocks();
    inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
    seedArms();
    await expect(deliverOver({ tenantKinds: ["STANDARD"] }, "SANDBOX")).resolves.toMatchObject({
      matched: 0,
    });
  });

  it("the arms AND together (a two-arm segment needs BOTH)", async () => {
    seedArms({ planKey: "business", locale: "en" });
    await expect(
      deliverOver({ plans: ["business"], locales: ["en"] }),
    ).resolves.toMatchObject({ matched: 1 });
    vi.clearAllMocks();
    inboxMock.prefsFor.mockResolvedValue({ inApp: true, email: true });
    seedArms({ planKey: "starter", locale: "en" });
    await expect(
      deliverOver({ plans: ["business"], locales: ["en"] }),
    ).resolves.toMatchObject({ matched: 0 });
  });
});

// ---------------------------------------------------------------------------
// (iv) THE DELIVERY (the per-tenant inbox + the email channel + the
// idempotent re-run + the COMPLETED transition).
// ---------------------------------------------------------------------------

describe("PHASE-065 W-276 (iv) — THE DELIVERY ACT (D-16)", () => {
  function seedDelivery(overrides: { channel?: "IN_APP" | "IN_APP_EMAIL" } = {}): void {
    findCampaignByIdMock.mockResolvedValue(campaignRow({ channel: overrides.channel ?? "IN_APP" }));
    readCampaignFleetBatchMock.mockResolvedValue(
      fleetPage([{ tenantId: TENANT_A, kind: "STANDARD" }, { tenantId: TENANT_B, kind: "STANDARD" }]),
    );
    seedArms({
      owners: [
        { userId: OWNER_1, email: "owner1@w276.test", locale: "ar" },
        { userId: OWNER_2, email: "owner2@w276.test", locale: "en" },
      ],
    });
  }

  it("the per-tenant inbox rows: EVERY owner user gets the 'growth' row, the per-user dedupe key", async () => {
    seedDelivery();
    const outcome = await service().deliver(CAMPAIGN_ID, NOW);
    expect(outcome.matched).toBe(2);
    expect(inboxMock.record).toHaveBeenCalledTimes(4);
    expect(inboxMock.record).toHaveBeenCalledWith(
      expect.objectContaining({
        category: "growth",
        severity: "info",
        userId: OWNER_1,
        dedupeKey: `growth-campaign:${CAMPAIGN_ID}:${OWNER_1}`,
      }),
    );
    expect(inboxMock.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: OWNER_2,
        dedupeKey: `growth-campaign:${CAMPAIGN_ID}:${OWNER_2}`,
      }),
    );
    // delivered_count increments PER TENANT (not per user): 2 tenants.
    expect(incrementCampaignDeliveredMock).toHaveBeenCalledTimes(2);
    expect(outcome.delivered).toBe(2);
  });

  it("a non-matching tenant receives NOTHING (the honest no-op)", async () => {
    findCampaignByIdMock.mockResolvedValue(campaignRow({ segment: { locales: ["en"] } }));
    readCampaignFleetBatchMock.mockResolvedValue(
      fleetPage([{ tenantId: TENANT_A, kind: "STANDARD" }]),
    );
    seedArms({ locale: "ar" });
    const outcome = await service().deliver(CAMPAIGN_ID, NOW);
    expect(outcome.matched).toBe(0);
    expect(inboxMock.record).not.toHaveBeenCalled();
    expect(incrementCampaignDeliveredMock).not.toHaveBeenCalled();
  });

  it("THE EMAIL CHANNEL: IN_APP_EMAIL enqueues the GROWTH_CAMPAIGN evidence row per owner (the locale-rendered pair)", async () => {
    seedDelivery({ channel: "IN_APP_EMAIL" });
    await service().deliver(CAMPAIGN_ID, NOW);
    expect(outboxMock.enqueue).toHaveBeenCalledTimes(4);
    expect(outboxMock.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: "EMAIL",
        recipient: "owner1@w276.test",
        locale: "ar",
        subject: TITLE.ar,
        body: BODY.ar,
        sourceType: "GROWTH_CAMPAIGN",
        sourceId: CAMPAIGN_ID,
      }),
    );
    expect(outboxMock.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: "owner2@w276.test", locale: "en", subject: TITLE.en }),
    );
  });

  it("IN_APP never enqueues an email (the in-app-only channel)", async () => {
    seedDelivery({ channel: "IN_APP" });
    await service().deliver(CAMPAIGN_ID, NOW);
    expect(outboxMock.enqueue).not.toHaveBeenCalled();
  });

  it("the per-user prefs ride the substrate's law: in-app off → no row; email off → no send", async () => {
    seedDelivery({ channel: "IN_APP_EMAIL" });
    inboxMock.prefsFor.mockResolvedValue({ inApp: false, email: false });
    const outcome = await service().deliver(CAMPAIGN_ID, NOW);
    expect(outcome.matched).toBe(2);
    expect(inboxMock.record).not.toHaveBeenCalled();
    expect(outboxMock.enqueue).not.toHaveBeenCalled();
    expect(incrementCampaignDeliveredMock).not.toHaveBeenCalled();
    expect(outcome.delivered).toBe(0);
  });

  it("THE IDEMPOTENT RE-RUN: dedupe hits + the email probe → zero doubles, no increment", async () => {
    seedDelivery({ channel: "IN_APP_EMAIL" });
    // THE FIRST PASS: the beforeEach defaults — every record inserts,
    // every email enqueues (the probe false).
    const first = await service().deliver(CAMPAIGN_ID, NOW);
    expect(first.delivered).toBe(2);
    expect(inboxMock.record).toHaveBeenCalledTimes(4);
    expect(outboxMock.enqueue).toHaveBeenCalledTimes(4);
    expect(incrementCampaignDeliveredMock).toHaveBeenCalledTimes(2);

    // THE RE-RUN (the register already COMPLETED by the first pass — the
    // idempotent re-delivery lane): every inbox leg is a dedupe hit (a
    // prior row), every email leg is a probe hit.
    findCampaignByIdMock.mockResolvedValue(campaignRow({ status: "COMPLETED", deliveredCount: 2 }));
    inboxMock.record.mockResolvedValue({ inserted: false, row: { id: "row-1" } });
    campaignEmailAlreadyEnqueuedMock.mockResolvedValue(true);
    const second = await service().deliver(CAMPAIGN_ID, NOW);
    expect(second.matched).toBe(2);
    expect(second.delivered).toBe(0);
    expect(inboxMock.record).toHaveBeenCalledTimes(8);
    expect(outboxMock.enqueue).toHaveBeenCalledTimes(4);
    expect(incrementCampaignDeliveredMock).toHaveBeenCalledTimes(2);
    // The FIRST pass legitimately completed the register (all covered,
    // matched > 0, delivered 2) — the re-run never calls it AGAIN (the
    // expectation is 1: the first pass's own completion, never a second).
    expect(completeCampaignMock).toHaveBeenCalledTimes(1);
  });

  it("THE COMPLETED TRANSITION: a fully-covered ACTIVE pass lands COMPLETED", async () => {
    seedDelivery();
    findCampaignByIdMock.mockResolvedValue(campaignRow({}));
    completeCampaignMock.mockResolvedValue(
      campaignRow({ status: "COMPLETED", completedAt: "2026-12-18T09:00:05.000Z", deliveredCount: 2 }),
    );
    const outcome = await service().deliver(CAMPAIGN_ID, NOW);
    expect(completeCampaignMock).toHaveBeenCalledTimes(1);
    expect(outcome.campaign.status).toBe("COMPLETED");
    expect(outcome.campaign.publishedAt).not.toBeNull();
  });

  it("AN UNCOVERED MATCHING TENANT keeps the campaign ACTIVE (the honest stay)", async () => {
    seedDelivery();
    // Both owners of BOTH tenants suppressed the in-app leg: matched but
    // never covered — no completion.
    inboxMock.record.mockResolvedValue({ inserted: false });
    findCampaignByIdMock.mockResolvedValue(campaignRow({}));
    const outcome = await service().deliver(CAMPAIGN_ID, NOW);
    expect(completeCampaignMock).not.toHaveBeenCalled();
    expect(outcome.campaign.status).toBe("ACTIVE");
  });

  it("THE ISOLATION LAW: one tenant's failure never kills the batch", async () => {
    findCampaignByIdMock.mockResolvedValue(campaignRow({}));
    readCampaignFleetBatchMock
      .mockResolvedValueOnce(fleetPage([{ tenantId: TENANT_A, kind: "STANDARD" }, { tenantId: TENANT_B, kind: "STANDARD" }]))
      .mockResolvedValue([]);
    // The arms + the audience seeded FIRST (the failing override rides
    // ON TOP of the seed — TENANT_B's plan read throws).
    seedArms();
    // NB: the failing seam is the OWNERS read (fired for every MATCHING
    // tenant — the empty segment matches the whole fleet; the plan-arm
    // read never fires without a plans arm, the authored-test catch
    // repaired in the same increment).
    let calls = 0;
    readTenantOwnerUsersMock.mockImplementation(async () => {
      calls += 1;
      if (calls === 2) throw new Error("the second tenant's lane failed");
      return [{ userId: OWNER_1, email: "owner@w276.test", locale: "ar" }];
    });
    const outcome = await service().deliver(CAMPAIGN_ID, NOW);
    expect(outcome.failed).toBe(1);
    expect(outcome.matched).toBe(1);
    expect(outcome.delivered).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// (v) THE TIPS REGISTRY EVALUATION (the frozen registry's trigger cases).
// ---------------------------------------------------------------------------

describe("PHASE-065 W-276 (v) — THE FROZEN TIPS REGISTRY (the closed triggers)", () => {
  const ids = (tips: ReadonlyArray<{ id: string }>) => tips.map((tip) => tip.id);

  it("the registry carries the TEN frozen members (the closed vocabulary)", () => {
    expect(TIPS_REGISTRY_SIZE).toBe(10);
    expect(TIPS_REGISTRY.map((tip) => tip.id)).toEqual([
      "module_discovery",
      "reports_first",
      "reports_after_invoice",
      "inventory_first_count",
      "feature_discovery",
      "bulk_import",
      "invite_team",
      "saved_views",
      "inventory_cycle_counts",
      "first_steps",
    ]);
  });

  it("the zero-signal tenant triggers ONLY the first_steps welcome", () => {
    const triggered = ids(
      evaluateTips({
        distinctModules: 0,
        inventoryUsed: false,
        reportRuns: 0,
        entityCreated: 0,
        featureAdopted: 0,
        firstInvoicePosted: false,
        stockCountsEver: 0,
        activeUsers: 3,
      }),
    );
    expect(triggered).toEqual(["first_steps"]);
  });

  it("the first-invoice arm: a posted invoice with no report runs triggers the reports tip (the work order's own example)", () => {
    const triggered = ids(
      evaluateTips({
        distinctModules: 3,
        inventoryUsed: false,
        reportRuns: 0,
        entityCreated: 0,
        featureAdopted: 0,
        firstInvoicePosted: true,
        stockCountsEver: 0,
        activeUsers: 2,
      }),
    );
    expect(triggered).toContain("reports_after_invoice");
    expect(triggered).not.toContain("reports_first");
    expect(triggered).not.toContain("first_steps");
  });

  it("the low-breadth arm: <= 2 modules triggers the module discovery tip (the work order's own example)", () => {
    const triggered = ids(
      evaluateTips({
        distinctModules: 2,
        inventoryUsed: false,
        reportRuns: 1,
        entityCreated: 0,
        featureAdopted: 1,
        firstInvoicePosted: true,
        stockCountsEver: 0,
        activeUsers: 2,
      }),
    );
    expect(triggered).toContain("module_discovery");
    expect(triggered).not.toContain("reports_first");
  });

  it("the inventory arm: inventory in use + no counts triggers the first-count tip; exactly one count triggers the cycle tip", () => {
    const first = ids(
      evaluateTips({
        distinctModules: 3,
        inventoryUsed: true,
        reportRuns: 2,
        entityCreated: 0,
        featureAdopted: 1,
        firstInvoicePosted: true,
        stockCountsEver: 0,
        activeUsers: 4,
      }),
    );
    expect(first).toContain("inventory_first_count");
    expect(first).not.toContain("inventory_cycle_counts");
    const cycle = ids(
      evaluateTips({
        distinctModules: 3,
        inventoryUsed: true,
        reportRuns: 2,
        entityCreated: 0,
        featureAdopted: 1,
        firstInvoicePosted: true,
        stockCountsEver: 1,
        activeUsers: 4,
      }),
    );
    expect(cycle).toContain("inventory_cycle_counts");
    expect(cycle).not.toContain("inventory_first_count");
  });

  it("the floors: 49 entities never fire the bulk tip; 50 do — 9 reports never fire saved_views; 10 do", () => {
    const base = {
      distinctModules: 5,
      inventoryUsed: true,
      reportRuns: 0,
      featureAdopted: 2,
      firstInvoicePosted: true,
      stockCountsEver: 3,
      activeUsers: 4,
    };
    expect(
      ids(evaluateTips({ ...base, reportRuns: 1, entityCreated: 49 })),
    ).not.toContain("bulk_import");
    expect(
      ids(evaluateTips({ ...base, reportRuns: 10, entityCreated: 50 })),
    ).toEqual(expect.arrayContaining(["bulk_import", "saved_views"]));
    expect(
      ids(evaluateTips({ ...base, reportRuns: 9, entityCreated: 0 })),
    ).not.toContain("saved_views");
  });

  it("every member carries BOTH locales of its one-liner (the bilingual law)", () => {
    for (const tip of TIPS_REGISTRY) {
      expect(tip.text.ar.length).toBeGreaterThan(0);
      expect(tip.text.en.length).toBeGreaterThan(0);
    }
  });
});
