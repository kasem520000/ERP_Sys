/**
 * PHASE-067 (W-303 — T-02, CR-43, L2-06/IFRS 3) — THE COMBINATION
 * WORKFLOW SERVICE: the IFRS 3 acquisition register's own application
 * service + THE PPA ALLOCATION WORKSHEET + THE SoD APPROVAL FLOOR (the
 * master plan's W-303 row; the work order's deliverable set):
 *
 * - `createCombination` — THE AUTHORING ACT: the IFRS 3 header (the
 *   acquirer + the acquiree as the 034 machinery's own group entities —
 *   never the same entity twice, never a non-member; the acquisition
 *   date; the consideration breakdown cash + equity + other + THE
 *   CONTINGENT CONSIDERATION per the IFRS 3.32 liability/equity class
 *   [the equity class NEVER remeasured after acquisition]; the NCI
 *   percentage at acquisition with the PARTIAL/FULL goodwill-method
 *   election) + **THE D-05 REQUIRES_VERIFICATION LAW: no combination
 *   without its cited acquisition agreement — the typed refusal, zero
 *   writes**. The row lands DRAFT with created_by = the author (the
 *   SoD anchor).
 * - `approveCombination` — THE APPROVAL ACT (DRAFT → APPROVED): **the
 *   SoD floor — the author of a combination can never be its approver**
 *   (the 0265 ifrs.combinations.approve authority's own law: arbitrary
 *   allocations distort goodwill; the CGU_SOD_REFUSED precedent
 *   verbatim — the typed rejection with ZERO residue, the row stays
 *   DRAFT, the guarded UPDATE never fires; a different approver
 *   approves the acquisition). The approval pair approved_by ⇔
 *   approved_at lands atomically with the move.
 * - `updateCombination` — the DRAFT-only header edit (an approved
 *   row's facts are frozen — corrections are new combinations; every
 *   floor re-proven over the merged shape).
 * - `retireCombination` — the terminal (DRAFT/APPROVED → RETIRED, an
 *   UPDATE never a delete — the D-03 register law; COMPLETED never
 *   retires — the posted facts ride the engine's own class).
 * - `addAllocation` — **THE PPA WORKSHEET'S OWN AUTHORING ACT**: the
 *   identifiable asset/liability at fair value (vs the acquiree's
 *   carrying amount) with its NOT-NULL source evidence (the D-05
 *   worksheet law at the line plane — the ecl_rates class verbatim: no
 *   fair value without its cited source). Lines append while the
 *   combination is DRAFT or APPROVED (the IFRS 3 measurement-period
 *   posture); a COMPLETED combination's worksheet is FROZEN (posted
 *   facts).
 * - `reverseAllocation` — **THE CORRECTION MODEL** (the D-03 ledger
 *   law): a correction is a REVERSAL row referencing the ORIGINAL line
 *   it negates — never an edit, never a delete; one reversal per line,
 *   the same combination only.
 * - `worksheet` — **THE WORKSHEET READ**: the header + the lines with
 *   their evidence citations + the net-identifiable-assets fold (the
 *   SQL's own SUM over the LIVE ORIGINAL lines) + the consideration
 *   total (Decimal-exact at 4dp) + the REQUIRES_VERIFICATION posture
 *   flag (a line floats until the approval act covers it; lines
 *   appended after the approval re-flag — the approver never saw them).
 *
 * The D-04 POSTING-ENGINE MONOPOLY holds: this service posts NOTHING —
 * the consideration → net identifiable assets → goodwill / bargain-
 * purchase entry (the G-85 shape) + the consolidation entry are the
 * W-304 engine's own acts (the journal_id/goodwill_record_id links are
 * the D-07 landing zone, populated by that writer — never here).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/combination.store";
import {
  CombinationAmountInvalidError,
  CombinationCodeConflictError,
  CombinationCodeInvalidError,
  CombinationContingentInvalidError,
  CombinationDateInvalidError,
  CombinationEvidenceRequiredError,
  CombinationNciInvalidError,
  CombinationNotFoundError,
  CombinationPartiesInvalidError,
  CombinationSodRefusedError,
  CombinationStatusInvalidError,
  PpaAllocationEvidenceRequiredError,
  PpaAllocationInvalidError,
  PpaAllocationNotFoundError,
  PpaAllocationStatusError,
  PpaReversalInvalidError,
} from "../domain/ifrs-errors";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register code's shape floor (0260 §1's varchar(40) + the uq
 * (tenant, code) pair's own tenant-unique reading). */
export const COMBINATION_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The canonical money shape: a nonnegative decimal with at most four
 * decimals and at most fifteen integer digits (numeric(19,4) — a
 * canonical decimal string, never a JS float; 0260 §1's
 * ck_business_combinations_amounts_nonnegative mirrored at the
 * service). */
const AMOUNT_SHAPE = /^\d{1,15}(?:\.\d{1,4})?$/;

/** The NCI band's own shape: 0..100 with at most two decimals
 * (numeric(5,2) — 0260 §1's ck_business_combinations_nci_band mirrored
 * at the service). */
const NCI_SHAPE = /^(100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/;

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The register code's own floor. */
export function combinationCodeFloor(code: string): string {
  const trimmed = code.trim();
  if (!COMBINATION_CODE_SHAPE.test(trimmed)) {
    throw new CombinationCodeInvalidError(trimmed);
  }
  return trimmed;
}

/** The uuid shape floor for the parties' refs (the composite FK's own
 * reading — the typed refusal at the seam, the constraint the final
 * belt). */
function combinationRefFloor(ref: string, field: string): string {
  if (!UUID_SHAPE.test(ref)) {
    throw new CombinationPartiesInvalidError(
      `the ${field} '${ref}' is not a uuid`,
    );
  }
  return ref;
}

/** The acquisition date's floor (a real ISO calendar date — the shape
 * + the real-calendar round-trip, never a guessed parse; the
 * provisions/ECL waves' own floor). */
export function combinationDateFloor(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new CombinationDateInvalidError(
      `the acquisition date '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new CombinationDateInvalidError(
      `the acquisition date '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return value;
}

/** The consideration amount's floor (the canonical money shape — never
 * negative, never over-scale, never a guessed default). */
export function combinationAmountFloor(amount: string, field: string): string {
  const trimmed = amount.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new CombinationAmountInvalidError(
      `the ${field} '${amount}' is not a nonnegative amount with at most four decimals (numeric(19,4))`,
    );
  }
  return trimmed;
}

/** **THE D-05 EVIDENCE FLOOR** at the acquisition plane — no
 * combination without its cited acquisition agreement (absent/blank/
 * over-long is the typed refusal, zero writes). */
export function combinationEvidenceFloor(
  evidence: string | null | undefined,
  code: string,
): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new CombinationEvidenceRequiredError(code);
  }
  return trimmed;
}

/** The contingent-consideration evidence floor (the IFRS 3.32 arm's own
 * citation — the same D-05 law at the floating-input plane). */
function contingentEvidenceFloor(
  evidence: string | null | undefined,
  code: string,
): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new CombinationContingentInvalidError(
      `the contingent consideration carries its cited evidence (the earn-out agreement, the SPA schedule — the combination '${code}')`,
    );
  }
  return trimmed;
}

/** **THE IFRS 3.32 CONTINGENT SHAPE** (0260 §1's
 * ck_business_combinations_contingent_shape mirrored at the service): a
 * nonzero contingent fair value carries its LIABILITY/EQUITY class +
 * its cited evidence; a zero contingent normalizes the pair to null
 * (never a class without an amount). The equity class is NEVER
 * remeasured after acquisition — the liability class remeasures at
 * W-305. */
export function combinationContingentFloor(input: {
  contingentConsiderationFv: string;
  contingentClass?: string | null;
  contingentEvidence?: string | null;
  code: string;
}): { contingentConsiderationFv: string; contingentClass: store.ContingentClass | null; contingentEvidence: string | null } {
  const fairValue = combinationAmountFloor(
    input.contingentConsiderationFv,
    "contingent consideration fair value",
  );
  if (new Decimal(fairValue).isZero()) {
    // A zero contingent consideration is the absent arm — never a
    // class without an amount.
    return { contingentConsiderationFv: fairValue, contingentClass: null, contingentEvidence: null };
  }
  if (input.contingentClass !== "LIABILITY" && input.contingentClass !== "EQUITY") {
    throw new CombinationContingentInvalidError(
      `the nonzero contingent fair value ${fairValue} carries its IFRS 3.32 class — LIABILITY or EQUITY (the equity class never remeasured after acquisition)`,
    );
  }
  return {
    contingentConsiderationFv: fairValue,
    contingentClass: input.contingentClass,
    contingentEvidence: contingentEvidenceFloor(input.contingentEvidence, input.code),
  };
}

/** **THE NCI BAND + THE GOODWILL-METHOD ELECTION** (0260 §1's
 * ck_business_combinations_nci_band +
 * ck_business_combinations_method_required_with_nci mirrored at the
 * service): 0..100 with at most two decimals, and a present NCI (> 0)
 * carries its PARTIAL/FULL election — never a guessed method. */
export function combinationNciFloor(input: {
  nciPercentageAtAcquisition?: string | null;
  goodwillMethod?: string | null;
}): { nciPercentageAtAcquisition: string | null; goodwillMethod: store.GoodwillMethod | null } {
  if ((input.nciPercentageAtAcquisition ?? null) === null) {
    return { nciPercentageAtAcquisition: null, goodwillMethod: goodwillMethodFloor(input.goodwillMethod) };
  }
  const trimmed = input.nciPercentageAtAcquisition!.trim();
  if (!NCI_SHAPE.test(trimmed)) {
    throw new CombinationNciInvalidError(
      `'${trimmed}' is not a 0..100 percentage with at most two decimals`,
    );
  }
  const method = goodwillMethodFloor(input.goodwillMethod);
  // THE ELECTION LAW (0260 §1's ck_business_combinations_method_
  // required_with_nci verbatim): the method is required only when an
  // NCI is PRESENT AND NONZERO (nci NULL or 0 → the method optional —
  // the migration's own letter, never a stricter invention).
  if (method === null && new Decimal(trimmed).greaterThan(0)) {
    throw new CombinationNciInvalidError(
      `a present NCI (${trimmed}%) carries its goodwill-method election — PARTIAL or FULL (never a guessed method; PARTIAL is consistent with the 066 register)`,
    );
  }
  return { nciPercentageAtAcquisition: trimmed, goodwillMethod: method };
}

function goodwillMethodFloor(method: string | null | undefined): store.GoodwillMethod | null {
  if ((method ?? null) === null) {
    return null;
  }
  if (method !== "PARTIAL" && method !== "FULL") {
    throw new CombinationNciInvalidError(
      `the goodwill method '${method}' is not on the election ladder (PARTIAL or FULL)`,
    );
  }
  return method;
}

/** The worksheet line's type floor (0260 §2's closed vocabulary). */
export function ppaTypeFloor(
  assetLiabilityType: string,
): asserts assetLiabilityType is store.PpaAllocationType {
  if (assetLiabilityType !== "ASSET" && assetLiabilityType !== "LIABILITY") {
    throw new PpaAllocationInvalidError(
      `the type '${assetLiabilityType}' is not the closed vocabulary (ASSET or LIABILITY — the identifiable asset/liability axis)`,
    );
  }
}

/** The worksheet line's amount floor (the canonical money shape, both
 * the carrying amount and the fair value — never negative, never
 * over-scale). */
export function ppaAmountFloor(amount: string, field: string): string {
  const trimmed = amount.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new PpaAllocationInvalidError(
      `the ${field} '${amount}' is not a nonnegative amount with at most four decimals (numeric(19,4))`,
    );
  }
  return trimmed;
}

/** **THE D-05 WORKSHEET LAW at the line plane** — no fair value without
 * its cited source (the ecl_rates class verbatim; zero writes). */
export function ppaEvidenceFloor(
  evidence: string | null | undefined,
  combinationId: string,
): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new PpaAllocationEvidenceRequiredError(combinationId);
  }
  return trimmed;
}

// -- the service --------------------------------------------------------------

/** The authoring act's input shape (the wire carries the loose zod
 * shape; the floors here hold the real validation). */
export interface CreateCombinationInput {
  code: string;
  acquirerEntityId: string;
  acquireeEntityId: string;
  acquisitionDate: string;
  description: string;
  cashConsideration: string;
  equityConsideration: string;
  otherConsideration: string;
  contingentConsiderationFv: string;
  contingentClass?: string | null;
  contingentEvidence?: string | null;
  currencyCode: string;
  nciPercentageAtAcquisition?: string | null;
  goodwillMethod?: string | null;
  sourceEvidence: string;
}

export interface UpdateCombinationInput {
  acquisitionDate?: string;
  description?: string;
  cashConsideration?: string;
  equityConsideration?: string;
  otherConsideration?: string;
  contingentConsiderationFv?: string;
  contingentClass?: string | null;
  contingentEvidence?: string | null;
  currencyCode?: string;
  nciPercentageAtAcquisition?: string | null;
  goodwillMethod?: string | null;
  sourceEvidence?: string;
}

/** The worksheet line's authoring input. */
export interface AddPpaAllocationInput {
  assetLiabilityType: string;
  description: string;
  carryingAmount: string;
  fairValue: string;
  sourceEvidence: string;
}

/** The correction's input (a REVERSAL row mirrors the negated line's
 * own type + amounts; the citation is the correction's own). */
export interface ReversePpaAllocationInput {
  evidence: string;
  description?: string | null;
}

/** The worksheet read's own shape — the W-304 posting engine's own
 * feed (the BR-114 completeness gate consumes this same fold). */
export interface CombinationWorksheet {
  combination: store.CombinationRow;
  /** The lines, time-ordered, each with its evidence citation + the
   * D-05 REQUIRES_VERIFICATION posture flag. */
  lines: readonly (store.PpaAllocationRow & { requiresVerification: boolean })[];
  /** The net-identifiable-assets fold (the SQL's own SUMs over the LIVE
   * ORIGINAL lines — never a mutated column). */
  totals: store.PpaTotals;
  /** The consideration total (cash + equity + other + the contingent
   * fair value — Decimal-exact at 4dp, never a JS float). */
  considerationTotal: string;
  /** True while any line's fair value is not yet covered by an
   * approval act (the worksheet surface's own posture marker). */
  requiresVerification: boolean;
}

@Injectable()
export class CombinationService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- the combination register (the authoring plane) ------------------------

  /**
   * THE AUTHORING ACT — the IFRS 3 header lands DRAFT with created_by =
   * the author (the SoD anchor; the approval is a DIFFERENT actor's act
   * on a DIFFERENT key).
   */
  async createCombination(
    input: CreateCombinationInput,
    actorId: string | null,
  ): Promise<store.CombinationRow> {
    const code = combinationCodeFloor(input.code);
    const acquirerEntityId = combinationRefFloor(input.acquirerEntityId, "acquirerEntityId");
    const acquireeEntityId = combinationRefFloor(input.acquireeEntityId, "acquireeEntityId");
    // THE PARTIES' LAW (0260 §1's own CHECK mirrored at the seam): the
    // acquirer ≠ the acquiree — a combination of an entity with itself
    // is no acquisition at all.
    if (acquirerEntityId === acquireeEntityId) {
      throw new CombinationPartiesInvalidError(
        "the acquirer and the acquiree are the SAME group entity (an acquisition needs two distinct parties)",
      );
    }
    // The parties are the 034 machinery's own members (the composite
    // FK's own reading — typed at the seam, A7 parity for the foreign
    // arm: unknown and non-member render identically).
    for (const [field, entityId] of [
      ["acquirerEntityId", acquirerEntityId],
      ["acquireeEntityId", acquireeEntityId],
    ] as const) {
      if (!(await store.groupEntityExists(entityId))) {
        throw new CombinationPartiesInvalidError(
          `the ${field} '${entityId}' is not a group entity of this tenant (the parties are the consolidation machinery's own members)`,
        );
      }
    }
    const acquisitionDate = combinationDateFloor(input.acquisitionDate);
    const cashConsideration = combinationAmountFloor(input.cashConsideration, "cash consideration");
    const equityConsideration = combinationAmountFloor(input.equityConsideration, "equity consideration");
    const otherConsideration = combinationAmountFloor(input.otherConsideration, "other consideration");
    const contingent = combinationContingentFloor({
      contingentConsiderationFv: input.contingentConsiderationFv,
      contingentClass: input.contingentClass ?? null,
      contingentEvidence: input.contingentEvidence ?? null,
      code,
    });
    const currencyCode = input.currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currencyCode)) {
      throw new CombinationAmountInvalidError(
        `the currency code '${input.currencyCode}' is not a 3-letter ISO 4217 code`,
      );
    }
    const nci = combinationNciFloor({
      nciPercentageAtAcquisition: input.nciPercentageAtAcquisition ?? null,
      goodwillMethod: input.goodwillMethod ?? null,
    });
    // THE D-05 LAW (the acquisition agreement citation — the typed
    // refusal without it, zero writes; the combination never lands
    // DRAFT unaudited).
    const sourceEvidence = combinationEvidenceFloor(input.sourceEvidence, code);
    const description = input.description.trim();
    if (description.length === 0 || description.length > 2_000) {
      throw new CombinationDateInvalidError(
        "the description is required (a nonempty description up to 2,000 characters — the acquisition's own narrative)",
      );
    }
    const existing = await store.findCombinationByCode(code);
    if (existing !== undefined) {
      throw new CombinationCodeConflictError(code);
    }
    const combination = await store.insertCombination({
      code,
      acquirerEntityId,
      acquireeEntityId,
      acquisitionDate,
      description,
      cashConsideration,
      equityConsideration,
      otherConsideration,
      contingentConsiderationFv: contingent.contingentConsiderationFv,
      contingentClass: contingent.contingentClass,
      contingentEvidence: contingent.contingentEvidence,
      currencyCode,
      nciPercentageAtAcquisition: nci.nciPercentageAtAcquisition,
      goodwillMethod: nci.goodwillMethod,
      sourceEvidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.combination_created",
      entityType: "business_combination",
      entityId: combination.id,
      actorId: actorId ?? undefined,
      after: {
        code: combination.code,
        acquirerEntityId: combination.acquirerEntityId,
        acquireeEntityId: combination.acquireeEntityId,
        acquisitionDate: combination.acquisitionDate,
        status: combination.status,
      },
    });
    return combination;
  }

  /**
   * THE APPROVAL ACT (DRAFT → APPROVED) — **THE SoD FLOOR**: the author
   * of a combination can never be its approver (the 0265
   * ifrs.combinations.approve authority's own law — arbitrary
   * allocations distort goodwill, so the approval is a different
   * person's act; the typed rejection with ZERO residue — the row stays
   * DRAFT, the guarded UPDATE never fires). The approval pair
   * approved_by ⇔ approved_at lands atomically with the move (0260 §1's
   * own CHECK — the act requires an authenticated approver by the pair
   * law; a system-authored row [created_by null] approves for any
   * actor — no author to separate from).
   */
  async approveCombination(id: string, actorId: string): Promise<store.CombinationRow> {
    const combination = await store.findCombinationById(id);
    if (combination === undefined) {
      throw new CombinationNotFoundError(id);
    }
    if (combination.status !== "DRAFT") {
      throw new CombinationStatusInvalidError(combination.status, "APPROVED");
    }
    // THE SoD FLOOR: the combination's OWN AUTHOR never approves what
    // they authored (a different approver holding
    // ifrs.combinations.approve approves the acquisition).
    if (combination.createdBy !== null && combination.createdBy === actorId) {
      throw new CombinationSodRefusedError({
        combinationId: id,
        createdBy: combination.createdBy,
        actorId,
      });
    }
    const approved = await store.approveCombination(id, actorId);
    if (approved === undefined) {
      // The guarded UPDATE's own belt (a concurrent status move): the
      // honest ladder verdict, never a fabricated success.
      throw new CombinationStatusInvalidError("DRAFT", "APPROVED");
    }
    await this.audit.record({
      action: "ifrs.combination_approved",
      entityType: "business_combination",
      entityId: id,
      actorId,
      before: { status: combination.status, version: combination.version },
      after: { status: approved.status, version: approved.version },
    });
    return approved;
  }

  /**
   * The DRAFT-only header edit (an approved row's facts are frozen —
   * corrections are new combinations; every floor re-proven over the
   * MERGED shape so the post-edit row passes them all).
   */
  async updateCombination(
    id: string,
    input: UpdateCombinationInput,
    actorId: string | null,
  ): Promise<store.CombinationRow> {
    const combination = await store.findCombinationById(id);
    if (combination === undefined) {
      throw new CombinationNotFoundError(id);
    }
    if (combination.status !== "DRAFT") {
      throw new CombinationStatusInvalidError(combination.status, "DRAFT (the header edit)");
    }
    // THE MERGE-AND-REVALIDATE LAW: the contingent shape + the NCI pair
    // validate over the post-edit row (0260 §1's CHECKs run over the
    // merged row — the floors never validate a half-row).
    const contingent = combinationContingentFloor({
      contingentConsiderationFv:
        input.contingentConsiderationFv ?? combination.contingentConsiderationFv,
      contingentClass:
        input.contingentClass === undefined
          ? combination.contingentClass
          : input.contingentClass,
      contingentEvidence:
        input.contingentEvidence === undefined
          ? combination.contingentEvidence
          : input.contingentEvidence,
      code: combination.code,
    });
    const nci = combinationNciFloor({
      nciPercentageAtAcquisition:
        input.nciPercentageAtAcquisition === undefined
          ? combination.nciPercentageAtAcquisition
          : input.nciPercentageAtAcquisition,
      goodwillMethod:
        input.goodwillMethod === undefined ? combination.goodwillMethod : input.goodwillMethod,
    });
    const acquisitionDate =
      input.acquisitionDate === undefined
        ? combination.acquisitionDate
        : combinationDateFloor(input.acquisitionDate);
    const cashConsideration =
      input.cashConsideration === undefined
        ? combination.cashConsideration
        : combinationAmountFloor(input.cashConsideration, "cash consideration");
    const equityConsideration =
      input.equityConsideration === undefined
        ? combination.equityConsideration
        : combinationAmountFloor(input.equityConsideration, "equity consideration");
    const otherConsideration =
      input.otherConsideration === undefined
        ? combination.otherConsideration
        : combinationAmountFloor(input.otherConsideration, "other consideration");
    const currencyCode =
      input.currencyCode === undefined
        ? combination.currencyCode
        : input.currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currencyCode)) {
      throw new CombinationAmountInvalidError(
        `the currency code '${input.currencyCode}' is not a 3-letter ISO 4217 code`,
      );
    }
    const description =
      input.description === undefined
        ? combination.description
        : input.description.trim();
    if (description.length === 0 || description.length > 2_000) {
      throw new CombinationDateInvalidError(
        "the description is required (a nonempty description up to 2,000 characters)",
      );
    }
    const sourceEvidence =
      input.sourceEvidence === undefined
        ? combination.sourceEvidence
        : combinationEvidenceFloor(input.sourceEvidence, combination.code);
    const updated = await store.updateCombination(id, {
      acquisitionDate,
      description,
      cashConsideration,
      equityConsideration,
      otherConsideration,
      contingentConsiderationFv: contingent.contingentConsiderationFv,
      contingentClass: contingent.contingentClass,
      contingentEvidence: contingent.contingentEvidence,
      currencyCode,
      nciPercentageAtAcquisition: nci.nciPercentageAtAcquisition,
      goodwillMethod: nci.goodwillMethod,
      sourceEvidence,
    });
    if (updated === undefined) {
      throw new CombinationStatusInvalidError(combination.status, "DRAFT (the header edit)");
    }
    await this.audit.record({
      action: "ifrs.combination_updated",
      entityType: "business_combination",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { version: combination.version },
      after: { version: updated.version },
    });
    return updated;
  }

  /** The terminal move (DRAFT/APPROVED → RETIRED — the D-03 register
   * law: the terminal is an UPDATE, never a delete; a retired
   * combination never re-enters the ladder; COMPLETED never retires —
   * the posted facts ride the engine's own class). */
  async retireCombination(
    id: string,
    actorId: string | null,
  ): Promise<store.CombinationRow> {
    const combination = await store.findCombinationById(id);
    if (combination === undefined) {
      throw new CombinationNotFoundError(id);
    }
    if (combination.status !== "DRAFT" && combination.status !== "APPROVED") {
      throw new CombinationStatusInvalidError(combination.status, "RETIRED");
    }
    const retired = await store.retireCombination(id);
    if (retired === undefined) {
      throw new CombinationStatusInvalidError(combination.status, "RETIRED");
    }
    await this.audit.record({
      action: "ifrs.combination_retired",
      entityType: "business_combination",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: combination.status, version: combination.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  async getCombination(id: string): Promise<store.CombinationRow> {
    const combination = await store.findCombinationById(id);
    if (combination === undefined) {
      throw new CombinationNotFoundError(id);
    }
    return combination;
  }

  async listCombinations(filter: {
    status?: string;
  }): Promise<store.CombinationRow[]> {
    if (filter.status !== undefined) {
      if (!["DRAFT", "APPROVED", "COMPLETED", "RETIRED"].includes(filter.status)) {
        throw new CombinationStatusInvalidError(filter.status, "the filter's own vocabulary");
      }
    }
    return store.listCombinations({
      ...(filter.status === undefined
        ? {}
        : { status: filter.status as store.CombinationStatus }),
    });
  }

  // -- THE PPA ALLOCATION WORKSHEET (the D-05 worksheet plane) ----------------

  /**
   * THE WORKSHEET'S OWN AUTHORING ACT — the identifiable asset/liability
   * at fair value (vs the acquiree's carrying amount) with its NOT-NULL
   * source evidence: **no fair value without its cited source — the
   * typed refusal, zero writes** (the ecl_rates class verbatim). Lines
   * append while DRAFT or APPROVED (the IFRS 3 measurement-period
   * posture); a COMPLETED combination's worksheet is FROZEN (posted
   * facts — the engine's own journals consumed the fold).
   */
  async addAllocation(
    combinationId: string,
    input: AddPpaAllocationInput,
    actorId: string | null,
  ): Promise<store.PpaAllocationRow> {
    // The worksheet's open-window guard (DRAFT/APPROVED — the IFRS 3
    // measurement-period posture; COMPLETED freezes, RETIRED closes).
    await this.requireOpenWorksheet(combinationId);
    ppaTypeFloor(input.assetLiabilityType);
    const description = input.description.trim();
    if (description.length === 0 || description.length > 2_000) {
      throw new PpaAllocationInvalidError(
        "the description is required (the identifiable asset/liability's own narrative, up to 2,000 characters)",
      );
    }
    const carryingAmount = ppaAmountFloor(input.carryingAmount, "carrying amount");
    const fairValue = ppaAmountFloor(input.fairValue, "fair value");
    // THE D-05 WORKSHEET LAW at the line plane — the typed refusal
    // without the citation, zero writes (never a fabricated fair value).
    const sourceEvidence = ppaEvidenceFloor(input.sourceEvidence, combinationId);
    const line = await store.insertPpaLine({
      combinationId,
      lineKind: "ORIGINAL",
      reversesLineId: null,
      assetLiabilityType: input.assetLiabilityType,
      description,
      carryingAmount,
      fairValue,
      sourceEvidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.ppa_allocation_added",
      entityType: "ppa_allocation",
      entityId: line.id,
      actorId: actorId ?? undefined,
      after: {
        combinationId,
        assetLiabilityType: line.assetLiabilityType,
        fairValue: line.fairValue,
        carryingAmount: line.carryingAmount,
      },
    });
    return line;
  }

  /**
   * THE CORRECTION MODEL (the D-03 ledger law): a correction is a
   * REVERSAL row referencing the ORIGINAL line it negates — never an
   * edit, never a delete; ONE reversal per line (never a reversal of a
   * reversal); the same combination only (a foreign line is the honest
   * not-found — A7 parity renders it identically). The corrected value
   * rides a NEW ORIGINAL line (the authoring act); the fold nets the
   * two.
   */
  async reverseAllocation(
    combinationId: string,
    lineId: string,
    input: ReversePpaAllocationInput,
    actorId: string | null,
  ): Promise<store.PpaAllocationRow> {
    // The worksheet's open-window guard (DRAFT/APPROVED — the IFRS 3
    // measurement-period posture; COMPLETED freezes, RETIRED closes).
    await this.requireOpenWorksheet(combinationId);
    const line = await store.findPpaLineById(lineId);
    if (line === undefined || line.combinationId !== combinationId) {
      // A7 parity: unknown and foreign lines render identically.
      throw new PpaAllocationNotFoundError(lineId);
    }
    if (line.lineKind !== "ORIGINAL") {
      throw new PpaReversalInvalidError(
        `the line '${lineId}' is itself a REVERSAL row (a reversal of a reversal is never the correction model — reverse the ORIGINAL it references)`,
      );
    }
    const existingReversal = await store.findReversalForLine(lineId);
    if (existingReversal !== undefined) {
      throw new PpaReversalInvalidError(
        `the line '${lineId}' is already negated by the REVERSAL row '${existingReversal.id}' (one reversal per line — the corrected value rides a new ORIGINAL line)`,
      );
    }
    const evidence = ppaEvidenceFloor(input.evidence, combinationId);
    const description =
      input.description === undefined || input.description === null
        ? `reversal of: ${line.description}`
        : input.description.trim();
    if (description.length === 0 || description.length > 2_000) {
      throw new PpaAllocationInvalidError(
        "the correction's description is required (up to 2,000 characters)",
      );
    }
    const reversal = await store.insertPpaLine({
      combinationId,
      lineKind: "REVERSAL",
      reversesLineId: lineId,
      // The REVERSAL row mirrors the negated line's own axis + figures —
      // a faithful negation record (the amounts are nonnegative by the
      // CHECK; the FOLD nets them by excluding the reversed ORIGINAL).
      assetLiabilityType: line.assetLiabilityType,
      description,
      carryingAmount: line.carryingAmount,
      fairValue: line.fairValue,
      sourceEvidence: evidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.ppa_allocation_reversed",
      entityType: "ppa_allocation",
      entityId: reversal.id,
      actorId: actorId ?? undefined,
      after: {
        combinationId,
        reversesLineId: lineId,
        negatedFairValue: line.fairValue,
      },
    });
    return reversal;
  }

  /**
   * THE WORKSHEET READ — the header + the lines with their citations +
   * the net-identifiable-assets fold (the SQL's own SUMs over the LIVE
   * ORIGINAL lines — the W-304 posting engine's own feed, the BR-114
   * completeness gate's source) + the consideration total + the
   * REQUIRES_VERIFICATION posture (a line floats until the approval act
   * covers it; lines appended after the approval re-flag — the
   * approver never saw them).
   */
  async worksheet(combinationId: string): Promise<CombinationWorksheet> {
    const combination = await store.findCombinationById(combinationId);
    if (combination === undefined) {
      throw new CombinationNotFoundError(combinationId);
    }
    const lines = await store.listPpaLinesWithVerification(combinationId);
    const totals = await store.foldPpaTotals(combinationId);
    const considerationTotal = new Decimal(combination.cashConsideration)
      .plus(new Decimal(combination.equityConsideration))
      .plus(new Decimal(combination.otherConsideration))
      .plus(new Decimal(combination.contingentConsiderationFv))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    return {
      combination,
      lines,
      totals,
      considerationTotal,
      requiresVerification: lines.some((line) => line.requiresVerification),
    };
  }

  /** The worksheet's open-window guard: lines append while DRAFT or
   * APPROVED (the IFRS 3 measurement-period posture); a COMPLETED
   * combination's worksheet is FROZEN (posted facts) and a RETIRED one
   * appends nothing. */
  private async requireOpenWorksheet(combinationId: string): Promise<store.CombinationRow> {
    const combination = await store.findCombinationById(combinationId);
    if (combination === undefined) {
      throw new CombinationNotFoundError(combinationId);
    }
    if (combination.status !== "DRAFT" && combination.status !== "APPROVED") {
      throw new PpaAllocationStatusError(combination.status);
    }
    return combination;
  }
}
