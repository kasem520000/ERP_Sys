import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PipelineService } from "../../modules/crm/application/pipeline-service";
import * as store from "../../modules/crm/infrastructure/pipeline.store";
import {
  OpportunityClosedError,
  OpportunityStageMoveError,
  PipelineStageLawError,
} from "../../modules/crm/domain/crm-errors";

/**
 * PHASE-060 (W-175 — T-02, dated 2026-12-12) ·
 * `pipeline.db.spec` — THE OPPORTUNITY PIPELINE (the acceptance #1's
 * service-arm proof: «the pipeline board renders configurable stages (per
 * tenant), moves an opportunity between stages with audit history» —
 * D-02/D-03's letter), against the REAL embedded PostgreSQL through the
 * real service + the real audit store:
 *
 * - P1 THE LAZY-SEED LADDER: the tenant's FIRST ladder read seeds the
 *   default seven (NEW 10 → QUALIFIED 25 → PROPOSAL 50 → NEGOTIATION 70
 *   → COMMITTED 90 → CLOSED_WON 100 + LOST 0 — D-02's own ladder), the
 *   second read is stable (idempotent — the seed runs only when EMPTY);
 *   the OTHER tenant's register stays untouched (per-tenant isolation).
 * - P2 THE LADDER LAWS: exactly ONE WON stage (a second WON refuses);
 *   the custom stage create lands ordered; the referenced stage's delete
 *   soft-disables (never a hard delete — D-02); the unreferenced stage
 *   hard-deletes; an INACTIVE stage is never a move target.
 * - P3 THE REGISTER: the opportunity CRUD over the real UoW — create
 *   (title/stage/value/probability floors), the A7 not-found, the
 *   validation refusals (the value shape, the probability bounds).
 * - P4 THE AUDITED MOVE: the OPEN→OPEN move (no mirrors), the LOST move
 *   (requires a reason — the typed refusal without one), the WON move
 *   (freezes: closed_at set), the FROZEN GUARD (a won opportunity
 *   refuses further PUT/move — D-03), the WON move with a reason
 *   refuses.
 * - P5 THE WEIGHTED DERIVATION (INV-043's shared function): the
 *   per-stage weighted rows + the flat fold assert EXACT to the decimal
 *   (value × (override else stage default) — the WON/LOST rows excluded
 *   identically).
 * - P6 THE AUDIT TRAIL: every create/update/move lands on the
 *   append-only ledger with the before/after states (the stage_moved
 *   event carries both stage names).
 */

const audit = new AuditService(new DrizzleAuditStore());
const pipeline = new PipelineService(audit);

let su: Client;
let stageNew = "";
let stageMid = "";
let stageWon = "";
let stageLost = "";
let stageExtra = "";
/** The P3 → P4/P5 handoff id. */
let opportunityId = "";

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
});

afterAll(async () => {
  await su.end();
  await closeDb();
});

describe("PHASE-060 W-175 the opportunity pipeline (T-02)", () => {
  it("P1: the tenant's FIRST ladder read seeds the default seven — idempotent, per-tenant", async () => {
    const first = await withTenant(TENANT_A, async () => pipeline.listStages(false));
    expect(first.map((stage) => stage.name)).toEqual([
      "New",
      "Qualified",
      "Proposal",
      "Negotiation",
      "Committed",
      "Closed Won",
      "Lost",
    ]);
    expect(first.map((stage) => stage.probabilityDefault)).toEqual([10, 25, 50, 70, 90, 100, 0]);
    expect(first.filter((stage) => stage.kind === "WON")).toHaveLength(1);
    expect(first.filter((stage) => stage.kind === "LOST")).toHaveLength(1);
    const second = await withTenant(TENANT_A, async () => pipeline.listStages(false));
    expect(second).toHaveLength(7);
    // The OTHER tenant's register stays untouched until IT reads.
    const before = await su.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM sales_pipeline_stages WHERE tenant_id = $1",
      [TENANT_B],
    );
    expect(before.rows[0]?.n).toBe(0);
    const seededB = await withTenant(TENANT_B, async () => pipeline.listStages(false));
    expect(seededB).toHaveLength(7);
    stageNew = first[0]!.id;
    stageMid = first[2]!.id;
    stageWon = first[5]!.id;
    stageLost = first[6]!.id;
  });

  it("P2: the ladder laws — ONE WON; the referenced soft-disable; the unreferenced hard delete; the inactive target refusal", async () => {
    await withTenant(TENANT_A, async () => {
      // A second WON stage refuses (D-02's exactly-one law).
      await expect(
        pipeline.createStage({
          name: "Second Won",
          nameAr: null,
          position: 65,
          kind: "WON",
          probabilityDefault: 100,
          note: null,
          noteAr: null,
          actorId: null,
        }),
      ).rejects.toBeInstanceOf(PipelineStageLawError);
      // A custom OPEN stage lands ordered.
      const extra = await pipeline.createStage({
        name: "Custom Stage",
        nameAr: "مرحلة مخصصة",
        position: 15,
        kind: "OPEN",
        probabilityDefault: 15,
        note: null,
        noteAr: null,
        actorId: null,
      });
      stageExtra = extra.id;
      const ladder = await pipeline.listStages(true);
      expect(ladder.find((stage) => stage.id === stageExtra)?.position).toBe(15);
      // The REFERENCED stage soft-disables (never a hard delete — D-02):
      // a throwaway opportunity anchors it, the first delete deactivates,
      // the second refuses with the honest count.
      const anchored = await pipeline.createOpportunity({
        title: "Anchor for soft-disable",
        titleAr: null,
        stageId: stageExtra,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "10",
        currencyCode: "SAR",
        probabilityOverride: null,
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: null,
      });
      await pipeline.deleteStage(stageExtra, null);
      const deactivated = (await pipeline.listStages(true)).find((stage) => stage.id === stageExtra);
      expect(deactivated?.isActive).toBe(false);
      await expect(pipeline.deleteStage(stageExtra, null)).rejects.toBeInstanceOf(PipelineStageLawError);
      // The unreferenced stage hard-deletes: a fresh throwaway with no
      // anchors.
      const orphan = await pipeline.createStage({
        name: "Orphan Stage",
        nameAr: null,
        position: 16,
        kind: "OPEN",
        probabilityDefault: 10,
        note: null,
        noteAr: null,
        actorId: null,
      });
      await pipeline.deleteStage(orphan.id, null);
      const after = await pipeline.listStages(true);
      expect(after.find((stage) => stage.id === orphan.id)).toBeUndefined();
      void anchored;
      // An INACTIVE stage refuses as both a create anchor and a move
      // target (P4 probes the move): the create is the A7-shaped refusal
      // (an inactive stage is not a usable stage), the move is the
      // D-02 law error.
      await pipeline.patchStage(
        stageMid,
        { isActive: false },
        null,
      );
      await expect(
        pipeline.createOpportunity({
          title: "On inactive stage",
          titleAr: null,
          stageId: stageMid,
          partnerId: null,
          ownerUserId: null,
          sourceLeadId: null,
          value: "100",
          currencyCode: "SAR",
          probabilityOverride: null,
          expectedCloseDate: null,
          note: null,
          noteAr: null,
          actorId: null,
        }),
      ).rejects.toMatchObject({ code: "PIPELINE_STAGE_NOT_FOUND" });
    });
  });

  it("P3: the register — create/find/update + the A7 not-found + the validation floors", async () => {
    const created = await withTenant(TENANT_A, async () =>
      pipeline.createOpportunity({
        title: "Enterprise Rollout",
        titleAr: "توسع مؤسسي",
        stageId: stageNew,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "10000",
        currencyCode: "SAR",
        probabilityOverride: null,
        expectedCloseDate: "2027-03-31",
        note: null,
        noteAr: null,
        actorId: null,
      }),
    );
    expect(created.value).toBe("10000.0000");
    expect(created.stageProbability).toBe(10);
    // The override floor (INSIDE the tenant UoW — the store's ambient
    // context law; the rejection must be the SERVICE's typed 422, never
    // a context error).
    await withTenant(TENANT_A, async () =>
      expect(
        pipeline.createOpportunity({
          title: "Bad probability",
          titleAr: null,
          stageId: stageNew,
          partnerId: null,
          ownerUserId: null,
          sourceLeadId: null,
          value: "1",
          currencyCode: "SAR",
          probabilityOverride: 101,
          expectedCloseDate: null,
          note: null,
          noteAr: null,
          actorId: null,
        }),
      ).rejects.toMatchObject({ code: "OPPORTUNITY_INPUT_INVALID" }),
    );
    // The A7 not-found (same shape for unknown-vs-foreign).
    await withTenant(TENANT_A, async () =>
      expect(
        pipeline.findOpportunity("00000000-0000-4000-8000-000000000099"),
      ).rejects.toMatchObject({ code: "OPPORTUNITY_NOT_FOUND" }),
    );
    // The update (while OPEN).
    const updated = await withTenant(TENANT_A, async () =>
      pipeline.updateOpportunity(
        created.id,
        { value: "12000", probabilityOverride: 40 },
        null,
      ),
    );
    expect(updated.value).toBe("12000.0000");
    expect(updated.probabilityOverride).toBe(40);
    // The tenant isolation: tenant B never sees tenant A's opportunity.
    const foreign = await withTenant(TENANT_B, async () =>
      pipeline.listOpportunities({ limit: 100 }),
    );
    expect(foreign.find((row) => row.id === created.id)).toBeUndefined();
    // Remember for the move arm.
    opportunityId = created.id;
  });

  it("P4: the audited move — the LOST reason law; the WON freeze; the frozen guard; the inactive-target refusal", async () => {
    // The inactive stage refuses as a move target (P2 deactivated stageMid).
    await withTenant(TENANT_A, async () => {
      await expect(
        pipeline.moveOpportunityStage(opportunityId, stageMid, { actorId: null }),
      ).rejects.toBeInstanceOf(PipelineStageLawError);
      // The LOST move requires a reason.
      await expect(
        pipeline.moveOpportunityStage(opportunityId, stageLost, { actorId: null }),
      ).rejects.toBeInstanceOf(OpportunityStageMoveError);
      // The same-stage move is a no-op.
      const same = await pipeline.moveOpportunityStage(opportunityId, stageNew, { actorId: null });
      expect(same.stageId).toBe(stageNew);
      // The WON move freezes (closed_at set, no reason accepted).
      await expect(
        pipeline.moveOpportunityStage(opportunityId, stageWon, { reason: "should refuse", actorId: null }),
      ).rejects.toBeInstanceOf(OpportunityStageMoveError);
      const won = await pipeline.moveOpportunityStage(opportunityId, stageWon, { actorId: null });
      expect(won.stageKind).toBe("WON");
      expect(won.closedAt).not.toBeNull();
      // The frozen guard: further PUT/move refuse (D-03).
      await expect(
        pipeline.updateOpportunity(opportunityId, { value: "1" }, null),
      ).rejects.toBeInstanceOf(OpportunityClosedError);
      await expect(
        pipeline.moveOpportunityStage(opportunityId, stageNew, { actorId: null }),
      ).rejects.toBeInstanceOf(OpportunityClosedError);
    });
  });

  it("P5: the weighted derivation — INV-043's shared function, exact to the decimal", async () => {
    // Seed a fresh pair of OPEN opportunities with overrides.
    const one = await withTenant(TENANT_A, async () =>
      pipeline.createOpportunity({
        title: "Weighted One",
        titleAr: null,
        stageId: stageNew,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "1000",
        currencyCode: "SAR",
        probabilityOverride: 50,
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: null,
      }),
    );
    const two = await withTenant(TENANT_A, async () =>
      pipeline.createOpportunity({
        title: "Weighted Two",
        titleAr: null,
        stageId: stageNew,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "300",
        currencyCode: "SAR",
        probabilityOverride: null, // → the stage default 10
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: null,
      }),
    );
    const byStage = await withTenant(TENANT_A, async () => pipeline.weightedPipelineByStage());
    const newRow = byStage.find((row) => row.stageId === stageNew)!;
    expect(newRow).toBeDefined();
    expect(newRow.opportunityCount).toBe(2);
    // Σ value × probability EXACT (INV-043's own derivation): the P3
    // opportunity moved to WON at P4 (the frozen row excluded), so the
    // stage carries the two fresh rows — 1000 × 50% + 300 × 10% = 530 —
    // compared numerically (the numeric sum renders its full precision
    // string; the DECIMAL value is the invariant, never the pad width).
    expect(Number(newRow.weightedValue)).toBe(530);
    expect(Number(newRow.totalValue)).toBe(1300);
    // The WON/LOST rows are excluded identically (the frozen rollout from
    // P4 never lands on the weighted board).
    expect(byStage.find((row) => row.stageId === stageWon)).toBeUndefined();
    expect(byStage.find((row) => row.stageId === stageLost)).toBeUndefined();
    // INV-043's read-consistency law: the store's FLAT total derivation
    // agrees with the byStage fold to the decimal — the SAME shared
    // function, never a second implementation (the anchored row's
    // 10 × 15% = 1.5 rides both reads).
    const { weighted: flatTotal } = await withTenant(TENANT_A, async () =>
      store.weightedPipelineTotal(),
    );
    const byStageSum = byStage.reduce((sum, row) => sum + Number(row.weightedValue), 0);
    expect(Number(flatTotal)).toBeCloseTo(byStageSum, 6);
    expect(byStageSum).toBeCloseTo(531.5, 6);
    void one;
    void two;
  });

  it("P6: the audit trail — every create/update/move on the append-only ledger", async () => {
    const rows = await su.query<{ action: string }>(
      `SELECT action FROM audit_events
        WHERE tenant_id = $1 AND entity_type = 'opportunity'
        ORDER BY at`,
      [TENANT_A],
    );
    const actions = rows.rows.map((row) => row.action);
    expect(actions).toContain("crm.opportunity.created");
    expect(actions).toContain("crm.opportunity.updated");
    expect(actions).toContain("crm.opportunity.stage_moved");
    // The stage_moved event carries BOTH stage names (the before/after
    // states — the audit-history acceptance's own evidence).
    const moves = await su.query<{ before: { stageName?: string } | null; after: { stageName?: string } | null }>(
      `SELECT before, after FROM audit_events
        WHERE tenant_id = $1 AND action = 'crm.opportunity.stage_moved'
        ORDER BY at DESC LIMIT 1`,
      [TENANT_A],
    );
    const move = moves.rows[0]!;
    expect(move.before?.stageName).toBeDefined();
    expect(move.after?.stageName).toBeDefined();
    expect(move.before?.stageName).not.toEqual(move.after?.stageName);
  });
});
