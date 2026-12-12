import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SalesChannelsService } from "../../modules/sales/application/sales-channels-service";
import {
  S_ACTOR,
  S_JAN,
  S_SALES,
  TENANT_S,
  quotations,
  salesInvoices,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "./fixtures";
import * as salesStore from "../../modules/sales/infrastructure/sales.store";
import * as partnersStore from "../../modules/partners/infrastructure/partners.store";
import * as itemsStore from "../../modules/items/infrastructure/items.store";
import {
  SalesChannelInvalidError,
  SalesChannelNotFoundError,
  SalesChannelStateError,
} from "../../modules/sales/domain/sales-errors";

/**
 * PHASE-060 (W-182 — T-09, dated 2026-12-12) ·
 * `sales-channels.db.spec` — THE GOVERNED REGISTRY GOLDEN SUITE (D-10's
 * own letter: «NEW documents bind the registry by id; existing documents
 * keep their historical text verbatim») against the REAL embedded
 * PostgreSQL + the REAL services:
 *
 * - S1 THE SEED PROOF (the 0209 mapping): the standing
 *   sales_invoices.channel free-text values map to registry rows —
 *   STANDARD → "Standard sales" + POS → "POS terminal" per tenant,
 *   idempotent per (tenant, code), the note column recording the mapping.
 * - R1 THE REGISTER LAWS: the code shape floor (1..64 URL-safe), the
 *   duplicate code (UNIQUE per tenant — the registry key), the name
 *   floor (1..200), the price-list link A7, the row A7, the valid
 *   create linked to a price list.
 * - L1 THE LIFECYCLE: the no-op flip refusals (activate an ACTIVE
 *   channel, deactivate an inactive one — the explicit state, never an
 *   idempotent silence), the configuration rewrite (name + the
 *   price-list link), the IMMUTABLE code (the update carries no code —
 *   the bound documents' id axis never moves under them).
 * - B1 THE INVOICE BINDING (D-10's NEW-document arm): a REAL cash
 *   invoice through the REAL salesInvoices service binds the registry
 *   id AND keeps the legacy `channel` text verbatim ("STANDARD" — the
 *   coexistence); an UNKNOWN id refuses; an INACTIVE row refuses NEW
 *   bindings.
 * - Q1 THE CHANNEL FEED (the engine axis on a REAL quote): the
 *   channel's linked list feeds the channel-price layer (§3.2's level
 *   2) — the quote line freezes 55.000000 + the CHANNEL_PRICE WIN
 *   trace step; WITHOUT the channel the same customer resolves the
 *   base 100.000000 (the axis IS the difference).
 *
 * THE DETERMINISM LAW (the fixture's own «delta-based, never absolute»
 * letter): the W-182 world rides DEDICATED rows (the 68000682 hex-safe
 * family; the S-CUST-W182Q partner; the W182-* codes) — never the
 * shared registers other suites draw from.
 */

const W182_LIST_A = "68000682-0000-4800-8680-0000000000a1";
const W182_LIST_B = "68000682-0000-4800-8680-0000000000a2";
const W182_QCH_LIST = "68000682-0000-4800-8680-0000000000a3";
const W182_QCH_LIST_ROW = "68000682-0000-4800-8680-0000000000b2";
const A7 = "00000000-0000-4000-8000-000000000099";

let fixture: SalesFixture;
let channels: SalesChannelsService;
let suClient: Client;

const audit = new AuditService(new DrizzleAuditStore());

/** The W-182 dedicated world (never the shared fixture registers). */
let w182ChannelId = ""; // the registry laws + the lifecycle + the invoice binding
let qchChannelId = ""; // the channel-feed arm (Q1)
let qchCustomer = ""; // the list-free customer (Q1)
let uomId = "";

async function createPartner(code: string, priceListId: string | null): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const existing = await partnersStore.findPartnerByCode(code);
    if (existing !== undefined) return existing.id;
    const created = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code,
      name: `W182 ${code}`,
      nameAr: null,
      taxNumber: null,
      creditLimit: null,
      creditTermsId: null,
      priceListId,
    });
    return created.id;
  });
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  channels = new SalesChannelsService(audit);
  suClient = await su();

  // The W-182 price lists (direct master-data seeds — the W-178/W-180/
  // W-181 precedent; the service/store seams stay real): the registry's
  // own linked lists A/B (the create + the update arms) + the Q1
  // channel's list carrying ONE fixture.items.a row at 55.
  for (const [id, name] of [
    [W182_LIST_A, "W182 Channel List A"],
    [W182_LIST_B, "W182 Channel List B"],
    [W182_QCH_LIST, "W182 Quote-Channel List"],
  ] as const) {
    await suClient.query(
      `INSERT INTO price_lists (id, tenant_id, name, kind, currency_code, status)
       VALUES ($1, $2, $3, 'SALE', 'SAR', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [id, TENANT_S, name],
    );
  }

  await withTenant(TENANT_S, async () => {
    const uom = (await itemsStore.listUoms())[0]!;
    uomId = uom.id;
  });
  await suClient.query(
    `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
     VALUES ($1, $2, $3, $4, $5, 55.000000, 1)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [W182_QCH_LIST_ROW, TENANT_S, W182_QCH_LIST, fixture.items.a, uomId],
  );

  // The dedicated Q1 customer (bound to NO price list — the channel axis
  // is the only list-plane candidate on the probe).
  qchCustomer = await createPartner("S-CUST-W182Q", null);
}, 180_000);

describe("PHASE-060 W-182 the governed sales-channel registry (T-09 — D-10)", () => {
  it("S1: THE SEED PROOF (the 0209 D-10 mapping) — STANDARD + POS map to registry rows, idempotent per (tenant, code)", async () => {
    // The 0209 seed applies at MIGRATION-CHAIN time — before the runtime
    // fixture tenants exist (global-setup boots a fresh DB + migrates;
    // tenant S is INSERTed by setupSalesFixture after). The spec replays
    // the migration's OWN mapping letter verbatim — the CROSS JOIN
    // VALUES shape, the WHERE NOT EXISTS per (tenant, code), the note
    // column recording the mapping — TWICE, proving the idempotence.
    const seedMapping = `
      INSERT INTO sales_channels (id, tenant_id, code, name, note)
      SELECT gen_random_uuid(), t.id, v.code, v.name,
             'D-10 seed mapping: the standing sales_invoices.channel free-text value mapped to the governed registry'
      FROM tenants t
      CROSS JOIN (VALUES ('STANDARD', 'Standard sales'), ('POS', 'POS terminal')) AS v(code, name)
      WHERE t.id = $1
        AND NOT EXISTS (SELECT 1 FROM sales_channels sc
                        WHERE sc.tenant_id = t.id AND sc.code = v.code)`;
    await suClient.query(seedMapping, [TENANT_S]);
    await suClient.query(seedMapping, [TENANT_S]); // the idempotence arm

    const seeded = await withTenant(TENANT_S, () => channels.list({ limit: 500 }));
    expect(seeded.length).toBeGreaterThanOrEqual(2);
    // Exactly ONE row per code (the seed ran twice — the (tenant, code)
    // probe held).
    expect(seeded.filter((row) => row.code === "STANDARD")).toHaveLength(1);
    expect(seeded.filter((row) => row.code === "POS")).toHaveLength(1);
    const standard = seeded.find((row) => row.code === "STANDARD")!;
    const pos = seeded.find((row) => row.code === "POS")!;
    // The D-10 mapping's own names + the active default + the note record.
    expect(standard.name).toBe("Standard sales");
    expect(pos.name).toBe("POS terminal");
    expect(standard.isActive).toBe(true);
    expect(pos.isActive).toBe(true);
    expect(standard.note).toContain("D-10 seed mapping");
    expect(pos.note).toContain("D-10 seed mapping");
  });

  it("R1: THE REGISTER LAWS — the code shape, the duplicate code, the name floor, the price-list A7, the row A7", async () => {
    await withTenant(TENANT_S, async () => {
      // The code shape floor (the 0203 CHECK floor mirrored as the 422):
      // a space never fits the 1..64 URL-safe registry key.
      await expect(
        channels.create({
          code: "bad code!",
          name: "W182 bad code",
          nameAr: null,
          priceListId: null,
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesChannelInvalidError);
      // The duplicate code — one registry row per code per tenant.
      const first = await channels.create({
        code: "W182-TEST",
        name: "W182 duplicate probe",
        nameAr: null,
        priceListId: null,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      });
      expect(first.code).toBe("W182-TEST");
      expect(first.isActive).toBe(true); // the 0203 floor: is_active defaults true
      await expect(
        channels.create({
          code: "W182-TEST",
          name: "W182 duplicate probe 2",
          nameAr: null,
          priceListId: null,
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesChannelInvalidError);
      // The name floor (1..200 — the 0203 CHECK floor).
      await expect(
        channels.create({
          code: "W182-BADNAME",
          name: "",
          nameAr: null,
          priceListId: null,
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesChannelInvalidError);
      // The price-list link A7 (an unknown uuid refuses).
      await expect(
        channels.create({
          code: "W182-A7LIST",
          name: "W182 bad list",
          nameAr: null,
          priceListId: A7,
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesChannelInvalidError);
      // The row A7 (unknown-vs-foreign render identically — no existence
      // disclosure).
      await expect(channels.find(A7)).rejects.toBeInstanceOf(SalesChannelNotFoundError);
    });

    // The valid create: linked to the W-182 list A.
    const created = await withTenant(TENANT_S, () =>
      channels.create({
        code: "W182-CH",
        name: "W182 Channel",
        nameAr: null,
        priceListId: W182_LIST_A,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    w182ChannelId = created.id;
    expect(created.code).toBe("W182-CH");
    expect(created.name).toBe("W182 Channel");
    expect(created.priceListId).toBe(W182_LIST_A);
    expect(created.isActive).toBe(true);
  });

  it("L1: THE LIFECYCLE — the no-op flip refusals, the configuration rewrite, the IMMUTABLE code", async () => {
    await withTenant(TENANT_S, async () => {
      // The no-op activate refuses (the explicit state, never an
      // idempotent silence).
      await expect(channels.activate(w182ChannelId, S_ACTOR)).rejects.toBeInstanceOf(
        SalesChannelStateError,
      );
      // Deactivate → OK; the second deactivate refuses; activate → OK.
      const off = await channels.deactivate(w182ChannelId, S_ACTOR);
      expect(off.isActive).toBe(false);
      await expect(channels.deactivate(w182ChannelId, S_ACTOR)).rejects.toBeInstanceOf(
        SalesChannelStateError,
      );
      const on = await channels.activate(w182ChannelId, S_ACTOR);
      expect(on.isActive).toBe(true);

      // The configuration rewrite (the full shape — NO code field): the
      // name + the price-list link move; the registry key NEVER moves.
      const updated = await channels.update(w182ChannelId, {
        name: "W182 Channel renamed",
        nameAr: "قناة W-182",
        priceListId: W182_LIST_B,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      });
      expect(updated.name).toBe("W182 Channel renamed");
      expect(updated.nameAr).toBe("قناة W-182");
      expect(updated.priceListId).toBe(W182_LIST_B);
      expect(updated.code).toBe("W182-CH"); // IMMUTABLE — the update carries no code
    });
    // The re-read proof (the store's own projection).
    const reread = await withTenant(TENANT_S, () => channels.find(w182ChannelId));
    expect(reread.code).toBe("W182-CH");
    expect(reread.name).toBe("W182 Channel renamed");
    expect(reread.priceListId).toBe(W182_LIST_B);
  });

  it("B1: THE INVOICE BINDING (D-10's NEW-document law) — the id binds, the legacy text rides verbatim, unknown/inactive refuse", async () => {
    // The minimal cash-invoice shape (the golden G-02 cash + the G-01
    // flow-B with-goods precedent — an item line at an explicit price).
    const cashInvoice = (salesChannelId: string | null, note: string) => ({
      branchId: fixture.branchId,
      customerId: fixture.customerId,
      salesRepId: null,
      kind: "CASH" as const,
      invoiceDate: S_JAN,
      dueDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: fixture.warehouseId, // flow B: with-goods
      cashAccountId: fixture.cashAccountId,
      salesChannelId,
      note,
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: fixture.items.a,
          accountId: null,
          deliveryLineId: null,
          description: "channel-bound line",
          descriptionAr: null,
          qty: "1",
          unitPrice: "90.000000",
          discountAmount: null,
          taxCodeId: fixture.taxCodeIds.standard,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    });

    // (a) THE COEXISTENCE: the registry id lands on
    // sales_invoices.sales_channel_id AND the legacy `channel` text
    // axis rides verbatim ("STANDARD" — the historical documents'
    // immutability, the migration-off-free-text law).
    const bound = await withTenant(TENANT_S, () =>
      salesInvoices.create(cashInvoice(w182ChannelId, "W182 binding probe")),
    );
    expect(bound.salesChannelId).toBe(w182ChannelId);
    expect(bound.channel).toBe("STANDARD");

    // (b) An UNKNOWN registry id refuses — the typed SALES_CHANNEL_INVALID
    // pointing at the registry (never a silent drop).
    await withTenant(TENANT_S, async () => {
      await expect(
        salesInvoices.create(cashInvoice(A7, "W182 unknown channel")),
      ).rejects.toBeInstanceOf(SalesChannelInvalidError);
    });

    // (c) An INACTIVE registry row refuses NEW document bindings.
    await withTenant(TENANT_S, () => channels.deactivate(w182ChannelId, S_ACTOR));
    await withTenant(TENANT_S, async () => {
      await expect(
        salesInvoices.create(cashInvoice(w182ChannelId, "W182 inactive channel")),
      ).rejects.toBeInstanceOf(SalesChannelInvalidError);
    });
    // Reactivate (the registry row ends ACTIVE — the standing-boundary
    // cleanliness).
    const back = await withTenant(TENANT_S, () => channels.activate(w182ChannelId, S_ACTOR));
    expect(back.isActive).toBe(true);
  });

  it("Q1: THE CHANNEL FEED (the engine axis on a REAL quote) — the channel list's 55 wins; without the channel the base 100", async () => {
    // The W182-QCH channel through the REAL service create — linked to
    // its own list carrying fixture.items.a at 55.000000 (min_qty 1).
    const qch = await withTenant(TENANT_S, () =>
      channels.create({
        code: "W182-QCH",
        name: "W182 Quote channel",
        nameAr: null,
        priceListId: W182_QCH_LIST,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    qchChannelId = qch.id;
    expect(qch.code).toBe("W182-QCH");

    // The quote body (the M8/P1 precedent — unitPrice NULL drives the
    // traced ladder); the channel is the TRANSIENT resolution axis.
    const channelQuote = (salesChannelId: string | null, note: string) => ({
      branchId: fixture.branchId,
      customerId: qchCustomer,
      salesRepId: null,
      quoteDate: "2026-06-15",
      validUntil: "2026-07-15",
      currencyCode: "SAR",
      exchangeRate: null,
      salesChannelId,
      note,
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: fixture.items.a,
          description: "channel-fed line",
          descriptionAr: null,
          qty: "2",
          unitPrice: null,
          discountAmount: null,
          taxCodeId: fixture.taxCodeIds.notSubject,
          note: null,
        },
      ],
    });

    // (a) WITH the channel: the channel-price layer feeds (§3.2's level
    // 2) — the line freezes 55.000000 + the CHANNEL_PRICE WIN step
    // rides the frozen trace (step 0 = AGREEMENT SKIP).
    const withQuote = await withTenant(TENANT_S, () =>
      quotations.create(channelQuote(qchChannelId, "W182 channel feed probe")),
    );
    const withLines = await withTenant(TENANT_S, () => salesStore.listQuotationLines(withQuote.id));
    expect(withLines).toHaveLength(1);
    expect(withLines[0]!.unitPrice).toBe("55.000000");
    const withTrace = withLines[0]!.priceTrace as {
      layer: string;
      outcome: string;
      unitPrice: string | null;
    }[];
    expect(Array.isArray(withTrace)).toBe(true);
    expect(withTrace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    expect(withTrace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "WIN", unitPrice: "55.000000" });

    // (b) WITHOUT the channel: the SAME customer resolves the base
    // price 100.000000 (fixture.items.a's base) — the axis IS the
    // difference; the CHANNEL_PRICE SKIP rides the trace.
    const withoutQuote = await withTenant(TENANT_S, () =>
      quotations.create(channelQuote(null, "W182 channel-free probe")),
    );
    const withoutLines = await withTenant(TENANT_S, () =>
      salesStore.listQuotationLines(withoutQuote.id),
    );
    expect(withoutLines).toHaveLength(1);
    expect(withoutLines[0]!.unitPrice).toBe("100.000000");
    const withoutTrace = withoutLines[0]!.priceTrace as {
      layer: string;
      outcome: string;
      unitPrice: string | null;
    }[];
    expect(withoutTrace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    expect(withoutTrace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "SKIP" });
    // PHASE-060 (W-181 — T-08): the FORMULA layer sits between the
    // channel price and the chain — the list-free customer → the SKIP.
    expect(withoutTrace[2]).toMatchObject({ layer: "FORMULA", outcome: "SKIP" });
    expect(withoutTrace[3]).toMatchObject({ layer: "BASE_PRICE", outcome: "WIN" });
  });
});
