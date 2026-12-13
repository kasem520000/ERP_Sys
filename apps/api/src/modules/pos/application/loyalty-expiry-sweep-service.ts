import { Inject, Injectable } from "@nestjs/common";
import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { InboxService } from "../../notifications/application/inbox-service";
import * as store from "../infrastructure/loyalty.store";
import type { LoyaltyLedgerRow } from "../infrastructure/loyalty.store";

/**
 * THE LOYALTY EXPIRY SWEEP (PHASE-061 W-195 — T-03; the master plan's
 * W-195 row; CR-31): the pg-boss-driven nightly job that burns the points
 * whose days-from-earn policy has passed — THE FIFO ALGEBRA over the
 * append-only ledger, the EXPIRE rows with the sweep batch stamp, the
 * expiry journals (D-03's third letter: DR LOYALTY_POINTS_LIABILITY · CR
 * LOYALTY_EXPENSE — the expense un-booked at the expired valuation), and
 * the batch seal (the audit register's own record).
 *
 * THE FIFO ALGEBRA (the walk — a PURE function over the account's
 * chronological ledger, unit-testable without a database):
 *
 * - every EARN row is a LOT (its points, its expiry stamp, its valuation
 *   stamp — the rate policy's own evidence);
 * - every REDEEM/ADJUST row CONSUMES points from the lots soonest-to-expire
 *   first (the ISO-date lexicographic order — `YYYY-MM-DD` compares as
 *   chronology, never the wall clock; null-expiry lots last) — the
 *   customer's redemption always burns the points that would die first,
 *   the honest retail floor;
 * - every prior EXPIRE row (its source_id names the lot it burned) marks
 *   that lot's points already swept — THE IDEMPOTENT RE-RUN's own law: a
 *   second pass over the same ledger re-derives remaining 0 for settled
 *   lots and posts nothing; the concurrent-race floor rides the SAME
 *   SELECT-FOR-UPDATE tail lock the redeem path holds (lock FIRST, walk
 *   second — a redeem racing the sweep serializes on the tail row).
 *
 * THE GL SHADOW (G-77, by construction): the expire journal posts at the
 * LOT'S OWN PRO-RATA VALUATION — remaining × (the earn row's valuation ÷
 * its points) = remaining × the rate that stamped the earn (numeric 19,4 ×
 * integer is exact 4dp) — so the liability release EXACTLY reverses what
 * the earn credited, whatever later rate edits did to the program.
 *
 * THE CLOCK LAW (the owner's standing order, the 051 trade-sweep letter):
 * asOf defaults to the DATABASE'S OWN CURRENT_DATE (`store.databaseToday`)
 * — no Date.now()+delta anywhere in the sweep's path; the spec drives the
 * pure body with explicit dates.
 *
 * THE NOTICE (the phase doc §2.1 "expiry sweeps with notice"): one
 * deduped `crm` inbox row per swept account per sweep date — the
 * uq_notifications_dedupe structural convergence (re-runs the same day
 * never re-fire).
 */

/** One EARN lot's live state inside the walk. */
interface LotState {
  remaining: number;
  points: number;
  valuation: string;
  expiresOn: string | null;
}

/** An expired lot the sweep must burn (the walk's own output). */
export interface ExpiredLot {
  earnRowId: string;
  points: number;
  /** The pro-rata valuation of the REMAINING points (the earn's own rate). */
  valuation: string;
  expiresOn: string;
}

/** The null-expiry lots sort AFTER every dated lot (they never die). */
function lotSortKey(expiresOn: string | null): string {
  return expiresOn ?? "9999-12-31";
}

/**
 * THE FIFO WALK (pure): the account's ledger → the expired lots whose
 * remaining points the sweep at `asOf` must burn. EARN appends a lot;
 * REDEEM/ADJUST consume soonest-expiring first; a prior EXPIRE settles the
 * lot its source_id names. Idempotent by construction: settled lots
 * re-derive remaining 0.
 *
 * ORDER-INDEPENDENT BY OWN RIGHT: the walk sorts the rows by
 * (created_at, id) ITSELF — the balance_after stamps' own order — never
 * trusting the caller's read order (the honest catch at this wave's first
 * run: the account-ledger drill read returns NEWEST-first, and a
 * newest-first walk settled the EXPIRE row before its lot existed — the
 * rows processed against an empty lot set burned nothing; the pure
 * function now owns its own chronology).
 */
export function walkFifoExpiredLots(
  rows: readonly LoyaltyLedgerRow[],
  asOf: string,
): ExpiredLot[] {
  const lots = new Map<string, LotState>();
  const order: string[] = [];
  for (const row of [...rows].sort((a, b) =>
    a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : a.createdAt < b.createdAt ? -1 : 1,
  )) {
    if (row.kind === "EARN") {
      lots.set(row.id, {
        remaining: row.points,
        points: row.points,
        valuation: row.valuation ?? "0",
        expiresOn: row.expiresOn,
      });
      order.push(row.id);
      continue;
    }
    if (row.kind === "EXPIRE") {
      // A prior sweep's burn: the row's source_id names the lot.
      const lot = row.sourceId === null ? undefined : lots.get(row.sourceId);
      if (lot !== undefined) {
        lot.remaining = Math.max(0, lot.remaining - row.points);
      }
      continue;
    }
    // REDEEM | ADJUST: consume FIFO from the soonest-expiring lots first.
    let toBurn = row.points;
    const insertionIndex = new Map(order.map((id, index) => [id, index] as const));
    const consumed = [...order].sort((a, b) => {
      const keyA = lotSortKey(lots.get(a)!.expiresOn);
      const keyB = lotSortKey(lots.get(b)!.expiresOn);
      return keyA !== keyB
        ? keyA < keyB
          ? -1
          : 1
        : (insertionIndex.get(a)! - insertionIndex.get(b)!);
    });
    for (const id of consumed) {
      if (toBurn <= 0) break;
      const lot = lots.get(id)!;
      const take = Math.min(lot.remaining, toBurn);
      lot.remaining -= take;
      toBurn -= take;
    }
  }

  const expired: ExpiredLot[] = [];
  for (const id of order) {
    const lot = lots.get(id)!;
    if (lot.expiresOn !== null && lot.expiresOn <= asOf && lot.remaining > 0) {
      // THE PRO-RATA VALUATION: remaining × (the earn's own valuation ÷ its
      // points) — the exact per-point rate the earn stamped (numeric 19,4
      // × integer is exact 4dp; the half-up round only guards a defensive
      // non-exact stamp, never the standing path).
      const valuation = new Decimal(lot.valuation)
        .times(lot.remaining)
        .div(lot.points)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4);
      expired.push({ earnRowId: id, points: lot.remaining, valuation, expiresOn: lot.expiresOn });
    }
  }
  return expired;
}

export interface LoyaltySweepOutcome {
  batchId: string;
  asOf: string;
  accountsSwept: number;
  pointsExpired: number;
  valuationTotal: string;
}

@Injectable()
export class LoyaltyExpirySweepService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // PHASE-061 (W-199 — the honest DI repair): the EXPLICIT @Inject (the
    // bare param was a HOLE in the dense dependency array — the AppModule
    // boot's hard failure self-caught at this wave).
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(InboxService) private readonly inbox: InboxService,
  ) {}

  /**
   * The per-tenant sweep body (assumes the ambient tenant UoW — the
   * pg-boss handler iterates ACTIVE tenants through `withTenant`, the
   * ADR-0005 shape every standing sweep rides). THE SEAL: the batch's own
   * audit row (`pos.loyalty_expiry_swept`) records the asOf, the accounts,
   * the points, and the valuation — the batch IS its evidence (no register
   * row outside the ledger; the batch id stamps every EXPIRE row).
   */
  async runSweep(options?: { asOf?: string }): Promise<LoyaltySweepOutcome> {
    const asOf = options?.asOf ?? (await store.databaseToday());
    const batchId = generateUuidV7();
    const currency = await ownTenantBaseCurrency();
    let accountsSwept = 0;
    let pointsExpired = 0;
    let valuationTotal = new Decimal(0);

    for (const accountId of await store.listExpiringAccountIds(asOf)) {
      // The concurrent-redemption floor FIRST (the redeem path's own lock —
      // a racing redeem serializes on the tail row before this walk reads).
      await store.lockAccountLedgerTail(accountId);
      const expiredLots = walkFifoExpiredLots(await store.listAccountLedgerAsc(accountId), asOf);
      if (expiredLots.length === 0) continue;
      const account = await store.findAccountById(accountId);
      if (account === undefined) continue; // cascaded mid-sweep — the honest skip
      const program = await store.findProgramById(account.programId);
      if (program === undefined) continue;

      // The running balance chain (the fold BEFORE this batch's rows — the
      // stamps stay the running evidence G-77 probes).
      let running = (await store.accountFold(accountId)).outstanding;
      let sweptPoints = 0;
      for (const lot of expiredLots) {
        const ledger = await store.insertLedgerRow({
          accountId: account.id,
          programId: program.id,
          partnerId: account.partnerId,
          kind: "EXPIRE",
          points: lot.points,
          balanceAfter: running - lot.points,
          sourceType: "SWEEP",
          sourceId: lot.earnRowId, // the burned lot's own EARN row — the trace
          valuation: lot.valuation,
          earnedOn: null,
          expiresOn: lot.expiresOn, // the policy date that fired — the evidence
          sweepBatchId: batchId,
          note: null,
          createdBy: null,
        });
        running -= lot.points;
        sweptPoints += lot.points;

        // THE EXPIRY JOURNAL (D-03's third letter): DR the liability · CR
        // the expense — the un-booking, at the lot's own pro-rata stamp.
        const lines: JournalLineSpec[] = [
          {
            purpose: "LOYALTY_POINTS_LIABILITY",
            direction: "DEBIT",
            amount: lot.valuation,
            memo: {
              en: `Loyalty expiry — ${lot.points} points (program ${program.code})`,
              ar: `انتهاء نقاط ولاء — ${lot.points} نقطة (برنامج ${program.code})`,
            },
          },
          {
            purpose: "LOYALTY_EXPENSE",
            direction: "CREDIT",
            amount: lot.valuation,
            memo: {
              en: `Loyalty expense release — ${lot.points} points`,
              ar: `إلغاء مصروف الولاء — ${lot.points} نقطة`,
            },
          },
        ];
        const spec: JournalSpec = {
          source: { docType: "loyalty", docId: ledger.id, operation: "expire" },
          entryDate: asOf,
          description: {
            en: `Loyalty expiry sweep — ${program.code} — ${lot.points} points (batch ${batchId.slice(0, 8)})`,
            ar: `مسح انتهاء ولاء — ${program.code} — ${lot.points} نقطة`,
          },
          currency,
          lines,
        };
        await this.posting.post(spec, { postedBy: null });
      }
      accountsSwept += 1;
      pointsExpired += sweptPoints;
      for (const lot of expiredLots) {
        valuationTotal = valuationTotal.plus(new Decimal(lot.valuation));
      }

      // THE NOTICE (the phase doc's "expiry sweeps with notice"): one
      // deduped row per account per sweep date — re-runs converge.
      const recorded = await this.inbox.record({
        category: "crm",
        severity: "info",
        title: {
          ar: `انتهت ${sweptPoints} نقطة ولاء`,
          en: `${sweptPoints} loyalty points expired`,
        },
        body: {
          ar: `مسح الانتهاء اليومي أهدر ${sweptPoints} نقطة من حساب ولاء في برنامج ${program.name} بتاريخ ${asOf}.`,
          en: `The nightly expiry sweep burned ${sweptPoints} points from a loyalty account on program ${program.name} as of ${asOf}.`,
        },
        actionUrl: `/pos/loyalty?partnerId=${account.partnerId}`,
        dedupeKey: `loyalty:expiry:${account.id}:${asOf}`,
      });
      void recorded; // the dedupe's { inserted: false } is convergence, not failure
    }

    // THE SEAL — the batch's own record (the audit register IS the batch
    // register; the id stamps every EXPIRE row this batch posted). The
    // noop seal (a nightly pass that found nothing) records the cron's
    // own heartbeat — the honest evidence the job fired.
    const valuationText = valuationTotal.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    await this.audit.record({
      action: accountsSwept > 0 ? "pos.loyalty_expiry_swept" : "pos.loyalty_expiry_sweep_noop",
      entityType: "loyalty_sweep",
      entityId: batchId,
      after: { asOf, accountsSwept, pointsExpired, valuationTotal: valuationText },
    });
    return { batchId, asOf, accountsSwept, pointsExpired, valuationTotal: valuationText };
  }
}
