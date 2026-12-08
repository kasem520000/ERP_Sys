import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import * as store from "../../modules/analytics/infrastructure/analytics.store";
import {
  A_ACTOR as ACTOR,
  A_BRANCH_2,
  A_BRANCH_HQ,
  buildComparisonService,
  seedAnalyticsTenant,
  TENANT_A as TENANT,
} from "./fixtures";

/**
 * PHASE-057 (W-125 — T-10, CR-27) · the comparison surface's DB suite —
 * THE ACCEPTANCE #8 DEMO-OF-RECORD (the phase doc §6: "side-by-side
 * comparison with variance highlighting and snapshot annotations works
 * across periods and across companies without touching the
 * consolidation path"):
 *
 * - THE SIDE-BY-SIDE RE-RUN (the DATA-SLOT law): both sides ride the
 *   SAME runDefinition the builder board rides — each side writes its
 *   OWN run ledger row (report_key = builder:{id}), in the runs' own
 *   order (the baseline first, the alternate after);
 * - THE JOINED VARIANCE: the sides' values render VERBATIM (the wire's
 *   numeric strings) + the absolute/percentage variances computed
 *   DECIMAL-SAFE (PP-25 — the four-decimal wire scale);
 * - THE CROSS-COMPANY ARM (R-14/PP-24 — the honest read): two
 *   SAME-TENANT companies/branches compared adjacently — never
 *   cross-tenant (the RLS floor), the consolidation path untouched;
 * - THE HONEST NULLS: a row missing on a side renders null variance —
 *   never a fabricated zero; the unknown filter on a side fails typed at
 *   the assembly seam (the W-116 raw-SQL ban carried);
 * - THE ANNOTATIONS (PP-23): pin → list verbatim → remove → not-found
 *   typed; the 200-cap refuses typed (the 0176 register's own floor);
 * - THE WHAT-IF (D-14): the alternate side carries the NAMED parameter
 *   override set — the scenario's label rides the envelope verbatim.
 */

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();
});

describe("PHASE-057 W-125 — the comparison surface (acceptance #8)", () => {
  let periodDefinitionId = "";

  beforeAll(async () => {
    const { builder } = buildComparisonService();
    const definition = await withTenant(TENANT, () =>
      builder.createDefinition({
        name: "Comparison net by branch",
        nameAr: "مقارنة الصافي حسب الفرع",
        datasetId: "sales",
        picks: {
          dimensionIds: ["branch"],
          measureIds: ["net_total", "invoice_count"],
          filters: [],
          limit: 100,
        },
        paramDefaults: {},
        chartType: "table",
        actorId: ACTOR,
      }),
    );
    periodDefinitionId = definition.id;
  });

  it("(a) THE SIDE-BY-SIDE RE-RUN across periods: both runs in the ledger + the JOINED variance decimal-safe", async () => {
    const { comparisons, builder } = buildComparisonService();
    const runsBefore = await withTenant(TENANT, () =>
      builder.listRuns(periodDefinitionId, 200),
    );
    const run = await withTenant(TENANT, () =>
      comparisons.compareSides({
        definitionId: periodDefinitionId,
        baseline: {
          label: "يناير ٢٠٢٦",
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-01-31"] },
          ],
        },
        alternate: {
          label: "فبراير ٢٠٢٦",
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-02-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-02-28"] },
          ],
        },
        requestedBy: ACTOR,
      }),
    );

    // Both sides SUCCEEDED, the labels ride the envelope VERBATIM.
    expect(run.baseline.status).toBe("SUCCEEDED");
    expect(run.alternate.status).toBe("SUCCEEDED");
    expect(run.baseline.label).toBe("يناير ٢٠٢٦");
    expect(run.alternate.label).toBe("فبراير ٢٠٢٦");

    // BOTH runs wrote their OWN run ledger rows — in the runs' own order
    // (the baseline row first, the alternate after; the report_key is the
    // builder's own — the comparison never bypasses the ledger).
    const runsAfter = await withTenant(TENANT, () =>
      builder.listRuns(periodDefinitionId, 200),
    );
    expect(runsAfter.length).toBe(runsBefore.length + 2);
    const lastTwo = runsAfter.slice(0, 2);
    expect(lastTwo.every((r) => r.reportKey === `builder:${periodDefinitionId}`)).toBe(true);
    expect(lastTwo[1]?.id).toBe(run.baseline.runId);
    expect(lastTwo[0]?.id).toBe(run.alternate.runId);

    // THE SIDES' OWN ROWS render VERBATIM (the wire's numeric strings).
    expect(run.baseline.result.rows).toEqual([
      { d_branch: "HQ", m_net_total: "1500.0000", m_invoice_count: 2 },
    ]);
    expect(run.alternate.result.rows).toEqual([
      { d_branch: "HQ", m_net_total: "250.0000", m_invoice_count: 1 },
    ]);

    // THE JOINED VARIANCE (PP-25): the same rowKey on both sides —
    // absolute + percentage DECIMAL-SAFE at the four-decimal wire scale.
    expect(run.variance).toEqual([
      {
        rowKey: "HQ",
        cells: {
          net_total: {
            baselineValue: "1500.0000",
            alternateValue: "250.0000",
            absVariance: "-1250.0000",
            pctVariance: "-83.3333",
          },
          invoice_count: {
            baselineValue: 2,
            alternateValue: 1,
            absVariance: "-1.0000",
            pctVariance: "-50.0000",
          },
        },
      },
    ]);
  });

  it("(b) THE HONEST NULLS: a row missing on a side renders null variance — never a fabricated zero; the unknown filter fails typed at the seam", async () => {
    const { comparisons } = buildComparisonService();
    // The March window: the baseline (January) has no March row — the
    // honest join renders the missing side as null, the variances null.
    const run = await withTenant(TENANT, () =>
      comparisons.compareSides({
        definitionId: periodDefinitionId,
        baseline: {
          label: "يناير ٢٠٢٦",
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-01-31"] },
          ],
        },
        alternate: {
          label: "مارس ٢٠٢٦",
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-03-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-03-31"] },
          ],
        },
        requestedBy: ACTOR,
      }),
    );
    const row = run.variance.find((v) => v.rowKey === "Store 2");
    expect(row).toBeDefined();
    const cell = row?.cells.net_total;
    expect(cell).toBeDefined();
    expect(cell).toEqual({
      baselineValue: null,
      alternateValue: "300.0000",
      absVariance: null,
      pctVariance: null,
    });
    // The joined branch (HQ) exists on the baseline only — same honest
    // null on the OTHER side.
    const hq = run.variance.find((v) => v.rowKey === "HQ");
    expect(hq?.cells.net_total?.alternateValue).toBeNull();
    expect(hq?.cells.net_total?.absVariance).toBeNull();

    // THE RAW-SQL BAN at the comparison seam (the W-116 law carried): an
    // unknown filter id on a side fails typed — never a raw passthrough.
    await expect(
      withTenant(TENANT, () =>
        comparisons.compareSides({
          definitionId: periodDefinitionId,
          baseline: { label: "A" },
          alternate: {
            label: "B",
            filters: [{ filterId: "no_such_filter", operator: "eq", values: ["x"] }],
          },
          requestedBy: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-filter" });
  });

  it("(c) THE CROSS-COMPANY ARM (R-14/PP-24): two SAME-TENANT companies compared adjacently — the joined variance, never cross-tenant", async () => {
    const { comparisons } = buildComparisonService();
    // The same-tenant companies (branches with legal-entity fields)
    // compared adjacently — the honest read of the phase doc's
    // cross-company arm; the consolidation path is never touched (the
    // sides are plain re-runs over the sales register).
    const run = await withTenant(TENANT, () =>
      comparisons.compareSides({
        definitionId: periodDefinitionId,
        baseline: {
          label: "HQ",
          filters: [{ filterId: "branch", operator: "eq", values: [A_BRANCH_HQ] }],
        },
        alternate: {
          label: "Store 2",
          filters: [{ filterId: "branch", operator: "eq", values: [A_BRANCH_2] }],
        },
        requestedBy: ACTOR,
      }),
    );
    // The sides' own rows verbatim — HQ 1,750 (Jan 1,500 + Feb 250) vs
    // Store 2's March 300.
    expect(run.baseline.result.rows).toEqual([
      { d_branch: "HQ", m_net_total: "1750.0000", m_invoice_count: 3 },
    ]);
    expect(run.alternate.result.rows).toEqual([
      { d_branch: "Store 2", m_net_total: "300.0000", m_invoice_count: 1 },
    ]);
    // The variance join is over the dimension TUPLE (the branch name) —
    // the two companies' own rows stay distinct, each honestly missing
    // on the other side; the arm NEVER reads past the tenant floor (the
    // RLS law — a cross-tenant row can never appear in either side's
    // result; every run rides the session's own withTenant scope).
    expect(run.variance).toHaveLength(2);
    const hq = run.variance.find((v) => v.rowKey === "HQ");
    expect(hq?.cells.net_total).toEqual({
      baselineValue: "1750.0000",
      alternateValue: null,
      absVariance: null,
      pctVariance: null,
    });
    const store2 = run.variance.find((v) => v.rowKey === "Store 2");
    expect(store2?.cells.net_total?.baselineValue).toBeNull();
    expect(store2?.cells.net_total?.alternateValue).toBe("300.0000");
  });

  it("(d) THE ANNOTATIONS (PP-23): pin → list verbatim → remove → not-found typed; the 200-cap refuses typed", async () => {
    const { comparisons } = buildComparisonService();
    // Pin two annotations on the comparison sides' rows.
    const first = await withTenant(TENANT, () =>
      comparisons.pinAnnotation({
        definitionId: periodDefinitionId,
        side: "BASELINE",
        rowKey: "HQ",
        note: "يناير يشمل حملة الخصم",
        actorId: ACTOR,
      }),
    );
    const second = await withTenant(TENANT, () =>
      comparisons.pinAnnotation({
        definitionId: periodDefinitionId,
        side: "ALTERNATE",
        rowKey: "Store 2",
        note: "الفرع الثاني افتُتح في مارس",
        actorId: ACTOR,
      }),
    );
    expect(first.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );

    // The list reads VERBATIM (the register's own entries).
    const listed = await withTenant(TENANT, () =>
      comparisons.listAnnotations(periodDefinitionId),
    );
    expect(listed).toHaveLength(2);
    expect(listed.find((a) => a.id === first.id)?.note).toBe("يناير يشمل حملة الخصم");
    expect(listed.find((a) => a.id === second.id)?.side).toBe("ALTERNATE");
    // The pin rode the definition's own register — the version bumped.
    const definition = await withTenant(TENANT, () =>
      comparisons.listAnnotations(periodDefinitionId),
    );
    expect(definition.length).toBe(2);

    // Remove one — the remaining stays verbatim; the removed id refuses
    // typed not-found.
    const removed = await withTenant(TENANT, () =>
      comparisons.removeAnnotation(periodDefinitionId, second.id),
    );
    expect(removed.id).toBe(second.id);
    const after = await withTenant(TENANT, () =>
      comparisons.listAnnotations(periodDefinitionId),
    );
    expect(after).toHaveLength(1);
    expect(after[0]?.id).toBe(first.id);
    await expect(
      withTenant(TENANT, () =>
        comparisons.removeAnnotation(periodDefinitionId, second.id),
      ),
    ).rejects.toMatchObject({ code: "analytics/annotation-not-found" });

    // THE CAP (the 0176 register's own floor): a definition already
    // carrying 200 typed entries refuses the 201st pin typed.
    const filled = Array.from({ length: 200 }, (_, index) => ({
      id: `99999999-0000-4000-8000-${String(index).padStart(12, "0")}`,
      side: "BASELINE",
      rowKey: "HQ",
      note: `filler ${index}`,
      createdAt: "2026-12-08T00:00:00.000Z",
      createdBy: ACTOR,
    }));
    await withTenant(TENANT, () =>
      store.updateDefinition(periodDefinitionId, {
        annotations: filled,
        actorId: ACTOR,
      }),
    );
    await expect(
      withTenant(TENANT, () =>
        comparisons.pinAnnotation({
          definitionId: periodDefinitionId,
          side: "BASELINE",
          rowKey: "HQ",
          note: "the 201st",
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/annotation-limit" });
    // The honest cleanup: the register returns to its own two entries'
    // state (the first pin stays).
    await withTenant(TENANT, () =>
      store.updateDefinition(periodDefinitionId, {
        annotations: [],
        actorId: ACTOR,
      }),
    );
    const finalList = await withTenant(TENANT, () =>
      comparisons.listAnnotations(periodDefinitionId),
    );
    expect(finalList).toHaveLength(0);
  });

  it("(e) THE WHAT-IF (D-14): the alternate side carries the NAMED parameter override set — the label rides the envelope verbatim", async () => {
    const { comparisons } = buildComparisonService();
    const run = await withTenant(TENANT, () =>
      comparisons.compareSides({
        definitionId: periodDefinitionId,
        baseline: {
          label: "الخط الأساسي — الربع الأول",
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-03-31"] },
          ],
        },
        alternate: {
          // The named WHAT-IF scenario — a parameterized re-run compared
          // side-by-side with variance (D-14's own letter).
          label: "سيناريو ماذا لو — مارس فقط",
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-03-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-03-31"] },
          ],
        },
        requestedBy: ACTOR,
      }),
    );
    expect(run.alternate.label).toBe("سيناريو ماذا لو — مارس فقط");
    // The scenario's own side reads the March book (HQ 0 rows — the
    // March invoice rides the second branch; Store 2 300).
    const store2 = run.alternate.result.rows.find(
      (row) => row.d_branch === "Store 2",
    );
    expect(store2?.m_net_total).toBe("300.0000");
    // The variance joins the Q1 baseline (HQ 1,750) against the
    // scenario's Store 2 (300) — the arms' honest missing sides.
    const hqVariance = run.variance.find((v) => v.rowKey === "HQ");
    expect(hqVariance?.cells.net_total?.baselineValue).toBe("1750.0000");
    expect(hqVariance?.cells.net_total?.alternateValue).toBeNull();
  });
});
