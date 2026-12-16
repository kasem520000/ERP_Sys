import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { MrpEngineService } from "../../modules/manufacturing/application/mrp-engine-service";
import { BudgetVersionService } from "../../modules/budgeting/application/budget-version-service";
import { BudgetGridService } from "../../modules/budgeting/application/budget-grid-service";
import { ConsumptionService } from "../../modules/budgeting/application/consumption-service";
import { ShiftService } from "../../modules/hr/application/shift-service";
import {
  ClassificationService,
} from "../../modules/ai/application/classification-service";
import {
  REORDER_RECOMMENDATION_SOURCE,
  REORDER_RECOMMENDATION_TYPE,
  ReorderRecommendationService,
} from "../../modules/ai/application/reorder-recommendation-service";
import {
  SeasonPacksService,
} from "../../modules/localization/application/season-packs-service";
import { deriveSeasonWindow } from "../../modules/localization/domain/season-packs";

/**
 * PHASE-064 (W-258 — T-10) · `reorder-recommendations.db.spec` — THE
 * SMART REORDER RECOMMENDATIONS over the REAL engine + the REAL data
 * (D-06 THE DETERMINISTIC SUBSTRATE; the phase doc §2 item 3 + DF-30 +
 * acceptance #6 — "a seasonality-aware reorder recommendation appears
 * from the 063 profiles"):
 *
 * - (i) THE HONEST EMPTY: a tenant with NO engine run gets nothing
 *   (no engine output, no recommendations — never a fabricated row).
 * - (ii) THE GENERATE: the REAL MrpEngineService run over a seeded MPS
 *   demand inside the DERIVED Ramadan 1447 window (the 40% uplift
 *   profiled item's suggestion netted at the LIFTED qty — the W-236
 *   in-place lift) → generate() stages ONE pending
 *   reorder_recommendation row pointing at the profiled item's
 *   suggestion (the control item NEVER stages — no profile); the
 *   payload is self-contained (the item/warehouse/pack enrichments
 *   incl. the bilingual pack name + the derived window); the
 *   confidence the deterministic seasonality strength (0.4); the
 *   target mrp_suggestion/<id>; the source mrp_engine.
 * - (iii) THE DEDUPE IDEMPOTENCE: a re-generate stages NOTHING (one
 *   row per MRP suggestion, EVER); a SECOND engine run's fresh
 *   suggestion ids stage naturally.
 * - (iv) THE SHARED RESOLVE + THE NO-BYPASS LAW: the review through
 *   the family's SHARED resolve records the disposition (the review
 *   pair) while the MRP suggestion itself STAYS SUGGESTED — the act
 *   of reordering remains the MRP board's own accept (the INV-030
 *   conversion), never bypassed; BR-019's no-PO law holds (no
 *   purchase order exists).
 * - (v) THE D-06 PROOF: no ai_interactions row, no ai_cost_ledgers
 *   row (the deterministic staging is not a model call).
 *
 * The fixture tenant: a FRESH 6409 id block — the seasons family flag
 * (the W-230 closed catalog, the engine hook's own gate), the derived
 * Ramadan 1447 pack with the 40% demand profile on the seasonal item,
 * the MPS entries, and the REAL engine run (the lift's own proof
 * lives in the season-packs W-236 spec; here the engine's OUTPUT is
 * the substrate under test).
 */
const TENANT_RR = "64090000-0000-4000-8000-000000000001";
const RR_ACTOR = "64090000-0000-4000-8000-000000000064";
const RR_BRANCH = "64090000-0000-4000-8000-0000000000b1";
const RR_WAREHOUSE = "64090000-0000-4000-8000-0000000000e1";
const RR_UOM = "64090000-0000-4000-8000-0000000000e2";
const RR_CATEGORY = "64090000-0000-4000-8000-0000000000c1";
const RR_ITEM_A = "64090000-0000-4000-8000-0000000000f1";
const RR_ITEM_B = "64090000-0000-4000-8000-0000000000f2";
const RR_ACCOUNT_X = "64090000-0000-4000-8000-0000000000a1";

/** The run's as-of date — INSIDE the derived Ramadan 1447 window. */
const AS_OF = "2026-03-01";

const audit = new AuditService(new DrizzleAuditStore());
const mrpEngine = new MrpEngineService(audit);
const seasons = new SeasonPacksService(
  audit,
  new BudgetVersionService(audit),
  new BudgetGridService(audit, new ConsumptionService()),
  new ShiftService(audit),
);
const reorderRecommendations = new ReorderRecommendationService();
const classification = new ClassificationService();

/** The staged recommendation ids (the later arms ride them). */
let recommendationId = "";

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Reorder (test)', 'إعادة الطلب الذكية (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_RR],
  );
  // THE SEASONS FAMILY FLAG (the engine hook's own gate — the
  // recommendation's honest-substrate floor reads the same flag).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'localization.seasons', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [generateUuidV7(), TENANT_RR],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'rr-actor@testerp.local', 'AI Reorder Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [RR_ACTOR],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar) VALUES
       ($1, $2, 'RR-MAIN', 'RR Main branch', 'الفرع الرئيسي') ON CONFLICT (id) DO NOTHING`,
    [RR_BRANCH, TENANT_RR],
  );
  await su.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name, name_ar) VALUES
       ($1, $2, $3, 'RR-WH', 'RR Warehouse', 'مخزن الفحص') ON CONFLICT (id) DO NOTHING`,
    [RR_WAREHOUSE, TENANT_RR, RR_BRANCH],
  );
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system) VALUES
       ($1, $2, 'RR-PCS', 'Pieces', 'حبة', true) ON CONFLICT (id) DO NOTHING`,
    [RR_UOM, TENANT_RR],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar) VALUES
       ($1, $2, 'RR-CAT', 'RR Category', 'فئة الفحص') ON CONFLICT (id) DO NOTHING`,
    [RR_CATEGORY, TENANT_RR],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     VALUES ($1, $2, 'RR-DATES-01', 'Premium dates (seasonal)', 'تمر فاخر (موسمي)', 'STOCK', $3, $4),
            ($5, $2, 'RR-WATER-01', 'Bottled water (control)', 'مياه معبأة (المرجع)', 'STOCK', $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [RR_ITEM_A, TENANT_RR, RR_UOM, RR_CATEGORY, RR_ITEM_B],
  );
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES ($1, $2, '6409', 'Seasonal marketing (rr)', 'تسويق موسمي (فحص)', 'EXPENSE', true)
     ON CONFLICT (id) DO NOTHING`,
    [RR_ACCOUNT_X, TENANT_RR],
  );

  // The seeded MPS demand — 100 units of each item at 2026-03-05
  // (inside the Ramadan window, inside the 30-day horizon).
  await withTenant(TENANT_RR, async () => {
    for (const itemId of [RR_ITEM_A, RR_ITEM_B]) {
      const { upsertMpsEntry } = await import(
        "../../modules/manufacturing/infrastructure/planning.store"
      );
      await upsertMpsEntry({
        warehouseId: RR_WAREHOUSE,
        itemId,
        bucketStart: "2026-03-05",
        qty: "100",
        uomId: RR_UOM,
        status: "PLANNED",
        lastEditReason: "The reorder-recommendations fixture (W-258)",
        note: "The seeded seasonal demand",
        noteAr: null,
        actorId: RR_ACTOR,
      });
    }
    // THE DERIVED RAMADAN PACK + the 40% uplift profile on the
    // seasonal item only (the control item carries NO profile).
    const derived = deriveSeasonWindow({ kind: "ramadan", ah: 1447 });
    const pack = await seasons.create(
      {
        name: "Ramadan 1447 (rr)",
        nameAr: "رمضان ١٤٤٧ (فحص)",
        kind: "ramadan",
        windowStart: derived.startIso,
        windowEnd: derived.endIso,
        budgetTemplate: {
          lines: [{ accountId: RR_ACCOUNT_X, amount: "1000.0000" }],
        },
        note: "The reorder-recommendations fixture pack (window derived from Umm al-Qura)",
        noteAr: null,
      },
      RR_ACTOR,
    );
    await seasons.upsertProfile(
      pack.id,
      { itemId: RR_ITEM_A, upliftPct: "40.0000", demandFactor: null, note: null, noteAr: null },
      RR_ACTOR,
    );
    await seasons.activate(pack.id, RR_ACTOR);
  });
  await su.end();
});

describe("PHASE-064 W-258 — the smart reorder recommendations over the REAL engine + the REAL data", () => {
  it("(i) THE HONEST EMPTY: a tenant with NO engine run gets nothing", async () => {
    const result = await withTenant(TENANT_RR, () => reorderRecommendations.generate());
    expect(result).toEqual({
      runId: null,
      staged: 0,
      skippedAlreadyStaged: 0,
      recommendations: [],
    });
  });

  it("(ii) THE GENERATE: the REAL engine's lifted suggestion stages as ONE reviewable row (the control item NEVER stages)", async () => {
    // The REAL engine run — the W-236 in-place lift applies (the
    // seasonal item's direct demand 100 → 140).
    const run = await withTenant(TENANT_RR, () =>
      mrpEngine.run({
        warehouseId: RR_WAREHOUSE,
        bucketSize: "DAY",
        horizonBuckets: 30,
        runMode: "NET_CHANGE",
        scopeItemIds: [RR_ITEM_A, RR_ITEM_B],
        asOfDate: AS_OF,
        actorId: RR_ACTOR,
      }),
    );
    expect(run.suggestions.length).toBeGreaterThanOrEqual(2);

    const result = await withTenant(TENANT_RR, () => reorderRecommendations.generate());
    expect(result.runId).toBe(run.run.id);
    expect(result.staged).toBe(1);

    const su = await superuserClient();
    const rows = await su.query<{
      id: string;
      type: string;
      status: string;
      confidence: string | null;
      target_entity_type: string | null;
      target_entity_id: string | null;
      source: string;
      ai_interaction_id: string | null;
      payload: {
        item: { sku: string };
        warehouse: { code: string };
        season: { packName: string; packNameAr: string; upliftPct: string; windowStart: string; windowEnd: string };
        mrpSuggestion: { suggestionType: string; qty: string };
      };
    }>(
      `SELECT * FROM ai_suggestions WHERE tenant_id = $1 AND type = $2`,
      [TENANT_RR, REORDER_RECOMMENDATION_TYPE],
    );
    expect(rows.rows).toHaveLength(1);
    const row = rows.rows[0]!;
    recommendationId = row.id;
    expect(row.status).toBe("pending");
    expect(row.source).toBe(REORDER_RECOMMENDATION_SOURCE);
    expect(row.target_entity_type).toBe("mrp_suggestion");
    expect(row.confidence).toBe("0.4000");
    // The recommendation points at the PROFILED item's suggestion (the
    // lifted one — the 140 netting), never the control item's.
    const mrpRow = await su.query<{ item_id: string; qty: string }>(
      `SELECT item_id, qty::text AS qty FROM mrp_suggestions WHERE id = $1`,
      [row.target_entity_id],
    );
    expect(mrpRow.rows[0]?.item_id).toBe(RR_ITEM_A);
    expect(mrpRow.rows[0]?.qty).toBe("140.000000");
    // The self-contained payload (the enrichments render verbatim).
    expect(row.payload.item.sku).toBe("RR-DATES-01");
    expect(row.payload.warehouse.code).toBe("RR-WH");
    expect(row.payload.season.packName).toBe("Ramadan 1447 (rr)");
    expect(row.payload.season.packNameAr).toBe("رمضان ١٤٤٧ (فحص)");
    expect(row.payload.season.upliftPct).toBe("40.0000");
    expect(row.payload.season.windowStart).toBe("2026-02-18");
    expect(row.payload.season.windowEnd).toBe("2026-03-19");
    expect(row.payload.mrpSuggestion.suggestionType).toBe("PURCHASE_ORDER");
    expect(row.payload.mrpSuggestion.qty).toBe("140.000000");
    await su.end();
  });

  it("(iii) THE DEDUPE IDEMPOTENCE: a re-generate stages NOTHING; a SECOND run's fresh suggestion ids stage naturally (the first run's rows SUPERSEDED by the engine's own coverage netting)", async () => {
    // The re-generate: the same run's suggestions all carry rows
    // already (or are unprofiled) — nothing new.
    const again = await withTenant(TENANT_RR, () => reorderRecommendations.generate());
    expect(again.staged).toBe(0);
    expect(again.skippedAlreadyStaged).toBe(1);
    expect(again.recommendations).toHaveLength(1);

    // A SECOND engine run — the re-run coverage netting SUPERSEDES the
    // first run's own suggestions (the engine's own law), and a fresh
    // suggestion id for the profiled item stages naturally.
    const run2 = await withTenant(TENANT_RR, () =>
      mrpEngine.run({
        warehouseId: RR_WAREHOUSE,
        bucketSize: "DAY",
        horizonBuckets: 30,
        runMode: "NET_CHANGE",
        scopeItemIds: [RR_ITEM_A],
        asOfDate: AS_OF,
        actorId: RR_ACTOR,
      }),
    );
    expect(run2.run.id).not.toBe(again.runId);
    // The engine's own supersede: the FIRST run's suggestion is no
    // longer SUGGESTED (the coverage netting's own law — the lifecycle
    // the recommendation rows honestly ride).
    const su = await superuserClient();
    const firstTarget = await su.query<{ status: string }>(
      `SELECT m.status FROM mrp_suggestions m
         JOIN ai_suggestions a ON a.target_entity_id = m.id
        WHERE a.tenant_id = $1 AND a.type = $2
        ORDER BY a.created_at ASC LIMIT 1`,
      [TENANT_RR, REORDER_RECOMMENDATION_TYPE],
    );
    expect(firstTarget.rows[0]?.status).toBe("SUPERSEDED");
    await su.end();

    // The generate reads the LATEST run's SUGGESTED suggestions only —
    // the fresh id stages (1), the superseded first-run row is out of
    // the read set entirely (0 skipped).
    const after = await withTenant(TENANT_RR, () => reorderRecommendations.generate());
    expect(after.runId).toBe(run2.run.id);
    expect(after.staged).toBe(1);
    expect(after.skippedAlreadyStaged).toBe(0);

    const su2 = await superuserClient();
    const rows = await su2.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1 AND type = $2`,
      [TENANT_RR, REORDER_RECOMMENDATION_TYPE],
    );
    expect(rows.rows[0]?.n).toBe("2");
    await su2.end();
  });

  it("(iv) THE SHARED RESOLVE + THE NO-BYPASS LAW: the review records the disposition; the target MRP suggestion itself STAYS SUGGESTED (never bypassed); BR-019's no-PO law holds", async () => {
    // The CURRENT recommendation — the one pointing at the LATEST run's
    // live suggestion (the newest row; the first-run row's target was
    // superseded by the engine's own coverage netting — the honest
    // lifecycle, disclosed at (iii)).
    const su0 = await superuserClient();
    const newest = await su0.query<{ id: string }>(
      `SELECT id FROM ai_suggestions WHERE tenant_id = $1 AND type = $2
        AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
      [TENANT_RR, REORDER_RECOMMENDATION_TYPE],
    );
    recommendationId = newest.rows[0]!.id;
    await su0.end();

    // The SHARED resolve (the family's review transition — the same
    // endpoint the W-256 classification resolve owns).
    const resolved = await withTenant(TENANT_RR, () =>
      classification.resolve({
        suggestionId: recommendationId,
        status: "accepted",
        actorId: RR_ACTOR,
      }),
    );
    expect(resolved.status).toBe("accepted");
    expect(resolved.reviewed_by).toBe(RR_ACTOR);
    expect(resolved.reviewed_at).not.toBeNull();

    const su = await superuserClient();
    // The MRP suggestion STAYS SUGGESTED — the act of reordering
    // remains the MRP board's own accept (the INV-030 conversion),
    // never bypassed by the recommendation's review.
    const rec = await su.query<{ target_entity_id: string | null }>(
      `SELECT target_entity_id FROM ai_suggestions WHERE id = $1`,
      [recommendationId],
    );
    const mrp = await su.query<{ status: string; qty: string }>(
      `SELECT status, qty::text AS qty FROM mrp_suggestions WHERE id = $1`,
      [rec.rows[0]?.target_entity_id],
    );
    expect(mrp.rows[0]?.status).toBe("SUGGESTED");
    // BR-019: NO purchase order was ever created by the suggestion.
    const pos = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM purchase_orders WHERE tenant_id = $1`,
      [TENANT_RR],
    );
    expect(pos.rows[0]?.n).toBe("0");
    // (v) THE D-06 PROOF: no interaction row, no cost row.
    const interactions = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_RR],
    );
    expect(interactions.rows[0]?.n).toBe("0");
    const costs = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_RR],
    );
    expect(costs.rows[0]?.n).toBe("0");
    await su.end();
  });
});
