import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PriceAgreementService } from "../../modules/sales/application/price-agreement-service";
import { resolveSalesPriceTraced } from "../../modules/sales/application/pricing";
import { quotations } from "./fixtures";
import {
  PriceAgreementInvalidError,
  PriceAgreementNotFoundError,
  PriceAgreementStateError,
} from "../../modules/sales/domain/sales-errors";
import * as salesStore from "../../modules/sales/infrastructure/sales.store";
import * as partnersStore from "../../modules/partners/infrastructure/partners.store";
import * as distributionStore from "../../modules/distribution/infrastructure/distribution.store";
import {
  S_ACTOR,
  S_SALES,
  TENANT_S,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "./fixtures";

/**
 * PHASE-060 (W-180 — T-07, dated 2026-12-12) ·
 * `price-agreements.db.spec` — THE RESOLUTION PRECEDENCE GOLDEN MATRIX
 * (the acceptance #5's first half: «for overlapping price_agreements,
 * quantity-bounded and channel-specific cases, the precedence engine
 * returns the documented winner in every golden test» — D-08's own
 * letter), against the REAL embedded PostgreSQL + the REAL services:
 *
 * - R1 THE REGISTER LAWS: the customer-axis XOR (both-null + both-set),
 *   the duplicate no, the window order, the qty-bounds order, the A7,
 *   the state ladder (the double-activate, the cancel arms).
 * - M1 THE AGREEMENT LAYER BEATS THE CHAIN: the partner-scoped
 *   agreement (90) wins over the base price (100); the trace carries
 *   exactly the one WIN step.
 * - M2 THE OVERLAP MATRIX: the HIGHEST priority wins; the tie breaks by
 *   the partner-over-tier specificity; the remaining tie by the newest
 *   valid_from; the losing candidates ride the trace as SKIPs with
 *   their reasons.
 * - M3 THE QTY BOUNDS: below min_qty → SKIP (the next layer); inside
 *   [min, max] → WIN; above max_qty → SKIP.
 * - M4 THE WINDOW: the future/expired agreements SKIP; the in-window
 *   one WINS.
 * - M5 THE CHANNEL AXIS: the channel-scoped agreement matches only with
 *   the channel on the probe; the NULL-channel agreement matches all.
 * - M6 THE CHANNEL-PRICE LAYER: the channel's linked list wins when no
 *   agreement matches (the trace: AGREEMENT SKIP → CHANNEL_PRICE WIN).
 * - M7 THE LIST/BASE CHAIN: the customer's list (the BR-003 chain)
 *   wins when the upper layers skip; the base price last.
 * - M8 THE PERSISTED BREADCRUMB (0208): a REAL quotation through the
 *   REAL service freezes the trace into its line (unitPrice null → the
 *   traced ladder) — the line's price_trace carries the AGREEMENT WIN
 *   step + the unit price equals the agreement's price.
 */

let fixture: SalesFixture;
let agreements: PriceAgreementService;
let suClient: Client;

const audit = new AuditService(new DrizzleAuditStore());

/** The dedicated W-180 world (never the shared fixture registers). */
let customerA = ""; // the partner-axis matrix arms (M1/M2/M3/M4/M8)
let customerT = ""; // the tier-axis arm (M2's tier ties)
let customerL = ""; // the list/channel arms (M6/M7)
let tierId = "";
let channelW180 = "";
let listW180 = "";
let pa1Id = "";

async function createPartner(code: string, priceListId: string | null): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const existing = await partnersStore.findPartnerByCode(code);
    if (existing !== undefined) return existing.id;
    const created = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code,
      name: `W180 ${code}`,
      nameAr: null,
      taxNumber: null,
      creditLimit: null,
      creditTermsId: null,
      priceListId,
    });
    return created.id;
  });
}

/** Create + activate an agreement through the REAL service. */
async function activeAgreement(input: Parameters<PriceAgreementService["create"]>[0]): Promise<string> {
  const created = await withTenant(TENANT_S, () => agreements.create(input));
  const active = await withTenant(TENANT_S, () => agreements.activate(created.id, S_ACTOR));
  expect(active.status).toBe("ACTIVE");
  return active.id;
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  agreements = new PriceAgreementService(audit);
  suClient = await su();

  await withTenant(TENANT_S, async () => {
    // The W-180 world's price lists (direct master-data seeds — the W-178
    // precedent; the quotations/store seams stay real).
    const uom = (await (await import("../../modules/items/infrastructure/items.store")).listUoms())[0]!;
    await suClient.query(
      `INSERT INTO price_lists (id, tenant_id, name, kind, currency_code, status)
       VALUES ('68000680-0000-4800-8680-0000000000a1', $1, 'W180 Customer List', 'SALE', 'SAR', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [TENANT_S],
    );
    await suClient.query(
      `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
       VALUES ('68000680-0000-4800-8680-0000000000b1', $1,
               '68000680-0000-4800-8680-0000000000a1', $2, $3, 80.000000, 1)
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [TENANT_S, fixture.items.a, uom.id],
    );
    await suClient.query(
      `INSERT INTO price_lists (id, tenant_id, name, kind, currency_code, status)
       VALUES ('68000680-0000-4800-8680-0000000000a2', $1, 'W180 Channel List', 'SALE', 'SAR', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [TENANT_S],
    );
    await suClient.query(
      `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
       VALUES ('68000680-0000-4800-8680-0000000000b2', $1,
               '68000680-0000-4800-8680-0000000000a2', $2, $3, 70.000000, 1)
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [TENANT_S, fixture.items.a, uom.id],
    );
    listW180 = "68000680-0000-4800-8680-0000000000a1";
    // The W-180 channel (the 0203 registry row; the W-182 CRUD lands later).
    await suClient.query(
      `INSERT INTO sales_channels (id, tenant_id, code, name, price_list_id, is_active)
       VALUES ('68000680-0000-4800-8680-0000000000c1', $1, 'W180-CH', 'W180 Channel',
               '68000680-0000-4800-8680-0000000000a2', true)
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [TENANT_S],
    );
    channelW180 = "68000680-0000-4800-8680-0000000000c1";
  });

  // The dedicated customers (never the shared fixture registers).
  customerA = await createPartner("S-CUST-W180A", null);
  customerL = await createPartner("S-CUST-W180L", listW180);
  customerT = await createPartner("S-CUST-W180T", null);

  // The tier family: the W-180 tier + its assignment to customerT.
  tierId = await withTenant(TENANT_S, async () => {
    const tier = await distributionStore.insertTier({
      code: "W180-TIER",
      name: "W180 Tier",
      nameAr: null,
      priceListId: null,
      discountCapPct: null,
      visitFrequencyDays: null,
      note: null,
      noteAr: null,
      createdBy: S_ACTOR,
    });
    return tier.id;
  });
  await suClient.query(
    `UPDATE partners SET customer_tier_id = $2 WHERE tenant_id = $1 AND id = $3`,
    [TENANT_S, tierId, customerT],
  );
}, 180_000);

describe("PHASE-060 W-180 the price-agreement plane (T-07 — D-08)", () => {
  it("R1: the register laws — the axis XOR, the duplicate no, the floors, the state ladder", async () => {
    const base = {
      partnerId: customerA,
      customerTierId: null,
      itemId: fixture.items.a,
      salesChannelId: null,
      unitPrice: "90.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 100,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    };
    const first = await withTenant(TENANT_S, () => agreements.create({ ...base, agreementNo: "PA-W180-1" }));
    pa1Id = first.id;
    expect(first.status).toBe("DRAFT");

    // The duplicate no.
    await withTenant(TENANT_S, async () =>
      expect(agreements.create({ ...base, agreementNo: "PA-W180-1" })).rejects.toBeInstanceOf(
        PriceAgreementInvalidError,
      ),
    );
    // The axis XOR: both null + both set.
    await withTenant(TENANT_S, async () => {
      await expect(
        agreements.create({
          ...base,
          agreementNo: "PA-W180-X1",
          partnerId: null,
          customerTierId: null,
        }),
      ).rejects.toBeInstanceOf(PriceAgreementInvalidError);
      await expect(
        agreements.create({
          ...base,
          agreementNo: "PA-W180-X2",
          customerTierId: tierId,
        }),
      ).rejects.toBeInstanceOf(PriceAgreementInvalidError);
    });
    // The window order + the qty-bounds order + the price floor.
    await withTenant(TENANT_S, async () => {
      await expect(
        agreements.create({
          ...base,
          agreementNo: "PA-W180-W",
          validFrom: "2026-12-31",
          validTo: "2026-01-01",
        }),
      ).rejects.toBeInstanceOf(PriceAgreementInvalidError);
      await expect(
        agreements.create({
          ...base,
          agreementNo: "PA-W180-Q",
          minQty: "20",
          maxQty: "10",
        }),
      ).rejects.toBeInstanceOf(PriceAgreementInvalidError);
      await expect(
        agreements.create({ ...base, agreementNo: "PA-W180-P", unitPrice: "-1" }),
      ).rejects.toBeInstanceOf(PriceAgreementInvalidError);
    });
    // The A7.
    await withTenant(TENANT_S, async () =>
      expect(agreements.find("00000000-0000-4000-8000-000000000099")).rejects.toBeInstanceOf(
        PriceAgreementNotFoundError,
      ),
    );

    // The state ladder: the double-activate refusal; the cancel arms.
    const active = await withTenant(TENANT_S, () => agreements.activate(pa1Id, S_ACTOR));
    expect(active.status).toBe("ACTIVE");
    await withTenant(TENANT_S, async () =>
      expect(agreements.activate(pa1Id, S_ACTOR)).rejects.toBeInstanceOf(PriceAgreementStateError),
    );
    const cancelled = await withTenant(TENANT_S, () => agreements.cancel(pa1Id, S_ACTOR));
    expect(cancelled.status).toBe("CANCELLED");
    await withTenant(TENANT_S, async () =>
      expect(agreements.cancel(pa1Id, S_ACTOR)).rejects.toBeInstanceOf(PriceAgreementStateError),
    );
    await withTenant(TENANT_S, async () =>
      expect(agreements.activate(pa1Id, S_ACTOR)).rejects.toBeInstanceOf(PriceAgreementStateError),
    );
  });

  it("M1: THE AGREEMENT LAYER BEATS THE CHAIN — 90 over the base 100, one WIN step", async () => {
    const id = await activeAgreement({
      agreementNo: "PA-M1",
      partnerId: customerA,
      customerTierId: null,
      itemId: fixture.items.a,
      salesChannelId: null,
      unitPrice: "90.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 100,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    const resolved = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerA, itemId: fixture.items.a, qty: "1", date: "2026-06-15" }),
    );
    expect(resolved.unitPrice).toBe("90.0000"); // the register's own 19,4 scale (0203)
    expect(resolved.source).toBe("PRICE_AGREEMENT");
    expect(resolved.agreementId).toBe(id);
    expect(resolved.trace).toHaveLength(1);
    expect(resolved.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "WIN", unitPrice: "90.0000" });
    expect(resolved.trace[0]!.reason).toContain("PA-M1");
  });

  it("M2: THE OVERLAP MATRIX — priority, the partner-over-tier tie, the newest-window tie", async () => {
    // (a) The highest priority wins.
    await activeAgreement({
      agreementNo: "PA-M2-LOW",
      partnerId: customerA,
      customerTierId: null,
      itemId: fixture.items.b,
      salesChannelId: null,
      unitPrice: "39.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 100,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    await activeAgreement({
      agreementNo: "PA-M2-HIGH",
      partnerId: customerA,
      customerTierId: null,
      itemId: fixture.items.b,
      salesChannelId: null,
      unitPrice: "35.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 200,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    const resolvedA = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerA, itemId: fixture.items.b, qty: "1", date: "2026-06-15" }),
    );
    expect(resolvedA.unitPrice).toBe("35.0000");
    // The losing candidate rides the trace as a SKIP with its reason.
    const skips = resolvedA.trace.filter((step) => step.outcome === "SKIP");
    expect(skips).toHaveLength(1);
    expect(skips[0]!.reason).toContain("PA-M2-LOW");

    // (b) The partner-over-tier specificity tie at equal priority.
    await activeAgreement({
      agreementNo: "PA-M2-TIER",
      partnerId: null,
      customerTierId: tierId,
      itemId: fixture.items.c,
      salesChannelId: null,
      unitPrice: "10.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 200,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    await activeAgreement({
      agreementNo: "PA-M2-PARTNER",
      partnerId: customerT,
      customerTierId: null,
      itemId: fixture.items.c,
      salesChannelId: null,
      unitPrice: "12.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 200,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    const resolvedT = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerT, itemId: fixture.items.c, qty: "1", date: "2026-06-15" }),
    );
    expect(resolvedT.unitPrice).toBe("12.0000");
    expect(resolvedT.trace[0]!.reason).toContain("PA-M2-PARTNER");
    expect(resolvedT.trace[1]!.reason).toContain("partner-scoped");

    // (c) The newest valid_from wins the remaining tie (same axis, same priority).
    await activeAgreement({
      agreementNo: "PA-M2-NEW",
      partnerId: customerA,
      customerTierId: null,
      itemId: fixture.items.b,
      salesChannelId: null,
      unitPrice: "37.000000",
      currencyCode: "SAR",
      validFrom: "2026-03-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 200,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    const resolvedN = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerA, itemId: fixture.items.b, qty: "1", date: "2026-06-15" }),
    );
    expect(resolvedN.unitPrice).toBe("37.0000");
    expect(resolvedN.trace[0]!.reason).toContain("PA-M2-NEW");
  });

  it("M3: THE QTY BOUNDS — below min SKIPs, inside WINS, above max SKIPs", async () => {
    await activeAgreement({
      agreementNo: "PA-M3-QTY",
      partnerId: customerL,
      customerTierId: null,
      itemId: fixture.items.a,
      salesChannelId: null,
      unitPrice: "75.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "10",
      maxQty: "20",
      priority: 300,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    // Below min → the agreement SKIPs → the customer's list (80) wins.
    const below = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerL, itemId: fixture.items.a, qty: "5", date: "2026-06-15" }),
    );
    expect(below.unitPrice).toBe("80.000000");
    expect(below.source).toBe("SALES_PRICE_LIST");
    expect(below.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    expect(below.trace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "SKIP" });
    // PHASE-060 (W-181 — T-08, the pin extension in the SAME increment): the
    // FORMULA layer sits between the channel price and the BR-003 chain
    // (D-08's level 3) — customerL's list carries no rules → the SKIP.
    expect(below.trace[2]).toMatchObject({ layer: "FORMULA", outcome: "SKIP" });
    expect(below.trace[3]).toMatchObject({ layer: "CUSTOMER_LIST", outcome: "WIN" });
    // Inside the bounds → the agreement WINS.
    const inside = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerL, itemId: fixture.items.a, qty: "15", date: "2026-06-15" }),
    );
    expect(inside.unitPrice).toBe("75.0000");
    expect(inside.source).toBe("PRICE_AGREEMENT");
    // Above max → the agreement SKIPs again.
    const above = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerL, itemId: fixture.items.a, qty: "25", date: "2026-06-15" }),
    );
    expect(above.unitPrice).toBe("80.000000");
    expect(above.source).toBe("SALES_PRICE_LIST");
  });

  it("M4: THE WINDOW — the future/expired agreements SKIP; the in-window WINS", async () => {
    await activeAgreement({
      agreementNo: "PA-M4-WIN",
      partnerId: customerL,
      customerTierId: null,
      itemId: fixture.items.b,
      salesChannelId: null,
      unitPrice: "30.000000",
      currencyCode: "SAR",
      validFrom: "2026-06-01",
      validTo: "2026-06-30",
      minQty: "1",
      maxQty: null,
      priority: 400,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    // Before the window → the base price (customerL has no list rows for B).
    const before = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerL, itemId: fixture.items.b, qty: "1", date: "2026-05-15" }),
    );
    expect(before.unitPrice).toBe("40.000000"); // item B's base price
    expect(before.source).toBe("BASE_PRICE");
    // Inside the window → the agreement WINS.
    const inside = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerL, itemId: fixture.items.b, qty: "1", date: "2026-06-15" }),
    );
    expect(inside.unitPrice).toBe("30.0000");
    expect(inside.source).toBe("PRICE_AGREEMENT");
    // After the window → the base price again.
    const after = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerL, itemId: fixture.items.b, qty: "1", date: "2026-07-15" }),
    );
    expect(after.unitPrice).toBe("40.000000");
  });

  it("M5: THE CHANNEL AXIS — the channel-scoped agreement matches only with the channel", async () => {
    await activeAgreement({
      agreementNo: "PA-M5-CH",
      partnerId: customerL,
      customerTierId: null,
      itemId: fixture.items.c,
      salesChannelId: channelW180,
      unitPrice: "9.000000",
      currencyCode: "SAR",
      validFrom: "2026-01-01",
      validTo: null,
      minQty: "1",
      maxQty: null,
      priority: 500,
      note: null,
      noteAr: null,
      actorId: S_ACTOR,
    });
    // Without the channel → the agreement SKIPs → the base price (item C
    // has no base: null → the honest MANUAL 0... the base is null so the
    // chain returns MANUAL — the caller supplies the price).
    const without = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerL, itemId: fixture.items.c, qty: "1", date: "2026-06-15" }),
    );
    expect(without.source).toBe("MANUAL");
    expect(without.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    // With the channel → the agreement WINS.
    const withChannel = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({
        customerId: customerL,
        itemId: fixture.items.c,
        qty: "1",
        date: "2026-06-15",
        salesChannelId: channelW180,
      }),
    );
    expect(withChannel.unitPrice).toBe("9.0000");
    expect(withChannel.source).toBe("PRICE_AGREEMENT");
  });

  it("M6: THE AGREEMENT BEATS THE CHANNEL-PRICE LAYER — the contract wins over the channel's list", async () => {
    // customerA carries PA-M1 (partner, item A, 90, no max): with the
    // channel on the probe, the AGREEMENT (90) still beats the channel's
    // linked list (70) — D-08's ladder order proven at the seam.
    const resolved = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({
        customerId: customerA,
        itemId: fixture.items.a,
        qty: "50",
        date: "2026-06-15",
        salesChannelId: channelW180,
      }),
    );
    expect(resolved.unitPrice).toBe("90.0000");
    expect(resolved.source).toBe("PRICE_AGREEMENT");
    expect(resolved.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "WIN" });
  });

  it("M6b: THE CHANNEL-PRICE LAYER on an agreement-free customer — the channel's list, then the chain", async () => {
    const customerFree = await createPartner("S-CUST-W180F", null);
    // With the channel → the channel's list (70) wins (the trace:
    // AGREEMENT SKIP → CHANNEL_PRICE WIN).
    const withChannel = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({
        customerId: customerFree,
        itemId: fixture.items.a,
        qty: "1",
        date: "2026-06-15",
        salesChannelId: channelW180,
      }),
    );
    expect(withChannel.unitPrice).toBe("70.000000");
    expect(withChannel.source).toBe("SALES_PRICE_LIST");
    expect(withChannel.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    expect(withChannel.trace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "WIN" });
    // Without the channel → the base price (100).
    const without = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: customerFree, itemId: fixture.items.a, qty: "1", date: "2026-06-15" }),
    );
    expect(without.unitPrice).toBe("100.000000");
    expect(without.source).toBe("BASE_PRICE");
    expect(without.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    expect(without.trace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "SKIP" });
    // PHASE-060 (W-181 — T-08, the pin extension in the SAME increment): the
    // agreement-free customer carries NO current list → the FORMULA SKIP
    // ("the customer carries no current price list").
    expect(without.trace[2]).toMatchObject({ layer: "FORMULA", outcome: "SKIP" });
    expect(without.trace[3]).toMatchObject({ layer: "BASE_PRICE", outcome: "WIN" });
  });

  it("M8: THE PERSISTED BREADCRUMB (0208) — a REAL quotation freezes the trace into its line", async () => {
    // customerA + PA-M1 (90, item A): a quotation with unitPrice NULL
    // resolves through the traced ladder + freezes the breadcrumb.
    const quote = await withTenant(TENANT_S, () =>
      quotations.create({
        branchId: fixture.branchId,
        customerId: customerA,
        salesRepId: null,
        quoteDate: "2026-06-15",
        validUntil: "2026-07-15",
        currencyCode: "SAR",
        exchangeRate: null,
        note: "W180 trace probe",
        noteAr: null,
        actorId: S_SALES,
        lines: [
          {
            itemId: fixture.items.a,
            description: "traced line",
            descriptionAr: null,
            qty: "2",
            unitPrice: null,
            discountAmount: null,
            taxCodeId: fixture.taxCodeIds.notSubject,
            note: null,
          },
        ],
      }),
    );
    const lines = await withTenant(TENANT_S, () => salesStore.listQuotationLines(quote.id));
    expect(lines).toHaveLength(1);
    expect(lines[0]!.unitPrice).toBe("90.000000");
    const trace = lines[0]!.priceTrace as { layer: string; outcome: string; unitPrice: string | null }[];
    expect(Array.isArray(trace)).toBe(true);
    expect(trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "WIN", unitPrice: "90.0000" });
    // The line's own column is the 19,6 document scale — the register's
    // 4dp price rides it verbatim at the document's 6dp scale.
  });
});
