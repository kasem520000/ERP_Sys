import { sql } from "drizzle-orm";

import { requireTenantContext } from "../../../../infra/db/tenant-context";
import * as dimensionStore from "../../../accounting/infrastructure/dimension-store";
import * as fxStore from "../../../accounting/infrastructure/fx-revaluation.store";
import * as nettingStore from "../../../accounting/infrastructure/netting.store";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04) · the accounting-depth query
 * surface for the four accounting report contracts
 * (registry/accounting-depth/): `accounting.segment-pnl` (through the
 * SegmentStatementsService — the locator's own entry, zero parallel
 * computation) · `accounting.dimension-analysis` (the dimension engine's
 * own stamping on journal_lines, folded per registered value) ·
 * `accounting.fx-revaluation` (the runs register + the runs' own lines)
 * · `accounting.netting-statement` (the netting register's own
 * applications) — the registry query-service convention (the 052
 * workflow pattern verbatim): read-only over the ambient tenant
 * transaction, composing the accounting module's OWN reads VERBATIM,
 * zero parallel computation.
 */

/** One dimension-analysis row: the stamped lines' own fold per
 * registered value — the line count + the base Σ the DB itself
 * computes (never a JS re-sum over fetched rows). */
export interface DimensionAnalysisRow {
  readonly dimensionCode: string;
  readonly dimensionName: string;
  readonly dimensionNameAr: string;
  readonly slot: string;
  readonly valueCode: string;
  readonly valueName: string;
  readonly lineCount: number;
  readonly baseTotal: string;
}

/** One fx-revaluation line row: the run's own header facts + the
 * line's own figures (balanceBase/rate/revaluedBase/unrealizedBase/
 * hedgeOffsetBase — the engine's own stamps, never recomputed). */
export interface FxRevaluationReportLine {
  readonly runId: string;
  readonly runNo: string;
  readonly runDate: string;
  readonly runStatus: string;
  readonly reversalPeriodId: string | null;
  readonly accountId: string;
  readonly currencyCode: string;
  readonly balanceBase: string;
  readonly rate: string;
  readonly revaluedBase: string;
  readonly unrealizedBase: string;
  readonly unrealizedDirection: string;
  readonly hedgeOffsetBase: string;
}

/** One netting applications row: the document's own header figures +
 * the application's own figures (appliedAmount/appliedBase at the
 * application's own effective rate). */
export interface NettingReportLine {
  readonly docId: string;
  readonly docNo: string;
  readonly entryDate: string;
  readonly docStatus: string;
  readonly currencyCode: string;
  readonly arApplied: string;
  readonly apApplied: string;
  readonly side: "AR" | "AP";
  readonly sourceType: string;
  readonly sourceId: string;
  readonly appliedAmount: string;
  readonly appliedBase: string;
  readonly exchangeRate: string;
  readonly pairKey: string;
}

const HOT_COLUMNS: Readonly<Record<string, string>> = Object.freeze({
  DEPARTMENT: "l.department_id",
  REGION: "l.region_id",
  CHANNEL: "l.channel_id",
  EMPLOYEE: "l.employee_id",
});

/** The ambient tenant transaction (the registry stores' own helper). */
function tenantTx() {
  return requireTenantContext().tx!;
}

/**
 * THE DIMENSION ANALYSIS — the dimension engine's own stamping read:
 * per registered definition, the journal_lines window folded per
 * registered value (HOT slots through the dedicated uuid columns;
 * BAG definitions through the jsonb bag at the definition's own code).
 * The line count + the base Σ are computed INSIDE the SQL — zero
 * parallel computation, never a JS re-sum.
 */
export async function dimensionAnalysis(input: {
  from: string;
  to: string;
}): Promise<DimensionAnalysisRow[]> {
  const definitions = await dimensionStore.listDimensionDefinitions();
  const rows: DimensionAnalysisRow[] = [];
  for (const definition of definitions) {
    const valueName = (code: string): string => {
      const found = definition.values.find((value) => value.code === code);
      return found === undefined ? code.slice(0, 8) : found.name;
    };
    let grouped: { valueCode: string; lineCount: number; baseTotal: string }[] = [];
    if (definition.kind === "HOT") {
      const slotColumn = HOT_COLUMNS[definition.hotSlot ?? ""];
      if (slotColumn !== undefined) {
        const result = await tenantTx().execute(sql`
          SELECT ${sql.raw(slotColumn)}::text AS "valueCode", COUNT(*)::int AS "lineCount",
                 SUM(l.base_amount)::text AS "baseTotal"
          FROM journal_lines l
          JOIN journal_entries e ON e.id = l.journal_entry_id
          WHERE ${sql.raw(slotColumn)} IS NOT NULL
            AND e.entry_date >= ${input.from}::date AND e.entry_date <= ${input.to}::date
          GROUP BY 1 ORDER BY 1
        `);
        grouped = result.rows as unknown as typeof grouped;
      }
    } else {
      // The BAG fold — the jsonb bag at the definition's own code.
      const result = await tenantTx().execute(sql`
        SELECT l.dimensions->>${definition.code} AS "valueCode", COUNT(*)::int AS "lineCount",
               SUM(l.base_amount)::text AS "baseTotal"
        FROM journal_lines l
        JOIN journal_entries e ON e.id = l.journal_entry_id
        WHERE l.dimensions ? ${definition.code}
          AND l.dimensions->>${definition.code} IS NOT NULL AND l.dimensions->>${definition.code} <> ''
          AND e.entry_date >= ${input.from}::date AND e.entry_date <= ${input.to}::date
        GROUP BY 1 ORDER BY 1
      `);
      grouped = result.rows as unknown as typeof grouped;
    }
    for (const group of grouped) {
      rows.push({
        dimensionCode: definition.code,
        dimensionName: definition.code,
        dimensionNameAr: definition.code,
        slot: definition.hotSlot ?? "BAG",
        valueCode: group.valueCode,
        valueName: valueName(group.valueCode),
        lineCount: group.lineCount,
        baseTotal: group.baseTotal,
      });
    }
  }
  return rows;
}

/** THE FX REVALUATION REGISTER — the runs with their own lines (the
 * engine's own stamps: every figure the run's own recorded line). */
export async function fxRevaluationLines(): Promise<FxRevaluationReportLine[]> {
  const runs = await fxStore.listRuns();
  const rows: FxRevaluationReportLine[] = [];
  for (const run of runs) {
    const lines = await fxStore.listRunLines(run.id);
    for (const line of lines) {
      rows.push({
        runId: run.id,
        runNo: run.runNo,
        runDate: run.runDate,
        runStatus: run.status,
        reversalPeriodId: run.reversalPeriodId,
        accountId: line.accountId,
        currencyCode: line.currencyCode,
        balanceBase: line.balanceBase,
        rate: line.rate,
        revaluedBase: line.revaluedBase,
        unrealizedBase: line.unrealizedBase,
        unrealizedDirection: line.unrealizedDirection,
        hedgeOffsetBase: line.hedgeOffsetBase,
      });
    }
  }
  return rows;
}

/** THE NETTING STATEMENT — the register's own documents with their own
 * applications (the G-69 header figures + every application's own
 * figures at its own effective rate). */
export async function nettingStatement(filter: {
  partnerId?: string;
  status?: string;
}): Promise<NettingReportLine[]> {
  const documents = await nettingStore.listNettingDocuments(filter);
  const rows: NettingReportLine[] = [];
  for (const document of documents) {
    const applications = await nettingStore.listApplications(document.id);
    for (const application of applications) {
      rows.push({
        docId: document.id,
        docNo: document.docNo,
        entryDate: document.entryDate,
        docStatus: document.status,
        currencyCode: document.currencyCode,
        arApplied: document.arApplied,
        apApplied: document.apApplied,
        side: application.side,
        sourceType: application.sourceType,
        sourceId: application.sourceId,
        appliedAmount: application.appliedAmount,
        appliedBase: application.appliedBase,
        exchangeRate: application.exchangeRate,
        pairKey: application.pairKey,
      });
    }
  }
  return rows;
}
