import { Decimal } from "@erp/domain-core";

import { findPeriodById } from "../../accounting/infrastructure/accounting.store";
import { PeriodNotFoundError } from "../../accounting/domain/accounting-errors";
import * as store from "../infrastructure/fixed-assets.store";

/**
 * PHASE-054 (W-74 — L1-22, the F-10 consumed-from law): THE FIXED-ASSET
 * TAX EXTRACT — the class-aware fold of a fiscal period's POSTED,
 * non-reversed depreciation-run lines per category, the fixed-asset
 * surface the CIT provision worksheet consumes (the tax-amortization
 * profile feed — exactly as F-10 does for tangibles; the tax module
 * never re-implements these reads, it consumes this surface).
 *
 * - THE AMORTIZATION-REPLACES-DEPRECIATION LAW (the 0151 class family):
 *   a TANGIBLE member's line carries the DEPRECIATION label; an
 *   INTANGIBLE member's line carries AMORTIZATION — the same runs
 *   machinery, the class's own label (the runs re-labeled per the class,
 *   never a parallel schedule).
 *
 * - THE INDEFINITE-LIFE MEMBERS: never in the runs (the 0151 skip law —
 *   impairment-tested only); listed in their own disclosure section
 *   with the register's own cost figures (the recoverable-amount testing
 *   itself lands at PHASE-066 — L2-13; the `asset_impairments` stub is
 *   the evidence surface).
 *
 * - ZERO RECOMPUTATION: every figure is the register's own read (the
 *   run lines' amounts + the asset register's cost/salvage columns) —
 *   the extract computes nothing but the per-category sums (the
 *   money-class folds, one rounding at the fold's end).
 */
export interface FixedAssetTaxExtractCategory {
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  assetClass: "TANGIBLE" | "INTANGIBLE";
  /** The class's own label — DEPRECIATION (tangible) | AMORTIZATION (intangible). */
  label: "DEPRECIATION" | "AMORTIZATION";
  /** The category's expense purpose key — the GL account the run's journal carried. */
  expensePurposeKey: string;
  lineCount: number;
  periodAmount: string;
}

export interface FixedAssetTaxExtractImpairmentTestedMember {
  assetId: string;
  assetCode: string;
  assetName: string;
  assetNameAr: string;
  categoryCode: string;
  categoryName: string;
  cost: string;
}

export interface FixedAssetTaxExtract {
  fiscalPeriodId: string;
  periodName: string;
  periodStart: string;
  periodEnd: string;
  categories: FixedAssetTaxExtractCategory[];
  totals: { depreciation: string; amortization: string };
  /** The indefinite-life members — NO amortization (impairment-tested only; the 0151 skip law). */
  impairmentTestedMembers: FixedAssetTaxExtractImpairmentTestedMember[];
}

export async function fixedAssetTaxExtract(
  fiscalPeriodId: string,
): Promise<FixedAssetTaxExtract> {
  const period = await findPeriodById(fiscalPeriodId);
  if (period === undefined) {
    throw new PeriodNotFoundError(fiscalPeriodId);
  }
  const lines = await store.listPostedRunLinesForPeriod(period.id);
  const members = await store.listIndefiniteLifeAssetsForPeriod(period.id);

  const byCategory = new Map<string, FixedAssetTaxExtractCategory>();
  for (const line of lines) {
    let category = byCategory.get(line.categoryId);
    if (category === undefined) {
      category = {
        categoryId: line.categoryId,
        categoryCode: line.categoryCode,
        categoryName: line.categoryName,
        assetClass: line.assetClass,
        label: line.assetClass === "INTANGIBLE" ? "AMORTIZATION" : "DEPRECIATION",
        expensePurposeKey: line.expensePurposeKey,
        lineCount: 0,
        periodAmount: "0.0000",
      };
      byCategory.set(line.categoryId, category);
    }
    category.lineCount += 1;
    category.periodAmount = new Decimal(category.periodAmount)
      .plus(new Decimal(line.periodAmount))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
  }
  let depreciation = new Decimal(0);
  let amortization = new Decimal(0);
  for (const category of byCategory.values()) {
    if (category.assetClass === "INTANGIBLE") {
      amortization = amortization.plus(new Decimal(category.periodAmount));
    } else {
      depreciation = depreciation.plus(new Decimal(category.periodAmount));
    }
  }
  return {
    fiscalPeriodId: period.id,
    periodName: period.name,
    periodStart: period.startDate,
    periodEnd: period.endDate,
    categories: [...byCategory.values()].sort((a, b) =>
      a.categoryCode < b.categoryCode ? -1 : a.categoryCode > b.categoryCode ? 1 : 0,
    ),
    totals: {
      depreciation: depreciation.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      amortization: amortization.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    },
    impairmentTestedMembers: members.map((member) => ({
      assetId: member.assetId,
      assetCode: member.assetCode,
      assetName: member.assetName,
      assetNameAr: member.assetNameAr,
      categoryCode: member.categoryCode,
      categoryName: member.categoryName,
      cost: member.cost,
    })),
  };
}
