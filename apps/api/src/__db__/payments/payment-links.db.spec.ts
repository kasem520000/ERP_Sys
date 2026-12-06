import { beforeAll, afterAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { salesInvoices, S_SALES, TENANT_S } from "../sales/fixtures";
import * as salesStore from "../../modules/sales/infrastructure/sales.store";
import { PaymentRedirectController } from "../../modules/payments/presentation/payment-redirect.controller";
import {
  PaymentLinkAlreadyIssuedError,
  PaymentLinkInvoiceNotFoundError,
  PaymentLinkInvoiceNotPostableError,
  PaymentLinkNotFoundError,
  PaymentLinkProviderUnknownError,
  PaymentLinkRecipientInvalidError,
  PaymentLinkRecipientMissingError,
  PaymentLinkStateInvalidError,
  PaymentLinkTokenInvalidError,
} from "../../modules/payments/domain/payment-link-errors";
import {
  PAYMENT_LINK_REDIRECT_PATH,
  effectiveLinkStatus,
} from "../../modules/payments/application/payment-links";
import {
  fakeProvider,
  buildPaymentLinksService,
  setupPaymentsFixture,
  PAY_ACTOR,
  type PaymentsFixture,
} from "./fixtures";

/**
 * PHASE-056 (W-100 — T-05, D-09) · the payment-links DB suite — the link
 * lifecycle over real PostgreSQL through the app-role services:
 *
 * - THE LADDER: ISSUED at issue (the invoice floors + the PL- official
 *   number + the fake authority's hosted page — the documented-shape
 *   harness) → the standing-live floor (never stacked live links) →
 *   CANCELLED ⇔ (cancelled_at + cancelled_by) with the typed refusals on
 *   re-cancel/PAID → the re-issue after cancellation.
 * - THE EXPIRY: the runtime EXPIRED reading (a backdated expires_at reads
 *   EXPIRED; the stored row STAYS ISSUED — never a second stored
 *   transition).
 * - THE REDIRECT: the pre-GUC token resolution (the 0170 projection —
 *   one globally-unique token resolves to exactly one row; unknown and
 *   malformed tokens render identically) + the 302 to the provider's
 *   hosted page.
 * - THE DELIVERY: the 041 channels through the outbox (source_type
 *   'PAYMENT_LINK' + source_id = the link — the D-09 delivery-evidence
 *   seam) + the partner's primary contact resolution + the typed
 *   recipient refusals.
 *
 * Runs on the shared sales tenant S with DEDICATED partners (S-CUST-PAY /
 * S-CUST-PAYNC — the outbox spec's discipline verbatim); deterministic
 * dates sit in FY2026 outside every PERIOD_LOCKED pack.
 */

const P_INVOICE_DATE = "2026-06-01";
const P_DUE_DATE = "2026-06-20";

const service = buildPaymentLinksService();

let fixture: PaymentsFixture;
let postedInvoiceId = "";
let draftInvoiceId = "";

interface OutboundRow {
  id: string;
  channel: string;
  status: string;
  recipient: string;
  template_key: string;
  module: string;
  source_type: string | null;
  source_id: string | null;
  subject: string | null;
  body_snapshot: string;
  payload: { whatsappTemplateName: string | null } | null;
}

async function outboundRowsFor(linkId: string): Promise<OutboundRow[]> {
  const su = await superuserClient();
  const result = await su.query<OutboundRow>(
    `SELECT id, channel, status, recipient, template_key, module, source_type,
            source_id, subject, body_snapshot, payload
     FROM outbound_messages WHERE source_type = 'PAYMENT_LINK' AND source_id = $1
     ORDER BY created_at`,
    [linkId],
  );
  await su.end();
  return result.rows;
}

async function rawLinkRow(linkId: string): Promise<{
  status: string;
  expires_at: string;
  paid_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  last_delivery_channel: string | null;
  link_no: string;
}> {
  const su = await superuserClient();
  const result = await su.query(
    `SELECT status, expires_at, paid_at, cancelled_at, cancelled_by,
            last_delivery_channel, link_no
     FROM payment_links WHERE id = $1`,
    [linkId],
  );
  await su.end();
  return result.rows[0] as never;
}

/** A freshly POSTED invoice for the dedicated pay customer (the dunning substrate shape). */
async function postedInvoice(note: string, amount: string): Promise<string> {
  const created = await withTenant(TENANT_S, () =>
    salesInvoices.create({
      branchId: fixture.sales.branchId,
      customerId: fixture.payCustomerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: P_INVOICE_DATE,
      dueDate: P_DUE_DATE,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note,
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.sales.gl.serviceAccount,
          deliveryLineId: null,
          description: "payment links substrate charge",
          descriptionAr: null,
          qty: "1",
          unitPrice: amount,
          discountAmount: null,
          taxCodeId: fixture.sales.taxCodeIds.notSubject,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    }),
  );
  return created.id;
}

beforeAll(async () => {
  ensureTestDb();
  fixture = await setupPaymentsFixture();
  postedInvoiceId = await withTenant(TENANT_S, async () => {
    const id = await postedInvoice("pay link substrate", "250.00");
    await salesInvoices.submit(id, S_SALES);
    await salesInvoices.approve(id, PAY_ACTOR, false);
    await salesInvoices.post(id, PAY_ACTOR);
    return id;
  });
  draftInvoiceId = await withTenant(
    TENANT_S,
    () => postedInvoice("pay link draft substrate", "120.00"),
  );
});

afterAll(async () => {
  // No standing resources: the rows live on the shared tenant's ledger.
});

describe("PHASE-056 W-100: the link lifecycle (D-09's ladder)", () => {
  it("issues a link on a POSTED invoice: the PL- number, the 64-hex token, the provider's hosted page", async () => {
    const link = await withTenant(TENANT_S, () =>
      service.createLink({
        invoiceId: postedInvoiceId,
        providerId: "sandbox",
        description: null,
        descriptionAr: null,
        actorId: PAY_ACTOR,
      }),
    );
    expect(link.status).toBe("ISSUED");
    expect(link.linkNo).toMatch(/^PL-[0-9]{4}-[0-9]{6}$/);
    expect(link.linkToken).toMatch(/^[a-f0-9]{64}$/);
    expect(link.providerId).toBe("sandbox");
    expect(link.providerRef).toMatch(/^fkinv_/);
    expect(link.url).toMatch(/^https:\/\/checkout\.fake-authority\.test\/invoices\//);
    // The platform's canonical 4-dp money shape (MONEY4 — SAR 4dp in the
    // platform convention; the wire minor-unit conversion rides the adapter).
    expect(link.amount).toBe("250.0000");
    expect(link.currencyCode.trim()).toBe("SAR");
    expect(link.paidAt).toBeNull();
    expect(link.cancelledAt).toBeNull();
    // The fake authority recorded the documented invoice object (the harness's own register).
    expect(fakeProvider.invoices.has(link.providerRef)).toBe(true);
    // The 30-day documented expiry window (D-09's constant).
    const ttlDays =
      (Date.parse(link.expiresAt) - Date.parse(link.createdAt)) / (24 * 60 * 60 * 1000);
    expect(ttlDays).toBeGreaterThanOrEqual(29.9);
    expect(ttlDays).toBeLessThanOrEqual(30.1);
  });

  it("refuses a second LIVE link for the same invoice+provider (the never-stacked floor)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        service.createLink({
          invoiceId: postedInvoiceId,
          providerId: "sandbox",
          description: null,
          descriptionAr: null,
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkAlreadyIssuedError);
  });

  it("refuses unknown invoices (404 parity) and non-POSTED invoices (the collection floor)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        service.createLink({
          invoiceId: "00000000-0000-4000-8000-0000000000f1",
          providerId: "sandbox",
          description: null,
          descriptionAr: null,
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkInvoiceNotFoundError);
    await expect(
      withTenant(TENANT_S, () =>
        service.createLink({
          invoiceId: draftInvoiceId,
          providerId: "sandbox",
          description: null,
          descriptionAr: null,
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkInvoiceNotPostableError);
  });

  it("refuses providers outside the registry (the DR-002 closed set)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        service.createLink({
          invoiceId: postedInvoiceId,
          providerId: "moyasar",
          description: null,
          descriptionAr: null,
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkProviderUnknownError);
  });

  it("cancels: CANCELLED ⇔ (cancelled_at + cancelled_by); re-cancel and PAID refuse typed", async () => {
    // The cancel on the STANDING link (the one issued in the first arm —
    // the ladder's own subject).
    const standing = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 10 }),
    );
    const subject = standing.find((row) => row.status === "ISSUED");
    expect(subject).toBeDefined();
    if (subject === undefined) return;

    const cancelled = await withTenant(TENANT_S, () =>
      service.cancelLink({ linkId: subject.id, actorId: PAY_ACTOR }),
    );
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.cancelledAt).not.toBeNull();
    expect(cancelled.cancelledBy).toBe(PAY_ACTOR);

    // The re-cancel refuses typed (the ladder's terminal state).
    await expect(
      withTenant(TENANT_S, () =>
        service.cancelLink({ linkId: subject.id, actorId: PAY_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkStateInvalidError);

    // The shape CHECK's own proof: CANCELLED ⇔ (cancelled_at + cancelled_by).
    const raw = await rawLinkRow(subject.id);
    expect(raw.status).toBe("CANCELLED");
    expect(raw.cancelled_at).not.toBeNull();
    expect(raw.cancelled_by).toBe(PAY_ACTOR);

    // A PAID link refuses typed (the provider event's own record — W-101's
    // reflection, simulated by the raw row flip).
    const reissued = await withTenant(TENANT_S, () =>
      service.createLink({
        invoiceId: postedInvoiceId,
        providerId: "sandbox",
        description: null,
        descriptionAr: null,
        actorId: PAY_ACTOR,
      }),
    );
    const su = await superuserClient();
    await su.query(
      `UPDATE payment_links SET status = 'PAID', paid_at = now()
       WHERE id = $1`,
      [reissued.id],
    );
    await su.end();
    await expect(
      withTenant(TENANT_S, () =>
        service.cancelLink({ linkId: reissued.id, actorId: PAY_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkStateInvalidError);
  });

  it("re-issues after cancellation (a NEW row, a new token — the ladder never reuses)", async () => {
    // The register at this point: link A CANCELLED, link B flipped PAID —
    // no LIVE link stands; the re-issue succeeds on the SAME invoice.
    const linkC = await withTenant(TENANT_S, () =>
      service.createLink({
        invoiceId: postedInvoiceId,
        providerId: "sandbox",
        description: null,
        descriptionAr: null,
        actorId: PAY_ACTOR,
      }),
    );
    expect(linkC.status).toBe("ISSUED");
    expect(linkC.linkToken).toMatch(/^[a-f0-9]{64}$/);
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const issued = links.filter((row) => row.status === "ISSUED");
    expect(issued.length).toBe(1);
    expect(issued[0]!.id).toBe(linkC.id);
  });
});

describe("PHASE-056 W-100: the expiry (the runtime EXPIRED reading — never a stored transition)", () => {
  it("a lapsed link reads EXPIRED at the redirect and refuses cancellation; the stored row stays ISSUED", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const live = links.find((row) => row.status === "ISSUED");
    expect(live).toBeDefined();
    if (live === undefined) return;

    // Backdate the expiry (the raw row's own field — the runtime reading's
    // own substrate).
    const su = await superuserClient();
    await su.query(`UPDATE payment_links SET expires_at = now() - interval '1 day' WHERE id = $1`, [
      live.id,
    ]);
    await su.end();

    // The redirect reads EXPIRED (typed refusal, current: EXPIRED).
    await expect(service.resolveForRedirect(live.linkToken)).rejects.toMatchObject({
      code: "PAYMENT_LINK_STATE_INVALID",
      details: { current: "EXPIRED" },
    });
    // The cancellation refuses (current: EXPIRED — the runtime reading).
    await expect(
      withTenant(TENANT_S, () =>
        service.cancelLink({ linkId: live.id, actorId: PAY_ACTOR }),
      ),
    ).rejects.toMatchObject({
      code: "PAYMENT_LINK_STATE_INVALID",
      details: { current: "EXPIRED" },
    });
    // THE LAW: the stored row STAYS ISSUED (EXPIRED is never a second
    // stored transition — 0165's own comment).
    const raw = await rawLinkRow(live.id);
    expect(raw.status).toBe("ISSUED");
    // The pure fold agrees with the service's reading.
    expect(effectiveLinkStatus({ status: "ISSUED", expiresAt: raw.expires_at })).toBe("EXPIRED");

    // Restore the live window (the register's own discipline — the later
    // arms need a live link).
    const su2 = await superuserClient();
    await su2.query(
      `UPDATE payment_links SET expires_at = now() + interval '25 days' WHERE id = $1`,
      [live.id],
    );
    await su2.end();
  });
});

describe("PHASE-056 W-100: the hosted-checkout redirect (the pre-GUC token resolution)", () => {
  it("resolves the token pre-GUC (no tenant scope) and 302s to the provider's hosted page", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const live = links.find((row) => row.status === "ISSUED");
    expect(live).toBeDefined();
    if (live === undefined) return;

    // PRE-GUC: the resolution runs on the base connection (the 0170
    // projection — the tenant is the resolution's OUTPUT).
    const resolved = await service.resolveForRedirect(live.linkToken);
    expect(resolved.tenantId).toBe(TENANT_S);
    expect(resolved.link.url).toBe(live.url);
    expect(resolved.link.invoice_id).toBe(postedInvoiceId);

    // The controller's 302 (the agency-portal in-process pattern).
    const controller = new PaymentRedirectController(service);
    let redirectCode = 0;
    let redirectUrl = "";
    await controller.redirect(live.linkToken, {
      redirect: (code: number, url: string) => {
        redirectCode = code;
        redirectUrl = url;
      },
    } as never);
    expect(redirectCode).toBe(302);
    expect(redirectUrl).toBe(live.url);
  });

  it("renders unknown and malformed tokens identically (no existence oracle — A7 parity)", async () => {
    await expect(service.resolveForRedirect("ab".repeat(32))).rejects.toBeInstanceOf(
      PaymentLinkTokenInvalidError,
    );
    await expect(service.resolveForRedirect("not-a-token")).rejects.toBeInstanceOf(
      PaymentLinkTokenInvalidError,
    );
    const controller = new PaymentRedirectController(service);
    await expect(controller.redirect("malformed-token", {} as never)).rejects.toBeInstanceOf(
      PaymentLinkTokenInvalidError,
    );
  });

  it("refuses a CANCELLED link's token typed (the merchant's own record)", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const cancelled = links.find((row) => row.status === "CANCELLED");
    expect(cancelled).toBeDefined();
    if (cancelled === undefined) return;
    await expect(service.resolveForRedirect(cancelled.linkToken)).rejects.toMatchObject({
      code: "PAYMENT_LINK_STATE_INVALID",
      details: { current: "CANCELLED" },
    });
  });
});

describe("PHASE-056 W-100: the secure delivery (the 041 channels on the template-catalog)", () => {
  it("delivers over EMAIL: the outbox row IS the evidence (PAYMENT_LINK + the link id + the token-bearing URL)", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const live = links.find((row) => row.status === "ISSUED");
    expect(live).toBeDefined();
    if (live === undefined) return;

    const delivered = await withTenant(TENANT_S, () =>
      service.deliverLink({
        linkId: live.id,
        channel: "EMAIL",
        locale: "ar",
        actorId: PAY_ACTOR,
      }),
    );
    expect(delivered.recipient).toBe("ap@payments-customer.test");
    expect(delivered.link.lastDeliveryChannel).toBe("EMAIL");

    const rows = await outboundRowsFor(live.id);
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.channel).toBe("EMAIL");
    expect(row.status).toBe("QUEUED");
    expect(row.template_key).toBe("payments.link");
    expect(row.module).toBe("payments");
    expect(row.source_type).toBe("PAYMENT_LINK");
    expect(row.source_id).toBe(live.id);
    expect(row.subject).toContain("SAL-");
    // THE SECURE LINK: the delivered body carries the token-bearing
    // platform URL (the 302 redirect — never the raw provider URL alone).
    expect(row.body_snapshot).toContain(`${PAYMENT_LINK_REDIRECT_PATH}/${live.linkToken}`);
    expect(row.body_snapshot).toContain("250.00");
  });

  it("delivers over WHATSAPP: the approved-template shape + the positional params", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const live = links.find((row) => row.status === "ISSUED");
    if (live === undefined) throw new Error("the live link vanished between arms");
    const delivered = await withTenant(TENANT_S, () =>
      service.deliverLink({
        linkId: live.id,
        channel: "WHATSAPP",
        locale: "ar",
        actorId: PAY_ACTOR,
      }),
    );
    expect(delivered.recipient).toBe("+966501220001");
    expect(delivered.link.lastDeliveryChannel).toBe("WHATSAPP");
    const rows = await outboundRowsFor(live.id);
    expect(rows.length).toBe(2); // the EMAIL arm + this one
    const whatsappRow = rows.find((row) => row.channel === "WHATSAPP");
    expect(whatsappRow).toBeDefined();
    if (whatsappRow === undefined) return;
    expect(whatsappRow.payload?.whatsappTemplateName).toBe("payments.link");
  });

  it("the explicit recipient override rides the channel's shape floor (typed refusals)", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const live = links.find((row) => row.status === "ISSUED");
    if (live === undefined) throw new Error("the live link vanished between arms");
    await expect(
      withTenant(TENANT_S, () =>
        service.deliverLink({
          linkId: live.id,
          channel: "EMAIL",
          recipient: "not-an-email",
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkRecipientInvalidError);
    await expect(
      withTenant(TENANT_S, () =>
        service.deliverLink({
          linkId: live.id,
          channel: "SMS",
          recipient: "966501220001",
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkRecipientInvalidError);
    // A VALID override lands (SMS to the E.164 shape).
    const sms = await withTenant(TENANT_S, () =>
      service.deliverLink({
        linkId: live.id,
        channel: "SMS",
        recipient: "+966509990001",
        actorId: PAY_ACTOR,
      }),
    );
    expect(sms.recipient).toBe("+966509990001");
  });

  it("refuses typed when no recipient is on file (the register never fabricates a send)", async () => {
    // A POSTED invoice for the NO-CONTACT customer.
    const invoiceId = await withTenant(TENANT_S, async () => {
      const created = await salesInvoices.create({
        branchId: fixture.sales.branchId,
        customerId: fixture.noContactCustomerId,
        salesRepId: null,
        kind: "CREDIT",
        invoiceDate: P_INVOICE_DATE,
        dueDate: P_DUE_DATE,
        currencyCode: "SAR",
        exchangeRate: null,
        orderId: null,
        deliveryId: null,
        warehouseId: null,
        cashAccountId: null,
        note: "no-contact substrate",
        noteAr: null,
        actorId: S_SALES,
        lines: [
          {
            itemId: null,
            accountId: fixture.sales.gl.serviceAccount,
            deliveryLineId: null,
            description: "no-contact charge",
            descriptionAr: null,
            qty: "1",
            unitPrice: "80.00",
            discountAmount: null,
            taxCodeId: fixture.sales.taxCodeIds.notSubject,
            batchId: null,
            serialIds: null,
            note: null,
          },
        ],
      });
      await salesInvoices.submit(created.id, S_SALES);
      await salesInvoices.approve(created.id, PAY_ACTOR, false);
      await salesInvoices.post(created.id, PAY_ACTOR);
      return created.id;
    });
    const link = await withTenant(TENANT_S, () =>
      service.createLink({
        invoiceId,
        providerId: "sandbox",
        description: null,
        descriptionAr: null,
        actorId: PAY_ACTOR,
      }),
    );
    await expect(
      withTenant(TENANT_S, () =>
        service.deliverLink({
          linkId: link.id,
          channel: "EMAIL",
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkRecipientMissingError);
  });

  it("refuses delivery on dead links typed (cancelled/lapsed)", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const cancelled = links.find((row) => row.status === "CANCELLED");
    expect(cancelled).toBeDefined();
    if (cancelled === undefined) return;
    await expect(
      withTenant(TENANT_S, () =>
        service.deliverLink({
          linkId: cancelled.id,
          channel: "EMAIL",
          actorId: PAY_ACTOR,
        }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkStateInvalidError);
    await expect(
      withTenant(TENANT_S, () =>
        service.deliverLink({ linkId: "00000000-0000-4000-8000-0000000000f2", channel: "EMAIL", actorId: null }),
      ),
    ).rejects.toBeInstanceOf(PaymentLinkNotFoundError);
  });
});

describe("PHASE-056 W-100: the tenant isolation floor (the definer's own law)", () => {
  it("the token resolves EXACTLY its own row across tenants (the global unique floor)", async () => {
    const links = await withTenant(TENANT_S, () =>
      service.listLinks({ invoiceId: postedInvoiceId, limit: 20 }),
    );
    const live = links.find((row) => row.status === "ISSUED");
    if (live === undefined) throw new Error("the live link vanished between arms");
    // The global uniqueness: a full-table count by token resolves ONE row
    // (the uq_payment_links_token index's own floor).
    const su = await superuserClient();
    const count = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM payment_links WHERE link_token = $1`,
      [live.linkToken],
    );
    await su.end();
    expect(count.rows[0]?.n).toBe("1");
    // The RLS floor: the app role sees the row ONLY inside the tenant scope
    // (the raw read through the store is withTenant-scoped by construction;
    // the definer projection serves the pre-GUC face).
    const invoice = await withTenant(TENANT_S, () =>
      salesStore.findSalesInvoiceById(postedInvoiceId),
    );
    expect(invoice?.id).toBe(postedInvoiceId);
  });
});
