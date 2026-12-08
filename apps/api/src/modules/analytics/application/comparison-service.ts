/**
 * PHASE-057 (W-125 — T-10, CR-27; D-13/D-14 of the master plan): the
 * comparison surface's service — the side-by-side re-runs + the variance
 * table + the snapshot-annotations.
 *
 * THE LAWS:
 *
 * 1. THE RE-RUN LAW (the DATA-SLOT law): BOTH sides run through the SAME
 *    `BuilderService.runDefinition` the builder board rides — every side
 *    writes its own run ledger row (report_key = builder:{id}) + the
 *    whitelisted assembly + the OA-06 budget. The comparison NEVER
 *    re-implements execution, never a parallel path.
 * 2. THE HONEST VARIANCE (acceptance #8 + PP-25): the side values render
 *    VERBATIM (the wire's numeric strings); the absolute + percentage
 *    variances are computed DECIMAL-SAFE through domain-core's Decimal
 *    (the ADR-0009 law — NO binary floating point). A measure value
 *    missing on a side, or a zero baseline, renders the honest null —
 *    NEVER a fabricated zero or a divide-by-zero percentage.
 * 3. THE CROSS-COMPANY ARM (R-14/PP-24 — the honest read): the compared
 *    axes are SAME-TENANT — periods (the same report re-run over two
 *    parameter sets) or companies/branches (branches with legal-entity
 *    fields) WITHIN the tenant. Cross-tenant comparison is NEVER offered
 *    (the RLS law — every run rides the session's own tenant floor);
 *    the consolidation path stays untouched.
 * 4. THE ANNOTATIONS (PP-23): the notes pin to the report's snapshots —
 *    the 0176 annotations jsonb on the definition, each entry typed
 *    {id, side, rowKey, note, createdAt, createdBy}. The pinning rides
 *    the STORE's own updateDefinition seam (the version bump + the
 *    tenant scoping); the entries are append/remove — never a silent
 *    overwrite of foreign entries.
 */

import { Decimal, DomainError, generateUuidV7 } from "@erp/domain-core";
import { z } from "zod";

import type { BuilderRunResult, BuilderService } from "./builder-service";
import type { DatasetQueryResult } from "./dataset-executor";
import * as store from "../infrastructure/analytics.store";

/** The structured side overrides — the SAME shape runDefinition rides
 * (the raw-SQL ban holds at every seam; there is no field that accepts
 * SQL text on the comparison surface). */
export const comparisonSideSchema = z
  .object({
    /** The side's own name — the period label, the branch name, or the
     * WHAT-IF scenario's name (D-14: "a named parameter override set"). */
    label: z.string().min(1).max(120),
    filters: z
      .array(
        z.object({
          filterId: z.string().min(1).max(64),
          operator: z.enum([
            "eq",
            "neq",
            "in",
            "gt",
            "gte",
            "lt",
            "lte",
            "between",
            "is_null",
            "not_null",
          ]),
          values: z
            .array(z.union([z.string().max(254), z.number(), z.boolean(), z.null()]))
            .max(100),
        }),
      )
      .max(24)
      .optional(),
    limit: z.number().int().min(1).max(10000).optional(),
  })
  .strict();

export const runComparisonSchema = z
  .object({
    definitionId: z.string().uuid(),
    baseline: comparisonSideSchema,
    alternate: comparisonSideSchema,
  })
  .strict();

/** The annotation wire (PP-23) — pinned to a comparison side + row. */
export const pinAnnotationSchema = z
  .object({
    side: z.enum(["BASELINE", "ALTERNATE"]),
    rowKey: z.string().min(1).max(254),
    note: z.string().min(1).max(2000),
  })
  .strict();

/** The typed annotation row (the 0176 annotations jsonb's own entry). */
export const comparisonAnnotationSchema = z
  .object({
    id: z.string().uuid(),
    side: z.enum(["BASELINE", "ALTERNATE"]),
    rowKey: z.string().min(1).max(254),
    note: z.string().min(1).max(2000),
    createdAt: z.string().min(1),
    createdBy: z.string().uuid().nullable(),
  })
  .strict();

export type ComparisonAnnotation = z.infer<typeof comparisonAnnotationSchema>;

/** The annotations array's own cap — the 0176 update seam's own floor
 * (updateDefinitionSchema's max(200)) honored at the pinning seam. */
export const MAX_COMPARISON_ANNOTATIONS = 200;

export class AnnotationLimitError extends DomainError {
  constructor(limit: number) {
    super(
      "analytics/annotation-limit",
      `The definition's annotation register is full (${limit} entries — the 0176 annotations array's own cap).`,
      { limit },
    );
  }
}

export class AnnotationNotFoundError extends DomainError {
  constructor(annotationId: string) {
    super(
      "analytics/annotation-not-found",
      `The annotation ${annotationId} does not exist on the definition.`,
      { annotationId },
    );
  }
}

/** One variance cell — the sides' own values verbatim + the two
 * DECIMAL-SAFE variances (the honest nulls, never fabricated zeros). */
export interface ComparisonVarianceCell {
  readonly baselineValue: string | number | boolean | null;
  readonly alternateValue: string | number | boolean | null;
  readonly absVariance: string | null;
  readonly pctVariance: string | null;
}

export interface ComparisonVarianceRow {
  readonly rowKey: string;
  readonly cells: Readonly<Record<string, ComparisonVarianceCell>>;
}

export interface ComparisonSideResult {
  readonly label: string;
  readonly runId: string;
  readonly status: string;
  readonly result: DatasetQueryResult;
}

export interface ComparisonRunResult {
  readonly definitionId: string;
  readonly dimensionIds: readonly string[];
  readonly measureIds: readonly string[];
  readonly baseline: ComparisonSideResult;
  readonly alternate: ComparisonSideResult;
  readonly variance: readonly ComparisonVarianceRow[];
}

/**
 * THE HONEST VARIANCE (PP-25): absolute = alternate − baseline;
 * percentage = absolute ÷ |baseline| × 100 — DECIMAL-SAFE through
 * domain-core's Decimal (the ADR-0009 law). A missing side value or a
 * ZERO baseline renders the honest null — never a fabricated zero, never
 * a divide-by-zero percentage. Exported for the unit laws (the pure-math
 * seam, the W-124 forecast precedent).
 */
export function computeVariance(
  baselineValue: string | number | boolean | null,
  alternateValue: string | number | boolean | null,
): Pick<ComparisonVarianceCell, "absVariance" | "pctVariance"> {
  if (
    baselineValue === null ||
    alternateValue === null ||
    typeof baselineValue === "boolean" ||
    typeof alternateValue === "boolean"
  ) {
    return { absVariance: null, pctVariance: null };
  }
  try {
    const baseline = new Decimal(String(baselineValue));
    const alternate = new Decimal(String(alternateValue));
    const absolute = alternate.minus(baseline);
    const percentage = baseline.isZero()
      ? null
      : absolute.dividedBy(baseline.abs()).times(100);
    return {
      // The four-decimal wire scale (the kpi_snapshots numeric(20,4)
      // convention — display-honest, never a floating-point artifact).
      absVariance: absolute.toFixed(4),
      pctVariance: percentage === null ? null : percentage.toFixed(4),
    };
  } catch {
    // A non-numeric wire value (a text measure, a malformed string) —
    // the variance is honestly null, the sides still render verbatim.
    return { absVariance: null, pctVariance: null };
  }
}

/** The row's dimension-tuple key — the SAME keying both sides' rows and
 * the annotations pin against (the d_ wire aliases, joined in the
 * definition's own dimension order — stable across the two re-runs). */
function rowKeyOf(
  dimensionIds: readonly string[],
  row: Record<string, string | number | boolean | null>,
): string {
  return dimensionIds
    .map((id) => String(row[`d_${id}`] ?? ""))
    .join("|");
}

export class ComparisonService {
  constructor(private readonly builder: BuilderService) {}

  /**
   * THE SIDE-BY-SIDE RE-RUN (the DATA-SLOT law): the SAME definition run
   * twice — the baseline and the alternate parameter sets (two periods,
   * two same-tenant companies/branches, or a named WHAT-IF scenario —
   * every override rides the SAME structured filter shape). Both runs
   * write their own run ledger rows through the SAME runDefinition the
   * builder board rides.
   */
  async compareSides(input: {
    definitionId: string;
    baseline: z.infer<typeof comparisonSideSchema>;
    alternate: z.infer<typeof comparisonSideSchema>;
    requestedBy: string | null;
  }): Promise<ComparisonRunResult> {
    // The definition read rides the builder's own typed not-found (the
    // closed-catalog law — the picks' dimension/measure ids follow the
    // definition, never the caller's request).
    const definition = await this.builder.getDefinition(input.definitionId);
    const dimensionIds = Array.isArray(definition.picks.dimensionIds)
      ? (definition.picks.dimensionIds as readonly string[])
      : [];
    const measureIds = Array.isArray(definition.picks.measureIds)
      ? (definition.picks.measureIds as readonly string[])
      : [];

    // The two re-runs ride the ambient tenant transaction SEQUENTIALLY
    // (the store's own law — the runs' order is the ledger's own order:
    // the baseline row first, the alternate row after).
    const baseline = await this.builder.runDefinition(input.definitionId, {
      filters: input.baseline.filters,
      limit: input.baseline.limit,
      requestedBy: input.requestedBy,
    });
    const alternate = await this.builder.runDefinition(input.definitionId, {
      filters: input.alternate.filters,
      limit: input.alternate.limit,
      requestedBy: input.requestedBy,
    });

    return {
      definitionId: input.definitionId,
      dimensionIds,
      measureIds,
      baseline: {
        label: input.baseline.label,
        runId: baseline.runId,
        status: baseline.status,
        result: baseline.result,
      },
      alternate: {
        label: input.alternate.label,
        runId: alternate.runId,
        status: alternate.status,
        result: alternate.result,
      },
      variance: this.varianceTable(dimensionIds, measureIds, baseline, alternate),
    };
  }

  /** The variance join — the UNION of both sides' dimension tuples; each
   * measure cell carries the sides' own verbatim values + the two
   * decimal-safe variances (the honest nulls on missing/zero). */
  private varianceTable(
    dimensionIds: readonly string[],
    measureIds: readonly string[],
    baseline: BuilderRunResult,
    alternate: BuilderRunResult,
  ): ComparisonVarianceRow[] {
    const baselineRows = new Map<
      string,
      Record<string, string | number | boolean | null>
    >();
    for (const row of baseline.result.rows) {
      baselineRows.set(rowKeyOf(dimensionIds, row), row);
    }
    const alternateRows = new Map<
      string,
      Record<string, string | number | boolean | null>
    >();
    for (const row of alternate.result.rows) {
      alternateRows.set(rowKeyOf(dimensionIds, row), row);
    }
    const keys = new Set([...baselineRows.keys(), ...alternateRows.keys()]);
    const rows: ComparisonVarianceRow[] = [];
    for (const key of keys) {
      const left = baselineRows.get(key);
      const right = alternateRows.get(key);
      const cells: Record<string, ComparisonVarianceCell> = {};
      for (const measureId of measureIds) {
        const baselineValue = left?.[`m_${measureId}`] ?? null;
        const alternateValue = right?.[`m_${measureId}`] ?? null;
        cells[measureId] = {
          baselineValue,
          alternateValue,
          ...computeVariance(baselineValue, alternateValue),
        };
      }
      rows.push({ rowKey: key, cells });
    }
    return rows;
  }

  /** The pinned annotations on the definition (PP-23) — only the typed
   * comparison entries are listed (each entry defensively parsed; a
   * foreign/unparseable entry never breaks the read). */
  async listAnnotations(definitionId: string): Promise<ComparisonAnnotation[]> {
    const definition = await this.builder.getDefinition(definitionId);
    const annotations: ComparisonAnnotation[] = [];
    for (const entry of definition.annotations) {
      const parsed = comparisonAnnotationSchema.safeParse(entry);
      if (parsed.success) {
        annotations.push(parsed.data);
      }
    }
    return annotations;
  }

  /** Pin an annotation to a comparison side's row (the append rides the
   * STORE's own updateDefinition seam — the version bump + the tenant
   * scoping; the foreign entries are carried verbatim). */
  async pinAnnotation(input: {
    definitionId: string;
    side: "BASELINE" | "ALTERNATE";
    rowKey: string;
    note: string;
    actorId: string | null;
  }): Promise<ComparisonAnnotation> {
    const definition = await this.builder.getDefinition(input.definitionId);
    const existing = await this.listAnnotations(input.definitionId);
    if (existing.length >= MAX_COMPARISON_ANNOTATIONS) {
      throw new AnnotationLimitError(MAX_COMPARISON_ANNOTATIONS);
    }
    const annotation: ComparisonAnnotation = {
      id: generateUuidV7(),
      side: input.side,
      rowKey: input.rowKey,
      note: input.note,
      createdAt: new Date().toISOString(),
      createdBy: input.actorId,
    };
    // The definition's own annotations array — the typed entry APPENDED
    // after the carried foreign entries (never a silent overwrite).
    const next = [...definition.annotations, annotation as unknown];
    const updated = await store.updateDefinition(input.definitionId, {
      annotations: next,
      actorId: input.actorId,
    });
    if (updated === undefined) {
      throw new AnnotationNotFoundError(annotation.id);
    }
    return annotation;
  }

  /** Remove a pinned annotation (the typed entry filtered out; the
   * foreign entries carried verbatim — never a silent overwrite). */
  async removeAnnotation(
    definitionId: string,
    annotationId: string,
  ): Promise<ComparisonAnnotation> {
    const definition = await this.builder.getDefinition(definitionId);
    const existing = await this.listAnnotations(definitionId);
    const target = existing.find((entry) => entry.id === annotationId);
    if (target === undefined) {
      throw new AnnotationNotFoundError(annotationId);
    }
    const next = definition.annotations.filter(
      (entry) =>
        !(
          typeof entry === "object" &&
          entry !== null &&
          "id" in entry &&
          (entry as { id?: unknown }).id === annotationId
        ),
    );
    const updated = await store.updateDefinition(definitionId, {
      annotations: next,
      actorId: null,
    });
    if (updated === undefined) {
      throw new AnnotationNotFoundError(annotationId);
    }
    return target;
  }
}
