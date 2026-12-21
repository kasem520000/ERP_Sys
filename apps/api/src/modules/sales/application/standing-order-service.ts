import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { NumberingService } from "../../accounting/application/numbering-service";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import {
  StandingOrderInputInvalidError,
  StandingOrderNotFoundError,
  StandingOrderOverReleaseError,
  StandingOrderStatusInvalidError,
  StandingOrderWindowExpiredError,
} from "../domain/standing-order/standing-order-errors";
import {
  requireCommitmentAmount,
  requireStandingCycle,
  requireStandingLines,
  standingIsoDateFloor,
  standingReleaseAmountOf,
  standingReleaseCheck,
  type StandingOrderLine,
} from "../domain/standing-order/standing-order-template";
// **THE REUSE LAW (the fences §8 letter)**: the standing order's cycle
// vocabulary + period-key law + clipped-cadence advance are the W-325
// recurring-cycle domain's OWN — reused verbatim, never duplicated (the
// 0268 standing_orders columns ride the exact same law the
// recurring-invoice register rides).
import {
  nextRunOfCycle,
  periodKeyOfCycle,
  type RecurringCycle,
} from "../domain/recurring-invoice/recurring-cycle";
import * as store from "../infrastructure/standing-order.store";
// findMainBranch is the W-325 store's own probe — reused, never duplicated.
import { findMainBranch } from "../infrastructure/recurring-invoice.store";
import { requireCustomer } from "./quotations";
// **THE STANDARD AUTHORING PATH** — the generated sales order rides the
// ordinary `SalesOrderService.create` (the same create the UI/API
// rides: every validation — the customer floor, the sellable-item
// floor, the price ladder, the net arithmetic — re-runs at generation;
// the D-04-adjacent law: NO forked order creation, the generated
// document is a FRESH DRAFT, never a clone of state).
import { SalesOrderService } from "./orders";

/**
 * PHASE-068 (W-326 — T-08, CR-44) · **THE CUSTOMER STANDING-ORDER ENGINE
 * (the supplier-side `blanket_orders` release discipline MIRRORED on the
 * customer side — the fences §8 law: the discipline mirrored, never
 * re-invented; the W-319 0268 §3 register's own writer wave)**.
 *
 * **THE REGISTER**: a standing order is customer + the order template
 * lines + cycle + validity window + **the max-commitment cap** +
 * price_locked + currency (the `standing_orders` register's own
 * vocabulary). The lines payload is THE SAME LINE SHAPE THE ORDER
 * AUTHORING CONSUMES (the sales order's item-only line); the
 * next-release cursor is computed from the cycle through THE HOUSE
 * CALENDAR LAW (the W-325 recurring-cycle domain reused — the clipped
 * advance, exactly one release per period, never a skipped month). The
 * ladder: DRAFT → ACTIVE ⇄ PAUSED → CLOSED/RETIRED (the terminals are
 * UPDATEs, never deletes, D-03).
 *
 * **THE RELEASE LEDGER IS THE REGISTER ITSELF** (migration 0268 §3's own
 * letter: «the release ledger itself NOT a new register — the generated
 * sales orders ARE the releases»): the `released_amount` accumulator +
 * the `last_release_period_key` cursor are the period's own record —
 * no second register, no runs table (the fences §8 no-second-registers
 * law). **THE IDEMPOTENCY BINDING (D-06, the schema's own)**: one
 * release per (standing order, period key) EVER —
 * - the SEQUENTIAL REPLAY (the period's key equals the register's
 *   `last_release_period_key`) is the graceful SKIPPED verdict naming
 *   the released commitment — never a duplicate order;
 * - THE CONCURRENT DOUBLE-FIRE loses the **guarded release claim** (the
 *   blanket `releaseBlanketCommitment` race-floor mirror — the
 *   conditional UPDATE advances the accumulator + the cursor + the
 *   period stamp in ONE statement, guarded by the expected cursor, the
 *   period-key distinctness, and the remaining commitment): the loser's
 *   claim matches NOTHING, the per-period SAVEPOINT discards exactly
 *   its own draft, the graceful skip is recorded in the run result
 *   (zero order residue).
 *
 * **THE RELEASE DISCIPLINE (the blanket mirror)**: before generating,
 * the cap check — released_amount + the new order's amount ≤
 * max_commitment_amount, else **THE TYPED OVER-RELEASE REJECTION with
 * the remaining headroom** (the `BlanketOverReleaseError` mirror's own
 * message shape; the cap never silently truncates an order). The early
 * pure check runs whenever the template's prices are explicit (the
 * price-locked register's primary shape); the guarded claim's own cap
 * predicate is ALWAYS the authoritative floor (a raced or
 * ladder-resolved amount is refused there, the draft discarded with the
 * savepoint — zero residue).
 *
 * **THE ORDERS THROUGH THE STANDARD AUTHORING CHAIN**: every generated
 * order rides the ordinary `SalesOrderService.create` — a DRAFT that
 * follows the normal submit/approve/issue chain (the official SOR-
 * number mints at issue, BR-029; the engine monopoly untouched), never
 * a forked path. ZERO direct order INSERTs in the family — the store's
 * only writes are the register's own row.
 *
 * **THE FAILURE HONESTY LAW**: a failed release (the standard path's
 * own typed refusal — a dead item, a missing price) records the
 * failure in the run result and leaves the cursor IN PLACE — the
 * period retries on the next run (there is no FAILED ledger row to
 * consume the period's slot: the register's cursor is the only record,
 * and it never silently skips a period).
 */

/** The standing order's own number (the blanket `BLK-` mirror on the
 * sales side). */
export const STANDING_ORDER_NUMBER_FORMAT = {
  prefix: "STO",
  format: "STO-{YYYY}-{SEQ:6}",
  docType: "standing_order",
} as const;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** One period's released verdict — the generated order through the
 * standard path + the register's own accumulator state after the claim. */
export interface StandingReleasedVerdict {
  periodKey: string;
  orderId: string;
  orderNo: string | null;
  releaseDate: string;
  amount: string;
  releasedAmount: string;
  remainingAfter: string;
}

/** One period's graceful skip — the register's own cursor named (the
 * replay + the concurrent double-fire; never a duplicate order). */
export interface StandingSkippedVerdict {
  periodKey: string;
  orderId: string | null;
  reason: string;
}

/** One period's failed release — the standard path's typed refusal
 * (zero order residue; the cursor stays — the period retries). */
export interface StandingFailedVerdict {
  periodKey: string;
  error: string;
}

/** One order's typed over-release refusal — the cap's own record (the
 * remaining headroom named; the register never silently truncates). */
export interface StandingRefusedVerdict {
  periodKey: string;
  requested: string;
  releasedAmount: string;
  remaining: string;
  maxCommitment: string;
  message: string;
}

/** One standing order's run result — the verdict board. */
export interface StandingOrderRunResult {
  standingOrderId: string;
  standingNo: string;
  title: string;
  generated: StandingReleasedVerdict[];
  skippedDuplicate: StandingSkippedVerdict[];
  failed: StandingFailedVerdict[];
  refusedOverRelease: StandingRefusedVerdict[];
}

/** The tenant sweep result — the per-order verdict board + the totals
 * fold. */
export interface StandingSweepResult {
  asOf: string;
  standingOrdersScanned: number;
  standingOrders: StandingOrderRunResult[];
  totals: {
    standingOrders: number;
    generated: number;
    skippedDuplicate: number;
    failed: number;
    refusedOverRelease: number;
  };
}

/** The release payload's period label (the note the generated order
 * carries — the register's own naming, exactly the blanket release
 * note's shape). */
function orderNote(order: store.StandingOrderRow, periodKey: string): string {
  return `Standing order ${order.standingNo} — ${order.title} (period ${periodKey})`;
}

/** The typed over-release rejection from the register's own row (the
 * headroom computed at the refusal — the blanket mirror's shape). */
function overReleaseError(
  order: Pick<store.StandingOrderRow, "id" | "standingNo" | "releasedAmount" | "maxCommitmentAmount">,
  requested: string,
): StandingOrderOverReleaseError {
  const guard = standingReleaseCheck({
    requested,
    releasedAmount: order.releasedAmount,
    maxCommitment: order.maxCommitmentAmount,
  });
  return new StandingOrderOverReleaseError({
    standingOrderId: order.id,
    standingNo: order.standingNo,
    requested,
    releasedAmount: order.releasedAmount,
    remaining: guard.ok ? "0.0000" : guard.remaining,
    maxCommitment: order.maxCommitmentAmount,
  });
}

@Injectable()
export class StandingOrderService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(NumberingService) private readonly numbering: NumberingService,
    /** **THE STANDARD AUTHORING SERVICE** — every generated order rides
     * the ordinary create (never a forked path). */
    @Inject(SalesOrderService) private readonly orders: SalesOrderService,
  ) {}

  // -- the register ----------------------------------------------------------------

  /** **THE AUTHORING ACT** — the register lands DRAFT (customer, the
   * template lines, cycle, the validity window, the max-commitment cap,
   * price_locked, currency; the next-release cursor from the house
   * calendar law; the customer through the standing authoring
   * validation — `requireCustomer`, re-used never re-implemented; the
   * standing number through the numbering reserve — the blanket `BLK-`
   * mirror's own act). */
  async author(
    actorId: string | null,
    input: {
      customerId: string;
      title: string;
      titleAr?: string | null;
      cycle: string;
      validFrom: string;
      validTo: string;
      nextReleaseDate?: string | null;
      maxCommitmentAmount: string;
      priceLocked: boolean;
      lines: readonly StandingOrderLine[];
      currencyCode: string;
    },
  ): Promise<store.StandingOrderRow> {
    if (typeof input.title !== "string" || input.title.trim().length === 0 || input.title.length > 160) {
      throw new StandingOrderInputInvalidError("the title must be a 1…160 character string");
    }
    if (input.titleAr !== undefined && input.titleAr !== null && input.titleAr.length > 160) {
      throw new StandingOrderInputInvalidError("the titleAr must be at most 160 characters");
    }
    const cycle = requireStandingCycle(input.cycle);
    if (typeof input.currencyCode !== "string" || !/^[A-Z]{3}$/.test(input.currencyCode)) {
      throw new StandingOrderInputInvalidError(
        `the currencyCode must be a 3-letter ISO code — received ${String(input.currencyCode)}`,
        { currencyCode: String(input.currencyCode) },
      );
    }
    standingIsoDateFloor(input.validFrom, "validFrom");
    standingIsoDateFloor(input.validTo, "validTo");
    // The window floor — the 0268 ck_standing_orders_window mirror.
    if (input.validTo < input.validFrom) {
      throw new StandingOrderInputInvalidError(
        `the validity window is inverted — validTo ${input.validTo} precedes validFrom ${input.validFrom}`,
        { validFrom: input.validFrom, validTo: input.validTo },
      );
    }
    // The cap floor — the 0268 ck_standing_orders_commitment_positive mirror.
    requireCommitmentAmount(input.maxCommitmentAmount);
    if (typeof input.priceLocked !== "boolean") {
      throw new StandingOrderInputInvalidError(
        `the priceLocked must be a boolean — received ${String(input.priceLocked)}`,
        { priceLocked: String(input.priceLocked) },
      );
    }
    // The release cursor defaults to the window's start (the first period).
    const nextReleaseDate = input.nextReleaseDate ?? input.validFrom;
    standingIsoDateFloor(nextReleaseDate, "nextReleaseDate");
    if (nextReleaseDate < input.validFrom) {
      throw new StandingOrderInputInvalidError(
        `the nextReleaseDate ${nextReleaseDate} precedes the validFrom ${input.validFrom}`,
        { nextReleaseDate, validFrom: input.validFrom },
      );
    }
    if (nextReleaseDate > input.validTo) {
      throw new StandingOrderInputInvalidError(
        `the nextReleaseDate ${nextReleaseDate} sits beyond the validity window's validTo ${input.validTo}`,
        { nextReleaseDate, validTo: input.validTo },
      );
    }
    // The line payload floor — the same shape the order authoring
    // consumes (every authoring floor re-runs at generation); a
    // price-locked order carries its price on EVERY line (the blanket
    // price-lock's own law).
    requireStandingLines(input.lines, input.priceLocked);
    // The customer through the STANDING authoring validation (the
    // standard create's own gate — a standing order for an
    // inactive/foreign customer refuses early, exactly as a direct
    // draft would).
    await requireCustomer(input.customerId);
    const year = today().slice(0, 4);
    const acquired = await this.numbering.reserve({
      docType: STANDING_ORDER_NUMBER_FORMAT.docType,
      branchId: null,
      periodKey: year,
      format: STANDING_ORDER_NUMBER_FORMAT.format,
      prefix: STANDING_ORDER_NUMBER_FORMAT.prefix,
      year,
    });
    const created = await store.insertStandingOrder({
      actorId,
      standingNo: acquired.number,
      customerId: input.customerId,
      title: input.title,
      titleAr: input.titleAr ?? null,
      cycle,
      validFrom: input.validFrom,
      validTo: input.validTo,
      nextReleaseDate,
      maxCommitmentAmount: input.maxCommitmentAmount,
      priceLocked: input.priceLocked,
      lines: input.lines,
      currencyCode: input.currencyCode,
    });
    await this.numbering.bind(STANDING_ORDER_NUMBER_FORMAT.docType, acquired.number, created.id);
    await this.audit.record({
      action: "sales.standing_order_created",
      entityType: "standing_order",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        standingNo: created.standingNo,
        customerId: created.customerId,
        cycle: created.cycle,
        validFrom: created.validFrom,
        validTo: created.validTo,
        nextReleaseDate: created.nextReleaseDate,
        maxCommitmentAmount: created.maxCommitmentAmount,
        priceLocked: created.priceLocked,
        currencyCode: created.currencyCode,
      },
    });
    return created;
  }

  /** The register board (the commitment-cap console walk — the status +
   * customer filters). */
  async board(filter: { status?: string; customerId?: string }): Promise<store.StandingOrderRow[]> {
    if (
      filter.status !== undefined &&
      filter.status !== "" &&
      !["DRAFT", "ACTIVE", "PAUSED", "CLOSED", "RETIRED"].includes(filter.status)
    ) {
      throw new StandingOrderInputInvalidError(
        `the status filter must be one of DRAFT / ACTIVE / PAUSED / CLOSED / RETIRED — received ${filter.status}`,
        { status: filter.status },
      );
    }
    return store.listStandingOrders({
      ...(filter.status === undefined || filter.status === "" ? {} : { status: filter.status }),
      ...(filter.customerId === undefined || filter.customerId === ""
        ? {}
        : { customerId: filter.customerId }),
    });
  }

  /** **THE STANDING-ORDER READ** — the register row + the commitment
   * arithmetic fold (the released + the remaining headroom — the
   * cap board's own numbers). */
  async find(
    id: string,
  ): Promise<store.StandingOrderRow & { remainingCommitment: string }> {
    const order = await store.findStandingOrderById(id);
    if (order === undefined) {
      throw new StandingOrderNotFoundError(id);
    }
    const remaining = new Decimal(order.maxCommitmentAmount)
      .minus(new Decimal(order.releasedAmount))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    return { ...order, remainingCommitment: remaining };
  }

  /** The guarded ladder transitions (the terminals are UPDATEs, never
   * deletes — D-03; a raced sibling's flip surfaces as the typed
   * status refusal, never a double move). */
  private async moveStatus(
    actorId: string | null,
    id: string,
    from: readonly string[],
    to: string,
    act: string,
  ): Promise<store.StandingOrderRow> {
    const order = await store.findStandingOrderById(id);
    if (order === undefined) {
      throw new StandingOrderNotFoundError(id);
    }
    if (!from.includes(order.status)) {
      throw new StandingOrderStatusInvalidError(order.status, act);
    }
    const moved = await store.patchStandingOrderStatus(id, order.status, to);
    if (moved === undefined) {
      throw new StandingOrderStatusInvalidError(order.status, act);
    }
    await this.audit.record({
      action: "sales.standing_order_status_changed",
      entityType: "standing_order",
      entityId: moved.id,
      actorId: actorId ?? undefined,
      after: { from: order.status, to: moved.status, act },
    });
    return moved;
  }

  /** **THE DRAFT → ACTIVE GATE** — the sweep's scan plane opens. */
  async activate(actorId: string | null, id: string): Promise<store.StandingOrderRow> {
    return this.moveStatus(actorId, id, ["DRAFT"], "ACTIVE", "ACTIVATE");
  }

  /** **THE PAUSE (the suspend act)** — stops FUTURE releases (never the
   * released commitment; the due cursor keeps its place). */
  async pause(actorId: string | null, id: string): Promise<store.StandingOrderRow> {
    return this.moveStatus(actorId, id, ["ACTIVE"], "PAUSED", "PAUSE");
  }

  /** **THE RESUME** — the paused order's due cursor re-enters the scan
   * plane (the missed periods catch up on the next sweep). */
  async resume(actorId: string | null, id: string): Promise<store.StandingOrderRow> {
    return this.moveStatus(actorId, id, ["PAUSED"], "ACTIVE", "RESUME");
  }

  /** **THE CLOSED TERMINAL (the expire act)** — the blanket close mirror:
   * only an ACTIVE order closes (the released commitment stands, the
   * sweep never scans it again); an UPDATE, never a delete (D-03). */
  async close(actorId: string | null, id: string): Promise<store.StandingOrderRow> {
    return this.moveStatus(actorId, id, ["ACTIVE"], "CLOSED", "CLOSE");
  }

  /** **THE RETIRED TERMINAL** — an UPDATE, never a delete (D-03). */
  async retire(actorId: string | null, id: string): Promise<store.StandingOrderRow> {
    return this.moveStatus(actorId, id, ["DRAFT", "ACTIVE", "PAUSED"], "RETIRED", "RETIRE");
  }

  // -- the release engine -------------------------------------------------------------

  /** **THE GENERATION CORE (the shared heart)** — one standing order's
   * due periods fired in order (the catch-up), each exactly once:
   *
   * 1. the period-key replay scan: the register's own cursor binding —
   *    a period whose key equals `last_release_period_key` already
   *    carries its release (the sequential replay, or the racing
   *    sibling's committed claim): the graceful SKIPPED verdict naming
   *    the released commitment (never a duplicate order) + the replay
   *    advance so the catch-up tail resumes;
   * 2. the pre-release cap check (the blanket mirror — whenever the
   *    template's prices are explicit): released + the order's amount
   *    ≤ max, else **the typed over-release rejection with the
   *    headroom** — BEFORE any document;
   * 3. the order through the STANDARD authoring path + the guarded
   *    release claim — all inside the per-period SAVEPOINT: the
   *    concurrent double-fire's loser (the claim matched nothing)
   *    rolls back exactly its own draft and records the graceful skip
   *    (zero residue); a raced cap (a ladder-resolved amount beyond the
   *    headroom) surfaces the typed over-release rejection with the
   *    standing row's own figures; the standard path's own typed refusal
   *    records the failure with the cursor IN PLACE (the period
   *    retries on the next run — no silent skip).
   */
  private async releaseDuePeriods(
    actorId: string | null,
    order: store.StandingOrderRow,
    asOf: string,
    branch: { id: string; code: string },
    warehouse: { id: string; code: string },
  ): Promise<
    Omit<StandingOrderRunResult, "standingOrderId" | "standingNo" | "title">
  > {
    const ctx = requireTenantContext();
    const tx = ctx.tx;
    if (tx === undefined) {
      throw new Error("standing order release requires an ambient tenant transaction");
    }
    const cycle = order.cycle as RecurringCycle;
    const lines = (Array.isArray(order.lines) ? order.lines : []) as StandingOrderLine[];
    const generated: StandingReleasedVerdict[] = [];
    const skippedDuplicate: StandingSkippedVerdict[] = [];
    const failed: StandingFailedVerdict[] = [];
    const refusedOverRelease: StandingRefusedVerdict[] = [];

    let releaseDate = order.nextReleaseDate;
    while (releaseDate <= asOf && releaseDate <= order.validTo) {
      const periodKey = periodKeyOfCycle(cycle, releaseDate);
      const advanced = nextRunOfCycle(cycle, releaseDate);

      // (1) THE PERIOD-KEY REPLAY SCAN — the register's own cursor is
      // the period's record: the replay is the graceful SKIPPED naming
      // the released commitment (never a duplicate order), and the
      // replay advance resumes the catch-up tail.
      if (order.lastReleasePeriodKey === periodKey) {
        skippedDuplicate.push({
          periodKey,
          orderId: null,
          reason: `the period ${periodKey} already carries its release (the register's own cursor — released ${order.releasedAmount} of ${order.maxCommitmentAmount}; the replay is the graceful skip, never a duplicate order)`,
        });
        const moved = await store.claimStandingReplayAdvance({
          standingOrderId: order.id,
          expectedNextReleaseDate: releaseDate,
          periodKey,
          advancedNextReleaseDate: advanced,
        });
        if (moved !== undefined) {
          order = moved;
        }
        releaseDate = advanced;
        continue;
      }

      // (2) THE PRE-RELEASE CAP CHECK (the blanket mirror) — whenever
      // the template's prices are explicit, the cap refuses BEFORE any
      // document: the typed rejection with the remaining headroom (the
      // cap never silently truncates an order).
      const computable = standingReleaseAmountOf(lines);
      if (computable !== null) {
        const guard = standingReleaseCheck({
          requested: computable,
          releasedAmount: order.releasedAmount,
          maxCommitment: order.maxCommitmentAmount,
        });
        if (!guard.ok) {
          throw new StandingOrderOverReleaseError({
            standingOrderId: order.id,
            standingNo: order.standingNo,
            requested: computable,
            releasedAmount: order.releasedAmount,
            remaining: guard.remaining,
            maxCommitment: order.maxCommitmentAmount,
          });
        }
      }

      // (3) THE ORDER THROUGH THE STANDARD PATH + THE GUARDED CLAIM —
      // the per-period SAVEPOINT isolates the double-fire: exactly the
      // loser's own draft rolls back (zero residue).
      await tx.execute(sql`SAVEPOINT standing_order_release`);
      let raceSkip: string | undefined;
      try {
        const salesOrder = await this.orders.create({
          branchId: branch.id,
          customerId: order.customerId,
          salesRepId: null,
          warehouseId: warehouse.id,
          quotationId: null,
          orderDate: releaseDate,
          expectedDate: null,
          currencyCode: order.currencyCode,
          exchangeRate: null,
          note: orderNote(order, periodKey),
          noteAr: null,
          actorId,
          reserve: false,
          // The template's lines carried verbatim (a null price rides
          // the standard ladder — the fresh document re-runs every
          // authoring floor).
          lines: lines.map((line) => ({
            itemId: line.itemId,
            qty: line.qty,
            unitPrice: line.unitPrice,
            discountAmount: line.discountAmount,
            taxCodeId: line.taxCodeId,
            description: line.description,
            descriptionAr: line.descriptionAr,
            note: line.note,
          })),
        });
        // The ACTUAL commitment figure — the created order's own
        // totalNet (the standard authoring's arithmetic, never a
        // parallel computation).
        const amount = salesOrder.totalNet;
        const claimed = await store.claimStandingRelease({
          standingOrderId: order.id,
          expectedNextReleaseDate: releaseDate,
          periodKey,
          advancedNextReleaseDate: advanced,
          amount,
        });
        if (claimed === undefined) {
          // **THE RACE FLOOR FIRED** — the standing row disambiguates:
          // the period held by a sibling (the double-fire's loser),
          // the raced cap, or a sibling's cursor advance.
          const current = await store.findStandingOrderById(order.id);
          if (current === undefined) {
            throw new Error(`standing order ${order.id} vanished mid-release`);
          }
          if (current.lastReleasePeriodKey === periodKey) {
            raceSkip = `a concurrent release holds the period ${periodKey} (the register's guarded claim — this draft rolled back, the graceful skip)`;
          } else if (
            new Decimal(current.releasedAmount).plus(new Decimal(amount)).greaterThan(
              new Decimal(current.maxCommitmentAmount),
            )
          ) {
            throw overReleaseError(current, amount);
          } else {
            raceSkip = `a concurrent release moved the cursor past ${periodKey} (the register's guarded claim — the graceful skip)`;
          }
        } else {
          await this.audit.record({
            action: "sales.standing_order_released",
            entityType: "standing_order",
            entityId: claimed.id,
            actorId: actorId ?? undefined,
            after: {
              standingNo: claimed.standingNo,
              periodKey,
              orderId: salesOrder.id,
              amount,
              releasedAmount: claimed.releasedAmount,
              maxCommitmentAmount: claimed.maxCommitmentAmount,
            },
          });
          generated.push({
            periodKey,
            orderId: salesOrder.id,
            orderNo: salesOrder.orderNo,
            releaseDate,
            amount,
            releasedAmount: claimed.releasedAmount,
            remainingAfter: new Decimal(claimed.maxCommitmentAmount)
              .minus(new Decimal(claimed.releasedAmount))
              .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
              .toFixed(4),
          });
          order = claimed;
        }
      } catch (error) {
        await tx.execute(sql`ROLLBACK TO SAVEPOINT standing_order_release`);
        if (error instanceof StandingOrderOverReleaseError) {
          // The typed refusal propagates (zero residue — the savepoint
          // discarded the draft); the sweep's per-order catch records
          // it on the refusal board, the single release surfaces it.
          throw error;
        }
        // **THE FAILED RELEASE** — the standard path's own typed
        // refusal recorded in the run result (zero order residue: the
        // savepoint discarded the partial draft); the cursor STAYS —
        // the period retries on the next run (the register's cursor
        // is the only record, and it never silently skips a period).
        const described = `${(error as { code?: string }).code ?? "RELEASE_FAILED"}: ${
          (error as { message?: string }).message ?? String(error)
        }`;
        failed.push({ periodKey, error: described });
        break;
      }
      if (raceSkip !== undefined) {
        // **THE RACE FLOOR'S GRACEFUL SKIP** — exactly this draft
        // rolled back with the savepoint (zero residue); the sibling's
        // release stands, the loser never generates twice.
        await tx.execute(sql`ROLLBACK TO SAVEPOINT standing_order_release`);
        skippedDuplicate.push({ periodKey, orderId: null, reason: raceSkip });
        break;
      }
      await tx.execute(sql`RELEASE SAVEPOINT standing_order_release`);
      releaseDate = advanced;
    }

    return { generated, skippedDuplicate, failed, refusedOverRelease };
  }

  /** The branch + warehouse resolution (the generated order needs the
   * document's branch + stock point; the typed refusal otherwise — the
   * W-325 branch floor's own law, the warehouse its standing-order
   * twin). */
  private async requireBranchAndWarehouse(): Promise<
    [{ id: string; code: string }, { id: string; code: string }]
  > {
    const branch = await findMainBranch();
    if (branch === undefined) {
      throw new StandingOrderInputInvalidError(
        "the tenant has no active branch — the standing release cannot draft orders (resolve a MAIN branch first)",
      );
    }
    const warehouse = await store.findMainWarehouse();
    if (warehouse === undefined) {
      throw new StandingOrderInputInvalidError(
        "the tenant has no active warehouse — the standing release cannot draft orders (resolve a warehouse first)",
      );
    }
    return [branch, warehouse];
  }

  /** **THE SINGLE-ORDER RELEASE RUN** — the order's due periods fired
   * through the generation core (the catch-up); the over-release is
   * the typed rejection (the headroom in the message), the suspended/
   * closed order never generates, the expired window refuses by name. */
  async releaseStanding(
    actorId: string | null,
    standingOrderId: string,
    asOf?: string,
  ): Promise<StandingOrderRunResult> {
    const date = standingIsoDateFloor(asOf ?? today(), "asOf");
    const order = await store.findStandingOrderById(standingOrderId);
    if (order === undefined) {
      throw new StandingOrderNotFoundError(standingOrderId);
    }
    if (order.status !== "ACTIVE") {
      throw new StandingOrderStatusInvalidError(
        order.status,
        "THE RELEASE RUN (the run scans ACTIVE standing orders)",
      );
    }
    // The window floor (the blanket expiry mirror): an order whose
    // cursor sits past its validity window never releases again.
    if (order.nextReleaseDate > order.validTo) {
      throw new StandingOrderWindowExpiredError({
        standingOrderId: order.id,
        standingNo: order.standingNo,
        validTo: order.validTo,
      });
    }
    const [branch, warehouse] = await this.requireBranchAndWarehouse();
    const verdicts = await this.releaseDuePeriods(actorId, order, date, branch, warehouse);
    return {
      standingOrderId: order.id,
      standingNo: order.standingNo,
      title: order.title,
      ...verdicts,
    };
  }

  /** **THE TENANT SWEEP** — every ACTIVE standing order due at `asOf`
   * (plus the standing-cursor arm: an order whose
   * `last_release_period_key` is the asOf's own cycle period stays
   * listed so the replayed sweep surfaces the graceful duplicate skip,
   * never the silent empty sweep — the W-324 already-generated lesson
   * on the register's own cursor binding). One order's typed
   * over-release refusal never aborts the sweep: the refusal lands on
   * that order's verdict board with the headroom, the other orders
   * release on. */
  async runSweep(input: { asOf?: string; actorId: string | null }): Promise<StandingSweepResult> {
    const asOf = standingIsoDateFloor(input.asOf ?? today(), "asOf");
    const [branch, warehouse] = await this.requireBranchAndWarehouse();
    const due = await store.listDueStandingOrders(asOf);
    const standingOrders: StandingOrderRunResult[] = [];
    for (const order of due) {
      let verdicts: Omit<StandingOrderRunResult, "standingOrderId" | "standingNo" | "title">;
      try {
        verdicts = await this.releaseDuePeriods(input.actorId, order, asOf, branch, warehouse);
      } catch (error) {
        if (error instanceof StandingOrderOverReleaseError) {
          // The cap's own verdict board — the headroom named, the
          // sweep continues (the capped order releases nothing this
          // pass; every later period would refuse identically).
          verdicts = {
            generated: [],
            skippedDuplicate: [],
            failed: [],
            refusedOverRelease: [
              {
                periodKey: periodKeyOfCycle(order.cycle as RecurringCycle, order.nextReleaseDate),
                requested: String(
                  (error.details as { requested?: string }).requested ?? "unknown",
                ),
                releasedAmount: String(
                  (error.details as { releasedAmount?: string }).releasedAmount ?? order.releasedAmount,
                ),
                remaining: String((error.details as { remaining?: string }).remaining ?? "0.0000"),
                maxCommitment: String(
                  (error.details as { maxCommitment?: string }).maxCommitment ??
                    order.maxCommitmentAmount,
                ),
                message: error.message,
              },
            ],
          };
        } else {
          throw error;
        }
      }
      // **THE REPLAY SURFACE** — an order whose catch-up found nothing
      // fresh still reports its own cursor's standing release for the
      // asOf's cycle period (the graceful SKIPPED naming the released
      // commitment — the register's cursor IS the record, never a
      // second document, never a silent empty sweep).
      if (
        verdicts.generated.length === 0 &&
        verdicts.skippedDuplicate.length === 0 &&
        verdicts.failed.length === 0 &&
        verdicts.refusedOverRelease.length === 0
      ) {
        const cycle = order.cycle as RecurringCycle;
        const standingKey = periodKeyOfCycle(cycle, asOf);
        if (order.lastReleasePeriodKey === standingKey) {
          verdicts.skippedDuplicate.push({
            periodKey: standingKey,
            orderId: null,
            reason: `the period ${standingKey} already carries its release (the register's own cursor — released ${order.releasedAmount} of ${order.maxCommitmentAmount}; the replay is the graceful skip, never a duplicate order)`,
          });
        }
      }
      standingOrders.push({
        standingOrderId: order.id,
        standingNo: order.standingNo,
        title: order.title,
        ...verdicts,
      });
    }
    const totals = {
      standingOrders: standingOrders.length,
      generated: standingOrders.reduce((sum, row) => sum + row.generated.length, 0),
      skippedDuplicate: standingOrders.reduce((sum, row) => sum + row.skippedDuplicate.length, 0),
      failed: standingOrders.reduce((sum, row) => sum + row.failed.length, 0),
      refusedOverRelease: standingOrders.reduce((sum, row) => sum + row.refusedOverRelease.length, 0),
    };
    const firstOrder = standingOrders.flatMap((row) => row.generated)[0]?.orderId;
    await this.audit.record({
      action: "sales.standing_order_sweep",
      entityType: "standing_order",
      entityId: firstOrder ?? due[0]?.id ?? generateUuidV7(),
      actorId: input.actorId ?? undefined,
      after: {
        asOf,
        standingOrdersScanned: due.length,
        generatedCount: totals.generated,
        skippedDuplicateCount: totals.skippedDuplicate,
        failedCount: totals.failed,
        refusedOverReleaseCount: totals.refusedOverRelease,
        orders: standingOrders.flatMap((row) => row.generated.map((verdict) => verdict.orderId)),
      },
    });
    return { asOf, standingOrdersScanned: due.length, standingOrders, totals };
  }
}
