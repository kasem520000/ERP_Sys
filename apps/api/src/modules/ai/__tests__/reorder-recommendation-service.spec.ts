import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  REORDER_RECOMMENDATION_SOURCE,
  REORDER_RECOMMENDATION_TYPE,
  ReorderRecommendationService,
  seasonalityStrength,
} from "../application/reorder-recommendation-service";
import type { SeasonPackRow } from "../../localization/infrastructure/season-packs.store";

/**
 * PHASE-064 (W-258 — T-10) · `reorder-recommendation-service.spec` —
 * THE SMART REORDER RECOMMENDATIONS over the faked store planes (the
 * unit law: no DB, no Nest container; the ocr-service.spec +
 * bank-match-service.spec precedents):
 *
 * - (i) THE SEASONALITY STRENGTH (the pure confidence): the profile's
 *   multiplier above identity, capped at 1.0 — a 40% uplift → 0.4; a
 *   25% uplift + a 1.2 factor → 0.5; a 100%+ uplift → 1.0; an
 *   identity profile → 0; a malformed quantity → the honest 0 (never a
 *   throw into the staging loop).
 * - (ii) THE HONEST EMPTIES: no COMPLETED run → the empty result (no
 *   engine output, no recommendations — never a fabricated row); a
 *   run with no SUGGESTED suggestions → the empty staging; a run with
 *   suggestions but NO active profiles → nothing staged (the
 *   seasonality signal is the substrate).
 * - (iii) THE STAGING: the latest COMPLETED run's SUGGESTED
 *   suggestions × the ACTIVE profiles at the RUN'S OWN as-of date →
 *   ONE pending row per profiled suggestion — the self-contained
 *   payload (the item/warehouse/pack enrichments), the target
 *   mrp_suggestion/<id>, the source mrp_engine, the confidence the
 *   deterministic strength; the UNPROFILED item never stages; D-06: no
 *   interaction id.
 * - (iv) THE DEDUPE (the idempotence law): an MRP suggestion id that
 *   already carries a row (ANY status) is skipped — one ai_suggestions
 *   row per MRP suggestion, EVER.
 */

vi.mock("../../manufacturing/infrastructure/planning.store", () => ({
  listMrpRuns: vi.fn(),
  listMrpSuggestions: vi.fn(),
}));
vi.mock("../../localization/infrastructure/season-packs.store", () => ({
  listActiveSeasonProfiles: vi.fn(),
  findSeasonPackById: vi.fn(),
}));
vi.mock("../../../infra/db/tenant-context", () => ({
  requireTenantContext: vi.fn(() => ({ tenantId: "tenant-1" })),
}));
vi.mock("../../tenancy/infrastructure/tenancy.store", () => ({
  tenantActiveEntitlements: vi.fn(),
}));
vi.mock("../infrastructure/ai.store", () => ({
  listReorderItems: vi.fn(),
  listReorderWarehouses: vi.fn(),
  listStagedReorderMrpIds: vi.fn(),
  insertSuggestion: vi.fn(),
  listSuggestions: vi.fn(),
}));

import * as planningStore from "../../manufacturing/infrastructure/planning.store";
import * as seasonPacksStore from "../../localization/infrastructure/season-packs.store";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import * as aiStore from "../infrastructure/ai.store";

const listMrpRunsMock = vi.mocked(planningStore.listMrpRuns);
const listMrpSuggestionsMock = vi.mocked(planningStore.listMrpSuggestions);
const listActiveSeasonProfilesMock = vi.mocked(seasonPacksStore.listActiveSeasonProfiles);
const findSeasonPackByIdMock = vi.mocked(seasonPacksStore.findSeasonPackById);
const tenantActiveEntitlementsMock = vi.mocked(tenantActiveEntitlements);
const listReorderItemsMock = vi.mocked(aiStore.listReorderItems);
const listReorderWarehousesMock = vi.mocked(aiStore.listReorderWarehouses);
const listStagedReorderMrpIdsMock = vi.mocked(aiStore.listStagedReorderMrpIds);
const insertSuggestionMock = vi.mocked(aiStore.insertSuggestion);
const listSuggestionsMock = vi.mocked(aiStore.listSuggestions);

const RUN_ID = "64090000-0000-4000-8000-000000000001";
const SUGGESTION_A = "64090000-0000-4000-8000-0000000000s1";
const SUGGESTION_B = "64090000-0000-4000-8000-0000000000s2";
const ITEM_A = "64090000-0000-4000-8000-0000000000i1";
const ITEM_B = "64090000-0000-4000-8000-0000000000i2";
const WAREHOUSE = "64090000-0000-4000-8000-0000000000w1";
const PACK_ID = "64090000-0000-4000-8000-0000000000p1";

const RUN: planningStore.MrpRunRow = {
  id: RUN_ID,
  createdAt: "",
  updatedAt: "",
  status: "COMPLETED",
  runMode: "NET_CHANGE",
  bucketSize: "DAY",
  horizonBuckets: 30,
  warehouseId: WAREHOUSE,
  asOfDate: "2026-03-01",
  scopeItemIds: [ITEM_A],
  params: {},
  stats: null,
  errorCode: null,
  startedAt: "",
  completedAt: null,
  createdBy: null,
};

function mrpSuggestion(id: string, itemId: string): planningStore.MrpSuggestionRow {
  return {
    id,
    runId: RUN_ID,
    itemId,
    warehouseId: WAREHOUSE,
    fromWarehouseId: null,
    suggestionType: "PURCHASE_ORDER",
    qty: "140.000000",
    uomId: null,
    dueDate: "2026-03-05",
    releaseDate: "2026-03-02",
    frozenFence: false,
    status: "SUGGESTED",
    substitutedItemId: null,
    bomId: null,
    netting: {},
    dismissedReason: null,
    convertedDocType: null,
    convertedDocId: null,
    acceptedAt: null,
    acceptedBy: null,
    dismissedAt: null,
    dismissedBy: null,
    supersededAt: null,
    supersededByRunId: null,
    createdAt: "",
  };
}

function packRow(): SeasonPackRow {
  return {
    id: PACK_ID,
    name: "Ramadan 1447",
    nameAr: "رمضان ١٤٤٧",
    kind: "ramadan",
    windowStart: "2026-02-18",
    windowEnd: "2026-03-19",
    budgetTemplate: { lines: [] },
    shiftPattern: [],
    status: "active",
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "",
    updatedAt: "",
    profileCount: 1,
  };
}

const STAGED_ROW = {
  id: "staged-row-1",
  tenant_id: "t",
  created_at: "",
  updated_at: "",
  version: 1,
  type: REORDER_RECOMMENDATION_TYPE,
  payload: {},
  status: "pending",
  confidence: "0.4",
  target_entity_type: "mrp_suggestion",
  target_entity_id: SUGGESTION_A,
  ai_interaction_id: null,
  source: REORDER_RECOMMENDATION_SOURCE,
  reviewed_by: null,
  reviewed_at: null,
  review_note: null,
};

describe("PHASE-064 W-258 — the seasonality signal strength (the pure confidence)", () => {
  it("(i) the multiplier above identity, capped at 1.0; an identity or malformed profile → the honest 0", () => {
    // A 40% uplift → 0.4.
    expect(seasonalityStrength({ upliftPct: "40.0000", demandFactor: null })).toBeCloseTo(0.4, 9);
    // A 25% uplift + a 1.2 factor → the multiplier 1.5 → 0.5.
    expect(seasonalityStrength({ upliftPct: "25.0000", demandFactor: "1.2" })).toBeCloseTo(0.5, 9);
    // A 100%+ uplift → capped at 1.0.
    expect(seasonalityStrength({ upliftPct: "150.0000", demandFactor: "1.2" })).toBe(1);
    // An identity profile → 0 (no seasonality signal; the row still
    // stages with the honest 0 confidence).
    expect(seasonalityStrength({ upliftPct: "0.0000", demandFactor: null })).toBe(0);
    expect(seasonalityStrength({ upliftPct: "0.0000", demandFactor: "1.0" })).toBe(0);
    // A malformed quantity → the honest 0, never a throw.
    expect(seasonalityStrength({ upliftPct: "not-a-number", demandFactor: null })).toBe(0);
    expect(seasonalityStrength({ upliftPct: "-5.0000", demandFactor: null })).toBe(0);
    expect(seasonalityStrength({ upliftPct: "10.0000", demandFactor: "0" })).toBe(0);
  });
});

describe("PHASE-064 W-258 — the smart reorder recommendations over the faked stores", () => {
  let service: ReorderRecommendationService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new ReorderRecommendationService();
    // THE SEASONS FLAG: entitled by default in the unit plane (the
    // flag gate's own negative is (v) below).
    tenantActiveEntitlementsMock.mockResolvedValue([
      { id: "e1", tenantId: "tenant-1", featureKey: "localization.seasons", source: "PLAN", expiresAt: null },
    ]);
    listReorderItemsMock.mockResolvedValue([
      { id: ITEM_A, sku: "SKU-A", name: "Premium dates", nameAr: "تمر فاخر" },
      { id: ITEM_B, sku: "SKU-B", name: "Bottled water", nameAr: "مياه" },
    ]);
    listReorderWarehousesMock.mockResolvedValue([{ id: WAREHOUSE, code: "WH-01", name: "Main" }]);
    findSeasonPackByIdMock.mockResolvedValue(packRow());
    listStagedReorderMrpIdsMock.mockResolvedValue([]);
    insertSuggestionMock.mockImplementation(async (input) => ({
      ...STAGED_ROW,
      payload: input.payload,
      confidence: input.confidence === null ? null : String(input.confidence),
      target_entity_id: input.targetEntityId,
    }));
    listSuggestionsMock.mockResolvedValue({ rows: [STAGED_ROW], total: 1 });
  });

  it("(ii) THE HONEST EMPTIES: no COMPLETED run → empty; no SUGGESTED suggestions → nothing staged; no profiles → nothing staged", async () => {
    // No run at all.
    listMrpRunsMock.mockResolvedValue([]);
    const noRun = await service.generate();
    expect(noRun).toEqual({
      runId: null,
      staged: 0,
      skippedAlreadyStaged: 0,
      recommendations: [],
    });
    expect(listMrpSuggestionsMock).not.toHaveBeenCalled();

    // A run with no SUGGESTED suggestions.
    listMrpRunsMock.mockResolvedValue([RUN]);
    listMrpSuggestionsMock.mockResolvedValue([]);
    const noSuggestions = await service.generate();
    expect(noSuggestions).toEqual({
      runId: RUN_ID,
      staged: 0,
      skippedAlreadyStaged: 0,
      recommendations: [],
    });
    expect(listActiveSeasonProfilesMock).not.toHaveBeenCalled();

    // Suggestions but NO active profiles.
    listMrpSuggestionsMock.mockResolvedValue([mrpSuggestion(SUGGESTION_A, ITEM_A)]);
    listActiveSeasonProfilesMock.mockResolvedValue([]);
    const noProfiles = await service.generate();
    expect(noProfiles).toEqual({
      runId: RUN_ID,
      staged: 0,
      skippedAlreadyStaged: 0,
      recommendations: [],
    });
    expect(insertSuggestionMock).not.toHaveBeenCalled();
  });

  it("(iii) THE STAGING: the profiled suggestion stages with the self-contained payload + the deterministic confidence; the unprofiled item never stages", async () => {
    listMrpRunsMock.mockResolvedValue([RUN]);
    // A: profiled (the Ramadan 40% uplift); B: the unprofiled control.
    listMrpSuggestionsMock.mockResolvedValue([
      mrpSuggestion(SUGGESTION_A, ITEM_A),
      mrpSuggestion(SUGGESTION_B, ITEM_B),
    ]);
    listActiveSeasonProfilesMock.mockResolvedValue([
      { itemId: ITEM_A, upliftPct: "40.0000", demandFactor: null, packId: PACK_ID },
    ]);

    const result = await service.generate();
    expect(result.runId).toBe(RUN_ID);
    expect(result.staged).toBe(1);
    expect(result.skippedAlreadyStaged).toBe(0);
    // The profiles read at the RUN'S OWN as-of date.
    expect(listActiveSeasonProfilesMock).toHaveBeenCalledWith([ITEM_A, ITEM_B], "2026-03-01");
    // ONE row staged — the profiled suggestion only.
    expect(insertSuggestionMock).toHaveBeenCalledTimes(1);
    expect(insertSuggestionMock).toHaveBeenCalledWith({
      type: REORDER_RECOMMENDATION_TYPE,
      payload: {
        run: { id: RUN_ID, asOfDate: "2026-03-01", runMode: "NET_CHANGE", bucketSize: "DAY" },
        item: { id: ITEM_A, sku: "SKU-A", name: "Premium dates", nameAr: "تمر فاخر" },
        warehouse: { id: WAREHOUSE, code: "WH-01", name: "Main" },
        season: {
          packId: PACK_ID,
          packName: "Ramadan 1447",
          packNameAr: "رمضان ١٤٤٧",
          windowStart: "2026-02-18",
          windowEnd: "2026-03-19",
          upliftPct: "40.0000",
          demandFactor: null,
        },
        mrpSuggestion: {
          id: SUGGESTION_A,
          suggestionType: "PURCHASE_ORDER",
          qty: "140.000000",
          dueDate: "2026-03-05",
          releaseDate: "2026-03-02",
        },
      },
      status: "pending",
      confidence: 0.4,
      targetEntityType: "mrp_suggestion",
      targetEntityId: SUGGESTION_A,
      // D-06: no model call, no interaction row.
      aiInteractionId: null,
      source: REORDER_RECOMMENDATION_SOURCE,
    });
    // The fresh pending queue is returned for the panel.
    expect(result.recommendations).toHaveLength(1);
  });

  it("(iv) THE DEDUPE: an MRP suggestion id that already carries a row (ANY status) is skipped — one row per MRP suggestion, EVER", async () => {
    listMrpRunsMock.mockResolvedValue([RUN]);
    listMrpSuggestionsMock.mockResolvedValue([
      mrpSuggestion(SUGGESTION_A, ITEM_A),
      mrpSuggestion(SUGGESTION_B, ITEM_B),
    ]);
    listActiveSeasonProfilesMock.mockResolvedValue([
      { itemId: ITEM_A, upliftPct: "40.0000", demandFactor: null, packId: PACK_ID },
      { itemId: ITEM_B, upliftPct: "10.0000", demandFactor: null, packId: PACK_ID },
    ]);
    // SUGGESTION_A already staged (say, already accepted by a reviewer).
    listStagedReorderMrpIdsMock.mockResolvedValue([SUGGESTION_A]);

    const result = await service.generate();
    expect(result.staged).toBe(1);
    expect(result.skippedAlreadyStaged).toBe(1);
    // Only SUGGESTION_B staged this time.
    expect(insertSuggestionMock).toHaveBeenCalledTimes(1);
    expect(insertSuggestionMock.mock.calls[0]?.[0].targetEntityId).toBe(SUGGESTION_B);
  });

  it("(v) THE SEASONS FLAG GATE: an unflagged tenant gets the honest empty — the run's suggestions were never lifted, so a seasonality-aware row would be a false claim", async () => {
    // Everything else in place (run + suggestions + profiles)…
    listMrpRunsMock.mockResolvedValue([RUN]);
    listMrpSuggestionsMock.mockResolvedValue([mrpSuggestion(SUGGESTION_A, ITEM_A)]);
    listActiveSeasonProfilesMock.mockResolvedValue([
      { itemId: ITEM_A, upliftPct: "40.0000", demandFactor: null, packId: PACK_ID },
    ]);
    // …but NO localization.seasons entitlement → the empty, and no
    // engine read even happens.
    tenantActiveEntitlementsMock.mockResolvedValue([
      { id: "e2", tenantId: "tenant-1", featureKey: "ai.suggest", source: "PLAN", expiresAt: null },
    ]);
    const result = await service.generate();
    expect(result).toEqual({
      runId: null,
      staged: 0,
      skippedAlreadyStaged: 0,
      recommendations: [],
    });
    expect(listMrpRunsMock).not.toHaveBeenCalled();
    expect(insertSuggestionMock).not.toHaveBeenCalled();
  });
});
