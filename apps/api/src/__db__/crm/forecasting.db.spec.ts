import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { Decimal } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { PipelineService } from "../../modules/crm/application/pipeline-service";
import { ForecastService, closedBaselineWindow } from "../../modules/crm/application/forecast-service";
import * as pipelineStore from "../../modules/crm/infrastructure/pipeline.store";
import { PipelineForecastQueriesService } from "../../modules/reporting/registry/sales/pipeline-forecast-queries";
import { executeDatasetQuery, type BuilderQuery } from "../../modules/analytics/api/analytics";
import {
  ForecastInputInvalidError,
  ForecastPeriodAlreadySnapshottedError,
  ForecastSnapshotNotFoundError,
} from "../../modules/crm/domain/crm-errors";

/**
 * PHASE-060 (W-185 — T-12, dated 2026-12-12) ·
 * `forecasting.db.spec` — THE SALES FORECASTING PLANE + **INV-043'S
 * FIVE-SURFACE CONSISTENCY SUITE** (the acceptance #1's own proof: «the
 * weighted pipeline value on the board matches the list, the forecast
 * surface, and the `sales.pipeline-forecast` report to the decimal
 * (INV-043 test recorded)» — D-13's letter), against the REAL embedded
 * PostgreSQL + the REAL posting engine (the baseline's POSTED anchors) +
 * the REAL governed dataset executor (the 057 dataset law):
 *
 * - C1 **THE FIVE-SURFACE TIE (INV-043's own suite)**: on a mixed fixture
 *   (stage defaults + a probability override + a WON + a LOST row) the
 *   store's by-stage fold, the store's flat total, the forecast service's
 *   current read, the KPI feed (the governed `sales_pipeline` dataset
 *   through the REAL executor), and the report contract's live derivation
 *   ALL assert the IDENTICAL value at the register's own 4-dp scale
 *   (Decimal-exact — never a JS float); the WON/LOST rows are excluded
 *   IDENTICALLY on every surface.
 * - C2 **THE HISTORY BASELINE (D-13's settlement)**: the trailing 3
 *   fully-closed months' POSTED invoiced net total — the DRAFT row, the
 *   current (still-open) month, and the 4-months-back row NEVER count;
 *   the window bounds are the spec's own clock arithmetic (the same
 *   exported helper); the per-month cells render the shape.
 * - C3 **THE SNAPSHOT REGISTER (the 0202 append-only law)**: the snapshot
 *   act freezes the derivation verbatim at the register's scale + the
 *   audit event; the duplicate period refuses typed (the one-row-per-period
 *   law — never a silent overwrite); a yearly snapshot is its OWN period;
 *   the A7 unknown id; the year/month floors.
 * - C4 **THE REPORT REGISTER**: the `sales.pipeline-forecast` queries
 *   surface reads the snapshots windowed by the period year + carries the
 *   INV-043 tie PASS.
 */

const TENANT = "66185660-6600-4600-8660-661856601850";
const ACTOR = "66185660-0000-4600-8660-0000000000aa";
const PARTNER = "66185660-0000-4600-8660-0000000000d1";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit));
const pipeline = new PipelineService(audit);
const forecasts = new ForecastService(audit, pipeline);
// The report's query surface over the SAME services (the locator's own
// construction shape — the live reads never a second derivation).
const reportQueries = new PipelineForecastQueriesService(pipeline, forecasts);

let su: Client;
let branchId = "";
let arControlId = "";
let revenueGlId = "";

/** The register's own storage scale — INV-043's comparison law (Decimal,
 * never a JS float; the pg division renders high-scale strings — the VALUE
 * is the invariant, compared at the numeric(19,4) floor). */
function at4(value: string): string {
  return new Decimal(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

async function postArItem(docId: string, amount: string, entryDate: string): Promise<string> {
  const result = await posting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W185 AR item ${docId}`, ar: "بند مدين" },
    currency: "SAR",
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount, partnerId: PARTNER },
      { accountId: revenueGlId, direction: "CREDIT", amount },
    ],
  });
  return result.journalEntryId;
}

async function seedInvoice(
  invoiceId: string,
  entryDate: string,
  status: "POSTED" | "DRAFT",
  journalId: string | null,
  totalNet: string,
): Promise<void> {
  await su.query(
    `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind,
                                  invoice_no, invoice_date, due_date, currency_code, status,
                                  posting_date, posted_by, posted_at, posted_journal_id,
                                  total_net, total_tax, total_gross)
     VALUES ($1, $2, $3, $4, 'CREDIT', $5, $6::date, $6::date, 'SAR', $7,
             CASE WHEN $7 = 'POSTED' THEN $6::date ELSE NULL END,
             CASE WHEN $7 = 'POSTED' THEN $8::uuid ELSE NULL END,
             CASE WHEN $7 = 'POSTED' THEN now() ELSE NULL END,
             $9::uuid,
             $10::numeric, 0, $10::numeric)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [
      invoiceId,
      TENANT,
      branchId,
      PARTNER,
      `W185-${invoiceId.slice(-12)}`,
      entryDate,
      status,
      ACTOR,
      journalId,
      totalNet,
    ],
  );
}

/** The 15th day of the month `offset` months from the spec clock (UTC). */
function monthDay(offset: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 15))
    .toISOString()
    .slice(0, 10);
}

/** Day 5 of the current month (the still-open period witness). */
function currentMonthDay5(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 5)).toISOString().slice(0, 10);
}

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();

  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W185 (forecasting)', 'مستأجر التوقعات', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w185-actor@fixture.test', 'W185 Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );

  await withTenant(TENANT, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findActivePurpose, findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const revenue = await findAccountByCode("4100");
    if (ar === undefined || revenue === undefined) {
      throw new Error("W185 fixture accounts missing");
    }
    arControlId = ar.accountId;
    revenueGlId = revenue.id;

    // The periods for BOTH the current and the previous UTC year — the
    // baseline window rolls across the year boundary when the clock turns
    // (the honest future-proof shape; the posting engine's open-period
    // floor is honored for every entry date this spec posts).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    const nowYear = new Date().getUTCFullYear();
    for (const year of new Set([nowYear - 1, nowYear])) {
      try {
        await periods.createYear(ACTOR, {
          name: `FY${year}`,
          startDate: `${year}-01-01`,
          endDate: `${year}-12-31`,
        });
      } catch {
        // A re-run against a persisted database may already carry the
        // year — the ON CONFLICT discipline of the fixture set.
      }
    }

    const branchRow = await insertBranch({
      code: "W185-HQ",
      name: "W185 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    branchId = branchRow.id;
  });

  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'CUSTOMER', 'W185-CST', 'W185 Baseline Customer', 'عميل خط الأساس', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER, TENANT],
  );

  // THE BASELINE FIXTURE (through the REAL posting engine — the POSTED
  // invoices' anchors; the ck_sales_invoices_posted_shape floor honored):
  // three POSTED invoices inside the trailing 3 closed months (100 + 200.5
  // + 50.25 = 350.75) + the three honest exclusions (the 4-months-back
  // POSTED, the current-month POSTED, the in-window DRAFT).
  const journalIds = await withTenant(TENANT, async () => [
    await postArItem("66185660-0000-4600-8660-0000000001e1", "100.0000", monthDay(-3)),
    await postArItem("66185660-0000-4600-8660-0000000002e2", "200.5000", monthDay(-2)),
    await postArItem("66185660-0000-4600-8660-0000000003e3", "50.2500", monthDay(-1)),
    await postArItem("66185660-0000-4600-8660-0000000004e4", "999.0000", monthDay(-4)),
    await postArItem("66185660-0000-4600-8660-0000000005e5", "777.0000", currentMonthDay5()),
  ]);

  await seedInvoice("66185660-0000-4600-8660-0000000001f1", monthDay(-3), "POSTED", journalIds[0]!, "100.0000");
  await seedInvoice("66185660-0000-4600-8660-0000000002f2", monthDay(-2), "POSTED", journalIds[1]!, "200.5000");
  await seedInvoice("66185660-0000-4600-8660-0000000003f3", monthDay(-1), "POSTED", journalIds[2]!, "50.2500");
  await seedInvoice("66185660-0000-4600-8660-0000000004f4", monthDay(-4), "POSTED", journalIds[3]!, "999.0000");
  await seedInvoice("66185660-0000-4600-8660-0000000005f5", currentMonthDay5(), "POSTED", journalIds[4]!, "777.0000");
  await seedInvoice("66185660-0000-4600-8660-0000000006f6", monthDay(-2), "DRAFT", null, "888.0000");
}, 180_000);

afterAll(async () => {
  await su.end();
  await closeDb();
});

describe("PHASE-060 W-185 the sales forecasting plane (T-12) — INV-043", () => {
  let stageNew = "";
  let stageQualified = "";
  let stageProposal = "";
  let stageWon = "";
  let stageLost = "";

  it("C1: THE FIVE-SURFACE TIE — the identical weighted value on board, list, forecast, KPI feed, and report (INV-043's own suite)", async () => {
    const rows = await withTenant(TENANT, async () => {
      const ladder = await pipeline.listStages(false);
      stageNew = ladder[0]!.id;
      stageQualified = ladder[1]!.id;
      stageProposal = ladder[2]!.id;
      stageWon = ladder[5]!.id;
      stageLost = ladder[6]!.id;
      // The mixed fixture: a stage-default row (1000 × 10% = 100) + an
      // override row (400 × 80% = 320 — the override WINS over the stage's
      // 25% default, D-03's resolution rule) + a fractional row
      // (250.50 × 50% = 125.25) + a WON row + a LOST row (NEVER weighted).
      const a = await pipeline.createOpportunity({
        title: "W185 stage-default row",
        titleAr: null,
        stageId: stageNew,
        partnerId: PARTNER,
        ownerUserId: null,
        sourceLeadId: null,
        value: "1000",
        currencyCode: "SAR",
        probabilityOverride: null,
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      });
      const b = await pipeline.createOpportunity({
        title: "W185 override row",
        titleAr: null,
        stageId: stageQualified,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "400",
        currencyCode: "SAR",
        probabilityOverride: 80,
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      });
      const c = await pipeline.createOpportunity({
        title: "W185 fractional row",
        titleAr: null,
        stageId: stageProposal,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "250.5000",
        currencyCode: "SAR",
        probabilityOverride: null,
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      });
      const won = await pipeline.createOpportunity({
        title: "W185 WON row",
        titleAr: null,
        stageId: stageNew,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "5000",
        currencyCode: "SAR",
        probabilityOverride: null,
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      });
      // The AUDITED WON move (never a direct-on-WON create — the D-02
      // move law; the frozen closed_at mirror lands in the SAME write).
      await pipeline.moveOpportunityStage(won.id, stageWon, { reason: undefined, actorId: ACTOR });
      const lost = await pipeline.createOpportunity({
        title: "W185 LOST row",
        titleAr: null,
        stageId: stageNew,
        partnerId: null,
        ownerUserId: null,
        sourceLeadId: null,
        value: "2000",
        currencyCode: "SAR",
        probabilityOverride: null,
        expectedCloseDate: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      });
      await pipeline.moveOpportunityStage(lost.id, stageLost, { reason: "W185 fixture", actorId: ACTOR });

      // (1) THE BOARD — the by-stage weighted rows (the board reads these
      // verbatim; the fold is the summary bar's own derivation).
      const byStage = await pipelineStore.weightedPipelineByStage();
      // (2) THE LIST — the store's flat total.
      const flat = await pipelineStore.weightedPipelineTotal();
      // (3) THE FORECAST SURFACE — the service's current read.
      const current = await forecasts.currentForecast();
      // (4) THE KPI FEED — the governed dataset through the REAL executor.
      const kpiQuery: BuilderQuery = {
        datasetId: "sales_pipeline",
        dimensionIds: [],
        measureIds: ["weighted_value", "opportunity_count"],
        filters: [],
        limit: 1,
      };
      const kpi = await executeDatasetQuery(kpiQuery);
      // (5) THE REPORT — the contract's live derivation + its own tie.
      const year = new Date().getUTCFullYear();
      const report = await reportQueries.snapshotRegister({ yearFrom: year, yearTo: year });

      return { a: a.id, b: b.id, c: c.id, byStage, flat, current, kpi, report };
    });

    const expected = "545.2500"; // 100 + 320 + 125.25 — the WON/LOST excluded
    // THE FIVE-SURFACE ASSERT — the IDENTICAL value at the register's own
    // 4-dp scale (INV-043's letter: «the identical number to the decimal»).
    const fold = rows.byStage.reduce(
      (sum, row) => sum.plus(row.weightedValue),
      new Decimal(0),
    );
    expect(at4(fold.toFixed())).toBe(expected);
    expect(at4(rows.flat.weighted)).toBe(expected);
    expect(at4(rows.current.weighted)).toBe(expected);
    expect(at4(String(rows.kpi.rows[0]?.m_weighted_value ?? "0"))).toBe(expected);
    expect(at4(rows.report.liveWeighted)).toBe(expected);
    // The report's own tie PASSes (the block-on-fail assertion's source).
    expect(rows.report.inv043Tied).toBe(true);
    expect(at4(rows.report.byStageFold)).toBe(expected);
    // The open count agrees across the reads (the weighted register's own
    // row count — three OPEN rows).
    expect(rows.flat.count).toBe(3);
    expect(rows.current.openOpportunityCount).toBe(3);
    expect(rows.kpi.rows[0]?.m_opportunity_count).toBe(3);
    expect(rows.report.openOpportunityCount).toBe(3);
    // The WON/LOST exclusion is IDENTICAL everywhere: no weighted row for
    // the WON/LOST stages on any surface (the closed set is history).
    expect(rows.byStage.find((row) => row.stageId === stageWon)).toBeUndefined();
    expect(rows.byStage.find((row) => row.stageId === stageLost)).toBeUndefined();
    // The by-stage rows themselves: the two stages carrying the three
    // OPEN rows + the override row's stage (the D-03 resolution rule —
    // the override won over the 25% default).
    const qualifiedRow = rows.byStage.find((row) => row.stageId === stageQualified);
    expect(qualifiedRow).toBeDefined();
    expect(at4(qualifiedRow!.weightedValue)).toBe("320.0000");
    expect(qualifiedRow!.opportunityCount).toBe(1);
  });

  it("C2: THE HISTORY BASELINE — the trailing 3 closed months' POSTED invoiced total; the DRAFT, the current month, and the 4-months-back row never count (D-13's settlement)", async () => {
    const window = closedBaselineWindow(new Date());
    const current = await withTenant(TENANT, async () => forecasts.currentForecast());
    // The window bounds — the spec's own clock arithmetic (the same
    // exported helper the service reads).
    expect(current.baselineFrom).toBe(window.from);
    expect(current.baselineTo).toBe(window.to);
    // THE BASELINE VALUE: 100 + 200.5 + 50.25 = 350.7500 — the three
    // in-window POSTED rows only.
    expect(at4(current.baseline)).toBe("350.7500");
    // The per-month cells: the trailing shape (three cells, the right
    // months, POSTED totals only — the DRAFT row never lands).
    expect(current.baselineMonths).toHaveLength(3);
    const cellMonths = current.baselineMonths.map((cell) => cell.month).sort();
    expect(cellMonths).toEqual([...window.months].sort());
    const draftExcluded = current.baselineMonths.every((cell) => at4(cell.netTotal) !== "888.0000");
    expect(draftExcluded).toBe(true);
    const cellsSum = current.baselineMonths.reduce(
      (sum, cell) => sum.plus(cell.netTotal),
      new Decimal(0),
    );
    expect(at4(cellsSum.toFixed())).toBe("350.7500");
  });

  it("C3: THE SNAPSHOT REGISTER — the append-only freeze, the one-row-per-period refusal, the yearly period, the A7, the floors", async () => {
    const year = new Date().getUTCFullYear();
    const month = new Date().getUTCMonth() + 1;
    await withTenant(TENANT, async () => {
      // THE FREEZE: the snapshot carries the derivation verbatim at the
      // register's scale.
      const snapshot = await forecasts.snapshot({
        periodYear: year,
        periodMonth: month,
        note: "W185 monthly snapshot",
        noteAr: "لقطة شهرية",
        actorId: ACTOR,
      });
      expect(at4(snapshot.weightedValue)).toBe("545.2500");
      expect(at4(snapshot.baselineValue)).toBe("350.7500");
      expect(snapshot.opportunityCount).toBe(3);
      expect(snapshot.note).toBe("W185 monthly snapshot");
      // THE ONE-ROW-PER-PERIOD LAW: the duplicate refuses typed — the
      // register is append-only, never mutated (D-13).
      await expect(
        forecasts.snapshot({ periodYear: year, periodMonth: month, note: null, noteAr: null, actorId: ACTOR }),
      ).rejects.toBeInstanceOf(ForecastPeriodAlreadySnapshottedError);
      // The yearly snapshot is its OWN period (NULLS match NULLS).
      const yearly = await forecasts.snapshot({
        periodYear: year,
        periodMonth: null,
        note: "W185 yearly snapshot",
        noteAr: null,
        actorId: ACTOR,
      });
      expect(yearly.periodMonth).toBeNull();
      await expect(
        forecasts.snapshot({ periodYear: year, periodMonth: null, note: null, noteAr: null, actorId: ACTOR }),
      ).rejects.toBeInstanceOf(ForecastPeriodAlreadySnapshottedError);
      // The A7: an unknown id renders the typed not-found.
      await expect(forecasts.findSnapshot("66185660-0000-4600-8660-deadbeef0000")).rejects.toBeInstanceOf(
        ForecastSnapshotNotFoundError,
      );
      // The floors: the year/month bounds (the register's own CHECKs
      // mirrored at the service).
      await expect(
        forecasts.snapshot({ periodYear: 1999, periodMonth: 1, note: null, noteAr: null, actorId: ACTOR }),
      ).rejects.toBeInstanceOf(ForecastInputInvalidError);
      await expect(
        forecasts.snapshot({ periodYear: year, periodMonth: 13, note: null, noteAr: null, actorId: ACTOR }),
      ).rejects.toBeInstanceOf(ForecastInputInvalidError);
      // The list read: newest periods first, the two snapshots present.
      const list = await forecasts.listSnapshots(10);
      expect(list.length).toBeGreaterThanOrEqual(2);
      const readBack = await forecasts.findSnapshot(snapshot.id);
      expect(at4(readBack.weightedValue)).toBe("545.2500");
    });
    // THE AUDIT EVENT: the snapshot act lands on the append-only ledger.
    const events = await su.query<{ action: string }>(
      `SELECT action FROM audit_events
        WHERE tenant_id = $1 AND entity_type = 'sales_forecast'
        ORDER BY at`,
      [TENANT],
    );
    const actions = events.rows.map((row) => row.action);
    expect(actions).toContain("sales.forecast.snapshotted");
  });

  it("C4: THE REPORT REGISTER — the window read + the INV-043 tie PASS (the block-on-fail assertion's own source)", async () => {
    const year = new Date().getUTCFullYear();
    const summary = await withTenant(TENANT, async () =>
      reportQueries.snapshotRegister({ yearFrom: year, yearTo: year }),
    );
    // The register window: the two W185 snapshots (the monthly + the
    // yearly) read verbatim, newest-first.
    expect(summary.rows.length).toBeGreaterThanOrEqual(2);
    const monthly = summary.rows.find((row) => row.periodMonth === new Date().getUTCMonth() + 1);
    expect(monthly).toBeDefined();
    expect(at4(monthly!.weightedValue)).toBe("545.2500");
    expect(at4(monthly!.baselineValue)).toBe("350.7500");
    // The out-of-window year reads nothing (the register's own period
    // axis — never a raw date scan).
    const outOfWindow = await withTenant(TENANT, async () =>
      reportQueries.snapshotRegister({ yearFrom: year + 5, yearTo: year + 5 }),
    );
    expect(outOfWindow.rows).toHaveLength(0);
    // The tie: the live derivation equals the by-stage fold (INV-043's
    // block-on-fail source — the report export gates on it).
    expect(summary.inv043Tied).toBe(true);
  });
});
