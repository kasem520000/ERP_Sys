/**
 * PHASE-066 (W-288 — T-03, CR-42, L2-02/IAS 20) — THE GOVERNMENT-GRANTS
 * SERVICE: the IAS 20 register's own application service + BOTH
 * RECOGNITION METHODS + THE D-06 MANUAL-FALLBACK RELEASE LADDER + THE
 * BR-111 FORFEITURE FLIP (the master plan's W-288 row; the work
 * order's deliverable set). THE POSTING-ENGINE MONOPOLY (D-04): every
 * grant posting — the recognition, the release rows, the forfeiture
 * reversal — rides the STANDING PostingService (ADR-0006/0007 — never a
 * second posting path, never a direct journal INSERT); the source keys
 * are INV-013-idempotent (`government_grant:{id}:recognize` ·
 * `…:release_{seq}` single-use per row [the fee_{seq} house precedent] ·
 * `…:forfeit`).
 *
 * - `createGrant` — THE AUTHORING ACT: the per-grant recognition-method
 *   election (DEFERRED_INCOME or DEDUCTION_FROM_ASSET — IAS 20's own
 *   two ways), the vesting span (REQUIRED for the deferred-income
 *   ladder, REFUSED for the deduction election — never a
 *   silently-ignored field), the conditions jsonb tracking (the
 *   met/unmet rows), the forfeiture-risk flag, and **THE D-05
 *   REQUIRES_VERIFICATION LAW: no grant without its cited source
 *   evidence — the typed refusal, zero writes** (the grantor's own
 *   letters, amounts, and conditions carry a documented citation;
 *   never fabricated grant terms). The row lands DRAFT.
 * - `recognizeGrant` — THE RECOGNITION ACT (DRAFT → ACTIVE, the
 *   journal + the flip in ONE ambient transaction):
 *   · DEFERRED_INCOME — **the grant as the deferred-income
 *     liability**: DR the purpose-mapped GRANT_RECEIVABLE · CR the
 *     purpose-mapped GRANT_DEFERRED_INCOME (0254's template markers —
 *     the 0207 rebate-pair precedent);
 *   · DEDUCTION_FROM_ASSET — **the netting at the asset link**: DR
 *     the purpose-mapped GRANT_RECEIVABLE · CR the tenant-designated
 *     ASSET account (the explicit-account-at-the-act discipline — the
 *     G-64 LC-margin shape; the grant nets against THAT asset's
 *     carrying basis, and the revaluation/depreciation implications
 *     ride the existing 026 machinery — never a grant-family purpose
 *     for the netting leg).
 * - `releaseGrant` — **THE D-06 MANUAL-FALLBACK LADDER**: the
 *   deferred-income release over the vesting schedule, ONE row at a
 *   time (DR GRANT_DEFERRED_INCOME · CR GRANT_INCOME at the schedule
 *   row's amount — the same journal shape every row; the 068 schedule
 *   engine, when it lands, drives the SAME `computeGrantReleaseSchedule`
 *   rows through the SAME seam with ZERO journal-shape changes — the
 *   documented schedule contract below).
 * - `forfeitGrant` — **THE BR-111 FORFEITURE FLIP**: when the
 *   conditions fail, the forfeiture REVERSES the posted pattern
 *   through the engine (DEFERRED_INCOME: DR the unreleased
 *   deferred-income remainder + DR the released-to-date grant-income
 *   clawback · CR the grant receivable at the full amount — IAS
 *   20.32's own letter, the repayment applied first against the
 *   unamortised deferred credit; DEDUCTION_FROM_ASSET: DR the linked
 *   asset account · CR the grant receivable — the netting restored).
 *   The flip NEVER fires silently: a grant with no posted recognition
 *   refuses typed (GrantForfeitureFlipsRecognitionError — zero
 *   residue), and the green flip ALWAYS posts the reversal journal.
 * - `retireGrant` — the DRAFT-only close-out terminal (a
 *   never-recognized grant leaves ZERO journals behind; the recognized
 *   grant's undo is the forfeiture reversal, never a silent retire —
 *   the D-03 register law: the terminals are UPDATEs, never deletes).
 * - `grantSchedule` — the release-schedule view (the disclosures-read
 *   plane): the schedule rows with their posted/pending flags +
 *   the released/remaining totals, all derived from the ENGINE'S OWN
 *   JOURNALS (the sanctioned probes — never a second posting ledger).
 *
 * THE BASE-CURRENCY LAW (disclosed): the register's own currency must
 * be the tenant's base currency at the posting acts — the grant
 * journals post through the engine at the base (the FX-plane grant
 * amortization is the 067/068 territory, never a guessed rate — the
 * D-05 law).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  GrantAmountInvalidError,
  GrantAssetLinkInvalidError,
  GrantAssetLinkRequiredError,
  GrantCodeConflictError,
  GrantCodeInvalidError,
  GrantConditionsInvalidError,
  GrantCurrencyUnsupportedError,
  GrantEvidenceRequiredError,
  GrantForfeitureFlipsRecognitionError,
  GrantInputInvalidError,
  GrantMethodInvalidError,
  GrantNotFoundError,
  GrantReleaseCompleteError,
  GrantReleaseSeqInvalidError,
  GrantStatusInvalidError,
  GrantVestingInvalidError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/grants.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register code's shape floor (0249's varchar(40) + the uq pair's
 * own tenant-unique reading — the RelatedPartyCodeShape class). */
export const GOV_GRANT_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The closed election vocabulary (IAS 20's own two ways; 0249's CHECK
 * mirrored at the service BEFORE the insert — the typed refusal at the
 * seam, the constraint as the final belt). */
export const GRANT_RECOGNITION_METHODS = ["DEFERRED_INCOME", "DEDUCTION_FROM_ASSET"] as const;

/** The posting source's own docType (the INV-013 key component). */
export const GRANT_SOURCE_TYPE = "government_grant";

/** The vesting span's band (0249's CHECK — 1…600 months). */
export const GRANT_VESTING_MAX_MONTHS = 600;

/** Money: a non-negative decimal at most 4dp (ADR-0009 — never a
 * binary float; the canonical wire shape). */
const AMOUNT_SHAPE = /^\d+(\.\d{1,4})?$/;

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip, never a guessed parse). */
function grantIsoDateFloor(value: string, field: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new GrantInputInvalidError(
      `the ${field} '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new GrantInputInvalidError(
      `the ${field} '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return value;
}

/** The grantor's name floor (0249's varchar(200)). */
export function grantGrantorFloor(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 200) {
    throw new GrantInputInvalidError(
      `the grantor must be 1…200 characters (the granting body's own name — never a blank)`,
    );
  }
  return trimmed;
}

/** The description floor (the grant's own nature — never blank). */
export function grantDescriptionFloor(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 2_000) {
    throw new GrantInputInvalidError(
      `the description must be 1…2000 characters (the grant's own nature — never a blank)`,
    );
  }
  return trimmed;
}

/** The per-grant election floor (the closed two-member vocabulary —
 * 0249's CHECK mirrored at the seam). */
export function grantMethodFloor(
  method: string,
): asserts method is store.GrantRecognitionMethod {
  if (!(GRANT_RECOGNITION_METHODS as readonly string[]).includes(method)) {
    throw new GrantMethodInvalidError(
      method,
      "not a member of the closed IAS 20 vocabulary",
    );
  }
}

/**
 * THE VESTING-SPAN LAW (the election's own shape): a DEFERRED_INCOME
 * grant carries its vesting span (the release ladder needs the number
 * of months — 1…600, 0249's CHECK mirrored); a DEDUCTION_FROM_ASSET
 * grant carries NONE (the election nets at recognition — there is no
 * ladder to vest over, never a silently-ignored field).
 */
export function grantVestingFloor(
  method: store.GrantRecognitionMethod,
  vestingMonths: number | null | undefined,
): number | null {
  if (method === "DEFERRED_INCOME") {
    if (
      vestingMonths === null ||
      vestingMonths === undefined ||
      !Number.isInteger(vestingMonths) ||
      vestingMonths < 1 ||
      vestingMonths > GRANT_VESTING_MAX_MONTHS
    ) {
      throw new GrantVestingInvalidError(
        `a DEFERRED_INCOME grant carries vestingMonths 1…${String(GRANT_VESTING_MAX_MONTHS)} (the release ladder needs the span) — received ${vestingMonths === null || vestingMonths === undefined ? "none" : String(vestingMonths)}`,
      );
    }
    return vestingMonths;
  }
  if (vestingMonths !== null && vestingMonths !== undefined) {
    throw new GrantVestingInvalidError(
      `a DEDUCTION_FROM_ASSET grant carries NO vesting span (the netting is immediate at recognition — never a silently-ignored field) — received ${String(vestingMonths)}`,
    );
  }
  return null;
}

/** The amount's floor: a real instrument carries a real amount (money
 * at most 4dp, strictly POSITIVE — a zero grant has no posting leg to
 * stand on). */
export function grantAmountFloor(amount: string): string {
  const trimmed = amount.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new GrantAmountInvalidError(amount);
  }
  if (new Decimal(trimmed).lessThanOrEqualTo(0)) {
    throw new GrantAmountInvalidError(amount);
  }
  return trimmed;
}

/** **THE D-05 EVIDENCE FLOOR** — the REQUIRES_VERIFICATION law at the
 * IAS 20 plane: every grant carries its cited source (the grant
 * letter, the program register, or the agreement that documents the
 * terms); absent/blank is the typed refusal, zero writes. */
export function grantEvidenceFloor(evidence: string | null | undefined, code: string): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0) {
    throw new GrantEvidenceRequiredError(code);
  }
  if (trimmed.length > 2_000) {
    throw new GrantEvidenceRequiredError(code);
  }
  return trimmed;
}

/** The conditions-tracking floor (the met/unmet rows): the shape is
 * {items: [{code, description, met}]} — a malformed shape refuses
 * typed, never a silent best-effort parse. */
export function grantConditionsFloor(value: unknown): store.GrantConditions {
  if (value === null || value === undefined) {
    return { items: [] };
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new GrantConditionsInvalidError(
      "the tracking object is {items: […]} (the jsonb column's own shape)",
    );
  }
  const items = (value as { items?: unknown }).items;
  if (items === undefined) {
    return { items: [] };
  }
  if (!Array.isArray(items)) {
    throw new GrantConditionsInvalidError("items is an array of condition rows");
  }
  const rows: store.GrantConditionItem[] = [];
  for (const item of items) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new GrantConditionsInvalidError("every condition row is an object");
    }
    const row = item as { code?: unknown; description?: unknown; met?: unknown };
    if (typeof row.code !== "string" || row.code.trim().length < 1 || row.code.trim().length > 40) {
      throw new GrantConditionsInvalidError("every condition row carries a code (1…40 chars)");
    }
    if (
      typeof row.description !== "string" ||
      row.description.trim().length < 1 ||
      row.description.trim().length > 500
    ) {
      throw new GrantConditionsInvalidError(
        "every condition row carries a description (1…500 chars)",
      );
    }
    if (typeof row.met !== "boolean") {
      throw new GrantConditionsInvalidError(
        "every condition row carries its met/unmet flag (a boolean)",
      );
    }
    rows.push({ code: row.code.trim(), description: row.description.trim(), met: row.met });
  }
  return { items: rows };
}

/**
 * Month addition with day clamping (pure — the schedule's due-date
 * engine, the murabaha schedule's own law): 2026-01-31 + 1 month =
 * 2026-02-28 (never a roll-over into March). Pure integer arithmetic —
 * no floating-point anywhere in the schedule (ADR-0009's spirit).
 */
export function grantAddMonthsClamped(isoDate: string, months: number): string {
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
 * shape** (the 068 engine will produce THESE rows identically; the
 * manual release ladder steps them one at a time through the SAME
 * journal shape — the seam that replaces the manual ladder, never a
 * journal-shape change). */
export interface GrantReleaseRow {
  /** The row's own 1…N sequence — the INV-013 source key's suffix
   * (`government_grant:{id}:release_{seq}`), single-use per row. */
  readonly seq: number;
  /** The release window's start — the recognition date's month
   * anniversaries: recognitionDate + (seq − 1) months (row 1 starts at
   * the recognition date itself; row k starts where row k−1 ended). */
  readonly periodStart: string;
  /** The release window's end = the due date (the month-anniversary
   * release point: recognitionDate + seq months, day-clamped). */
  readonly periodEnd: string;
  /** The release's own due date (= periodEnd — the straight-line
   * monthly cadence anchored at the recognition date). */
  readonly dueDate: string;
  /** The straight-line release amount at 4dp — the REMAINDER ON THE
   * LAST ROW (Σ rows = the grant amount EXACTLY, never a rounding
   * drift — the house discipline). */
  readonly amount: string;
}

/**
 * **THE D-06 SCHEDULE CONTRACT — computeSchedule(grant)**: the pure
 * straight-line monthly release computation over the grant's vesting
 * span, anchored at the recognition date. THE MANUAL FALLBACK (this
 * wave): the release act steps these rows one at a time, each posting
 * the SAME journal shape through the engine. THE 068 ENGINE (when it
 * lands): the schedule engine produces THESE rows identically and
 * drives them through the SAME seam — the documented interface that
 * replaces the manual ladder with ZERO journal-shape changes (the
 * phase doc §3's own letter: «the interface is the documented schedule
 * contract; 066 may ship with manual release if 068 lands later»).
 *
 * The straight-line split law: rows 1…N−1 carry amount ÷ N at 4dp
 * (HALF_UP); the LAST row carries the remainder (amount − Σ previous)
 * — Σ the schedule = the grant amount EXACTLY.
 */
export function computeGrantReleaseSchedule(input: {
  amount: string;
  vestingMonths: number;
  recognitionDate: string;
}): GrantReleaseRow[] {
  const count = input.vestingMonths;
  if (!Number.isInteger(count) || count < 1 || count > GRANT_VESTING_MAX_MONTHS) {
    throw new GrantVestingInvalidError(
      `computeGrantReleaseSchedule: vestingMonths must be an integer 1…${String(GRANT_VESTING_MAX_MONTHS)} — received ${String(count)}`,
    );
  }
  grantIsoDateFloor(input.recognitionDate, "recognitionDate");
  const amount = new Decimal(input.amount);
  const rows: GrantReleaseRow[] = [];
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
      : grantAddMonthsClamped(input.recognitionDate, seq - 1);
    const dueDate = grantAddMonthsClamped(input.recognitionDate, seq);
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

// -- the service --------------------------------------------------------------

/** The authoring act's input shape (the wire carries the loose zod
 * shape; the floors here hold the real validation). */
export interface CreateGrantInput {
  code: string;
  grantor: string;
  description: string;
  amount: string;
  currencyCode: string;
  recognitionMethod: string;
  vestingMonths?: number | null;
  conditions?: unknown;
  forfeitureRisk?: boolean;
  evidence?: string | null;
}

export interface UpdateGrantInput {
  grantor?: string;
  description?: string;
  conditions?: unknown;
  forfeitureRisk?: boolean;
  evidence?: string;
  vestingMonths?: number | null;
}

/** The recognition act's input (the DEDUCTION_FROM_ASSET election
 * requires the asset link — the related asset's carrying account). */
export interface RecognizeGrantInput {
  recognitionDate?: string;
  assetAccountId?: string | null;
}

export interface ReleaseGrantInput {
  seq?: number;
  releaseDate?: string;
}

export interface ForfeitGrantInput {
  forfeitDate?: string;
}

/** The release act's own result (the row + the engine's journal + the
 * ladder's remaining balance). */
export interface GrantReleaseResult {
  grant: store.GovernmentGrantRow;
  row: GrantReleaseRow;
  journalEntryId: string;
  entryNo: string | null;
  /** The remaining deferred-income balance AFTER this release (the
   * engine's own journals — Σ the grant amount − the posted debits). */
  remaining: string;
}

/** One schedule-view row (the disclosures-read plane's projection). */
export interface GrantScheduleRowView {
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

/** The schedule view (GET /api/v1/ifrs/grants/:id/schedule — the
 * release-schedule view on ifrs.disclosures.read). */
export interface GrantScheduleView {
  grantCode: string;
  recognitionDate: string;
  recognitionEntryNo: string | null;
  vestingMonths: number;
  currencyCode: string;
  amount: string;
  /** Σ the posted release rows (the engine's own journals). */
  releasedTotal: string;
  remainingTotal: string;
  complete: boolean;
  rows: readonly GrantScheduleRowView[];
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

@Injectable()
export class GrantsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every grant
    // journal rides the STANDING PostingService (the G-79 suite's own
    // pattern — imported + injected, never re-implemented, never a
    // direct journal INSERT).
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- the register (the authoring plane) -----------------------------------

  async createGrant(
    input: CreateGrantInput,
    actorId: string | null,
  ): Promise<store.GovernmentGrantRow> {
    const code = input.code.trim();
    if (!GOV_GRANT_CODE_SHAPE.test(code)) {
      throw new GrantCodeInvalidError(input.code);
    }
    const grantor = grantGrantorFloor(input.grantor);
    const description = grantDescriptionFloor(input.description);
    const amount = grantAmountFloor(input.amount);
    const currency = input.currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new GrantInputInvalidError(
        `the currency code '${input.currencyCode}' must be a 3-letter ISO-4217 code`,
      );
    }
    grantMethodFloor(input.recognitionMethod);
    const vestingMonths = grantVestingFloor(
      input.recognitionMethod,
      input.vestingMonths === undefined ? null : input.vestingMonths,
    );
    const conditions = grantConditionsFloor(input.conditions);
    // THE D-05 LAW (the evidence citation — the typed refusal without
    // it, zero writes; the grant never lands DRAFT unaudited).
    const evidence = grantEvidenceFloor(input.evidence, code);
    const existing = await store.findGrantByCode(code);
    if (existing !== undefined) {
      throw new GrantCodeConflictError(code);
    }
    const grant = await store.insertGrant({
      code,
      grantor,
      description,
      amount,
      currencyCode: currency,
      recognitionMethod: input.recognitionMethod,
      vestingMonths,
      conditions,
      forfeitureRisk: input.forfeitureRisk ?? false,
      sourceEvidence: evidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.grant_created",
      entityType: "government_grant",
      entityId: grant.id,
      actorId: actorId ?? undefined,
      after: {
        code: grant.code,
        grantor: grant.grantor,
        amount: grant.amount,
        currencyCode: grant.currencyCode,
        recognitionMethod: grant.recognitionMethod,
        vestingMonths: grant.vestingMonths,
        status: grant.status,
      },
    });
    return grant;
  }

  async getGrant(id: string): Promise<store.GovernmentGrantRow> {
    const grant = await store.findGrantById(id);
    if (grant === undefined) {
      throw new GrantNotFoundError(id);
    }
    return grant;
  }

  async listGrants(filter: {
    status?: string;
    recognitionMethod?: string;
    conditionStatus?: string;
  }): Promise<store.GovernmentGrantRow[]> {
    // The filters' own vocabulary floors (a bad status/method/condition
    // filter refuses typed — never an empty-board silent pass).
    if (filter.status !== undefined) {
      if (!["DRAFT", "ACTIVE", "FORFEITED", "RETIRED"].includes(filter.status)) {
        throw new GrantStatusInvalidError(filter.status, "the filter's own vocabulary");
      }
    }
    if (filter.recognitionMethod !== undefined) {
      grantMethodFloor(filter.recognitionMethod);
    }
    if (filter.conditionStatus !== undefined) {
      if (!["PENDING", "MET", "BREACHED"].includes(filter.conditionStatus)) {
        throw new GrantConditionsInvalidError(
          `the condition filter '${filter.conditionStatus}' is not a member of the PENDING · MET · BREACHED ladder`,
        );
      }
    }
    return store.listGrants({
      ...(filter.status === undefined
        ? {}
        : { status: filter.status as store.GrantStatus }),
      ...(filter.recognitionMethod === undefined
        ? {}
        : { recognitionMethod: filter.recognitionMethod as store.GrantRecognitionMethod }),
      ...(filter.conditionStatus === undefined
        ? {}
        : { conditionStatus: filter.conditionStatus as store.GrantConditionStatus }),
    });
  }

  /** The DRAFT-only metadata edit (the authoring plane's own shape — an
   * ACTIVE row's facts are frozen behind its posted journals; the
   * method election + the amount + the currency are the authoring
   * act's own, frozen at create — corrections are new grants). */
  async updateGrant(
    id: string,
    input: UpdateGrantInput,
    actorId: string | null,
  ): Promise<store.GovernmentGrantRow> {
    const grant = await store.findGrantById(id);
    if (grant === undefined) {
      throw new GrantNotFoundError(id);
    }
    if (grant.status !== "DRAFT") {
      throw new GrantStatusInvalidError(grant.status, "DRAFT (metadata edit)");
    }
    const grantor = input.grantor === undefined ? undefined : grantGrantorFloor(input.grantor);
    const description =
      input.description === undefined ? undefined : grantDescriptionFloor(input.description);
    const conditions =
      input.conditions === undefined ? undefined : grantConditionsFloor(input.conditions);
    const evidence =
      input.evidence === undefined ? undefined : grantEvidenceFloor(input.evidence, grant.code);
    const vestingMonths =
      input.vestingMonths === undefined
        ? undefined
        : grantVestingFloor(grant.recognitionMethod, input.vestingMonths);
    const updated = await store.updateGrant(id, {
      ...(grantor === undefined ? {} : { grantor }),
      ...(description === undefined ? {} : { description }),
      ...(conditions === undefined ? {} : { conditions }),
      ...(input.forfeitureRisk === undefined ? {} : { forfeitureRisk: input.forfeitureRisk }),
      ...(evidence === undefined ? {} : { sourceEvidence: evidence }),
      ...(vestingMonths === undefined ? {} : { vestingMonths }),
    });
    if (updated === undefined) {
      throw new GrantStatusInvalidError(grant.status, "DRAFT (metadata edit)");
    }
    await this.audit.record({
      action: "ifrs.grant_updated",
      entityType: "government_grant",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { version: grant.version },
      after: { version: updated.version },
    });
    return updated;
  }

  // -- THE RECOGNITION ACT (DRAFT → ACTIVE — both methods) --------------------

  /**
   * THE RECOGNITION ACT: the journal + the DRAFT → ACTIVE flip in ONE
   * ambient transaction (a failed posting rolls the flip back with it
   * — zero partial states). The per-grant election's own posting pair:
   *
   * · DEFERRED_INCOME — **the grant as the deferred-income liability**
   *   (source `government_grant:{id}:recognize`, INV-013 idempotent):
   *   DR GRANT_RECEIVABLE · CR GRANT_DEFERRED_INCOME at the full
   *   amount (0254's purpose markers);
   * · DEDUCTION_FROM_ASSET — **the netting at the asset link**: DR
   *   GRANT_RECEIVABLE · CR the tenant-designated ASSET account (the
   *   explicit-account-at-the-act discipline — the G-64 LC-margin
   *   shape; the grant reduces THAT asset's carrying basis, and the
   *   revaluation/depreciation implications ride the existing 026
   *   machinery).
   */
  async recognizeGrant(
    id: string,
    input: RecognizeGrantInput,
    actorId: string | null,
  ): Promise<{
    grant: store.GovernmentGrantRow;
    journalEntryId: string;
    entryNo: string | null;
  }> {
    const grant = await store.findGrantById(id);
    if (grant === undefined) {
      throw new GrantNotFoundError(id);
    }
    if (grant.status !== "DRAFT") {
      throw new GrantStatusInvalidError(grant.status, "ACTIVE (the recognition act)");
    }
    // THE BASE-CURRENCY LAW (disclosed): the grant journals post through
    // the engine at the tenant's base currency — never a guessed rate.
    const baseCurrency = await ownTenantBaseCurrency();
    if (grant.currencyCode !== baseCurrency) {
      throw new GrantCurrencyUnsupportedError(grant.currencyCode, baseCurrency);
    }
    const entryDate = grantIsoDateFloor(
      input.recognitionDate ?? todayIso(),
      "recognitionDate",
    );
    let spec: JournalSpec;
    if (grant.recognitionMethod === "DEFERRED_INCOME") {
      // THE GRANT AS THE DEFERRED-INCOME LIABILITY (IAS 20 — the
      // deferred-income method's recognition pair).
      spec = {
        source: { docType: GRANT_SOURCE_TYPE, docId: grant.id, operation: "recognize" },
        entryDate,
        reference: grant.code,
        description: {
          en: `Government grant ${grant.code} recognized as deferred income (IAS 20)`,
          ar: `اعتراف بالمنحة الحكومية ${grant.code} كإيراد مؤجل`,
        },
        currency: baseCurrency,
        lines: [
          {
            purpose: "GRANT_RECEIVABLE",
            direction: "DEBIT",
            amount: grant.amount,
            memo: {
              en: `Grant receivable — ${grant.code}`,
              ar: `المنحة المستحقة القبض — ${grant.code}`,
            },
          },
          {
            purpose: "GRANT_DEFERRED_INCOME",
            direction: "CREDIT",
            amount: grant.amount,
            memo: {
              en: `Deferred income — government grant ${grant.code}`,
              ar: `الإيراد المؤجل — منحة حكومية ${grant.code}`,
            },
          },
        ],
      };
    } else {
      // THE NETTING AT THE ASSET LINK (IAS 20 — the deduction-from-asset
      // method: the grant nets against the related asset's carrying
      // basis at recognition; the asset link is the tenant's own act).
      const assetAccountId = input.assetAccountId ?? null;
      if (assetAccountId === null) {
        throw new GrantAssetLinkRequiredError(grant.code);
      }
      await this.grantAssetLinkFloor(assetAccountId);
      spec = {
        source: { docType: GRANT_SOURCE_TYPE, docId: grant.id, operation: "recognize" },
        entryDate,
        reference: grant.code,
        description: {
          en: `Government grant ${grant.code} netted against the related asset (IAS 20 — deduction from asset)`,
          ar: `خصم المنحة الحكومية ${grant.code} من قيمة الأصل المرتبط`,
        },
        currency: baseCurrency,
        lines: [
          {
            purpose: "GRANT_RECEIVABLE",
            direction: "DEBIT",
            amount: grant.amount,
            memo: {
              en: `Grant receivable — ${grant.code}`,
              ar: `المنحة المستحقة القبض — ${grant.code}`,
            },
          },
          {
            accountId: assetAccountId,
            direction: "CREDIT",
            amount: grant.amount,
            memo: {
              en: `Asset basis netted by the grant — ${grant.code}`,
              ar: `خصم أساس الأصل بالمنحة — ${grant.code}`,
            },
          },
        ],
      };
    }
    const posted = await this.posting.post(spec, { postedBy: actorId });
    const flipped = await store.markGrantRecognized(id);
    const grantAfter =
      flipped !== undefined ? flipped : await store.findGrantById(id);
    if (grantAfter === undefined) {
      throw new GrantNotFoundError(id);
    }
    if (flipped === undefined) {
      // The converged replay (a racing recognize won the flip — the
      // engine returned the SAME entry by INV-013 on the source key)
      // is legal ONLY when the register already shows the posted pair;
      // anything else is the frozen ladder's typed refusal.
      if (grantAfter.status !== "ACTIVE") {
        throw new GrantStatusInvalidError(grantAfter.status, "ACTIVE (the recognition act)");
      }
    }
    await this.audit.record({
      action: "ifrs.grant_recognized",
      entityType: "government_grant",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: grant.status, version: grant.version },
      after: {
        status: grantAfter.status,
        version: grantAfter.version,
        recognitionMethod: grant.recognitionMethod,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        entryDate,
      },
    });
    return { grant: grantAfter, journalEntryId: posted.journalEntryId, entryNo: posted.entryNo };
  }

  /** The asset-link floor (the DEDUCTION_FROM_ASSET election's netting
   * target): a REAL, ACTIVE, postable ASSET-type leaf — the netting
   * reduces an asset's carrying basis, so a liability/revenue/group
   * account at the link is the typed refusal. */
  private async grantAssetLinkFloor(assetAccountId: string): Promise<void> {
    const account = await store.findGrantLinkedAccount(assetAccountId);
    if (account === undefined) {
      throw new GrantAssetLinkInvalidError(`no account resolves for '${assetAccountId}'`);
    }
    if (account.type !== "ASSET") {
      throw new GrantAssetLinkInvalidError(
        `account ${account.code} is a ${account.type} account — the netting reduces an ASSET's carrying basis (link the related asset's own carrying account)`,
      );
    }
    if (account.status !== "ACTIVE") {
      throw new GrantAssetLinkInvalidError(
        `account ${account.code} is not ACTIVE (status ${account.status}) — the linked account must be live at recognition`,
      );
    }
    if (!account.isPostable) {
      throw new GrantAssetLinkInvalidError(
        `account ${account.code} is not postable — the linked account must be a postable leaf`,
      );
    }
  }

  // -- THE D-06 MANUAL-FALLBACK RELEASE LADDER --------------------------------

  /**
   * THE RELEASE ACT (the manual schedule step): the deferred-income
   * release over the vesting schedule — ONE row at a time, DR
   * GRANT_DEFERRED_INCOME · CR GRANT_INCOME at the schedule row's own
   * amount (the SAME journal shape every row; source
   * `government_grant:{id}:release_{seq}` [the fee_{seq} house
   * precedent], INV-013 single-use per row
   * — an explicit re-release of a posted seq replays the stored
   * entry, zero new ledger effects). The 068 schedule engine, when it
   * lands, drives the SAME computeGrantReleaseSchedule rows through
   * the SAME seam — the D-06 contract, zero journal-shape changes.
   */
  async releaseGrant(
    id: string,
    input: ReleaseGrantInput,
    actorId: string | null,
  ): Promise<GrantReleaseResult> {
    const grant = await store.findGrantById(id);
    if (grant === undefined) {
      throw new GrantNotFoundError(id);
    }
    if (grant.status !== "ACTIVE") {
      throw new GrantStatusInvalidError(grant.status, "the release ladder (recognize first)");
    }
    if (grant.recognitionMethod !== "DEFERRED_INCOME") {
      throw new GrantMethodInvalidError(
        grant.recognitionMethod,
        "the DEDUCTION_FROM_ASSET election nets at recognition — there is no deferred-income ladder to release",
      );
    }
    const recognition = await store.findGrantRecognitionJournal(id);
    if (recognition === undefined) {
      // The impossible anomaly (the recognize act posts + flips in ONE
      // transaction) — surfaced typed, never a silent best-effort.
      throw new GrantStatusInvalidError(
        "ACTIVE (no posted recognition — an integrity anomaly)",
        "the release ladder",
      );
    }
    const schedule = computeGrantReleaseSchedule({
      amount: grant.amount,
      vestingMonths: grant.vestingMonths!,
      recognitionDate: recognition.entryDate.slice(0, 10),
    });
    const postedReleases = await store.listPostedReleases(id);
    const postedSeqs = new Set(postedReleases.map((row) => row.seq));
    let seq: number;
    if (input.seq === undefined) {
      // THE NEXT PENDING ROW — the manual ladder's own step.
      const next = schedule.find((row) => !postedSeqs.has(row.seq));
      if (next === undefined) {
        throw new GrantReleaseCompleteError(grant.code);
      }
      seq = next.seq;
    } else {
      if (
        !Number.isInteger(input.seq) ||
        input.seq < 1 ||
        input.seq > schedule.length
      ) {
        throw new GrantReleaseSeqInvalidError(input.seq, schedule.length);
      }
      seq = input.seq;
    }
    const row = schedule[seq - 1]!;
    const spec: JournalSpec = {
      source: { docType: GRANT_SOURCE_TYPE, docId: id, operation: `release_${String(seq)}` },
      entryDate: grantIsoDateFloor(input.releaseDate ?? row.dueDate, "releaseDate"),
      reference: grant.code,
      description: {
        en: `Government grant ${grant.code} — deferred-income release ${String(seq)}/${String(schedule.length)}`,
        ar: `تحرير إيراد مؤجل ${String(seq)} من ${String(schedule.length)} — منحة ${grant.code}`,
      },
      currency: grant.currencyCode,
      lines: [
        {
          purpose: "GRANT_DEFERRED_INCOME",
          direction: "DEBIT",
          amount: row.amount,
          memo: {
            en: `Deferred-income release — ${grant.code} row ${String(seq)}`,
            ar: `تحرير الإيراد المؤجل — ${grant.code} الدفعة ${String(seq)}`,
          },
        },
        {
          purpose: "GRANT_INCOME",
          direction: "CREDIT",
          amount: row.amount,
          memo: {
            en: `Government grant income — ${grant.code} row ${String(seq)}`,
            ar: `إيراد المنحة الحكومية — ${grant.code} الدفعة ${String(seq)}`,
          },
        },
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    // The remaining balance — the ENGINE'S OWN JOURNALS (the posted
    // debits on the release keys), never a second derivation.
    const releasedTotal = await store.sumReleasedGrantDebits(id);
    const remaining = new Decimal(grant.amount).minus(new Decimal(releasedTotal)).toFixed(4);
    await this.audit.record({
      action: "ifrs.grant_released",
      entityType: "government_grant",
      entityId: id,
      actorId: actorId ?? undefined,
      after: {
        seq,
        amount: row.amount,
        dueDate: row.dueDate,
        releasedTotal,
        remaining,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
      },
    });
    return {
      grant,
      row,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      remaining,
    };
  }

  // -- THE BR-111 FORFEITURE FLIP ----------------------------------------------

  /**
   * THE FORFEITURE ACT (BR-111 — the condition failure's own flip):
   * the forfeiture REVERSES the posted pattern through the engine —
   *
   * · DEFERRED_INCOME: DR the unreleased deferred-income remainder +
   *   DR the released-to-date grant-income clawback · CR the grant
   *   receivable at the FULL amount (IAS 20.32's own letter — the
   *   repayment applies FIRST against the unamortised deferred credit,
   *   the excess against the income that was recognized; the posted
   *   pattern's TOTAL reversal: the grant's net GL effect is ZERO);
   * · DEDUCTION_FROM_ASSET: DR the linked asset account (the netting
   *   restored — the asset's basis back up) · CR the grant receivable
   *   (the full amount; the netting journal's exact mirror).
   *
   * The flip NEVER fires silently: a grant with NO posted recognition
   * (a DRAFT row, or the impossible recognition-journal-missing
   * anomaly) refuses typed with ZERO residue, and the green flip
   * ALWAYS posts the reversal journal + lands the terminal FORFEITED
   * in the SAME ambient transaction (source
   * `government_grant:{id}:forfeit`, INV-013 idempotent).
   */
  async forfeitGrant(
    id: string,
    input: ForfeitGrantInput,
    actorId: string | null,
  ): Promise<{
    grant: store.GovernmentGrantRow;
    journalEntryId: string;
    entryNo: string | null;
  }> {
    const grant = await store.findGrantById(id);
    if (grant === undefined) {
      throw new GrantNotFoundError(id);
    }
    // THE BR-111 TYPED REFUSAL: the flip requires a posted recognition
    // pattern to reverse — a DRAFT grant never recognized refuses with
    // ZERO residue (no journal, no status move).
    if (grant.status !== "ACTIVE") {
      if (grant.status === "DRAFT") {
        throw new GrantForfeitureFlipsRecognitionError({ grantId: id, status: grant.status });
      }
      throw new GrantStatusInvalidError(grant.status, "FORFEITED (the terminal never re-enters)");
    }
    const recognition = await store.findGrantRecognitionJournal(id);
    if (recognition === undefined) {
      // The impossible anomaly (the recognize act posts + flips in ONE
      // transaction) — the same BR-111 refusal class, never silent.
      throw new GrantForfeitureFlipsRecognitionError({
        grantId: id,
        status: "ACTIVE (no posted recognition — an integrity anomaly)",
      });
    }
    const entryDate = grantIsoDateFloor(input.forfeitDate ?? todayIso(), "forfeitDate");
    const spec: JournalSpec = {
      source: { docType: GRANT_SOURCE_TYPE, docId: id, operation: "forfeit" },
      entryDate,
      reference: grant.code,
      description: {
        en: `Government grant ${grant.code} forfeited — the posted pattern reversed (IAS 20.32)`,
        ar: `مصادرة المنحة الحكومية ${grant.code} — عكس النمط المرحّل`,
      },
      currency: grant.currencyCode,
      lines: [],
    };
    if (grant.recognitionMethod === "DEFERRED_INCOME") {
      // The released-to-date clawback + the unreleased remainder — the
      // posted pattern's total reversal (a zero leg OMITTED, never a
      // zero-amount line the engine would refuse).
      const releasedTotal = await store.sumReleasedGrantDebits(id);
      const released = new Decimal(releasedTotal);
      const remaining = new Decimal(grant.amount).minus(released);
      if (remaining.isNegative()) {
        throw new GrantStatusInvalidError(
          "ACTIVE (the release ladder over-released — an integrity anomaly)",
          "the forfeiture reversal",
        );
      }
      spec.lines = [
        ...(released.isZero()
          ? []
          : [
              {
                purpose: "GRANT_INCOME",
                direction: "DEBIT" as const,
                amount: released.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
                memo: {
                  en: `Grant-income clawback — the released portion repaid (${grant.code})`,
                  ar: `استرداد إيراد المنحة — الجزء المحرر (${grant.code})`,
                },
              },
            ]),
        ...(remaining.isZero()
          ? []
          : [
              {
                purpose: "GRANT_DEFERRED_INCOME",
                direction: "DEBIT" as const,
                amount: remaining.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
                memo: {
                  en: `Unamortised deferred credit reversed — the repayment's first application (${grant.code})`,
                  ar: `عكس الإيراد المؤجل غير المستهلَك — التطبيق الأول للسداد (${grant.code})`,
                },
              },
            ]),
        {
          purpose: "GRANT_RECEIVABLE",
          direction: "CREDIT",
          amount: grant.amount,
          memo: {
            en: `Grant receivable reversed — forfeiture (${grant.code})`,
            ar: `عكس المنحة المستحقة القبض — مصادرة (${grant.code})`,
          },
        },
      ];
    } else {
      // The netting journal's exact mirror: the linked asset account's
      // basis restored (the CREDIT leg of the recognition journal — the
      // netting at the asset link), the receivable reversed at the full
      // amount.
      const netting = recognition.lines.find((line) => line.direction === "CREDIT");
      if (netting === undefined) {
        throw new GrantForfeitureFlipsRecognitionError({
          grantId: id,
          status: "ACTIVE (the recognition journal carries no netting leg — an integrity anomaly)",
        });
      }
      spec.lines = [
        {
          accountId: netting.accountId,
          direction: "DEBIT",
          amount: grant.amount,
          memo: {
            en: `Asset basis restored — the netting reversed (${grant.code})`,
            ar: `إعادة أساس الأصل — عكس الخصم (${grant.code})`,
          },
        },
        {
          purpose: "GRANT_RECEIVABLE",
          direction: "CREDIT",
          amount: grant.amount,
          memo: {
            en: `Grant receivable reversed — forfeiture (${grant.code})`,
            ar: `عكس المنحة المستحقة القبض — مصادرة (${grant.code})`,
          },
        },
      ];
    }
    const posted = await this.posting.post(spec, { postedBy: actorId });
    const flipped = await store.markGrantForfeited(id);
    if (flipped === undefined) {
      // The converged replay (a racing forfeit won the flip — the
      // engine returned the SAME entry by INV-013 on the forfeit key).
      const after = await store.findGrantById(id);
      if (after === undefined || after.status !== "FORFEITED") {
        throw new GrantStatusInvalidError(grant.status, "FORFEITED (the forfeiture flip)");
      }
      await this.audit.record({
        action: "ifrs.grant_forfeited",
        entityType: "government_grant",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { status: after.status, version: after.version },
      });
      return { grant: after, journalEntryId: posted.journalEntryId, entryNo: posted.entryNo };
    }
    await this.audit.record({
      action: "ifrs.grant_forfeited",
      entityType: "government_grant",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: grant.status, version: grant.version },
      after: {
        status: flipped.status,
        version: flipped.version,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        entryDate,
      },
    });
    return { grant: flipped, journalEntryId: posted.journalEntryId, entryNo: posted.entryNo };
  }

  // -- the terminals ------------------------------------------------------------

  /** The DRAFT-only close-out terminal (an UPDATE, never a delete — a
   * never-recognized grant leaves ZERO journals behind; the recognized
   * grant's undo is the forfeiture reversal, never a silent retire). */
  async retireGrant(
    id: string,
    actorId: string | null,
  ): Promise<store.GovernmentGrantRow> {
    const grant = await store.findGrantById(id);
    if (grant === undefined) {
      throw new GrantNotFoundError(id);
    }
    if (grant.status !== "DRAFT") {
      throw new GrantStatusInvalidError(grant.status, "RETIRED");
    }
    const retired = await store.markGrantRetired(id);
    if (retired === undefined) {
      throw new GrantStatusInvalidError(grant.status, "RETIRED");
    }
    await this.audit.record({
      action: "ifrs.grant_retired",
      entityType: "government_grant",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: grant.status, version: grant.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  // -- THE SCHEDULE VIEW (the disclosures-read plane) ---------------------------

  /**
   * THE RELEASE-SCHEDULE VIEW: the computeGrantReleaseSchedule rows
   * with their posted/pending flags + the released/remaining totals —
   * every posted flag and every total derived from THE ENGINE'S OWN
   * JOURNALS (the sanctioned probes; never a second posting ledger,
   * never a re-derivation of what the engine already recorded). The
   * 068 interface's own read plane: when the schedule engine lands,
   * THIS view is its output's mirror (D-06).
   */
  async grantSchedule(id: string): Promise<GrantScheduleView> {
    const grant = await store.findGrantById(id);
    if (grant === undefined) {
      throw new GrantNotFoundError(id);
    }
    if (grant.status !== "ACTIVE") {
      throw new GrantStatusInvalidError(grant.status, "the release schedule (recognize first)");
    }
    if (grant.recognitionMethod !== "DEFERRED_INCOME") {
      throw new GrantMethodInvalidError(
        grant.recognitionMethod,
        "the DEDUCTION_FROM_ASSET election nets at recognition — no deferred-income release schedule exists",
      );
    }
    const recognition = await store.findGrantRecognitionJournal(id);
    if (recognition === undefined) {
      throw new GrantStatusInvalidError(
        "ACTIVE (no posted recognition — an integrity anomaly)",
        "the release schedule",
      );
    }
    const schedule = computeGrantReleaseSchedule({
      amount: grant.amount,
      vestingMonths: grant.vestingMonths!,
      recognitionDate: recognition.entryDate.slice(0, 10),
    });
    const postedReleases = await store.listPostedReleases(id);
    const entryNoBySeq = new Map(postedReleases.map((row) => [row.seq, row.entryNo]));
    const releasedTotal = await store.sumReleasedGrantDebits(id);
    const rows: GrantScheduleRowView[] = schedule.map((row) => ({
      seq: row.seq,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      dueDate: row.dueDate,
      amount: row.amount,
      posted: entryNoBySeq.has(row.seq),
      entryNo: entryNoBySeq.get(row.seq) ?? null,
    }));
    return {
      grantCode: grant.code,
      recognitionDate: recognition.entryDate.slice(0, 10),
      recognitionEntryNo: recognition.entryNo,
      vestingMonths: grant.vestingMonths!,
      currencyCode: grant.currencyCode,
      amount: grant.amount,
      releasedTotal,
      remainingTotal: new Decimal(grant.amount).minus(new Decimal(releasedTotal)).toFixed(4),
      complete: rows.every((row) => row.posted),
      rows,
    };
  }
}
