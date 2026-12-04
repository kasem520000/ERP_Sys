import { Injectable } from "@nestjs/common";
import { sql, type SQL } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";
import {
  bookPredicate,
  segmentPredicate,
  type BookClause,
} from "../../accounting/infrastructure/journal.store";
import { resolveSegmentClause } from "../../accounting/application/segment-statements.service";
import { TaxStatementInvalidError, TpBandsInvalidError } from "../domain/tax-errors";

/**
 * PHASE-054 (W-72 — T-08, dated 2026-12-03; X-10/X-13, D-10) — THE
 * MULTI-YEAR TAX STATEMENTS + THE TRANSFER-PRICING DISCLOSURE EXTRACTS:
 * the query surface the phase's two report contracts read at W-80
 * (`tax.multi-year-statement` · `tax.transfer-pricing-extract`) — the
 * engines' OWN reads, the DATA-SLOT law, zero client-side recomputation.
 *
 * THE COMPOSITION LAW (red line §6.3, the 053 segment precedent verbatim):
 * every figure is the RECORDED figure of the phase's own registers — the
 * POSTED CIT provision runs (the G-71 posted amounts), the FILED/ARCHIVED
 * declarations (INV-039's effective book — the pre-filed drafts are the
 * filing workflow's own register, never the position statement's), the
 * issued WHT certificates (G-72's own deducted figures) — folded per
 * fiscal year INSIDE the SQL. This service NEVER recomputes a base, a
 * rate, or a provision (the registers carry the recorded facts; the
 * statement folds them comparatively across years).
 *
 * THE MULTI-YEAR POSITION (X-10): rows per (fiscal year, jurisdiction,
 * kind, source) — the comparative fold over the years the window selects.
 * THE YEAR-SELECTOR LAW (declared): the [fromDate, toDate] window SELECTS
 * the years (a year row appears when its own [start_date, end_date]
 * overlaps the window); each row's figures are the YEAR'S OWN FULL
 * recorded figures (never a clipped partial — a comparative statement
 * compares whole years; the window narrows the year set, not the facts).
 *
 * THE TP EXTRACT (X-13 — data extracts only, never TP documentation
 * authoring): the per-counterparty fold over the partner-stamped
 * journal lines, grouped by the entry's OWN fiscal year, sliced by the
 * 053 dimension filters riding the EXISTING segment book picker law
 * (the SAME `segmentPredicate`/`bookPredicate` fragments the journal
 * store's own reads interpolate — D-10's letter, never a parallel
 * predicate implementation) and banded by the TENANT-ENTERED value
 * ladder (D-05's own law: zero shipped thresholds — an absent ladder
 * means the single ALL band, never an invented one). The related-party
 * scoping is the TENANT'S OWN partner list at run time (PHASE-066's
 * typed relation graph is the future landing — noted, not pre-built);
 * absent a list the extract is the general per-counterparty fold.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("tax statements access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One comparative position row: the RECORDED figure family per
 * (year, jurisdiction, kind, source) — every amount the register's own
 * recorded string, folded per year inside the SQL. */
export interface TaxPositionRow {
  /** The fiscal year's own name (the fiscal machinery's own label). */
  readonly yearName: string;
  readonly yearStart: string;
  readonly yearEnd: string;
  readonly jurisdiction: string;
  readonly taxKind: "CIT" | "ZAKAT" | "WHT" | "EXCISE" | "STAMP";
  /** The recorded face: RUNS (the POSTED CIT provision runs) ·
   * DECLARATIONS (the filed book) · CERTIFICATES (the issued WHT
   * certificates — the WHT family's own deducted face). */
  readonly source: "RUNS" | "DECLARATIONS" | "CERTIFICATES";
  readonly recordCount: number;
  /** Σ computed_base (RUNS) · Σ base_amount (DECLARATIONS) · null
   * (CERTIFICATES — the certificates carry the deducted tax, never a base). */
  readonly baseAmount: string | null;
  /** Σ adjustments_amount (DECLARATIONS only; null elsewhere). */
  readonly adjustmentsAmount: string | null;
  /** Σ provision_amount (RUNS) · Σ final_base_amount (DECLARATIONS) ·
   * Σ amount_deducted (CERTIFICATES) — the family's own effective figure. */
  readonly finalAmount: string;
}

/** The per-year fold across jurisdictions (the SQL's own totals — the
 * same WHERE, grouped by the year alone; never a JS-side sum) — sorted
 * per (year, kind, source) exactly like the rows (the comparative
 * presentation's own order). */
export interface TaxPositionYearTotal {
  readonly yearName: string;
  readonly yearStart: string;
  readonly taxKind: TaxPositionRow["taxKind"];
  readonly source: TaxPositionRow["source"];
  readonly recordCount: number;
  readonly baseAmount: string | null;
  readonly adjustmentsAmount: string | null;
  readonly finalAmount: string;
}

export interface MultiYearPositionResult {
  readonly rows: readonly TaxPositionRow[];
  readonly yearTotals: readonly TaxPositionYearTotal[];
}

/** One TP extract row: the per-counterparty fold banded by the
 * tenant's own ladder — grouped per (partner, fiscal year, band). */
export interface TransferPricingRow {
  readonly partnerId: string;
  readonly partnerCode: string;
  readonly partnerName: string;
  /** The entry's OWN fiscal year (the posting engine's period). */
  readonly yearName: string;
  readonly yearStart: string;
  /** The tenant ladder's own band label (B1..B5; ALL when no ladder). */
  readonly band: string;
  readonly lineCount: number;
  readonly debitTotal: string;
  readonly creditTotal: string;
}

/** The per-partner-year fold across bands (the SQL's own totals). */
export interface TransferPricingPartnerYearTotal {
  readonly partnerId: string;
  readonly partnerCode: string;
  readonly partnerName: string;
  readonly yearName: string;
  readonly lineCount: number;
  readonly debitTotal: string;
  readonly creditTotal: string;
}

export interface TransferPricingExtractResult {
  readonly rows: readonly TransferPricingRow[];
  readonly partnerYearTotals: readonly TransferPricingPartnerYearTotal[];
  /** The applied ladder's own shape (empty when no ladder was given —
   * the single ALL band; never an invented threshold). */
  readonly bandThresholds: readonly string[];
}

@Injectable()
export class TaxStatementsService {
  // ---------------------------------------------------------------------------
  // THE MULTI-YEAR TAX POSITION (X-10 — the comparative fold)
  // ---------------------------------------------------------------------------

  async multiYearPosition(input: {
    fromDate: string;
    toDate: string;
    jurisdiction?: string;
  }): Promise<MultiYearPositionResult> {
    const window = requireValidWindow(input);
    if (input.jurisdiction !== undefined && !/^[A-Za-z]{2}$/.test(input.jurisdiction)) {
      throw new TaxStatementInvalidError(
        `the jurisdiction filter must be the char(2) shape (received "${input.jurisdiction}")`,
      );
    }
    const jurisdiction = input.jurisdiction?.toUpperCase();
    const yearOverlap = sql`
        fy.start_date <= ${window.toDate}::date AND fy.end_date >= ${window.fromDate}::date`;
    const jurisdictionFilter = (column: "r.jurisdiction" | "d.jurisdiction" | "wr.jurisdiction") =>
      sql` AND (${jurisdiction ?? null}::char(2) IS NULL OR ${sql.raw(column)} = ${jurisdiction ?? null}::char(2))`;

    // Fold 1 — THE POSTED CIT RUNS (G-71's recorded posted figures).
    const runRows = await tenantTx().execute<{
      yearName: string;
      yearStart: string;
      yearEnd: string;
      jurisdiction: string;
      recordCount: number;
      baseAmount: string;
      finalAmount: string;
    }>(sql`
      SELECT fy.name AS "yearName", fy.start_date::text AS "yearStart", fy.end_date::text AS "yearEnd",
             r.jurisdiction, COUNT(*)::int AS "recordCount",
             SUM(r.computed_base)::text AS "baseAmount",
             SUM(r.provision_amount)::text AS "finalAmount"
      FROM tax_provision_runs r
      JOIN fiscal_periods fp ON fp.id = r.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      WHERE r.status = 'POSTED'
        AND ${yearOverlap}${jurisdictionFilter("r.jurisdiction")}
      GROUP BY fy.name, fy.start_date, fy.end_date, r.jurisdiction
    `);

    // Fold 2 — THE FILED/ARCHIVED DECLARATIONS (INV-039's effective book).
    const declarationRows = await tenantTx().execute<{
      yearName: string;
      yearStart: string;
      yearEnd: string;
      jurisdiction: string;
      taxKind: TaxPositionRow["taxKind"];
      recordCount: number;
      baseAmount: string;
      adjustmentsAmount: string;
      finalAmount: string;
    }>(sql`
      SELECT fy.name AS "yearName", fy.start_date::text AS "yearStart", fy.end_date::text AS "yearEnd",
             d.jurisdiction, d.tax_kind AS "taxKind", COUNT(*)::int AS "recordCount",
             SUM(d.base_amount)::text AS "baseAmount",
             SUM(d.adjustments_amount)::text AS "adjustmentsAmount",
             SUM(d.final_base_amount)::text AS "finalAmount"
      FROM tax_declarations d
      JOIN fiscal_periods fp ON fp.id = d.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      WHERE d.status IN ('FILED', 'ARCHIVED')
        AND ${yearOverlap}${jurisdictionFilter("d.jurisdiction")}
      GROUP BY fy.name, fy.start_date, fy.end_date, d.jurisdiction, d.tax_kind
    `);

    // Fold 3 — THE ISSUED WHT CERTIFICATES (G-72's own deducted figures;
    // the year rides the linked entry's OWN fiscal period — the money's
    // own period, never a certificate_date wall guess).
    const certificateRows = await tenantTx().execute<{
      yearName: string;
      yearStart: string;
      yearEnd: string;
      jurisdiction: string;
      recordCount: number;
      finalAmount: string;
    }>(sql`
      SELECT fy.name AS "yearName", fy.start_date::text AS "yearStart", fy.end_date::text AS "yearEnd",
             wr.jurisdiction, COUNT(*)::int AS "recordCount",
             SUM(c.amount_deducted)::text AS "finalAmount"
      FROM withholding_certificates c
      JOIN withholding_tax_rules wr ON wr.id = c.rule_id
      JOIN journal_entries e ON e.id = c.journal_entry_id
      JOIN fiscal_periods fp ON fp.id = e.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      WHERE ${yearOverlap}${jurisdictionFilter("wr.jurisdiction")}
      GROUP BY fy.name, fy.start_date, fy.end_date, wr.jurisdiction
    `);

    const rows: TaxPositionRow[] = [
      ...(runRows.rows).map((row) => ({
        yearName: row.yearName,
        yearStart: row.yearStart,
        yearEnd: row.yearEnd,
        jurisdiction: row.jurisdiction,
        taxKind: "CIT" as const,
        source: "RUNS" as const,
        recordCount: row.recordCount,
        baseAmount: row.baseAmount,
        adjustmentsAmount: null,
        finalAmount: row.finalAmount,
      })),
      ...(declarationRows.rows).map((row) => ({
        yearName: row.yearName,
        yearStart: row.yearStart,
        yearEnd: row.yearEnd,
        jurisdiction: row.jurisdiction,
        taxKind: row.taxKind,
        source: "DECLARATIONS" as const,
        recordCount: row.recordCount,
        baseAmount: row.baseAmount,
        adjustmentsAmount: row.adjustmentsAmount,
        finalAmount: row.finalAmount,
      })),
      ...(certificateRows.rows).map((row) => ({
        yearName: row.yearName,
        yearStart: row.yearStart,
        yearEnd: row.yearEnd,
        jurisdiction: row.jurisdiction,
        taxKind: "WHT" as const,
        source: "CERTIFICATES" as const,
        recordCount: row.recordCount,
        baseAmount: null,
        adjustmentsAmount: null,
        finalAmount: row.finalAmount,
      })),
    ].sort(
      (a, b) =>
        a.yearStart.localeCompare(b.yearStart) ||
        a.jurisdiction.localeCompare(b.jurisdiction) ||
        a.taxKind.localeCompare(b.taxKind) ||
        a.source.localeCompare(b.source),
    );

    return {
      rows,
      yearTotals: await this.multiYearTotals(window, jurisdiction),
    };
  }

  /** The per-year totals fold (the SQL's own — the same WHERE, grouped by
   * the year alone; never a JS-side sum of decimal strings). */
  private async multiYearTotals(
    window: { fromDate: string; toDate: string },
    jurisdiction: string | undefined,
  ): Promise<TaxPositionYearTotal[]> {
    const yearOverlap = sql`
        fy.start_date <= ${window.toDate}::date AND fy.end_date >= ${window.fromDate}::date`;
    const totals: TaxPositionYearTotal[] = [];

    const runTotals = await tenantTx().execute<{
      yearName: string;
      yearStart: string;
      recordCount: number;
      baseAmount: string;
      finalAmount: string;
    }>(sql`
      SELECT fy.name AS "yearName", fy.start_date::text AS "yearStart", COUNT(*)::int AS "recordCount",
             SUM(r.computed_base)::text AS "baseAmount",
             SUM(r.provision_amount)::text AS "finalAmount"
      FROM tax_provision_runs r
      JOIN fiscal_periods fp ON fp.id = r.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      WHERE r.status = 'POSTED'
        AND ${yearOverlap}
        AND (${jurisdiction ?? null}::char(2) IS NULL OR r.jurisdiction = ${jurisdiction ?? null}::char(2))
      GROUP BY fy.name, fy.start_date
      ORDER BY fy.start_date
    `);
    for (const row of runTotals.rows) {
      totals.push({
        yearName: row.yearName,
        yearStart: row.yearStart,
        taxKind: "CIT",
        source: "RUNS",
        recordCount: row.recordCount,
        baseAmount: row.baseAmount,
        adjustmentsAmount: null,
        finalAmount: row.finalAmount,
      });
    }

    const declarationTotals = await tenantTx().execute<{
      yearName: string;
      yearStart: string;
      taxKind: TaxPositionRow["taxKind"];
      recordCount: number;
      baseAmount: string;
      adjustmentsAmount: string;
      finalAmount: string;
    }>(sql`
      SELECT fy.name AS "yearName", fy.start_date::text AS "yearStart", d.tax_kind AS "taxKind", COUNT(*)::int AS "recordCount",
             SUM(d.base_amount)::text AS "baseAmount",
             SUM(d.adjustments_amount)::text AS "adjustmentsAmount",
             SUM(d.final_base_amount)::text AS "finalAmount"
      FROM tax_declarations d
      JOIN fiscal_periods fp ON fp.id = d.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      WHERE d.status IN ('FILED', 'ARCHIVED')
        AND ${yearOverlap}
        AND (${jurisdiction ?? null}::char(2) IS NULL OR d.jurisdiction = ${jurisdiction ?? null}::char(2))
      GROUP BY fy.name, fy.start_date, d.tax_kind
      ORDER BY fy.start_date, d.tax_kind
    `);
    for (const row of declarationTotals.rows) {
      totals.push({
        yearName: row.yearName,
        yearStart: row.yearStart,
        taxKind: row.taxKind,
        source: "DECLARATIONS",
        recordCount: row.recordCount,
        baseAmount: row.baseAmount,
        adjustmentsAmount: row.adjustmentsAmount,
        finalAmount: row.finalAmount,
      });
    }

    const certificateTotals = await tenantTx().execute<{
      yearName: string;
      yearStart: string;
      recordCount: number;
      finalAmount: string;
    }>(sql`
      SELECT fy.name AS "yearName", fy.start_date::text AS "yearStart", COUNT(*)::int AS "recordCount",
             SUM(c.amount_deducted)::text AS "finalAmount"
      FROM withholding_certificates c
      JOIN withholding_tax_rules wr ON wr.id = c.rule_id
      JOIN journal_entries e ON e.id = c.journal_entry_id
      JOIN fiscal_periods fp ON fp.id = e.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      WHERE ${yearOverlap}
        AND (${jurisdiction ?? null}::char(2) IS NULL OR wr.jurisdiction = ${jurisdiction ?? null}::char(2))
      GROUP BY fy.name, fy.start_date
      ORDER BY fy.start_date
    `);
    for (const row of certificateTotals.rows) {
      totals.push({
        yearName: row.yearName,
        yearStart: row.yearStart,
        taxKind: "WHT",
        source: "CERTIFICATES",
        recordCount: row.recordCount,
        baseAmount: null,
        adjustmentsAmount: null,
        finalAmount: row.finalAmount,
      });
    }

    // The comparative presentation's own order — per (year, kind, source),
    // exactly like the rows.
    return totals.sort(
      (a, b) =>
        a.yearStart.localeCompare(b.yearStart) ||
        a.taxKind.localeCompare(b.taxKind) ||
        a.source.localeCompare(b.source),
    );
  }

  // ---------------------------------------------------------------------------
  // THE TRANSFER-PRICING DISCLOSURE EXTRACT (X-13 — data extracts only)
  // ---------------------------------------------------------------------------

  async transferPricingExtract(input: {
    fromDate: string;
    toDate: string;
    /** The tenant's OWN related-party list (PHASE-066's typed relation
     * graph is the future landing — the run-time list is the honest
     * present). Absent/empty = the general per-counterparty fold. */
    partnerIds?: readonly string[];
    /** The 053 dimension filters — the segment book picker law (both or
     * neither; resolved fail-closed through the SAME resolution). */
    dimensionCode?: string;
    valueId?: string;
    /** The dual-book clause (absent = IFRS — the ruling (د)'s own law). */
    book?: "IFRS" | "ZAKAT";
    /** The TENANT-ENTERED value ladder: 1..4 strictly-positive
     * strictly-ascending amounts banding each line's own base_amount
     * (absent = the single ALL band — never an invented threshold). */
    bandThresholds?: readonly string[];
  }): Promise<TransferPricingExtractResult> {
    const window = requireValidWindow(input);
    const bandThresholds = requireValidBandThresholds(input.bandThresholds);
    const segment =
      input.dimensionCode === undefined && input.valueId === undefined
        ? undefined
        : await resolveSegmentClause({
            dimensionCode: input.dimensionCode,
            valueId: input.valueId,
          });
    const book: BookClause | undefined =
      input.book === undefined ? undefined : { kind: input.book };
    const partnerIds = [...new Set(input.partnerIds ?? [])];
    // drizzle binds a raw JS array as ONE flattened param — the ARRAY[]
    // constructor with individually-bound literals is the injection-safe
    // shape (the cycle-count store precedent).
    const partnerFilter =
      partnerIds.length === 0
        ? sql``
        : sql` AND l.partner_id = ANY(ARRAY[${sql.join(
            partnerIds.map((id) => sql`${id}::uuid`),
            sql`, `,
          )}])`;
    const bandCase = bandLadderCase(bandThresholds);

    const detailRows = await tenantTx().execute<{
      partnerId: string;
      partnerCode: string;
      partnerName: string;
      yearName: string;
      yearStart: string;
      band: string;
      lineCount: number;
      debitTotal: string;
      creditTotal: string;
    }>(sql`
      SELECT p.id AS "partnerId", p.code AS "partnerCode", p.name AS "partnerName",
             fy.name AS "yearName", fy.start_date::text AS "yearStart",
             b.band, COUNT(*)::int AS "lineCount",
             SUM(CASE WHEN b.direction = 'DEBIT' THEN b.base_amount ELSE 0 END)::numeric(19,4)::text AS "debitTotal",
             SUM(CASE WHEN b.direction = 'CREDIT' THEN b.base_amount ELSE 0 END)::numeric(19,4)::text AS "creditTotal"
      FROM (
        SELECT l.partner_id, e.fiscal_period_id, l.direction, l.base_amount,
               ${bandCase} AS band
        FROM journal_lines l
        JOIN journal_entries e ON e.id = l.journal_entry_id
        WHERE l.partner_id IS NOT NULL
          AND e.entry_date >= ${window.fromDate}::date AND e.entry_date <= ${window.toDate}::date
          ${segmentPredicate(segment)}${bookPredicate(book)}${partnerFilter}
      ) b
      JOIN partners p ON p.id = b.partner_id
      JOIN fiscal_periods fp ON fp.id = b.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      GROUP BY p.id, p.code, p.name, fy.name, fy.start_date, b.band
      ORDER BY p.code, fy.start_date, b.band
    `);

    const totalRows = await tenantTx().execute<{
      partnerId: string;
      partnerCode: string;
      partnerName: string;
      yearName: string;
      lineCount: number;
      debitTotal: string;
      creditTotal: string;
    }>(sql`
      SELECT p.id AS "partnerId", p.code AS "partnerCode", p.name AS "partnerName",
             fy.name AS "yearName", COUNT(*)::int AS "lineCount",
             SUM(CASE WHEN l.direction = 'DEBIT' THEN l.base_amount ELSE 0 END)::numeric(19,4)::text AS "debitTotal",
             SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE 0 END)::numeric(19,4)::text AS "creditTotal"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id
      JOIN partners p ON p.id = l.partner_id
      JOIN fiscal_periods fp ON fp.id = e.fiscal_period_id
      JOIN fiscal_years fy ON fy.id = fp.fiscal_year_id
      WHERE l.partner_id IS NOT NULL
        AND e.entry_date >= ${window.fromDate}::date AND e.entry_date <= ${window.toDate}::date
        ${segmentPredicate(segment)}${bookPredicate(book)}${partnerFilter}
      GROUP BY p.id, p.code, p.name, fy.name, fy.start_date
      ORDER BY p.code, fy.start_date
    `);

    return {
      rows: detailRows.rows,
      partnerYearTotals: totalRows.rows,
      bandThresholds,
    };
  }
}

// -- the shape floors (typed refusals, never silent defaults) -------------------

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A REAL calendar date in ISO shape (the round-trip law: the parsed date
 * must render back to the very same ISO day — 2025-13-01 and 2025-02-30
 * are shape-plausible but NOT real days, and refuse typed). */
function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function requireValidWindow(input: {
  fromDate: string;
  toDate: string;
}): { fromDate: string; toDate: string } {
  if (!isValidIsoDate(input.fromDate) || !isValidIsoDate(input.toDate)) {
    throw new TaxStatementInvalidError(
      "the statement window requires real ISO calendar dates (YYYY-MM-DD) on both ends",
    );
  }
  if (input.fromDate > input.toDate) {
    throw new TaxStatementInvalidError(
      `the statement window is inverted (fromDate ${input.fromDate} > toDate ${input.toDate})`,
    );
  }
  return { fromDate: input.fromDate, toDate: input.toDate };
}

/** The tenant ladder's own floor: 1..4 strictly-positive strictly-ascending
 * amounts (canonical decimal strings; an absent/empty list = NO ladder —
 * the single ALL band; D-05's law: never a shipped threshold). */
function requireValidBandThresholds(
  thresholds: readonly string[] | undefined,
): string[] {
  if (thresholds === undefined || thresholds.length === 0) {
    return [];
  }
  const reasons: string[] = [];
  if (thresholds.length > 4) {
    reasons.push(`${thresholds.length} thresholds given (the floor is 1..4)`);
  }
  const numeric: number[] = [];
  for (const threshold of thresholds) {
    const value = Number(threshold);
    if (!Number.isFinite(value) || value <= 0) {
      reasons.push(`"${threshold}" is not a strictly-positive amount`);
    } else {
      numeric.push(value);
    }
  }
  for (let index = 1; index < numeric.length; index += 1) {
    if (numeric[index]! <= numeric[index - 1]!) {
      reasons.push(
        `the ladder is not strictly ascending at position ${index + 1} (${thresholds[index - 1]} → ${thresholds[index]})`,
      );
    }
  }
  if (reasons.length > 0) {
    throw new TpBandsInvalidError({ reason: reasons.join("; "), thresholds });
  }
  return [...thresholds];
}

/** The band CASE fragment — the tenant ladder's own arms, every threshold
 * and every label a bound parameter (never an identifier, never a raw
 * fragment: only the arm STRUCTURE is generated from the ladder's count).
 * B1 = below the first threshold · B2..Bn = the ascending windows · the
 * last band = at-or-above the last threshold. No ladder → 'ALL'. */
function bandLadderCase(thresholds: readonly string[]): SQL {
  if (thresholds.length === 0) {
    return sql`'ALL'`;
  }
  const arms = thresholds.map(
    (threshold, index) =>
      sql`WHEN l.base_amount < ${Number(threshold)} THEN ${`B${index + 1}`}`,
  );
  return sql`CASE ${sql.join(arms, sql` `)} ELSE ${`B${thresholds.length + 1}`} END`;
}
