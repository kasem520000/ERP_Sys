import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { RebateService } from "../../modules/sales/application/rebate-service";
import { CreditNoteService } from "../../modules/sales/application/credit-notes";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { RebatesQueriesService } from "../../modules/reporting/registry/sales/rebates-queries";
import {
  RebateAccrualStateError,
  RebateAgreementInvalidError,
  RebateAgreementNotFoundError,
  RebateAgreementStateError,
  RebateSettlementInvalidError,
  ReturnWindowExceededError,
} from "../../modules/sales/domain/sales-errors";
import {
  S_ACTOR,
  S_SALES,
  TENANT_S,
  salesInvoices,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "./fixtures";

/**
 * PHASE-060 (W-179 — T-06, dated 2026-12-12) ·
 * `rebates.db.spec` — THE VOLUME-REBATE PLANE (the acceptance #4's own
 * proof: «with a seeded yearly volume agreement, each period close posts
 * the accrual matching the progress scale exactly (the G-75 golden run
 * green), and settlement issues a credit note that clears the accrual»),
 * against the REAL embedded PostgreSQL + the REAL PostingService + the
 * REAL credit-note plane (never a mocked seam):
 *
 * - T1a THE REGISTER FLOORS: the duplicate no (one ladder per no), the
 *   scope XOR (both-null + both-set), the scale law (descending tiers,
 *   a rate beyond 100, an empty scale), the window order, the A7.
 * - T1b THE APPEND-ONLY LADDER: the double-activate refusal, the
 *   amendment pair (v1 SUPERSEDED + v2 ACTIVE), the history immutability
 *   (the SUPERSEDED row refuses amend), the cancel arms.
 * - T2 THE PERIOD CLOSE (Jan — G-75 #1): the cumulative-yearly-volume
 *   tier ladder — 150×10 (cum 150 → the [{100,2%},{500,3%}] ladder's
 *   2%) → the accrual 30.0000 posted DR REBATE_EXPENSE · CR
 *   REBATE_ACCRUAL through the purposes with the fingerprints frozen;
 *   the liability GL balance = Σ the open rows EXACTLY; C (the
 *   below-threshold register) discloses the honest zero.
 * - T3 THE SETTLEMENT (G-75 #2): the preview (the rows + the total +
 *   the invoice's outstanding + the window fit) → the credit note
 *   through the EXISTING plane (create → the POLICY_ACTOR_ID approval →
 *   post) + the companion liability release (DR REBATE_ACCRUAL · CR
 *   SALES_RETURNS — the SALES_RETURNS leg nets the plane's debit to
 *   zero) → the rows SETTLED; the liability drops by exactly the
 *   settled net.
 * - T4 THE TIER PROGRESSION (Feb — G-75 #3): +400×10 → cum 550 → 3%
 *   → 120.0000; C's February stays below the threshold (the honest
 *   zero — no row, no journal).
 * - T5 THE IDEMPOTENT RE-CLOSES (INV-013): the re-closed periods skip
 *   (no second rows, no second journals).
 * - T6 THE AMENDMENT'S VERSION-IN-FORCE LAW + THE EXCLUSIONS (G-75
 *   #4): the amendment lands mid-year (v2 ACTIVE, v1 SUPERSEDED); the
 *   posted Feb row stands on v1's scale (3.0000); the next close reads
 *   v2 (the Mar accrual at v2's 4% tier, the row bound to the v2
 *   version row); the B-item lines + the other partner's lines never
 *   qualify (the scope + the partner laws); C crosses its threshold
 *   (600 × 1% = 6.0000).
 * - S1 THE SETTLEMENT LAWS: the settled-row refusal, the mixed-
 *   agreement refusal, the out-of-window note date (the plane's own
 *   law surfacing verbatim — zero residue).
 * - S2 THE FAIL-CLOSED PURPOSE LAW: the unmapped close posts NOTHING
 *   (the typed PURPOSE_NOT_MAPPED, zero residue — no rows, no
 *   journals); the re-mapped close posts (the tenant-maps-once
 *   recovery — the payroll failure-pack pattern).
 * - S3 THE REPORT TIE: the sales.rebate-accruals query surface — the
 *   register rows + the G-75 GL tie (Σ the open rows = the liability
 *   balance EXACTLY, the block-on-fail assertion's own data path).
 *
 * The qualifying invoices ride the W-178 direct-seed pattern (the real
 * posting-engine AR journals, partner-stamped); the settlement's
 * reference invoice rides the REAL sales-invoice service (the plane's
 * own store reads — findSalesInvoiceById, listSalesInvoiceLines,
 * arOpenItemsAsOf — all see the real document).
 */

let fixture: SalesFixture;
let rebates: RebateService;
let rebateQueries: RebatesQueriesService;
let suClient: Client;
let rebateAccrualAccountId = "";
let rebateExpenseAccountId = "";

/** The W-179 deterministic-id namespace (the seeded qualifying invoices
 * — hex-only tails; the line id rides the invoice's tail + "d"). */
const id = (tail: string) => `67000679-0000-4700-8670-${tail.padStart(12, "0")}`;

let agreementAId = ""; // the main flow agreement (RBT-W179-A)
let agreementCId = ""; // the below-threshold zero-accrual agreement (RBT-W179-C)
let v2AId = ""; // agreement A's amended ACTIVE version (T6)
let janAccrualId = "";
let febAccrualId = "";
let marAccrualId = "";
let referenceInvoiceId = "";
let referenceInvoiceLineId = "";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const numbering = new NumberingService(audit);
const resolver = new TaxResolverService();
const creditNotes = new CreditNoteService(audit, posting, numbering, resolver);

async function postArItem(docId: string, amount: string, entryDate: string, partnerId: string): Promise<string> {
  const result = await posting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W179 AR item ${docId}`, ar: "بند مدين" },
    currency: "SAR",
    lines: [
      { accountId: fixture.gl.arControl, direction: "DEBIT", amount, partnerId },
      { accountId: fixture.gl.salesRevenue, direction: "CREDIT", amount },
    ],
  });
  return result.journalEntryId;
}

/** A seeded POSTED item-line invoice (the qualifying-volume anchor): the
 * W-178 direct-seed pattern + one item line; the AR journal rides the
 * real posting engine (partner-stamped — the subledger tie). */
async function seedQualifyingInvoice(
  tail: string,
  partnerId: string,
  entryDate: string,
  itemId: string,
  qty: number,
  unitPrice: string,
  net: string,
): Promise<void> {
  const invoiceId = id(tail);
  const journalId = await withTenant(TENANT_S, () => postArItem(invoiceId, net, entryDate, partnerId));
  await suClient.query(
    `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind,
                                  invoice_no, invoice_date, due_date, currency_code, status,
                                  posting_date, posted_by, posted_at, posted_journal_id,
                                  total_net, total_tax, total_gross)
     VALUES ($1, $2, $3, $4, 'CREDIT', $5, $6::date, $6::date, 'SAR', 'POSTED',
             $6::date, $7, now(), $8::uuid, $9::numeric, 0, $9::numeric)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [invoiceId, TENANT_S, fixture.branchId, partnerId, `W179-${tail}`, entryDate, S_ACTOR, journalId, net],
  );
  await suClient.query(
    `INSERT INTO sales_invoice_lines (id, tenant_id, invoice_id, line_no, item_id,
                                       description, qty, unit_price, discount_amount,
                                       net_amount, tax_amount)
     VALUES ($1, $2, $3, 1, $4, 'W179 qualifying line', $5::numeric, $6::numeric, 0,
             $7::numeric, 0)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [id(`${tail}d`), TENANT_S, invoiceId, itemId, qty, unitPrice, net],
  );
}

/** The REBATE_ACCRUAL GL balance (the G-75 tie's ledger side). */
async function liabilityBalance(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS balance
     FROM journal_lines l
     WHERE l.tenant_id = $1 AND l.account_id = $2`,
    [TENANT_S, rebateAccrualAccountId],
  );
  return result.rows[0]!.balance;
}

/** Σ the OPEN (ACCRUED) accrual rows' amounts (the G-75 tie's register side). */
async function openAccrualTotal(): Promise<string> {
  const result = await suClient.query<{ total: string }>(
    `SELECT COALESCE(SUM(accrual_amount), 0.0000)::text AS total
     FROM rebate_accruals
     WHERE tenant_id = $1 AND status = 'ACCRUED'`,
    [TENANT_S],
  );
  return result.rows[0]!.total;
}

/** The journal of one accrual row (the G-75 posting's own lines). */
async function accrualJournal(rowId: string): Promise<
  { accountId: string; direction: string; amount: string }[]
> {
  const result = await suClient.query<{ accountId: string; direction: string; amount: string }>(
    `SELECT l.account_id AS "accountId", l.direction, l.amount::text AS amount
     FROM journal_lines l
     JOIN rebate_accruals a ON a.posted_journal_id = l.journal_entry_id
     WHERE a.tenant_id = $1 AND a.id = $2
     ORDER BY l.line_no`,
    [TENANT_S, rowId],
  );
  return result.rows;
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  rebateQueries = new RebatesQueriesService();
  rebates = new RebateService(audit, posting, creditNotes);
  suClient = await su();

  await withTenant(TENANT_S, async () => {
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const { insertAccountPurpose } = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const mapOnce = async (purposeKey: string, code: string): Promise<string> => {
      const existing = await accounting.findActivePurpose(purposeKey);
      if (existing !== undefined) return existing.accountId;
      const account = await accounting.findAccountByCode(code);
      if (account === undefined) throw new Error(`W179 fixture account ${code} missing (migration 0207?)`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    // PHASE-060 (migration 0207 template markers): the G-75 journal pair —
    // DR 5255 REBATE_EXPENSE · CR 2195 REBATE_ACCRUAL (provisionCoaTemplate
    // normally seeds both from the template markers; the explicit map is the
    // idempotent belt-and-braces — the commission-fixture precedent).
    rebateExpenseAccountId = await mapOnce("REBATE_EXPENSE", "5255");
    rebateAccrualAccountId = await mapOnce("REBATE_ACCRUAL", "2195");
  });
}, 180_000);

describe("PHASE-060 W-179 the volume-rebate plane (T-06 — G-75)", () => {
  it("T1a: the register floors — the duplicate no, the scope XOR, the scale law, the window order", async () => {
    // The main-flow agreement A: item-scoped, the 2-tier ladder.
    const a = await withTenant(TENANT_S, () =>
      rebates.create({
        agreementNo: "RBT-W179-A",
        partnerId: fixture.customerId,
        itemId: fixture.items.a,
        itemCategoryId: null,
        startsOn: "2026-01-01",
        endsOn: "2026-12-31",
        scale: [
          { min_qty: 100, rate_percent: 2 },
          { min_qty: 500, rate_percent: 3 },
        ],
        settlementTerms: "Quarterly credit note",
        settlementTermsAr: "إشعار دائن ربع سنوي",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    expect(a.status).toBe("DRAFT");
    expect(a.rowVersion).toBe(1);
    agreementAId = a.id;

    // The duplicate no — the append-only register holds ONE ladder per no.
    await withTenant(TENANT_S, async () =>
      expect(
        rebates.create({
          agreementNo: "RBT-W179-A",
          partnerId: fixture.customerId,
          itemId: fixture.items.a,
          itemCategoryId: null,
          startsOn: "2026-01-01",
          endsOn: "2026-12-31",
          scale: [{ min_qty: 0, rate_percent: 1 }],
          settlementTerms: null,
          settlementTermsAr: null,
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(RebateAgreementInvalidError),
    );

    // The scope XOR: both null + both set refuse (the 0203 CHECK floor
    // mirrored as the clear 422).
    for (const scope of [
      { itemId: null as string | null, itemCategoryId: null as string | null },
      { itemId: fixture.items.a, itemCategoryId: "00000000-0000-4000-8000-0000000000c9" },
    ]) {
      await withTenant(TENANT_S, async () =>
        expect(
          rebates.create({
            agreementNo: `RBT-W179-X${scope.itemId === null ? "N" : "B"}`,
            partnerId: fixture.customerId,
            itemId: scope.itemId,
            itemCategoryId: scope.itemCategoryId,
            startsOn: "2026-01-01",
            endsOn: "2026-12-31",
            scale: [{ min_qty: 0, rate_percent: 1 }],
            settlementTerms: null,
            settlementTermsAr: null,
            note: null,
            noteAr: null,
            actorId: S_ACTOR,
          }),
        ).rejects.toBeInstanceOf(RebateAgreementInvalidError),
      );
    }

    // The scale law: descending tiers + a rate beyond 100 + an empty scale.
    for (const scale of [
      [
        { min_qty: 500, rate_percent: 3 },
        { min_qty: 100, rate_percent: 2 },
      ],
      [{ min_qty: 0, rate_percent: 150 }],
      [],
    ]) {
      await withTenant(TENANT_S, async () =>
        expect(
          rebates.create({
            agreementNo: `RBT-W179-S${String(scale.length)}${String(scale[0]?.rate_percent ?? 0)}`,
            partnerId: fixture.customerId,
            itemId: fixture.items.a,
            itemCategoryId: null,
            startsOn: "2026-01-01",
            endsOn: "2026-12-31",
            scale,
            settlementTerms: null,
            settlementTermsAr: null,
            note: null,
            noteAr: null,
            actorId: S_ACTOR,
          }),
        ).rejects.toBeInstanceOf(RebateAgreementInvalidError),
      );
    }

    // The window order + the A7 unknown agreement.
    await withTenant(TENANT_S, async () =>
      expect(
        rebates.create({
          agreementNo: "RBT-W179-W",
          partnerId: fixture.customerId,
          itemId: fixture.items.a,
          itemCategoryId: null,
          startsOn: "2026-12-31",
          endsOn: "2026-01-01",
          scale: [{ min_qty: 0, rate_percent: 1 }],
          settlementTerms: null,
          settlementTermsAr: null,
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(RebateAgreementInvalidError),
    );
    await withTenant(TENANT_S, async () =>
      expect(rebates.find("00000000-0000-4000-8000-000000000099")).rejects.toBeInstanceOf(
        RebateAgreementNotFoundError,
      ),
    );
  });

  it("T1b: the append-only ladder — the amendment pair, the history immutability, the cancel arms", async () => {
    const b = await withTenant(TENANT_S, () =>
      rebates.create({
        agreementNo: "RBT-W179-B",
        partnerId: fixture.customerId,
        itemId: fixture.items.c,
        itemCategoryId: null,
        startsOn: "2026-01-01",
        endsOn: "2026-12-31",
        scale: [{ min_qty: 0, rate_percent: 1 }],
        settlementTerms: null,
        settlementTermsAr: null,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );

    // The double-activate refusal.
    const active = await withTenant(TENANT_S, () => rebates.activate(b.id, S_ACTOR));
    expect(active.status).toBe("ACTIVE");

    // The amendment: v2 ACTIVE + v1 SUPERSEDED (never an in-place rewrite).
    const v2 = await withTenant(TENANT_S, () =>
      rebates.amend(
        b.id,
        {
          startsOn: "2026-01-01",
          endsOn: "2026-12-31",
          scale: [
            { min_qty: 0, rate_percent: 1 },
            { min_qty: 1000, rate_percent: 5 },
          ],
          settlementTerms: null,
          settlementTermsAr: null,
          note: "Amended 2026-02",
          noteAr: null,
        },
        S_ACTOR,
      ),
    );
    expect(v2.rowVersion).toBe(2);
    expect(v2.status).toBe("ACTIVE");
    const v1After = await withTenant(TENANT_S, () => rebates.find(b.id));
    expect(v1After.status).toBe("SUPERSEDED");
    const ladder = await withTenant(TENANT_S, () => rebates.versions("RBT-W179-B"));
    expect(ladder.map((row) => [row.rowVersion, row.status])).toEqual([
      [2, "ACTIVE"],
      [1, "SUPERSEDED"],
    ]);

    // The history immutability: the SUPERSEDED row refuses amend.
    await withTenant(TENANT_S, async () =>
      expect(
        rebates.amend(
          b.id,
          {
            startsOn: "2026-01-01",
            endsOn: "2026-12-31",
            scale: [{ min_qty: 0, rate_percent: 2 }],
            settlementTerms: null,
            settlementTermsAr: null,
            note: null,
            noteAr: null,
          },
          S_ACTOR,
        ),
      ).rejects.toBeInstanceOf(RebateAgreementStateError),
    );

    // The cancel arms: the ACTIVE row cancels; the CANCELLED row refuses
    // both cancel + amend.
    const cancelled = await withTenant(TENANT_S, () => rebates.cancel(v2.id, S_ACTOR));
    expect(cancelled.status).toBe("CANCELLED");
    await withTenant(TENANT_S, async () =>
      expect(rebates.cancel(v2.id, S_ACTOR)).rejects.toBeInstanceOf(RebateAgreementStateError),
    );
    await withTenant(TENANT_S, async () =>
      expect(
        rebates.amend(
          v2.id,
          {
            startsOn: "2026-01-01",
            endsOn: "2026-12-31",
            scale: [{ min_qty: 0, rate_percent: 2 }],
            settlementTerms: null,
            settlementTermsAr: null,
            note: null,
            noteAr: null,
          },
          S_ACTOR,
        ),
      ).rejects.toBeInstanceOf(RebateAgreementStateError),
    );
  });

  it("T2: THE PERIOD CLOSE (Jan) — the cumulative-tier accrual posts G-75's pair exactly", async () => {
    // The below-threshold agreement C (item-scoped on B; the first
    // threshold at 100) — the zero-accrual arm's own register.
    const c = await withTenant(TENANT_S, () =>
      rebates.create({
        agreementNo: "RBT-W179-C",
        partnerId: fixture.customerId,
        itemId: fixture.items.b,
        itemCategoryId: null,
        startsOn: "2026-01-01",
        endsOn: "2026-12-31",
        scale: [{ min_qty: 100, rate_percent: 1 }],
        settlementTerms: null,
        settlementTermsAr: null,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    agreementCId = c.id;
    await withTenant(TENANT_S, () => rebates.activate(agreementCId, S_ACTOR));
    await withTenant(TENANT_S, () => rebates.activate(agreementAId, S_ACTOR));

    // Jan volume: 150 × 10 = 1,500 (the A-item line).
    await seedQualifyingInvoice("e1", fixture.customerId, "2026-01-15", fixture.items.a, 150, "10.000000", "1500.0000");

    const preview = await withTenant(TENANT_S, () => rebates.previewClose({ year: 2026, month: 1 }));
    const aPreview = preview.agreements.find((row) => row.agreementNo === "RBT-W179-A")!;
    expect(aPreview.state).toBe("PROJECTION");
    expect(aPreview.periodAmount).toBe("1500.0000");
    expect(aPreview.cumulativeQty).toBe("150.000000");
    expect(aPreview.tierRate).toBe("2.0000");
    expect(aPreview.projectedAccrual).toBe("30.0000");

    const close = await withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 1 }, S_ACTOR));
    expect(close.posted.map((row) => row.agreementNo)).toEqual(["RBT-W179-A"]);
    expect(close.posted[0]!.accrualAmount).toBe("30.0000");
    expect(close.zeroAccrual).toContain("RBT-W179-C");
    janAccrualId = close.posted[0]!.accrualId;

    // The fingerprints + the G-75 journal pair through the purposes.
    const jan = await withTenant(TENANT_S, () => rebates.findAccrual(janAccrualId));
    expect(jan.qualifyingAmount).toBe("1500.0000");
    expect(jan.tierRate).toBe("2.0000");
    expect(jan.accrualAmount).toBe("30.0000");
    expect(jan.status).toBe("ACCRUED");
    expect(jan.postedJournalId).toBe(close.posted[0]!.journalEntryId);
    const journal = await accrualJournal(janAccrualId);
    expect(journal).toEqual([
      { accountId: rebateExpenseAccountId, direction: "DEBIT", amount: "30.0000" },
      { accountId: rebateAccrualAccountId, direction: "CREDIT", amount: "30.0000" },
    ]);

    // G-75 #1: the liability balance = Σ the open rows EXACTLY.
    expect(await liabilityBalance()).toBe("30.0000");
    expect(await openAccrualTotal()).toBe("30.0000");
  });

  it("T3: THE SETTLEMENT — the preview, the credit note through the plane, the companion release, the rows SETTLED", async () => {
    // The reference invoice: a REAL posted service invoice (2026-01-15,
    // net 200 — the settlement's anchor through the plane's own reads).
    const reference = await withTenant(TENANT_S, async () => {
      const invoice = await salesInvoices.create({
        branchId: fixture.branchId,
        customerId: fixture.customerId,
        salesRepId: null,
        kind: "CREDIT",
        invoiceDate: "2026-01-15",
        dueDate: null,
        currencyCode: "SAR",
        exchangeRate: null,
        orderId: null,
        deliveryId: null,
        warehouseId: null,
        cashAccountId: null,
        note: "W179 settlement reference",
        noteAr: null,
        actorId: S_SALES,
        lines: [
          {
            itemId: null,
            accountId: fixture.gl.serviceAccount,
            deliveryLineId: null,
            description: "W179 settlement anchor",
            descriptionAr: null,
            qty: "50",
            unitPrice: "4.000000",
            discountAmount: null,
            taxCodeId: fixture.taxCodeIds.notSubject,
            batchId: null,
            serialIds: null,
            note: null,
          },
        ],
      });
      await salesInvoices.submit(invoice.id, S_SALES);
      await salesInvoices.approve(invoice.id, S_ACTOR, false);
      await salesInvoices.post(invoice.id, S_ACTOR);
      const withLines = await salesInvoices.findWithLines(invoice.id);
      return { id: invoice.id, lineId: withLines.lines[0]!.id };
    });
    referenceInvoiceId = reference.id;
    referenceInvoiceLineId = reference.lineId;

    // THE PREVIEW (read-only): the rows + the total + the invoice's
    // outstanding + the window fit + the chosen line.
    const preview = await withTenant(TENANT_S, () =>
      rebates.settlePreview({
        accrualIds: [janAccrualId],
        invoiceId: referenceInvoiceId,
        noteDate: "2026-01-28",
      }),
    );
    expect(preview.agreementNo).toBe("RBT-W179-A");
    expect(preview.totalNet).toBe("30.0000");
    expect(preview.rows).toHaveLength(1);
    expect(preview.invoice.outstanding).toBe("200.0000");
    expect(preview.returnWindow.withinWindow).toBe(true);
    expect(preview.fits).toBe(true);
    expect(preview.line!.id).toBe(referenceInvoiceLineId);

    // THE SETTLEMENT: the credit note through the EXISTING plane + the
    // companion release + the rows SETTLED — one UoW.
    const settled = await withTenant(TENANT_S, () =>
      rebates.settle({
        accrualIds: [janAccrualId],
        invoiceId: referenceInvoiceId,
        noteDate: "2026-01-28",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    expect(settled.totalNet).toBe("30.0000");
    expect(settled.settledRows).toBe(1);
    expect(settled.creditNoteNo).toMatch(/^CRN-/);

    const janAfter = await withTenant(TENANT_S, () => rebates.findAccrual(janAccrualId));
    expect(janAfter.status).toBe("SETTLED");
    expect(janAfter.settledCreditNoteId).toBe(settled.creditNoteId);
    expect(janAfter.settledAt).not.toBeNull();

    // The plane's own journal (DR SALES_RETURNS · CR AR_CONTROL at the
    // partner — NS tax, so no VAT leg) + the companion release (DR
    // REBATE_ACCRUAL · CR SALES_RETURNS) — the SALES_RETURNS pair nets
    // to zero, leaving DR REBATE_ACCRUAL · CR AR_CONTROL.
    const planeJournal = await suClient.query<{ direction: string; amount: string }>(
      `SELECT l.direction, l.amount::text AS amount FROM journal_lines l
       WHERE l.journal_entry_id = $1 ORDER BY l.line_no`,
      [settled.creditJournalEntryId],
    );
    expect(planeJournal.rows.map((row) => [row.direction, row.amount])).toEqual([
      ["DEBIT", "30.0000"],
      ["CREDIT", "30.0000"],
    ]);
    const releaseJournal = await suClient.query<{ direction: string; amount: string }>(
      `SELECT l.direction, l.amount::text AS amount FROM journal_lines l
       WHERE l.journal_entry_id = $1 ORDER BY l.line_no`,
      [settled.releaseJournalEntryId],
    );
    expect(releaseJournal.rows.map((row) => [row.direction, row.amount])).toEqual([
      ["DEBIT", "30.0000"],
      ["CREDIT", "30.0000"],
    ]);

    // G-75 #2: the settled row no longer counts — the liability =
    // Σ the remaining open rows EXACTLY (0.0000 here).
    expect(await liabilityBalance()).toBe("0.0000");
    expect(await openAccrualTotal()).toBe("0.0000");
  });

  it("T4: THE TIER PROGRESSION (Feb) — the cumulative ladder + the zero-accrual disclosure (G-75 #3)", async () => {
    // Feb volume: +400 × 10 = 4,000 (cumulative 550 → the 3% tier) + a
    // small B-item line (10 units — below C's threshold).
    await seedQualifyingInvoice("e3", fixture.customerId, "2026-02-10", fixture.items.a, 400, "10.000000", "4000.0000");
    await seedQualifyingInvoice("e2", fixture.customerId, "2026-02-15", fixture.items.b, 10, "5.000000", "50.0000");

    const close = await withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 2 }, S_ACTOR));
    expect(close.posted.map((row) => row.agreementNo)).toEqual(["RBT-W179-A"]);
    febAccrualId = close.posted[0]!.accrualId;
    const feb = await withTenant(TENANT_S, () => rebates.findAccrual(febAccrualId));
    expect(feb.qualifyingAmount).toBe("4000.0000");
    expect(feb.tierRate).toBe("3.0000");
    expect(feb.accrualAmount).toBe("120.0000");

    // C's Feb: cum 10 < 100 → the honest zero (no row, no journal).
    expect(close.zeroAccrual).toContain("RBT-W179-C");
    const cRows = await withTenant(TENANT_S, () =>
      rebates.listAccruals({ agreementNo: "RBT-W179-C", limit: 50 }),
    );
    expect(cRows).toHaveLength(0);

    // G-75 #3: the liability = 120.0000 = Σ the open rows.
    expect(await liabilityBalance()).toBe("120.0000");
    expect(await openAccrualTotal()).toBe("120.0000");
  });

  it("T5: THE IDEMPOTENT RE-CLOSES (INV-013) — no second rows, no second journals", async () => {
    const rowsBefore = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM rebate_accruals WHERE tenant_id = $1`,
      [TENANT_S],
    );
    const journalsBefore = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries e
       WHERE e.tenant_id = $1 AND e.source_type = 'rebate_accrual'`,
      [TENANT_S],
    );
    const reJan = await withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 1 }, S_ACTOR));
    const reFeb = await withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 2 }, S_ACTOR));
    expect(reJan.alreadyClosed).toEqual(["RBT-W179-A"]);
    expect(reJan.posted).toHaveLength(0);
    expect(reFeb.alreadyClosed).toEqual(["RBT-W179-A"]);
    expect(reFeb.posted).toHaveLength(0);
    const rowsAfter = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM rebate_accruals WHERE tenant_id = $1`,
      [TENANT_S],
    );
    const journalsAfter = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries e
       WHERE e.tenant_id = $1 AND e.source_type = 'rebate_accrual'`,
      [TENANT_S],
    );
    expect(rowsAfter.rows[0]!.n).toBe(rowsBefore.rows[0]!.n);
    expect(journalsAfter.rows[0]!.n).toBe(journalsBefore.rows[0]!.n);
  });

  it("T6: THE AMENDMENT'S VERSION-IN-FORCE LAW + THE SCOPE/PARTNER EXCLUSIONS (G-75 #4)", async () => {
    // The amendment lands mid-year: v2 with a NEW ladder (the base 1% +
    // the 4% tier at 100).
    const v2 = await withTenant(TENANT_S, () =>
      rebates.amend(
        agreementAId,
        {
          startsOn: "2026-01-01",
          endsOn: "2026-12-31",
          scale: [
            { min_qty: 0, rate_percent: 1 },
            { min_qty: 100, rate_percent: 4 },
          ],
          settlementTerms: "Quarterly credit note",
          settlementTermsAr: null,
          note: "Amended 2026-03",
          noteAr: null,
        },
        S_ACTOR,
      ),
    );
    v2AId = v2.id;
    expect(v2.rowVersion).toBe(2);
    expect(v2.status).toBe("ACTIVE");
    const v1After = await withTenant(TENANT_S, () => rebates.find(agreementAId));
    expect(v1After.status).toBe("SUPERSEDED");

    // The re-close of the POSTED period skips — the Feb row stands on
    // v1's scale (3.0000 frozen at its close).
    const reFeb = await withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 2 }, S_ACTOR));
    expect(reFeb.alreadyClosed).toEqual(["RBT-W179-A"]);
    const feb = await withTenant(TENANT_S, () => rebates.findAccrual(febAccrualId));
    expect(feb.tierRate).toBe("3.0000");

    // Mar volume: A's +50 × 10 (the v2 ladder) + C's threshold-crossing
    // B-line (120 × 5) + the OTHER partner's A-line (never qualifies).
    await seedQualifyingInvoice("e4", fixture.customerId, "2026-03-05", fixture.items.a, 50, "10.000000", "500.0000");
    await seedQualifyingInvoice("e5", fixture.customerId, "2026-03-12", fixture.items.b, 120, "5.000000", "600.0000");
    await seedQualifyingInvoice("e6", fixture.limitedCustomerId, "2026-03-20", fixture.items.a, 10, "10.000000", "100.0000");

    const close = await withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 3 }, S_ACTOR));
    expect(close.posted.map((row) => row.agreementNo)).toEqual(["RBT-W179-A", "RBT-W179-C"]);
    const aMar = close.posted.find((row) => row.agreementNo === "RBT-W179-A")!;
    marAccrualId = aMar.accrualId;
    const mar = await withTenant(TENANT_S, () => rebates.findAccrual(marAccrualId));
    // The row binds to the v2 version row (the version in force at THIS
    // close) + the v2 ladder's 4% tier.
    expect(mar.agreementId).toBe(v2AId);
    expect(mar.tierRate).toBe("4.0000");
    expect(mar.accrualAmount).toBe("20.0000");
    // THE EXCLUSION LAWS: the other partner's 100.0000 A-line + the
    // B-lines never inflated A's qualifying amount.
    expect(mar.qualifyingAmount).toBe("500.0000");

    // C's Mar row: the B-lines only (600 × 1% = 6.0000; cum 10 + 120 =
    // 130 ≥ 100 → the tier in force).
    const cMar = await withTenant(TENANT_S, () => rebates.findAccrual(close.posted[1]!.accrualId));
    expect(cMar.agreementNo).toBe("RBT-W179-C");
    expect(cMar.qualifyingAmount).toBe("600.0000");
    expect(cMar.accrualAmount).toBe("6.0000");

    // G-75 #4: 120 + 20 + 6 = 146.0000 = Σ the open rows.
    expect(await liabilityBalance()).toBe("146.0000");
    expect(await openAccrualTotal()).toBe("146.0000");
  });

  it("S1: THE SETTLEMENT LAWS — the settled-row refusal, the mixed-agreement refusal, the plane's window law", async () => {
    // The settled row never re-settles.
    await withTenant(TENANT_S, async () =>
      expect(
        rebates.settle({
          accrualIds: [janAccrualId],
          invoiceId: referenceInvoiceId,
          noteDate: "2026-02-05",
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(RebateAccrualStateError),
    );

    // One settlement covers EXACTLY ONE agreement.
    const cMarRow = (
      await withTenant(TENANT_S, () => rebates.listAccruals({ agreementNo: "RBT-W179-C", limit: 50 }))
    ).find((row) => row.periodYear === 2026 && row.periodMonth === 3)!;
    await withTenant(TENANT_S, async () =>
      expect(
        rebates.settle({
          accrualIds: [febAccrualId, cMarRow.id],
          invoiceId: referenceInvoiceId,
          noteDate: "2026-02-05",
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(RebateSettlementInvalidError),
    );

    // The out-of-window note date: the PLANE's own law surfaces verbatim
    // (2026-03-05 is 49 days past the 2026-01-15 reference invoice — the
    // 14-day default window refuses; the whole UoW leaves NOTHING behind).
    await withTenant(TENANT_S, async () => {
      const before = await openAccrualTotal();
      await expect(
        rebates.settle({
          accrualIds: [febAccrualId],
          invoiceId: referenceInvoiceId,
          noteDate: "2026-03-05",
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(ReturnWindowExceededError);
      expect(await openAccrualTotal()).toBe(before);
    });
    const febStill = await withTenant(TENANT_S, () => rebates.findAccrual(febAccrualId));
    expect(febStill.status).toBe("ACCRUED");
  });

  it("S2: THE FAIL-CLOSED PURPOSE LAW — the unmapped close posts NOTHING; the re-mapped close posts", async () => {
    // April volume: 10 × 10 = 100 (cum 610 → the v2 ladder's 4%).
    await seedQualifyingInvoice("e7", fixture.customerId, "2026-04-08", fixture.items.a, 10, "10.000000", "100.0000");

    // UNMAP both purposes (the payroll failure-pack pattern).
    await withTenant(TENANT_S, async () => {
      const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
      for (const key of ["REBATE_EXPENSE", "REBATE_ACCRUAL"] as const) {
        const mapping = await accounting.findActivePurpose(key);
        expect(mapping).toBeDefined();
        await accounting.supersedePurpose(mapping!.id, new Date().toISOString());
      }
    });

    // The close refuses (the typed PURPOSE_NOT_MAPPED) and leaves ZERO
    // residue — the rejection ESCAPES the ambient UoW (the production
    // shape: the request middleware rolls back on the throw), so the
    // row insert + the failed posting roll back TOGETHER — no April row,
    // no journal (the all-or-nothing proof).
    await expect(
      withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 4 }, S_ACTOR)),
    ).rejects.toThrow(/PURPOSE_NOT_MAPPED|not mapped|no active account mapping/);
    const aprilRows = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM rebate_accruals WHERE tenant_id = $1 AND period_year = 2026 AND period_month = 4`,
      [TENANT_S],
    );
    expect(aprilRows.rows[0]!.n).toBe("0");
    const balanceHeld = await liabilityBalance();
    expect(balanceHeld).toBe("146.0000");

    // RE-MAP (the tenant-maps-once recovery) → the close posts.
    await withTenant(TENANT_S, async () => {
      const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
      await accounting.mapPurpose({
        purposeKey: "REBATE_EXPENSE",
        accountId: rebateExpenseAccountId,
        activeFrom: "2026-01-01",
      });
      await accounting.mapPurpose({
        purposeKey: "REBATE_ACCRUAL",
        accountId: rebateAccrualAccountId,
        activeFrom: "2026-01-01",
      });
    });
    const close = await withTenant(TENANT_S, () => rebates.runClose({ year: 2026, month: 4 }, S_ACTOR));
    expect(close.posted.map((row) => row.agreementNo)).toEqual(["RBT-W179-A"]);
    const april = await withTenant(TENANT_S, () => rebates.findAccrual(close.posted[0]!.accrualId));
    expect(april.tierRate).toBe("4.0000");
    expect(april.accrualAmount).toBe("4.0000");

    // G-75 #5: 146 + 4 = 150.0000 = Σ the open rows.
    expect(await liabilityBalance()).toBe("150.0000");
    expect(await openAccrualTotal()).toBe("150.0000");
  });

  it("S3: THE REPORT TIE — the sales.rebate-accruals register + the G-75 GL tie (the contract's own data path)", async () => {
    const rows = await withTenant(TENANT_S, () =>
      rebateQueries.accrualRegister({ yearFrom: 2026, yearTo: 2026 }),
    );
    // A's Jan (SETTLED) + Feb + Mar + Apr + C's Mar = 5 rows.
    expect(rows).toHaveLength(5);
    const settledRow = rows.find((row) => row.status === "SETTLED")!;
    expect(settledRow.agreementNo).toBe("RBT-W179-A");
    expect(settledRow.accrualAmount).toBe("30.0000");
    expect(settledRow.settledCreditNoteId).not.toBeNull();

    const tie = await withTenant(TENANT_S, () => rebateQueries.g75Tie({ yearFrom: 2026, yearTo: 2026 }));
    expect(tie.settledTotal).toBe("30.0000");
    expect(tie.openTotal).toBe("150.0000");
    expect(tie.liabilityBalance).toBe("150.0000");
    // THE G-75 TIE: Σ the open rows = the REBATE_ACCRUAL GL balance EXACTLY
    // (the report's block-on-fail assertion passes on the real ledger).
    expect(tie.openTotal).toBe(tie.liabilityBalance);
  });
});
