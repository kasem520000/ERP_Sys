import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { PurchaseOrderService } from "../../modules/purchasing/api/purchasing";
import { DropShipService } from "../../modules/sales/application/drop-ship-service";
import {
  DropShipInvalidError,
  DropShipNotFoundError,
  DropShipStateError,
} from "../../modules/sales/domain/sales-errors";
import type { DropShipLinkRow } from "../../modules/sales/infrastructure/drop-ship.store";
import {
  S_ACTOR,
  S_SALES,
  TENANT_S,
  salesOrders,
  salesInvoices,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "./fixtures";

/**
 * PHASE-060 (W-184 — T-11, dated 2026-12-12) ·
 * `drop-ship.db.spec` — THE FULL-CHAIN GOLDEN SUITE (golden G-76 — D-12's
 * own law: «the COGS journal's timestamp = the ship-confirm event, never
 * the order, never the billing — proven on the full-chain fixture with
 * the audit trail's three timestamps distinct»), against the REAL
 * embedded PostgreSQL + the REAL services end to end — the order through
 * the REAL SalesOrderService (the fulfillment_mode axis surfacing), the
 * supplier PO through the REAL PurchaseOrderService (the EXISTING plane —
 * DRAFT → submit → approve → issue), the G-76 journal through the REAL
 * PostingService, and the customer billing through the REAL
 * SalesInvoiceService (create → submit → approve → post):
 *
 * - C1 THE CHAIN: the link's creation act IS the supplier PO — the link
 *   lands PO_CREATED with its PO pair (the PO DRAFT through the REAL
 *   purchasing plane, ONE line at the REQUIRED supplier cost, the order's
 *   branch + currency); the REFUSAL arms: a link on the STANDARD-flagged
 *   line, a qty beyond the line's, a duplicate link, an unknown line.
 * - S1 THE SHIP-CONFIRM (G-76): before ISSUED the refusal (the tenant
 *   runs their own purchasing workflow); after submit → approve → issue:
 *   the confirm at 2026-06-20 posts the journal **DR COGS (5100) · CR
 *   DROP_SHIP_TRANSIT (2196) at round₄(qty × the PO line cost) EXACTLY**
 *   (the two legs + the balance verified on the real ledger rows), with
 *   **entry_date = 2026-06-20 EXACTLY** — THE THREE TIMESTAMPS DISTINCT:
 *   the order date (2026-06-10) < the confirm (2026-06-20) < the billing
 *   (2026-06-25, asserted at B1); the status SHIPPED + both marks; the
 *   second ship-confirm refuses (the idempotence law).
 * - S2 THE FAIL-CLOSED TRANSIT LAW: the 2196 purpose un-mapped (the
 *   W-179 S2 model) → the confirm refuses PURPOSE_NOT_MAPPED with ZERO
 *   residue (no marks, no journal rows for the link); the re-mapped
 *   recovery confirms and posts.
 * - B1 THE BILLING: the CASH invoice created + POSTED through the REAL
 *   invoice service (2026-06-25) → bindBilling → BILLED with the invoice
 *   line id; the wrong-item refusal (a POSTED invoice on the other item)
 *   + the wrong-invoice refusal (an unposted draft's line); the
 *   CANCELLED law: the cancel refuses on the shipped history (and the
 *   legal cancel on a pre-ship link flips CANCELLED).
 *
 * THE DETERMINISM LAW (the dedicated-world letter): the W-184 world
 * rides DEDICATED documents (the DS-W184-* order family + their own
 * supplier + invoices) — never other suites' documents; the ledger
 * reads are entry-id-scoped (never tenant-wide balances).
 */

let fixture: SalesFixture;
let dropShip: DropShipService;
let purchaseOrders: PurchaseOrderService;
let suClient: Client;
let supplierId = "";
let transitAccountId = "";

// The W-184 world (all documents through the REAL services — the uuid7
// ids the services mint are the world's own).
let order1Id = ""; // order dated 2026-06-10: line 1 DROP_SHIP (item A ×12) + line 2 STANDARD (item A ×6)
let order1DropLineId = "";
let order1StdLineId = "";
let link1Id = ""; // the G-76 main chain (item A ×10 @ the supplier cost 55)
let po1Id = "";

let order2Id = ""; // order dated 2026-06-15: two DROP_SHIP lines (the S2 fail-closed chain + the legal-cancel chain)
let order2S2LineId = "";
let order2CancelLineId = "";
let linkS2Id = "";
let linkCancelId = "";

let billingInvoiceId = "";
let billingInvoiceLineId = "";

const SUPPLIER_COST = "55.000000";
/** round₄(10 × 55.000000) — the G-76 journal's EXACT amount. */
const G76_AMOUNT = "550.0000";
/** round₄(4 × 55.000000) — the S2 chain's confirm amount. */
const S2_AMOUNT = "220.0000";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const numbering = new NumberingService(audit);

async function shipConfirmOk(id: string, confirmDate: string): Promise<DropShipLinkRow> {
  return withTenant(TENANT_S, () => dropShip.shipConfirm({ id, confirmDate, actorId: S_ACTOR }));
}

/** The journal's legs on the REAL ledger rows (entry-id-scoped). */
async function journalLegs(
  entryId: string,
): Promise<{ code: string; direction: string; amount: string; baseAmount: string }[]> {
  const result = await suClient.query<{
    code: string;
    direction: string;
    amount: string;
    baseAmount: string;
  }>(
    `SELECT a.code, l.direction, l.amount::text AS amount, l.base_amount::text AS "baseAmount"
     FROM journal_lines l JOIN accounts a ON a.id = l.account_id
     WHERE l.journal_entry_id = $1 ORDER BY l.line_no`,
    [entryId],
  );
  return result.rows;
}

/** The journal rows minted for one drop-ship link (the zero-residue probe). */
async function linkJournalCount(linkId: string): Promise<string> {
  const result = await suClient.query<{ n: string }>(
    `SELECT count(*)::text AS n
     FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id
     WHERE e.tenant_id = $1 AND e.source_type = 'drop_ship' AND e.source_id = $2`,
    [TENANT_S, linkId],
  );
  return result.rows[0]!.n;
}

/** A REAL cash invoice body (one item line — the billing fixture's shape). */
const cashInvoiceBody = (note: string, itemId: string, qty: string, unitPrice: string) => ({
  branchId: fixture.branchId,
  customerId: fixture.customerId,
  salesRepId: null,
  kind: "CASH" as const,
  invoiceDate: "2026-06-25",
  dueDate: null,
  currencyCode: "SAR",
  exchangeRate: null,
  orderId: null,
  deliveryId: null,
  warehouseId: null,
  cashAccountId: fixture.cashAccountId,
  note,
  noteAr: null,
  actorId: S_SALES,
  lines: [
    {
      itemId,
      accountId: null,
      deliveryLineId: null,
      description: "drop-ship billing line",
      descriptionAr: null,
      qty,
      unitPrice,
      discountAmount: null,
      taxCodeId: fixture.taxCodeIds.notSubject,
      batchId: null,
      serialIds: null,
      note: null,
    },
  ],
});

beforeAll(async () => {
  fixture = await setupSalesFixture();
  suClient = await su();
  purchaseOrders = new PurchaseOrderService(audit, numbering);
  dropShip = new DropShipService(audit, posting, purchaseOrders);

  await withTenant(TENANT_S, async () => {
    // PHASE-060 (migration 0210 template marker): the G-76 journal's
    // credit leg — 2196 DROP_SHIP_TRANSIT (provisionCoaTemplate normally
    // maps it from the marker; the explicit mapOnce is the idempotent
    // belt-and-braces, the W-179 rebate-fixture precedent).
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const { insertAccountPurpose } = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const mapOnce = async (purposeKey: string, code: string): Promise<string> => {
      const existing = await accounting.findActivePurpose(purposeKey);
      if (existing !== undefined) return existing.accountId;
      const account = await accounting.findAccountByCode(code);
      if (account === undefined) throw new Error(`W184 fixture account ${code} missing (migration 0210?)`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    transitAccountId = await mapOnce("DROP_SHIP_TRANSIT", "2196");
    // The COGS leg rides the standing fixture mapping (5100, mapped by
    // setupSalesFixture); the assert-side account id for the legs probe.
    const cogs = await accounting.findActivePurpose("COGS");
    if (cogs === undefined) throw new Error("W184 fixture: the COGS purpose must be mapped (5100)");
  });

  // The dedicated supplier (the partners store — the REAL insert path).
  await withTenant(TENANT_S, async () => {
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const existing = await partnersStore.findPartnerByCode("S-DROP-SUPP");
    if (existing === undefined) {
      const created = await partnersStore.insertPartner({
        kind: "SUPPLIER",
        code: "S-DROP-SUPP",
        name: "Drop-ship Supplier",
        nameAr: "مورد الشحن المباشر",
        taxNumber: null,
        creditLimit: null,
        creditTermsId: null,
        priceListId: null,
      });
      supplierId = created.id;
    } else {
      supplierId = existing.id;
    }
  });

  // The W-184 world — the orders through the REAL SalesOrderService:
  // order 1 (2026-06-10): line 1 DROP_SHIP (item A ×12 — the G-76 main
  // chain binds 10 of them) + line 2 STANDARD (the C1 refusal arm);
  // order 2 (2026-06-15): line 1 DROP_SHIP (the S2 fail-closed chain,
  // item A ×4) + line 2 DROP_SHIP (the legal-cancel chain, item A ×3).
  const order1 = await withTenant(TENANT_S, () =>
    salesOrders.create({
      branchId: fixture.branchId,
      customerId: fixture.customerId,
      salesRepId: null,
      warehouseId: fixture.warehouseId,
      quotationId: null,
      orderDate: "2026-06-10",
      expectedDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      note: "DS-W184 order 1 (the G-76 main chain)",
      noteAr: null,
      actorId: S_SALES,
      reserve: false,
      lines: [
        {
          itemId: fixture.items.a,
          qty: "12",
          unitPrice: "100.000000",
          discountAmount: null,
          taxCodeId: null,
          description: null,
          descriptionAr: null,
          note: null,
          fulfillmentMode: "DROP_SHIP",
        },
        {
          itemId: fixture.items.a,
          qty: "6",
          unitPrice: "100.000000",
          discountAmount: null,
          taxCodeId: null,
          description: null,
          descriptionAr: null,
          note: null,
          // no fulfillmentMode — the STANDARD default (the historical
          // lines' own standing, the 0210 axis surfacing).
        },
      ],
    }),
  );
  order1Id = order1.id;
  const order1Lines = await withTenant(TENANT_S, () => salesOrders.findWithLines(order1Id));
  expect(order1Lines.lines[0]!.fulfillmentMode).toBe("DROP_SHIP");
  expect(order1Lines.lines[1]!.fulfillmentMode).toBe("STANDARD");
  order1DropLineId = order1Lines.lines[0]!.id;
  order1StdLineId = order1Lines.lines[1]!.id;

  const order2 = await withTenant(TENANT_S, () =>
    salesOrders.create({
      branchId: fixture.branchId,
      customerId: fixture.customerId,
      salesRepId: null,
      warehouseId: fixture.warehouseId,
      quotationId: null,
      orderDate: "2026-06-15",
      expectedDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      note: "DS-W184 order 2 (the S2 fail-closed chain + the legal cancel)",
      noteAr: null,
      actorId: S_SALES,
      reserve: false,
      lines: [
        {
          itemId: fixture.items.a,
          qty: "4",
          unitPrice: "100.000000",
          discountAmount: null,
          taxCodeId: null,
          description: null,
          descriptionAr: null,
          note: null,
          fulfillmentMode: "DROP_SHIP",
        },
        {
          itemId: fixture.items.a,
          qty: "3",
          unitPrice: "100.000000",
          discountAmount: null,
          taxCodeId: null,
          description: null,
          descriptionAr: null,
          note: null,
          fulfillmentMode: "DROP_SHIP",
        },
      ],
    }),
  );
  order2Id = order2.id;
  const order2Lines = await withTenant(TENANT_S, () => salesOrders.findWithLines(order2Id));
  order2S2LineId = order2Lines.lines[0]!.id;
  order2CancelLineId = order2Lines.lines[1]!.id;
}, 180_000);

describe("PHASE-060 W-184 the drop-ship chain (T-11 — golden G-76)", () => {
  it("C1: THE CHAIN — the link's creation act IS the supplier PO (PO_CREATED + the pair); the refusal arms", async () => {
    // The legal create: qty 10 ≤ the line's 12; the PO mints DRAFT
    // through the REAL purchasing plane with ONE line at the REQUIRED
    // supplier cost.
    const link = await withTenant(TENANT_S, () =>
      dropShip.create({
        orderLineId: order1DropLineId,
        supplierId,
        qty: "10",
        supplierUnitCost: SUPPLIER_COST,
        expectedDate: "2026-06-18",
        note: "DS-W184 main chain",
        noteAr: null,
        actorId: S_SALES,
      }),
    );
    link1Id = link.id;
    expect(link.status).toBe("PO_CREATED");
    expect(link.purchaseOrderId).not.toBeNull();
    expect(link.poLineId).not.toBeNull();
    expect(link.orderId).toBe(order1Id);
    expect(link.quantity).toBe("10.0000");
    expect(link.shipConfirmedAt).toBeNull();
    expect(link.cogsJournalId).toBeNull();
    expect(link.invoiceLineId).toBeNull();

    // The PO through the REAL plane: DRAFT, the order's branch, the
    // supplier, ONE line at the required cost (the price source MANUAL).
    po1Id = link.purchaseOrderId!;
    const po = await withTenant(TENANT_S, () => purchaseOrders.findWithLines(po1Id));
    expect(po.status).toBe("DRAFT");
    expect(po.branchId).toBe(fixture.branchId);
    expect(po.supplierId).toBe(supplierId);
    expect(po.currencyCode).toBe("SAR");
    expect(po.lines).toHaveLength(1);
    expect(po.lines[0]!.itemId).toBe(fixture.items.a);
    expect(po.lines[0]!.qty).toBe("10.000000");
    expect(po.lines[0]!.unitPrice).toBe(SUPPLIER_COST);
    expect(po.lines[0]!.id).toBe(link.poLineId);
    expect(po.totalNet).toBe(G76_AMOUNT);

    // THE STANDARD-LINE REFUSAL: a link binds ONLY a DROP_SHIP line.
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.create({
          orderLineId: order1StdLineId,
          supplierId,
          qty: "6",
          supplierUnitCost: SUPPLIER_COST,
          actorId: S_SALES,
        }),
      ),
    ).rejects.toBeInstanceOf(DropShipInvalidError);

    // The qty floor: beyond the line's qty refuses.
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.create({
          orderLineId: order1DropLineId,
          supplierId,
          qty: "13",
          supplierUnitCost: SUPPLIER_COST,
          actorId: S_SALES,
        }),
      ),
    ).rejects.toBeInstanceOf(DropShipInvalidError);

    // The one-link-per-order-line law (the 0204 UNIQUE — the clear 422).
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.create({
          orderLineId: order1DropLineId,
          supplierId,
          qty: "2",
          supplierUnitCost: SUPPLIER_COST,
          actorId: S_SALES,
        }),
      ),
    ).rejects.toBeInstanceOf(DropShipInvalidError);

    // The A7 arms: an unknown line + the zero-qty floor.
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.create({
          orderLineId: "00000000-0000-4000-8000-00000000dead",
          supplierId,
          qty: "1",
          supplierUnitCost: SUPPLIER_COST,
          actorId: S_SALES,
        }),
      ),
    ).rejects.toBeInstanceOf(DropShipInvalidError);
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.create({
          orderLineId: order2CancelLineId,
          supplierId,
          qty: "0",
          supplierUnitCost: SUPPLIER_COST,
          actorId: S_SALES,
        }),
      ),
    ).rejects.toBeInstanceOf(DropShipInvalidError);

    // The list + the read (the console's own probes).
    const listed = await withTenant(TENANT_S, () => dropShip.list({ orderId: order1Id, limit: 10 }));
    expect(listed.map((row) => row.id)).toEqual([link1Id]);
    await expect(withTenant(TENANT_S, () => dropShip.find(link1Id))).resolves.toMatchObject({
      status: "PO_CREATED",
    });
    await expect(
      withTenant(TENANT_S, () => dropShip.find("00000000-0000-4000-8000-00000000dead")),
    ).rejects.toBeInstanceOf(DropShipNotFoundError);
  });

  it("S1a: the ship-confirm BEFORE ISSUED refuses (the tenant runs their own purchasing workflow) — zero residue", async () => {
    await expect(shipConfirmOk(link1Id, "2026-06-20")).rejects.toBeInstanceOf(DropShipStateError);
    const held = await withTenant(TENANT_S, () => dropShip.find(link1Id));
    expect(held.status).toBe("PO_CREATED");
    expect(held.shipConfirmedAt).toBeNull();
    expect(held.cogsJournalId).toBeNull();
    expect(await linkJournalCount(link1Id)).toBe("0");
  });

  it("S1b: THE G-76 SHIP-CONFIRM — DR COGS · CR DROP_SHIP_TRANSIT at round₄(qty × cost) with entry_date = THE CONFIRM EVENT", async () => {
    // The tenant's own purchasing workflow — the REAL ladder.
    await withTenant(TENANT_S, () => purchaseOrders.submit(po1Id, S_ACTOR));
    await withTenant(TENANT_S, () => purchaseOrders.approve(po1Id, S_ACTOR));
    const issued = await withTenant(TENANT_S, () => purchaseOrders.issue(po1Id, S_ACTOR));
    expect(issued.status).toBe("ISSUED");
    expect(issued.orderNo).toMatch(/^POR-/);

    // THE G-76 ACT: the confirm at 2026-06-20.
    const shipped = await shipConfirmOk(link1Id, "2026-06-20");
    expect(shipped.status).toBe("SHIPPED");
    expect(shipped.cogsJournalId).not.toBeNull();
    expect(shipped.shipConfirmedAt!.slice(0, 10)).toBe("2026-06-20");

    // THE JOURNAL on the REAL ledger rows: the entry itself — its source
    // key + THE LAW (entry_date = the confirm event, EXACTLY).
    const entry = await suClient.query<{
      entryDate: string;
      sourceType: string;
      sourceId: string;
      operation: string;
      status: string;
    }>(
      `SELECT entry_date::text AS "entryDate", source_type AS "sourceType", source_id AS "sourceId",
              operation, status
       FROM journal_entries WHERE id = $1`,
      [shipped.cogsJournalId],
    );
    const e = entry.rows[0]!;
    expect(e.sourceType).toBe("drop_ship");
    expect(e.sourceId).toBe(link1Id);
    expect(e.operation).toBe("ship_confirm");
    expect(e.status).toBe("POSTED");
    // THE G-76 GOLDEN: the COGS timestamp = the ship-confirm event —
    // never the order (2026-06-10), never the billing (2026-06-25).
    expect(e.entryDate).toBe("2026-06-20");

    // The two legs: DR COGS (5100) · CR DROP_SHIP_TRANSIT (2196) at
    // round₄(10 × 55.000000) = 550.0000 EXACTLY — the amount, the base
    // amount (SAR = base), and the balance (Σ debits − Σ credits = 0).
    const legs = await journalLegs(shipped.cogsJournalId!);
    expect(legs).toHaveLength(2);
    const [debit, credit] = legs;
    expect(debit!.code).toBe("5100");
    expect(debit!.direction).toBe("DEBIT");
    expect(debit!.amount).toBe(G76_AMOUNT);
    expect(debit!.baseAmount).toBe(G76_AMOUNT);
    expect(credit!.code).toBe("2196");
    expect(credit!.direction).toBe("CREDIT");
    expect(credit!.amount).toBe(G76_AMOUNT);
    expect(credit!.baseAmount).toBe(G76_AMOUNT);
    const balance = legs.reduce(
      (sum, leg) => sum + Number(leg.direction === "DEBIT" ? leg.baseAmount : -leg.baseAmount),
      0,
    );
    expect(balance).toBe(0);

    // THE THREE TIMESTAMPS DISTINCT (the G-76 audit chain): the order
    // date < the confirm journal's entry date < the billing date (the
    // billing lands at B1 on 2026-06-25 — the three stay distinct in the
    // chain's own rows).
    const order = await withTenant(TENANT_S, () => salesOrders.find(order1Id));
    expect(order.orderDate).toBe("2026-06-10");
    expect(order.orderDate < e.entryDate).toBe(true);
    expect(e.entryDate < "2026-06-25").toBe(true);

    // The idempotence law: a second ship-confirm on the SHIPPED link
    // refuses (INV-013's chain-side twin — the explicit state, never an
    // idempotent silence).
    await expect(shipConfirmOk(link1Id, "2026-06-21")).rejects.toBeInstanceOf(DropShipStateError);
    const still = await withTenant(TENANT_S, () => dropShip.find(link1Id));
    expect(still.shipConfirmedAt!.slice(0, 10)).toBe("2026-06-20");
  });

  it("S2: THE FAIL-CLOSED TRANSIT LAW — the un-mapped 2196 purpose refuses with ZERO residue; the re-mapped recovery posts", async () => {
    // The S2 chain: a second link on order 2's first DROP_SHIP line.
    const link = await withTenant(TENANT_S, () =>
      dropShip.create({
        orderLineId: order2S2LineId,
        supplierId,
        qty: "4",
        supplierUnitCost: SUPPLIER_COST,
        actorId: S_SALES,
      }),
    );
    linkS2Id = link.id;
    const poId = link.purchaseOrderId!;
    await withTenant(TENANT_S, () => purchaseOrders.submit(poId, S_ACTOR));
    await withTenant(TENANT_S, () => purchaseOrders.approve(poId, S_ACTOR));
    await withTenant(TENANT_S, () => purchaseOrders.issue(poId, S_ACTOR));

    // UN-MAP the transit purpose (the W-179 S2 model — the payroll
    // failure-pack pattern).
    await withTenant(TENANT_S, async () => {
      const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
      const mapping = await accounting.findActivePurpose("DROP_SHIP_TRANSIT");
      expect(mapping).toBeDefined();
      await accounting.supersedePurpose(mapping!.id, new Date().toISOString());
    });

    // The confirm refuses (the typed PURPOSE_NOT_MAPPED through the
    // engine's own fail-closed resolution) and leaves ZERO residue — no
    // marks, no journal (the whole ambient UoW rolls back with the
    // throw, the W-179 S2 lesson).
    await expect(shipConfirmOk(linkS2Id, "2026-06-22")).rejects.toThrow(
      /PURPOSE_NOT_MAPPED|not mapped|no active account mapping/,
    );
    const held = await withTenant(TENANT_S, () => dropShip.find(linkS2Id));
    expect(held.status).toBe("PO_CREATED");
    expect(held.shipConfirmedAt).toBeNull();
    expect(held.cogsJournalId).toBeNull();
    expect(await linkJournalCount(linkS2Id)).toBe("0");

    // RE-MAP (the tenant-maps-once recovery) → the confirm posts.
    await withTenant(TENANT_S, async () => {
      const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
      await accounting.mapPurpose({
        purposeKey: "DROP_SHIP_TRANSIT",
        accountId: transitAccountId,
        activeFrom: "2026-01-01",
      });
    });
    const shipped = await shipConfirmOk(linkS2Id, "2026-06-22");
    expect(shipped.status).toBe("SHIPPED");
    expect(shipped.cogsJournalId).not.toBeNull();
    const legs = await journalLegs(shipped.cogsJournalId!);
    expect(legs).toHaveLength(2);
    expect(legs.map((leg) => [leg.code, leg.direction, leg.amount])).toEqual([
      ["5100", "DEBIT", S2_AMOUNT],
      ["2196", "CREDIT", S2_AMOUNT],
    ]);
    const entry = await suClient.query<{ entryDate: string }>(
      `SELECT entry_date::text AS "entryDate" FROM journal_entries WHERE id = $1`,
      [shipped.cogsJournalId],
    );
    expect(entry.rows[0]!.entryDate).toBe("2026-06-22");
  });

  it("B1: THE BILLING — the POSTED invoice's line binds the chain's last slot; the refusal arms + the CANCELLED law", async () => {
    // The customer billing through the REAL invoice service: a CASH
    // invoice on item A dated 2026-06-25 (the three-distinct-timestamps
    // chain's billing leg) — no warehouse (the drop-ship line's COGS
    // already posted at the confirm; the billing never re-recognizes).
    const invoice = await withTenant(TENANT_S, () =>
      salesInvoices.create(cashInvoiceBody("DS-W184 billing (item A)", fixture.items.a, "10", "100.000000")),
    );
    billingInvoiceId = invoice.id;
    await withTenant(TENANT_S, () => salesInvoices.submit(billingInvoiceId, S_SALES));
    await withTenant(TENANT_S, () => salesInvoices.approve(billingInvoiceId, S_ACTOR, false));
    const posted = await withTenant(TENANT_S, () => salesInvoices.post(billingInvoiceId, S_ACTOR));
    expect(posted.invoice.status).toBe("POSTED");
    expect(posted.invoice.invoiceDate).toBe("2026-06-25");
    const invoiceLines = await withTenant(TENANT_S, () =>
      salesInvoices.findWithLines(billingInvoiceId),
    );
    billingInvoiceLineId = invoiceLines.lines[0]!.id;

    // The wrong-item refusal: a POSTED invoice on the OTHER item.
    const wrongItemInvoice = await withTenant(TENANT_S, () =>
      salesInvoices.create(cashInvoiceBody("DS-W184 wrong-item arm", fixture.items.b, "1", "40.000000")),
    );
    await withTenant(TENANT_S, () => salesInvoices.submit(wrongItemInvoice.id, S_SALES));
    await withTenant(TENANT_S, () => salesInvoices.approve(wrongItemInvoice.id, S_ACTOR, false));
    await withTenant(TENANT_S, () => salesInvoices.post(wrongItemInvoice.id, S_ACTOR));
    const wrongItemLineId = (await withTenant(TENANT_S, () => salesInvoices.findWithLines(wrongItemInvoice.id)))
      .lines[0]!.id;
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.bindBilling({ id: link1Id, invoiceLineId: wrongItemLineId, actorId: S_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(DropShipInvalidError);

    // The wrong-invoice refusal: an UNPOSTED draft's line never binds.
    const draftInvoice = await withTenant(TENANT_S, () =>
      salesInvoices.create(cashInvoiceBody("DS-W184 wrong-invoice arm (stays DRAFT)", fixture.items.a, "1", "100.000000")),
    );
    const draftLineId = (await withTenant(TENANT_S, () => salesInvoices.findWithLines(draftInvoice.id)))
      .lines[0]!.id;
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.bindBilling({ id: link1Id, invoiceLineId: draftLineId, actorId: S_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(DropShipInvalidError);

    // The legal bind: BILLED with the invoice line id — and the G-76
    // journal's entry_date STAYS at the confirm (2026-06-20): the
    // billing never rewrites the COGS timestamp.
    const billed = await withTenant(TENANT_S, () =>
      dropShip.bindBilling({ id: link1Id, invoiceLineId: billingInvoiceLineId, actorId: S_ACTOR }),
    );
    expect(billed.status).toBe("BILLED");
    expect(billed.invoiceLineId).toBe(billingInvoiceLineId);
    const g76Entry = await suClient.query<{ entryDate: string }>(
      `SELECT entry_date::text AS "entryDate" FROM journal_entries WHERE id = $1`,
      [billed.cogsJournalId],
    );
    expect(g76Entry.rows[0]!.entryDate).toBe("2026-06-20");

    // The re-bind refusal (the BILLED rung is terminal).
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.bindBilling({ id: link1Id, invoiceLineId: billingInvoiceLineId, actorId: S_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(DropShipStateError);

    // THE CANCELLED LAW: the shipped history is immutable — the BILLED
    // chain and the SHIPPED chain both refuse the cancel.
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.cancel({ id: link1Id, reason: "too late", actorId: S_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(DropShipStateError);
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.cancel({ id: linkS2Id, reason: "too late", actorId: S_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(DropShipStateError);

    // The LEGAL cancel: a pre-ship link (the supplier never shipped)
    // flips CANCELLED — and stays there (the second cancel refuses).
    const cancelLink = await withTenant(TENANT_S, () =>
      dropShip.create({
        orderLineId: order2CancelLineId,
        supplierId,
        qty: "3",
        supplierUnitCost: SUPPLIER_COST,
        actorId: S_SALES,
      }),
    );
    linkCancelId = cancelLink.id;
    expect(cancelLink.status).toBe("PO_CREATED");
    const cancelled = await withTenant(TENANT_S, () =>
      dropShip.cancel({ id: linkCancelId, reason: "supplier declined", actorId: S_ACTOR }),
    );
    expect(cancelled.status).toBe("CANCELLED");
    await expect(
      withTenant(TENANT_S, () =>
        dropShip.cancel({ id: linkCancelId, reason: "again", actorId: S_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(DropShipStateError);

    // THE FULL-CHAIN LEDGER (the chain's own rows — the three timestamps
    // distinct on the audit chain): the order 2026-06-10 < the G-76
    // journal 2026-06-20 < the billing invoice 2026-06-25.
    const order = await withTenant(TENANT_S, () => salesOrders.find(order1Id));
    const billing = await withTenant(TENANT_S, () => salesInvoices.find(billingInvoiceId));
    expect([order.orderDate, "2026-06-20", billing.invoiceDate]).toEqual([
      "2026-06-10",
      "2026-06-20",
      "2026-06-25",
    ]);
  });
});
