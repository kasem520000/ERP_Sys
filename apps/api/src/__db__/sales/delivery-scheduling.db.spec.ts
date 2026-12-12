import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import * as salesStore from "../../modules/sales/infrastructure/sales.store";
import {
  S_ACTOR,
  S_JAN,
  S_SALES,
  TENANT_S,
  deliveries,
  setupSalesFixture,
  type SalesFixture,
} from "./fixtures";

/**
 * PHASE-060 (W-183 — T-10, dated 2026-12-12) ·
 * `delivery-scheduling.db.spec` — THE DELIVERY SCHEDULING GOLDEN SUITE
 * (D-11's law: «the scheduling fields are LOGISTICS METADATA ONLY, never
 * journal axes») against the REAL embedded PostgreSQL + the REAL
 * DeliveryNoteService — the 0204 §2 columns (migration W-174:
 * scheduled_date + window_from/window_to + the CHECK
 * ck_delivery_notes_window_shape + ix_delivery_notes_tenant_scheduled)
 * surfaced end-to-end with NO posting-behavior change:
 *
 * - S1 THE SURFACING: a note created WITH scheduledDate 2026-06-20 + the
 *   09:00→13:00 window carries them back through the service's own read;
 *   a note created WITHOUT them reads the three nulls. The DRAFT
 *   contract is the usual one (deliveryNo null — the DEL- number mints
 *   at post; status DRAFT).
 * - S2 THE WINDOW-SHAPE REFUSAL: the service passes the fields through
 *   (no service-side mirror — the zod mirror lives at the controller,
 *   and the DB suites test services), so the 0204 CHECK is the shape's
 *   last line: the reversed 14:00→09:00 window dies at the INSERT with
 *   the raw pg check-violation shape, and the create's whole tenant UoW
 *   rolls back atomically (zero residue — no orphan draft, no audit).
 * - S3 THE POSTING-UNCHANGED LAW (D-11): the SCHEDULED note posts through
 *   the REAL deliveries.post path — the DEL- number mints, the COGS
 *   journal EXISTS (journalEntryId non-null) with ZERO scheduling
 *   interference, and the fields SURVIVE the post unchanged.
 * - S4 THE LANE READ: the fulfillment-planning lane's data contract —
 *   three notes (scheduled 2026-06-20, scheduled 2026-06-21,
 *   unscheduled) list through the store carrying their fields; the lane
 *   groups the scheduled ones by date, the unscheduled one stands apart.
 *
 * THE DETERMINISM LAW (the fixture's own «delta-based, never absolute»
 * letter): the W-183 world rides DEDICATED delivery notes (the W183-*
 * note family) — never other suites' documents; the single 1-qty line the
 * post consumes draws delta-only from the shared ×200 W-1 lot.
 */

let fixture: SalesFixture;

/** The minimal G-03 delivery body (one fixture.items.a line at an explicit
 * price — the golden suite's own shape, no tax axis: DNs post COGS only). */
const deliveryBody = (note: string) => ({
  branchId: fixture.branchId,
  customerId: fixture.customerId,
  salesRepId: null,
  orderId: null,
  warehouseId: fixture.warehouseId,
  deliveryDate: S_JAN,
  currencyCode: "SAR",
  note,
  noteAr: null,
  actorId: S_SALES,
  lines: [
    {
      orderLineId: null,
      itemId: fixture.items.a,
      qty: "1",
      unitPrice: "100.000000",
      discountAmount: null,
      batchId: null,
      serialIds: null,
      description: null,
      descriptionAr: null,
      note: null,
    },
  ],
});

/** The honest rejection reader: drizzle wraps a failed statement in a
 * DrizzleQueryError whose `.cause` IS the raw pg error — walk to the root
 * so the DB CHECK's own shape (code + constraint) is what gets asserted. */
function rootCauseOf(error: unknown): unknown {
  let root: unknown = error;
  while (typeof root === "object" && root !== null && "cause" in root) {
    const next = (root as { cause?: unknown }).cause;
    if (next === undefined) break;
    root = next;
  }
  return root;
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
}, 180_000);

describe("PHASE-060 W-183 the delivery scheduling metadata (T-10 — D-11: logistics only, never journal axes)", () => {
  it("S1: THE SURFACING — the 0204 scheduling columns ride create + read back; without them the nulls; the DRAFT contract unchanged", async () => {
    // (a) WITH the scheduling metadata: the promised day 2026-06-20 + the
    // 09:00→13:00 window. The service's own read carries them back
    // exactly (the time column normalizes to second precision —
    // PostgreSQL's own time::text shape).
    const scheduled = await withTenant(TENANT_S, () =>
      deliveries.create({
        ...deliveryBody("W183 S1 scheduled"),
        scheduledDate: "2026-06-20",
        windowFrom: "09:00",
        windowTo: "13:00",
      }),
    );
    expect(scheduled.status).toBe("DRAFT");
    expect(scheduled.deliveryNo).toBeNull(); // the DEL- number mints at post
    const reread = await withTenant(TENANT_S, () => deliveries.find(scheduled.id));
    expect(reread.scheduledDate).toBe("2026-06-20");
    expect(reread.windowFrom).toBe("09:00:00");
    expect(reread.windowTo).toBe("13:00:00");

    // (b) WITHOUT them (the older-client shape — the fields absent): all
    // three read null; the document is the same ordinary DRAFT.
    const unscheduled = await withTenant(TENANT_S, () =>
      deliveries.create(deliveryBody("W183 S1 unscheduled")),
    );
    expect(unscheduled.status).toBe("DRAFT");
    expect(unscheduled.deliveryNo).toBeNull();
    expect(unscheduled.scheduledDate).toBeNull();
    expect(unscheduled.windowFrom).toBeNull();
    expect(unscheduled.windowTo).toBeNull();
  });

  it("S2: THE WINDOW-SHAPE REFUSAL — the 0204 CHECK refuses the reversed window at the INSERT; the whole create UoW rolls back (zero residue)", async () => {
    let caught: unknown;
    try {
      await withTenant(TENANT_S, () =>
        deliveries.create({
          ...deliveryBody("W183 S2 reversed window"),
          scheduledDate: "2026-06-20",
          windowFrom: "14:00",
          windowTo: "09:00",
        }),
      );
    } catch (error) {
      caught = error;
    }
    expect(caught, "the DB CHECK must refuse the reversed window").toBeTruthy();
    // The honest rejection shape: the root cause is the raw pg check
    // violation — SQLSTATE 23514 naming ck_delivery_notes_window_shape
    // (the 0204 §2 CHECK: window_to >= window_from).
    const root = rootCauseOf(caught) as { code?: string; constraint?: string; message?: string };
    expect(root.code).toBe("23514");
    expect(root.constraint).toBe("ck_delivery_notes_window_shape");
    expect(String(root.message)).toContain("ck_delivery_notes_window_shape");
    // ZERO RESIDUE (INV-018): the insert died inside the create's tenant
    // UoW, so the rollback is atomic — no orphan draft row survives.
    const residue = await withTenant(TENANT_S, () => deliveries.list({ limit: 500 }));
    expect(residue.find((row) => row.note === "W183 S2 reversed window")).toBeUndefined();
  });

  it("S3: THE POSTING-UNCHANGED LAW (D-11) — the scheduled note posts through the REAL path: the journal exists and the scheduling SURVIVES untouched", async () => {
    const scheduled = await withTenant(TENANT_S, () =>
      deliveries.create({
        ...deliveryBody("W183 S3 scheduled + posted"),
        scheduledDate: "2026-06-20",
        windowFrom: "09:00",
        windowTo: "13:00",
      }),
    );
    const result = await withTenant(TENANT_S, () => deliveries.post(scheduled.id, S_ACTOR));
    // The post itself is the ordinary G-03 act: the DEL- number mints,
    // the status flips, and the COGS journal EXISTS — the returned
    // journalEntryId is real and bound to the row.
    expect(result.deliveryNo).toMatch(/^DEL-2026-\d{6}$/);
    expect(result.delivery.status).toBe("POSTED");
    expect(result.journalEntryId, "the posted journal must exist").toBeTruthy();
    expect(result.delivery.postedJournalId).toBe(result.journalEntryId);
    // D-11's law, read back: the scheduling fields are NEVER journal
    // axes — the post neither reads nor writes them, and they SURVIVE
    // the post unchanged on the row.
    const reread = await withTenant(TENANT_S, () => deliveries.find(scheduled.id));
    expect(reread.status).toBe("POSTED");
    expect(reread.scheduledDate).toBe("2026-06-20");
    expect(reread.windowFrom).toBe("09:00:00");
    expect(reread.windowTo).toBe("13:00:00");
  });

  it("S4: THE LANE READ — the fulfillment-planning lane's data contract: the scheduled notes group by date, the unscheduled one stands apart", async () => {
    // Three lane rows: scheduled 2026-06-20 (morning window), scheduled
    // 2026-06-21 (early window), unscheduled.
    const dayOne = await withTenant(TENANT_S, () =>
      deliveries.create({
        ...deliveryBody("W183 S4 lane day one"),
        scheduledDate: "2026-06-20",
        windowFrom: "09:00",
        windowTo: "13:00",
      }),
    );
    const dayTwo = await withTenant(TENANT_S, () =>
      deliveries.create({
        ...deliveryBody("W183 S4 lane day two"),
        scheduledDate: "2026-06-21",
        windowFrom: "08:00",
        windowTo: "10:00",
      }),
    );
    const floating = await withTenant(TENANT_S, () =>
      deliveries.create(deliveryBody("W183 S4 lane unscheduled")),
    );
    // THE LANE READ: the store's list projection carries the fields —
    // the lane groups client-side over exactly this contract.
    const lane = await withTenant(TENANT_S, () =>
      salesStore.listDeliveryNotes({ status: "DRAFT", limit: 500 }),
    );
    const rows = [dayOne, dayTwo, floating].map((row) =>
      lane.find((laneRow) => laneRow.id === row.id),
    );
    expect(rows[0], "the lane must list the day-one note").toBeDefined();
    expect(rows[1], "the lane must list the day-two note").toBeDefined();
    expect(rows[2], "the lane must list the unscheduled note").toBeDefined();
    // The rows carry their scheduling fields through the list read.
    expect(rows[0]!.scheduledDate).toBe("2026-06-20");
    expect(rows[0]!.windowFrom).toBe("09:00:00");
    expect(rows[0]!.windowTo).toBe("13:00:00");
    expect(rows[1]!.scheduledDate).toBe("2026-06-21");
    expect(rows[1]!.windowFrom).toBe("08:00:00");
    expect(rows[1]!.windowTo).toBe("10:00:00");
    expect(rows[2]!.scheduledDate).toBeNull();
    // THE GROUPING (the lane's own read model): the scheduled ones by
    // date, the unscheduled one apart.
    const byDate = new Map<string, salesStore.DeliveryNoteRow[]>();
    const unscheduled: salesStore.DeliveryNoteRow[] = [];
    for (const row of rows) {
      if (row!.scheduledDate === null) {
        unscheduled.push(row!);
      } else {
        const bucket = byDate.get(row!.scheduledDate) ?? [];
        bucket.push(row!);
        byDate.set(row!.scheduledDate, bucket);
      }
    }
    expect([...byDate.keys()].sort()).toEqual(["2026-06-20", "2026-06-21"]);
    expect(byDate.get("2026-06-20")).toEqual([rows[0]]);
    expect(byDate.get("2026-06-21")).toEqual([rows[1]]);
    expect(unscheduled).toEqual([rows[2]]);
  });
});
