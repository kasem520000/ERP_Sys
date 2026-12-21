import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import {
  ALLOCATION_RULES,
  allocationAmountFloor,
  buildAmendmentTailGrid,
  equalsExact,
  requireGridComplete,
  sumExact,
  type AllocationLineInput,
  type AllocationRule,
  type CalendarPeriod,
} from "../domain/allocation/allocation-grid";
import {
  AmendmentAffectsPostedPeriodError,
  ScheduleGridIncompleteError,
  ScheduleInputInvalidError,
  ScheduleNotFoundError,
  ScheduleStatusInvalidError,
} from "../domain/allocation/allocation-errors";
import * as store from "../infrastructure/allocation.store";

/**
 * PHASE-068 (W-320 — T-02, CR-44) · **THE ALLOCATION-SCHEDULE ENGINE —
 * THE AMENDMENT HANDLING (BR-118 anchored, D-05)**: rule/amount changes
 * affect FUTURE periods only — the amendment re-grids the UNPOSTED TAIL
 * from its effective date; the POSTED slices are untouchable facts
 * (the immutable posted grid — corrections are reversal movements,
 * never edits, the D-03 ledger law).
 *
 * THE MECHANICS: the amendment's effective period must sit STRICTLY
 * AFTER the register's posted_through cursor (and after every posted
 * line's own period) — an effective period that reaches into posted
 * history is the typed AMENDMENT_AFFECTS_POSTED_PERIOD refusal with
 * ZERO residue (no row moves, no re-grid). The new future-period grid
 * lands as the PENDING-ONLY guarded UPDATE per tail line (a POSTED row
 * never matches the guard — the engine never even attempts the write;
 * a raced posting wins the row and the caller surfaces the typed
 * refusal). The remaining amount — the amended amount (or the register
 * amount) minus Σ the posted slices — redistributes over the tail
 * periods per the (possibly new) rule: ratably splits it evenly (the
 * LAST slice absorbs the rounding residue — the house law), the
 * weighted rules take explicit new lines covering the tail periods
 * EXACTLY (the period window never changes under an amendment).
 *
 * THE COMPLETENESS LAW re-proves the tail: Σ(tail) + Σ(posted) = the
 * amended amount EXACTLY — the typed refusal otherwise. **THE
 * AMENDMENT POSTS NOTHING ITSELF** — the D-04 posting-engine monopoly:
 * every journal is the PeriodRunService's own act alone.
 */
@Injectable()
export class AllocationAmendmentService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /**
   * **THE AMENDMENT ACT (BR-118)** — re-grid the unposted tail from the
   * effective period: PENDING lines only may change; a POSTED line
   * NEVER rewrites; the posted history stays immutable.
   */
  async amend(
    actorId: string | null,
    id: string,
    input: {
      /** The first period the NEW grid covers (YYYY-MM) — must sit
       * strictly after every posted slice. */
      effectivePeriod: string;
      /** The amended register amount (optional — the default keeps the
       * standing amount; a change redistributes the remainder). */
      amount?: string;
      /** The amended rule (optional — the default keeps the standing
       * rule; the weighted rules require the new explicit lines). */
      rule?: string;
      /** The new explicit lines (BY_MILESTONES / BY_DELIVERABLES /
       * STRAIGHT_LINE_UNITS) — covering the tail periods EXACTLY. */
      lines?: readonly AllocationLineInput[];
    },
  ): Promise<{
    schedule: store.AllocationScheduleRow;
    lines: store.AllocationScheduleLineRow[];
    amendedPeriods: string[];
  }> {
    const schedule = await store.findScheduleById(id);
    if (schedule === undefined) {
      throw new ScheduleNotFoundError(id);
    }
    if (schedule.status !== "ACTIVE" && schedule.status !== "DRAFT") {
      throw new ScheduleStatusInvalidError(
        schedule.status,
        "AMENDED (the future-only amendment surface — the DRAFT edit path is the authoring act's own; the terminals never re-enter)",
      );
    }
    if (typeof input.effectivePeriod !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.effectivePeriod)) {
      throw new ScheduleInputInvalidError(
        `the effectivePeriod must be the monthly shape YYYY-MM — received ${String(input.effectivePeriod)}`,
      );
    }
    const rule: AllocationRule =
      input.rule === undefined
        ? (schedule.rule as AllocationRule)
        : (() => {
            if (!(ALLOCATION_RULES as readonly string[]).includes(input.rule!)) {
              throw new ScheduleInputInvalidError(
                `the rule must be one of ${ALLOCATION_RULES.join(" / ")} — received ${input.rule}`,
              );
            }
            return input.rule as AllocationRule;
          })();

    const lines = await store.listLines(id);
    // **THE BR-118 GATE** — the effective period must sit strictly after
    // EVERY posted slice (the posted-through cursor AND every posted
    // line's own period — the belt to the cursor's own advance): an
    // effective period that REACHES a posted period (at it or before
    // its own period) is the typed past-period refusal.
    const posted = lines.filter((line) => line.status !== "PENDING");
    for (const line of posted) {
      if (line.periodKey >= input.effectivePeriod) {
        throw new AmendmentAffectsPostedPeriodError({
          scheduleId: id,
          effectivePeriod: input.effectivePeriod,
          postedThrough: schedule.postedThrough ?? line.periodKey,
        });
      }
    }
    if (schedule.postedThrough !== null && schedule.postedThrough >= input.effectivePeriod) {
      throw new AmendmentAffectsPostedPeriodError({
        scheduleId: id,
        effectivePeriod: input.effectivePeriod,
        postedThrough: schedule.postedThrough,
      });
    }

    // THE TAIL — the PENDING lines from the effective period on (their
    // period window is the amendment's own fixed surface, D-05's letter:
    // the period set never changes, only each pending row's slice).
    const tail = lines
      .filter((line) => line.status === "PENDING" && line.periodKey >= input.effectivePeriod)
      .sort((a, b) => a.periodKey.localeCompare(b.periodKey));
    if (tail.length === 0) {
      throw new ScheduleGridIncompleteError(
        `the unposted tail from ${input.effectivePeriod} is empty — nothing to re-grid`,
        { scheduleId: id, effectivePeriod: input.effectivePeriod },
      );
    }

    // THE REMAINING AMOUNT — the amended amount minus Σ the posted
    // slices (the immutable history keeps its posted figures; the tail
    // carries the remainder — the honest redistribution).
    const amendedAmount = input.amount === undefined ? schedule.amount : allocationAmountFloor(input.amount, "amount");
    const postedTotal = sumExact(posted.map((line) => line.amount ?? "0"));
    const remaining = new Decimal(amendedAmount).minus(new Decimal(postedTotal)).toFixed(4);
    if (Number(remaining) <= 0) {
      throw new ScheduleGridIncompleteError(
        `the amended amount ${amendedAmount} is fully covered by the posted slices (Σ posted ${postedTotal}) — the unposted tail would carry ${remaining}; an amendment may not strand the tail (raise the amount or retire the schedule)`,
        { amendedAmount, postedTotal, remaining, scheduleId: id },
      );
    }

    // THE NEW FUTURE-PERIOD GRID over the fixed tail window.
    const tailPeriods: CalendarPeriod[] = tail.map((line) => ({
      periodKey: line.periodKey,
      periodStart: line.periodStart,
      periodEnd: line.periodEnd,
    }));
    const tailGrid = buildAmendmentTailGrid({
      remainingAmount: remaining,
      tailPeriods,
      rule,
      lines: input.lines,
    });
    // THE COMPLETENESS LAW (the belt): Σ tail + Σ posted = the amended
    // amount EXACTLY.
    requireGridComplete(
      tailGrid,
      remaining,
      `the amended ${rule} tail of ${schedule.code}`,
    );
    const newTailTotal = sumExact(tailGrid.map((line) => line.amount));
    if (!equalsExact(sumExact([postedTotal, newTailTotal]), amendedAmount)) {
      throw new ScheduleGridIncompleteError(
        `Σ posted ${postedTotal} + Σ amended tail ${newTailTotal} ≠ the amended amount ${amendedAmount}`,
        { postedTotal, newTailTotal, amendedAmount, scheduleId: id },
      );
    }

    // **THE PENDING-ONLY GUARDED WRITES** — one per tail line, in
    // sequence order; a row that is not PENDING never matches the
    // guard (the immutable posted grid by construction — the store
    // never even attempts the write).
    const amended: store.AllocationScheduleLineRow[] = [];
    for (let index = 0; index < tail.length; index += 1) {
      const grid = tailGrid[index]!;
      const updated = await store.updatePendingLine(tail[index]!.id, {
        amount: grid.amount,
        weight: grid.weight,
        units: grid.units,
        label: grid.label,
        labelAr: grid.labelAr,
      });
      if (updated === undefined) {
        throw new AmendmentAffectsPostedPeriodError({
          scheduleId: id,
          effectivePeriod: tail[index]!.periodKey,
          postedThrough: schedule.postedThrough ?? tail[index]!.periodKey,
        });
      }
      amended.push(updated);
    }
    await this.audit.record({
      action: "accounting.allocation_schedule_amended",
      entityType: "allocation_schedule",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { rule: schedule.rule, amount: schedule.amount },
      after: {
        rule,
        amount: amendedAmount,
        effectivePeriod: input.effectivePeriod,
        amendedPeriods: amended.map((line) => line.periodKey),
        remainingAmount: remaining,
        postedTotal,
      },
    });
    return {
      schedule: { ...schedule, rule, amount: amendedAmount },
      lines: amended,
      amendedPeriods: amended.map((line) => line.periodKey),
    };
  }
}
