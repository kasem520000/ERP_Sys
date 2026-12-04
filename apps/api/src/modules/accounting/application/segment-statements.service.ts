import { Injectable } from "@nestjs/common";

import { subExact } from "./decimal-strings";
import { StatementQueries, type IncomeStatementResult } from "./statement-queries";
import type { BookClause, SegmentClause } from "../infrastructure/journal.store";
import {
  SegmentDimensionInactiveError,
  SegmentDimensionUnknownError,
  SegmentValueUnknownError,
} from "../domain/accounting-errors";
import * as dimensionStore from "../infrastructure/dimension-store";

/**
 * PHASE-053 (W-55 — T-06, A-06/D-16, PP-05) — THE SEGMENT STATEMENTS
 * SERVICE: the per-branch statement reads over the dimension engine's own
 * windows (the 0132 stamps' slice), the segment report picker, and the
 * one-click period-vs-period comparison.
 *
 * THE COMPOSITION LAW (red line §6.3 — the engine's own reads): every
 * figure is the EXISTING StatementQueries machinery's own output — this
 * service resolves the filter, computes the fiscal-year start, and folds
 * the two windows' variance; it NEVER re-implements an aggregation (zero
 * parallel computation — the acceptance #5 letter: "render from the
 * dimension engine's own reads").
 *
 * THE SLICE SEMANTICS (declared): a segment statement carries ONLY the
 * lines stamped with that segment's value; lines unstamped with the
 * dimension belong to NO segment. The tie-out's law — the consolidated
 * totals equal the Σ of the segment sets — holds over the STAMPED book
 * (the fixture discipline INV-038 makes per-account enforceable); an
 * unstamped line shows in the consolidated and in no segment.
 *
 * THE PICKER (the statements' filter surface): the ACTIVE definitions
 * with their registered values; the EMPLOYEE slot's values ride the
 * employees registry (valueSource EMPLOYEES_REGISTRY — the 0132
 * construction; the surface binds the employee picker, W-63's concern).
 *
 * THE COMPARE (PP-05): one call — the current window + the prior window
 * + the per-line and per-total variance (current − prior, exact decimal
 * strings) — over the same slice (segment optional).
 */

export interface SegmentPickerValue {
  readonly code: string;
  readonly name: string;
  readonly nameAr?: string;
}

export interface SegmentPickerDefinition {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string;
  readonly kind: "HOT" | "BAG";
  readonly hotSlot: string | null;
  /** REGISTER — the definition's own values list; EMPLOYEES_REGISTRY —
   * the employees table is the value source (values stays empty). */
  readonly valueSource: "REGISTER" | "EMPLOYEES_REGISTRY";
  readonly values: readonly SegmentPickerValue[];
}

export interface SegmentPickerResult {
  readonly definitions: readonly SegmentPickerDefinition[];
}

export interface SegmentStatementInput {
  readonly fromDate: string;
  readonly toDate: string;
  readonly asOf?: string | null;
  /** The dimension definition's code (absent = the consolidated book). */
  readonly dimensionCode?: string;
  /** The registered value (absent with dimensionCode = consolidated). */
  readonly valueId?: string;
  /** PHASE-053 (W-58 — item 17/R-02/D-14, the ruling (د)): the dual-book
   * clause — absent = IFRS, the DEFAULT base (the NULL tag IS the IFRS
   * pillar); 'ZAKAT' = the base + the book's tenant-authored
   * reconciling entries (the SAME statement machinery, never a parallel
   * ledger). */
  readonly book?: "IFRS" | "ZAKAT";
}

export interface VarianceValue {
  readonly current: string;
  readonly prior: string;
  /** current − prior (exact decimal strings, ADR-0009). */
  readonly delta: string;
}

export interface LineVariance {
  readonly accountId: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string;
  readonly purposeKeys: readonly string[];
  readonly current: string;
  readonly prior: string;
  readonly delta: string;
}

export interface PeriodComparisonResult {
  readonly current: IncomeStatementResult;
  readonly prior: IncomeStatementResult;
  readonly variance: {
    readonly totals: {
      readonly grossRevenue: VarianceValue;
      readonly contraTotal: VarianceValue;
      readonly netRevenue: VarianceValue;
      readonly cogsTotal: VarianceValue;
      readonly grossProfit: VarianceValue;
      readonly expenseTotal: VarianceValue;
      readonly netIncome: VarianceValue;
    };
    readonly revenue: readonly LineVariance[];
    readonly cogs: readonly LineVariance[];
    readonly expenses: readonly LineVariance[];
  };
}

/**
 * PHASE-054 (W-72 — T-08, dated 2026-12-03): the segment-filter resolution
 * EXPORTED for the tax statements' TP extract read — the SAME fail-closed
 * resolution law (the definition code against the 0132 register + the value
 * against its source), never a parallel re-implementation. The class's own
 * private resolution delegates here (zero behavior change — the 053 specs
 * stay byte-identical).
 */
export async function resolveSegmentClause(input: {
  readonly dimensionCode?: string;
  readonly valueId?: string;
}): Promise<SegmentClause | undefined> {
  const hasCode = input.dimensionCode !== undefined && input.dimensionCode !== "";
  const hasValue = input.valueId !== undefined && input.valueId !== "";
  if (!hasCode && !hasValue) {
    return undefined; // the consolidated book
  }
  if (hasCode !== hasValue) {
    throw new SegmentValueUnknownError({
      dimensionCode: input.dimensionCode ?? "<missing>",
      valueId: input.valueId ?? "<missing>",
    });
  }
  const definitions = await dimensionStore.listDimensionDefinitions();
  const definition = definitions.find((row) => row.code === input.dimensionCode);
  if (definition === undefined) {
    throw new SegmentDimensionUnknownError(input.dimensionCode!);
  }
  if (definition.status !== "ACTIVE") {
    throw new SegmentDimensionInactiveError(definition.code);
  }
  if (definition.kind === "HOT") {
    const hotColumn = definition.hotSlot ?? "DEPARTMENT";
    if (hotColumn === "EMPLOYEE") {
      const employee = await dimensionStore.findEmployeeStamp(input.valueId!);
      if (employee === undefined || employee.status !== "ACTIVE") {
        throw new SegmentValueUnknownError({
          dimensionCode: definition.code,
          valueId: input.valueId!,
        });
      }
    } else if (
      !definition.values.some((value) => value.code === input.valueId)
    ) {
      throw new SegmentValueUnknownError({
        dimensionCode: definition.code,
        valueId: input.valueId!,
      });
    }
    return {
      kind: "HOT",
      code: definition.code,
      hotColumn,
      valueId: input.valueId!,
    };
  }
  if (!definition.values.some((value) => value.code === input.valueId)) {
    throw new SegmentValueUnknownError({
      dimensionCode: definition.code,
      valueId: input.valueId!,
    });
  }
  return { kind: "BAG", code: definition.code, hotColumn: null, valueId: input.valueId! };
}

@Injectable()
export class SegmentStatementsService {
  /** The ONE statement machinery (the reporting locator's own
   * construction precedent — stateless, zero injected dependencies). */
  private readonly statements = new StatementQueries();

  // ---------------------------------------------------------------------------
  // THE PICKER (the statements' filter surface)
  // ---------------------------------------------------------------------------

  /** The segment report picker: the ACTIVE dimension definitions with
   * their registered values (INACTIVE definitions cannot slice — the
   * audited-configuration lifecycle's own law; a deactivated dimension
   * stays readable through the definitions register's own surface). */
  async picker(): Promise<SegmentPickerResult> {
    const definitions = await dimensionStore.listActiveDimensionOptions();
    return {
      definitions: definitions.map((definition) => ({
        id: definition.id,
        code: definition.code,
        name: definition.name,
        nameAr: definition.nameAr,
        kind: definition.kind,
        hotSlot: definition.hotSlot,
        valueSource:
          definition.kind === "HOT" && definition.hotSlot === "EMPLOYEE"
            ? "EMPLOYEES_REGISTRY"
            : "REGISTER",
        values: definition.values,
      })),
    };
  }

  // ---------------------------------------------------------------------------
  // THE SEGMENT STATEMENTS (the dimension engine's own windows)
  // ---------------------------------------------------------------------------

  /** The segment (or consolidated) income statement — the per-branch P&L
   * (A-06): the fiscal-year start computed from the window's own end
   * (the calendar-year MVP law the reporting contracts share). */
  async incomeStatement(input: SegmentStatementInput) {
    const segment = await this.resolveSegment(input);
    return this.statements.incomeStatement({
      fromDate: input.fromDate,
      toDate: input.toDate,
      asOf: input.asOf ?? null,
      fiscalYearStart: this.statements.fiscalYearStartOf(input.toDate),
      segment,
      ...(input.book !== undefined
        ? { book: { kind: input.book } satisfies BookClause }
        : {}),
    });
  }

  /** The segment (or consolidated) indirect-method cash-flow statement
   * (A-07): the SAME §5 machinery over the dimension slice — net income
   * ± working-capital deltas ± the identified adjustments, tied to the
   * segment's own cash Δ (INV-019). */
  async cashFlow(input: SegmentStatementInput) {
    const segment = await this.resolveSegment(input);
    return this.statements.cashFlow({
      fromDate: input.fromDate,
      toDate: input.toDate,
      asOf: input.asOf ?? null,
      fiscalYearStart: this.statements.fiscalYearStartOf(input.toDate),
      segment,
      ...(input.book !== undefined
        ? { book: { kind: input.book } satisfies BookClause }
        : {}),
    });
  }

  // ---------------------------------------------------------------------------
  // THE ONE-CLICK PERIOD-VS-PERIOD COMPARISON (PP-05)
  // ---------------------------------------------------------------------------

  /** PP-05: ONE call — the current window's P&L, the prior window's
   * P&L, and the variance (per line + per total, current − prior) over
   * the SAME optional segment slice. Both windows' YTD columns are their
   * OWN fiscal years' (the calendar-year MVP law). */
  async periodComparison(input: {
    readonly current: { readonly fromDate: string; readonly toDate: string };
    readonly prior: { readonly fromDate: string; readonly toDate: string };
    readonly asOf?: string | null;
    readonly dimensionCode?: string;
    /** PHASE-053 (W-58): the dual-book clause — both windows slice to
     * the SAME book (the comparison never crosses bases). */
    readonly book?: "IFRS" | "ZAKAT";
    readonly valueId?: string;
  }): Promise<PeriodComparisonResult> {
    const segment = await this.resolveSegment(input);
    const current = await this.statements.incomeStatement({
      fromDate: input.current.fromDate,
      toDate: input.current.toDate,
      asOf: input.asOf ?? null,
      fiscalYearStart: this.statements.fiscalYearStartOf(input.current.toDate),
      segment,
      ...(input.book !== undefined
        ? { book: { kind: input.book } satisfies BookClause }
        : {}),
    });
    const prior = await this.statements.incomeStatement({
      fromDate: input.prior.fromDate,
      toDate: input.prior.toDate,
      asOf: input.asOf ?? null,
      fiscalYearStart: this.statements.fiscalYearStartOf(input.prior.toDate),
      segment,
      ...(input.book !== undefined
        ? { book: { kind: input.book } satisfies BookClause }
        : {}),
    });
    return {
      current,
      prior,
      variance: {
        totals: {
          grossRevenue: varianceOf(current.totals.grossRevenue, prior.totals.grossRevenue),
          contraTotal: varianceOf(current.totals.contraTotal, prior.totals.contraTotal),
          netRevenue: varianceOf(current.totals.netRevenue, prior.totals.netRevenue),
          cogsTotal: varianceOf(current.totals.cogsTotal, prior.totals.cogsTotal),
          grossProfit: varianceOf(current.totals.grossProfit, prior.totals.grossProfit),
          expenseTotal: varianceOf(current.totals.expenseTotal, prior.totals.expenseTotal),
          netIncome: varianceOf(current.totals.netIncome, prior.totals.netIncome),
        },
        revenue: lineVariances(current.revenue, prior.revenue),
        cogs: lineVariances(current.cogs, prior.cogs),
        expenses: lineVariances(current.expenses, prior.expenses),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // THE RESOLUTION (the filter's own typed law)
  // ---------------------------------------------------------------------------

  /**
   * The typed resolution: the definition code against the 0132 register +
   * the value against its source (the definition's values list, or the
   * employees registry on the EMPLOYEE slot — the posting engine's own
   * existence+ACTIVE check mirrored). Fail-closed on every miss — NEVER
   * a silent consolidated fallback (a filter the register cannot resolve
   * is a wrong-answer-with-200-face if it falls back; it refuses instead).
   * Absent BOTH code and value → undefined (the consolidated book).
   *
   * PHASE-054 (W-72 — T-08): the law's body now lives in the exported
   * `resolveSegmentClause` (the tax statements' TP extract reads through
   * the SAME law) — this private member delegates to it (zero behavior
   * change, zero duplication).
   */
  private resolveSegment(input: {
    readonly dimensionCode?: string;
    readonly valueId?: string;
  }): Promise<SegmentClause | undefined> {
    return resolveSegmentClause(input);
  }
}

// ---------------------------------------------------------------------------
// The variance folds (exact decimal strings — ADR-0009)
// ---------------------------------------------------------------------------

function varianceOf(current: string, prior: string): VarianceValue {
  return { current, prior, delta: subExact(current, prior) };
}

interface StatementLineShape {
  readonly accountId: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string;
  readonly purposeKeys: readonly string[];
  readonly presented: string;
}

function lineVariances<T extends StatementLineShape>(
  current: readonly T[],
  prior: readonly T[],
): LineVariance[] {
  const priorByAccount = new Map(prior.map((line) => [line.accountId, line]));
  const rows: LineVariance[] = [];
  const seen = new Set<string>();
  for (const line of current) {
    seen.add(line.accountId);
    const priorLine = priorByAccount.get(line.accountId);
    const priorPresented = priorLine?.presented ?? "0.0000";
    rows.push({
      accountId: line.accountId,
      code: line.code,
      name: line.name,
      nameAr: line.nameAr,
      purposeKeys: line.purposeKeys,
      current: line.presented,
      prior: priorPresented,
      delta: subExact(line.presented, priorPresented),
    });
  }
  for (const line of prior) {
    if (seen.has(line.accountId)) continue;
    rows.push({
      accountId: line.accountId,
      code: line.code,
      name: line.name,
      nameAr: line.nameAr,
      purposeKeys: line.purposeKeys,
      current: "0.0000",
      prior: line.presented,
      delta: subExact("0.0000", line.presented),
    });
  }
  return rows;
}
