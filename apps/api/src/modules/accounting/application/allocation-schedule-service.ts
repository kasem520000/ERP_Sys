import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import {
  ALLOCATION_RULES,
  ALLOCATION_SCHEDULE_KINDS,
  ALLOCATION_SOURCE_DOC_TYPES,
  allocationAmountFloor,
  allocationIsoDateFloor,
  buildRatablyGrid,
  buildUnitsGrid,
  buildWeightedGrid,
  equalsExact,
  requireGridComplete,
  sumExact,
  type AllocationGridLine,
  type AllocationLineInput,
  type AllocationRule,
} from "../domain/allocation/allocation-grid";
import {
  ScheduleCodeConflictError,
  ScheduleGridIncompleteError,
  ScheduleInputInvalidError,
  ScheduleNotFoundError,
  ScheduleStatusInvalidError,
} from "../domain/allocation/allocation-errors";
import * as store from "../infrastructure/allocation.store";

/**
 * PHASE-068 (W-320 — T-02, CR-44) · **THE ALLOCATION-SCHEDULE ENGINE —
 * THE REGISTER + THE PERIOD-GRID GENERATION** (the D-14 066/067
 * schedule interface's WRITER side: the schedule register + the
 * period-run + the exactly-once discipline is the documented contract
 * the 067 SBP vesting / the 066 grant + provision time-release manual
 * fallbacks can later swap in — the swap stays ADDITIVE, their manual
 * ladders remain, the same journal shapes; the 067 plan's own D-06
 * letter honored from the writer side).
 *
 * THE REGISTER (0267 §1): one row per allocation — the polymorphic
 * source-document link (the invoice line · the SBP grant · the 066
 * grant/provision · the service contract), the six-kind ladder
 * (DEFERRED_REVENUE / REVENUE_RECOGNITION / PREPAID_EXPENSE /
 * SBP_VESTING / GRANT_TIME_RELEASE / PROVISION_TIME_RELEASE — one
 * register, six consumers), the rule (RATABLY_OVER_PERIODS /
 * BY_MILESTONES / BY_DELIVERABLES / STRAIGHT_LINE_UNITS), the amount,
 * the window, and THE POSTING ACCOUNT PAIR — the accounts are the
 * ENGINE'S OWN ROUTING for the release posting (DR the deferred/asset
 * account · CR the revenue/expense account per schedule_kind, D-04:
 * NEVER a direct journal INSERT — every journal rides the standing
 * PostingService, the PeriodRunService's own act).
 *
 * THE PERIOD GRID (0267 §2): generated at authoring from the rule —
 * ratably splits the amount evenly across the window's monthly period
 * grid (the LAST slice absorbs the rounding residue — the 066 grants
 * release-schedule law mirrored EXACTLY: rows 1…N−1 the quotient at
 * 4dp HALF_UP, the last row the remainder, Σ = the amount EXACTLY);
 * milestones/deliverables use explicit weighted lines (the bilingual
 * labels ride the line); straight-line-units amortizes by the
 * per-period unit consumption pattern. **THE COMPLETENESS LAW**: the
 * grid's Σ must equal the schedule amount EXACTLY — the typed
 * SCHEDULE_GRID_INCOMPLETE refusal otherwise, at authoring AND at every
 * amendment re-grid (the service re-proves every generated grid — the
 * belt to the builders' own construction).
 *
 * THE LADDER: DRAFT (authored, the grid PENDING) → ACTIVE (the
 * period-run's own scan plane) → COMPLETED (the run's own flip when
 * every slice has posted) | RETIRED (the terminal, an UPDATE never a
 * delete — D-03). The engine's POSTINGS are the PeriodRunService's
 * own act alone; this service computes and never posts.
 */
@Injectable()
export class AllocationScheduleService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  private floorRule(rule: string): AllocationRule {
    if (!(ALLOCATION_RULES as readonly string[]).includes(rule)) {
      throw new ScheduleInputInvalidError(
        `the rule must be one of ${ALLOCATION_RULES.join(" / ")} — received ${rule}`,
        { rule },
      );
    }
    return rule as AllocationRule;
  }

  /** THE AUTHORING ACT — the register row (DRAFT) + the generated
   * period grid (all lines PENDING) land in ONE ambient transaction;
   * the grid is proven COMPLETE before the row lands (the typed
   * refusal leaves zero residue — the floor-before-SQL discipline). */
  async create(
    actorId: string | null,
    input: {
      code: string;
      name: string;
      nameAr?: string | null;
      description: string;
      sourceDocType: string;
      sourceDocId: string;
      scheduleKind: string;
      rule: string;
      amount: string;
      startDate: string;
      endDate: string;
      currencyCode: string;
      debitAccountId: string;
      creditAccountId: string;
      lines?: readonly AllocationLineInput[];
    },
  ): Promise<{ schedule: store.AllocationScheduleRow; lines: store.AllocationScheduleLineRow[] }> {
    const rule = this.floorRule(input.rule);
    if (!(ALLOCATION_SCHEDULE_KINDS as readonly string[]).includes(input.scheduleKind)) {
      throw new ScheduleInputInvalidError(
        `the scheduleKind must be one of ${ALLOCATION_SCHEDULE_KINDS.join(" / ")} — received ${input.scheduleKind}`,
        { scheduleKind: input.scheduleKind },
      );
    }
    if (!(ALLOCATION_SOURCE_DOC_TYPES as readonly string[]).includes(input.sourceDocType)) {
      throw new ScheduleInputInvalidError(
        `the sourceDocType must be one of ${ALLOCATION_SOURCE_DOC_TYPES.join(" / ")} — received ${input.sourceDocType}`,
        { sourceDocType: input.sourceDocType },
      );
    }
    if (typeof input.code !== "string" || input.code.trim().length < 2 || input.code.length > 40) {
      throw new ScheduleInputInvalidError("the code must be a 2…40 character string");
    }
    if (typeof input.name !== "string" || input.name.trim().length === 0 || input.name.length > 160) {
      throw new ScheduleInputInvalidError("the name must be a 1…160 character string");
    }
    if (typeof input.description !== "string" || input.description.trim().length === 0) {
      throw new ScheduleInputInvalidError("the description is required");
    }
    if (input.currencyCode.length !== 3) {
      throw new ScheduleInputInvalidError(
        `the currencyCode must be a 3-letter ISO-4217 code — received ${input.currencyCode}`,
      );
    }
    if (input.debitAccountId === input.creditAccountId) {
      throw new ScheduleInputInvalidError(
        "the posting account pair is degenerate — the debit and credit accounts must differ (0267's own ck_allocation_schedules_accounts_distinct)",
      );
    }
    allocationAmountFloor(input.amount, "amount");
    allocationIsoDateFloor(input.startDate, "startDate");
    allocationIsoDateFloor(input.endDate, "endDate");
    if (input.endDate < input.startDate) {
      throw new ScheduleInputInvalidError(
        `the window is inverted — endDate ${input.endDate} precedes startDate ${input.startDate}`,
      );
    }
    // THE CODE FLOOR (typed ahead of the register's own uq).
    if ((await store.findScheduleByCode(input.code)) !== undefined) {
      throw new ScheduleCodeConflictError(input.code);
    }

    // THE PERIOD GRID — generated per the rule, proven COMPLETE.
    const grid: AllocationGridLine[] =
      rule === "RATABLY_OVER_PERIODS"
        ? buildRatablyGrid({ amount: input.amount, startDate: input.startDate, endDate: input.endDate })
        : rule === "STRAIGHT_LINE_UNITS"
          ? buildUnitsGrid({
              amount: input.amount,
              startDate: input.startDate,
              endDate: input.endDate,
              lines: input.lines ?? [],
            })
          : buildWeightedGrid({
              amount: input.amount,
              startDate: input.startDate,
              endDate: input.endDate,
              lines: input.lines ?? [],
              rule,
            });
    requireGridComplete(grid, input.amount, `the ${rule} grid at authoring`);

    const schedule = await store.insertSchedule({
      code: input.code,
      name: input.name,
      nameAr: input.nameAr ?? null,
      description: input.description,
      sourceDocType: input.sourceDocType,
      sourceDocId: input.sourceDocId,
      scheduleKind: input.scheduleKind,
      rule,
      amount: input.amount,
      startDate: input.startDate,
      endDate: input.endDate,
      currencyCode: input.currencyCode,
      debitAccountId: input.debitAccountId,
      creditAccountId: input.creditAccountId,
      createdBy: actorId,
    });
    const lines: store.AllocationScheduleLineRow[] = [];
    for (const line of grid) {
      lines.push(
        await store.insertLine({
          scheduleId: schedule.id,
          periodKey: line.periodKey,
          periodStart: line.periodStart,
          periodEnd: line.periodEnd,
          sequence: line.sequence,
          amount: line.amount,
          weight: line.weight,
          units: line.units,
          label: line.label,
          labelAr: line.labelAr,
        }),
      );
    }
    await this.audit.record({
      action: "accounting.allocation_schedule_created",
      entityType: "allocation_schedule",
      entityId: schedule.id,
      actorId: actorId ?? undefined,
      after: {
        code: schedule.code,
        rule: schedule.rule,
        scheduleKind: schedule.scheduleKind,
        amount: schedule.amount,
        lineCount: lines.length,
        gridTotal: sumExact(lines.map((line) => line.amount ?? "0")),
      },
    });
    return { schedule, lines };
  }

  /** The register read (the board's own row + its grid — A7: unknown
   * and foreign ids render identically under RLS). */
  async get(
    id: string,
  ): Promise<{ schedule: store.AllocationScheduleRow; lines: store.AllocationScheduleLineRow[] }> {
    const schedule = await store.findScheduleById(id);
    if (schedule === undefined) {
      throw new ScheduleNotFoundError(id);
    }
    return { schedule, lines: await store.listLines(id) };
  }

  /** The schedule board / list query (the status + source-document
   * filters ride the register's own vocabulary; the additive kind
   * filter [W-322] scans the recognition board's own plane). */
  async list(input: {
    status?: string;
    sourceDocType?: string;
    sourceDocId?: string;
    scheduleKind?: string;
    limit?: number;
  }): Promise<store.AllocationScheduleRow[]> {
    if (
      input.status !== undefined &&
      !["DRAFT", "ACTIVE", "COMPLETED", "RETIRED"].includes(input.status)
    ) {
      throw new ScheduleInputInvalidError(
        `the status filter must be one of DRAFT / ACTIVE / COMPLETED / RETIRED — received ${input.status}`,
      );
    }
    // PHASE-068 (W-322 — T-04, CR-44): the additive kind filter (the
    // recognition board's own scan plane) — floored against the
    // register's six-kind ladder, absent = the standing behavior.
    if (
      input.scheduleKind !== undefined &&
      !(ALLOCATION_SCHEDULE_KINDS as readonly string[]).includes(input.scheduleKind)
    ) {
      throw new ScheduleInputInvalidError(
        `the scheduleKind filter must be one of ${ALLOCATION_SCHEDULE_KINDS.join(" / ")} — received ${input.scheduleKind}`,
        { scheduleKind: input.scheduleKind },
      );
    }
    return store.listSchedules(input);
  }

  /** THE ACTIVATION GATE (DRAFT → ACTIVE): the grid's completeness is
   * re-proven against the LIVE rows before the flip (the belt — the
   * run scans only ACTIVE schedules, so the gate is the last floor). */
  async activate(actorId: string | null, id: string): Promise<store.AllocationScheduleRow> {
    const schedule = await store.findScheduleById(id);
    if (schedule === undefined) {
      throw new ScheduleNotFoundError(id);
    }
    if (schedule.status !== "DRAFT") {
      throw new ScheduleStatusInvalidError(schedule.status, "ACTIVE (the activation gate)");
    }
    const lines = await store.listLines(id);
    requireGridComplete(
      lines.map((line) => ({
        periodKey: line.periodKey,
        periodStart: line.periodStart,
        periodEnd: line.periodEnd,
        sequence: line.sequence,
        amount: line.amount ?? "0",
        weight: line.weight,
        units: line.units,
        label: line.label,
        labelAr: line.labelAr,
      })),
      schedule.amount,
      `the live grid of ${schedule.code} at the activation gate`,
    );
    const updated = await store.activateSchedule(id);
    if (updated === undefined) {
      throw new ScheduleStatusInvalidError(schedule.status, "ACTIVE (the activation gate)");
    }
    await this.audit.record({
      action: "accounting.allocation_schedule_activated",
      entityType: "allocation_schedule",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: schedule.status },
      after: { status: "ACTIVE", lineCount: lines.length },
    });
    return updated;
  }

  /** THE RETIRED TERMINAL (DRAFT/ACTIVE → RETIRED — an UPDATE never a
   * delete, D-03; the posted slices stay immutable facts on the grid). */
  async retire(actorId: string | null, id: string): Promise<store.AllocationScheduleRow> {
    const schedule = await store.findScheduleById(id);
    if (schedule === undefined) {
      throw new ScheduleNotFoundError(id);
    }
    if (schedule.status !== "DRAFT" && schedule.status !== "ACTIVE") {
      throw new ScheduleStatusInvalidError(schedule.status, "RETIRED (the terminal)");
    }
    const updated = await store.retireSchedule(id);
    if (updated === undefined) {
      throw new ScheduleStatusInvalidError(schedule.status, "RETIRED (the terminal)");
    }
    await this.audit.record({
      action: "accounting.allocation_schedule_retired",
      entityType: "allocation_schedule",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: schedule.status },
      after: { status: "RETIRED" },
    });
    return updated;
  }

  /** The folded register read the balance reports + the close checklist
   * ride (W-321/W-323's own feed): the released-to-date vs the pending
   * remainder per schedule — the SQL rows' own fold, never a mutated
   * column. */
  async progress(id: string): Promise<{
    schedule: store.AllocationScheduleRow;
    postedTotal: string;
    pendingTotal: string;
    postedCount: number;
    pendingCount: number;
  }> {
    const { schedule, lines } = await this.get(id);
    const posted = lines.filter((line) => line.status !== "PENDING");
    const pending = lines.filter((line) => line.status === "PENDING");
    const postedTotal = sumExact(posted.map((line) => line.amount ?? "0"));
    const pendingTotal = sumExact(pending.map((line) => line.amount ?? "0"));
    if (!equalsExact(sumExact([postedTotal, pendingTotal]), schedule.amount)) {
      throw new ScheduleGridIncompleteError(
        `the live grid of ${schedule.code} no longer sums to the register amount — an integrity anomaly (never a silent report)`,
        { scheduleId: id, postedTotal, pendingTotal, amount: schedule.amount },
      );
    }
    return {
      schedule,
      postedTotal,
      pendingTotal,
      postedCount: posted.length,
      pendingCount: pending.length,
    };
  }
}

/** The run's own period-key floor (the YYYY-MM shape — the period-run's
 * scan key, shared by the controller + the run service). */
export function requirePeriodKey(periodKey: string): string {
  if (typeof periodKey !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)) {
    throw new ScheduleInputInvalidError(
      `the periodKey must be the monthly shape YYYY-MM — received ${String(periodKey)}`,
      { periodKey: String(periodKey) },
    );
  }
  return periodKey;
}
