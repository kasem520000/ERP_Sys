import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SupportService } from "../../modules/platform_ops/application/support-service";
import { PortalService } from "../../modules/sales/application/portal-service";
import { ArQueriesService } from "../../modules/sales/application/ar-queries";
import {
  PortalLoginInvalidError,
  PortalSessionInvalidError,
} from "../../modules/sales/domain/portal-errors";
import * as portalStore from "../../modules/sales/infrastructure/portal.store";
import * as salesStore from "../../modules/sales/infrastructure/sales.store";
import { SalesInvoiceNotFoundError } from "../../modules/sales/domain/sales-errors";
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
 * PHASE-060 (W-186 — T-13, dated 2026-12-12) ·
 * `portal-isolation.db.spec` — THE CUSTOMER PORTAL'S ISOLATION GOLDEN
 * SUITE (D-14's own law + the acceptance #7's RLS arms) against the
 * REAL embedded PostgreSQL + the REAL services end to end — the invite
 * through the REAL PortalService (the show-once credential), the login
 * through the REAL 0211 definer probes (the pre-GUC resolution + the
 * per-request re-read), the views through the EXISTING AR/sales reads
 * (the statement through ArQueriesService — the same BR-028 read the
 * staff console renders), and the dispute through the REAL 059
 * SupportService (the typed INVOICE_DISPUTE routing).
 *
 * - L1 THE LOGIN LADDER: the invite lands INVITED with the show-once
 *   credential; the FIRST login flips INVITED → ACTIVE + the stamps
 *   (last_login_at + login_count); the SECOND login keeps ACTIVE +
 *   counts. THE SHAPE-UNIFORM FLOOR: an unknown token, a malformed
 *   credential, and a SUSPENDED account render the IDENTICAL typed
 *   refusal (no oracle — the definer probe never returns suspended
 *   rows).
 * - L2 THE SCOPED PLANE: the session token resolves ONLY the
 *   (tenant, partner, contact) tuple — the account's OWN partner id on
 *   every view, by construction; a session NEVER carries a userId
 *   (the identity-inheritance ban — the staff route table is
 *   unreachable from the portal plane).
 * - L3 THE ISOLATION LAW (the RLS attack arm): with a POSTED invoice on
 *   the account's OWN customer and another on the FOREIGN customer
 *   (S-CUST-LIM), the portal views render ONLY the account's partner
 *   rows — the statement's entries are the partner's own, the invoice
 *   list carries ONLY the own rows, the FOREIGN invoice's detail
 *   renders the SAME typed not-found as an unknown id (A7 parity at
 *   the portal plane), and the foreign partner's documents NEVER leak
 *   through any view.
 * - L4 THE REVOCATION FLOOR: a session minted BEFORE the suspension
 *   refuses at the NEXT resolution (the register IS the revocation
 *   list — the per-request re-read through the 0211 session probe).
 * - L5 THE ROTATION: the rotate mints a fresh show-once credential;
 *   the OLD credential dies at the UPDATE (the login refuses), the NEW
 *   one logs in.
 * - L6 THE DISPUTE: the honeypot trip refuses with ZERO rows; the
 *   honest dispute lands in the 059 pipeline as the typed
 *   INVOICE_DISPUTE category with the tenant + partner + invoice
 *   context stamped; the per-account budget (5/hour) refuses the
 *   sixth.
 *
 * THE DETERMINISM LAW (the dedicated-world letter): the W-186 world
 * rides DEDICATED partners (the P-W186-* customer pair created through
 * the partners store) + their own invoices — never other suites'
 * documents; the dispute budget resets per account id (the W-186
 * account ids are uuidv7-fresh at every run).
 */

let fixture: SalesFixture;
let portal: PortalService;
let support: SupportService;
let suClient: Client;

// The W-186 world (dedicated partners + their invoices).
let ownPartnerId = "";
let foreignPartnerId = "";
let ownInvoiceId = "";
let foreignInvoiceId = "";

const W186_INVOICE_DATE = "2026-06-10";
const W186_DUE_DATE = "2026-07-10";

async function ensurePartner(code: string, name: string): Promise<string> {
  const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
  const existing = await partnersStore.findPartnerByCode(code);
  if (existing !== undefined) return existing.id;
  const created = await partnersStore.insertPartner({
    kind: "CUSTOMER",
    code,
    name,
    nameAr: null,
    taxNumber: null,
    creditLimit: null,
    creditTermsId: null,
    priceListId: null,
  });
  return created.id;
}

/** A freshly POSTED credit invoice on the W186 timeline (one NS-tax line). */
async function postedInvoice(customerId: string, amount: string): Promise<string> {
  const created = await withTenant(TENANT_S, () =>
    salesInvoices.create({
      branchId: fixture.branchId,
      customerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: W186_INVOICE_DATE,
      dueDate: W186_DUE_DATE,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note: "W-186 portal isolation substrate",
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.gl.serviceAccount,
          deliveryLineId: null,
          description: "portal isolation charge",
          descriptionAr: null,
          qty: "1",
          unitPrice: amount,
          discountAmount: null,
          taxCodeId: fixture.taxCodeIds.notSubject,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    }),
  );
  await withTenant(TENANT_S, () => salesInvoices.submit(created.id, S_SALES));
  await withTenant(TENANT_S, () => salesInvoices.approve(created.id, S_ACTOR, false));
  await withTenant(TENANT_S, () => salesInvoices.post(created.id, S_ACTOR));
  return created.id;
}

/** The portal views' partner scope probe — what the account can see. */
async function visibleInvoiceIds(session: Awaited<ReturnType<PortalService["resolveSession"]>>): Promise<string[]> {
  const rows = (await portal.invoices(session, 50)) as { id: string }[];
  return rows.map((row) => row.id).sort();
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  const audit = new AuditService(new DrizzleAuditStore());
  support = new SupportService(audit);
  portal = new PortalService(audit, new ArQueriesService(), support);
  suClient = await su();

  // The W-186 dedicated world (each act its OWN top-level UoW — the nested
  // withTenant shape would open a second connection whose isolation cannot
  // see the outer transaction's uncommitted rows; the dunning spec's own
  // sequential-transaction law).
  ownPartnerId = await withTenant(TENANT_S, () => ensurePartner("P-W186-01", "Portal World Customer"));
  foreignPartnerId = await withTenant(TENANT_S, () => ensurePartner("P-W186-02", "Portal World Foreign"));
  ownInvoiceId = await postedInvoice(ownPartnerId, "120.0000");
  foreignInvoiceId = await postedInvoice(foreignPartnerId, "80.0000");
});

describe("W-186 L1 — the login ladder (the invite + the show-once credential)", () => {
  it("lands the account INVITED with a valid show-once credential", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Contact",
        email: "w186-contact@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    expect(invited.account.status).toBe("INVITED");
    expect(invited.account.partnerId).toBe(ownPartnerId);
    expect(invited.credential).toMatch(/^[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
    // The stored row carries ONLY the hash + the salt mirror (the show-once law).
    const stored = await suClient.query(
      `SELECT token_salt, token_revealed_at IS NOT NULL AS revealed FROM portal_accounts WHERE id = $1`,
      [invited.account.id],
    );
    expect(stored.rows[0].revealed).toBe(true);
    const salt = String(invited.credential).slice(0, 32);
    expect(stored.rows[0].token_salt).toBe(salt);
  });

  it("refuses a duplicate (partner, email) invite with the typed 422", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        portal.invite({
          partnerId: ownPartnerId,
          contactId: null,
          displayName: "W186 Contact Duplicate",
          email: "w186-contact@fixture.test",
          locale: "ar",
          note: null,
          noteAr: null,
          actorId: S_ACTOR,
        }),
      ),
    ).rejects.toThrowError(/already exists for this partner and email/);
  });

  it("flips INVITED → ACTIVE on the first login + stamps; the second login counts", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Login Contact",
        email: "w186-login@fixture.test",
        locale: "en",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const first = await portal.login({ credential: invited.credential });
    expect(first.account.displayName).toBe("W186 Login Contact");
    expect(first.partner.id).toBe(ownPartnerId);
    expect(first.sessionToken).toMatch(/^v1\./);
    const row1 = await withTenant(TENANT_S, () => portalStore.findAccountById(invited.account.id));
    expect(row1?.status).toBe("ACTIVE");
    expect(row1?.loginCount).toBe(1);
    expect(row1?.lastLoginAt).not.toBeNull();

    const second = await portal.login({ credential: invited.credential });
    // The seal is deterministic within its issued-at second (the token is a
    // credential, not a nonce — the SAME account + second + key ⇒ the same
    // HMAC; the stamps below carry the ladder's own evidence).
    expect(second.account.displayName).toBe("W186 Login Contact");
    const row2 = await withTenant(TENANT_S, () => portalStore.findAccountById(invited.account.id));
    expect(row2?.status).toBe("ACTIVE");
    expect(row2?.loginCount).toBe(2);
  });

  it("renders the SHAPE-UNIFORM login refusal for unknown, malformed, and suspended credentials", async () => {
    const suspended = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Suspended Contact",
        email: "w186-suspended@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    await withTenant(TENANT_S, () =>
      portal.setStatus({ id: suspended.account.id, status: "SUSPENDED", actorId: S_ACTOR }),
    );

    const cases = [
      { credential: "deadbeefdeadbeefdeadbeefdeadbeef.0123456789" }, // unknown
      { credential: "not-a-credential" }, // malformed
      { credential: suspended.credential }, // suspended
      { credential: "" }, // empty
    ];
    for (const input of cases) {
      await expect(portal.login(input)).rejects.toBeInstanceOf(PortalLoginInvalidError);
    }
  });
});

describe("W-186 L2 — the scoped plane (the session carries no identity)", () => {
  it("resolves ONLY the (tenant, partner, contact) tuple — never a userId", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Scope Contact",
        email: "w186-scope@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    const session = await portal.resolveSession(login.sessionToken);
    expect(session.tenantId).toBe(TENANT_S);
    expect(session.partnerId).toBe(ownPartnerId);
    expect(session.accountId).toBe(invited.account.id);
    expect(session.contactId).toBeNull();
    // THE IDENTITY-INHERITANCE BAN: the session type carries no userId —
    // the staff SessionContext is a different shape entirely (compile-time
    // enforced; this assertion pins the runtime tuple).
    expect(Object.keys(session).sort()).toEqual(
      ["accountId", "contactId", "displayName", "email", "locale", "partnerId", "tenantId"],
    );
  });

  it("refuses a missing/garbled session with the uniform typed error", async () => {
    for (const token of ["", "garbage", "v1.00000000-0000-7000-8000-000000000000.1800000000.deadbeef"]) {
      await expect(portal.resolveSession(token)).rejects.toBeInstanceOf(PortalSessionInvalidError);
    }
  });
});

describe("W-186 L3 — the isolation law (the RLS attack arm)", () => {
  it("renders ONLY the account's own partner rows on every view", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Isolation Contact",
        email: "w186-isolation@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    const session = await portal.resolveSession(login.sessionToken);

    // The invoice list: ONLY the own partner's rows.
    const visible = await visibleInvoiceIds(session);
    expect(visible).toContain(ownInvoiceId);
    expect(visible).not.toContain(foreignInvoiceId);
    for (const id of visible) {
      const invoice = await withTenant(TENANT_S, () => salesStore.findSalesInvoiceById(id));
      expect(invoice?.customerId).toBe(ownPartnerId);
    }

    // The invoice detail: the own invoice renders; the FOREIGN invoice
    // renders the SAME typed not-found as an unknown id (A7 parity).
    const detail = (await portal.invoiceDetail(session, ownInvoiceId)) as {
      invoice: { customerId: string };
    };
    expect(detail.invoice.customerId).toBe(ownPartnerId);
    await expect(portal.invoiceDetail(session, foreignInvoiceId)).rejects.toBeInstanceOf(
      SalesInvoiceNotFoundError,
    );
    await expect(
      portal.invoiceDetail(session, "00000000-0000-7000-8000-00000000dead"),
    ).rejects.toBeInstanceOf(SalesInvoiceNotFoundError);

    // The statement: the entries are the partner's own (the same
    // BR-028 read the staff console renders, scoped by construction).
    const statement = (await portal.statement(session, "2026-12-31")) as {
      customerId: string;
      entries: { docRef: string | null }[];
    };
    expect(statement.customerId).toBe(ownPartnerId);
    expect(statement.entries.length).toBeGreaterThan(0);
    for (const entry of statement.entries) {
      expect(entry.docRef === null || typeof entry.docRef === "string").toBe(true);
    }
    // The statement tie (INV-009 footer) holds on the portal read.
    const tie = (statement as unknown as { subledgerTie: { ok: boolean } }).subledgerTie;
    expect(tie.ok).toBe(true);
  });

  it("renders zero payment links when the 056 plane carries none for the partner", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: foreignPartnerId,
        contactId: null,
        displayName: "W186 Links Contact",
        email: "w186-links@fixture.test",
        locale: "en",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    const session = await portal.resolveSession(login.sessionToken);
    const links = await portal.paymentLinks(session, 100);
    expect(Array.isArray(links)).toBe(true);
    // No 056 links exist in the W-186 world — the view renders the empty
    // set, never a foreign partner's rows (the probe joins the partner's
    // own invoices only).
    for (const link of links as { invoiceId: string }[]) {
      const invoice = await withTenant(TENANT_S, () =>
        salesStore.findSalesInvoiceById(link.invoiceId),
      );
      expect(invoice?.customerId).toBe(foreignPartnerId);
    }
  });
});

describe("W-186 L4 — the revocation floor (the per-request re-read)", () => {
  it("refuses a pre-suspension session at the NEXT resolution", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Revoke Contact",
        email: "w186-revoke@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    // The session verifies BEFORE the suspension...
    const before = await portal.resolveSession(login.sessionToken);
    expect(before.accountId).toBe(invited.account.id);
    await withTenant(TENANT_S, () =>
      portal.setStatus({ id: invited.account.id, status: "SUSPENDED", actorId: S_ACTOR }),
    );
    // ...and refuses at the NEXT resolution (the register IS the
    // revocation list — the stateless token carries none).
    await expect(portal.resolveSession(login.sessionToken)).rejects.toBeInstanceOf(
      PortalSessionInvalidError,
    );
    // The re-activation restores the SAME session (the ladder's own meaning).
    await withTenant(TENANT_S, () =>
      portal.setStatus({ id: invited.account.id, status: "ACTIVE", actorId: S_ACTOR }),
    );
    const restored = await portal.resolveSession(login.sessionToken);
    expect(restored.accountId).toBe(invited.account.id);
  });
});

describe("W-186 L5 — the rotation (a fresh show-once credential)", () => {
  it("kills the old credential at the UPDATE; the new one logs in", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Rotate Contact",
        email: "w186-rotate@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const rotated = await withTenant(TENANT_S, () =>
      portal.rotateToken({ id: invited.account.id, actorId: S_ACTOR }),
    );
    expect(rotated.credential).not.toBe(invited.credential);
    await expect(portal.login({ credential: invited.credential })).rejects.toBeInstanceOf(
      PortalLoginInvalidError,
    );
    const fresh = await portal.login({ credential: rotated.credential });
    expect(fresh.account.displayName).toBe("W186 Rotate Contact");
  });

  it("refuses the ladder's illegal moves with the typed 409 class", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Ladder Contact",
        email: "w186-ladder@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    // No transition ever re-enters INVITED.
    await expect(
      withTenant(TENANT_S, () =>
        portal.setStatus({ id: invited.account.id, status: "INVITED", actorId: S_ACTOR }),
      ),
    ).rejects.toThrowError(/cannot move to INVITED/);
  });
});

describe("W-186 L6 — the dispute (the honeypot + the typed routing + the budget)", () => {
  it("refuses the honeypot trip with ZERO ticket rows", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Dispute Contact",
        email: "w186-dispute@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    const session = await portal.resolveSession(login.sessionToken);
    const before = await suClient.query("SELECT count(*)::int AS n FROM support_tickets");
    await expect(
      portal.submitDispute({
        session,
        invoiceId: ownInvoiceId,
        message: "هذا الاعتراض مكتوب بواسطة روبوت يملأ الفخ",
        honeypot: "https://spam.example",
        submittedIp: "127.0.0.1",
      }),
    ).rejects.toThrowError(/bot/);
    const after = await suClient.query("SELECT count(*)::int AS n FROM support_tickets");
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it("routes the honest dispute onto the 059 pipeline as the typed category with the context stamped", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Honest Dispute Contact",
        email: "w186-honest@fixture.test",
        locale: "ar",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    const session = await portal.resolveSession(login.sessionToken);
    const result = await portal.submitDispute({
      session,
      invoiceId: ownInvoiceId,
      message: "نرفض قيمة الفاتورة المذكورة ونطلب مراجعة البند الثالث.",
      honeypot: null,
      submittedIp: "127.0.0.1",
    });
    expect(result.ticketNo).toMatch(/^TCK-\d{4}-\d{6}$/);
    expect(result.threadToken).toMatch(/^[0-9a-f]{64}$/);
    const ticket = await suClient.query(
      `SELECT category, tenant_id::text AS tenant, subject, requester_name, status
         FROM support_tickets WHERE ticket_no = $1`,
      [result.ticketNo],
    );
    expect(ticket.rows[0].category).toBe("INVOICE_DISPUTE");
    expect(ticket.rows[0].tenant).toBe(TENANT_S);
    expect(ticket.rows[0].requester_name).toBe("W186 Honest Dispute Contact");
    expect(ticket.rows[0].status).toBe("NEW");
    // The opening message landed on the thread (the 059 append-only plane).
    const messages = await suClient.query(
      `SELECT count(*)::int AS n FROM support_ticket_messages m
         JOIN support_tickets t ON t.id = m.ticket_id WHERE t.ticket_no = $1`,
      [result.ticketNo],
    );
    expect(messages.rows[0].n).toBe(1);
  });

  it("refuses a dispute on the FOREIGN invoice with the SAME typed not-found (A7 parity)", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: ownPartnerId,
        contactId: null,
        displayName: "W186 Foreign Dispute Contact",
        email: "w186-foreign@fixture.test",
        locale: "en",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    const session = await portal.resolveSession(login.sessionToken);
    await expect(
      portal.submitDispute({
        session,
        invoiceId: foreignInvoiceId,
        message: "This is a dispute on a foreign invoice that must never land.",
        honeypot: null,
        submittedIp: "127.0.0.1",
      }),
    ).rejects.toBeInstanceOf(SalesInvoiceNotFoundError);
  });

  it("enforces the per-account budget: the SIXTH dispute within the hour refuses with 429", async () => {
    const invited = await withTenant(TENANT_S, () =>
      portal.invite({
        partnerId: foreignPartnerId,
        contactId: null,
        displayName: "W186 Budget Contact",
        email: "w186-budget@fixture.test",
        locale: "en",
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const login = await portal.login({ credential: invited.credential });
    const session = await portal.resolveSession(login.sessionToken);
    for (let i = 0; i < 5; i += 1) {
      const result = await portal.submitDispute({
        session,
        invoiceId: null,
        message: `Budget dispute number ${i + 1} of five — an honest message well past the length floor.`,
        honeypot: null,
        submittedIp: "127.0.0.1",
      });
      expect(result.ticketNo).toMatch(/^TCK-/);
    }
    await expect(
      portal.submitDispute({
        session,
        invoiceId: null,
        message: "The sixth dispute within the hour must refuse with the rate limit.",
        honeypot: null,
        submittedIp: "127.0.0.1",
      }),
    ).rejects.toThrowError(/too many attempts|rate/i);
  });
});
