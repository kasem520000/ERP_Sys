import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PosSaleService } from "../../modules/sales/application/pos-channel/pos-sale-service";
import {
  S_CASHIER,
  S_JAN,
  TENANT_S,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "../sales/fixtures";

/**
 * PHASE-061 (W-198 — T-06, dated 2026-12-13) ·
 * `e-receipts.db.spec` — THE E-RECEIPT DISPATCH SUITE (the acceptance #4's
 * own letter: "an e-receipt is dispatched by email and by WhatsApp
 * through the PHASE-041 channel ports with the checkout toggle honored;
 * dispatch records (status, retries, fallbacks) appear in the channel
 * message log"), against the REAL embedded PostgreSQL + the REAL
 * PosSaleService checkout + the REAL OutboxService (never a mocked seam):
 *
 * - E1 THE TOGGLE HONORED (EMAIL): a checkout with `eReceipt: "EMAIL"`
 *   over a partner with an email contact posts the sale + ONE outbox row
 *   carrying (source_type, source_id) = ('POS_E_RECEIPT', the invoice's
 *   id) — the delivery-evidence seam — QUEUED, template_key pos.e_receipt,
 *   the rendered subject/body carrying the invoice number + the total (the
 *   SAFE vocabulary only) + the communication_log timeline row + the
 *   dispatched audit row.
 * - E2 BOTH CHANNELS: `eReceipt: "BOTH"` over a partner with an email +
 *   an E.164 phone posts TWO outbox rows (EMAIL + WHATSAPP), each with its
 *   own recipient + the source pair.
 * - E3 THE MISSING-CONTACT SKIP: `eReceipt: "EMAIL"` over a partner with
 *   NO email on file posts the sale + the `pos.e_receipt_skipped` audit
 *   row + ZERO outbox rows (the honest skip — the sale never dies).
 * - E4 THE BEST-EFFORT LAW: a WHATSAPP send to a NON-E.164 phone
 *   ("0501234567") is refused at the enqueue's own validation — the
 *   `pos.e_receipt_failed` audit row records it, the sale STANDS, ZERO
 *   outbox rows (the deliberate degrade-the-feature-never-the-sale,
 *   disclosed).
 * - E5 THE TENANT DEFAULT (the D-15 re-bind): the
 *   `pos.e_receipt_default` settings row ("EMAIL") drives a sale with NO
 *   explicit toggle; the row's removal restores the fail-closed NONE
 *   default (the honest cleanup — the shared tenant never leaks the
 *   setting into the other suites).
 * - E6 THE NONE TOGGLE: the explicit NONE never enqueues (even with the
 *   contact on file).
 *
 * The dedicated fixtures (the partner S-CUST-ERC + the terminal ERC1)
 * never enter the other pos suites' corpora.
 */

let fixture: SalesFixture;
let posSales: PosSaleService;
let suClient: Client;
let terminalId = "";
let ercPartnerId = ""; // the contact-rich partner
let barePartnerId = ""; // the contact-free partner
let badPhonePartnerId = ""; // the non-E.164-phone partner

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

/** The outbox rows of one invoice (the delivery-evidence seam's own read). */
async function outboxRows(invoiceId: string): Promise<
  { channel: string; status: string; recipient: string; sourceType: string | null; templateKey: string; subject: string | null; body: string }[]
> {
  const result = await suClient.query<{
    channel: string;
    status: string;
    recipient: string;
    sourceType: string | null;
    templateKey: string;
    subject: string | null;
    body: string;
  }>(
    `SELECT channel, status, recipient, source_type AS "sourceType",
            template_key AS "templateKey", subject, body_snapshot AS body
     FROM outbound_messages
     WHERE tenant_id = $1 AND source_id = $2
     ORDER BY channel`,
    [TENANT_S, invoiceId],
  );
  return result.rows;
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  const { SalesInvoiceService } = await import("../../modules/sales/application/invoices");
  const { CreditNoteService } = await import("../../modules/sales/application/credit-notes");
  const { NumberingService } = await import("../../modules/accounting/application/numbering-service");
  const { TaxResolverService } = await import("../../modules/tax/application/tax-resolver-service");
  const numbering = new NumberingService(audit);
  const resolver = new TaxResolverService();
  posSales = new PosSaleService(
    audit,
    new SalesInvoiceService(audit, posting, numbering, resolver),
    new CreditNoteService(audit, posting, numbering, resolver),
  );
  suClient = await su();

  await withTenant(TENANT_S, async () => {
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const ensurePartner = async (code: string, name: string): Promise<string> => {
      const existing = await partnersStore.findPartnerByCode(code);
      if (existing !== undefined) return existing.id;
      return (
        await partnersStore.insertPartner({
          kind: "CUSTOMER", code, name, nameAr: null,
          taxNumber: null, creditLimit: null, creditTermsId: null, priceListId: null,
        })
      ).id;
    };
    ercPartnerId = await ensurePartner("S-CUST-ERC", "E-Receipt Customer");
    barePartnerId = await ensurePartner("S-CUST-ERC-B", "Bare E-Receipt Customer");
    badPhonePartnerId = await ensurePartner("S-CUST-ERC-P", "Bad-Phone E-Receipt Customer");

    // The contacts (the primary-first resolution's own corpus):
    //   ERC: an email + an E.164 phone (both channels dispatchable)
    //   ERC-P: a NON-E.164 phone ("0501234567" — the partner CHECK admits
    //          it; the outbox's own E.164 validation refuses it — the
    //          best-effort arm's own probe)
    await partnersStore.insertPartnerContact({
      partnerId: ercPartnerId,
      name: "Primary contact",
      phone: "+966501234567",
      email: "erc-customer@fixture.test",
      role: null,
      isPrimary: true,
    });
    await partnersStore.insertPartnerContact({
      partnerId: badPhonePartnerId,
      name: "Landline contact",
      phone: "0501234567",
      email: null,
      role: null,
      isPrimary: true,
    });

    // The dedicated terminal (independent of the W-196/W-197 suites').
    const { sql } = await import("drizzle-orm");
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const tx = requireTenantContext().tx!;
    const id = "dddddddd-0000-4000-8000-0000000000d4";
    await tx.execute(sql`
      INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id,
                                 warehouse_id, receipt_size, status)
      VALUES (${id}, erp.current_tenant_id(), 'ERC1', 'E-Receipt Terminal', ${fixture.branchId},
              ${fixture.cashAccountId}, ${fixture.warehouseId}, '80mm', 'ACTIVE')
      ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
    `);
    terminalId = id;
  });
}, 180_000);

describe("PHASE-061 W-198 the e-receipt dispatch (T-06)", () => {
  /** A minimal cash sale on the named customer. */
  async function cashSale(
    customerId: string,
    eReceipt: "NONE" | "EMAIL" | "WHATSAPP" | "BOTH" | undefined,
    receiptNo: string,
  ): Promise<string> {
    const result = await withTenant(TENANT_S, () =>
      posSales.submit({
        terminalId,
        customerId,
        lines: [{ itemId: fixture.items.a, qty: "1", unitPrice: "10.000000", taxCodeId: null }],
        tenders: [{ method: "CASH", amount: "10.0000" }],
        orderType: "COUNTER",
        eReceipt,
        actorId: S_CASHIER,
        invoiceDate: S_JAN,
        offlineReceiptNo: receiptNo,
      }),
    );
    return result.invoice.id;
  }

  it("E1: THE TOGGLE HONORED (EMAIL) — the outbox row IS the dispatch record (POS_E_RECEIPT × the invoice id, QUEUED, the safe vocabulary rendered)", async () => {
    const invoiceId = await cashSale(ercPartnerId, "EMAIL", "OFF-W198-E1");

    const rows = await outboxRows(invoiceId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      channel: "EMAIL",
      status: "QUEUED",
      recipient: "erc-customer@fixture.test",
      sourceType: "POS_E_RECEIPT",
      templateKey: "pos.e_receipt",
    });
    // THE SAFE VOCABULARY (the whitelist law): the rendered body carries
    // the customer's name + the invoice number + the date + the total —
    // never tender references, never card numbers.
    const invoice = await withTenant(TENANT_S, async () => {
      const salesStore = await import("../../modules/sales/infrastructure/sales.store");
      return salesStore.findSalesInvoiceById(invoiceId);
    });
    expect(rows[0]!.subject).toContain(invoice!.invoiceNo);
    expect(rows[0]!.body).toContain(invoice!.invoiceNo);
    expect(rows[0]!.body).toContain(invoice!.totalGross);
    expect(rows[0]!.body).toContain("E-Receipt Customer");

    // The channel message log (the acceptance's dispatch records): the
    // communication_log projection row for the partner-carrying send.
    const log = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM communication_log
       WHERE tenant_id = $1 AND outbound_message_id IN (
         SELECT id FROM outbound_messages WHERE source_id = $2
       )`,
      [TENANT_S, invoiceId],
    );
    expect(log.rows[0]!.n).toBe("1");

    // The dispatched audit row.
    const dispatched = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM audit_events
       WHERE tenant_id = $1 AND entity_id = $2 AND action = 'pos.e_receipt_dispatched'`,
      [TENANT_S, invoiceId],
    );
    expect(dispatched.rows[0]!.n).toBe("1");
  });

  it("E2: BOTH CHANNELS — one outbox row per channel, each with its own recipient + the shared source pair", async () => {
    const invoiceId = await cashSale(ercPartnerId, "BOTH", "OFF-W198-E2");

    const rows = await outboxRows(invoiceId);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.channel)).toEqual(["EMAIL", "WHATSAPP"]);
    expect(rows.every((row) => row.sourceType === "POS_E_RECEIPT" && row.status === "QUEUED")).toBe(true);
    const emailRow = rows.find((row) => row.channel === "EMAIL")!;
    const whatsappRow = rows.find((row) => row.channel === "WHATSAPP")!;
    expect(emailRow.recipient).toBe("erc-customer@fixture.test");
    expect(whatsappRow.recipient).toBe("+966501234567");
    // The WhatsApp send carries NO subject (the template-message shape).
    expect(whatsappRow.subject).toBeNull();
  });

  it("E3: THE MISSING-CONTACT SKIP — no email on file: the sale posts, the skip is audited, zero outbox rows", async () => {
    const invoiceId = await cashSale(barePartnerId, "EMAIL", "OFF-W198-E3");

    expect(await outboxRows(invoiceId)).toHaveLength(0);
    const skipped = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM audit_events
       WHERE tenant_id = $1 AND entity_id = $2 AND action = 'pos.e_receipt_skipped'`,
      [TENANT_S, invoiceId],
    );
    expect(skipped.rows[0]!.n).toBe("1");
    // The sale stands (the posted invoice + its journal).
    const invoice = await withTenant(TENANT_S, async () => {
      const salesStore = await import("../../modules/sales/infrastructure/sales.store");
      return salesStore.findSalesInvoiceById(invoiceId);
    });
    expect(invoice!.status).toBe("POSTED");
    expect(invoice!.postedJournalId).not.toBeNull();
  });

  it("E4: THE BEST-EFFORT LAW — the non-E.164 phone: the enqueue refuses, the failure is audited, the sale STANDS", async () => {
    const invoiceId = await cashSale(badPhonePartnerId, "WHATSAPP", "OFF-W198-E4");

    expect(await outboxRows(invoiceId)).toHaveLength(0);
    const failed = await suClient.query<{ after: unknown }>(
      `SELECT after FROM audit_events
       WHERE tenant_id = $1 AND entity_id = $2 AND action = 'pos.e_receipt_failed'`,
      [TENANT_S, invoiceId],
    );
    expect(failed.rows).toHaveLength(1);
    expect(failed.rows[0]!.after).toMatchObject({ channel: "WHATSAPP" });
    // THE SALE STANDS (the deliberate degrade-the-feature-never-the-sale).
    const invoice = await withTenant(TENANT_S, async () => {
      const salesStore = await import("../../modules/sales/infrastructure/sales.store");
      return salesStore.findSalesInvoiceById(invoiceId);
    });
    expect(invoice!.status).toBe("POSTED");
  });

  it("E5: THE TENANT DEFAULT (the D-15 re-bind) — the settings row drives the absent toggle; its removal restores the fail-closed NONE", async () => {
    // The tenant's default row (the D-15 honest re-bind: a tenant_settings
    // row, never a column).
    await suClient.query(
      `INSERT INTO tenant_settings (id, tenant_id, key, value)
       VALUES (gen_random_uuid(), $1, 'pos.e_receipt_default', '"EMAIL"'::jsonb)
       ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
      [TENANT_S],
    );
    try {
      // A sale with NO explicit toggle → the default fires.
      const defaulted = await cashSale(ercPartnerId, undefined, "OFF-W198-E5A");
      expect(await outboxRows(defaulted)).toHaveLength(1);
      expect((await outboxRows(defaulted))[0]!.channel).toBe("EMAIL");
    } finally {
      // The honest cleanup — the shared tenant never leaks the setting.
      await suClient.query(
        `DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'pos.e_receipt_default'`,
        [TENANT_S],
      );
    }
    // The row's removal restores the fail-closed NONE default.
    const closed = await cashSale(ercPartnerId, undefined, "OFF-W198-E5B");
    expect(await outboxRows(closed)).toHaveLength(0);
  });

  it("E6: THE NONE TOGGLE — the explicit NONE never enqueues, even with the contact on file", async () => {
    const invoiceId = await cashSale(ercPartnerId, "NONE", "OFF-W198-E6");
    expect(await outboxRows(invoiceId)).toHaveLength(0);
    const actions = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM audit_events
       WHERE tenant_id = $1 AND entity_id = $2 AND action LIKE 'pos.e_receipt_%'`,
      [TENANT_S, invoiceId],
    );
    expect(actions.rows[0]!.n).toBe("0"); // the honest no-op — zero audit noise
  });
});
