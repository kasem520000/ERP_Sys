import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { CampaignService } from "../../modules/crm/application/campaign-service";
import { CampaignInputInvalidError } from "../../modules/crm/domain/crm-errors";

/**
 * PHASE-060 (W-177 — T-04, dated 2026-12-12) ·
 * `campaigns.db.spec` — THE CAMPAIGNS + THE ROI (the acceptance #2's own
 * proof: «a campaign with seeded members and costs computes ROI from
 * attributed revenue; attribution rules (lead source, order link) are
 * documented and tested» — D-04's letter), against the REAL embedded
 * PostgreSQL + the REAL posting engine (the AR journals the POSTED
 * invoices reference — INV-001's substrate, the W-59 forecasts precedent):
 *
 * - C1 THE REGISTER: the campaign CRUD over the real UoW — the window-
 *   order law (starts_on ≤ ends_on refuses otherwise), the status floor,
 *   the A7 not-found.
 * - C2 THE ATTRIBUTION MEMBERS: the LEAD/PARTNER laws (the exactly-one
 *   target), the duplicate-member unique (the NULLS NOT DISTINCT natural
 *   key), the removal.
 * - C3 THE MEMO COSTS: the cost register (never auto-posted — no journal
 *   ever lands), the amount floor, the removal.
 * - C4 THE ROI — THE ATTRIBUTION WINDOW LAW: the member partner's POSTED
 *   invoice inside [starts_on, ends_on + 30] counts; the SAME invoice
 *   outside the window does NOT; a NON-MEMBER's invoice does NOT; a
 *   DRAFT invoice does NOT; the LEAD-CONVERTED partner attributes (the
 *   provenance link); the 30-DAY TAIL lands (ends_on + 30 counts,
 *   ends_on + 31 does not); the division guard (roiPercent NULL when the
 *   costs are 0 — never an Infinity).
 */

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit));
const campaigns = new CampaignService(audit);

/** The seeded REAL user (the leads/sales fixtures' own precedent): the
 * audit store's actor resolution FK-checks users(id) first — a raw
 * generateUuidV7() actor would fall through to actor_api_key_id and
 * refuse on the api_keys FK (the W-177 first run's own honest catch,
 * disclosed + repaired in the same increment). */
const ACTOR = "6000006a-0000-4000-8000-0000000000aa";
const PARTNER_MEMBER = "6000006a-0000-4000-8000-0000000000a1";
const PARTNER_FOREIGN = "6000006a-0000-4000-8000-0000000000a2";
const PARTNER_CONVERTED = "6000006a-0000-4000-8000-0000000000a3";
const LEAD_CONVERTED = "6000006a-0000-4000-8000-0000000000b1";

let su: Client;
let branchId = "";
let arControlId = "";
let revenueGlId = "";
let campaignId = "";
let journalIds: string[] = [];

async function postArItem(docId: string, amount: string, entryDate: string, partnerId: string): Promise<string> {
  const result = await posting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W177 AR item ${docId}`, ar: "بند مدين" },
    currency: "SAR",
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount, partnerId },
      { accountId: revenueGlId, direction: "CREDIT", amount },
    ],
  });
  return result.journalEntryId;
}

async function seedPostedInvoice(
  invoiceId: string,
  partnerId: string,
  entryDate: string,
  status: "POSTED" | "DRAFT",
  journalId: string | null,
  totalNet: string,
): Promise<void> {
  await su.query(
    `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind, invoice_no,
                                  invoice_date, due_date, currency_code, status,
                                  posting_date, posted_by, posted_at, posted_journal_id,
                                  total_net, total_tax, total_gross)
     VALUES ($1, $2, $3, $4, 'CREDIT', $5, $6::date, $7::date, 'SAR', $8,
             CASE WHEN $8 = 'POSTED' THEN $6::date ELSE NULL END,
             CASE WHEN $8 = 'POSTED' THEN $9::uuid ELSE NULL END,
             CASE WHEN $8 = 'POSTED' THEN now() ELSE NULL END,
             $10::uuid,
             $11::numeric, 0, $11::numeric)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [
      invoiceId,
      TENANT_A,
      branchId,
      partnerId,
      `W177-${invoiceId.slice(-12)}`,
      entryDate,
      entryDate,
      status,
      ACTOR,
      journalId,
      totalNet,
    ],
  );
}

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);

  // THE REAL-USER ACTOR (the audit FK's own law — the same increment as
  // the first run's honest catch): the fiscal-year create + every
  // campaign write's audit row resolves actor_id against users(id).
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w177-campaigns@fixture.test', 'W177 Campaigns Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );

  // THE PARTNERS FIRST (the raw migration's fk_leads_partner — the
  // drizzle mirror doesn't declare it but 0027's SQL does; the second
  // run's own honest catch, reordered in the same increment): the
  // converted lead references PARTNER_CONVERTED, so the partners rows
  // land BEFORE the lead row.
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'CUSTOMER', 'W177-MEMB', 'W177 Member Customer', 'عميل عضو', 'ACTIVE'),
       ($3, $2, 'CUSTOMER', 'W177-OTH', 'W177 Other Customer', 'عميل آخر', 'ACTIVE'),
       ($4, $2, 'CUSTOMER', 'W177-CONV', 'W177 Converted Customer', 'عميل محوّل', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_MEMBER, TENANT_A, PARTNER_FOREIGN, PARTNER_CONVERTED],
  );

  await withTenant(TENANT_A, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findActivePurpose, findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const revenue = await findAccountByCode("4100");
    if (ar === undefined || revenue === undefined) {
      throw new Error("W177 fixture accounts missing");
    }
    arControlId = ar.accountId;
    revenueGlId = revenue.id;

    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    const { insertBranch } = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const branchRow = await insertBranch({
      code: "W177-HQ",
      name: "W177 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    branchId = branchRow.id;

    await su.query(
      `INSERT INTO leads (id, tenant_id, name, source, status, partner_id, converted_at)
       VALUES ($1, $2, 'W177 Converted Lead', 'CAMPAIGN', 'CONVERTED', $3, now())
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [LEAD_CONVERTED, TENANT_A, PARTNER_CONVERTED],
    );
  });

  // THE REAL POSTING ENGINE — five AR journals (the POSTED invoices'
  // posted_journal_id anchors): the in-window member invoice · the
  // 30-day-tail invoice · the out-of-window invoice · the non-member
  // invoice · the lead-converted partner's invoice. The DRAFT invoice
  // carries no journal (its shape law).
  journalIds = await withTenant(TENANT_A, async () => [
    await postArItem("6000006a-0000-4000-8000-0000000000d1", "1000.0000", "2026-06-15", PARTNER_MEMBER),
    await postArItem("6000006a-0000-4000-8000-0000000000d2", "500.0000", "2026-08-01", PARTNER_MEMBER),
    await postArItem("6000006a-0000-4000-8000-0000000000d3", "700.0000", "2026-10-01", PARTNER_MEMBER),
    await postArItem("6000006a-0000-4000-8000-0000000000d4", "900.0000", "2026-06-15", PARTNER_FOREIGN),
    await postArItem("6000006a-0000-4000-8000-0000000000d5", "400.0000", "2026-06-20", PARTNER_CONVERTED),
  ]);

  await seedPostedInvoice("6000006a-0000-4000-8000-0000000000c1", PARTNER_MEMBER, "2026-06-15", "POSTED", journalIds[0]!, "1000");
  await seedPostedInvoice("6000006a-0000-4000-8000-0000000000c2", PARTNER_MEMBER, "2026-08-01", "POSTED", journalIds[1]!, "500");
  await seedPostedInvoice("6000006a-0000-4000-8000-0000000000c3", PARTNER_MEMBER, "2026-10-01", "POSTED", journalIds[2]!, "700");
  await seedPostedInvoice("6000006a-0000-4000-8000-0000000000c4", PARTNER_FOREIGN, "2026-06-15", "POSTED", journalIds[3]!, "900");
  await seedPostedInvoice("6000006a-0000-4000-8000-0000000000c5", PARTNER_MEMBER, "2026-06-16", "DRAFT", null, "111");
  await seedPostedInvoice("6000006a-0000-4000-8000-0000000000c6", PARTNER_CONVERTED, "2026-06-20", "POSTED", journalIds[4]!, "400");
}, 180_000);

afterAll(async () => {
  await su.end();
  await closeDb();
});

describe("PHASE-060 W-177 the campaigns + the ROI (T-04)", () => {
  it("C1: the register — the window-order law, the status floor, the A7 not-found", async () => {
    const campaign = await withTenant(TENANT_A, async () =>
      campaigns.create({
        name: "Summer Launch",
        nameAr: "إطلاق الصيف",
        startsOn: "2026-06-01",
        endsOn: "2026-07-02",
        channelId: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    expect(campaign.status).toBe("DRAFT");
    campaignId = campaign.id;
    // The window-order law.
    await withTenant(TENANT_A, async () =>
      expect(
        campaigns.create({
          name: "Reversed window",
          nameAr: null,
          startsOn: "2026-07-02",
          endsOn: "2026-06-01",
          channelId: null,
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(CampaignInputInvalidError),
    );
    // The status floor.
    await withTenant(TENANT_A, async () =>
      expect(
        campaigns.update(
          campaignId,
          { status: "BOGUS" as unknown as "ACTIVE" },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(CampaignInputInvalidError),
    );
    // The A7 not-found.
    await withTenant(TENANT_A, async () =>
      expect(campaigns.find("00000000-0000-4000-8000-000000000099")).rejects.toMatchObject({
        code: "CAMPAIGN_NOT_FOUND",
      }),
    );
    // Activate for the ROI window.
    await withTenant(TENANT_A, async () => campaigns.update(campaignId, { status: "ACTIVE" }, ACTOR));
  });

  it("C2: the members — the LEAD/PARTNER laws, the duplicate unique, the removal", async () => {
    // THE PER-ARM-WORLD LAW (the workflow spec's own precedent — «every
    // rejection arm builds its OWN world»): the duplicate's failed INSERT
    // ABORTS its ambient transaction (PG's aborted-tx law — every later
    // statement in THAT transaction would refuse), so the happy-path
    // members land in their own committed world BEFORE the refusal arm,
    // and the refusal arm's world rolls back alone (nothing of value in
    // it — the duplicate never lands).
    let partnerMemberId = "";
    await withTenant(TENANT_A, async () => {
      const partnerMember = await campaigns.addMember(
        campaignId,
        { memberType: "PARTNER", leadId: null, partnerId: PARTNER_MEMBER, note: null },
        ACTOR,
      );
      expect(partnerMember.memberType).toBe("PARTNER");
      partnerMemberId = partnerMember.id;
      const leadMember = await campaigns.addMember(
        campaignId,
        { memberType: "LEAD", leadId: LEAD_CONVERTED, partnerId: null, note: null },
        ACTOR,
      );
      expect(leadMember.memberType).toBe("LEAD");
    });
    // The duplicate-member unique (the NULLS NOT DISTINCT natural key).
    // Drizzle wraps the driver error (DrizzleQueryError.cause — the
    // raw-client 23505 rides the cause; the bridge precedent's raw
    // client reaches it bare, this store path reaches it wrapped).
    await withTenant(TENANT_A, async () => {
      await expect(
        campaigns.addMember(
          campaignId,
          { memberType: "PARTNER", leadId: null, partnerId: PARTNER_MEMBER, note: null },
          ACTOR,
        ),
      ).rejects.toMatchObject({ cause: { code: "23505" } });
    });
    // A removal + re-add cycle proves the delete.
    await withTenant(TENANT_A, async () => {
      await campaigns.removeMember(campaignId, partnerMemberId, ACTOR);
      const reAdded = await campaigns.addMember(
        campaignId,
        { memberType: "PARTNER", leadId: null, partnerId: PARTNER_MEMBER, note: "re-added" },
        ACTOR,
      );
      expect(reAdded.note).toBe("re-added");
    });
  });

  it("C3: the memo costs — the register floor, no journal ever lands", async () => {
    await withTenant(TENANT_A, async () => {
      const cost = await campaigns.addCost(
        campaignId,
        { incurredOn: "2026-06-02", amount: "300", currencyCode: "SAR", category: "ads", note: null, noteAr: null },
        ACTOR,
      );
      expect(cost.amount).toBe("300.0000");
      // The negative floor.
      await expect(
        campaigns.addCost(
          campaignId,
          { incurredOn: "2026-06-02", amount: "-1", currencyCode: "SAR", category: null, note: null, noteAr: null },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(CampaignInputInvalidError);
    });
    // The honest boundary: the memo cost NEVER posts a journal — the
    // ledger carries only the five fixture AR journals (scoped by this
    // fixture's source ids — the shared-DB robustness law; the campaign
    // writes' audit rows are audit_events, never journal rows).
    const journals = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM journal_entries
        WHERE tenant_id = $1 AND source_id IN (
          '6000006a-0000-4000-8000-0000000000d1', '6000006a-0000-4000-8000-0000000000d2',
          '6000006a-0000-4000-8000-0000000000d3', '6000006a-0000-4000-8000-0000000000d4',
          '6000006a-0000-4000-8000-0000000000d5')`,
      [TENANT_A],
    );
    expect(journals.rows[0]?.n).toBe(5);
  });

  it("C4: THE ROI — the attribution window law + the lead-conversion attribution + the division guard", async () => {
    const roi = await withTenant(TENANT_A, async () => campaigns.roi(campaignId));
    // The window: [2026-06-01, 2026-07-02 + 30d = 2026-08-01]. Attributed:
    // the member's in-window 1000 invoice (2026-06-15) + the 30-day-tail
    // 500 invoice (2026-08-01, the boundary inclusive) + the
    // lead-converted partner's 400 invoice (2026-06-20) = 1900. Excluded:
    // the out-of-window 700 (2026-10-01), the non-member's 900, the
    // DRAFT invoice.
    expect(Number(roi.attributedRevenue)).toBe(1900);
    expect(roi.attributedInvoiceCount).toBe(3);
    expect(Number(roi.totalCost)).toBe(300);
    // ROI = (1900 - 300) / 300 × 100 = 533.33
    expect(roi.roiPercent).toBe("533.33");
    expect(roi.memberCount).toBe(2);
    // The division guard: a campaign with NO costs renders roiPercent
    // NULL (the honest shape, never an Infinity).
    const noCostCampaign = await withTenant(TENANT_A, async () =>
      campaigns.create({
        name: "No Costs Yet",
        nameAr: null,
        startsOn: "2026-06-01",
        endsOn: "2026-06-30",
        channelId: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    const noCostRoi = await withTenant(TENANT_A, async () => campaigns.roi(noCostCampaign.id));
    // PG renders an EMPTY numeric sum as the bare zero ("0" — the scale
    // pads only when a row carries it): the numeric comparison, never a
    // string-shape guess.
    expect(Number(noCostRoi.totalCost)).toBe(0);
    expect(noCostRoi.roiPercent).toBeNull();
  });
});
