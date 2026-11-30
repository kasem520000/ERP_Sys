import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "./fixtures";
import { IntercompanyVoucherService } from "../../modules/accounting/application/intercompany-voucher-service";
import { IcTradeService } from "../../modules/accounting/application/ic-trade-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { generateUuidV7 } from "@erp/domain-core";

/**
 * PHASE-053 (W-57 — item 18/R-07/D-15) — THE IC TRADE DB SPEC (the
 * arms over real PostgreSQL 16 through the REAL services on a
 * dedicated two-tenant world):
 *
 * - THE PROPOSAL: the selling entity's firm sales order mirrors the
 *   buying entity's DRAFT purchase order (one platform UoW, both link
 *   rows + the PO atomically) — the supplier from the buying tenant's
 *   ic_partner_map, the branch from its ic_default_branch, the lines
 *   SKU-matched to ITS OWN registry; the aggregate figures
 *   (Σ qty, the average price) mirrored;
 * - THE MATCH: the tolerance rules as tenant DATA — the exact default
 *   (0.00) matches an identical pair; the buyer's edited price beyond
 *   the tolerance refuses typed (IC_MATCH_TOLERANCE_EXCEEDED, the
 *   deltas named); a raised tolerance admits the human-confirmed
 *   match;
 * - THE TRANSITIONS: MATCHED → IN_TRANSIT → RECEIVED (each side's own
 *   act on its own row);
 * - THE CLEARANCE STATEMENT (كشف المقاصة): the posted voucher pair's
 *   AR/AP bases netted EXACT (net 0 on a same-base group), the totals,
 *   and the elimination evidence feed listing the matched SO↔PO
 *   document pair;
 * - THE REFUSALS: the unmapped SKU typed · the unmapped branch typed ·
 *   the duplicate proposal typed (one link per order) · the ungrouped
 *   counterparty typed · the unknown SO typed (the sales module's own
 *   404 class) · the state machine's floors.
 */

const TENANT_A = "53535357-5357-4557-8557-535353545360";
const TENANT_B = "53535357-5357-4557-8557-535353545361";
const TENANT_C = "53535357-5357-4557-8557-535353545362";
const PARTNER_A_FOR_B = "bbbbbbbb-b057-4b57-8b57-bbbbbbbbbb11";
const PARTNER_B_FOR_A = "bbbbbbbb-b057-4b57-8b57-bbbbbbbbbb12";
const CUSTOMER_IN_A = "bbbbbbbb-b057-4b57-8b57-bbbbbbbbbb13";
const BRANCH_A = "cccccccc-c057-4c57-8c57-cccccccccc01";
const BRANCH_B = "cccccccc-c057-4c57-8c57-cccccccccc02";
const WAREHOUSE_A = "dddddddd-d057-4d57-8d57-dddddddddd01";
const SO_1 = "eeeeeeee-e057-4e57-8e57-eeeeeeeeee01";
const SO_2 = "eeeeeeee-e057-4e57-8e57-eeeeeeeeee02";
const SO_3 = "eeeeeeee-e057-4e57-8e57-eeeeeeeeee03";

let suClient: Client;
let voucherService: IntercompanyVoucherService;
let tradeService: IcTradeService;
let chargeAccountA = "";
let chargeAccountB = "";

async function setSetting(key: string, value: unknown): Promise<void> {
  const { requireTenantContext } = await import("../../infra/db/tenant-context");
  const tx = requireTenantContext().tx;
  if (tx === undefined) throw new Error("spec setting write requires the ambient scope");
  await tx.execute(
    (await import("drizzle-orm")).sql`
      INSERT INTO tenant_settings (id, tenant_id, key, value, updated_by)
      VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${key},
              ${JSON.stringify(value)}::jsonb, null)
      ON CONFLICT (tenant_id, key) DO UPDATE
        SET value = EXCLUDED.value, updated_at = now(),
            version = tenant_settings.version + 1
    `,
  );
}

async function provisionTenant(tenantId: string, name: string): Promise<void> {
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, $2, $3, 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [tenantId, name, `مستأجر ${name}`],
  );
  await withTenant(tenantId, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
}

async function insertItemIn(tenantId: string, sku: string): Promise<void> {
  await suClient.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, costing_method)
     VALUES (gen_random_uuid(), $1, $2, $2, 'STOCK',
             (SELECT id FROM uoms WHERE tenant_id = $1 AND code = 'PCS' LIMIT 1), 'WAC')
     ON CONFLICT DO NOTHING`,
    [tenantId, sku],
  );
}

async function insertSalesOrderIn(tenantId: string, soId: string): Promise<void> {
  await suClient.query(
    `INSERT INTO sales_orders (id, tenant_id, branch_id, customer_id, warehouse_id,
         order_date, currency_code, status, approved_at, approved_by,
         issued_at, issued_by, order_no,
         total_net, total_tax, total_gross, created_by)
     VALUES ($1, $2, $3,
             (SELECT id FROM partners WHERE tenant_id = $2 AND id = $4),
             $5, '2026-09-15', 'SAR', 'ISSUED', now(), $6, now(), $6, $7,
             1000.0000, 0, 1000.0000, null)
     ON CONFLICT DO NOTHING`,
    [soId, tenantId, BRANCH_A, CUSTOMER_IN_A, WAREHOUSE_A, ACTOR, `SO-W57T-${soId.slice(-2)}`],
  );
  const lines: Array<{ sku: string; qty: string; price: string }> = [
    { sku: "W57T-ITEM-1", qty: "10.000000", price: "50.000000" },
    { sku: "W57T-ITEM-2", qty: "10.000000", price: "50.000000" },
  ];
  let lineNo = 0;
  for (const line of lines) {
    lineNo += 1;
    await suClient.query(
      `INSERT INTO sales_order_lines (id, tenant_id, order_id, line_no, item_id,
           qty, unit_price, net_amount)
       VALUES (gen_random_uuid(), $1, $2, $3,
               (SELECT id FROM items WHERE tenant_id = $1 AND sku = $4 LIMIT 1),
               $5, $6, 500.0000)`,
      [tenantId, soId, lineNo, line.sku, line.qty, line.price],
    );
  }
}

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await provisionTenant(TENANT_A, "Tenant W57T A (seller)");
  await provisionTenant(TENANT_B, "Tenant W57T B (buyer)");
  await provisionTenant(TENANT_C, "Tenant W57T C (ungrouped)");

  await suClient.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'BOTH', 'W57T-B-REP', 'W57T Entity B in A', 'الكيان ب لدى أ', 'ACTIVE'),
       ($3, $4, 'BOTH', 'W57T-A-REP', 'W57T Entity A in B', 'الكيان أ لدى ب', 'ACTIVE'),
       ($5, $2, 'CUSTOMER', 'W57T-CUST', 'W57T Customer', 'عميل W57T', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_A_FOR_B, TENANT_A, PARTNER_B_FOR_A, TENANT_B, CUSTOMER_IN_A],
  );
  await suClient.query(
    `INSERT INTO branches (id, tenant_id, code, name) VALUES
       ($1, $2, 'W57TA', 'W57T A main'), ($3, $4, 'W57TB', 'W57T B main')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [BRANCH_A, TENANT_A, BRANCH_B, TENANT_B],
  );
  await suClient.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name)
     VALUES ($1, $2, $3, 'W57TA-WH', 'W57T A main warehouse')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [WAREHOUSE_A, TENANT_A, BRANCH_A],
  );

  // The items (the SKU-matched registry — the buying tenant carries the
  // SAME SKUs; the last one lives ONLY in the selling tenant, the
  // unmapped-refusal's own item).
  for (const sku of ["W57T-ITEM-1", "W57T-ITEM-2", "W57T-ITEM-ONLY-A"]) {
    await insertItemIn(TENANT_A, sku);
  }
  for (const sku of ["W57T-ITEM-1", "W57T-ITEM-2"]) {
    await insertItemIn(TENANT_B, sku);
  }

  await insertSalesOrderIn(TENANT_A, SO_1);
  await insertSalesOrderIn(TENANT_A, SO_2);
  await insertSalesOrderIn(TENANT_A, SO_3);

  // Tenant A: the charge account + the partner map + the group registry.
  await withTenant(TENANT_A, async () => {
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const charge = await findAccountByCode("5210");
    if (charge === undefined) throw new Error("W57T A fixture accounts missing");
    chargeAccountA = charge.id;
    await setSetting("accounting.ic_partner_map", { [TENANT_B]: PARTNER_A_FOR_B });
    await setSetting("accounting.ic_charge_account", chargeAccountA);
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W57T Group",
      nameAr: "مجموعة W57T",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_A,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_B,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
  });
  // Tenant B: the charge account + the partner map + THE DEFAULT BRANCH.
  await withTenant(TENANT_B, async () => {
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const charge = await findAccountByCode("4100");
    if (charge === undefined) throw new Error("W57T B fixture accounts missing");
    chargeAccountB = charge.id;
    await setSetting("accounting.ic_partner_map", { [TENANT_A]: PARTNER_B_FOR_A });
    await setSetting("accounting.ic_charge_account", chargeAccountB);
    await setSetting("accounting.ic_default_branch", BRANCH_B);
  });

  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit));
  voucherService = new IntercompanyVoucherService(audit, posting);
  tradeService = new IcTradeService(audit);
});

describe("PHASE-053 W-57 — THE PROPOSAL (the SO mirrors the DRAFT PO)", () => {
  it("propose → both link rows PROPOSED with the aggregate figures + the mirrored DRAFT PO in the buying tenant", async () => {
    const { selling, buying } = await withTenant(TENANT_A, () =>
      tradeService.propose(ACTOR, {
        soId: SO_1,
        counterpartyTenantId: TENANT_B,
      }),
    );
    expect(selling.side).toBe("SELLING");
    expect(selling.soId).toBe(SO_1);
    expect(selling.status).toBe("PROPOSED");
    expect(selling.quantity).toBe("20.0000");
    expect(selling.price).toBe("50.00000000");
    expect(selling.counterpartyTenantId).toBe(TENANT_B);
    expect(buying.side).toBe("BUYING");
    expect(buying.poId).not.toBeNull();
    expect(buying.correlationKey).toBe(selling.correlationKey);
    expect(buying.quantity).toBe("20.0000");
    expect(buying.status).toBe("PROPOSED");

    // THE MIRRORED DRAFT PO (the buying tenant's own registry: the
    // supplier = its partner for A, the branch = its default, the lines
    // SKU-matched).
    const po = (
      await suClient.query(
        `SELECT branch_id AS "branchId", supplier_id AS "supplierId", status,
                total_net::text AS "totalNet"
         FROM purchase_orders WHERE id = $1 AND tenant_id = $2`,
        [buying.poId, TENANT_B],
      )
    ).rows[0]!;
    expect(po.branchId).toBe(BRANCH_B);
    expect(po.supplierId).toBe(PARTNER_B_FOR_A);
    expect(po.status).toBe("DRAFT");
    expect(po.totalNet).toBe("1000.0000");
    const poLines = (
      await suClient.query(
        `SELECT COUNT(*)::int AS count FROM purchase_order_lines
         WHERE order_id = $1 AND tenant_id = $2`,
        [buying.poId, TENANT_B],
      )
    ).rows[0]!;
    expect(poLines.count).toBe(2);
  });

  it("refuses the duplicate proposal typed (one link per order)", async () => {
    await expect(
      withTenant(TENANT_A, () =>
        tradeService.propose(ACTOR, { soId: SO_1, counterpartyTenantId: TENANT_B }),
      ),
    ).rejects.toMatchObject({ code: "IC_TRADE_STATE_INVALID" });
  });

  it("refuses the ungrouped counterparty typed", async () => {
    await expect(
      withTenant(TENANT_A, () =>
        tradeService.propose(ACTOR, { soId: SO_2, counterpartyTenantId: TENANT_C }),
      ),
    ).rejects.toMatchObject({ code: "IC_COUNTERPARTY_NOT_GROUPED" });
  });

  it("refuses an unknown sales order typed (the sales module's own 404 class)", async () => {
    await expect(
      withTenant(TENANT_A, () =>
        tradeService.propose(ACTOR, {
          soId: "eeeeeeee-e057-4e57-8e57-eeeeeeeeee99",
          counterpartyTenantId: TENANT_B,
        }),
      ),
    ).rejects.toMatchObject({ code: "SALES_ORDER_NOT_FOUND" });
  });

  it("refuses the unmapped SKU typed (the item missing in the buying registry)", async () => {
    // SO_2's lines reference W57T-ITEM-1/2 — mapped. For the unmapped arm
    // the selling tenant gets a THIRD line on an unmapped SKU.
    await suClient.query(
      `INSERT INTO sales_order_lines (id, tenant_id, order_id, line_no, item_id,
           qty, unit_price, net_amount)
       VALUES (gen_random_uuid(), $1, $2, 3,
               (SELECT id FROM items WHERE tenant_id = $1 AND sku = 'W57T-ITEM-ONLY-A' LIMIT 1),
               '5.000000', '10.000000', 50.0000)`,
      [TENANT_A, SO_2],
    );
    await expect(
      withTenant(TENANT_A, () =>
        tradeService.propose(ACTOR, { soId: SO_2, counterpartyTenantId: TENANT_B }),
      ),
    ).rejects.toMatchObject({ code: "IC_ITEM_UNMAPPED" });
  });

  it("refuses the unmapped branch typed (the fail-closed tenant DATA)", async () => {
    await suClient.query(
      `UPDATE tenant_settings SET value = '""'::jsonb
       WHERE tenant_id = $1 AND key = 'accounting.ic_default_branch'`,
      [TENANT_B],
    );
    await expect(
      withTenant(TENANT_A, () =>
        tradeService.propose(ACTOR, { soId: SO_2, counterpartyTenantId: TENANT_B }),
      ),
    ).rejects.toMatchObject({ code: "IC_BRANCH_UNMAPPED" });
    await suClient.query(
      `UPDATE tenant_settings SET value = $1::jsonb
       WHERE tenant_id = $2 AND key = 'accounting.ic_default_branch'`,
      [JSON.stringify(BRANCH_B), TENANT_B],
    );
  });
});

describe("PHASE-053 W-57 — THE MATCH (the tolerance rules as tenant DATA)", () => {
  it("the exact default (0.00) matches the identical pair — BOTH rows MATCHED", async () => {
    const links = await withTenant(TENANT_A, () => tradeService.listLinks({ status: "PROPOSED" }));
    const key = links[0]!.correlationKey;
    const { selling, buying } = await withTenant(TENANT_A, () => tradeService.match(ACTOR, key));
    expect(selling.status).toBe("MATCHED");
    expect(buying.status).toBe("MATCHED");
  });

  it("the buyer's edited price beyond the tolerance refuses typed (the deltas named)", async () => {
    // THE PAIR'S OWN WORLD: a fresh proposal (SO_3) — the state machine
    // demands PROPOSED for the match.
    const { buying } = await withTenant(TENANT_A, () =>
      tradeService.propose(ACTOR, { soId: SO_3, counterpartyTenantId: TENANT_B }),
    );
    const key = buying.correlationKey;
    // THE SIMULATION (declared): the buyer edits its DRAFT PO and its
    // link's figures re-read from the edited document — here the link's
    // own figures update directly (the W-63 web plane's own edit path).
    await suClient.query(
      `UPDATE ic_trade_links SET price = '55.00000000'
       WHERE tenant_id = $1 AND correlation_key = $2`,
      [TENANT_B, key],
    );
    await expect(
      withTenant(TENANT_A, () => tradeService.match(ACTOR, key)),
    ).rejects.toMatchObject({ code: "IC_MATCH_TOLERANCE_EXCEEDED" });

    // The raised tolerance (tenant DATA) admits the match.
    await withTenant(TENANT_A, () =>
      setSetting("accounting.ic_price_tolerance_pct", "20.00"),
    );
    const matched = await withTenant(TENANT_A, () => tradeService.match(ACTOR, key));
    expect(matched.selling.status).toBe("MATCHED");
    expect(matched.buying.status).toBe("MATCHED");
  });

  it("the transitions ride each side's own row — MATCHED → IN_TRANSIT → RECEIVED", async () => {
    const links = await withTenant(TENANT_A, () => tradeService.listLinks({ status: "MATCHED" }));
    const key = links[0]!.correlationKey;
    const inTransit = await withTenant(TENANT_A, () =>
      tradeService.markInTransit(ACTOR, key),
    );
    expect(inTransit.status).toBe("IN_TRANSIT");
    const received = await withTenant(TENANT_A, () => tradeService.markReceived(ACTOR, key));
    expect(received.status).toBe("RECEIVED");
    // The state machine's floor: RECEIVED is terminal.
    await expect(
      withTenant(TENANT_A, () => tradeService.markInTransit(ACTOR, key)),
    ).rejects.toMatchObject({ code: "IC_TRADE_STATE_INVALID" });
  });

  it("refuses a foreign correlation key typed (the A7-parity 404)", async () => {
    await expect(
      withTenant(TENANT_A, () =>
        tradeService.match(ACTOR, "00000000-0000-4000-8000-00000000dead"),
      ),
    ).rejects.toMatchObject({ code: "IC_TRADE_LINK_NOT_FOUND" });
  });
});

describe("PHASE-053 W-57 — THE CLEARANCE STATEMENT (كشف المقاصة + the elimination evidence)", () => {
  it("the posted voucher pair nets EXACT; the evidence feed lists the matched SO↔PO document pair", async () => {
    // The posted voucher pair between the two tenants (the D-09
    // machinery — its own spec's 8/8 proof; here the statement's input).
    const voucher = await withTenant(TENANT_A, () =>
      voucherService.create(ACTOR, {
        counterpartyTenantId: TENANT_B,
        entryDate: "2026-09-25",
        amount: "500.0000",
      }),
    );
    await withTenant(TENANT_A, () => voucherService.submit(ACTOR, voucher.id));
    await withTenant(TENANT_A, () => voucherService.approve(ACTOR, voucher.id, null));
    await withTenant(TENANT_A, () => voucherService.post(ACTOR, voucher.id));

    const statement = await withTenant(TENANT_A, async () =>
      tradeService.clearanceStatement(ACTOR, {
        groupId: await groupIdOf(),
        asOf: "2026-09-30",
      }),
    );
    // THE PAIR: the AR side (B's IC_AR) against the AP side (A's IC_AP)
    // — same-base group, net EXACT 0.
    expect(statement.pairs).toHaveLength(1);
    const pair = statement.pairs[0]!;
    expect(pair.apBase).toBe("500.0000");
    expect(pair.arBase).toBe("500.0000");
    expect(pair.net).toBe("0.0000");
    expect(statement.totals.arBase).toBe("500.0000");
    expect(statement.totals.apBase).toBe("500.0000");
    expect(statement.totals.net).toBe("0.0000");
    // THE ELIMINATION EVIDENCE FEED: the matched SO↔PO document pairs
    // (both matched pairs — SO_1's and SO_3's — each MERGED from the two
    // sides' rows: the SO reference from the selling row, the PO from
    // the buying row).
    expect(statement.eliminationEvidence).toHaveLength(2);
    const evidence = statement.eliminationEvidence.find((row) => row.soId === SO_1)!;
    expect(evidence.sellingTenantId).toBe(TENANT_A);
    expect(evidence.buyingTenantId).toBe(TENANT_B);
    expect(evidence.poId).not.toBeNull();
    // The transitions test drove the LATER pair (SO_3's — the
    // created_at-desc listing's first row) through RECEIVED; SO_1's
    // pair stands MATCHED.
    expect(evidence.status).toBe("MATCHED");
    const receivedEvidence = statement.eliminationEvidence.find((row) => row.soId === SO_3)!;
    expect(receivedEvidence.status).toBe("RECEIVED");
  });
});

async function groupIdOf(): Promise<string> {
  const { listGroups } = await import(
    "../../modules/consolidation/infrastructure/consolidation.store"
  );
  const groups = await listGroups();
  return groups[0]!.id;
}
