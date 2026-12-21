import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import type { JournalSpec } from "../domain/posting-engine/journal-spec";
import {
  ScheduleInputInvalidError,
  ScheduleNotFoundError,
  SchedulePeriodAlreadyPostedError,
  ScheduleStatusInvalidError,
} from "../domain/allocation/allocation-errors";
import * as store from "../infrastructure/allocation.store";
import { requirePeriodKey } from "./allocation-schedule-service";
import { PostingService } from "./posting-service";

/**
 * PHASE-068 (W-320 — T-02, CR-44) · **THE ALLOCATION-SCHEDULE ENGINE —
 * THE PERIOD-RUN JOB (BR-117 anchored, D-06)**: for a tenant + period —
 * select the ACTIVE schedules with PENDING lines due in the period; for
 * each, post the release slice through **THE STANDING POSTING SERVICE
 * (D-04 — the posting-engine monopoly: NEVER a direct journal INSERT —
 * the ADR-0006 seam, the same engine every journal rides)**: the
 * release posting DR the schedule register's debit account / CR its
 * credit account per schedule_kind (the deferred/asset account → the
 * revenue/expense account — the accounts are the register's own
 * routing, the engine's own act); mark the line POSTED with the journal
 * link + posted_at; advance the register's posted_through cursor (the
 * exactly-once cursor) and flip the register COMPLETED when every
 * slice has posted.
 *
 * **THE EXACTLY-ONCE LAW (D-06/BR-117)**: the (schedule, period) pair
 * posts exactly once — the grid's partial unique carries one row per
 * (schedule, period) EVER and the journal rides the engine's INV-013
 * source key `allocation_schedule:{lineId}:release`, so a REPLAY of an
 * already-posted period is the typed SCHEDULE_PERIOD_ALREADY_POSTED
 * rejection (the per-schedule act's own floor); a CONCURRENT
 * double-fire is the graceful skip (the per-entry SAVEPOINT + the
 * unique-violation catch — the contract billing-run pattern — and the
 * PENDING-only guarded UPDATE never matching twice; the loser records
 * the skip and the journal converges on the winner's entry by the
 * engine's own idempotence).
 *
 * **THE D-14 066/067 SCHEDULE INTERFACE (the writer side)**: the
 * documented contract is THIS surface — the schedule register (one row
 * per allocation: kind + rule + amount + window + the posting account
 * pair) + the period-run (post the period's slice through the standing
 * engine) + the exactly-once discipline (one row per (schedule,
 * period), one journal per slice). The 066 grants/provisions
 * time-release and the 067 SBP vesting manual fallbacks can swap in
 * ADDITIVELY later — the same journal shapes, their manual ladders
 * remain, never a blocker (the 067 plan's own D-06 letter honored from
 * the writer side).
 *
 * THE BASE-CURRENCY LAW (the provisions/grants convention): the slices
 * post at the tenant's base currency — a foreign-currency schedule
 * refuses typed, never a guessed rate.
 */
@Injectable()
export class AllocationPeriodRunService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  // -- the release journal (D-04: the standing engine, never a direct INSERT)

  private async buildReleaseSpec(
    schedule: store.AllocationScheduleRow,
    line: store.AllocationScheduleLineRow,
    baseCurrency: string,
  ): Promise<JournalSpec> {
    if (schedule.currencyCode !== baseCurrency) {
      throw new ScheduleInputInvalidError(
        `the schedule ${schedule.code} currency ${schedule.currencyCode} is not the tenant's base currency ${baseCurrency} (the release slices post at the base — never a guessed rate)`,
        { scheduleId: schedule.id, currencyCode: schedule.currencyCode },
      );
    }
    return {
      source: { docType: "allocation_schedule", docId: line.id, operation: "release" },
      entryDate: line.periodEnd,
      reference: schedule.code,
      description: {
        en: `Allocation ${schedule.code} — period ${line.periodKey} release (${schedule.scheduleKind})`,
        ar: `توزيع ${schedule.code} — ترحيل إفراج الفترة ${line.periodKey}`,
      },
      currency: baseCurrency,
      lines: [
        {
          accountId: schedule.debitAccountId,
          direction: "DEBIT",
          amount: line.amount ?? "0",
          memo: {
            en: `Allocation release — ${schedule.code} · ${line.periodKey}`,
            ar: `إفراج التوزيع — ${schedule.code} · ${line.periodKey}`,
          },
        },
        {
          accountId: schedule.creditAccountId,
          direction: "CREDIT",
          amount: line.amount ?? "0",
          memo: {
            en: `Allocation release — ${schedule.code} · ${line.periodKey}`,
            ar: `إفراج التوزيع — ${schedule.code} · ${line.periodKey}`,
          },
        },
      ],
    };
  }

  // -- the shared post-one-slice act (the sweep + the per-schedule trigger)

  /** Posts ONE due slice: the engine journal + the POSTED flip + the
   * cursor advance, TOGETHER in the caller's ambient transaction.
   * Returns RACED when the PENDING-only guarded UPDATE lost a sibling
   * run's race — the winner's line + journal stand, never a second
   * one here (the graceful concurrent skip's own signal). */
  private async postSlice(
    schedule: store.AllocationScheduleRow,
    line: store.AllocationScheduleLineRow,
    baseCurrency: string,
    actorId: string | null,
  ): Promise<
    | { kind: "POSTED"; journalEntryId: string; entryNo: string | null }
    | { kind: "RACED"; journalEntryId: string; entryNo: string | null }
  > {
    const spec = await this.buildReleaseSpec(schedule, line, baseCurrency);
    const posted = await this.posting.post(spec, { postedBy: actorId });
    // **THE BR-117 WRITE** — the PENDING-only guarded UPDATE: a raced run
    // never matches twice (the loser takes the RACED verdict, never a
    // second journal — the engine's INV-013 convergence guarantees the
    // SAME entry id for both).
    const flipped = await store.markLinePosted({ lineId: line.id, journalId: posted.journalEntryId });
    if (flipped === undefined) {
      return { kind: "RACED", journalEntryId: posted.journalEntryId, entryNo: posted.entryNo };
    }
    // The cursor + the COMPLETED flip (the run's own record — the
    // schedule completes itself when its last slice posts).
    const lines = await store.listLines(schedule.id);
    const allPosted = lines.every((row) => row.status !== "PENDING");
    await store.stampScheduleProgress({
      id: schedule.id,
      periodKey: line.periodKey,
      allLinesPosted: allPosted,
    });
    return { kind: "POSTED", journalEntryId: posted.journalEntryId, entryNo: posted.entryNo };
  }

  /**
   * **THE PERIOD-RUN TRIGGER (the tenant + period run job)** — the sweep
   * over every ACTIVE schedule with a PENDING line due in the period:
   * each posts exactly once (the replay is idempotent at the selection
   * plane — an already-posted pair is absent by construction); a
   * concurrent double-fire is the graceful skip (the per-slice
   * SAVEPOINT + the unique-violation catch, the billing-run pattern).
   */
  async runPeriod(input: {
    periodKey: string;
    actorId: string | null;
  }): Promise<AllocationPeriodRunResult> {
    const periodKey = requirePeriodKey(input.periodKey);
    const baseCurrency = await ownTenantBaseCurrency();
    const due = await store.listDuePendingSlices(periodKey);
    const posted: {
      scheduleId: string;
      scheduleCode: string;
      lineId: string;
      periodKey: string;
      amount: string;
      journalEntryId: string;
      entryNo: string | null;
    }[] = [];
    const skippedDuplicate: {
      scheduleId: string;
      scheduleCode: string;
      lineId: string;
      periodKey: string;
    }[] = [];
    const zeroSlices: {
      scheduleId: string;
      scheduleCode: string;
      lineId: string;
      periodKey: string;
      amount: string;
    }[] = [];
    const errors: {
      scheduleId: string;
      scheduleCode: string;
      lineId: string;
      periodKey: string;
      reason: string;
    }[] = [];

    const tx = requireTenantContext().tx;
    if (tx === undefined) {
      throw new Error("the allocation period run requires an ambient tenant transaction");
    }
    for (const { schedule, line } of due) {
      // A zero slice never posts a journal (the INVALID_AMOUNT class —
      // listed, never silently dropped; the authoring floors keep these
      // out of the grid, this is the defensive belt).
      if (line.amount === null || Number(line.amount) <= 0) {
        zeroSlices.push({
          scheduleId: schedule.id,
          scheduleCode: schedule.code,
          lineId: line.id,
          periodKey: line.periodKey,
          amount: line.amount ?? "0",
        });
        continue;
      }
      // Per-slice SAVEPOINT (the billing-run pattern): a concurrent
      // duplicate rolls back to here — discarding exactly this slice's
      // journal — and is recorded; any other failure fails the whole
      // run closed (zero partial residue).
      await tx.execute(sql`SAVEPOINT allocation_period_slice`);
      try {
        const result = await this.postSlice(schedule, line, baseCurrency, input.actorId);
        if (result.kind === "RACED") {
          // **THE GRACEFUL CONCURRENT SKIP** — a sibling run posted this
          // slice first (the guarded UPDATE never matched twice); the
          // journal converged on the winner's entry by the engine's own
          // INV-013 idempotence — recorded, never re-thrown.
          skippedDuplicate.push({
            scheduleId: schedule.id,
            scheduleCode: schedule.code,
            lineId: line.id,
            periodKey: line.periodKey,
          });
        } else {
          posted.push({
            scheduleId: schedule.id,
            scheduleCode: schedule.code,
            lineId: line.id,
            periodKey: line.periodKey,
            amount: line.amount!,
            journalEntryId: result.journalEntryId,
            entryNo: result.entryNo,
          });
        }
      } catch (error) {
        await tx.execute(sql`ROLLBACK TO SAVEPOINT allocation_period_slice`);
        if (isUniqueViolation(error)) {
          skippedDuplicate.push({
            scheduleId: schedule.id,
            scheduleCode: schedule.code,
            lineId: line.id,
            periodKey: line.periodKey,
          });
          continue;
        }
        errors.push({
          scheduleId: schedule.id,
          scheduleCode: schedule.code,
          lineId: line.id,
          periodKey: line.periodKey,
          reason: error instanceof Error ? error.message : String(error),
        });
        continue;
      }
      await tx.execute(sql`RELEASE SAVEPOINT allocation_period_slice`);
    }

    await this.audit.record({
      action: "accounting.allocation_period_run",
      entityType: "allocation_schedule",
      entityId: posted[0]?.scheduleId ?? due[0]?.schedule.id ?? "",
      actorId: input.actorId ?? undefined,
      after: {
        periodKey,
        postedCount: posted.length,
        skippedDuplicateCount: skippedDuplicate.length,
        zeroSliceCount: zeroSlices.length,
        errorCount: errors.length,
        posted: posted.map((row) => row.journalEntryId),
      },
    });
    return { periodKey, schedulesScanned: new Set(due.map((row) => row.schedule.id)).size, posted, skippedDuplicate, zeroSlices, errors };
  }

  /**
   * **THE PER-SCHEDULE PERIOD ACT (the BR-117 replay floor)** — post THIS
   * schedule's slice for the period: an already-posted period is the
   * typed SCHEDULE_PERIOD_ALREADY_POSTED rejection (the replay never
   * re-posts — a correction is a reversal movement); a foreign schedule
   * is the honest not-found (A7).
   */
  async runSchedulePeriod(
    actorId: string | null,
    scheduleId: string,
    periodKey: string,
  ): Promise<{
    schedule: store.AllocationScheduleRow;
    line: store.AllocationScheduleLineRow;
    journalEntryId: string;
    entryNo: string | null;
  }> {
    const period = requirePeriodKey(periodKey);
    const schedule = await store.findScheduleById(scheduleId);
    if (schedule === undefined) {
      throw new ScheduleNotFoundError(scheduleId);
    }
    if (schedule.status !== "ACTIVE") {
      throw new ScheduleStatusInvalidError(schedule.status, "PERIOD-RUN (the run scans ACTIVE schedules)");
    }
    const line = await store.findLineByPeriod(scheduleId, period);
    if (line === undefined) {
      throw new ScheduleInputInvalidError(
        `the schedule ${schedule.code} has no grid row for the period ${period} (the window's own period grid — never a fabricated slice)`,
        { scheduleId, periodKey: period },
      );
    }
    if (line.status !== "PENDING") {
      // **THE BR-117 TYPED REPLAY REJECTION** — the (schedule, period)
      // pair posts exactly once; the replay names the standing journal.
      throw new SchedulePeriodAlreadyPostedError({
        scheduleId,
        periodKey: period,
        journalId: line.journalId,
      });
    }
    if (line.amount === null || Number(line.amount) <= 0) {
      throw new ScheduleInputInvalidError(
        `the slice for ${period} carries a zero amount — the engine never posts a zero journal (the authoring floors keep zero slices out of the grid)`,
        { scheduleId, periodKey: period, amount: line.amount ?? "0" },
      );
    }
    const baseCurrency = await ownTenantBaseCurrency();
    const result = await this.postSlice(schedule, line, baseCurrency, actorId);
    if (result.kind === "RACED") {
      // The concurrent sibling won the flip — the (schedule, period)
      // pair has posted exactly once (its journal stands); THIS act's
      // replay verdict is the BR-117 typed rejection naming it.
      throw new SchedulePeriodAlreadyPostedError({
        scheduleId,
        periodKey: period,
        journalId: result.journalEntryId,
      });
    }
    const updated = (await store.findScheduleById(scheduleId)) ?? schedule;
    const flipped = (await store.findLineByPeriod(scheduleId, period)) ?? line;
    return {
      schedule: updated,
      line: flipped,
      journalEntryId: result.journalEntryId,
      entryNo: result.entryNo,
    };
  }
}

/** One posted slice of a run result. */
export interface AllocationPeriodRunResult {
  periodKey: string;
  schedulesScanned: number;
  posted: readonly {
    scheduleId: string;
    scheduleCode: string;
    lineId: string;
    periodKey: string;
    amount: string;
    journalEntryId: string;
    entryNo: string | null;
  }[];
  skippedDuplicate: readonly {
    scheduleId: string;
    scheduleCode: string;
    lineId: string;
    periodKey: string;
  }[];
  zeroSlices: readonly {
    scheduleId: string;
    scheduleCode: string;
    lineId: string;
    periodKey: string;
    amount: string;
  }[];
  errors: readonly {
    scheduleId: string;
    scheduleCode: string;
    lineId: string;
    periodKey: string;
    reason: string;
  }[];
}

function isUniqueViolation(error: unknown): boolean {
  let candidate: unknown = error;
  for (let depth = 0; depth < 4 && candidate !== null && candidate !== undefined; depth += 1) {
    if (typeof candidate === "object" && (candidate as { code?: string }).code === "23505") {
      return true;
    }
    candidate = (candidate as { cause?: unknown }).cause;
  }
  return false;
}
