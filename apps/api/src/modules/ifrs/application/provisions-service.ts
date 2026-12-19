/**
 * PHASE-066 (W-292 — T-07, CR-42, L2-11/IAS 37) — THE PROVISIONS +
 * CONTINGENCIES SERVICE: the IAS 37 register's own application service +
 * **THE BR-110 PRESENT-OBLIGATION CHECKLIST GATE** + **THE D-03
 * APPEND-ONLY MOVEMENT LEDGER** + **THE D-06 MANUAL-FALLBACK
 * TIME-RELEASE SCHEDULE** + **THE D-14 WARRANTY DERIVATION** + the
 * disclosure-only contingencies register (the master plan's W-292 row;
 * the work order's deliverable A). THE POSTING-ENGINE MONOPOLY (D-04):
 * every provision posting — the recognition addition, the use, the
 * release rows, the reversal mirrors — rides the STANDING PostingService
 * (ADR-0006/0007 — never a second posting path, never a direct journal
 * INSERT); the source keys are INV-013-idempotent
 * (`provision:{id}:recognize` · `…:release_{seq}` single-use per row
 * [the fee_{seq} house precedent] · `…:move_{ordinal}` — every
 * movement row's own single-use key at the ledger's count+1 ordinal
 * [the consume_{seq} house precedent — the 0011 operation-shape band
 * `^[a-z_][a-z0-9_]{1,29}$` forbids the uuid's hyphens, the count+1
 * ordinal the unique-per-row spelling; caught live at this wave's
 * first DB run], minted in the SAME ambient transaction).
 *
 * - `createProvision` — THE AUTHORING ACT: the closed IAS 37 taxonomy
 *   (warranty/litigation/onerous-contract/restructuring/other), the
 *   documented measurement basis + the measured amount, the
 *   recognition checklist trio (present obligation / probable outflow
 *   / reliable estimate — recorded booleans, COMPLETE only when all
 *   three are true; the DRAFT row may carry an incomplete trio — the
 *   gate fires at the recognition act), **THE D-05
 *   REQUIRES_VERIFICATION LAW: no provision without its cited source
 *   evidence — the typed refusal, zero writes** (the legal counsel's
 *   letter, the restructuring plan, the warranty register's own
 *   history), and the D-14 warranty link (a WARRANTY-type provision may
 *   link the 039 warranty registration it formalizes — the link MUST
 *   resolve on the 039 register at authoring; a non-warranty provision
 *   carries NO link, never a silently-ignored field). The row lands
 *   DRAFT with ZERO journals behind it.
 * - `recognizeProvision` — **THE BR-110 RECOGNITION ACT (DRAFT →
 *   ACTIVE)**: the act REFUSES typed unless the checklist [present
 *   obligation / probable outflow / reliable estimate] is COMPLETE —
 *   IAS 37.14's own trio — ZERO journals, ZERO movements, the row
 *   stays DRAFT (a provision never lands on the GL unaudited). The
 *   green act posts **THE ADDITION** (DR the purpose-mapped
 *   PROVISION_EXPENSE · CR PROVISION_LIABILITY at the measured amount —
 *   IAS 37.53's own letter, the charge to profit or loss; 0258's
 *   template markers) + lands the first ADDITION movement row on the
 *   append-only ledger + flips the register — ONE ambient transaction,
 *   zero partial states.
 * - `postProvisionMovement` — **THE D-03 APPEND-ONLY MOVEMENT LEDGER**:
 *   the four row kinds, every one a FACT (INSERT + SELECT only;
 *   corrections are reversing movements, never edits — the
 *   reward_credits class): ADDITION (a remeasurement top-up, positive,
 *   DR EXPENSE · CR LIABILITY) · USE (the obligation settled, negative,
 *   DR LIABILITY · CR EXPENSE) · RELEASE (no longer required,
 *   negative, DR LIABILITY · CR EXPENSE) · **REVERSAL** (the correction
 *   plane: the reversed row's EXACT negation — its journal's mirror,
 *   its amount's negation; the reversed row keeps its facts forever;
 *   the reversal-of-a-reversal refuses typed, the correction plane
 *   never ping-pongs). **THE BALANCE FLOOR**: the folded balance
 *   (Σ the ledger's signed amounts — additions − uses − releases ±
 *   reversals) never goes below zero — a negative provision is a
 *   contradiction; the typed refusal with ZERO writes, never a silent
 *   clamp.
 * - `releaseProvisionScheduleRow` — **THE D-06 MANUAL-FALLBACK
 *   LADDER**: the time-release schedule over the recognition anchor
 *   date, ONE row at a time (DR PROVISION_LIABILITY · CR
 *   PROVISION_EXPENSE at the schedule row's amount — the same journal
 *   shape every row; the 068 schedule engine, when it lands, drives the
 *   SAME `computeProvisionReleaseSchedule` rows through the SAME seam
 *   with ZERO journal-shape changes — the documented schedule
 *   contract, the grants wave's own precedent). The release span rides
 *   the act's own input (the 0249 register carries NO schedule column
 *   by design — the span is the act's own, never a stored default).
 * - `completeProvision` — **THE HONEST COMPLETION TERMINAL** (ACTIVE →
 *   RELEASED): the folded balance must be EXACTLY zero — an
 *   outstanding balance refuses typed, never a silent truncation; the
 *   terminal posts NOTHING itself (the movements own every posting).
 * - `provisionSchedule` + `provisionMovements` — the disclosure-read
 *   planes: the schedule rows with their posted/pending flags (derived
 *   from THE ENGINE'S OWN JOURNALS — the sanctioned probes, never a
 *   second posting ledger) + the movement ledger walk with the folded
 *   balance.
 * - `warrantyView` — **THE D-14 WARRANTY DERIVATION**: the existing
 *   039 warranty rows (read through their existing machinery — the
 *   sales returns.store's own warranty plane, the WarrantiesService's
 *   own data seam) surface as the provision register's WARRANTY-type
 *   read model — every ACTIVE 039 row becomes a derived warranty line
 *   (derived, NEVER posted: the derivation writes nothing, posts
 *   nothing — the 039 liability stays where it was, never re-posted),
 *   and the register's own warranty-type rows tie to the 039 rows they
 *   formalize through the warranty_link — **THE READ-ONLY TIE CHECK**:
 *   a divergence surfaces (tied: false), never auto-repaired, never
 *   duplicated.
 * - THE CONTINGENCIES REGISTER (`createContingency` … `retireContingency`)
 *   — the possible-obligation disclosure register: nature + the
 *   possible-outflow ladder (REMOTE/POSSIBLE/PROBABLE) + the nullable
 *   amount estimate + the D-05 evidence citation; **DISCLOSURE-ONLY BY
 *   CONSTRUCTION: no posting function exists on this register anywhere
 *   — a contingency is disclosed, never recognized (0249 §5's own law,
 *   the phase doc §2.6's own letter; the DB carries no journal column
 *   for it at all)**.
 *
 * THE BASE-CURRENCY LAW (disclosed): the register's own currency must
 * be the tenant's base currency at the posting acts — the provision
 * journals post through the engine at the base (the FX-plane provision
 * remeasurement is the 067/068 territory, never a guessed rate — the
 * D-05 law; the grants wave's own disclosure verbatim).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  findWarrantyById as findSalesWarrantyById,
  listWarranties as listSalesWarranties,
} from "../../sales/infrastructure/returns.store";
import {
  ContingencyCodeConflictError,
  ContingencyCodeInvalidError,
  ContingencyEvidenceRequiredError,
  ContingencyNatureInvalidError,
  ContingencyNotFoundError,
  ContingencyOutflowInvalidError,
  ContingencyStatusInvalidError,
  ProvisionAmountInvalidError,
  ProvisionBalanceInvalidError,
  ProvisionChecklistIncompleteError,
  ProvisionChecklistInvalidError,
  ProvisionCodeConflictError,
  ProvisionCodeInvalidError,
  ProvisionEvidenceRequiredError,
  ProvisionMeasurementBasisRequiredError,
  ProvisionMovementKindInvalidError,
  ProvisionMovementNotFoundError,
  ProvisionMovementStateError,
  ProvisionNotFoundError,
  ProvisionReleaseIncompleteError,
  ProvisionScheduleInvalidError,
  ProvisionStatusInvalidError,
  ProvisionTypeInvalidError,
  ProvisionWarrantyLinkInvalidError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/provisions.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register code's shape floor (0249 §3's varchar(40) + the uq
 * pair's own tenant-unique reading — the related-party/grants/goodwill
 * code class). */
export const PROVISION_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The closed IAS 37 taxonomy — the wire's own uppercase vocabulary
 * (0249 §3's lowercase CHECK values are the store's own mapping; the
 * standard's own five families). */
export const PROVISION_TYPES = [
  "WARRANTY",
  "LITIGATION",
  "ONEROUS_CONTRACT",
  "RESTRUCTURING",
  "OTHER",
] as const;

export type ProvisionTypeWire = (typeof PROVISION_TYPES)[number];

/** The wire→table mapping (0249 §3's own CHECK vocabulary). */
const PROVISION_TYPE_DB: Record<ProvisionTypeWire, store.ProvisionType> = {
  WARRANTY: "warranty",
  LITIGATION: "litigation",
  ONEROUS_CONTRACT: "onerous_contract",
  RESTRUCTURING: "restructuring",
  OTHER: "other",
};

/** The possible-outflow ladder (IAS 37's own disclosure classes —
 * 0249 §5's CHECK mirrored at the seam). */
export const CONTINGENCY_OUTFLOWS = ["REMOTE", "POSSIBLE", "PROBABLE"] as const;

/** The posting source's own docType (the INV-013 key component). */
export const PROVISION_SOURCE_TYPE = "provision";

/** The D-06 release span's band (the grants wave's own ceiling —
 * 1…600 months). */
export const PROVISION_RELEASE_MAX_MONTHS = 600;

/** The description band (the house's own 2,000-character
 * documentation ceiling). */
export const PROVISION_DESCRIPTION_MAX = 2_000;

/** The measurement-basis band (the documented basis of the measured
 * amount — IAS 37's own letter). */
export const PROVISION_BASIS_MAX = 2_000;

/** Money: a non-negative decimal at most 4dp (ADR-0009 — never a
 * binary float; the canonical wire shape). */
const AMOUNT_SHAPE = /^\d+(\.\d{1,4})?$/;

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip, never a guessed parse). */
function provisionIsoDateFloor(value: string, field: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ProvisionScheduleInvalidError(
      `the ${field} '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ProvisionScheduleInvalidError(
      `the ${field} '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return value;
}

/** The register code's shape floor. */
export function provisionCodeFloor(code: string): string {
  const trimmed = code.trim();
  if (!PROVISION_CODE_SHAPE.test(trimmed)) {
    throw new ProvisionCodeInvalidError(
      `the code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape`,
    );
  }
  return trimmed;
}

/** The closed IAS 37 taxonomy guard (the wire's uppercase vocabulary →
 * the table's lowercase CHECK values — the typed refusal at the seam,
 * the constraint as the final belt). */
export function provisionTypeFloor(type: string): store.ProvisionType {
  if (!(PROVISION_TYPES as readonly string[]).includes(type)) {
    throw new ProvisionTypeInvalidError(type);
  }
  return PROVISION_TYPE_DB[type as ProvisionTypeWire];
}

/** The description band (the obligation's own nature — never blank). */
export function provisionDescriptionFloor(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > PROVISION_DESCRIPTION_MAX) {
    throw new ProvisionAmountInvalidError(
      `the description is 1…${PROVISION_DESCRIPTION_MAX} characters (the obligation's own nature — never a blank)`,
    );
  }
  return trimmed;
}

/** **THE MEASUREMENT-BASIS LAW** — IAS 37's own letter: the amount is
 * a MEASUREMENT, and the basis documents how the entity arrived at it
 * (the expected-value or the most-likely-outcome method, the input
 * estimates' own citations); absent/blank is the typed refusal, zero
 * writes. */
export function provisionMeasurementBasisFloor(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > PROVISION_BASIS_MAX) {
    throw new ProvisionMeasurementBasisRequiredError("the authored row");
  }
  return trimmed;
}

/** The measured-amount floor: strictly POSITIVE money at most 4dp (a
 * zero provision has no posting leg to stand on — the D-05 law: never
 * a fabricated figure, the measured obligation only). */
export function provisionAmountFloor(amount: string): string {
  const trimmed = amount.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new ProvisionAmountInvalidError(
      `the amount '${amount}' must be a positive decimal with at most four decimals`,
    );
  }
  if (new Decimal(trimmed).lessThanOrEqualTo(0)) {
    throw new ProvisionAmountInvalidError(
      `the amount '${amount}' must be strictly positive (the measured obligation, never a fabricated figure)`,
    );
  }
  return trimmed;
}

/** **THE BR-110 CHECKLIST FLOOR** — the recognition trio's own shape
 * ({presentObligation, probableOutflow, reliableEstimate} — each a
 * recorded boolean; a malformed shape refuses typed, never a silent
 * best-effort parse). */
export function provisionChecklistFloor(value: unknown): store.ProvisionChecklist {
  if (value === null || value === undefined) {
    return { presentObligation: false, probableOutflow: false, reliableEstimate: false };
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new ProvisionChecklistInvalidError(
      "the trio is {presentObligation, probableOutflow, reliableEstimate} — each a recorded boolean",
    );
  }
  const row = value as Record<string, unknown>;
  const trio: [string, unknown][] = [
    ["presentObligation", row.presentObligation],
    ["probableOutflow", row.probableOutflow],
    ["reliableEstimate", row.reliableEstimate],
  ];
  const checklist: Record<string, boolean> = {};
  for (const [key, carried] of trio) {
    if (typeof carried !== "boolean") {
      throw new ProvisionChecklistInvalidError(
        `the member '${key}' is a recorded boolean (true/false) — received ${String(carried)}`,
      );
    }
    checklist[key] = carried;
  }
  return checklist as unknown as store.ProvisionChecklist;
}

/** **THE BR-110 COMPLETION CHECK** (the recognition gate's own fold):
 * the missing members of the trio [present obligation / probable
 * outflow / reliable estimate] — the gate refuses typed on ANY missing
 * member (IAS 37.14's own letter: a provision is recognized only when
 * the present obligation + the probable outflow + the reliable
 * estimate ALL hold). */
export function provisionChecklistMissing(checklist: store.ProvisionChecklist | null): string[] {
  if (checklist === null) {
    return ["presentObligation", "probableOutflow", "reliableEstimate"];
  }
  const missing: string[] = [];
  if (checklist.presentObligation !== true) missing.push("presentObligation");
  if (checklist.probableOutflow !== true) missing.push("probableOutflow");
  if (checklist.reliableEstimate !== true) missing.push("reliableEstimate");
  return missing;
}

/** **THE D-05 EVIDENCE FLOOR** — the REQUIRES_VERIFICATION law at the
 * IAS 37 plane: every provision carries its cited source (the legal
 * counsel's letter, the restructuring plan, the warranty register's own
 * history — the documented citation of the measured obligation);
 * absent/blank is the typed refusal, zero writes. */
export function provisionEvidenceFloor(evidence: string | null | undefined, code: string): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > 2_000) {
    throw new ProvisionEvidenceRequiredError(code);
  }
  return trimmed;
}

/** **THE KIND↔SIGN LAW** (0249 §4's own CHECK mirrored at the seam):
 * ADDITION > 0 · USE < 0 · RELEASE < 0 — the four row kinds are
 * structurally disjoint; REVERSAL carries no caller amount at all
 * (the negation is COMPUTED from the reversed row, never entered). */
export function provisionMovementSignFloor(
  kind: store.ProvisionMovementKind,
  amount: string,
): string {
  const trimmed = amount.trim();
  if (!/^-?\d+(\.\d{1,4})?$/.test(trimmed)) {
    throw new ProvisionMovementKindInvalidError(
      `the amount '${amount}' must be a decimal with at most four decimals`,
    );
  }
  const value = new Decimal(trimmed);
  if (value.isZero()) {
    throw new ProvisionMovementKindInvalidError(
      "the movement amount is never zero (0249's own nonzero CHECK)",
    );
  }
  if (kind === "ADDITION" && value.isNegative()) {
    throw new ProvisionMovementKindInvalidError(
      "an ADDITION carries a POSITIVE amount (the liability rises)",
    );
  }
  if ((kind === "USE" || kind === "RELEASE") && value.isPositive()) {
    throw new ProvisionMovementKindInvalidError(
      `a ${kind} carries a NEGATIVE amount (the liability falls — 0249's kind↔sign law)`,
    );
  }
  if (kind === "REVERSAL") {
    throw new ProvisionMovementKindInvalidError(
      "a REVERSAL carries NO caller amount — the negation is computed from the reversed row (the D-03 corrections law, never an entered figure)",
    );
  }
  return trimmed;
}

/**
 * Month addition with day clamping (pure — the D-06 schedule's due-date
 * engine, the murabaha/grants schedule's own law): 2026-01-31 + 1
 * month = 2026-02-28 (never a roll-over into March). Pure integer
 * arithmetic — no floating-point anywhere in the schedule (ADR-0009's
 * spirit).
 */
export function provisionAddMonthsClamped(isoDate: string, months: number): string {
  const year = Number.parseInt(isoDate.slice(0, 4), 10);
  const month = Number.parseInt(isoDate.slice(5, 7), 10); // 1…12
  const day = Number.parseInt(isoDate.slice(8, 10), 10);
  const total = year * 12 + (month - 1) + months;
  const targetYear = (total - (total % 12)) / 12;
  const targetMonth = (total % 12) + 1; // 1…12
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDay);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
}

/** One release-schedule row — **THE D-06 SCHEDULE CONTRACT's own
 * shape** (the grants wave's GrantReleaseRow verbatim: the 068 engine
 * will produce THESE rows identically; the manual release ladder steps
 * them one at a time through the SAME journal shape — the seam that
 * replaces the manual ladder, never a journal-shape change). */
export interface ProvisionReleaseRow {
  readonly seq: number;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly dueDate: string;
  /** The straight-line release amount at 4dp — the REMAINDER ON THE
   * LAST ROW (Σ rows = the provision amount EXACTLY, never a rounding
   * drift — the house discipline). */
  readonly amount: string;
}

/**
 * **THE D-06 SCHEDULE CONTRACT — computeProvisionReleaseSchedule**:
 * the pure straight-line monthly release computation over the release
 * span, anchored at the recognition date (the ADDITION movement's own
 * engine journal entry date). THE MANUAL FALLBACK (this wave): the
 * release act steps these rows one at a time, each posting the SAME
 * journal shape through the engine. THE 068 ENGINE (when it lands):
 * the schedule engine produces THESE rows identically and drives them
 * through the SAME seam — the documented interface that replaces the
 * manual ladder with ZERO journal-shape changes (the phase doc §3's
 * own letter; the grants wave's computeGrantReleaseSchedule twin).
 */
export function computeProvisionReleaseSchedule(input: {
  amount: string;
  releaseMonths: number;
  recognitionDate: string;
}): ProvisionReleaseRow[] {
  const count = input.releaseMonths;
  if (!Number.isInteger(count) || count < 1 || count > PROVISION_RELEASE_MAX_MONTHS) {
    throw new ProvisionScheduleInvalidError(
      `releaseMonths must be an integer 1…${PROVISION_RELEASE_MAX_MONTHS} — received ${String(count)}`,
    );
  }
  provisionIsoDateFloor(input.recognitionDate, "recognitionDate");
  provisionAmountFloor(input.amount);
  const amount = new Decimal(input.amount);
  const rows: ProvisionReleaseRow[] = [];
  let left = amount;
  for (let seq = 1; seq <= count; seq += 1) {
    const last = seq === count;
    const share = last
      ? left.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      : amount.dividedBy(count).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    if (!last) {
      left = left.minus(share);
    }
    const periodStart = seq === 1
      ? input.recognitionDate
      : provisionAddMonthsClamped(input.recognitionDate, seq - 1);
    const dueDate = provisionAddMonthsClamped(input.recognitionDate, seq);
    rows.push({
      seq,
      periodStart,
      periodEnd: dueDate,
      dueDate,
      amount: share.toFixed(4),
    });
  }
  return rows;
}

// -- the input shapes ----------------------------------------------------------

export interface CreateProvisionInput {
  code: string;
  type: string;
  description: string;
  measurementBasis: string;
  amount: string;
  currencyCode: string;
  recognitionChecklist?: unknown;
  evidence?: string | null;
  /** THE D-14 WARRANTY LINK (a WARRANTY-type provision only; must
   * resolve on the 039 warranty register at authoring). */
  warrantyLink?: string | null;
}

export interface UpdateProvisionInput {
  description?: string;
  measurementBasis?: string;
  amount?: string;
  recognitionChecklist?: unknown;
  evidence?: string;
}

export interface RecognizeProvisionInput {
  recognitionDate?: string;
}

export interface ProvisionMovementInput {
  kind: string;
  amount?: string;
  /** The REVERSAL's own target (REQUIRED for kind REVERSAL — the
   * reversed row's facts stand forever; the reversal carries their
   * negation). */
  reversesMovementId?: string;
  note?: string | null;
  movedAt?: string;
}

export interface ReleaseScheduleInput {
  releaseMonths: number;
  seq?: number;
  releaseDate?: string;
}

/** The movement act's own result (the append-only fact row + the
 * engine's journal + the folded balance AFTER the movement). */
export interface ProvisionMovementResult {
  provision: store.ProvisionRow;
  movement: store.ProvisionMovementRow;
  journalEntryId: string;
  entryNo: string | null;
  /** The folded balance AFTER this movement (Σ the ledger's signed
   * amounts — the engine's own journals are every input to the fold). */
  balance: string;
}

/** One schedule-view row (the disclosures-read plane's projection). */
export interface ProvisionScheduleRowView {
  seq: number;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  amount: string;
  posted: boolean;
  /** The posted release journal's own entry no (present when posted —
   * the engine's own row, the auditability trail). */
  entryNo: string | null;
}

/** The schedule view (GET /api/v1/ifrs/provisions/:id/schedule — the
 * D-06 read plane on ifrs.disclosures.read). */
export interface ProvisionScheduleView {
  provisionCode: string;
  recognitionDate: string;
  recognitionEntryNo: string | null;
  releaseMonths: number;
  currencyCode: string;
  amount: string;
  /** Σ the posted schedule rows (the engine's own journals). */
  releasedTotal: string;
  remainingTotal: string;
  /** The folded ledger balance — the WHOLE truth (the direct USE +
   * top-up movements move it too, not just the schedule rows). */
  balance: string;
  complete: boolean;
  rows: readonly ProvisionScheduleRowView[];
}

/** One derived warranty line (the D-14 read model — every ACTIVE 039
 * warranty row surfaced as the register's warranty line; derived,
 * NEVER posted). */
export interface DerivedWarrantyRow {
  warrantyId: string;
  partnerId: string;
  itemId: string;
  serialNo: string | null;
  startDate: string;
  endDate: string;
  status: string;
  /** The tenant's warranty-type provisions rows that formalize THIS
   * 039 row (empty honestly when none — never auto-formalized, never a
   * duplicate). */
  linkedProvisionCodes: readonly string[];
}

/** The register's own warranty-type row on the tie-check board. */
export interface WarrantyProvisionTieRow {
  provisionId: string;
  code: string;
  status: string;
  amount: string;
  /** The folded ledger balance (Σ the movements — the only sanctioned
   * writers). */
  balance: string;
  warrantyLink: string | null;
  /** The link resolves on the 039 register (a divergence surfaces,
   * never auto-repaired). */
  tied: boolean;
}

/** **THE D-14 WARRANTY DERIVATION VIEW** — the provision register's
 * WARRANTY-type read model: the 039 population (derived, never
 * re-posted) + the register's own warranty rows with the read-only tie
 * check. */
export interface WarrantyProvisionView {
  /** The 039 register's ACTIVE population (the derived lines read
   * through the 039 machinery's own data plane). */
  rows: readonly DerivedWarrantyRow[];
  activeWarrantyCount: number;
  provisions: readonly WarrantyProvisionTieRow[];
  allTied: boolean;
}

// -- the contingencies' input shapes -------------------------------------------

export interface CreateContingencyInput {
  code: string;
  nature: string;
  description: string;
  possibleOutflow: string;
  amountEstimate?: string | null;
  currencyCode: string;
  evidence?: string | null;
}

export interface UpdateContingencyInput {
  nature?: string;
  description?: string;
  possibleOutflow?: string;
  amountEstimate?: string | null;
  evidence?: string;
}

/** The contingencies register's code floor (the family's own shape). */
export const CONTINGENCY_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

@Injectable()
export class ProvisionsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every
    // provision journal rides the STANDING PostingService (the G-79
    // suite's own pattern — imported + injected, never re-implemented,
    // never a direct journal INSERT). THE CONTINGENCIES REGISTER
    // carries NO posting seam at all — disclosure-only by
    // construction.
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  private async requireProvision(id: string): Promise<store.ProvisionRow> {
    const row = await store.findProvisionById(id);
    if (row === undefined) {
      throw new ProvisionNotFoundError(id);
    }
    return row;
  }

  /** **THE BALANCE FOLD'S OWN 4dp SHAPE** (Σ the ledger's signed
   * amounts — the canonical wire shape, never a JS float). */
  private async foldedBalance(provisionId: string): Promise<string> {
    const total = await store.sumProvisionBalance(provisionId);
    return new Decimal(total).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
  }

  // -- THE REGISTER (the authoring plane) --------------------------------------

  /**
   * THE AUTHORING ACT: the typed taxonomy + the documented measurement
   * basis + the measured amount + the recognition trio (recorded
   * booleans — the gate fires at the recognition act) + **THE D-05
   * EVIDENCE LAW** (no provision without its cited source) + the D-14
   * warranty link (a WARRANTY-type row only, and it MUST resolve on
   * the 039 register). The row lands DRAFT with ZERO journals behind
   * it — the recognition is the BR-110-gated posting act's, never the
   * insert's.
   */
  async createProvision(
    input: CreateProvisionInput,
    actorId: string | null,
  ): Promise<store.ProvisionRow> {
    const code = provisionCodeFloor(input.code);
    const type = provisionTypeFloor(input.type);
    const description = provisionDescriptionFloor(input.description);
    const measurementBasis = provisionMeasurementBasisFloor(input.measurementBasis);
    const amount = provisionAmountFloor(input.amount);
    const currency = input.currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new ProvisionAmountInvalidError(
        `the currency code '${input.currencyCode}' must be a 3-letter ISO-4217 code`,
      );
    }
    const checklist = provisionChecklistFloor(input.recognitionChecklist);
    // THE D-05 LAW (the evidence citation — the typed refusal without
    // it, zero writes; the provision never lands DRAFT unaudited).
    const evidence = provisionEvidenceFloor(input.evidence, code);
    // THE D-14 LINK LAW: only a WARRANTY-type row carries the 039 link,
    // and it MUST resolve on the 039 register at authoring (never a
    // dangling link by construction).
    let warrantyLink: string | null = null;
    if (input.warrantyLink !== undefined && input.warrantyLink !== null && input.warrantyLink !== "") {
      if (type !== "warranty") {
        throw new ProvisionWarrantyLinkInvalidError(
          `the link rides a WARRANTY-type provision only — '${code}' is a ${input.type} row (never a silently-ignored field)`,
        );
      }
      const linked = await findSalesWarrantyById(input.warrantyLink);
      if (linked === undefined) {
        throw new ProvisionWarrantyLinkInvalidError(
          `no 039 warranty registration resolves for '${input.warrantyLink}' — a WARRANTY-type provision formalizes a REAL warranty row (the D-14 tie)`,
        );
      }
      warrantyLink = linked.id;
    }
    const existing = await store.findProvisionByCode(code);
    if (existing !== undefined) {
      throw new ProvisionCodeConflictError(code);
    }
    const row = await store.insertProvision({
      code,
      type,
      description,
      measurementBasis,
      amount,
      currencyCode: currency,
      recognitionChecklist: checklist,
      sourceEvidence: evidence,
      warrantyLink,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.provision_created",
      entityType: "provision",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        code: row.code,
        type: row.type,
        amount: row.amount,
        currencyCode: row.currencyCode,
        status: row.status,
        warrantyLink: row.warrantyLink,
      },
    });
    return row;
  }

  async getProvision(id: string): Promise<store.ProvisionRow> {
    return this.requireProvision(id);
  }

  async listProvisions(filter: { status?: string; type?: string }): Promise<store.ProvisionRow[]> {
    let status: store.ProvisionStatus | undefined;
    if (filter.status !== undefined) {
      if (!["DRAFT", "ACTIVE", "RELEASED", "RETIRED"].includes(filter.status)) {
        throw new ProvisionStatusInvalidError(filter.status, "the filter's own vocabulary");
      }
      status = filter.status as store.ProvisionStatus;
    }
    let type: store.ProvisionType | undefined;
    if (filter.type !== undefined) {
      type = provisionTypeFloor(filter.type);
    }
    return store.listProvisions({
      ...(status === undefined ? {} : { status }),
      ...(type === undefined ? {} : { type }),
    });
  }

  /** The DRAFT-only metadata edit (the authoring plane's own shape — an
   * ACTIVE row's facts are frozen behind its posted journals; the
   * recognition trio may be COMPLETED here so the BR-110 gate opens at
   * the recognition act; the type + the currency are the authoring
   * act's own, frozen at create — corrections are reversing movements,
   * never edits). */
  async updateProvision(
    id: string,
    input: UpdateProvisionInput,
    actorId: string | null,
  ): Promise<store.ProvisionRow> {
    const row = await this.requireProvision(id);
    if (row.status !== "DRAFT") {
      throw new ProvisionStatusInvalidError(row.status, "DRAFT (metadata edit)");
    }
    const description =
      input.description === undefined ? undefined : provisionDescriptionFloor(input.description);
    const measurementBasis =
      input.measurementBasis === undefined
        ? undefined
        : provisionMeasurementBasisFloor(input.measurementBasis);
    const amount = input.amount === undefined ? undefined : provisionAmountFloor(input.amount);
    const checklist =
      input.recognitionChecklist === undefined
        ? undefined
        : provisionChecklistFloor(input.recognitionChecklist);
    const evidence =
      input.evidence === undefined ? undefined : provisionEvidenceFloor(input.evidence, row.code);
    const updated = await store.updateProvision(id, {
      ...(description === undefined ? {} : { description }),
      ...(measurementBasis === undefined ? {} : { measurementBasis }),
      ...(amount === undefined ? {} : { amount }),
      ...(checklist === undefined ? {} : { recognitionChecklist: checklist }),
      ...(evidence === undefined ? {} : { sourceEvidence: evidence }),
    });
    if (updated === undefined) {
      throw new ProvisionStatusInvalidError(row.status, "DRAFT (metadata edit)");
    }
    await this.audit.record({
      action: "ifrs.provision_updated",
      entityType: "provision",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { version: row.version },
      after: { version: updated.version },
    });
    return updated;
  }

  // -- THE BR-110 RECOGNITION ACT (DRAFT → ACTIVE) ------------------------------

  /**
   * **THE BR-110 PRESENT-OBLIGATION CHECKLIST GATE + THE ADDITION
   * POSTING**: the act REFUSES typed unless the checklist [present
   * obligation / probable outflow / reliable estimate] is COMPLETE —
   * IAS 37.14's own trio — ZERO journals, ZERO movements, the row
   * stays DRAFT. The green act posts **THE ADDITION** through the
   * standing engine (DR the purpose-mapped PROVISION_EXPENSE · CR
   * PROVISION_LIABILITY at the measured amount — IAS 37.53's own
   * charge to profit or loss; 0258's template markers) + lands the
   * first ADDITION movement row on the append-only ledger + flips the
   * register DRAFT → ACTIVE — ONE ambient transaction, zero partial
   * states (a failed posting rolls the flip AND the movement back
   * with it).
   */
  async recognizeProvision(
    id: string,
    input: RecognizeProvisionInput,
    actorId: string | null,
  ): Promise<ProvisionMovementResult> {
    const provision = await this.requireProvision(id);
    if (provision.status !== "DRAFT") {
      throw new ProvisionStatusInvalidError(provision.status, "ACTIVE (the recognition act)");
    }
    // THE BR-110 GATE — the trio must be COMPLETE (zero journals, zero
    // movements, the row stays DRAFT).
    const missing = provisionChecklistMissing(provision.recognitionChecklist);
    if (missing.length > 0) {
      throw new ProvisionChecklistIncompleteError({ code: provision.code, missing });
    }
    // THE D-05 LAW at the posting plane: the worksheet mode refuses to
    // post without the cited source (the authoring floor holds it; the
    // belt re-proves it here).
    provisionEvidenceFloor(provision.sourceEvidence, provision.code);
    // THE BASE-CURRENCY LAW (disclosed): the provision journals post
    // through the engine at the tenant's base currency — never a
    // guessed rate.
    const baseCurrency = await ownTenantBaseCurrency();
    if (provision.currencyCode !== baseCurrency) {
      throw new ProvisionMovementStateError(
        `the provision currency ${provision.currencyCode} is not the tenant's base currency ${baseCurrency} (the journals post at the base — never a guessed rate)`,
        { provisionId: id, currencyCode: provision.currencyCode },
      );
    }
    const entryDate = provisionIsoDateFloor(
      input.recognitionDate ?? todayIso(),
      "recognitionDate",
    );
    const spec: JournalSpec = {
      source: { docType: PROVISION_SOURCE_TYPE, docId: id, operation: "recognize" },
      entryDate,
      reference: provision.code,
      description: {
        en: `Provision ${provision.code} recognized — the IAS 37 charge (BR-110 checklist complete)`,
        ar: `اعتراف بالمخصص ${provision.code} — تكلفة معيار IAS 37 بقائمة شروط مكتملة`,
      },
      currency: baseCurrency,
      lines: [
        {
          purpose: "PROVISION_EXPENSE",
          direction: "DEBIT",
          amount: provision.amount,
          memo: {
            en: `Provision charge — ${provision.code}`,
            ar: `تكلفة المخصص — ${provision.code}`,
          },
        },
        {
          purpose: "PROVISION_LIABILITY",
          direction: "CREDIT",
          amount: provision.amount,
          memo: {
            en: `Provision liability — ${provision.code}`,
            ar: `التزام المخصص — ${provision.code}`,
          },
        },
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    const flipped = await store.markProvisionRecognized(id);
    if (flipped === undefined) {
      // The converged replay (a racing recognize won the flip — the
      // engine returned the SAME entry by INV-013 on the source key):
      // the movement row already stands on the ledger; anything else
      // is the frozen ladder's typed refusal.
      const anchor = await store.findRecognitionMovement(id);
      const after = await store.findProvisionById(id);
      if (after === undefined || after.status !== "ACTIVE" || anchor === undefined) {
        throw new ProvisionStatusInvalidError(
          after?.status ?? "UNKNOWN (an integrity anomaly)",
          "ACTIVE (the recognition act)",
        );
      }
      return {
        provision: after,
        movement: anchor,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        balance: await this.foldedBalance(id),
      };
    }
    // THE FIRST LEDGER FACT (the ADDITION movement the schedule + the
    // tie checks anchor on — the recognition journal's own row).
    const movement = await store.insertProvisionMovement({
      id: generateMovementId(),
      provisionId: id,
      kind: "ADDITION",
      amount: provision.amount,
      journalId: posted.journalEntryId,
      note: "the BR-110 recognition addition",
      movedAt: `${entryDate}T00:00:00Z`,
    });
    const balance = await this.foldedBalance(id);
    await this.audit.record({
      action: "ifrs.provision_recognized",
      entityType: "provision",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: provision.status, version: provision.version },
      after: {
        status: flipped.status,
        version: flipped.version,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        entryDate,
        movementId: movement.id,
        balance,
      },
    });
    return {
      provision: flipped,
      movement,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      balance,
    };
  }

  // -- THE D-03 APPEND-ONLY MOVEMENT LEDGER ------------------------------------

  /**
   * **THE MOVEMENT ACT** — every movement posts through the standing
   * engine (the D-04 monopoly) and lands as an APPEND-ONLY fact row
   * (the D-03 law: INSERT + SELECT only, corrections are reversing
   * movements, never edits):
   *
   * · ADDITION — a remeasurement top-up (DR PROVISION_EXPENSE · CR
   *   PROVISION_LIABILITY; the liability rises);
   * · USE — the obligation settled against the provision (DR
   *   PROVISION_LIABILITY · CR PROVISION_EXPENSE; the operational
   *   settlement legs ride their own operational families — the
   *   warranty parts, the litigation settlement — never re-posted
   *   here);
   * · RELEASE — no longer required (the same journal shape as USE);
   * · REVERSAL — **THE CORRECTION PLANE**: the reversed row's EXACT
   *   negation (its journal's mirror + its amount's negation — the
   *   negation is COMPUTED from the reversed row, never entered); the
   *   reversed row keeps its facts forever; the reversal-of-a-reversal
   *   refuses typed (the correction plane never ping-pongs — the
   *   W-290 recovery-of-a-recovery class).
   *
   * **THE BALANCE FLOOR**: the folded balance (Σ the ledger's signed
   * amounts) never goes below zero — the typed refusal with ZERO
   * writes, never a silent clamp.
   */
  async postProvisionMovement(
    id: string,
    input: ProvisionMovementInput,
    actorId: string | null,
  ): Promise<ProvisionMovementResult> {
    const provision = await this.requireProvision(id);
    if (provision.status !== "ACTIVE") {
      throw new ProvisionMovementStateError(
        `the movement plane rides a RECOGNIZED provision — ${provision.code} is ${provision.status} (recognize first; a terminal row never re-enters the movement plane)`,
        { provisionId: id, status: provision.status },
      );
    }
    if (!(["ADDITION", "USE", "RELEASE", "REVERSAL"] as const).includes(input.kind as never)) {
      throw new ProvisionMovementKindInvalidError(
        `the kind '${input.kind}' is not a member of the append-only ledger's vocabulary (ADDITION · USE · RELEASE · REVERSAL)`,
      );
    }
    const kind = input.kind as store.ProvisionMovementKind;
    const baseCurrency = await ownTenantBaseCurrency();
    if (provision.currencyCode !== baseCurrency) {
      throw new ProvisionMovementStateError(
        `the provision currency ${provision.currencyCode} is not the tenant's base currency ${baseCurrency} (the journals post at the base — never a guessed rate)`,
        { provisionId: id, currencyCode: provision.currencyCode },
      );
    }
    const movedAt = provisionIsoDateFloor(input.movedAt ?? todayIso(), "movedAt");
    let signedAmount: string;
    let journalLines: JournalSpec["lines"];
    let note = input.note === undefined || input.note === null ? null : input.note.trim();
    if (kind === "REVERSAL") {
      // THE CORRECTION PLANE: the negation is COMPUTED from the
      // reversed row (never entered); the reversed row's facts stand
      // forever on the append-only ledger.
      if (input.reversesMovementId === undefined || input.reversesMovementId === null) {
        throw new ProvisionMovementKindInvalidError(
          "a REVERSAL carries its reversed row's id (reversesMovementId) — the negation is computed from it, never entered",
        );
      }
      const reversed = await store.findProvisionMovementById(input.reversesMovementId);
      if (reversed === undefined || reversed.provisionId !== id) {
        throw new ProvisionMovementNotFoundError(input.reversesMovementId);
      }
      if (reversed.kind === "REVERSAL") {
        throw new ProvisionMovementKindInvalidError(
          "a REVERSAL never reverses a REVERSAL (the correction plane never ping-pongs — reverse the original fact's effects through a fresh correcting pair, the W-290 recovery-of-a-recovery law)",
        );
      }
      signedAmount = new Decimal(reversed.amount)
        .negated()
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4);
      // THE MIRROR JOURNAL: the reversed row's journal with its legs
      // swapped (an ADDITION's DR EXPENSE · CR LIABILITY becomes DR
      // LIABILITY · CR EXPENSE; a USE/RELEASE the opposite).
      journalLines = mirrorJournalLines(reversed.kind, signedAmount, provision.code);
      note = note ?? `reverses movement ${reversed.id} (${reversed.kind} ${reversed.amount})`;
    } else {
      // The kind↔sign law at the seam (the 0249 CHECK the final belt).
      provisionMovementSignFloor(kind, input.amount ?? "");
      signedAmount = new Decimal(input.amount!)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4);
      journalLines = movementJournalLines(kind, signedAmount, provision.code);
    }
    // THE BALANCE FLOOR: the folded balance never goes below zero.
    const current = await this.foldedBalance(id);
    const projected = new Decimal(current).plus(new Decimal(signedAmount));
    if (projected.isNegative()) {
      throw new ProvisionBalanceInvalidError({
        code: provision.code,
        balance: current,
        movement: signedAmount,
      });
    }
    // THE MOVEMENT ORDINAL (the production-order consume_{seq} precedent
    // verbatim): the ledger's own count+1 — unique because the
    // append-only count only grows (the 0011 operation-shape band
    // forbids the uuid's hyphens + length; the first W-292 DB run
    // caught the uuid-shaped draft live, repaired in the same wave).
    const movementId = generateMovementId();
    const moveOrdinal = (await store.countProvisionMovements(id)) + 1;
    const spec: JournalSpec = {
      source: { docType: PROVISION_SOURCE_TYPE, docId: id, operation: `move_${String(moveOrdinal)}` },
      entryDate: movedAt,
      reference: provision.code,
      description: {
        en: `Provision ${provision.code} — ${kind.toLowerCase()} movement`,
        ar: `حركة ${kind.toLowerCase()} للمخصص ${provision.code}`,
      },
      currency: baseCurrency,
      lines: journalLines,
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    const movement = await store.insertProvisionMovement({
      id: movementId,
      provisionId: id,
      kind,
      amount: signedAmount,
      journalId: posted.journalEntryId,
      note: note === "" ? null : note,
      movedAt: `${movedAt}T00:00:00Z`,
    });
    const balance = await this.foldedBalance(id);
    await this.audit.record({
      action: "ifrs.provision_movement_posted",
      entityType: "provision",
      entityId: id,
      actorId: actorId ?? undefined,
      after: {
        kind,
        amount: signedAmount,
        movementId,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        movedAt,
        balance,
        ...(kind === "REVERSAL" ? { reversesMovementId: input.reversesMovementId ?? null } : {}),
      },
    });
    return {
      provision,
      movement,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      balance,
    };
  }

  // -- THE D-06 MANUAL-FALLBACK RELEASE LADDER ---------------------------------

  /**
   * **THE D-06 MANUAL SCHEDULE STEP**: the time-release over the
   * computed schedule, ONE row at a time (DR PROVISION_LIABILITY · CR
   * PROVISION_EXPENSE at the schedule row's amount — the SAME journal
   * shape every row; source `provision:{id}:release_{seq}` [the
   * fee_{seq} house precedent], INV-013 single-use per row). The
   * anchor: the recognition act's ADDITION movement — its own engine
   * journal's entry date. The release span rides the act's own input
   * (the 0249 register carries NO schedule column by design — never a
   * stored default). The 068 schedule engine, when it lands, drives
   * the SAME computeProvisionReleaseSchedule rows through the SAME
   * seam — the D-06 contract, zero journal-shape changes.
   */
  async releaseProvisionScheduleRow(
    id: string,
    input: ReleaseScheduleInput,
    actorId: string | null,
  ): Promise<ProvisionMovementResult & { row: ProvisionReleaseRow }> {
    const provision = await this.requireProvision(id);
    if (provision.status !== "ACTIVE") {
      throw new ProvisionMovementStateError(
        `the release ladder rides a RECOGNIZED provision — ${provision.code} is ${provision.status}`,
        { provisionId: id, status: provision.status },
      );
    }
    const anchor = await store.findRecognitionMovement(id);
    if (anchor === undefined || anchor.journalEntryDate === null) {
      // The impossible anomaly (the recognize act posts the journal +
      // the movement row in ONE transaction) — surfaced typed, never a
      // silent best-effort.
      throw new ProvisionMovementStateError(
        `provision ${provision.code} carries no posted recognition anchor (an integrity anomaly — the recognize act posts the ADDITION with the flip in ONE transaction)`,
        { provisionId: id },
      );
    }
    const baseCurrency = await ownTenantBaseCurrency();
    if (provision.currencyCode !== baseCurrency) {
      throw new ProvisionMovementStateError(
        `the provision currency ${provision.currencyCode} is not the tenant's base currency ${baseCurrency} (the journals post at the base — never a guessed rate)`,
        { provisionId: id, currencyCode: provision.currencyCode },
      );
    }
    const schedule = computeProvisionReleaseSchedule({
      amount: provision.amount,
      releaseMonths: input.releaseMonths,
      recognitionDate: anchor.journalEntryDate.slice(0, 10),
    });
    const postedReleases = await store.listPostedScheduleReleases(id);
    const postedSeqs = new Set(postedReleases.map((row) => row.seq));
    let seq: number;
    if (input.seq === undefined) {
      // THE NEXT PENDING ROW — the manual ladder's own step.
      const next = schedule.find((row) => !postedSeqs.has(row.seq));
      if (next === undefined) {
        throw new ProvisionScheduleInvalidError(
          `the release schedule for ${provision.code} is COMPLETE (${String(schedule.length)} rows posted) — the honest completion is the movements' own fold reaching zero`,
        );
      }
      seq = next.seq;
    } else {
      if (!Number.isInteger(input.seq) || input.seq < 1 || input.seq > schedule.length) {
        throw new ProvisionScheduleInvalidError(
          `the seq ${String(input.seq)} is outside the schedule's own band 1…${String(schedule.length)}`,
        );
      }
      seq = input.seq;
    }
    const row = schedule[seq - 1]!;
    // THE LEDGER SIGN LAW: the release movement row carries the
    // NEGATIVE amount (the liability falls — 0249 §4's CHECK).
    const signedAmount = new Decimal(row.amount).negated().toFixed(4);
    // THE BALANCE FLOOR (never below zero).
    const current = await this.foldedBalance(id);
    const projected = new Decimal(current).plus(new Decimal(signedAmount));
    if (projected.isNegative()) {
      throw new ProvisionBalanceInvalidError({
        code: provision.code,
        balance: current,
        movement: signedAmount,
      });
    }
    const entryDate = provisionIsoDateFloor(input.releaseDate ?? row.dueDate, "releaseDate");
    const spec: JournalSpec = {
      source: { docType: PROVISION_SOURCE_TYPE, docId: id, operation: `release_${String(seq)}` },
      entryDate,
      reference: provision.code,
      description: {
        en: `Provision ${provision.code} — time-release row ${String(seq)}/${String(schedule.length)} (the D-06 schedule)`,
        ar: `تحرير مخصص ${provision.code} — الدفعة ${String(seq)} من ${String(schedule.length)}`,
      },
      currency: baseCurrency,
      lines: movementJournalLines("RELEASE", signedAmount, provision.code),
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    const movement = await store.insertProvisionMovement({
      id: generateMovementId(),
      provisionId: id,
      kind: "RELEASE",
      amount: signedAmount,
      journalId: posted.journalEntryId,
      note: `the D-06 schedule release row ${String(seq)}`,
      movedAt: `${entryDate}T00:00:00Z`,
    });
    const balance = await this.foldedBalance(id);
    await this.audit.record({
      action: "ifrs.provision_schedule_released",
      entityType: "provision",
      entityId: id,
      actorId: actorId ?? undefined,
      after: {
        seq,
        amount: signedAmount,
        dueDate: row.dueDate,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        balance,
      },
    });
    return {
      provision,
      movement,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      balance,
      row,
    };
  }

  // -- THE TERMINALS -------------------------------------------------------------

  /** **THE HONEST COMPLETION TERMINAL** (ACTIVE → RELEASED): the
   * folded balance must be EXACTLY zero — every movement posted, the
   * liability extinguished; an outstanding balance refuses typed,
   * never a silent truncation. The terminal posts NOTHING itself (the
   * movements own every posting — the D-04 law). */
  async completeProvision(id: string, actorId: string | null): Promise<store.ProvisionRow> {
    const provision = await this.requireProvision(id);
    if (provision.status !== "ACTIVE") {
      throw new ProvisionStatusInvalidError(provision.status, "RELEASED");
    }
    const balance = await this.foldedBalance(id);
    if (!new Decimal(balance).isZero()) {
      throw new ProvisionReleaseIncompleteError({ code: provision.code, balance });
    }
    const released = await store.markProvisionReleased(id);
    if (released === undefined) {
      throw new ProvisionStatusInvalidError(provision.status, "RELEASED");
    }
    await this.audit.record({
      action: "ifrs.provision_completed",
      entityType: "provision",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: provision.status, version: provision.version },
      after: { status: released.status, version: released.version, balance },
    });
    return released;
  }

  /** The DRAFT-only close-out terminal (an UPDATE, never a delete — a
   * never-recognized provision leaves ZERO journals behind; the
   * recognized provision's exit is its movements to zero + the
   * RELEASED terminal, never a silent retire). */
  async retireProvision(id: string, actorId: string | null): Promise<store.ProvisionRow> {
    const provision = await this.requireProvision(id);
    if (provision.status !== "DRAFT") {
      throw new ProvisionStatusInvalidError(provision.status, "RETIRED");
    }
    const retired = await store.markProvisionRetired(id);
    if (retired === undefined) {
      throw new ProvisionStatusInvalidError(provision.status, "RETIRED");
    }
    await this.audit.record({
      action: "ifrs.provision_retired",
      entityType: "provision",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: provision.status, version: provision.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  // -- THE DISCLOSURE-READ PLANES ------------------------------------------------

  /** The movement ledger walk + the folded balance (the movement
   * schedule's own feed — the disclosure pack's ifrs.provision-
   * movements contract reads THIS ledger). */
  async provisionMovements(id: string): Promise<{
    provisionCode: string;
    currencyCode: string;
    balance: string;
    movements: readonly store.ProvisionMovementRow[];
  }> {
    const provision = await this.requireProvision(id);
    const movements = await store.listProvisionMovements(id);
    const balance = await this.foldedBalance(id);
    return {
      provisionCode: provision.code,
      currencyCode: provision.currencyCode,
      balance,
      movements,
    };
  }

  /**
   * THE D-06 SCHEDULE VIEW: the computeProvisionReleaseSchedule rows
   * with their posted/pending flags + the released/remaining totals —
   * every posted flag and every total derived from THE ENGINE'S OWN
   * JOURNALS (the sanctioned probes; never a second posting ledger).
   * The folded balance rides along — the WHOLE truth (the direct USE +
   * top-up movements move it too, not just the schedule rows).
   */
  async provisionSchedule(
    id: string,
    releaseMonths: number,
  ): Promise<ProvisionScheduleView> {
    const provision = await this.requireProvision(id);
    if (provision.status !== "ACTIVE") {
      throw new ProvisionMovementStateError(
        `the release schedule rides a RECOGNIZED provision — ${provision.code} is ${provision.status}`,
        { provisionId: id, status: provision.status },
      );
    }
    const anchor = await store.findRecognitionMovement(id);
    if (anchor === undefined || anchor.journalEntryDate === null) {
      throw new ProvisionMovementStateError(
        `provision ${provision.code} carries no posted recognition anchor (an integrity anomaly)`,
        { provisionId: id },
      );
    }
    const schedule = computeProvisionReleaseSchedule({
      amount: provision.amount,
      releaseMonths,
      recognitionDate: anchor.journalEntryDate.slice(0, 10),
    });
    const postedReleases = await store.listPostedScheduleReleases(id);
    const entryNoBySeq = new Map(postedReleases.map((row) => [row.seq, row.entryNo]));
    const releasedTotal = await store.sumReleasedScheduleDebits(id);
    const rows: ProvisionScheduleRowView[] = schedule.map((row) => ({
      seq: row.seq,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      dueDate: row.dueDate,
      amount: row.amount,
      posted: entryNoBySeq.has(row.seq),
      entryNo: entryNoBySeq.get(row.seq) ?? null,
    }));
    return {
      provisionCode: provision.code,
      recognitionDate: anchor.journalEntryDate.slice(0, 10),
      recognitionEntryNo: anchor.journalEntryNo,
      releaseMonths,
      currencyCode: provision.currencyCode,
      amount: provision.amount,
      releasedTotal,
      remainingTotal: new Decimal(provision.amount)
        .minus(new Decimal(releasedTotal))
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4),
      balance: await this.foldedBalance(id),
      complete: rows.every((row) => row.posted),
      rows,
    };
  }

  /**
   * **THE D-14 WARRANTY DERIVATION VIEW** — the provision register's
   * WARRANTY-type read model: the 039 warranty rows (read through the
   * 039 machinery's own data plane — the sales returns.store's
   * warranty seam, the WarrantiesService's own data plane; imported +
   * read, never re-implemented, never re-posted) surface as derived
   * warranty lines, and the register's own warranty-type rows tie to
   * the 039 rows they formalize through the warranty_link.
   *
   * **THE NO-RE-POST LAW (the wave's core):** the derivation WRITES
   * NOTHING and POSTS NOTHING — the 039 register's own state is the
   * source of truth, the provision register VIEWS it (every ACTIVE
   * 039 row appears exactly once, derived: true in spirit — never
   * inserted, never duplicated); the measured amount is ALWAYS the
   * tenant's own D-05-evidenced figure posted through the movement
   * plane. **THE READ-ONLY TIE CHECK**: every warranty-type provision
   * row's warranty_link must resolve on the 039 register — a
   * divergence surfaces (tied: false), never auto-repaired (the
   * goodwill reconciliation's own class).
   */
  async warrantyView(): Promise<WarrantyProvisionView> {
    // THE 039 POPULATION — read through the existing machinery's own
    // data plane (the 039 register's rows carry no measured amount by
    // design: the register is operational evidence; the provision
    // register's own movements own the measured liability).
    const activeRows = await listSalesWarranties({ status: "ACTIVE", limit: 5_000 });
    const allRows = await listSalesWarranties({ limit: 5_000 });
    const byId = new Map(allRows.map((row) => [row.id, row]));
    // THE REGISTER'S OWN WARRANTY-TYPE ROWS (the formalizations).
    const provisionRows = await store.listProvisions({ type: "warranty" });
    const provisionsByLink = new Map<string, store.ProvisionRow[]>();
    for (const row of provisionRows) {
      if (row.warrantyLink === null) {
        continue;
      }
      const bucket = provisionsByLink.get(row.warrantyLink) ?? [];
      bucket.push(row);
      provisionsByLink.set(row.warrantyLink, bucket);
    }
    const derived: DerivedWarrantyRow[] = activeRows.map((row) => ({
      warrantyId: row.id,
      partnerId: row.partnerId,
      itemId: row.itemId,
      serialNo: row.serialNo,
      startDate: row.startDate,
      endDate: row.endDate,
      status: row.status,
      linkedProvisionCodes: (provisionsByLink.get(row.id) ?? []).map((provision) => provision.code),
    }));
    // THE READ-ONLY TIE CHECK (a divergence surfaces, never
    // auto-repaired).
    const ties: WarrantyProvisionTieRow[] = [];
    for (const row of provisionRows) {
      ties.push({
        provisionId: row.id,
        code: row.code,
        status: row.status,
        amount: row.amount,
        balance: await this.foldedBalance(row.id),
        warrantyLink: row.warrantyLink,
        tied: row.warrantyLink === null || byId.has(row.warrantyLink),
      });
    }
    return {
      rows: derived,
      activeWarrantyCount: derived.length,
      provisions: ties,
      allTied: ties.every((tie) => tie.tied),
    };
  }

  // -- THE CONTINGENCIES REGISTER (the disclosure-only family) ------------------

  /**
   * THE AUTHORING ACT — the possible-obligation disclosure row: nature
   * + the possible-outflow ladder (REMOTE/POSSIBLE/PROBABLE) + the
   * NULLABLE amount estimate (a possible obligation may not be
   * reliably estimable — the honest NULL) + the D-05 evidence
   * citation. The row lands DRAFT; **NO JOURNAL EVER RIDES THIS
   * REGISTER** (disclosure-only by construction — the service holds no
   * posting path for it, the DB carries no journal column for it at
   * all).
   */
  async createContingency(
    input: CreateContingencyInput,
    actorId: string | null,
  ): Promise<store.ContingencyRow> {
    const code = input.code.trim();
    if (!CONTINGENCY_CODE_SHAPE.test(code)) {
      throw new ContingencyCodeInvalidError(
        `the code '${input.code}' does not match the ^[A-Z0-9._-]{2,40}$ shape`,
      );
    }
    const nature = input.nature.trim();
    if (nature.length < 1 || nature.length > 120) {
      throw new ContingencyNatureInvalidError(
        `the nature is 1…120 characters (the possible obligation's own nature — never a blank)`,
      );
    }
    const description = input.description.trim();
    if (description.length < 1 || description.length > PROVISION_DESCRIPTION_MAX) {
      throw new ContingencyNatureInvalidError(
        `the description is 1…${PROVISION_DESCRIPTION_MAX} characters`,
      );
    }
    if (!(CONTINGENCY_OUTFLOWS as readonly string[]).includes(input.possibleOutflow)) {
      throw new ContingencyOutflowInvalidError(input.possibleOutflow);
    }
    const amountEstimate =
      input.amountEstimate === undefined || input.amountEstimate === null
        ? null
        : (() => {
            const trimmed = input.amountEstimate.trim();
            if (!AMOUNT_SHAPE.test(trimmed)) {
              throw new ContingencyNatureInvalidError(
                `the amount estimate '${input.amountEstimate}' must be a non-negative decimal with at most four decimals (or null — a possible obligation may not be reliably estimable, the honest NULL)`,
              );
            }
            return trimmed;
          })();
    const currency = input.currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new ContingencyNatureInvalidError(
        `the currency code '${input.currencyCode}' must be a 3-letter ISO-4217 code`,
      );
    }
    const evidence = (() => {
      const trimmed = (input.evidence ?? "").trim();
      if (trimmed.length === 0 || trimmed.length > 2_000) {
        throw new ContingencyEvidenceRequiredError(code);
      }
      return trimmed;
    })();
    const existing = await store.findContingencyByCode(code);
    if (existing !== undefined) {
      throw new ContingencyCodeConflictError(code);
    }
    const row = await store.insertContingency({
      code,
      nature,
      description,
      possibleOutflow: input.possibleOutflow as store.ContingencyOutflow,
      amountEstimate,
      currencyCode: currency,
      sourceEvidence: evidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.contingency_created",
      entityType: "contingency",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        code: row.code,
        nature: row.nature,
        possibleOutflow: row.possibleOutflow,
        amountEstimate: row.amountEstimate,
        status: row.status,
      },
    });
    return row;
  }

  async getContingency(id: string): Promise<store.ContingencyRow> {
    const row = await store.findContingencyById(id);
    if (row === undefined) {
      throw new ContingencyNotFoundError(id);
    }
    return row;
  }

  async listContingencies(filter: {
    possibleOutflow?: string;
    status?: string;
  }): Promise<store.ContingencyRow[]> {
    let possibleOutflow: store.ContingencyOutflow | undefined;
    if (filter.possibleOutflow !== undefined) {
      if (!(CONTINGENCY_OUTFLOWS as readonly string[]).includes(filter.possibleOutflow)) {
        throw new ContingencyOutflowInvalidError(filter.possibleOutflow);
      }
      possibleOutflow = filter.possibleOutflow as store.ContingencyOutflow;
    }
    let status: store.ContingencyStatus | undefined;
    if (filter.status !== undefined) {
      if (!["DRAFT", "ACTIVE", "RESOLVED", "RETIRED"].includes(filter.status)) {
        throw new ContingencyStatusInvalidError(filter.status, "the filter's own vocabulary");
      }
      status = filter.status as store.ContingencyStatus;
    }
    return store.listContingencies({
      ...(possibleOutflow === undefined ? {} : { possibleOutflow }),
      ...(status === undefined ? {} : { status }),
    });
  }

  /** The DRAFT-only metadata edit (an ACTIVE row's disclosure facts
   * are frozen behind the register's own review; a re-assessed
   * contingency is a new row). */
  async updateContingency(
    id: string,
    input: UpdateContingencyInput,
    actorId: string | null,
  ): Promise<store.ContingencyRow> {
    const row = await store.findContingencyById(id);
    if (row === undefined) {
      throw new ContingencyNotFoundError(id);
    }
    if (row.status !== "DRAFT") {
      throw new ContingencyStatusInvalidError(row.status, "DRAFT (metadata edit)");
    }
    const nature = input.nature === undefined ? undefined : (() => {
      const trimmed = input.nature.trim();
      if (trimmed.length < 1 || trimmed.length > 120) {
        throw new ContingencyNatureInvalidError("the nature is 1…120 characters");
      }
      return trimmed;
    })();
    const description = input.description === undefined ? undefined : (() => {
      const trimmed = input.description.trim();
      if (trimmed.length < 1 || trimmed.length > PROVISION_DESCRIPTION_MAX) {
        throw new ContingencyNatureInvalidError(`the description is 1…${PROVISION_DESCRIPTION_MAX} characters`);
      }
      return trimmed;
    })();
    const possibleOutflow = input.possibleOutflow === undefined ? undefined : (() => {
      if (!(CONTINGENCY_OUTFLOWS as readonly string[]).includes(input.possibleOutflow!)) {
        throw new ContingencyOutflowInvalidError(input.possibleOutflow!);
      }
      return input.possibleOutflow as store.ContingencyOutflow;
    })();
    const amountEstimate =
      input.amountEstimate === undefined
        ? undefined
        : input.amountEstimate === null
          ? null
          : (() => {
              const trimmed = input.amountEstimate.trim();
              if (!AMOUNT_SHAPE.test(trimmed)) {
                throw new ContingencyNatureInvalidError(
                  `the amount estimate '${input.amountEstimate}' must be a non-negative decimal with at most four decimals (or null)`,
                );
              }
              return trimmed;
            })();
    const sourceEvidence = input.evidence === undefined ? undefined : (() => {
      const trimmed = input.evidence.trim();
      if (trimmed.length === 0 || trimmed.length > 2_000) {
        throw new ContingencyEvidenceRequiredError(row.code);
      }
      return trimmed;
    })();
    const updated = await store.updateContingency(id, {
      ...(nature === undefined ? {} : { nature }),
      ...(description === undefined ? {} : { description }),
      ...(possibleOutflow === undefined ? {} : { possibleOutflow }),
      ...(amountEstimate === undefined ? {} : { amountEstimate }),
      ...(sourceEvidence === undefined ? {} : { sourceEvidence }),
    });
    if (updated === undefined) {
      throw new ContingencyStatusInvalidError(row.status, "DRAFT (metadata edit)");
    }
    await this.audit.record({
      action: "ifrs.contingency_updated",
      entityType: "contingency",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { version: row.version },
      after: { version: updated.version },
    });
    return updated;
  }

  /** The disclosure-activation move (DRAFT → ACTIVE — the row enters
   * the disclosed population; NO journal ever rides it). */
  async activateContingency(id: string, actorId: string | null): Promise<store.ContingencyRow> {
    const row = await store.findContingencyById(id);
    if (row === undefined) {
      throw new ContingencyNotFoundError(id);
    }
    if (row.status !== "DRAFT") {
      throw new ContingencyStatusInvalidError(row.status, "ACTIVE");
    }
    const activated = await store.activateContingency(id);
    if (activated === undefined) {
      throw new ContingencyStatusInvalidError(row.status, "ACTIVE");
    }
    await this.audit.record({
      action: "ifrs.contingency_activated",
      entityType: "contingency",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status, version: row.version },
      after: { status: activated.status, version: activated.version },
    });
    return activated;
  }

  /** The RESOLVED terminal (ACTIVE → RESOLVED — the possible obligation
   * resolved without recognition; the disclosure history stands). */
  async resolveContingency(id: string, actorId: string | null): Promise<store.ContingencyRow> {
    const row = await store.findContingencyById(id);
    if (row === undefined) {
      throw new ContingencyNotFoundError(id);
    }
    if (row.status !== "ACTIVE") {
      throw new ContingencyStatusInvalidError(row.status, "RESOLVED");
    }
    const resolved = await store.resolveContingency(id);
    if (resolved === undefined) {
      throw new ContingencyStatusInvalidError(row.status, "RESOLVED");
    }
    await this.audit.record({
      action: "ifrs.contingency_resolved",
      entityType: "contingency",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status, version: row.version },
      after: { status: resolved.status, version: resolved.version },
    });
    return resolved;
  }

  /** The DRAFT-only close-out terminal (RETIRED — an UPDATE never a
   * delete; a disclosed contingency's exit is RESOLVED, never a silent
   * retire). */
  async retireContingency(id: string, actorId: string | null): Promise<store.ContingencyRow> {
    const row = await store.findContingencyById(id);
    if (row === undefined) {
      throw new ContingencyNotFoundError(id);
    }
    if (row.status !== "DRAFT") {
      throw new ContingencyStatusInvalidError(row.status, "RETIRED");
    }
    const retired = await store.retireContingency(id);
    if (retired === undefined) {
      throw new ContingencyStatusInvalidError(row.status, "RETIRED");
    }
    await this.audit.record({
      action: "ifrs.contingency_retired",
      entityType: "contingency",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status, version: row.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }
}

// -- the journal-shape builders (the G-83 family's own legs) ---------------------

/** The movement journal's legs (the kind's own direction pair — the
 * ADDITION charges the expense + raises the liability; the USE/RELEASE
 * extinguish the liability + reverse the charge; the amounts ride at
 * the |movement| magnitude, always POSITIVE lines — the engine's own
 * law). */
function movementJournalLines(
  kind: "ADDITION" | "USE" | "RELEASE" | "REVERSAL",
  signedAmount: string,
  code: string,
): JournalSpec["lines"] {
  const magnitude = new Decimal(signedAmount).abs().toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
  if (kind === "ADDITION") {
    return [
      {
        purpose: "PROVISION_EXPENSE",
        direction: "DEBIT" as const,
        amount: magnitude,
        memo: {
          en: `Provision charge — ${code}`,
          ar: `تكلفة المخصص — ${code}`,
        },
      },
      {
        purpose: "PROVISION_LIABILITY",
        direction: "CREDIT" as const,
        amount: magnitude,
        memo: {
          en: `Provision liability — ${code}`,
          ar: `التزام المخصص — ${code}`,
        },
      },
    ];
  }
  // USE + RELEASE (and the REVERSAL-of-an-ADDITION mirror): the
  // liability extinguished + the charge reversed.
  return [
    {
      purpose: "PROVISION_LIABILITY",
      direction: "DEBIT" as const,
      amount: magnitude,
      memo: {
        en: `Provision liability settled/released — ${code}`,
        ar: `تسوية/تحرير التزام المخصص — ${code}`,
      },
    },
    {
      purpose: "PROVISION_EXPENSE",
      direction: "CREDIT" as const,
      amount: magnitude,
      memo: {
        en: `Provision charge reversed — ${code}`,
        ar: `عكس تكلفة المخصص — ${code}`,
      },
    },
  ];
}

/** **THE REVERSAL MIRROR** — the reversed row's journal with its legs
 * swapped: the reversal of an ADDITION is the USE/RELEASE shape (DR
 * LIABILITY · CR EXPENSE); the reversal of a USE/RELEASE is the
 * ADDITION shape (DR EXPENSE · CR LIABILITY). The reversed row's facts
 * stand forever; the reversal carries their exact negation. */
function mirrorJournalLines(
  reversedKind: "ADDITION" | "USE" | "RELEASE",
  signedAmount: string,
  code: string,
): JournalSpec["lines"] {
  // The mirror of a kind is the other family's shape (the ADDITION ↔
  // USE/RELEASE pair) — the amount carries the negation of the
  // reversed row (sign free per 0249 §4's CHECK, the ledger's own
  // algebra does the rest).
  return movementJournalLines(
    reversedKind === "ADDITION" ? "USE" : "ADDITION",
    signedAmount,
    code,
  );
}

/** A fresh movement id (the INV-013 source key's own component — minted
 * with the row in the SAME ambient transaction; the domain-core's own
 * uuidv7, the store's id law). */
function generateMovementId(): string {
  return generateUuidV7();
}
