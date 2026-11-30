import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  ACTOR,
  posting,
  setupAccountingFixture,
  su,
  withTenant,
} from "./fixtures";
import { PartnerNettingService } from "../../modules/accounting/application/partner-netting-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import * as journal from "../../modules/accounting/infrastructure/journal.store";

/**
 * PHASE-053 (W-56 — T-07) — THE PARTNER NETTING DB SPEC (the acceptance
 * #6 arms over real PostgreSQL 16 through the REAL PostingService and
 * the REAL netting service — the applications' open items seeded through
 * the REAL engine with partner stamps, INV-009 from entry #1):
 *
 * - THE SIMPLE CASE: a dual-role partner's AR and AP items offset
 *   through a netting document — G-69's zero-sum (Σ AR = Σ AP = the net
 *   figure), the PAIRED applications sharing the pair key, the POSTED
 *   journal DR AP_CONTROL / CR AR_CONTROL balanced at the carried
 *   bases, and the partner's subledger net ZERO after the offset;
 * - THE PARTIAL CASE: applying 400 of two 1,000 items — the remaining
 *   600 balances age on (the open-items read's remaining face);
 * - THE CURRENCY CASE: a USD receivable carried at 3.75 netted at the
 *   document rate 3.80 against a SAR payable — the realized FX gain 50
 *   rides the platform's FX_GAIN mapping (CR AR 3,750 / DR AP 3,800 /
 *   CR FX_GAIN 50 — balanced);
 * - THE REFUSALS: the over-application typed · the G-69 mismatch typed
 *   · the non-dual partner typed · the unknown item typed · the period
 *   guard (a LOCKED period's item refuses typed).
 */

const TENANT_W56 = "53535356-5356-4556-8556-535353545356";
const PARTNER_BOTH = "bbbbbbbb-b056-4b56-8b56-bbbbbbbbbb01";
const PARTNER_CUSTOMER = "bbbbbbbb-b056-4b56-8b56-bbbbbbbbbb02";
const AR_DOC_1 = "cccccccc-b056-4b56-8b56-cccccccccc01";
const AP_DOC_1 = "cccccccc-b056-4b56-8b56-cccccccccc02";
const AR_DOC_2 = "cccccccc-b056-4b56-8b56-cccccccccc03";
const AP_DOC_2 = "cccccccc-b056-4b56-8b56-cccccccccc04";
const AR_DOC_3 = "cccccccc-b056-4b56-8b56-cccccccccc05";
const AP_DOC_3 = "cccccccc-b056-4b56-8b56-cccccccccc06";
const AR_DOC_4 = "cccccccc-b056-4b56-8b56-cccccccccc07";
const AP_DOC_4 = "cccccccc-b056-4b56-8b56-cccccccccc08";
const AR_DOC_5 = "cccccccc-b056-4b56-8b56-cccccccccc09";

let suClient: Client;
let service: PartnerNettingService;
let arControlId = "";
let apControlId = "";
let revenueAccountId = "";
let rentAccountId = "";

async function arItem(
  docId: string,
  amount: string,
  entryDate: string,
  currency = "SAR",
  rate?: string,
): Promise<void> {
  await posting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W56 AR item ${docId}`, ar: "بند مدين" },
    currency,
    ...(rate !== undefined ? { exchangeRate: rate } : {}),
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount, partnerId: PARTNER_BOTH },
      { accountId: revenueAccountId, direction: "CREDIT", amount },
    ],
  });
}

async function apItem(
  docId: string,
  amount: string,
  entryDate: string,
): Promise<void> {
  await posting.post({
    source: { docType: "purchase_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W56 AP item ${docId}`, ar: "بند دائن" },
    currency: "SAR",
    lines: [
      { accountId: rentAccountId, direction: "DEBIT", amount },
      { accountId: apControlId, direction: "CREDIT", amount, partnerId: PARTNER_BOTH },
    ],
  });
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W56 (partner netting)', 'المستأجر المقاصة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W56],
  );
  await su0.end();
  await withTenant(TENANT_W56, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const { insertAccountPurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    // The FX purposes (the currency case's own mapping — the FX-run
    // fixture precedent).
    for (const [purposeKey, code] of [
      ["FX_GAIN", "4900"],
      ["FX_LOSS", "5900"],
    ] as const) {
      if ((await findActivePurpose(purposeKey)) === undefined) {
        const account = await findAccountByCode(code);
        if (account === undefined) throw new Error(`fixture account ${code} missing`);
        await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2026-01-01" });
      }
    }
    const ar = await findActivePurpose("AR_CONTROL");
    const ap = await findActivePurpose("AP_CONTROL");
    const revenue = await findAccountByCode("4100");
    const rent = await findAccountByCode("5210");
    if (ar === undefined || ap === undefined || revenue === undefined || rent === undefined) {
      throw new Error("fixture purposes/accounts missing");
    }
    arControlId = ar.accountId;
    apControlId = ap.accountId;
    revenueAccountId = revenue.id;
    rentAccountId = rent.id;
  });
  await withTenant(TENANT_W56, async () => {
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const { AuditService } = await import("../../modules/audit/api/audit");
    const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
  suClient = await su();
  await suClient.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'BOTH', 'W56-DUAL', 'W56 Dual Partner', 'الطرف المزدوج', 'ACTIVE'),
       ($3, $2, 'CUSTOMER', 'W56-CUST', 'W56 Customer', 'عميل فقط', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_BOTH, TENANT_W56, PARTNER_CUSTOMER],
  );
  const audit = new AuditService(new DrizzleAuditStore());
  service = new PartnerNettingService(
    audit,
    new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit)),
  );

  // THE SEEDED OPEN ITEMS (all through the REAL engine, INV-009 from
  // entry #1 — the subledger rows carry the documents' own vocabulary).
  await withTenant(TENANT_W56, async () => {
    // The simple case: AR 600 / AP 600 (SAR).
    await arItem(AR_DOC_1, "600.0000", "2026-08-05");
    await apItem(AP_DOC_1, "600.0000", "2026-08-06");
    // The currency case: AR 1,000 USD carried at 3.75 (base 3,750) vs
    // AP 3,800 SAR.
    await arItem(AR_DOC_2, "1000.0000", "2026-08-07", "USD", "3.75000000");
    await apItem(AP_DOC_2, "3800.0000", "2026-08-08");
    // The partial case: AR 1,000 / AP 1,000 (SAR).
    await arItem(AR_DOC_3, "1000.0000", "2026-08-09");
    await apItem(AP_DOC_3, "1000.0000", "2026-08-10");
    // The refusals' own items: AR 500 / AP 500 (SAR).
    await arItem(AR_DOC_4, "500.0000", "2026-08-11");
    await apItem(AP_DOC_4, "500.0000", "2026-08-12");
    // The period-guard item: an AR row in JULY (locked below).
    await arItem(AR_DOC_5, "300.0000", "2026-07-15");
  });
  // Lock July (the period guard's own world — the direct fixture flip).
  await suClient.query(
    `UPDATE fiscal_periods SET status = 'LOCKED'
     WHERE tenant_id = $1 AND name = 'FY2026-07'`,
    [TENANT_W56],
  );
});

describe("PHASE-053 W-56 — the open-items read (the subledger's own grouping)", () => {
  it("lists the dual-role partner's AR and AP items with their carried bases and sides", async () => {
    const items = await withTenant(TENANT_W56, () => service.listOpenItems(PARTNER_BOTH));
    const ar1 = items.find((item) => item.sourceId === AR_DOC_1)!;
    expect(ar1.side).toBe("AR");
    expect(ar1.carriedBase).toBe("600.0000");
    expect(ar1.appliedBase).toBe("0");
    expect(ar1.remainingBase).toBe("600.0000");
    const ap1 = items.find((item) => item.sourceId === AP_DOC_1)!;
    expect(ap1.side).toBe("AP");
    expect(ap1.carriedBase).toBe("600.0000");
    const ar2 = items.find((item) => item.sourceId === AR_DOC_2)!;
    expect(ar2.currencyCode.trim()).toBe("USD");
    expect(ar2.carriedBase).toBe("3750.0000");
    expect(ar2.openAmount).toBe("1000.0000");
  });

  it("refuses a non-dual partner typed (the D-08 law)", async () => {
    await expect(
      withTenant(TENANT_W56, () => service.listOpenItems(PARTNER_CUSTOMER)),
    ).rejects.toMatchObject({ code: "NETTING_PARTNER_NOT_DUAL_ROLE" });
  });
});

describe("PHASE-053 W-56 — THE SIMPLE CASE (the full net, G-69)", () => {
  it("create → the paired applications + the zero-sum header; the lifecycle through the gate; POST — the balanced offset journal + the subledger net zero", async () => {
    const { document, applications } = await withTenant(TENANT_W56, () =>
      service.create(ACTOR, {
        partnerId: PARTNER_BOTH,
        entryDate: "2026-08-20",
        pairs: [
          {
            ar: { sourceType: "sales_invoice", sourceId: AR_DOC_1, appliedAmount: "600.0000" },
            ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_1, appliedAmount: "600.0000" },
          },
        ],
      }),
    );
    expect(document.status).toBe("DRAFT");
    expect(document.arApplied).toBe("600.0000");
    expect(document.apApplied).toBe("600.0000");
    // THE PAIRING LAW: one AR row + one AP row sharing the pair key.
    expect(applications).toHaveLength(2);
    const arRow = applications.find((row) => row.side === "AR")!;
    const apRow = applications.find((row) => row.side === "AP")!;
    expect(arRow.pairKey).toBe(apRow.pairKey);
    expect(arRow.appliedBase).toBe("600.0000");
    expect(apRow.appliedBase).toBe("600.0000");

    // THE LIFECYCLE through the approval gate (the compatibility path —
    // no chain bound in this spec's process, the FX-run precedent).
    const submitted = await withTenant(TENANT_W56, () => service.submit(ACTOR, document.id));
    expect(submitted.status).toBe("PENDING_APPROVAL");
    const approved = await withTenant(TENANT_W56, () => service.approve(ACTOR, document.id, "ok"));
    expect(approved.status).toBe("APPROVED");
    const posted = await withTenant(TENANT_W56, () => service.post(ACTOR, document.id));
    expect(posted.status).toBe("POSTED");
    expect(posted.journalEntryId).not.toBeNull();

    // THE JOURNAL: DR AP_CONTROL 600 / CR AR_CONTROL 600 — balanced, at
    // the carried bases, partner-stamped (INV-009's own rows).
    const lines: journal.JournalLineRow[] = await withTenant(TENANT_W56, () =>
      journal.listLines(posted.journalEntryId!),
    );
    expect(lines).toHaveLength(2);
    const apLine = lines.find((line) => line.accountId === apControlId)!;
    const arLine = lines.find((line) => line.accountId === arControlId)!;
    expect(apLine.direction).toBe("DEBIT");
    expect(apLine.amount).toBe("600.0000");
    expect(arLine.direction).toBe("CREDIT");
    expect(arLine.amount).toBe("600.0000");

    // THE SUBLEDGER NET ZERO: the items fully applied (the remaining 0)
    // + the partner's open balance net zero (the offset).
    const items = await withTenant(TENANT_W56, () => service.listOpenItems(PARTNER_BOTH));
    expect(items.find((item) => item.sourceId === AR_DOC_1)!.remainingBase).toBe("0.0000");
    expect(items.find((item) => item.sourceId === AP_DOC_1)!.remainingBase).toBe("0.0000");
    const balance = await suClient.query<{ open_balance: string }>(
      `SELECT open_balance FROM partner_balances WHERE tenant_id = $1 AND partner_id = $2`,
      [TENANT_W56, PARTNER_BOTH],
    );
    // The other seeded items still stand (their nets below) — the two
    // 600s cancelled: assert the balance equals the OTHER items' net.
    // AR2 3,750 − AP2 3,800 + AR3 1,000 − AP3 1,000 + AR4 500 − AP4 500
    // + AR5 300 = 250.
    expect(Number(balance.rows[0]!.open_balance)).toBe(250);
  });
});

describe("PHASE-053 W-56 — THE PARTIAL CASE (the remaining ages on)", () => {
  it("applying 400 of two 1,000 items — the remaining 600 each, the second document carries the carry", async () => {
    const { document } = await withTenant(TENANT_W56, () =>
      service.create(ACTOR, {
        partnerId: PARTNER_BOTH,
        entryDate: "2026-08-21",
        pairs: [
          {
            ar: { sourceType: "sales_invoice", sourceId: AR_DOC_3, appliedAmount: "400.0000" },
            ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_3, appliedAmount: "400.0000" },
          },
        ],
      }),
    );
    await withTenant(TENANT_W56, () => service.submit(ACTOR, document.id));
    await withTenant(TENANT_W56, () => service.approve(ACTOR, document.id));
    const posted = await withTenant(TENANT_W56, () => service.post(ACTOR, document.id));
    expect(posted.status).toBe("POSTED");
    const items = await withTenant(TENANT_W56, () => service.listOpenItems(PARTNER_BOTH));
    expect(items.find((item) => item.sourceId === AR_DOC_3)!.remainingBase).toBe("600.0000");
    expect(items.find((item) => item.sourceId === AP_DOC_3)!.remainingBase).toBe("600.0000");
    expect(items.find((item) => item.sourceId === AR_DOC_3)!.appliedBase).toBe("400.0000");
  });
});

describe("PHASE-053 W-56 — THE CURRENCY CASE (the document-rate conversion + the realized FX)", () => {
  it("a USD receivable carried at 3.75 netted at 3.80 against a SAR payable — the FX gain rides the mapping", async () => {
    const { document, applications } = await withTenant(TENANT_W56, () =>
      service.create(ACTOR, {
        partnerId: PARTNER_BOTH,
        entryDate: "2026-08-22",
        currencyCode: "USD",
        exchangeRate: "3.80000000",
        pairs: [
          {
            ar: { sourceType: "sales_invoice", sourceId: AR_DOC_2, appliedAmount: "1000.0000" },
            ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_2, appliedAmount: "1000.0000" },
          },
        ],
      }),
    );
    // G-69 in the document currency: Σ AR = Σ AP = 1,000 USD.
    expect(document.arApplied).toBe("1000.0000");
    expect(document.apApplied).toBe("1000.0000");
    // The applications' carried bases: the AR row at the ITEM's rate
    // (3.75 → 3,750); the AP row converted at the DOCUMENT rate
    // (1,000 × 3.80 = 3,800).
    const arRow = applications.find((row) => row.side === "AR")!;
    const apRow = applications.find((row) => row.side === "AP")!;
    expect(arRow.appliedBase).toBe("3750.0000");
    expect(apRow.appliedBase).toBe("3800.0000");
    expect(arRow.exchangeRate).toBe("3.75000000");
    expect(apRow.exchangeRate).toBe("3.80000000");

    await withTenant(TENANT_W56, () => service.submit(ACTOR, document.id));
    await withTenant(TENANT_W56, () => service.approve(ACTOR, document.id));
    const posted = await withTenant(TENANT_W56, () => service.post(ACTOR, document.id));
    expect(posted.status).toBe("POSTED");

    // THE JOURNAL: DR AP_CONTROL 3,800 / CR AR_CONTROL 3,750 / CR
    // FX_GAIN 50 — the realized difference on the platform's mapping.
    const lines: journal.JournalLineRow[] = await withTenant(TENANT_W56, () =>
      journal.listLines(posted.journalEntryId!),
    );
    expect(lines).toHaveLength(3);
    const debitTotal = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const creditTotal = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debitTotal).toBe(creditTotal);
    expect(debitTotal).toBe(3800);
    const fxLine = lines.find(
      (line) => line.accountId !== arControlId && line.accountId !== apControlId,
    )!;
    expect(fxLine.direction).toBe("CREDIT");
    expect(fxLine.amount).toBe("50.0000");
    // Both items fully applied.
    const items = await withTenant(TENANT_W56, () => service.listOpenItems(PARTNER_BOTH));
    expect(items.find((item) => item.sourceId === AR_DOC_2)!.remainingBase).toBe("0.0000");
    expect(items.find((item) => item.sourceId === AP_DOC_2)!.remainingBase).toBe("0.0000");
  });
});

describe("PHASE-053 W-56 — THE REFUSALS (fail-closed, typed)", () => {
  it("the over-application refuses typed (the remaining ages on, never over-applied)", async () => {
    await expect(
      withTenant(TENANT_W56, () =>
        service.create(ACTOR, {
          partnerId: PARTNER_BOTH,
          entryDate: "2026-08-23",
          pairs: [
            {
              ar: { sourceType: "sales_invoice", sourceId: AR_DOC_4, appliedAmount: "600.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_4, appliedAmount: "600.0000" },
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NETTING_OVER_APPLICATION" });
  });

  it("the G-69 mismatch refuses typed (the sums named)", async () => {
    await expect(
      withTenant(TENANT_W56, () =>
        service.create(ACTOR, {
          partnerId: PARTNER_BOTH,
          entryDate: "2026-08-23",
          pairs: [
            {
              ar: { sourceType: "sales_invoice", sourceId: AR_DOC_4, appliedAmount: "500.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_4, appliedAmount: "400.0000" },
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NETTING_G69_REFUSED" });
  });

  it("an unknown open item refuses typed (fail-closed — never a fabricated item)", async () => {
    const phantom = "dddddddd-b056-4b56-8b56-dddddddddd01";
    await expect(
      withTenant(TENANT_W56, () =>
        service.create(ACTOR, {
          partnerId: PARTNER_BOTH,
          entryDate: "2026-08-23",
          pairs: [
            {
              ar: { sourceType: "sales_invoice", sourceId: phantom, appliedAmount: "100.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_4, appliedAmount: "100.0000" },
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NETTING_ITEM_UNKNOWN" });
  });

  it("the same item applied twice within one document refuses typed", async () => {
    await expect(
      withTenant(TENANT_W56, () =>
        service.create(ACTOR, {
          partnerId: PARTNER_BOTH,
          entryDate: "2026-08-23",
          pairs: [
            {
              ar: { sourceType: "sales_invoice", sourceId: AR_DOC_4, appliedAmount: "100.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_4, appliedAmount: "100.0000" },
            },
            {
              ar: { sourceType: "sales_invoice", sourceId: AR_DOC_4, appliedAmount: "100.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_4, appliedAmount: "100.0000" },
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NETTING_STATE_INVALID" });
  });

  it("the period guard refuses typed (a LOCKED period's open item cannot net)", async () => {
    await expect(
      withTenant(TENANT_W56, () =>
        service.create(ACTOR, {
          partnerId: PARTNER_BOTH,
          entryDate: "2026-08-23",
          pairs: [
            {
              ar: { sourceType: "sales_invoice", sourceId: AR_DOC_5, appliedAmount: "300.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_4, appliedAmount: "300.0000" },
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NETTING_PERIOD_CLOSED" });
  });

  it("the non-dual partner refuses typed at create (the D-08 law)", async () => {
    await expect(
      withTenant(TENANT_W56, () =>
        service.create(ACTOR, {
          partnerId: PARTNER_CUSTOMER,
          entryDate: "2026-08-23",
          pairs: [
            {
              ar: { sourceType: "sales_invoice", sourceId: AR_DOC_4, appliedAmount: "100.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: AP_DOC_4, appliedAmount: "100.0000" },
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NETTING_PARTNER_NOT_DUAL_ROLE" });
  });
});
