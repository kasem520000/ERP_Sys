/**
 * PHASE-066 (W-291 — T-06, CR-42, L2-05/IFRS 3) — THE GOODWILL REGISTER
 * SERVICE (the master plan's W-291 row; the work order's deliverable A):
 * the register + the CGU allocation + the annual-test scheduling —
 * TEST-ONLY, NO AMORTIZATION (the IFRS 3 law: goodwill is never
 * amortized, it is impairment-tested annually through the STANDING
 * W-290 workflow).
 *
 * **THE D-07 SEQUENCING LAW (the 067-population note — the register's
 * own first law):** the register ships EMPTY-CAPABLE — the balances
 * populate only when PHASE-067 records business combinations (the
 * L2-05 disposition's own note). The tenant MAY record a row itself
 * (the register accepts the tenant's own recorded figure — 067's
 * landing zone), but NOTHING fabricates a balance: an empty register
 * is the honest state, and the annual test over zero goodwill
 * completes with the explicit EMPTY result — never a fabricated
 * opening balance, never a fabricated due date.
 *
 * - `createGoodwill` — THE AUTHORING ACT (ifrs.goodwill.manage at the
 *   route): the code + the description + the gross figure (the
 *   tenant's own recorded amount) + the CGU + the REQUIRED documented
 *   rationale of the initial allocation (the D-15 movement-history
 *   law); the CGU must be ACTIVE (the D-15 gate — only an approved
 *   unit carries goodwill); the row lands DRAFT with created_by = the
 *   author and its FIRST allocation window OPEN (the row's cgu_id is
 *   the current-membership pointer, kept in step by the same ambient
 *   transaction). **THE READ-ONLY FOLD FLOOR: the create input
 *   carries NO accumulated figure — a body that carries one REFUSES
 *   typed (GoodwillAccumulatedReadOnlyError) with ZERO writes; the
 *   fold starts at 0 and moves only through the W-290 postings.**
 * - `activateGoodwill` — the DRAFT → ACTIVE move (the row enters the
 *   tested population: the W-290 impairment machinery reads/adjusts
 *   ACTIVE rows only, and the annual-test discipline rides the ACTIVE
 *   register); the act re-validates the row's CURRENT CGU is ACTIVE
 *   (a retired unit never carries a fresh activation).
 * - `retireGoodwill` — the terminal (ACTIVE → RETIRED, the D-03
 *   register law: an UPDATE never a delete; a retired row never
 *   re-enters; the approve authority's own act — the balance leaves
 *   the tested population, its history intact).
 * - `updateGoodwill` — the DRAFT-only metadata edit (description; an
 *   ACTIVE row's facts are frozen behind the tested population).
 *   **THE READ-ONLY FOLD FLOOR verbatim: an edit carrying the
 *   accumulated figure REFUSES typed with ZERO writes.**
 * - `allocateGoodwillToCgu` — **THE D-15 REALLOCATION ACT**
 *   (ifrs.impairment.approve at the route — a membership change IS a
 *   definition change, the W-290 allocation pattern verbatim): only an
 *   ACTIVE row moves between units, only an ACTIVE (approved) unit
 *   takes the membership, the REQUIRED documented rationale lands on
 *   the window row, the no-op same-CGU re-allocation refuses typed,
 *   the prior window CLOSES exactly once (the ledger's single
 *   sanctioned UPDATE) and the successor INSERTs — the identity facts
 *   are never rewritten.
 * - `scheduleAnnualTest` — **THE SCHEDULING ACT** (ifrs.
 *   goodwill.manage at the route): the tenant sets the cadence —
 *   next_annual_test_at lands on the ACTIVE row (a real calendar
 *   date, never a guessed default; NULL = the honest unscheduled
 *   record until the tenant acts).
 * - `annualTestDue` — the due-date register view (the ACTIVE rows due
 *   at asOf — the discipline board; empty honestly when nothing is
 *   due).
 * - `runAnnualSweep` — **THE HONEST NO-BALANCES SWEEP (D-07's own
 *   proof)**: the annual test over zero goodwill COMPLETES with the
 *   explicit EMPTY result (scope REGISTER: the register carries no
 *   ACTIVE rows · scope CGU: the unit carries no ACTIVE goodwill) —
 *   the honest no-balances result with the honest zero aggregate,
 *   NEVER a fabricated opening balance, never a fabricated
 *   recoverable amount (the sweep surfaces the DUE rows for the
 *   tenant's own W-290 worksheet acts — the measurement itself is
 *   ALWAYS the tenant's evidenced act, the D-05 law; the sweep posts
 *   NOTHING). Audited as the sweep's own trail.
 * - `reconcileImpairmentEngine` — **THE READ-ONLY TIE CHECK WITH THE
 *   W-290 MACHINERY** (disclosed here, the work order's own letter):
 *   the register's accumulated_impairment MUST tie to the engine's
 *   posted impairment journals on goodwill sources — the fold over
 *   the COMPLETED IAS 36 tests' goodwill allocation rungs (each fact
 *   row carries its engine journal link), compared against the
 *   register's own column. The check NEVER writes and NEVER
 *   auto-repairs: a divergence surfaces in the read (tied: false),
 *   the register's only sanctioned writer is the W-290 engine's own
 *   postings — a divergence is an incident to investigate, never a
 *   number to massage.
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import * as cguStore from "../infrastructure/cgu.store";
import { goodwillEngineAccumulated } from "../infrastructure/impairment.store";
import * as store from "../infrastructure/goodwill.store";
import {
  GoodwillAccumulatedReadOnlyError,
  GoodwillAllocationReasonRequiredError,
  GoodwillAllocationStateError,
  GoodwillAmountInvalidError,
  GoodwillAnnualTestScheduleInvalidError,
  GoodwillAnnualTestStateError,
  GoodwillCodeConflictError,
  GoodwillCodeInvalidError,
  GoodwillNotFoundError,
  GoodwillStatusInvalidError,
} from "../domain/ifrs-errors";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register code's shape floor (0250 §3's varchar(40) + the uq
 * pair's own tenant-unique reading — the related-party/grants/CGU
 * code class). */
export const GOODWILL_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The description band (0250 §3's NOT NULL text — the house's own
 * 2,000-character documentation ceiling). */
export const GOODWILL_DESCRIPTION_MAX = 2_000;

/** The allocation rationale band (0257 §1's own CHECK). */
export const GOODWILL_REASON_MAX = 2_000;

/** Money: a non-negative decimal at most 4dp (ADR-0009 — never a
 * binary float; the canonical wire shape). */
const AMOUNT_SHAPE = /^\d+(\.\d{1,4})?$/;

/** The annual-test due date's shape: a REAL calendar date YYYY-MM-DD
 * (never a guessed default — the tenant's own cadence). */
const ISO_DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

export function goodwillCodeFloor(code: string): string {
  const trimmed = code.trim();
  if (!GOODWILL_CODE_SHAPE.test(trimmed)) {
    throw new GoodwillCodeInvalidError(
      `the code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape`,
    );
  }
  return trimmed;
}

export function goodwillDescriptionFloor(description: string | null | undefined): string {
  const trimmed = (description ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > GOODWILL_DESCRIPTION_MAX) {
    throw new GoodwillCodeInvalidError(
      `the description is 1…${GOODWILL_DESCRIPTION_MAX} characters (a goodwill record carries its documented description)`,
    );
  }
  return trimmed;
}

/** The non-negative gross-amount floor (≤4dp — the tenant's own
 * recorded figure, NEVER a fabricated balance). */
export function goodwillAmountFloor(value: string): string {
  const trimmed = value.trim();
  if (!AMOUNT_SHAPE.test(trimmed)) {
    throw new GoodwillAmountInvalidError(
      `the gross amount '${value}' must be a non-negative decimal with at most four decimals`,
    );
  }
  return trimmed;
}

/** **THE ALLOCATION RATIONALE FLOOR** — the D-15 movement-history
 * mitigation's own input law (the W-290 cguReasonFloor pattern
 * verbatim): no membership change without its documented reason (the
 * typed refusal, zero writes). */
export function goodwillReasonFloor(
  reason: string | null | undefined,
  goodwillCode: string,
  cguCode: string,
): string {
  const trimmed = (reason ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > GOODWILL_REASON_MAX) {
    throw new GoodwillAllocationReasonRequiredError(goodwillCode, cguCode);
  }
  return trimmed;
}

/** The annual-test due-date floor: a REAL calendar date (YYYY-MM-DD —
 * the shape AND the calendar: 2027-02-30 refuses typed, never a
 * best-effort parse). */
export function goodwillAnnualDateFloor(value: string): string {
  const trimmed = value.trim();
  if (!ISO_DATE_SHAPE.test(trimmed)) {
    throw new GoodwillAnnualTestScheduleInvalidError(
      `the due date '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const [year, month, day] = trimmed.split("-").map((part) => Number.parseInt(part, 10));
  const probe = new Date(Date.UTC(year!, month! - 1, day!));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month! - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new GoodwillAnnualTestScheduleInvalidError(
      `the due date '${value}' is not a real calendar date`,
    );
  }
  return trimmed;
}

// -- the input shapes ----------------------------------------------------------

export interface CreateGoodwillInput {
  code: string;
  description: string;
  cguId: string;
  grossAmount: string;
  /** The REQUIRED documented rationale of the INITIAL allocation (the
   * D-15 movement-history law — the first membership change carries
   * its trail like every other). */
  reason: string;
  /** **THE READ-ONLY FOLD FLOOR**: a create act carrying the
   * accumulated figure REFUSES typed — the fold starts at 0 and moves
   * only through the W-290 postings. */
  accumulatedImpairment?: unknown;
}

export interface UpdateGoodwillInput {
  description?: string;
  /** **THE READ-ONLY FOLD FLOOR verbatim** (never a direct edit). */
  accumulatedImpairment?: unknown;
}

export interface AllocateGoodwillInput {
  cguId: string;
  reason: string;
}

/** One due-date register row (the annual-test discipline board's own
 * shape — the honest register read, zeros included honestly). */
export interface GoodwillDueRow {
  goodwillId: string;
  code: string;
  cguId: string;
  cguCode: string | null;
  grossAmount: string;
  accumulatedImpairment: string;
  carrying: string;
  nextAnnualTestAt: string | null;
}

/** **THE HONEST NO-BALANCES SWEEP's own result** (D-07's own proof):
 * EMPTY — the scope carries ZERO ACTIVE goodwill (the explicit
 * no-balances completion, the honest zero aggregate, never a
 * fabricated opening balance) · DUE — at least one row due at asOf ·
 * NOT_DUE — rows in scope, none due at asOf (the never-scheduled rows
 * carry their honest NULL due date). */
export interface AnnualSweepResult {
  outcome: "EMPTY" | "DUE" | "NOT_DUE";
  asOf: string;
  scope: "REGISTER" | "CGU";
  cguId: string | null;
  cguCode: string | null;
  /** Σ the in-scope rows' carrying — the honest aggregate ("0.0000"
   * over an empty scope: the D-07 no-balances number, never a
   * fabricated one). */
  goodwillCarrying: string;
  /** The in-scope ACTIVE row count (0 on EMPTY — the honest zero). */
  inScope: number;
  /** The due subset (empty unless outcome DUE) — the tenant's own
   * W-290 worksheet acts complete each row's test; the sweep NEVER
   * fabricates the measurement (the D-05 law). */
  due: readonly GoodwillDueRow[];
}

/** One reconciliation row (the read-only tie check's own shape — a
 * divergence surfaces, it is never auto-repaired). */
export interface GoodwillReconciliationRow {
  goodwillId: string;
  code: string;
  status: string;
  cguCode: string | null;
  /** The register's own column (the W-290 postings' only sanctioned
   * write target). */
  registerAccumulated: string;
  /** The fold over the COMPLETED IAS 36 tests' goodwill allocation
   * rungs — the engine's posted impairment journals on the goodwill
   * source. */
  engineAccumulated: string;
  tied: boolean;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

@Injectable()
export class GoodwillService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  private async requireGoodwill(goodwillId: string): Promise<store.GoodwillRow> {
    const row = await store.findGoodwillById(goodwillId);
    if (row === undefined) {
      throw new GoodwillNotFoundError(goodwillId);
    }
    return row;
  }

  /** The D-15 CGU floor (the W-290 allocation pattern verbatim): only
   * an ACTIVE (approved) unit carries goodwill — arbitrary CGU splits
   * distort impairment, the definition change is the approval
   * authority's own act. */
  private async requireActiveCgu(cguId: string): Promise<cguStore.CguRow> {
    const cgu = await cguStore.findCguById(cguId);
    if (cgu === undefined) {
      throw new GoodwillAllocationStateError(
        `no cash-generating unit resolves for '${cguId}'`,
        { cguId },
      );
    }
    if (cgu.status !== "ACTIVE") {
      throw new GoodwillAllocationStateError(
        `only an ACTIVE (approved) cash-generating unit carries goodwill — ${cgu.code} is ${cgu.status} (the D-15 gate: the definition change requires the approval authority)`,
        { cguId, cguStatus: cgu.status },
      );
    }
    return cgu;
  }

  /** **THE READ-ONLY FOLD FLOOR** (the create/edit acts' own guard):
   * a body that carries the accumulated figure REFUSES typed with
   * ZERO writes — the fold moves only through the W-290 postings. */
  private refuseAccumulatedInput(carried: unknown, act: string): void {
    if (carried !== undefined && carried !== null) {
      throw new GoodwillAccumulatedReadOnlyError(
        `the ${act} carries an accumulated-impairment figure (${String(carried)}) — the column moves only through the posted IAS 36 impairment tests' own allocation rungs (the W-290 engine's postings), never a direct edit, never a fabricated opening balance`,
      );
    }
  }

  // -- THE REGISTER (the authoring + lifecycle plane) ---------------------------

  /**
   * THE AUTHORING ACT — the tenant's own recorded row (the 067 landing
   * zone: 067 populates the balances via combinations later; the
   * register accepts the tenant's figure now). The row lands DRAFT
   * with its FIRST allocation window OPEN (the REQUIRED documented
   * rationale on the initial membership — the D-15 movement-history
   * law); the CGU must be ACTIVE; the accumulated fold starts at 0
   * (NEVER a fabricated opening balance — a body carrying the figure
   * refuses typed).
   */
  async createGoodwill(
    input: CreateGoodwillInput,
    actorId: string | null,
  ): Promise<store.GoodwillRow> {
    this.refuseAccumulatedInput(input.accumulatedImpairment, "create act");
    const code = goodwillCodeFloor(input.code);
    const description = goodwillDescriptionFloor(input.description);
    const grossAmount = goodwillAmountFloor(input.grossAmount);
    const existing = await store.findGoodwillByCode(code);
    if (existing !== undefined) {
      throw new GoodwillCodeConflictError(code);
    }
    const cgu = await this.requireActiveCgu(input.cguId);
    const reason = goodwillReasonFloor(input.reason, code, cgu.code);
    const row = await store.insertGoodwill({
      code,
      description,
      cguId: cgu.id,
      grossAmount,
      createdBy: actorId,
    });
    // THE FIRST ALLOCATION WINDOW (the initial membership IS a
    // membership change — its trail rides the append-only ledger).
    await store.insertGoodwillAllocation({
      goodwillId: row.id,
      cguId: cgu.id,
      reason,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.goodwill_created",
      entityType: "goodwill_record",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        code: row.code,
        cguId: cgu.id,
        cguCode: cgu.code,
        grossAmount: row.grossAmount,
        accumulatedImpairment: row.accumulatedImpairment,
        status: row.status,
        allocationReason: reason,
      },
    });
    return row;
  }

  /** The DRAFT-only metadata edit (an ACTIVE row's facts are frozen —
   * it stands in the tested population the W-290 impairment math
   * reads). */
  async updateGoodwill(
    goodwillId: string,
    input: UpdateGoodwillInput,
    actorId: string | null,
  ): Promise<store.GoodwillRow> {
    this.refuseAccumulatedInput(input.accumulatedImpairment, "edit act");
    const row = await this.requireGoodwill(goodwillId);
    if (row.status !== "DRAFT") {
      throw new GoodwillStatusInvalidError(
        `${row.code} is ${row.status} — only a DRAFT row takes the metadata edit (an ACTIVE row stands in the tested population; the correction is a new row)`,
        { goodwillId, status: row.status },
      );
    }
    const description =
      input.description === undefined ? undefined : goodwillDescriptionFloor(input.description);
    if (description === undefined) {
      return row;
    }
    const updated = await store.updateGoodwill(goodwillId, { description });
    if (updated === undefined) {
      throw new GoodwillStatusInvalidError(
        "a racing act won the metadata edit — the row is no longer DRAFT",
        { goodwillId },
      );
    }
    await this.audit.record({
      action: "ifrs.goodwill_updated",
      entityType: "goodwill_record",
      entityId: goodwillId,
      actorId: actorId ?? undefined,
      before: { version: row.version, description: row.description },
      after: { version: updated.version, description: updated.description },
    });
    return updated;
  }

  /** The DRAFT → ACTIVE move (the row enters the tested population);
   * the act re-validates the CURRENT CGU is ACTIVE (a retired unit
   * never carries a fresh activation). */
  async activateGoodwill(
    goodwillId: string,
    actorId: string | null,
  ): Promise<store.GoodwillRow> {
    const row = await this.requireGoodwill(goodwillId);
    if (row.status !== "DRAFT") {
      throw new GoodwillStatusInvalidError(
        `${row.code} is ${row.status} — only a DRAFT row activates (the ladder's own floor)`,
        { goodwillId, status: row.status },
      );
    }
    await this.requireActiveCgu(row.cguId);
    const activated = await store.activateGoodwill(goodwillId);
    if (activated === undefined) {
      throw new GoodwillStatusInvalidError(
        "a racing act won the activation move — the row is no longer DRAFT",
        { goodwillId },
      );
    }
    await this.audit.record({
      action: "ifrs.goodwill_activated",
      entityType: "goodwill_record",
      entityId: goodwillId,
      actorId: actorId ?? undefined,
      before: { status: row.status, version: row.version },
      after: { status: activated.status, version: activated.version },
    });
    return activated;
  }

  /** The terminal (ACTIVE → RETIRED — the D-03 register law: an
   * UPDATE never a delete; a retired row never re-enters; the
   * balance leaves the tested population with its history intact). */
  async retireGoodwill(
    goodwillId: string,
    actorId: string | null,
  ): Promise<store.GoodwillRow> {
    const row = await this.requireGoodwill(goodwillId);
    if (row.status !== "ACTIVE") {
      throw new GoodwillStatusInvalidError(
        `${row.code} is ${row.status} — only an ACTIVE row retires (the RETIRED terminal never re-enters, the D-03 register law)`,
        { goodwillId, status: row.status },
      );
    }
    const retired = await store.retireGoodwill(goodwillId);
    if (retired === undefined) {
      throw new GoodwillStatusInvalidError(
        "a racing act won the retirement move — the row is no longer ACTIVE",
        { goodwillId },
      );
    }
    await this.audit.record({
      action: "ifrs.goodwill_retired",
      entityType: "goodwill_record",
      entityId: goodwillId,
      actorId: actorId ?? undefined,
      before: { status: row.status, version: row.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  async getGoodwill(goodwillId: string): Promise<store.GoodwillRow> {
    return this.requireGoodwill(goodwillId);
  }

  async listGoodwill(filter: {
    status?: string;
    cguId?: string;
  }): Promise<store.GoodwillRow[]> {
    let status: store.GoodwillStatus | undefined;
    if (filter.status !== undefined) {
      if (!["DRAFT", "ACTIVE", "RETIRED"].includes(filter.status)) {
        throw new GoodwillStatusInvalidError(
          `the status filter '${filter.status}' is not a member of the vocabulary (DRAFT · ACTIVE · RETIRED)`,
        );
      }
      status = filter.status as store.GoodwillStatus;
    }
    return store.listGoodwill({
      ...(status === undefined ? {} : { status }),
      ...(filter.cguId === undefined || filter.cguId === "" ? {} : { cguId: filter.cguId }),
    });
  }

  // -- THE D-15 APPEND-ONLY ALLOCATION LEDGER (the membership acts) ------------

  /**
   * THE REALLOCATION ACT (the approve authority — a membership change
   * IS a definition change, the W-290 allocation pattern verbatim):
   * the REQUIRED rationale lands on the window row; the prior window
   * CLOSES exactly once (the ledger's single sanctioned UPDATE) and
   * the successor INSERTs; the row's cgu_id pointer moves in the SAME
   * ambient transaction; the no-op (the same CGU) refuses typed.
   */
  async allocateGoodwillToCgu(
    goodwillId: string,
    input: AllocateGoodwillInput,
    actorId: string | null,
  ): Promise<store.GoodwillAllocationRow> {
    const row = await this.requireGoodwill(goodwillId);
    if (row.status !== "ACTIVE") {
      throw new GoodwillAllocationStateError(
        `only an ACTIVE goodwill row moves between units — ${row.code} is ${row.status} (the tested population's membership is the impairment-relevant fact)`,
        { goodwillId, status: row.status },
      );
    }
    const cgu = await this.requireActiveCgu(input.cguId);
    const reason = goodwillReasonFloor(input.reason, row.code, cgu.code);
    if (row.cguId === cgu.id) {
      throw new GoodwillAllocationStateError(
        `goodwill ${row.code} already carries the membership of CGU ${cgu.code} — the no-op re-allocation refuses typed, never a silent re-stamp`,
        { goodwillId, cguId: cgu.id },
      );
    }
    // THE WINDOW CLOSE (the ledger's single sanctioned UPDATE — the
    // movement history keeps the prior membership exactly as it was).
    const closed = await store.closeGoodwillWindow(goodwillId);
    if (closed === undefined) {
      throw new GoodwillAllocationStateError(
        `goodwill ${row.code} carries no open allocation window to close (the register and the ledger drifted — investigate before any move)`,
        { goodwillId },
      );
    }
    // THE CURRENT-POINTER MOVE + THE SUCCESSOR WINDOW (one ambient
    // transaction — the pointer and the open window are never a
    // drifting pair).
    const moved = await store.moveGoodwillCgu(goodwillId, cgu.id);
    if (moved === undefined) {
      throw new GoodwillAllocationStateError(
        `goodwill ${row.code} is no longer ACTIVE — the reallocation cannot apply (a racing act won the move)`,
        { goodwillId },
      );
    }
    const allocation = await store.insertGoodwillAllocation({
      goodwillId,
      cguId: cgu.id,
      reason,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.goodwill_cgu_allocated",
      entityType: "goodwill_cgu_allocation",
      entityId: allocation.id,
      actorId: actorId ?? undefined,
      before: { priorCguId: closed.cguId, priorFrom: closed.effectiveFrom },
      after: { goodwillCode: row.code, cguCode: cgu.code, reason },
    });
    return allocation;
  }

  /** The movement-history walk (the D-15 audit trail — one goodwill
   * row's windows newest-first, or the whole ledger when unpinned). */
  async listAllocationHistory(goodwillId?: string): Promise<store.GoodwillAllocationRow[]> {
    if (goodwillId !== undefined) {
      await this.requireGoodwill(goodwillId);
    }
    return store.listGoodwillAllocationHistory(goodwillId);
  }

  // -- THE ANNUAL-TEST SCHEDULING (the discipline plane) -----------------------

  /**
   * **THE SCHEDULING ACT** — the tenant sets the cadence:
   * next_annual_test_at lands on the ACTIVE row (a real calendar
   * date, never a guessed default; the honest unscheduled record is
   * NULL until the tenant acts).
   */
  async scheduleAnnualTest(
    goodwillId: string,
    nextAnnualTestAt: string,
    actorId: string | null,
  ): Promise<store.GoodwillRow> {
    const dueDate = goodwillAnnualDateFloor(nextAnnualTestAt);
    const row = await this.requireGoodwill(goodwillId);
    if (row.status !== "ACTIVE") {
      throw new GoodwillAnnualTestStateError(
        `the annual-test cadence rides an ACTIVE row — ${row.code} is ${row.status} (a DRAFT row has not entered the tested population; a RETIRED row has left it)`,
        { goodwillId, status: row.status },
      );
    }
    const scheduled = await store.scheduleGoodwillAnnualTest(goodwillId, dueDate);
    if (scheduled === undefined) {
      throw new GoodwillAnnualTestStateError(
        `goodwill ${row.code} is no longer ACTIVE — the scheduling cannot apply (a racing act won the move)`,
        { goodwillId },
      );
    }
    await this.audit.record({
      action: "ifrs.goodwill_annual_test_scheduled",
      entityType: "goodwill_record",
      entityId: goodwillId,
      actorId: actorId ?? undefined,
      before: { nextAnnualTestAt: row.nextAnnualTestAt },
      after: { nextAnnualTestAt: scheduled.nextAnnualTestAt },
    });
    return scheduled;
  }

  private dueRowOf(row: store.GoodwillRow): GoodwillDueRow {
    return {
      goodwillId: row.id,
      code: row.code,
      cguId: row.cguId,
      cguCode: row.cguCode,
      grossAmount: row.grossAmount,
      accumulatedImpairment: row.accumulatedImpairment,
      carrying: row.carrying,
      nextAnnualTestAt: row.nextAnnualTestAt,
    };
  }

  /** The due-date register view (the ACTIVE rows due at asOf — the
   * discipline board; empty honestly when nothing is due). */
  async annualTestDue(filter: {
    asOf?: string;
    cguId?: string;
  }): Promise<readonly GoodwillDueRow[]> {
    const asOf = filter.asOf === undefined ? todayIso() : goodwillAnnualDateFloor(filter.asOf);
    const rows = await store.listGoodwill({
      status: "ACTIVE",
      ...(filter.cguId === undefined || filter.cguId === "" ? {} : { cguId: filter.cguId }),
    });
    return rows
      .filter((row) => row.nextAnnualTestAt !== null && row.nextAnnualTestAt <= asOf)
      .map((row) => this.dueRowOf(row));
  }

  /**
   * **THE HONEST NO-BALANCES SWEEP (D-07's own proof)** — the annual
   * test over zero goodwill COMPLETES with the explicit EMPTY result:
   * the scope carries no ACTIVE goodwill (the whole register, or the
   * pinned unit's own population) → outcome EMPTY with the honest
   * zero aggregate — NEVER a fabricated opening balance, never a
   * fabricated measurement. Rows in scope: the DUE rows surface for
   * the tenant's own W-290 worksheet acts (the sweep NEVER fabricates
   * the recoverable amount — the D-05 law; the sweep posts NOTHING);
   * the never-scheduled rows carry their honest NULL due date. The
   * act rides the tenant's own audit trail.
   */
  async runAnnualSweep(
    filter: { asOf?: string; cguId?: string },
    actorId: string | null,
  ): Promise<AnnualSweepResult> {
    const asOf = filter.asOf === undefined ? todayIso() : goodwillAnnualDateFloor(filter.asOf);
    let cguId: string | null = null;
    let cguCode: string | null = null;
    if (filter.cguId !== undefined && filter.cguId !== "") {
      // THE D-15 GATE (the W-290 cguCarrying floor verbatim): the
      // tested population is the approved units' — only an ACTIVE
      // unit's sweep runs.
      const cgu = await this.requireActiveCgu(filter.cguId);
      cguId = cgu.id;
      cguCode = cgu.code;
    }
    const rows = await store.listGoodwill({
      status: "ACTIVE",
      ...(cguId === null ? {} : { cguId }),
    });
    const due = rows
      .filter((row) => row.nextAnnualTestAt !== null && row.nextAnnualTestAt <= asOf)
      .map((row) => this.dueRowOf(row));
    const goodwillCarrying = rows.reduce(
      (acc, row) => new Decimal(acc).plus(new Decimal(row.carrying)),
      new Decimal(0),
    );
    const outcome: AnnualSweepResult["outcome"] =
      rows.length === 0 ? "EMPTY" : due.length > 0 ? "DUE" : "NOT_DUE";
    const result: AnnualSweepResult = {
      outcome,
      asOf,
      scope: cguId === null ? "REGISTER" : "CGU",
      cguId,
      cguCode,
      goodwillCarrying: goodwillCarrying
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4),
      inScope: rows.length,
      due,
    };
    await this.audit.record({
      action: "ifrs.goodwill_annual_sweep_run",
      entityType: "goodwill_record",
      // THE REGISTER-SCOPE SEAL (the trade-expiry-sweep pattern: a
      // register-wide act carries the TENANT'S OWN uuid — the audit
      // trail's entity_id is a real uuid by construction, never a
      // free-text marker).
      entityId: cguId ?? requireTenantContext().tenantId,
      actorId: actorId ?? undefined,
      after: {
        outcome,
        asOf,
        scope: result.scope,
        cguId,
        cguCode,
        inScope: rows.length,
        dueCount: due.length,
        goodwillCarrying: result.goodwillCarrying,
      },
    });
    return result;
  }

  // -- THE READ-ONLY TIE CHECK (the W-290 machinery reconciliation) -------------

  /**
   * **THE RECONCILIATION WITH THE W-290 MACHINERY** — the register's
   * accumulated_impairment must tie to the engine's posted impairment
   * journals on goodwill sources: the fold over the COMPLETED IAS 36
   * tests' goodwill allocation rungs (each fact row carries its
   * engine journal link) compared against the register's own column.
   * READ-ONLY: the check NEVER writes and NEVER auto-repairs — a
   * divergence surfaces (tied: false) as an incident to investigate,
   * never a number to massage (the register's only sanctioned writer
   * is the W-290 engine's own postings).
   */
  async reconcileImpairmentEngine(): Promise<{
    rows: readonly GoodwillReconciliationRow[];
    allTied: boolean;
  }> {
    const rows = await store.listGoodwill({});
    const reconciliation: GoodwillReconciliationRow[] = [];
    for (const row of rows) {
      const engineAccumulated = await goodwillEngineAccumulated(row.id);
      const register = new Decimal(row.accumulatedImpairment);
      const engine = new Decimal(engineAccumulated);
      reconciliation.push({
        goodwillId: row.id,
        code: row.code,
        status: row.status,
        cguCode: row.cguCode,
        registerAccumulated: register.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        engineAccumulated: engine.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        tied: register.eq(engine),
      });
    }
    return { rows: reconciliation, allTied: reconciliation.every((row) => row.tied) };
  }
}
