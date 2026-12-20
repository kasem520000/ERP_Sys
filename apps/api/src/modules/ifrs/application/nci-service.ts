/**
 * PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3) — THE NCI
 * SERVICE: the non-controlling-interest register's own application
 * service — **THE OWNERSHIP REGISTER (D-10 — the 0264 §3 group_entities
 * ADDITIVE COLUMNS)** + **THE NCI SHARE OF PROFIT AND EQUITY (the 034
 * presentation extension — ADDITIVE-ONLY)** + **THE PARTIAL-GOODWILL
 * ALLOCATION CONSISTENCY (the 066 register)** (the master plan's W-310
 * row; the W-307/W-308/W-309 register precedents verbatim — NO new
 * tables, NO new migrations, NO new permission keys: the wave over the
 * 0264 §3 columns + the 034 machinery's own folds + the 0260/066
 * registers).
 *
 * - `formalizeOwnership` — **THE OWNERSHIP FORMALIZATION ACT**: the
 *   per-member NCI percentage written through EXACTLY the three
 *   0264 §3 additive columns (`nci_percentage` + the D-05
 *   `ownership_evidence` citation + `ownership_formalized_at`) —
 *   **THE D-05 OWNERSHIP EVIDENCE LAW** (no formalized NCI without its
 *   cited ownership evidence — the shareholders'/register agreement;
 *   never a percentage by guesswork) + **THE DR-006 COMPLEMENT LAW**
 *   (`ownership_percent` stays the 034 machinery's own single ownership
 *   source — the NCI must be its EXACT complement, nci + ownership ==
 *   100 at the register's own 4dp) + **THE PARTIAL-GOODWILL CONSISTENCY
 *   GATE** (the acquiree of a COMPLETED PARTIAL-arm combination cannot
 *   formalize a drifted NCI — the 066 register's partial goodwill sits
 *   at the acquisition-time ownership split; a read-only probe refusing
 *   typed with ZERO residue) + the band floor (strictly between 0 and
 *   100 — a 0% NCI is no formalization at all, a 100% NCI is not a
 *   group member).
 * - `revokeOwnership` — the honest return to the not-yet-formalized
 *   NULL state (the three columns back to NULL — never a fabricated
 *   zero; the no-op refusal when nothing is formalized).
 * - `consolidatedSplit` — **THE NCI SHARE OF PROFIT AND EQUITY** — the
 *   consolidated statements' ownership split computed READ-ONLY over
 *   the 034 machinery's OWN folds (the LATEST COMPLETED run's immutable
 *   snapshot: the member extracts + the frozen elimination set + the
 *   consolidated line set — never a second fold, never a write,
 *   ADDITIVE-ONLY presentation): per member, NCI share = (1 −
 *   ownership%) × the member's contribution fold (its own translated
 *   statement), the parent share at 4dp HALF_UP and the NCI leg the
 *   EXACT complement (the W-304 house ladder law); the elimination set
 *   rides the GROUP plane (the parent's consolidation books — INV-026's
 *   own mechanics) presented as its own 100%-group row; the split
 *   reconciles: Σ parent shares + Σ NCI shares + the eliminations
 *   effect == the consolidated fold's own totals.
 * - `goodwillConsistencyBoard` — **THE PARTIAL-GOODWILL CONSISTENCY
 *   PROBE** (read-only): every COMPLETED PARTIAL-election combination
 *   re-derived through the W-304 pure fold (the PPA ledger's own
 *   net-identifiable-assets SUM → the goodwill the PARTIAL arm implies)
 *   and reconciled against the 066 `goodwill_records` register's own
 *   gross + the group_entities formalized ownership — the verdicts
 *   (CONSISTENT / INCONSISTENT / NOT_FORMALIZED / NO_GOODWILL_RECORD)
 *   listed, never fabricated.
 * - `ownershipBoard`/`ownershipRow` — the ownership board (the
 *   per-entity ownership list with its evidence) + the single read (A7
 *   parity: unknown and foreign render identically under RLS).
 *
 * **THE ADDITIVE-COLUMN LAW**: every write in this service touches
 * EXACTLY the three 0264 §3 columns (plus the standing bookkeeping) —
 * `ownership_percent` and every other group_entities fact are the 034
 * machinery's own; this service NEVER writes them.
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import type {
  ConsolidatedLine,
  EliminationEffectLine,
  MemberExtractLine,
} from "../../consolidation/application/consolidation-math";
import {
  NciConsolidationRunNotFoundError,
  NciGoodwillInconsistentError,
  NciGroupEntityNotFoundError,
  NciGroupEntityStatusInvalidError,
  NciOwnershipComplementError,
  NciOwnershipEvidenceRequiredError,
  NciOwnershipInputInvalidError,
  NciOwnershipNotFormalizedError,
} from "../domain/ifrs-errors";
import { foldPpaTotals } from "../infrastructure/combination.store";
import { findGoodwillById } from "../infrastructure/goodwill.store";
import * as store from "../infrastructure/nci.store";
import { computeCombinationEntry } from "./combination-posting-service";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The canonical NCI-percentage shape (a percentage at most four
 * decimals — the numeric(7,4) column's own reading, never a JS float). */
export const NCI_PERCENTAGE_SHAPE = /^\d{1,3}(?:\.\d{1,4})?$/;

/** The ownership-evidence citation's own band (the 0264 §3 text column's
 * service floor — the D-05 law's own length). */
export const NCI_EVIDENCE_MAX_LENGTH = 2_000;

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip proof, never a guessed parse). */
const ISO_DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** The formalized NCI percentage floor: the canonical shape + strictly
 * BETWEEN 0 and 100 (a 0% NCI is no formalization at all — the honest
 * NULL is the register's own state; a 100% NCI is not a group member). */
export function nciPercentageFloor(value: string): string {
  const trimmed = value.trim();
  if (!NCI_PERCENTAGE_SHAPE.test(trimmed)) {
    throw new NciOwnershipInputInvalidError(
      `the NCI percentage '${value}' must be a canonical percentage (at most four decimals, e.g. 20 or 12.5000)`,
    );
  }
  const parsed = new Decimal(trimmed);
  if (parsed.lessThanOrEqualTo(0) || parsed.greaterThanOrEqualTo(100)) {
    throw new NciOwnershipInputInvalidError(
      `the NCI percentage '${value}' must sit strictly between 0 and 100 (a 0% NCI is no formalization at all — the honest NULL is the register's own state; a 100% NCI is not a group member)`,
    );
  }
  return trimmed;
}

/** **THE D-05 OWNERSHIP EVIDENCE FLOOR** — no formalized NCI without its
 * cited ownership evidence (the trimmed citation; the length band is the
 * input floor, the emptiness the evidence law's own typed refusal). */
export function nciEvidenceFloor(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new NciOwnershipEvidenceRequiredError();
  }
  if (trimmed.length > NCI_EVIDENCE_MAX_LENGTH) {
    throw new NciOwnershipInputInvalidError(
      `the ownership evidence citation carries at most ${NCI_EVIDENCE_MAX_LENGTH} characters`,
    );
  }
  return trimmed;
}

/** The formalization date's ISO floor (the evidence's own business
 * date; never a guessed parse). */
function nciIsoDateFloor(value: string): string {
  const trimmed = value.trim();
  if (!ISO_DATE_SHAPE.test(trimmed)) {
    throw new NciOwnershipInputInvalidError(
      `the formalization date '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new NciOwnershipInputInvalidError(
      `the formalization date '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return trimmed;
}

// -- the pure NCI split math (the 034 presentation extension) ------------------

function to4(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

/** The P&L law (the machinery's own account vocabulary): profit =
 * Σ REVENUE (credit − debit) − Σ EXPENSE (debit − credit). */
function foldProfit(
  lines: readonly { accountType: string; amounts: { debit: string; credit: string } }[],
): string {
  let profit = new Decimal(0);
  for (const line of lines) {
    const type = line.accountType.toUpperCase();
    if (type === "REVENUE") {
      profit = profit.plus(new Decimal(line.amounts.credit).minus(new Decimal(line.amounts.debit)));
    } else if (type === "EXPENSE") {
      profit = profit.minus(new Decimal(line.amounts.debit).minus(new Decimal(line.amounts.credit)));
    }
  }
  return to4(profit);
}

/** The net-assets law (the balance-sheet measure): net assets =
 * Σ ASSET (debit − credit) − Σ LIABILITY (debit − credit) — the equity
 * accounts' own balance is the identity's other side, never folded here. */
function foldNetAssets(
  lines: readonly { accountType: string; amounts: { debit: string; credit: string } }[],
): string {
  let netAssets = new Decimal(0);
  for (const line of lines) {
    const type = line.accountType.toUpperCase();
    if (type === "ASSET") {
      netAssets = netAssets.plus(new Decimal(line.amounts.debit).minus(new Decimal(line.amounts.credit)));
    } else if (type === "LIABILITY") {
      // a liability's BALANCE is its credit side (cr − dr) — the net
      // assets subtract the liability balance, never the debit leg.
      netAssets = netAssets.minus(
        new Decimal(line.amounts.credit).minus(new Decimal(line.amounts.debit)),
      );
    }
  }
  return to4(netAssets);
}

/** One member's own split inputs (the 034 snapshot's member meta joined
 * with the ownership register's formalized columns). */
export interface NciSplitMemberInput {
  memberTenantId: string;
  memberName: string | null;
  /** The 034 machinery's own ownership source (presentation-carried). */
  ownershipPercent: string | null;
  /** The formalized NCI (the 0264 §3 columns; NULL = not yet
   * formalized — the honest state, never a fabricated split). */
  nciPercentage: string | null;
}

/** One member's split row (the presentation's own contract — every
 * figure a canonical 4dp string). */
export interface NciSplitMemberRow {
  memberTenantId: string;
  memberName: string | null;
  ownershipPercent: string | null;
  nciPercentage: string | null;
  formalized: boolean;
  /** The member's own P&L net in the consolidated fold (group currency). */
  profitContribution: string;
  /** The member's own net assets in the fold (group currency). */
  equityContribution: string;
  parentShareOfProfit: string;
  nciShareOfProfit: string;
  parentShareOfEquity: string;
  nciShareOfEquity: string;
}

/** The split presentation's whole contract (the API envelope's shape). */
export interface NciSplitResult {
  members: NciSplitMemberRow[];
  /** The frozen elimination set's own effect — the GROUP plane (the
   * parent's consolidation books, INV-026's own mechanics: the
   * elimination journals are part of the consolidated universe, posted
   * in the parent's books) — presented as its own 100%-group row,
   * never attributed to a member by guesswork. */
  eliminations: { profitEffect: string; netAssetEffect: string };
  totals: {
    consolidatedProfit: string;
    consolidatedEquity: string;
    parentShareOfProfit: string;
    nciShareOfProfit: string;
    parentShareOfEquity: string;
    nciShareOfEquity: string;
  };
  /** **THE INV-026 EXTENSION** (the reconciliation the split carries):
   * Σ parent shares + Σ NCI shares + the eliminations effect == the
   * consolidated fold's own totals — the ownership split never drifts
   * from the machinery's own INV-026 fold (a FAIL is the honest
   * verdict, never a silent drift). */
  reconciliation: {
    profitStatus: "PASS" | "FAIL";
    equityStatus: "PASS" | "FAIL";
    profitLeft: string;
    profitRight: string;
    equityLeft: string;
    equityRight: string;
  };
}

/** **THE NCI SPLIT** — the pure presentation fold (Decimal-exact at 4dp
 * HALF_UP; exported for the unit battery + the INV-026 extension suite):
 * per member, the parent share = the contribution × the parent's
 * percentage at 4dp HALF_UP, the NCI leg the EXACT COMPLEMENT (the
 * W-304 house ladder law — the last row absorbs the rounding remainder,
 * parent + NCI == the contribution EXACTLY, never a rounding residual);
 * a member without a formalized NCI presents wholly at the parent's
 * share with the honest `formalized: false` marker (never a fabricated
 * split); the eliminations ride the group plane as their own row; the
 * reconciliation ties the split back to the machinery's own
 * consolidated fold. */
export function computeNciSplit(input: {
  members: readonly NciSplitMemberInput[];
  memberExtracts: readonly MemberExtractLine[];
  eliminations: readonly EliminationEffectLine[];
  consolidated: readonly ConsolidatedLine[];
}): NciSplitResult {
  const extractsByMember = new Map<string, MemberExtractLine[]>();
  for (const line of input.memberExtracts) {
    const bucket = extractsByMember.get(line.memberTenantId) ?? [];
    bucket.push(line);
    extractsByMember.set(line.memberTenantId, bucket);
  }

  const memberRows: NciSplitMemberRow[] = [];
  let parentProfitTotal = new Decimal(0);
  let nciProfitTotal = new Decimal(0);
  let parentEquityTotal = new Decimal(0);
  let nciEquityTotal = new Decimal(0);

  for (const member of input.members) {
    const lines = extractsByMember.get(member.memberTenantId) ?? [];
    const profitContribution = new Decimal(foldProfit(lines));
    const equityContribution = new Decimal(foldNetAssets(lines));
    const formalized = member.nciPercentage !== null;
    let parentProfit: Decimal;
    let nciProfit: Decimal;
    let parentEquity: Decimal;
    let nciEquity: Decimal;
    if (formalized) {
      // THE COMPLEMENT LAW: the parent share rounds at 4dp HALF_UP, the
      // NCI leg takes the exact complement (parent + NCI == the
      // contribution EXACTLY — never a rounding residual line).
      const parentFactor = new Decimal(100).minus(new Decimal(member.nciPercentage!)).dividedBy(100);
      parentProfit = profitContribution.times(parentFactor).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      nciProfit = profitContribution.minus(parentProfit);
      parentEquity = equityContribution.times(parentFactor).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      nciEquity = equityContribution.minus(parentEquity);
    } else {
      parentProfit = profitContribution;
      nciProfit = new Decimal(0);
      parentEquity = equityContribution;
      nciEquity = new Decimal(0);
    }
    parentProfitTotal = parentProfitTotal.plus(parentProfit);
    nciProfitTotal = nciProfitTotal.plus(nciProfit);
    parentEquityTotal = parentEquityTotal.plus(parentEquity);
    nciEquityTotal = nciEquityTotal.plus(nciEquity);
    memberRows.push({
      memberTenantId: member.memberTenantId,
      memberName: member.memberName,
      ownershipPercent: member.ownershipPercent,
      nciPercentage: member.nciPercentage,
      formalized,
      profitContribution: to4(profitContribution),
      equityContribution: to4(equityContribution),
      parentShareOfProfit: to4(parentProfit),
      nciShareOfProfit: to4(nciProfit),
      parentShareOfEquity: to4(parentEquity),
      nciShareOfEquity: to4(nciEquity),
    });
  }

  // THE ELIMINATION CLASSIFICATION LAW: the frozen elimination set
  // carries account codes, not types — the classification rides the
  // machinery's OWN fold (the member extracts' + the consolidated
  // line set's own account types, exactly the classification the
  // consolidated fold itself folds by; an account the fold never
  // classified folds as unclassified on BOTH sides — the identity
  // holds symmetrically, never a guessed type).
  const typeByCode = new Map<string, string>();
  for (const line of input.memberExtracts) {
    typeByCode.set(line.accountCode, line.accountType);
  }
  for (const line of input.consolidated) {
    if (line.accountType !== "") {
      typeByCode.set(line.accountCode, line.accountType);
    }
  }
  const classifiedEliminations = input.eliminations.map((line) => ({
    accountType: typeByCode.get(line.accountCode) ?? "",
    amounts: line.amounts,
  }));

  const eliminationsProfit = new Decimal(foldProfit(classifiedEliminations));
  const eliminationsNetAssets = new Decimal(foldNetAssets(classifiedEliminations));
  const consolidatedProfit = new Decimal(foldProfit(input.consolidated));
  const consolidatedEquity = new Decimal(foldNetAssets(input.consolidated));

  const profitLeft = parentProfitTotal.plus(nciProfitTotal).plus(eliminationsProfit);
  const equityLeft = parentEquityTotal.plus(nciEquityTotal).plus(eliminationsNetAssets);

  return {
    members: memberRows,
    eliminations: {
      profitEffect: to4(eliminationsProfit),
      netAssetEffect: to4(eliminationsNetAssets),
    },
    totals: {
      consolidatedProfit: to4(consolidatedProfit),
      consolidatedEquity: to4(consolidatedEquity),
      parentShareOfProfit: to4(parentProfitTotal),
      nciShareOfProfit: to4(nciProfitTotal),
      parentShareOfEquity: to4(parentEquityTotal),
      nciShareOfEquity: to4(nciEquityTotal),
    },
    reconciliation: {
      profitStatus: profitLeft.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).equals(
        consolidatedProfit.toDecimalPlaces(4, Decimal.ROUND_HALF_UP),
      )
        ? "PASS"
        : "FAIL",
      equityStatus: equityLeft.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).equals(
        consolidatedEquity.toDecimalPlaces(4, Decimal.ROUND_HALF_UP),
      )
        ? "PASS"
        : "FAIL",
      profitLeft: to4(profitLeft),
      profitRight: to4(consolidatedProfit),
      equityLeft: to4(equityLeft),
      equityRight: to4(consolidatedEquity),
    },
  };
}

// -- the application service ---------------------------------------------------

/** The 034 snapshot's own shape as the split presentation reads it
 * (the machinery's immutable fold — read-only, never re-derived). */
interface SnapshotFold {
  runId: string;
  groupId: string;
  fiscalPeriodId: string;
  periodEndDate: string;
  group: { name: string; nameAr: string; baseCurrency: string };
  members: { memberTenantId: string; memberName: string | null; ownershipPercent: string }[];
  memberExtracts: MemberExtractLine[];
  eliminations: EliminationEffectLine[];
  consolidated: ConsolidatedLine[];
  inv026: { status: "PASS" | "FAIL" };
}

/** The consolidated-split presentation's whole API contract (the
 * machinery's own snapshot meta + the split + the reconciliation). */
export interface NciSplitPresentation {
  runId: string;
  groupId: string;
  groupName: string;
  fiscalPeriodId: string;
  periodEndDate: string;
  baseCurrency: string;
  inv026: { status: "PASS" | "FAIL" };
  split: NciSplitResult;
}

/** One partial-goodwill consistency verdict row (the read-only probe's
 * own contract — the board NEVER writes). */
export interface NciGoodwillConsistencyRow {
  combinationId: string;
  code: string;
  acquisitionDate: string;
  acquireeEntityId: string;
  /** The W-304 pure fold's own arm verdict (PARTIAL only when the
   * acquisition-time NCI > 0 — the election alone never fabricates the
   * arm). */
  arm: "PARTIAL" | "FULL";
  nciAtAcquisition: string | null;
  /** The W-304 fold's recomputed goodwill (the PARTIAL arm's own
   * figure — the 066 register's landing zone's own expectation). */
  computedGoodwill: string;
  computedNciShare: string;
  /** The 066 register's own gross (null = no record — the bargain arm). */
  registerGoodwill: string | null;
  goodwillVerdict: "CONSISTENT" | "INCONSISTENT" | "NO_GOODWILL_RECORD";
  acquiree: {
    ownershipPercent: string | null;
    nciPercentage: string | null;
    formalized: boolean;
  };
  ownershipVerdict: "CONSISTENT" | "NOT_FORMALIZED" | "INCONSISTENT";
}

@Injectable()
export class NciService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /**
   * **THE OWNERSHIP FORMALIZATION ACT** (D-05/D-10): the three 0264 §3
   * additive columns — the D-05 evidence law + the DR-006 complement law
   * + the partial-goodwill consistency gate all run BEFORE the guarded
   * UPDATE (the typed refusals carry ZERO residue — no column moves).
   */
  async formalizeOwnership(
    entityId: string,
    input: {
      nciPercentage: string;
      ownershipEvidence: string;
      ownershipFormalizedAt?: string | null;
    },
    actorId: string | null,
  ): Promise<store.NciOwnershipRow> {
    const nciPercentage = nciPercentageFloor(input.nciPercentage);
    const ownershipEvidence = nciEvidenceFloor(input.ownershipEvidence);
    const ownershipFormalizedAt =
      input.ownershipFormalizedAt === undefined || input.ownershipFormalizedAt === null
        ? null
        : nciIsoDateFloor(input.ownershipFormalizedAt);

    const row = await store.findOwnershipRow(entityId);
    if (row === undefined) throw new NciGroupEntityNotFoundError(entityId);
    if (row.status !== "ACTIVE") {
      throw new NciGroupEntityStatusInvalidError({ entityId, status: row.status });
    }

    // **THE DR-006 COMPLEMENT LAW**: ownership_percent stays the single
    // ownership source — the NCI must be its exact complement at the
    // register's own 4dp (never a re-stated ownership fact).
    const expectedNci = new Decimal(100)
      .minus(new Decimal(row.ownershipPercent))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    if (!new Decimal(nciPercentage).equals(expectedNci)) {
      throw new NciOwnershipComplementError({
        entityId,
        ownershipPercent: row.ownershipPercent,
        nciPercentage,
      });
    }

    // **THE PARTIAL-GOODWILL CONSISTENCY GATE** (read-only probe): the
    // acquiree of a COMPLETED PARTIAL-arm combination cannot formalize
    // a drifted NCI — the 066 register's partial goodwill sits at the
    // acquisition-time ownership split.
    const combinations = await store.listCompletedPartialCombinationsForAcquiree(entityId);
    for (const combination of combinations) {
      const nciAtAcquisition =
        combination.nciPercentageAtAcquisition === null
          ? new Decimal(0)
          : new Decimal(combination.nciPercentageAtAcquisition);
      if (nciAtAcquisition.greaterThan(0) && !new Decimal(nciPercentage).equals(nciAtAcquisition)) {
        throw new NciGoodwillInconsistentError({
          entityId,
          combinationId: combination.id,
          combinationCode: combination.code,
          nciAtAcquisition: combination.nciPercentageAtAcquisition ?? "0.0000",
          nciPercentage,
        });
      }
    }

    const updated = await store.formalizeGroupEntityOwnership(entityId, {
      nciPercentage,
      ownershipEvidence,
      ownershipFormalizedAt,
    });
    if (updated === undefined) {
      // The guarded WHERE missed (a concurrent status move) — the honest
      // re-read verdict, never a fabricated success.
      const reRead = await store.findOwnershipRow(entityId);
      if (reRead === undefined) throw new NciGroupEntityNotFoundError(entityId);
      throw new NciGroupEntityStatusInvalidError({ entityId, status: reRead.status });
    }
    await this.audit.record({
      action: "ifrs.nci_ownership_formalized",
      entityType: "group_entity",
      entityId,
      actorId: actorId ?? undefined,
      after: {
        nciPercentage: updated.nciPercentage,
        ownershipEvidence: updated.ownershipEvidence,
        ownershipFormalizedAt: updated.ownershipFormalizedAt,
        groupId: updated.groupId,
        memberTenantId: updated.memberTenantId,
      },
    });
    return updated;
  }

  /**
   * **THE REVOKE ACT** — the honest return to the not-yet-formalized
   * NULL state (EXACTLY the three columns back to NULL; the no-op
   * refusal when nothing is formalized — never a fabricated zero).
   */
  async revokeOwnership(entityId: string, actorId: string | null): Promise<store.NciOwnershipRow> {
    const row = await store.findOwnershipRow(entityId);
    if (row === undefined) throw new NciGroupEntityNotFoundError(entityId);
    if (row.nciPercentage === null) {
      throw new NciOwnershipNotFormalizedError(entityId);
    }
    const updated = await store.revokeGroupEntityOwnership(entityId);
    if (updated === undefined) {
      const reRead = await store.findOwnershipRow(entityId);
      if (reRead === undefined) throw new NciGroupEntityNotFoundError(entityId);
      if (reRead.nciPercentage !== null) {
        throw new NciGroupEntityStatusInvalidError({ entityId, status: reRead.status });
      }
      return reRead;
    }
    await this.audit.record({
      action: "ifrs.nci_ownership_revoked",
      entityType: "group_entity",
      entityId,
      actorId: actorId ?? undefined,
      after: {
        nciPercentage: null,
        groupId: updated.groupId,
        memberTenantId: updated.memberTenantId,
      },
    });
    return updated;
  }

  /** **THE OWNERSHIP BOARD** — the per-entity ownership list with its
   * evidence (the board NEVER writes). */
  async ownershipBoard(groupId?: string): Promise<store.NciOwnershipRow[]> {
    return store.listOwnershipBoard(groupId);
  }

  /** The single register row read (A7 parity). */
  async ownershipRow(entityId: string): Promise<store.NciOwnershipRow> {
    const row = await store.findOwnershipRow(entityId);
    if (row === undefined) throw new NciGroupEntityNotFoundError(entityId);
    return row;
  }

  /**
   * **THE NCI SHARE OF PROFIT AND EQUITY** — the consolidated
   * statements' ownership split computed READ-ONLY over the 034
   * machinery's OWN folds (the latest COMPLETED run's immutable
   * snapshot — the same reading the standing statement contracts ride;
   * never a second fold, never a write: ADDITIVE-ONLY presentation).
   * The ownership register's formalized columns join the snapshot's
   * member meta; the eliminations ride the group plane as their own
   * row; the reconciliation ties the split to the consolidated fold's
   * own totals (the INV-026 extension).
   */
  async consolidatedSplit(
    groupId: string,
    fiscalPeriodId: string,
  ): Promise<NciSplitPresentation> {
    const run = await store.findLatestCompletedSnapshot(groupId, fiscalPeriodId);
    if (run === undefined) {
      throw new NciConsolidationRunNotFoundError({ groupId, fiscalPeriodId });
    }
    const snapshot = run.snapshot as SnapshotFold;
    const ownershipRows = await store.listOwnershipBoard(groupId);
    const ownershipByMember = new Map(ownershipRows.map((row) => [row.memberTenantId, row]));

    const members: NciSplitMemberInput[] = snapshot.members.map((member) => {
      const ownership = ownershipByMember.get(member.memberTenantId);
      return {
        memberTenantId: member.memberTenantId,
        memberName: member.memberName,
        ownershipPercent: ownership?.ownershipPercent ?? member.ownershipPercent,
        nciPercentage: ownership?.nciPercentage ?? null,
      };
    });

    return {
      runId: run.id,
      groupId,
      groupName: snapshot.group.name,
      fiscalPeriodId,
      periodEndDate: snapshot.periodEndDate,
      baseCurrency: snapshot.group.baseCurrency,
      inv026: { status: snapshot.inv026.status },
      split: computeNciSplit({
        members,
        memberExtracts: snapshot.memberExtracts,
        eliminations: snapshot.eliminations,
        consolidated: snapshot.consolidated,
      }),
    };
  }

  /**
   * **THE PARTIAL-GOODWILL CONSISTENCY BOARD** — the read-only probe:
   * every COMPLETED PARTIAL-election combination re-derived through the
   * W-304 pure fold (the PPA ledger's own net-identifiable-assets SUM →
   * the goodwill the arm implies) reconciled against the 066 register's
   * own gross + the group_entities formalized ownership (the verdicts
   * listed, never fabricated; the WRITE-side gate refuses the drifted
   * formalization typed — NCI_GOODWILL_INCONSISTENT — with zero
   * residue).
   */
  async goodwillConsistencyBoard(): Promise<NciGoodwillConsistencyRow[]> {
    const combinations = await store.listCompletedPartialCombinations();
    const rows: NciGoodwillConsistencyRow[] = [];
    for (const combination of combinations) {
      const totals = await foldPpaTotals(combination.id);
      const computation = computeCombinationEntry({
        cashConsideration: combination.cashConsideration,
        equityConsideration: combination.equityConsideration,
        otherConsideration: combination.otherConsideration,
        contingentConsiderationFv: combination.contingentConsiderationFv,
        assetsFv: totals.assetsFv,
        liabilitiesFv: totals.liabilitiesFv,
        netIdentifiableAssets: totals.netIdentifiableAssets,
        nciPercentageAtAcquisition: combination.nciPercentageAtAcquisition,
        goodwillMethod: "PARTIAL",
      });

      let registerGoodwill: string | null = null;
      let goodwillVerdict: NciGoodwillConsistencyRow["goodwillVerdict"] = "NO_GOODWILL_RECORD";
      if (combination.goodwillRecordId !== null) {
        const record = await findGoodwillById(combination.goodwillRecordId);
        registerGoodwill = record?.grossAmount ?? null;
        goodwillVerdict =
          registerGoodwill !== null &&
          new Decimal(registerGoodwill).equals(new Decimal(computation.goodwill))
            ? "CONSISTENT"
            : "INCONSISTENT";
      }

      const acquiree = await store.findOwnershipRow(combination.acquireeEntityId);
      const formalized = acquiree?.nciPercentage != null;
      let ownershipVerdict: NciGoodwillConsistencyRow["ownershipVerdict"] = "NOT_FORMALIZED";
      if (formalized && combination.nciPercentageAtAcquisition !== null) {
        ownershipVerdict = new Decimal(acquiree!.nciPercentage!).equals(
          new Decimal(combination.nciPercentageAtAcquisition),
        )
          ? "CONSISTENT"
          : "INCONSISTENT";
      }

      rows.push({
        combinationId: combination.id,
        code: combination.code,
        acquisitionDate: combination.acquisitionDate,
        acquireeEntityId: combination.acquireeEntityId,
        arm: computation.arm,
        nciAtAcquisition: combination.nciPercentageAtAcquisition,
        computedGoodwill: computation.goodwill,
        computedNciShare: computation.nciShare,
        registerGoodwill,
        goodwillVerdict,
        acquiree: {
          ownershipPercent: acquiree?.ownershipPercent ?? null,
          nciPercentage: acquiree?.nciPercentage ?? null,
          formalized,
        },
        ownershipVerdict,
      });
    }
    return rows;
  }
}
