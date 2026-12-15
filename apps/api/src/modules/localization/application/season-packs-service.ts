/**
 * PHASE-063 (W-236 — T-06, D-05 + DF-02): THE SEASON PACKS SERVICE —
 * the seasonal register's application plane:
 *
 * - THE PACK CRUD + THE FROZEN LIFECYCLE (draft → active → archived,
 *   the audited moves; the window edits close at activation — an
 *   active season is a locked plan);
 * - THE DEMAND PROFILES (the per-item uplift/factor register — the
 *   043 feed's own authoring surface; upsert on the (pack, item)
 *   natural key);
 * - THE WINDOW DERIVATION READ (the Umm al-Qura service is the
 *   single source — hijriMonthBounds; never fabricated season data);
 * - THE BUDGET MATERIALIZATION — the pack's budget_template becomes a
 *   REAL DRAFT budget + grid through the EXISTING budgeting services
 *   (BudgetVersionService.create + BudgetGridService.replaceGrid —
 *   the existing planes' own validation and audit ride every line;
 *   never a parallel budgets table);
 * - THE SEASONAL SHIFT APPLY — the pack's shift_pattern goes through
 *   the EXISTING 045 roster engine (ShiftService.applyRotation over
 *   the pack window — the engine's own validations, typed refusals,
 *   MANUAL-cell preservation, and audit ride verbatim; never a second
 *   roster engine).
 */
import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { BudgetGridService } from "../../budgeting/application/budget-grid-service";
import { BudgetVersionService } from "../../budgeting/application/budget-version-service";
import { listPeriodsOfYear } from "../../budgeting/infrastructure/budgeting.store";
import { ShiftService } from "../../hr/application/shift-service";
import {
  SeasonBudgetWindowError,
  SeasonPackInvalidError,
  SeasonPackNotFoundError,
  SeasonPackStateError,
  SeasonShiftPatternError,
} from "../domain/localization-errors";
import {
  SEASON_BUDGET_TEMPLATE_MAX_LINES,
  SEASON_KINDS,
  SEASON_SHIFT_PATTERN_LENGTH,
  SEASON_TRANSITIONS,
  deriveSeasonWindow,
  isIsoDate,
  isMoney,
  isUuid,
  type SeasonBudgetTemplate,
  type SeasonKind,
  type SeasonShiftPattern,
  type SeasonStatus,
  type SeasonWindowDerivation,
} from "../domain/season-packs";
import * as store from "../infrastructure/season-packs.store";

// -- the pure validation floor (exported for the unit battery) ------------------------------

/** A name: 1–200 chars (the 0229 text columns' own floor). */
export function seasonNameFloor(name: string): void {
  if (name.length < 1 || name.length > 200) {
    throw new SeasonPackInvalidError("name must be 1–200 characters");
  }
}

/** The kind must be one of the four shipped kinds. */
export function seasonKindFloor(kind: string): asserts kind is SeasonKind {
  if (!(SEASON_KINDS as readonly string[]).includes(kind)) {
    throw new SeasonPackInvalidError(`kind must be one of ${SEASON_KINDS.join(", ")} — received ${kind}`);
  }
}

/** The window: two real ISO dates, end ≥ start. */
export function seasonWindowFloor(windowStart: string, windowEnd: string): void {
  if (!isIsoDate(windowStart) || !isIsoDate(windowEnd)) {
    throw new SeasonPackInvalidError(
      `the window must be two ISO dates (YYYY-MM-DD) — received ${windowStart}…${windowEnd}`,
    );
  }
  if (windowEnd < windowStart) {
    throw new SeasonPackInvalidError(
      `the window is inverted: ${windowStart} → ${windowEnd} (windowEnd must be ≥ windowStart)`,
    );
  }
}

/** The budget template: a bounded ACCOUNTS-scope amount set (money,
 * non-negative, ≤ 4dp per line — ADR-0009). */
export function seasonBudgetTemplateFloor(template: SeasonBudgetTemplate): void {
  if (typeof template !== "object" || template === null || !Array.isArray(template.lines)) {
    throw new SeasonPackInvalidError("budgetTemplate must be an object carrying a lines array");
  }
  if (template.lines.length > SEASON_BUDGET_TEMPLATE_MAX_LINES) {
    throw new SeasonPackInvalidError(
      `budgetTemplate carries at most ${SEASON_BUDGET_TEMPLATE_MAX_LINES} lines — received ${template.lines.length}`,
    );
  }
  for (const line of template.lines) {
    if (typeof line.accountId !== "string" || !isUuid(line.accountId)) {
      throw new SeasonPackInvalidError("every budgetTemplate line carries a uuid accountId");
    }
    if (typeof line.amount !== "string" || !isMoney(line.amount)) {
      throw new SeasonPackInvalidError(
        `every budgetTemplate line amount is a non-negative decimal (≤ 4dp) — received ${String(line.amount)}`,
      );
    }
  }
}

/** The shift pattern: EXACTLY 7 entries (Monday…Sunday), each a shift
 * id or null (the 045 roster engine's own applyRotation contract). */
export function seasonShiftPatternFloor(pattern: SeasonShiftPattern): void {
  if (!Array.isArray(pattern) || pattern.length !== SEASON_SHIFT_PATTERN_LENGTH) {
    throw new SeasonShiftPatternError(
      `the pattern must be EXACTLY ${SEASON_SHIFT_PATTERN_LENGTH} entries (Monday…Sunday, a shift-template id or null = a rostered day off) — received ${pattern?.length ?? 0}`,
    );
  }
  for (const entry of pattern) {
    if (entry !== null && (typeof entry !== "string" || !isUuid(entry))) {
      throw new SeasonShiftPatternError(
        "every pattern entry is a shift-template id or null (a rostered day off)",
      );
    }
  }
}

// -- the spread (the materialize seam's own math, exported for the battery) --------------

/** One fiscal period's overlap with the pack window, in days. */
function overlapDays(
  periodStart: string,
  periodEnd: string,
  windowStart: string,
  windowEnd: string,
): number {
  const start = Math.max(Date.parse(`${periodStart}T00:00:00Z`), Date.parse(`${windowStart}T00:00:00Z`));
  const end = Math.min(Date.parse(`${periodEnd}T00:00:00Z`), Date.parse(`${windowEnd}T00:00:00Z`));
  return end >= start ? (end - start) / 86_400_000 + 1 : 0;
}

/**
 * THE SEASONAL SPREAD: each template line's amount lands on the fiscal
 * periods that overlap the pack window, PROPORTIONAL to the overlap
 * days — Decimal-exact at 4dp with the REMAINDER ON THE LAST period
 * (the house discipline: the spread's total is the template's amount
 * to the cent, never a rounding drift). Exported for the unit battery.
 */
export function spreadSeasonAmount(
  amount: string,
  periods: readonly { id: string; startDate: string; endDate: string }[],
  windowStart: string,
  windowEnd: string,
): { fiscalPeriodId: string; amount: string }[] {
  const overlapping = periods
    .map((period) => ({
      id: period.id,
      days: overlapDays(period.startDate, period.endDate, windowStart, windowEnd),
    }))
    .filter((period) => period.days > 0);
  if (overlapping.length === 0) {
    return [];
  }
  const total = new Decimal(amount);
  const totalDays = overlapping.reduce((sum, period) => sum + period.days, 0);
  const spread: { fiscalPeriodId: string; amount: string }[] = [];
  let allocated = new Decimal(0);
  overlapping.forEach((period, index) => {
    let share: Decimal;
    if (index === overlapping.length - 1) {
      // The last overlapping period carries the exact remainder.
      share = total.minus(allocated).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    } else {
      share = total
        .times(period.days)
        .dividedBy(totalDays)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      allocated = allocated.plus(share);
    }
    if (share.greaterThan(0)) {
      spread.push({ fiscalPeriodId: period.id, amount: share.toFixed(4) });
    }
  });
  return spread;
}

// -- the service -------------------------------------------------------------------------

@Injectable()
export class SeasonPacksService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BudgetVersionService) private readonly budgetVersions: BudgetVersionService,
    @Inject(BudgetGridService) private readonly budgetGrid: BudgetGridService,
    @Inject(ShiftService) private readonly shifts: ShiftService,
  ) {}

  // -- the register -----------------------------------------------------------------------

  async create(
    input: {
      name: string;
      nameAr?: string | null;
      kind: string;
      windowStart: string;
      windowEnd: string;
      budgetTemplate?: unknown;
      shiftPattern?: unknown;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.SeasonPackRow> {
    seasonNameFloor(input.name);
    seasonKindFloor(input.kind);
    seasonWindowFloor(input.windowStart, input.windowEnd);
    const budgetTemplate = this.normalizeBudgetTemplate(input.budgetTemplate);
    const shiftPattern = this.normalizeShiftPattern(input.shiftPattern);
    const pack = await store.insertSeasonPack({
      name: input.name,
      nameAr: input.nameAr ?? null,
      kind: input.kind,
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
      budgetTemplate,
      shiftPattern,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
    });
    await this.audit.record({
      action: "localization.season_pack_created",
      entityType: "season_pack",
      entityId: pack.id,
      actorId: actorId ?? undefined,
      after: { name: pack.name, kind: pack.kind, window: [pack.windowStart, pack.windowEnd] },
    });
    return pack;
  }

  async get(id: string): Promise<store.SeasonPackRow> {
    const pack = await store.findSeasonPackById(id);
    if (pack === undefined) {
      throw new SeasonPackNotFoundError(id);
    }
    return pack;
  }

  async list(filter: { kind?: string; status?: string }): Promise<store.SeasonPackRow[]> {
    if (filter.kind !== undefined) {
      seasonKindFloor(filter.kind);
    }
    if (filter.status !== undefined && !["draft", "active", "archived"].includes(filter.status)) {
      throw new SeasonPackInvalidError(
        `status must be one of draft, active, archived — received ${filter.status}`,
      );
    }
    return store.listSeasonPacks(filter);
  }

  /** The metadata update — the window/templates edit closes at
   * activation (an active season is a locked plan; an archived one is
   * history). The lifecycle moves live on their own audited routes.
   * PHASE-063 (W-236): THE IN-STATE OPERATIONS LAW — apply/materialize
   * are IN-STATE operations on an ACTIVE pack, so authoring the seasonal
   * shift pattern (the payload the apply flow consumes — the roster's
   * live working config) stays legal while the season is LIVE; every
   * other member (name, window, note, the budget template) is FROZEN
   * at activation. The lifecycle itself stays draft → active →
   * archived (the frozen machine — no move ever happens through
   * update). */
  async update(
    id: string,
    input: {
      name?: string;
      nameAr?: string | null;
      windowStart?: string;
      windowEnd?: string;
      budgetTemplate?: unknown;
      shiftPattern?: unknown;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.SeasonPackRow> {
    const pack = await store.findSeasonPackById(id);
    if (pack === undefined) {
      throw new SeasonPackNotFoundError(id);
    }
    if (pack.status !== "draft") {
      // The only non-draft edit the law admits: a PURE pattern patch on
      // an ACTIVE pack (the in-state apply flow's own authoring step).
      const patchKeys = Object.keys(input).filter(
        (key) => input[key as keyof typeof input] !== undefined,
      );
      const inStatePatternPatch =
        pack.status === "active" &&
        patchKeys.length > 0 &&
        patchKeys.every((key) => key === "shiftPattern");
      if (!inStatePatternPatch) {
        throw new SeasonPackStateError({ packId: id, from: pack.status, to: pack.status });
      }
    }
    if (input.name !== undefined) {
      seasonNameFloor(input.name);
    }
    if (input.windowStart !== undefined || input.windowEnd !== undefined) {
      seasonWindowFloor(
        input.windowStart ?? pack.windowStart,
        input.windowEnd ?? pack.windowEnd,
      );
    }
    const budgetTemplate = this.normalizeBudgetTemplate(input.budgetTemplate, pack.budgetTemplate);
    const shiftPattern = this.normalizeShiftPattern(input.shiftPattern, pack.shiftPattern);
    const updated = await store.updateSeasonPack(id, {
      ...input,
      budgetTemplate: input.budgetTemplate === undefined ? undefined : budgetTemplate,
      shiftPattern: input.shiftPattern === undefined ? undefined : shiftPattern,
    });
    if (updated === undefined) {
      throw new SeasonPackNotFoundError(id);
    }
    await this.audit.record({
      action: "localization.season_pack_updated",
      entityType: "season_pack",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { version: pack.version },
      after: { version: updated.version },
    });
    return updated;
  }

  /** draft → active (the audited move; the profiles start feeding the
   * 043 engine the moment the window covers the run's as-of date). */
  async activate(id: string, actorId: string | null): Promise<store.SeasonPackRow> {
    return this.move(id, "active", actorId);
  }

  /** active → archived (the audited close; the profiles stop feeding). */
  async archive(id: string, actorId: string | null): Promise<store.SeasonPackRow> {
    return this.move(id, "archived", actorId);
  }

  private async move(
    id: string,
    to: Exclude<SeasonStatus, "draft">,
    actorId: string | null,
  ): Promise<store.SeasonPackRow> {
    const pack = await store.findSeasonPackById(id);
    if (pack === undefined) {
      throw new SeasonPackNotFoundError(id);
    }
    if (!SEASON_TRANSITIONS[pack.status].includes(to)) {
      throw new SeasonPackStateError({ packId: id, from: pack.status, to });
    }
    const moved = await store.updateSeasonPackStatus(id, to);
    if (moved === undefined) {
      throw new SeasonPackNotFoundError(id);
    }
    await this.audit.record({
      action: to === "active" ? "localization.season_pack_activated" : "localization.season_pack_archived",
      entityType: "season_pack",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: pack.status },
      after: { status: moved.status },
    });
    return moved;
  }

  // -- the demand profiles (the 043 feed's authoring surface) ------------------------------

  async listProfiles(packId: string): Promise<store.SeasonDemandProfileRow[]> {
    await this.get(packId);
    return store.listSeasonDemandProfiles(packId);
  }

  async upsertProfile(
    packId: string,
    input: {
      itemId: string;
      upliftPct: string;
      demandFactor?: string | null;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.SeasonDemandProfileRow> {
    const pack = await this.get(packId);
    if (pack.status === "archived") {
      // An archived season's plan is history — its register is closed.
      throw new SeasonPackStateError({ packId, from: pack.status, to: pack.status });
    }
    if (!isUuid(input.itemId)) {
      throw new SeasonPackInvalidError("itemId must be a uuid");
    }
    const item = await store.findItemForSeasons(input.itemId);
    if (item === undefined) {
      throw new SeasonPackInvalidError(`item not found: ${input.itemId}`);
    }
    const uplift = new Decimal(input.upliftPct);
    if (!uplift.isFinite() || uplift.isNegative() || uplift.greaterThan(10_000)) {
      throw new SeasonPackInvalidError(
        `upliftPct must be a non-negative decimal ≤ 10000 (percent) — received ${input.upliftPct}`,
      );
    }
    let demandFactor: string | null = null;
    if (input.demandFactor !== undefined && input.demandFactor !== null) {
      const factor = new Decimal(input.demandFactor);
      if (!factor.isFinite() || factor.lessThanOrEqualTo(0) || factor.greaterThan(100)) {
        throw new SeasonPackInvalidError(
          `demandFactor must be a positive decimal ≤ 100 (a whole-season multiplier) — received ${input.demandFactor}`,
        );
      }
      demandFactor = input.demandFactor;
    }
    const profile = await store.upsertSeasonDemandProfile({
      packId,
      itemId: input.itemId,
      upliftPct: uplift.toFixed(4),
      demandFactor,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
    });
    await this.audit.record({
      action: "localization.season_profile_upserted",
      entityType: "season_demand_profile",
      entityId: profile.id,
      actorId: actorId ?? undefined,
      after: { packId, itemId: input.itemId, upliftPct: profile.upliftPct, demandFactor },
    });
    return profile;
  }

  async removeProfile(packId: string, itemId: string, actorId: string | null): Promise<void> {
    await this.get(packId);
    const removed = await store.deleteSeasonDemandProfile(packId, itemId);
    if (!removed) {
      throw new SeasonPackInvalidError(`no demand profile for item ${itemId} under pack ${packId}`);
    }
    await this.audit.record({
      action: "localization.season_profile_removed",
      entityType: "season_demand_profile",
      entityId: itemId,
      actorId: actorId ?? undefined,
      before: { packId, itemId },
    });
  }

  // -- the window derivation (the Umm al-Qura single source) -------------------------------

  /** The picker's own read: the derived Gregorian window of a named
   * season in a Hijri year — hijriMonthBounds over the shipped
   * tabular table, with the REQUIRES_VERIFICATION disclosure riding
   * the payload (never fabricated season data). */
  async windowSuggestion(kind: string, ah: number): Promise<SeasonWindowDerivation> {
    seasonKindFloor(kind);
    if (!Number.isInteger(ah)) {
      throw new SeasonPackInvalidError("ah must be an integer Hijri year");
    }
    if (kind === "custom") {
      throw new SeasonPackInvalidError(
        "a custom season window is never derived — the owner types it (kind=custom carries no Hijri anchor)",
      );
    }
    return deriveSeasonWindow({ kind, ah });
  }

  // -- the budget materialization (the EXISTING budgeting planes) -------------------------

  /**
   * The pack's budget_template becomes a REAL DRAFT budget + grid
   * through the EXISTING budgeting services: BudgetVersionService.create
   * (the DRAFT version, natural-keyed BUD-<year>-<seq>) +
   * BudgetGridService.replaceGrid (the ACCOUNTS-scope spread over the
   * periods that overlap the pack window — the existing plane's own
   * validation + audit on every line). A window overlapping no period
   * of the target year is the typed refusal — never a silently empty
   * budget.
   */
  async materializeBudget(
    packId: string,
    input: { fiscalYearId: string; name?: string | null; note?: string | null },
    actorId: string | null,
  ): Promise<{ budgetId: string; code: string; lineCount: number; yearTotal: string }> {
    const pack = await this.get(packId);
    if (!isUuid(input.fiscalYearId)) {
      throw new SeasonPackInvalidError("fiscalYearId must be a uuid");
    }
    if (pack.budgetTemplate.lines.length === 0) {
      throw new SeasonPackInvalidError(
        "the pack carries no budgetTemplate lines — author the seasonal amount set before materializing (never a silently empty budget)",
      );
    }
    const periods = (await listPeriodsOfYear(input.fiscalYearId)).map((period) => ({
      id: period.id,
      startDate: period.startDate,
      endDate: period.endDate,
    }));
    const overlapping = periods.filter(
      (period) =>
        overlapDays(period.startDate, period.endDate, pack.windowStart, pack.windowEnd) > 0,
    );
    if (overlapping.length === 0) {
      throw new SeasonBudgetWindowError({
        packId,
        fiscalYearId: input.fiscalYearId,
        windowStart: pack.windowStart,
        windowEnd: pack.windowEnd,
        reason: "NO_OVERLAPPING_PERIOD",
      });
    }
    const lines: {
      fiscalPeriodId: string;
      accountId: string;
      costCenterId?: null;
      projectId?: null;
      branchId?: null;
      amount: string;
    }[] = [];
    for (const line of pack.budgetTemplate.lines) {
      for (const share of spreadSeasonAmount(line.amount, overlapping, pack.windowStart, pack.windowEnd)) {
        lines.push({
          fiscalPeriodId: share.fiscalPeriodId,
          accountId: line.accountId,
          costCenterId: null,
          projectId: null,
          branchId: null,
          amount: share.amount,
        });
      }
    }
    const budget = await this.budgetVersions.create(
      {
        fiscalYearId: input.fiscalYearId,
        scope: "ACCOUNTS",
        name: input.name ?? `${pack.name} — seasonal budget`,
        nameAr: pack.nameAr === null ? null : `${pack.nameAr} — موازنة موسمية`,
        note: input.note ?? null,
        noteAr: null,
      },
      actorId,
    );
    const grid = await this.budgetGrid.replaceGrid(budget.id, lines, actorId);
    await this.audit.record({
      action: "localization.season_budget_materialized",
      entityType: "season_pack",
      entityId: packId,
      actorId: actorId ?? undefined,
      after: { budgetId: budget.id, lineCount: grid.lineCount, yearTotal: grid.totals.year },
    });
    return {
      budgetId: budget.id,
      code: budget.code,
      lineCount: grid.lineCount,
      yearTotal: grid.totals.year,
    };
  }

  // -- the seasonal shift apply (the EXISTING 045 roster engine) ---------------------------

  /**
   * The pack's shift_pattern over the pack window through the EXISTING
   * 045 roster engine: ShiftService.applyRotation receives the
   * seven-entry weekly pattern VERBATIM (the engine's own validations
   * — unique employees, rosterable shift templates, the range cap —
   * its typed refusals, its MANUAL-cell preservation, and its audit
   * all ride unchanged; never a second roster engine).
   */
  async applyShiftPattern(
    packId: string,
    input: { employeeIds: readonly string[]; actorId: string | null },
  ): Promise<{ cellsWritten: number; manualPreserved: number; days: number }> {
    const pack = await this.get(packId);
    const pattern = pack.shiftPattern;
    if (!Array.isArray(pattern) || pattern.length !== SEASON_SHIFT_PATTERN_LENGTH) {
      throw new SeasonShiftPatternError(
        `the pack carries no appliable shift pattern — the pattern must be EXACTLY ${SEASON_SHIFT_PATTERN_LENGTH} entries (Monday…Sunday); author it on the pack first`,
      );
    }
    // THE SEAM'S FLOOR, completed: the un-authored pattern (the shipped
    // all-days-off default — not a single shift entry) is NOT an
    // appliable seasonal rotation. Applying it would silently write a
    // whole window of explicit day-off cells for a rotation the owner
    // never authored — the typed refusal fires instead (fail-closed,
    // never a guessed roster); the authoring step (update's in-state
    // pattern patch) comes first.
    if (pattern.every((entry) => entry === null)) {
      throw new SeasonShiftPatternError(
        "the pack carries no appliable shift pattern — every day is a rostered day off (the un-authored default); author the seasonal rotation on the pack first",
      );
    }
    // The engine's own floor re-expressed with the season family's
    // voice (the engine still validates independently below — the
    // belt-and-braces of every caller riding applyRotation).
    if (input.employeeIds.length === 0) {
      throw new SeasonShiftPatternError("a seasonal rotation needs at least one employee");
    }
    const result = await this.shifts.applyRotation({
      employeeIds: [...input.employeeIds],
      pattern,
      startDate: pack.windowStart,
      endDate: pack.windowEnd,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "localization.season_shift_pattern_applied",
      entityType: "season_pack",
      entityId: packId,
      actorId: input.actorId ?? undefined,
      after: {
        employees: input.employeeIds.length,
        window: [pack.windowStart, pack.windowEnd],
        cellsWritten: result.cellsWritten,
        manualPreserved: result.manualPreserved,
      },
    });
    return result;
  }

  // -- the payload normalizers --------------------------------------------------------------

  private normalizeBudgetTemplate(
    value: unknown,
    fallback?: SeasonBudgetTemplate,
  ): SeasonBudgetTemplate {
    if (value === undefined) {
      return fallback ?? { lines: [] };
    }
    if (typeof value !== "object" || value === null || !Array.isArray((value as { lines?: unknown }).lines)) {
      throw new SeasonPackInvalidError("budgetTemplate must be an object carrying a lines array");
    }
    const template = value as SeasonBudgetTemplate;
    seasonBudgetTemplateFloor(template);
    return template;
  }

  private normalizeShiftPattern(value: unknown, fallback?: SeasonShiftPattern): SeasonShiftPattern {
    if (value === undefined) {
      return fallback ?? [null, null, null, null, null, null, null];
    }
    if (!Array.isArray(value)) {
      throw new SeasonShiftPatternError("shiftPattern must be an array of 7 entries");
    }
    const pattern = value as SeasonShiftPattern;
    seasonShiftPatternFloor(pattern);
    return pattern;
  }
}
