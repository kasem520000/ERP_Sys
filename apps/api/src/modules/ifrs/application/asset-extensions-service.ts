/**
 * PHASE-066 (W-289 — T-04, CR-42, L2-03/IFRS 5 + L2-04/IAS 40) — THE
 * ASSET-EXTENSIONS SERVICE: the held-for-sale + investment-property
 * surfaces over the 0250 §4 additive column family on the EXISTING
 * 0037 asset register (the master plan's W-289 row; the work order's
 * deliverable set). THE POSTING-ENGINE MONOPOLY (D-04): every
 * measurement posting — the IFRS 5 write-down, the BR-112-capped
 * reversal — rides the STANDING PostingService (ADR-0006/0007 — never
 * a second posting path, never a direct journal INSERT); the IP
 * fair-value update rides the EXISTING 026 REVALUATION MACHINERY
 * VERBATIM (the standing RevaluationService itself — imported +
 * injected, never re-implemented, never a second revaluation path; the
 * 0250 §4 letter honored exactly).
 *
 * - `classifyHeldForSale` — **THE CRITERIA CHECKLIST GATE** (IFRS
 *   5.7–5.8's own criteria as the typed checklist on the asset row):
 *   the classification act REFUSES typed unless the checklist is
 *   COMPLETE — every criterion of the closed vocabulary present AND
 *   met (sale-active + within-a-year) — with ZERO writes; the carrying
 *   costs-to-sell estimate lands on the row + the D-05 evidence law
 *   (no classification without its cited source).
 * - `remeasureHeldForSale` — **THE LOWER-OF MEASUREMENT** (IFRS 5.15):
 *   the fair-value-less-costs-to-sell (FVLCTS = the tenant's evidenced
 *   fair value − the re-measured costs to sell) vs the HFS carrying
 *   amount (the register's current basis − the net prior write-down):
 *   FVLCTS below the carrying posts THE WRITE-DOWN through the engine
 *   (DR HFS_WRITE_DOWN_LOSS · CR HFS_VALUATION_ADJUSTMENT — the 0255
 *   purpose pair; NEVER the category FA/ACCUM accounts, so the RC-10
 *   register↔GL algebra stays intact by construction); equal or above
 *   refuses typed (the recovery direction rides the reverse act).
 * - `reverseHeldForSale` — **THE BR-112 CAPPED REVERSAL**: the recovery
 *   (FVLCTS above the carrying) posts DR HFS_VALUATION_ADJUSTMENT · CR
 *   HFS_WRITE_DOWN_LOSS, LIMITED TO THE PRIOR WRITE-DOWN (the net
 *   contra-asset balance derived from the ENGINE'S OWN JOURNALS — the
 *   sanctioned probe); an above-cap recovery REFUSES typed, never a
 *   silent clamp.
 * - `declassifyHeldForSale` — the criteria-failed act (HELD_FOR_SALE →
 *   WITHDRAWN, back to held-and-used; the net write-down balance STAYS
 *   — the declassified asset's recovery is the W-290 impairment
 *   machinery's own act, its exit the disposal family's, never
 *   fabricated here).
 * - `electInvestmentProperty` — **THE PER-PROPERTY MODEL ELECTION**
 *   (IAS 40: fair_value or cost): the class flag + the model on the
 *   row, ONCE (a re-election refuses typed — IAS 40.30's own
 *   extremely-rare presentation-change law, never a silent flip).
 * - `updateInvestmentPropertyFairValue` — **THE FV UPDATE RIDING THE
 *   026 MACHINERY**: draft + post through the standing
 *   RevaluationService in one act (the BR-044 three-way mirror to
 *   REVALUATION_RESERVE — the recommended draft-and-post-in-one-sitting
 *   flow); the fair_value-model property ONLY (a cost-model property's
 *   carrying is the depreciation machinery's own plane).
 * - `ipDisclosurePack` — **THE IAS 40 DISCLOSURE DATA SHAPE** (the
 *   additions/transfers/rental-income pack the W-295 contract renders):
 *   the per-property fleet with its carrying + last posted fair value,
 *   the window's additions, the transfer-in events (the append-only
 *   audit trail's own election events), and the rental income (the
 *   RENTAL_INCOME purpose account's posted lines — the engine's own
 *   journals, with the honest unmapped marker when the tenant has not
 *   mapped the account).
 *
 * THE WITHIN-A-YEAR CLOCK (IFRS 5.8): the classification stamps its
 * date on the row; the remeasurement and reversal acts refuse typed
 * when the stamp is older than one year (the criteria must be
 * re-affirmed — the declassification + a fresh classification — or the
 * asset declassified back to held-and-used).
 *
 * THE DEPRECIATION CEASION (IFRS 5.25): depreciation CEASES on
 * classification — the exclusion lands in the standing depreciation
 * assembly (the fixed-assets family's own seam, its own dated note);
 * this service never re-implements the run machinery.
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { findActivePurpose } from "../../accounting/infrastructure/accounting.store";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { RevaluationService } from "../../fixed_assets/application/revaluation-service";
import { currentBasis } from "../../fixed_assets/application/current-basis";
import * as faStore from "../../fixed_assets/infrastructure/fixed-assets.store";
import {
  AssetExtensionNotFoundError,
  HfsAmountInvalidError,
  HfsClockExpiredError,
  HfsCriteriaIncompleteError,
  HfsCriteriaInvalidError,
  HfsEvidenceRequiredError,
  HfsReversalCapExceededError,
  HfsRemeasureNoOpError,
  HfsStatusInvalidError,
  IpFairValueNotAllowedError,
  IpModelInvalidError,
  IpModelReelectionError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/asset-extensions.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/**
 * IFRS 5.7–5.8's own criteria as the CLOSED typed checklist vocabulary
 * (the standard's own framework — the D-05 law's framework side: the
 * criteria are the standard's, the assertion the tenant's):
 * - AVAILABLE_IMMEDIATELY — the asset is available for immediate sale
 *   in its present condition (IFRS 5.7a);
 * - COMMITTED_TO_SELL — management is committed to a plan to sell the
 *   asset (IFRS 5.8a);
 * - ACTIVE_BUYER_SEARCH — an active program to locate a buyer has been
 *   initiated (IFRS 5.8b);
 * - MARKETED_REASONABLY — the asset is being actively marketed for
 *   sale at a reasonable price (IFRS 5.8c);
 * - EXPECTED_WITHIN_ONE_YEAR — the sale is highly probable and
 *   expected within one year (IFRS 5.8d — the within-a-year criterion);
 * - UNLIKELY_PLAN_CHANGE — it is unlikely that significant changes to
 *   the plan will be made or that the plan will be withdrawn (IFRS
 *   5.8e).
 */
export const HFS_CRITERION_CODES = [
  "AVAILABLE_IMMEDIATELY",
  "COMMITTED_TO_SELL",
  "ACTIVE_BUYER_SEARCH",
  "MARKETED_REASONABLY",
  "EXPECTED_WITHIN_ONE_YEAR",
  "UNLIKELY_PLAN_CHANGE",
] as const;

export type HfsCriterionCode = (typeof HFS_CRITERION_CODES)[number];

/** Money: a non-negative decimal at most 4dp (ADR-0009 — never a
 * binary float; the canonical wire shape). */
const AMOUNT_SHAPE = /^\d+(\.\d{1,4})?$/;

/** The 0255 purpose family (the posting legs' own resolution — the
 * engine's account_purposes seam, the 0254 grants precedent). */
export const HFS_VALUATION_ADJUSTMENT_PURPOSE = "HFS_VALUATION_ADJUSTMENT";
export const HFS_WRITE_DOWN_LOSS_PURPOSE = "HFS_WRITE_DOWN_LOSS";

/** The posting source's own docType (the INV-013 key component). */
export const HFS_SOURCE_TYPE = "asset_hfs";

/**
 * The criteria checklist's own shape floor: {items: [{code, met}]}
 * over the closed IFRS 5 vocabulary — unknown codes, duplicates, or a
 * malformed shape refuse typed, never a silent best-effort parse. The
 * gate's own completeness derivation (the missing + unmet lists) rides
 * the parsed shape.
 */
export function hfsCriteriaFloor(value: unknown): store.HfsCriteria {
  if (value === null || value === undefined) {
    return { items: [] };
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new HfsCriteriaInvalidError(
      "the checklist object is {items: […]} (the jsonb column's own shape)",
    );
  }
  const items = (value as { items?: unknown }).items;
  if (items === undefined) {
    return { items: [] };
  }
  if (!Array.isArray(items)) {
    throw new HfsCriteriaInvalidError("items is an array of criterion rows");
  }
  const seen = new Set<string>();
  const rows: store.HfsCriterionItem[] = [];
  for (const item of items) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new HfsCriteriaInvalidError("every criterion row is an object");
    }
    const row = item as { code?: unknown; met?: unknown };
    if (typeof row.code !== "string" || !(HFS_CRITERION_CODES as readonly string[]).includes(row.code)) {
      throw new HfsCriteriaInvalidError(
        `the criterion code '${String(row.code)}' is not a member of the closed IFRS 5 vocabulary (${HFS_CRITERION_CODES.join(" · ")})`,
      );
    }
    if (typeof row.met !== "boolean") {
      throw new HfsCriteriaInvalidError(
        `the criterion ${row.code} carries its met/unmet flag (a boolean)`,
      );
    }
    if (seen.has(row.code)) {
      throw new HfsCriteriaInvalidError(
        `the criterion ${row.code} appears twice — every criterion exactly once`,
      );
    }
    seen.add(row.code);
    rows.push({ code: row.code, met: row.met });
  }
  return { items: rows };
}

/**
 * **THE COMPLETENESS DERIVATION** — the IFRS 5 gate's own fold: every
 * criterion of the closed vocabulary present AND met. The missing and
 * unmet lists feed the typed refusal (never a silent partial pass).
 */
export function hfsCriteriaGap(
  criteria: store.HfsCriteria,
): { missing: string[]; unmet: string[]; complete: boolean } {
  const byCode = new Map(criteria.items.map((item) => [item.code, item.met] as const));
  const missing: string[] = [];
  const unmet: string[] = [];
  for (const code of HFS_CRITERION_CODES) {
    if (!byCode.has(code)) {
      missing.push(code);
    } else if (byCode.get(code) !== true) {
      unmet.push(code);
    }
  }
  return { missing, unmet, complete: missing.length === 0 && unmet.length === 0 };
}

/**
 * The within-a-year clock's own pure date math: one year after the
 * classification stamp (day-clamped — 2024-02-29 + 1y = 2025-02-28,
 * never a roll into March; the murabaha schedule's own law).
 */
export function hfsOneYearAfter(isoDate: string): string {
  const year = Number.parseInt(isoDate.slice(0, 4), 10);
  const month = isoDate.slice(5, 7);
  const day = isoDate.slice(8, 10);
  const targetYear = year + 1;
  const lastDay = new Date(Date.UTC(targetYear, Number.parseInt(month, 10), 0)).getUTCDate();
  return `${targetYear}-${month}-${String(Math.min(Number.parseInt(day, 10), lastDay)).padStart(2, "0")}`;
}

/** The fair-value / costs-to-sell floors (the FVLCTS measurement's own
 * inputs; the typed refusals never guessed defaults). */
export function hfsAmountFloor(value: string, field: string): string {
  const trimmed = value.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new HfsAmountInvalidError(
      `the ${field} '${value}' must be a non-negative decimal with at most four decimals`,
    );
  }
  return trimmed;
}

/** **THE D-05 EVIDENCE FLOOR** at the IFRS 5 plane: the fair value and
 * the classification's own sale documentation carry their cited source
 * — absent/blank is the typed refusal, zero writes. */
export function hfsEvidenceFloor(evidence: string | null | undefined, assetCode: string): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new HfsEvidenceRequiredError(assetCode);
  }
  return trimmed;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The IAS 40 model election's closed vocabulary (0250 §4's CHECK
 * mirrored at the service BEFORE the update — the typed refusal at the
 * seam, the constraint as the final belt). */
export const IP_MODELS = ["fair_value", "cost"] as const;

export function ipModelFloor(model: string): asserts model is store.IpModel {
  if (!(IP_MODELS as readonly string[]).includes(model)) {
    throw new IpModelInvalidError(model);
  }
}

// -- the input shapes ----------------------------------------------------------

/** The classification act's input (the criteria checklist + the
 * carrying costs-to-sell estimate + the D-05 evidence citation). */
export interface ClassifyHfsInput {
  criteria?: unknown;
  costsToSell: string;
  evidence: string;
}

/** The remeasurement + reversal acts' shared measurement input (the
 * evidenced fair value + the re-measured costs to sell). */
export interface HfsMeasureInput {
  fairValue: string;
  costsToSell: string;
  actDate?: string;
  evidence: string;
}

/** The declassification act's input (the criteria-failed reason — the
 * audit trail's own documentation). */
export interface DeClassifyHfsInput {
  reason: string;
}

/** The election act's input (the per-property model + the optional
 * evidence note recorded in the audit trail). */
export interface ElectIpInput {
  model: string;
  evidence?: string | null;
}

/** The IP fair-value update's input (the 026 revaluation machinery's
 * own BR-044 shape, carried verbatim). */
export interface IpFairValueInput {
  revaluationDate: string;
  newGrossValue: string;
  newAccumulated: string;
  /** Mandatory at the standing machinery (1…500 chars — BR-044). */
  reason: string;
}

// -- the result shapes ---------------------------------------------------------

/** One HFS fleet row (the board's own projection — the carrying fold
 * from the register's current basis − the engine's own net write-down). */
export interface HfsFleetRow {
  assetId: string;
  code: string;
  name: string;
  nameAr: string;
  status: string;
  hfsStatus: store.HfsStatus;
  hfsClassifiedAt: string | null;
  hfsRemeasuredAt: string | null;
  hfsCostsToSell: string | null;
  /** The register's current-basis NBV (gross − accumulated). */
  registerCarrying: string;
  /** Σ (write-downs − reversals) — the engine's own journals. */
  netWriteDown: string;
  /** registerCarrying − netWriteDown (the HFS carrying amount). */
  carrying: string;
}

/** One IP fleet row (the board's own projection). */
export interface IpFleetRow {
  assetId: string;
  code: string;
  name: string;
  nameAr: string;
  model: store.IpModel;
  acquisitionDate: string;
  cost: string;
  accumulated: string;
  /** cost-basis NBV — the register's own live fold. */
  carrying: string;
  /** The last POSTED revaluation's restated basis (null = none posted). */
  lastFairValueBasis: string | null;
}

/** The IAS 40 disclosure pack (the W-295 contract's own data shape). */
export interface IpDisclosurePack {
  fromDate: string;
  toDate: string;
  properties: readonly IpFleetRow[];
  additions: readonly {
    assetId: string;
    code: string;
    name: string;
    nameAr: string;
    acquisitionDate: string;
    cost: string;
  }[];
  additionsTotal: string;
  transfersIn: readonly store.IpTransferInRow[];
  rentalIncome: {
    mapped: boolean;
    total: string;
  };
}

@Injectable()
export class AssetExtensionsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every IFRS 5
    // measurement journal rides the STANDING PostingService (the G-79
    // suite's own pattern — imported + injected, never re-implemented,
    // never a direct journal INSERT).
    @Inject(PostingService) private readonly posting: PostingService,
    // THE 026 REVALUATION SEAM (the IP FV update's own law — the 0250
    // §4 letter): the fair-value update rides the standing machinery
    // VERBATIM, never a second revaluation path.
    @Inject(RevaluationService) private readonly revaluations: RevaluationService,
  ) {}

  // -- the private floors ------------------------------------------------------

  private async requireAsset(assetId: string): Promise<store.AssetExtensionRow> {
    const asset = await store.findAssetExtension(assetId);
    if (asset === undefined) {
      throw new AssetExtensionNotFoundError(assetId);
    }
    return asset;
  }

  /** The register's current-basis NBV (the 026 current-basis contract —
   * the last POSTED revaluation's restated basis when one exists, else
   * the register row; the fixed-assets family's own read model,
   * consumed never re-implemented). */
  private async registerCarrying(assetId: string): Promise<string> {
    const asset = await faStore.findAssetById(assetId);
    if (asset === undefined) {
      throw new AssetExtensionNotFoundError(assetId);
    }
    const basis = await currentBasis(assetId);
    return new Decimal(basis.grossValue).minus(new Decimal(basis.accumulated)).toFixed(4);
  }

  /** The remaining write-down balance from THE ENGINE'S OWN JOURNALS
   * (the sanctioned probe — Σ credits − debits on the HFS valuation
   * adjustment account over the asset's asset_hfs source keys; "0"
   * when nothing posted or the purpose is not yet mapped). */
  private async netWriteDown(assetId: string): Promise<string> {
    const mapping = await findActivePurpose(HFS_VALUATION_ADJUSTMENT_PURPOSE);
    if (mapping === undefined) {
      return "0.0000";
    }
    return new Decimal(await store.hfsNetWriteDown(assetId, mapping.accountId)).toFixed(4);
  }

  /** The within-a-year clock check (IFRS 5.8): a remeasurement or
   * reversal act dated past one year from the classification stamp
   * refuses typed — the criteria must be re-affirmed or the asset
   * declassified, never a silent rollover. */
  private assertClock(asset: store.AssetExtensionRow, actDate: string): void {
    if (asset.hfsClassifiedAt === null) {
      throw new HfsStatusInvalidError(asset.hfsStatus ?? "unclassified", "HELD_FOR_SALE (the measurement acts)");
    }
    const classifiedAt = asset.hfsClassifiedAt.slice(0, 10);
    if (actDate > hfsOneYearAfter(classifiedAt)) {
      throw new HfsClockExpiredError({
        assetCode: asset.code,
        classifiedAt,
        actDate,
      });
    }
  }

  /** The FVLCTS fold: the tenant's evidenced fair value − the
   * re-measured costs to sell (the lower-of measurement's own input;
   * the typed floors refuse a negative FVLCTS — an above-carrying
   * selling-cost estimate is never silently clamped). */
  private fvlctsOf(input: HfsMeasureInput, assetCode: string): string {
    const fairValue = hfsAmountFloor(input.fairValue, "fairValue");
    const costsToSell = hfsAmountFloor(input.costsToSell, "costsToSell");
    if (new Decimal(fairValue).lessThanOrEqualTo(0)) {
      throw new HfsAmountInvalidError(
        `the fair value '${input.fairValue}' must be a positive decimal (a real fair value — the lower-of measurement needs a leg to stand on) — asset ${assetCode}`,
      );
    }
    const fvlcts = new Decimal(fairValue).minus(new Decimal(costsToSell));
    if (fvlcts.isNegative()) {
      throw new HfsAmountInvalidError(
        `the fair value ${fairValue} minus the costs to sell ${costsToSell} goes below zero — the fair-value-less-costs-to-sell of asset ${assetCode} cannot be negative`,
      );
    }
    return fvlcts.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
  }

  // -- THE IFRS 5 HELD-FOR-SALE FAMILY -----------------------------------------

  /**
   * THE CLASSIFICATION ACT — the criteria checklist gate: the IFRS
   * 5.7–5.8 checklist must be COMPLETE (every criterion of the closed
   * vocabulary present AND met) or the act refuses typed with ZERO
   * writes; the green act stamps HELD_FOR_SALE + the checklist + the
   * costs-to-sell estimate + the classification date on the row (the
   * within-a-year clock's own anchor) and DEPRECIATION CEASES (the
   * standing assembly's own exclusion, IFRS 5.25).
   */
  async classifyHeldForSale(
    assetId: string,
    input: ClassifyHfsInput,
    actorId: string | null,
  ): Promise<store.AssetExtensionRow> {
    const asset = await this.requireAsset(assetId);
    if (asset.hfsStatus !== null) {
      throw new HfsStatusInvalidError(
        asset.hfsStatus === "HELD_FOR_SALE" ? "HELD_FOR_SALE" : "WITHDRAWN",
        "HELD_FOR_SALE (the classification act — an already-classified asset never re-classifies; the WITHDRAWN terminal's re-affirmation is declassification + a fresh classification)",
      );
    }
    if (asset.status !== "ACTIVE" && asset.status !== "FULLY_DEPRECIATED") {
      throw new HfsStatusInvalidError(
        asset.status,
        "HELD_FOR_SALE (the live-register floor — a DISPOSED/WRITTEN_OFF asset has left the register, INV-023)",
      );
    }
    const criteria = hfsCriteriaFloor(input.criteria);
    const gap = hfsCriteriaGap(criteria);
    if (!gap.complete) {
      throw new HfsCriteriaIncompleteError({
        assetCode: asset.code,
        missing: gap.missing,
        unmet: gap.unmet,
      });
    }
    const costsToSell = hfsAmountFloor(input.costsToSell, "costsToSell");
    const evidence = hfsEvidenceFloor(input.evidence, asset.code);
    const classified = await store.classifyAssetHfs({
      assetId,
      criteria,
      costsToSell,
    });
    if (classified === undefined) {
      // The guarded UPDATE's own floor (a racing status move won) —
      // surfaced typed, never a silent no-op.
      throw new HfsStatusInvalidError(
        "concurrently moved",
        "HELD_FOR_SALE (the classification act)",
      );
    }
    await this.audit.record({
      action: "ifrs.hfs_classified",
      entityType: "asset",
      entityId: assetId,
      actorId: actorId ?? undefined,
      after: {
        assetCode: classified.code,
        criteria,
        costsToSell,
        evidence,
        hfsStatus: classified.hfsStatus,
        classifiedAt: classified.hfsClassifiedAt,
      },
    });
    return classified;
  }

  /** The HFS fleet board (both the live classifications and the
   * withdrawn history, with the per-asset carrying fold). */
  async listHeldForSale(): Promise<HfsFleetRow[]> {
    const fleet = await store.listHfsAssets();
    const rows: HfsFleetRow[] = [];
    for (const asset of fleet) {
      const registerCarrying = await this.registerCarrying(asset.id);
      const netWriteDown = await this.netWriteDown(asset.id);
      rows.push({
        assetId: asset.id,
        code: asset.code,
        name: asset.name,
        nameAr: asset.nameAr,
        status: asset.status,
        hfsStatus: asset.hfsStatus!,
        hfsClassifiedAt: asset.hfsClassifiedAt,
        hfsRemeasuredAt: asset.hfsRemeasuredAt,
        hfsCostsToSell: asset.hfsCostsToSell,
        registerCarrying,
        netWriteDown,
        carrying: new Decimal(registerCarrying).minus(new Decimal(netWriteDown)).toFixed(4),
      });
    }
    return rows;
  }

  /**
   * THE REMEASUREMENT ACT (IFRS 5.15 — the lower-of law): FVLCTS below
   * the HFS carrying posts THE WRITE-DOWN through the engine —
   *
   *   DR HFS_WRITE_DOWN_LOSS (carrying − FVLCTS)
   *   · CR HFS_VALUATION_ADJUSTMENT (carrying − FVLCTS)
   *
   * (source `asset_hfs:{assetId}:remeasure_{seq}` [the fee_{seq} house
   * precedent], INV-013 single-use per seq — the write-down NEVER
   * touches the category FA/ACCUM accounts, so the RC-10 register↔GL
   * algebra stays intact by construction); equal or above the carrying
   * refuses typed (the recovery direction rides the reverse act).
   */
  async remeasureHeldForSale(
    assetId: string,
    input: HfsMeasureInput,
    actorId: string | null,
  ): Promise<{
    asset: store.AssetExtensionRow;
    journalEntryId: string;
    entryNo: string | null;
    writeDown: string;
    carrying: string;
    fvlcts: string;
  }> {
    const asset = await this.requireAsset(assetId);
    if (asset.hfsStatus !== "HELD_FOR_SALE") {
      throw new HfsStatusInvalidError(
        asset.hfsStatus ?? "unclassified",
        "the remeasurement act (classify first)",
      );
    }
    const evidence = hfsEvidenceFloor(input.evidence, asset.code);
    const fvlcts = this.fvlctsOf(input, asset.code);
    const actDate = input.actDate ?? todayIso();
    this.assertClock(asset, actDate);
    const registerCarrying = await this.registerCarrying(assetId);
    const netWriteDown = await this.netWriteDown(assetId);
    const carrying = new Decimal(registerCarrying).minus(new Decimal(netWriteDown)).toFixed(4);
    if (new Decimal(fvlcts).greaterThanOrEqualTo(new Decimal(carrying))) {
      throw new HfsRemeasureNoOpError({ assetCode: asset.code, carrying, fvlcts });
    }
    const writeDown = new Decimal(carrying)
      .minus(new Decimal(fvlcts))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const seq = (await store.countPostedHfsActs(assetId)) + 1;
    // THE BASE-CURRENCY LAW (the grants precedent): the HFS journals
    // post through the engine at the tenant's base currency — never a
    // guessed rate (the FX plane is a later phase's own act).
    const baseCurrency = await ownTenantBaseCurrency();
    const spec: JournalSpec = {
      source: { docType: HFS_SOURCE_TYPE, docId: assetId, operation: `remeasure_${String(seq)}` },
      entryDate: actDate,
      reference: asset.code,
      description: {
        en: `Held-for-sale write-down ${asset.code} — remeasured to fair value less costs to sell (IFRS 5.15)`,
        ar: `خفض قيمة ${asset.code} المحتفظ للبيع إلى القيمة العادلة بعد تكاليف البيع`,
      },
      currency: baseCurrency,
      lines: [
        {
          purpose: HFS_WRITE_DOWN_LOSS_PURPOSE,
          direction: "DEBIT",
          amount: writeDown,
          memo: {
            en: `Held-for-sale write-down — ${asset.code}`,
            ar: `خفض قيمة محتفظ به للبيع — ${asset.code}`,
          },
        },
        {
          purpose: HFS_VALUATION_ADJUSTMENT_PURPOSE,
          direction: "CREDIT",
          amount: writeDown,
          memo: {
            en: `Held-for-sale valuation adjustment — ${asset.code}`,
            ar: `تسوية تقييم محتفظ به للبيع — ${asset.code}`,
          },
        },
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    await store.updateAssetHfsCostsToSell(assetId, hfsAmountFloor(input.costsToSell, "costsToSell"));
    await store.touchAssetHfsRemeasured(assetId);
    await this.audit.record({
      action: "ifrs.hfs_remeasured",
      entityType: "asset",
      entityId: assetId,
      actorId: actorId ?? undefined,
      after: {
        assetCode: asset.code,
        actDate,
        fvlcts,
        carryingBefore: carrying,
        writeDown,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        evidence,
      },
    });
    const after = await this.requireAsset(assetId);
    return {
      asset: after,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      writeDown,
      carrying,
      fvlcts,
    };
  }

  /**
   * THE BR-112 CAPPED REVERSAL: the recovery (FVLCTS above the HFS
   * carrying) posts DR HFS_VALUATION_ADJUSTMENT · CR
   * HFS_WRITE_DOWN_LOSS at the recovery amount, **LIMITED TO THE PRIOR
   * WRITE-DOWN** (the remaining contra-asset balance from the engine's
   * own journals): an above-cap recovery REFUSES typed, never a silent
   * clamp — the declassification + the W-290 impairment machinery own
   * the beyond-cap recovery.
   */
  async reverseHeldForSale(
    assetId: string,
    input: HfsMeasureInput,
    actorId: string | null,
  ): Promise<{
    asset: store.AssetExtensionRow;
    journalEntryId: string;
    entryNo: string | null;
    reversal: string;
    carrying: string;
    fvlcts: string;
    remainingWriteDown: string;
  }> {
    const asset = await this.requireAsset(assetId);
    if (asset.hfsStatus !== "HELD_FOR_SALE") {
      throw new HfsStatusInvalidError(
        asset.hfsStatus ?? "unclassified",
        "the reversal act (classify first)",
      );
    }
    const evidence = hfsEvidenceFloor(input.evidence, asset.code);
    const fvlcts = this.fvlctsOf(input, asset.code);
    const actDate = input.actDate ?? todayIso();
    this.assertClock(asset, actDate);
    const registerCarrying = await this.registerCarrying(assetId);
    const remainingWriteDown = await this.netWriteDown(assetId);
    const carrying = new Decimal(registerCarrying)
      .minus(new Decimal(remainingWriteDown))
      .toFixed(4);
    if (new Decimal(fvlcts).lessThanOrEqualTo(new Decimal(carrying))) {
      throw new HfsRemeasureNoOpError({ assetCode: asset.code, carrying, fvlcts });
    }
    const requested = new Decimal(fvlcts)
      .minus(new Decimal(carrying))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    // **THE BR-112 TYPED REFUSAL** — the reversal is limited to the
    // prior write-down: the above-cap recovery never silently clamps.
    if (new Decimal(requested).greaterThan(new Decimal(remainingWriteDown))) {
      throw new HfsReversalCapExceededError({
        assetCode: asset.code,
        requested,
        cap: remainingWriteDown,
        remainingWriteDown,
      });
    }
    const seq = (await store.countPostedHfsActs(assetId)) + 1;
    // THE BASE-CURRENCY LAW (the grants precedent — same as the
    // remeasurement act's own note).
    const baseCurrency = await ownTenantBaseCurrency();
    const spec: JournalSpec = {
      source: { docType: HFS_SOURCE_TYPE, docId: assetId, operation: `reverse_${String(seq)}` },
      entryDate: actDate,
      reference: asset.code,
      description: {
        en: `Held-for-sale reversal ${asset.code} — the recovery of a prior write-down (BR-112)`,
        ar: `قلب خفض قيمة ${asset.code} المحتفظ للبيع في حدود الخفض السابق`,
      },
      currency: baseCurrency,
      lines: [
        {
          purpose: HFS_VALUATION_ADJUSTMENT_PURPOSE,
          direction: "DEBIT",
          amount: requested,
          memo: {
            en: `Held-for-sale valuation adjustment reversed — ${asset.code}`,
            ar: `عكس تسوية تقييم محتفظ به للبيع — ${asset.code}`,
          },
        },
        {
          purpose: HFS_WRITE_DOWN_LOSS_PURPOSE,
          direction: "CREDIT",
          amount: requested,
          memo: {
            en: `Held-for-sale write-down recovered — ${asset.code}`,
            ar: `استرداد خفض قيمة محتفظ به للبيع — ${asset.code}`,
          },
        },
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    await store.updateAssetHfsCostsToSell(assetId, hfsAmountFloor(input.costsToSell, "costsToSell"));
    await store.touchAssetHfsRemeasured(assetId);
    await this.audit.record({
      action: "ifrs.hfs_reversed",
      entityType: "asset",
      entityId: assetId,
      actorId: actorId ?? undefined,
      after: {
        assetCode: asset.code,
        actDate,
        fvlcts,
        carryingBefore: carrying,
        reversal: requested,
        remainingWriteDown,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        evidence,
      },
    });
    const after = await this.requireAsset(assetId);
    return {
      asset: after,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      reversal: requested,
      carrying,
      fvlcts,
      remainingWriteDown,
    };
  }

  /**
   * THE DECLASSIFICATION ACT — the criteria failed, the asset returns
   * to held-and-used (HELD_FOR_SALE → WITHDRAWN, the guarded terminal
   * UPDATE never a delete). The net write-down balance STAYS on the
   * books (the declassified asset's recovery is the W-290 impairment
   * machinery's own act, its exit the disposal family's — never
   * fabricated here); the WITHDRAWN terminal never re-classifies.
   */
  async declassifyHeldForSale(
    assetId: string,
    input: DeClassifyHfsInput,
    actorId: string | null,
  ): Promise<store.AssetExtensionRow> {
    const asset = await this.requireAsset(assetId);
    if (asset.hfsStatus !== "HELD_FOR_SALE") {
      throw new HfsStatusInvalidError(
        asset.hfsStatus ?? "unclassified",
        "WITHDRAWN (the declassification act — only a HELD_FOR_SALE asset declassifies)",
      );
    }
    const reason = input.reason.trim();
    if (reason.length < 1 || reason.length > 2_000) {
      throw new HfsCriteriaInvalidError(
        `the declassification reason is 1…2000 characters (the criteria-failure's own documentation — never a blank)`,
      );
    }
    const withdrawn = await store.declassifyAssetHfs(assetId);
    if (withdrawn === undefined) {
      throw new HfsStatusInvalidError(asset.hfsStatus, "WITHDRAWN (a racing act won the move)");
    }
    await this.audit.record({
      action: "ifrs.hfs_declassified",
      entityType: "asset",
      entityId: assetId,
      actorId: actorId ?? undefined,
      before: { hfsStatus: asset.hfsStatus, hfsClassifiedAt: asset.hfsClassifiedAt },
      after: { hfsStatus: withdrawn.hfsStatus, reason },
    });
    return withdrawn;
  }

  // -- THE IAS 40 INVESTMENT-PROPERTY FAMILY -----------------------------------

  /**
   * THE ELECTION ACT — the per-property model (fair_value or cost, the
   * closed IAS 40 vocabulary): the class flag + the model land on the
   * row ONCE (a re-election refuses typed — IAS 40.30's own
   * extremely-rare presentation-change law, never a silent flip); the
   * election event is the audit-trail row the disclosure pack's
   * transfers-in leg derives (the transfer INTO the class).
   */
  async electInvestmentProperty(
    assetId: string,
    input: ElectIpInput,
    actorId: string | null,
  ): Promise<store.AssetExtensionRow> {
    const asset = await this.requireAsset(assetId);
    if (asset.isInvestmentProperty) {
      throw new IpModelReelectionError({
        assetCode: asset.code,
        currentModel: asset.ipModel ?? "unrecorded",
      });
    }
    if (asset.status !== "ACTIVE" && asset.status !== "FULLY_DEPRECIATED") {
      throw new IpModelReelectionError({
        assetCode: asset.code,
        currentModel: `${asset.status} (the live-register floor — a DISPOSED/WRITTEN_OFF asset never enters the IP class, INV-023)`,
      });
    }
    ipModelFloor(input.model);
    const elected = await store.electAssetIpModel({ assetId, model: input.model });
    if (elected === undefined) {
      throw new IpModelReelectionError({
        assetCode: asset.code,
        currentModel: "concurrently elected",
      });
    }
    await this.audit.record({
      action: "ifrs.ip_model_elected",
      entityType: "asset",
      entityId: assetId,
      actorId: actorId ?? undefined,
      after: {
        assetCode: elected.code,
        model: input.model,
        evidence: (input.evidence ?? "").trim() || null,
      },
    });
    return elected;
  }

  /** The IP fleet board (the per-property fleet with the carrying +
   * the last posted fair-value basis). */
  async listInvestmentProperty(): Promise<IpFleetRow[]> {
    const fleet = await store.listIpAssets();
    const rows: IpFleetRow[] = [];
    for (const asset of fleet) {
      const registerAsset = await faStore.findAssetById(asset.id);
      if (registerAsset === undefined) {
        throw new AssetExtensionNotFoundError(asset.id);
      }
      const lastRevaluation = await faStore.findLastPostedRevaluation(asset.id);
      rows.push({
        assetId: asset.id,
        code: asset.code,
        name: asset.name,
        nameAr: asset.nameAr,
        model: asset.ipModel ?? "cost",
        acquisitionDate: registerAsset.acquisitionDate,
        cost: asset.cost,
        accumulated: await faStore.assetAccumulated(asset.id),
        carrying: await faStore.assetNbv(asset.id),
        lastFairValueBasis:
          lastRevaluation === undefined
            ? null
            : new Decimal(lastRevaluation.newGrossValue)
                .minus(new Decimal(lastRevaluation.newAccumulated))
                .toFixed(4),
      });
    }
    return rows;
  }

  /**
   * THE FAIR-VALUE UPDATE — riding the EXISTING 026 REVALUATION
   * MACHINERY VERBATIM (the standing RevaluationService: draft + post
   * in one act, the BR-044 three-way mirror to REVALUATION_RESERVE —
   * never a second revaluation path; the recommended
   * draft-and-post-in-one-sitting flow). The fair_value-model property
   * ONLY: a cost-model property's carrying is the depreciation
   * machinery's own plane.
   */
  async updateInvestmentPropertyFairValue(
    assetId: string,
    input: IpFairValueInput,
    actorId: string | null,
  ): Promise<{
    asset: store.AssetExtensionRow;
    revaluation: {
      id: string;
      status: string;
      newGrossValue: string;
      newAccumulated: string;
      delta: string;
      journalEntryId: string | null;
    };
    journalEntryId: string;
    idempotentReplay: boolean;
  }> {
    const asset = await this.requireAsset(assetId);
    if (!asset.isInvestmentProperty || asset.ipModel !== "fair_value") {
      throw new IpFairValueNotAllowedError({
        assetCode: asset.code,
        model: asset.isInvestmentProperty ? (asset.ipModel ?? "cost") : "not investment property",
      });
    }
    // THE 026 SEAM (the 0250 §4 letter honored exactly): the standing
    // machinery's own draft + post — the frozen delta, the BR-041
    // category floor, the INV-013 idempotent source, the asset lock
    // checks, the 026 audit events all ride the standing service.
    const draft = await this.revaluations.createDraft({
      assetId,
      revaluationDate: input.revaluationDate,
      newGrossValue: input.newGrossValue,
      newAccumulated: input.newAccumulated,
      reason: input.reason,
      actorId,
    });
    const posted = await this.revaluations.post(draft.id, actorId);
    const after = await this.requireAsset(assetId);
    return {
      asset: after,
      revaluation: {
        id: posted.revaluation.id,
        status: posted.revaluation.status,
        newGrossValue: posted.revaluation.newGrossValue,
        newAccumulated: posted.revaluation.newAccumulated,
        delta: posted.revaluation.delta,
        journalEntryId: posted.revaluation.journalEntryId,
      },
      journalEntryId: posted.journalEntryId,
      idempotentReplay: posted.idempotentReplay,
    };
  }

  /**
   * THE IAS 40 DISCLOSURE DATA SHAPE — the additions/transfers/rental
   * income pack the W-295 contract renders: the per-property fleet
   * (with the carrying + the last posted fair-value basis), the
   * window's additions (the properties acquired inside the window),
   * the transfers-in (the audit trail's own election events), and the
   * rental income (the RENTAL_INCOME purpose account's posted lines —
   * the engine's own journals; the honest unmapped marker when the
   * tenant has not mapped the account).
   */
  async ipDisclosurePack(input: {
    fromDate: string;
    toDate: string;
  }): Promise<IpDisclosurePack> {
    const properties = await this.listInvestmentProperty();
    const additions = properties.filter((row) => {
      const date = row.acquisitionDate;
      return date >= input.fromDate && date <= input.toDate;
    });
    const additionsTotal = additions.reduce(
      (acc, row) => new Decimal(acc).plus(new Decimal(row.cost)).toFixed(4),
      "0.0000",
    );
    const transfersIn = await store.ipTransfersIn(input);
    const rentalIncome = await store.rentalIncomeTotal(input);
    return {
      fromDate: input.fromDate,
      toDate: input.toDate,
      properties,
      additions: additions.map((row) => ({
        assetId: row.assetId,
        code: row.code,
        name: row.name,
        nameAr: row.nameAr,
        acquisitionDate: row.acquisitionDate,
        cost: row.cost,
      })),
      additionsTotal,
      transfersIn,
      rentalIncome,
    };
  }
}
