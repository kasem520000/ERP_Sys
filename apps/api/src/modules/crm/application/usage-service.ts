import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import {
  SubscriptionInputInvalidError,
  UsageEventNotFoundError,
} from "../domain/subscription-depth/subscription-errors";
import { ContractNotFoundError, ContractStateError } from "../domain/crm-errors";
import * as crmStore from "../infrastructure/crm.store";
import * as store from "../infrastructure/subscription-usage.store";
import type { UsageEventRow } from "../infrastructure/subscription-usage.store";

/**
 * PHASE-068 (W-327 — T-09, CR-44) · **THE METERED-USAGE ENGINE (D-07 —
 * THE METERED RATING FLOOR, BR-120)** over the W-319 0269 §1 register
 * `subscription_usage_events` — the service-contract cluster EXTENDED,
 * never re-implemented (the fences §8 law):
 *
 * - **THE INGESTION ACT** — usage events land UNRATED (the metered
 *   service + the quantity/unit pair; the event carries NO price — the
 *   register's own shape: an event can never self-rate);
 * - **THE UNRATED QUEUE BOARD** — the register walk with the honest
 *   per-event reason (a priced PLANNED plan line covering the event ⇒
 *   awaiting that period's billing run · an unpriced covering line
 *   [the HOURLY amount-NULL shape] ⇒ never rates, never a guess · no
 *   covering line ⇒ author the plan line first · an already-INVOICED
 *   covering line ⇒ late usage never re-rates a posted period);
 * - **THE RATING ACT (bound to the scheduled invoice's billing run —
 *   the plan's own letter)** — the run's due PLANNED schedule entry IS
 *   the priced plan line (its `amount` the unit price): the period's
 *   UNRATED events for the same fee item rate INTO the scheduled
 *   invoice as ONE metered line — qty = Σ quantity, unitPrice = the
 *   plan line's price, the net through the STANDARD invoice create's
 *   own 4dp HALF_UP arithmetic (the house precision law) — then each
 *   event stamps RATED + the rated-line link + rated_at (the guarded
 *   append-only terminal: once rated, never re-rated, D-03) with an
 *   AUDIT EVENT on every rating act. Usage without a priced line
 *   NEVER rates — it QUEUES, surfaced with its reason.
 */

const QTY_RE = /^\d+(\.\d{1,6})?$/;
const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

/** One metered line the billing run appends to a due entry's invoice. */
export interface MeteredUsageLine {
  readonly feeItemId: string;
  readonly qty: string;
  readonly unitPrice: string;
  readonly description: string;
  readonly descriptionAr: string | null;
}

/** The rating fold's answer for one due entry: the line spec + the
 * events it would rate (the run appends the line, drafts the invoice
 * through the STANDARD path, then completes the stamp). */
export interface UsageRatingPlan {
  readonly line: MeteredUsageLine;
  readonly events: readonly UsageEventRow[];
  readonly unitPrice: string;
}

/** The queue reason vocabulary (the board's honest taxonomy). */
export type UsageQueueCode =
  | "AWAITING_BILLING_RUN"
  | "UNPRICED_PLAN_LINE"
  | "NO_PLAN_LINE"
  | "PLAN_LINE_INVOICED"
  | "CONTRACT_NOT_BILLING";

export interface UsageQueueReason {
  readonly code: UsageQueueCode;
  readonly message: string;
}

/** One board row — the register row + its queue reason (UNRATED only). */
export interface UsageEventBoardRow {
  readonly event: UsageEventRow;
  readonly queueReason: UsageQueueReason | null;
}

/** The rated fold's completion context (the run's verdict board). */
export interface UsageRatedVerdict {
  readonly contractId: string;
  readonly invoiceId: string;
  readonly invoiceLineId: string;
  readonly periodKey: string | null;
  readonly eventsRated: number;
  readonly quantity: string;
  readonly unitPrice: string;
  readonly lineNet: string;
}

/** The UTC calendar date of an event's occurred_at timestamp. */
function occurredDate(occurredAt: string): string {
  return occurredAt.slice(0, 10);
}

@Injectable()
export class UsageService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- the ingestion act -------------------------------------------------------

  /** **THE INGESTION ACT** — an UNRATED metered-usage event lands
   * (contract + the metered fee item + the event timestamp + the
   * quantity/unit pair; no price ever rides the event). */
  async ingest(
    actorId: string | null,
    input: {
      contractId: string;
      feeItemId: string;
      occurredAt: string;
      quantity: string;
      unit: string;
    },
  ): Promise<UsageEventRow> {
    const contract = await crmStore.findContractById(input.contractId);
    if (contract === undefined) throw new ContractNotFoundError(input.contractId);
    if (contract.status !== "DRAFT" && contract.status !== "ACTIVE") {
      throw new ContractStateError(
        `contract ${input.contractId} is ${contract.status} — usage events attach to DRAFT/ACTIVE contracts only (a closed subscription never meters)`,
        { contractId: input.contractId, status: contract.status },
      );
    }
    const feeItem = await store.findUsageFeeItem(input.feeItemId);
    if (feeItem === undefined) {
      throw new SubscriptionInputInvalidError(
        `the fee item ${input.feeItemId} does not exist in this tenant — metered usage attaches to a real fee item`,
        { feeItemId: input.feeItemId },
      );
    }
    if (typeof input.occurredAt !== "string" || !TIMESTAMP_RE.test(input.occurredAt)) {
      throw new SubscriptionInputInvalidError(
        `occurredAt must be an ISO timestamp (YYYY-MM-DDTHH:mm:ss.sssZ): ${String(input.occurredAt)}`,
      );
    }
    const quantity = input.quantity?.trim() ?? "";
    if (!QTY_RE.test(quantity) || new Decimal(quantity).lessThanOrEqualTo(0)) {
      throw new SubscriptionInputInvalidError(
        `the quantity must be a positive decimal (≤ 6dp): ${String(input.quantity)}`,
      );
    }
    const unit = input.unit?.trim() ?? "";
    if (unit.length < 1 || unit.length > 20) {
      throw new SubscriptionInputInvalidError("the unit is required (1..20 characters)");
    }
    const normalizedQuantity = new Decimal(quantity).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6);

    const event = await store.insertUsageEvent({
      actorId,
      contractId: contract.id,
      feeItemId: feeItem.id,
      occurredAt: input.occurredAt,
      quantity: normalizedQuantity,
      unit,
    });
    await this.audit.record({
      action: "sales.usage_event_ingested",
      entityType: "subscription_usage_event",
      entityId: event.id,
      actorId: actorId ?? undefined,
      after: {
        contractId: contract.id,
        feeItemId: feeItem.id,
        occurredAt: event.occurredAt,
        quantity: event.quantity,
        unit: event.unit,
        ratedStatus: event.ratedStatus,
      },
    });
    return event;
  }

  // -- the register board -------------------------------------------------------

  /** **THE REGISTER BOARD + THE UNRATED QUEUE** — the console walk (the
   * contract + rated-status filters); every UNRATED row carries its
   * honest queue reason (never a guessed rate — D-07/BR-120). */
  async board(filter: {
    contractId?: string;
    ratedStatus?: string;
    limit: number;
  }): Promise<UsageEventBoardRow[]> {
    const rows = await store.listUsageEvents({
      ...(filter.contractId === undefined ? {} : { contractId: filter.contractId }),
      ...(filter.ratedStatus === undefined ? {} : { ratedStatus: filter.ratedStatus }),
      limit: filter.limit,
    });
    const grids = new Map<string, crmStore.ScheduleEntryRow[]>();
    const contracts = new Map<string, crmStore.ContractRow>();
    const board: UsageEventBoardRow[] = [];
    for (const event of rows) {
      let grid = grids.get(event.contractId);
      if (grid === undefined) {
        grid = await crmStore.listScheduleByContract(event.contractId);
        grids.set(event.contractId, grid);
      }
      let contract = contracts.get(event.contractId);
      if (contract === undefined) {
        contract = (await crmStore.findContractById(event.contractId))!;
        contracts.set(event.contractId, contract);
      }
      board.push({
        event,
        queueReason: event.ratedStatus === "UNRATED" ? usageQueueReason(event, grid, contract) : null,
      });
    }
    return board;
  }

  /** The event read — the register row + its queue reason (UNRATED only). */
  async find(id: string): Promise<UsageEventBoardRow> {
    const event = await store.findUsageEventById(id);
    if (event === undefined) throw new UsageEventNotFoundError(id);
    if (event.ratedStatus !== "UNRATED") return { event, queueReason: null };
    const [grid, contract] = await Promise.all([
      crmStore.listScheduleByContract(event.contractId),
      crmStore.findContractById(event.contractId),
    ]);
    return { event, queueReason: usageQueueReason(event, grid, contract ?? undefined) };
  }

  // -- the rating fold (the billing run's own extension) ------------------------

  /**
   * **THE RATING PLAN for one due schedule entry** — the entry IS the
   * priced plan line when its `amount` is NOT NULL: the contract's
   * UNRATED events for the SAME fee item whose occurrence date falls
   * in the entry's period window rate together as ONE metered line
   * (qty = Σ quantity at 6dp, unitPrice = the plan line's price, the
   * net through the standard invoice arithmetic — quantity × price at
   * 4dp HALF_UP, the house precision law). An UNPRICED entry (amount
   * NULL — the HOURLY arrears shape) never rates: its events queue
   * (never a guessed rate — D-07/BR-120).
   */
  async planRatingForEntry(
    contract: crmStore.ContractRow,
    entry: crmStore.ScheduleEntryRow,
  ): Promise<UsageRatingPlan | undefined> {
    if (entry.amount === null) return undefined; // unpriced plan line — never a guess
    const events = await store.listUnratedEventsForPlanLine({
      contractId: contract.id,
      feeItemId: entry.feeItemId,
      fromDate: entry.periodStart ?? entry.billDate,
      toDate: entry.periodEnd ?? entry.billDate,
    });
    if (events.length === 0) return undefined;
    let qty = new Decimal(0);
    for (const event of events) {
      qty = qty.plus(new Decimal(event.quantity));
    }
    const unit = events[0]!.unit;
    const periodLabel = entry.periodKey ?? entry.milestoneLabel ?? entry.billDate;
    return {
      line: {
        feeItemId: entry.feeItemId,
        qty: qty.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6),
        unitPrice: entry.amount,
        description: `Metered usage — ${contract.title} (${periodLabel}, ${unit})`,
        descriptionAr: null,
      },
      events,
      unitPrice: entry.amount,
    };
  }

  /**
   * **THE RATED STAMP + THE AUDIT EVENTS** — after the invoice drafted
   * through the standard path: each event's rating is an act with its
   * own audit row; the stamp is the guarded append-only terminal (a
   * raced or replayed stamp matches NOTHING — once rated, never
   * re-rated, D-03).
   */
  async completeRating(
    actorId: string | null,
    plan: UsageRatingPlan,
    context: {
      contractId: string;
      invoiceId: string;
      invoiceLineId: string;
      invoiceLineNet: string;
      periodKey: string | null;
    },
  ): Promise<UsageRatedVerdict> {
    const stamped = await store.markUsageEventsRated({
      eventIds: plan.events.map((event) => event.id),
      ratedInvoiceLineId: context.invoiceLineId,
    });
    for (const event of plan.events) {
      if (!stamped.includes(event.id)) continue;
      await this.audit.record({
        action: "sales.usage_event_rated",
        entityType: "subscription_usage_event",
        entityId: event.id,
        actorId: actorId ?? undefined,
        after: {
          contractId: context.contractId,
          invoiceId: context.invoiceId,
          invoiceLineId: context.invoiceLineId,
          periodKey: context.periodKey,
          quantity: event.quantity,
          unitPrice: plan.unitPrice,
          lineNet: context.invoiceLineNet,
        },
      });
    }
    return {
      contractId: context.contractId,
      invoiceId: context.invoiceId,
      invoiceLineId: context.invoiceLineId,
      periodKey: context.periodKey,
      eventsRated: stamped.length,
      quantity: plan.line.qty,
      unitPrice: plan.unitPrice,
      lineNet: context.invoiceLineNet,
    };
  }

  /**
   * **THE QUEUE FOLD** — the contract's remaining UNRATED events with
   * their honest reasons (the billing run's verdict board: what rated,
   * what queues and why).
   */
  async queueForContract(contractId: string): Promise<UsageEventBoardRow[]> {
    const rows = await store.listUsageEvents({ contractId, ratedStatus: "UNRATED", limit: 500 });
    if (rows.length === 0) return [];
    const [grid, contract] = await Promise.all([
      crmStore.listScheduleByContract(contractId),
      crmStore.findContractById(contractId),
    ]);
    return rows.map((event) => ({
      event,
      queueReason: usageQueueReason(event, grid, contract ?? undefined),
    }));
  }
}

/**
 * The queue reason for one UNRATED event (the board's honest
 * taxonomy — the plan-line probe over the contract's billing grid).
 */
export function usageQueueReason(
  event: UsageEventRow,
  grid: readonly crmStore.ScheduleEntryRow[],
  contract: crmStore.ContractRow | undefined,
): UsageQueueReason {
  if (contract !== undefined && contract.status !== "ACTIVE") {
    return {
      code: "CONTRACT_NOT_BILLING",
      message: `the contract is ${contract.status} — the billing run scans ACTIVE contracts only (the event rates once the subscription activates and the period's run fires)`,
    };
  }
  const date = occurredDate(event.occurredAt);
  const covering = grid.filter(
    (row) =>
      row.feeItemId === event.feeItemId &&
      (row.periodStart ?? row.billDate) <= date &&
      date <= (row.periodEnd ?? row.billDate),
  );
  if (covering.length === 0) {
    return {
      code: "NO_PLAN_LINE",
      message: `no plan line covers fee item ${event.feeItemId} on ${date} — metered usage rates only against a priced plan line (D-07/BR-120); author the plan line first`,
    };
  }
  if (covering.some((row) => row.status === "PLANNED" && row.amount !== null)) {
    const due = covering.find((row) => row.status === "PLANNED" && row.amount !== null)!;
    return {
      code: "AWAITING_BILLING_RUN",
      message: `a priced plan line covers ${date} (bill date ${due.billDate}) — the event rates at that period's scheduled billing run`,
    };
  }
  if (covering.some((row) => row.status === "PLANNED" && row.amount === null)) {
    return {
      code: "UNPRICED_PLAN_LINE",
      message:
        "the covering plan line is UNPRICED (amount NULL — the HOURLY arrears shape) — metered usage never rates against an unpriced line, never a guess (D-07/BR-120)",
    };
  }
  return {
    code: "PLAN_LINE_INVOICED",
    message: `the covering plan line for ${date} is already INVOICED — late usage never re-rates a posted period (corrections are credit movements, never edits)`,
  };
}
