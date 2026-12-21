import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  S_ACTOR,
  S_SALES,
  TENANT_S,
  setupSalesFixture,
  salesOrders,
  su,
  type SalesFixture,
} from "./fixtures";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
// PHASE-068 (W-326 — T-08, CR-44): the customer standing-order engine's
// own service — the generated orders ride the REAL SalesOrderService
// from the fixtures (the STANDARD authoring path, never a forked
// creation) + the REAL numbering service (the STO- reserve).
import { StandingOrderService } from "../../modules/sales/application/standing-order-service";
import { StandingOrderStatusInvalidError } from "../../modules/sales/domain/standing-order/standing-order-errors";
import type { StandingOrderLine } from "../../modules/sales/domain/standing-order/standing-order-template";

/**
 * PHASE-068 (W-326 — T-08, CR-44) — THE CUSTOMER STANDING-ORDER ENGINE'S
 * DB SPEC (§6.6's own acceptance over real PostgreSQL 16: «standing
 * orders respect their commitment caps with over-release typed
 * rejections» + the W-326 row's «idempotent per period key»):
 *
 * - **THE FLOW** — author → activate → the single-order release run: the
 *   sales order lands THROUGH THE STANDARD AUTHORING SERVICE (the real
 *   SalesOrderService — a DRAFT with the item line verbatim; the
 *   official SOR- number mints at the standard chain's own issue,
 *   BR-029), the `released_amount` accumulator advances
 *   transactionally with the cursor + the period stamp (the register's
 *   own binding — the release ledger is NOT a second register), the
 *   catch-up sweep fires every missed period in order, the register
 *   board walks;
 * - **THE REPLAY + THE DOUBLE-FIRE (§6.6)** — the rewound cursor (the
 *   racing sibling's committed shape — the loser's view) skips
 *   gracefully naming the released commitment (NEVER a second order,
 *   zero residue) + the cursor resumes; the replayed sweep surfaces the
 *   register's own standing cursor (never the silent empty sweep — the
 *   W-324 already-generated lesson on the register's own binding);
 * - **THE CAPS + THE LADDER** — the within-cap release passes and the
 *   accumulator updates; the over-release is the TYPED rejection with
 *   the remaining headroom (zero order residue); the suspended and
 *   closed/expired orders never generate; the window expiry refuses by
 *   name.
 */

let suClient: Client;
let service: StandingOrderService;
let fx: SalesFixture;

/** The order template's durable line (the order authoring's own line
 * shape — an item line at a locked price). */
function itemLine(itemId: string, qty: string, unitPrice: string): StandingOrderLine {
  return {
    itemId,
    description: "the standing supply",
    descriptionAr: null,
    qty,
    unitPrice,
    discountAmount: null,
    taxCodeId: null,
    note: null,
  };
}

/** Author + activate one monthly standing order inside the sales
 * tenant. */
async function authorActiveOrder(
  title: string,
  input: {
    lines: readonly StandingOrderLine[];
    maxCommitmentAmount: string;
    validFrom: string;
    validTo: string;
    priceLocked?: boolean;
  },
): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const created = await service.author(S_ACTOR, {
      customerId: fx.customerId,
      title,
      titleAr: null,
      cycle: "MONTHLY",
      validFrom: input.validFrom,
      validTo: input.validTo,
      nextReleaseDate: input.validFrom,
      maxCommitmentAmount: input.maxCommitmentAmount,
      priceLocked: input.priceLocked ?? true,
      lines: input.lines,
      currencyCode: "SAR",
    });
    await service.activate(S_ACTOR, created.id);
    return created.id;
  });
}

/** The customer's sales-order count (the duplicate-invariant probe). */
async function customerOrderCount(): Promise<number> {
  const listed = await withTenant(TENANT_S, () =>
    salesOrders.list({ customerId: fx.customerId, limit: 500 }),
  );
  return listed.length;
}

beforeAll(async () => {
  fx = await setupSalesFixture();
  suClient = await su();
  const audit = new AuditService(new DrizzleAuditStore());
  service = new StandingOrderService(audit, new NumberingService(audit), salesOrders);
});

describe("PHASE-068 W-326 — the customer standing-order engine over real PostgreSQL", () => {
  it("THE FLOW — standing order → release run → the sales order through the STANDARD authoring path (the DRAFT + the SOR- at the chain's own issue) + the accumulator + the cursor + the catch-up sweep", async () => {
    const before = await customerOrderCount();
    const standingId = await authorActiveOrder("the monthly supply A", {
      lines: [itemLine(fx.items.a, "10", "100.000000")], // 1,000.0000 / period
      maxCommitmentAmount: "5000.0000",
      validFrom: "2026-01-15",
      validTo: "2026-12-31",
    });

    // THE SINGLE-ORDER RELEASE RUN — the January period.
    const january = await withTenant(TENANT_S, () =>
      service.releaseStanding(S_ACTOR, standingId, "2026-01-31"),
    );
    expect(january.generated).toHaveLength(1);
    expect(january.generated[0]!.periodKey).toBe("2026-01");
    expect(january.generated[0]!.amount).toBe("1000.0000");
    expect(january.generated[0]!.releasedAmount).toBe("1000.0000");
    expect(january.generated[0]!.remainingAfter).toBe("4000.0000");
    // A DRAFT carries no number yet — the official SOR- number mints at
    // the standard chain's own issue (BR-029).
    expect(january.generated[0]!.orderNo).toBeNull();
    const orderId = january.generated[0]!.orderId;

    // THE ORDER THROUGH THE STANDARD PATH — a real sales order: a DRAFT
    // (the normal submit/approve/issue chain is the tenant's own acts —
    // the engine monopoly untouched), the branch, the warehouse, the
    // currency, the template's line verbatim (the standard create's
    // own floors re-run), the register's own period label.
    const order = await withTenant(TENANT_S, () => salesOrders.findWithLines(orderId));
    expect(order.status).toBe("DRAFT");
    expect(order.branchId).toBe(fx.branchId);
    expect(order.warehouseId).toBe(fx.warehouseId);
    expect(order.currencyCode).toBe("SAR");
    expect(order.orderDate).toBe("2026-01-15");
    expect(order.note).toContain("Standing order STO-");
    expect(order.note).toContain("period 2026-01");
    expect(order.lines).toHaveLength(1);
    expect(order.lines[0]!.itemId).toBe(fx.items.a);
    expect(order.lines[0]!.qty).toBe("10.000000");
    expect(order.lines[0]!.unitPrice).toBe("100.000000");
    expect(order.lines[0]!.netAmount).toBe("1000.0000");

    // THE NORMAL CHAIN — the generated DRAFT rides the standing
    // lifecycle acts (submit → approve → issue: the official SOR-
    // number mints at issue — the standard numbering; the engine
    // monopoly untouched; the SoD floor intact — the release actor
    // created the order, so the approval rides a DIFFERENT user).
    await withTenant(TENANT_S, () => salesOrders.submit(orderId, S_SALES));
    await withTenant(TENANT_S, () => salesOrders.approve(orderId, S_SALES));
    const issued = await withTenant(TENANT_S, () => salesOrders.issue(orderId, S_ACTOR));
    expect(issued.status).toBe("ISSUED");
    expect(issued.orderNo).toMatch(/^SOR-/);

    // THE REGISTER'S OWN BINDING — the accumulator + the cursor + the
    // period stamp advanced transactionally in the release claim.
    const after = await withTenant(TENANT_S, () => service.find(standingId));
    expect(after.releasedAmount).toBe("1000.0000");
    expect(after.remainingCommitment).toBe("4000.0000");
    expect(after.lastReleasePeriodKey).toBe("2026-01");
    expect(after.nextReleaseDate).toBe("2026-02-15"); // the house clipped-calendar advance

    // THE TENANT SWEEP'S CATCH-UP — two missed periods fire in order,
    // each exactly once (February + March), each its own accumulator
    // advance.
    const sweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-03-20", actorId: S_ACTOR }),
    );
    expect(sweep.standingOrdersScanned).toBeGreaterThanOrEqual(1);
    const mine = sweep.standingOrders.find((row) => row.standingOrderId === standingId)!;
    expect(mine.generated.map((row) => row.periodKey)).toEqual(["2026-02", "2026-03"]);
    expect(mine.generated[0]!.releasedAmount).toBe("2000.0000");
    expect(mine.generated[1]!.releasedAmount).toBe("3000.0000");
    expect(await customerOrderCount()).toBe(before + 3);

    // THE REGISTER BOARD — the commitment-cap console walk.
    const board = await withTenant(TENANT_S, () =>
      service.board({ customerId: fx.customerId, status: "ACTIVE" }),
    );
    expect(board.find((row) => row.id === standingId)).toBeDefined();
  });

  it("THE REPLAY + THE DOUBLE-FIRE (§6.6 — the register's own cursor binding): the rewound cursor is the graceful SKIPPED naming the released commitment, never a second order; the replayed sweep surfaces the standing cursor (never the silent empty sweep)", async () => {
    const standingId = await authorActiveOrder("the monthly supply B", {
      lines: [itemLine(fx.items.b, "2.5", "100.000000")], // 250.0000 / period
      maxCommitmentAmount: "5000.0000",
      validFrom: "2026-02-01",
      validTo: "2026-12-31",
    });
    const before = await customerOrderCount();

    // The period's own release — the standing cursor + the accumulator.
    const first = await withTenant(TENANT_S, () =>
      service.releaseStanding(S_ACTOR, standingId, "2026-02-28"),
    );
    expect(first.generated).toHaveLength(1);
    const releasedAmount = first.generated[0]!.releasedAmount;
    expect(releasedAmount).toBe("250.0000");

    // THE CONCURRENT DOUBLE-FIRE'S LOSER VIEW — the cursor rewound onto
    // a period whose release stands (exactly the racing sibling's
    // committed shape mid-preview; the rewind simulates the loser's
    // earlier read): the sweep fires the replay scan — the graceful
    // skip naming the released commitment, NEVER a second order.
    await suClient.query(
      `UPDATE standing_orders SET next_release_date = '2026-02-01' WHERE id = $1`,
      [standingId],
    );

    const loserSweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    const loser = loserSweep.standingOrders.find((row) => row.standingOrderId === standingId)!;
    expect(loser.generated).toEqual([]);
    expect(loser.skippedDuplicate).toHaveLength(1);
    expect(loser.skippedDuplicate[0]!.periodKey).toBe("2026-02");
    expect(loser.skippedDuplicate[0]!.reason).toContain("never a duplicate order");
    expect(loser.skippedDuplicate[0]!.reason).toContain("250.0000 of 5000.0000");
    // ZERO residue: the customer's order count is unchanged.
    expect(await customerOrderCount()).toBe(before + 1);

    // THE SEQUENTIAL REPLAY — the cursor advanced past the released
    // period; the replayed sweep surfaces the register's own standing
    // cursor (the asOf-period arm — never the silent empty sweep, the
    // W-324 already-generated lesson on the register's binding), never
    // a second document.
    const replay = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    const replayed = replay.standingOrders.find((row) => row.standingOrderId === standingId)!;
    expect(replayed.generated).toEqual([]);
    expect(replayed.skippedDuplicate).toHaveLength(1);
    expect(replayed.skippedDuplicate[0]!.periodKey).toBe("2026-02");
    expect(await customerOrderCount()).toBe(before + 1);

    // THE CURSOR — the loser's replay advance resumed the catch-up
    // tail past the covered period.
    const after = await withTenant(TENANT_S, () => service.find(standingId));
    expect(after.nextReleaseDate).toBe("2026-03-01");
    expect(after.releasedAmount).toBe("250.0000"); // the accumulator untouched by the replay
  });

  it("THE CAPS + THE LADDER — the within-cap release passes + the accumulator updates; the over-release the TYPED rejection with the headroom (zero residue); the suspended/closed/expired order never generates", async () => {
    const before = await customerOrderCount();
    const standingId = await authorActiveOrder("the capped supply C", {
      lines: [itemLine(fx.items.a, "10", "100.000000")], // 1,000.0000 / period
      maxCommitmentAmount: "1500.0000",
      validFrom: "2026-01-15",
      validTo: "2026-12-31",
    });

    // THE WITHIN-CAP RELEASE — the first period passes; the accumulator
    // updates with the remaining headroom.
    const first = await withTenant(TENANT_S, () =>
      service.releaseStanding(S_ACTOR, standingId, "2026-01-31"),
    );
    expect(first.generated).toHaveLength(1);
    expect(first.generated[0]!.releasedAmount).toBe("1000.0000");
    expect(first.generated[0]!.remainingAfter).toBe("500.0000");

    // THE OVER-RELEASE — the second period's order (1,000) exceeds the
    // remaining headroom (500): the TYPED rejection naming the
    // arithmetic + the headroom (the blanket mirror's own shape), the
    // cap NEVER silently truncating the order.
    await expect(
      withTenant(TENANT_S, () => service.releaseStanding(S_ACTOR, standingId, "2026-02-28")),
    ).rejects.toMatchObject({
      code: "STANDING_ORDER_OVER_RELEASE",
      details: { requested: "1000.0000", remaining: "500.0000", maxCommitment: "1500.0000" },
    });
    // ZERO residue — nothing was drafted for the refused period.
    expect(await customerOrderCount()).toBe(before + 1);

    // THE SWEEP'S REFUSAL BOARD — the capped order surfaces its
    // over-release refusal with the headroom (never aborting the other
    // orders' releases).
    const sweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    const capped = sweep.standingOrders.find((row) => row.standingOrderId === standingId)!;
    expect(capped.generated).toEqual([]);
    expect(capped.refusedOverRelease).toHaveLength(1);
    expect(capped.refusedOverRelease[0]!.periodKey).toBe("2026-02");
    expect(capped.refusedOverRelease[0]!.remaining).toBe("500.0000");
    expect(capped.refusedOverRelease[0]!.message).toContain("remaining 500.0000");

    // THE SUSPENDED ORDER NEVER GENERATES — pause gates the sweep's scan
    // plane (the paused order is not listed); resume re-enters it (and
    // the still-capped period refuses again, honestly).
    await withTenant(TENANT_S, () => service.pause(S_ACTOR, standingId));
    const pausedSweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    expect(pausedSweep.standingOrders.find((row) => row.standingOrderId === standingId)).toBeUndefined();
    // The typed status refusal (the ladder guard).
    await expect(
      withTenant(TENANT_S, () => service.releaseStanding(S_ACTOR, standingId, "2026-02-28")),
    ).rejects.toThrow(StandingOrderStatusInvalidError);

    // THE CLOSED TERMINAL — the blanket close mirror (an UPDATE, never
    // a delete; the released commitment stands).
    await withTenant(TENANT_S, () => service.resume(S_ACTOR, standingId));
    await withTenant(TENANT_S, () => service.close(S_ACTOR, standingId));
    const closedSweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-03-20", actorId: S_ACTOR }),
    );
    expect(closedSweep.standingOrders.find((row) => row.standingOrderId === standingId)).toBeUndefined();
    const closed = await withTenant(TENANT_S, () => service.find(standingId));
    expect(closed.status).toBe("CLOSED");
    expect(closed.releasedAmount).toBe("1000.0000"); // the terminal never erases the commitment
    expect(closed.remainingCommitment).toBe("500.0000");

    // THE WINDOW EXPIRY — an order whose cursor sits past its validity
    // window never releases again (the blanket expiry mirror, by name).
    const expiredId = await authorActiveOrder("the short-window supply D", {
      lines: [itemLine(fx.items.b, "1", "100.000000")],
      maxCommitmentAmount: "5000.0000",
      validFrom: "2026-01-15",
      validTo: "2026-01-31",
    });
    const onlyPeriod = await withTenant(TENANT_S, () =>
      service.releaseStanding(S_ACTOR, expiredId, "2026-01-31"),
    );
    expect(onlyPeriod.generated).toHaveLength(1);
    await expect(
      withTenant(TENANT_S, () => service.releaseStanding(S_ACTOR, expiredId, "2026-03-20")),
    ).rejects.toMatchObject({ code: "STANDING_ORDER_WINDOW_EXPIRED" });
    // The expired window's cursor sits beyond valid_to — the sweep's
    // scan never lists it.
    const expiredSweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-03-20", actorId: S_ACTOR }),
    );
    expect(expiredSweep.standingOrders.find((row) => row.standingOrderId === expiredId)).toBeUndefined();

    // The honest not-found (A7 parity) + the standing number's shape.
    const anyRow = await withTenant(TENANT_S, () => service.find(standingId));
    expect(anyRow.standingNo).toMatch(/^STO-/);
    await expect(withTenant(TENANT_S, () => service.find("68000000-0000-4000-8000-00000000dead"))).rejects.toMatchObject(
      { code: "STANDING_ORDER_NOT_FOUND" },
    );
  });
});
