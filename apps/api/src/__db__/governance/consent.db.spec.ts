import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { withTenant } from "../../infra/db/tenant-context";
import { ConsentService } from "../../modules/governance/application/consent-service";
import {
  ConsentChannelInvalidError,
  ConsentContactNotFoundError,
  ConsentEvidenceRequiredError,
  ConsentNotFoundError,
  ConsentPurposeInvalidError,
  ConsentWithdrawnError,
} from "../../modules/governance/domain/consent-errors";

/**
 * PHASE-058 (W-141 — T-09, dated 2026-12-09) · `consent.db.spec` — THE
 * CONSENT REGISTER + THE 041 SUPPRESSION HOOK over real PG16 (the chain
 * 190 applied from zero by the suite's own boot):
 *
 * - THE GRANT (D-12): the idempotent UPSERT on (tenant, contact,
 *   purpose, channel) — the row REPLACES its own record (a re-grant
 *   refreshes granted_at + clears the withdrawal); the evidence source
 *   REQUIRED (the GDPR demonstrability law — an unevidenced grant never
 *   ships); the purpose shape + the channel axis floors; the A7 contact
 *   floor (a foreign tenant's contact never resolves).
 * - THE WITHDRAWAL: the frozen evidence — withdrawn_at stamps the row
 *   (never a delete; the grants carry none); idempotent on an
 *   already-withdrawn row; the audited pair (consent.granted +
 *   consent.withdrawn — the ledger is the history, the row is the
 *   current state).
 * - THE SUPPRESSION HOOK (D-12 — the ADDITIVE filter class of the W-121
 *   channel-declaration law): a send whose DECLARED purpose is withdrawn
 *   for the recipient's contact + channel refuses TYPED at the 041
 *   enqueue seam; a granted consent fires; an ABSENT row fires (absent
 *   consent rows NEVER widen an existing behavior); an undeclared
 *   purpose NEVER triggers the check (transactional + legal sends are
 *   never suppressed by a marketing withdrawal); the channel axis is
 *   honored (a withdrawn EMAIL consent never suppresses a WHATSAPP
 *   send); a different partner's contact never resolves.
 * - THE TENANT ISOLATION: tenant B never renders the register's rows
 *   (RLS).
 */

const audit = new AuditService(new DrizzleAuditStore());
const consent = new ConsentService(audit);
const outbox = new OutboxService(new ProviderConfigService(), new InboxService());
// THE HOOK'S OWN WIRING (the GovernanceModule's onModuleInit pattern —
// the probe registered before any send).
outbox.registerConsentProbe(consent);

let su: Client;
let tenantId: string;
let actorId: string;
let run: string;

let partnerId: string;
let contactId: string;
let contactPhone: string;
let contactEmail: string;
let foreignContactId: string;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  run = Date.now().toString(36);
  // A DEDICATED tenant (the W-129 shared-tenant lesson).
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Consent Register Tenant', 'مستأجر الموافقات', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  // The actor (the auditor whose trail the register records).
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Consent Register Actor', 'x-consent-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId = generateUuidV7(), `consent-actor-${run}@fixture.test`],
  );
  // The partner + the consent subject contact.
  contactEmail = `kamal.consent-${run}@fixture.test`;
  contactPhone = "+966501112233";
  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'CONS-P-01', 'Consent Register Partner')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  partnerId = partner.rows[0]!.id;
  const contact = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES ($1, $2, $3, 'Kamal Al-Consent', $4, $5, 'Buyer')
     RETURNING id`,
    [generateUuidV7(), tenantId, partnerId, contactPhone, contactEmail],
  );
  contactId = contact.rows[0]!.id;
  // The foreign subject (tenant B's own — the A7 probe never resolves it).
  const partnerB = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'CONS-P-B', 'Consent Foreign Partner')
     RETURNING id`,
    [generateUuidV7(), TENANT_B],
  );
  const foreignContact = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES ($1, $2, $3, 'Foreign Consent Contact', '+966504444555', 'foreign.consent@b.test', 'Ops')
     RETURNING id`,
    [generateUuidV7(), TENANT_B, partnerB.rows[0]!.id],
  );
  foreignContactId = foreignContact.rows[0]!.id;
});

afterAll(async () => {
  await su.end();
});

async function grant(purpose = "marketing", channel: "EMAIL" | "WHATSAPP" | "SMS" = "EMAIL") {
  return consent.grant(actorId, tenantId, {
    partnerContactId: contactId,
    purpose,
    channel,
    evidenceSource: `web-form signup ${run}`,
    notes: null,
  });
}

async function enqueueMarketingSend(input?: {
  channel?: "EMAIL" | "WHATSAPP" | "SMS";
  recipient?: string;
  partnerId?: string;
  purpose?: string | null;
}) {
  const channel = input?.channel ?? "EMAIL";
  return withTenant(tenantId, () =>
    outbox.enqueue({
      channel,
      recipient: input?.recipient ?? contactEmail,
      locale: "ar",
      templateKey: "campaign.marketing",
      module: "marketing",
      subject: channel === "EMAIL" ? "عروضنا الجديدة" : null,
      body: "مرحباً! لدينا عروض جديدة.",
      partnerId: input?.partnerId ?? partnerId,
      consentPurpose: input?.purpose === undefined ? "marketing" : input.purpose,
      whatsappTemplateName: channel === "WHATSAPP" ? "campaign_marketing" : null,
    }),
  );
}

describe("the consent register's grant (D-12)", () => {
  it("the idempotent upsert: a re-grant REPLACES its own record; the evidence REQUIRED", async () => {
    const first = await grant();
    expect(first.purpose).toBe("marketing");
    expect(first.channel).toBe("EMAIL");
    expect(first.withdrawnAt).toBeNull();
    expect(first.evidenceSource).toBe(`web-form signup ${run}`);
    // The re-grant replaces its own record (the unique's own law) — one
    // row, the fresh granted_at, the SAME id.
    const second = await grant();
    expect(second.id).toBe(first.id);
    expect(second.withdrawnAt).toBeNull();
    const rows = await su.query(
      `SELECT count(*)::int AS n FROM consent_records WHERE id = $1`,
      [first.id],
    );
    expect(rows.rows[0]!.n).toBe(1);
    // The grant is audited (the ledger is the evidence trail).
    const events = await su.query(
      `SELECT count(*)::int AS n FROM audit_events WHERE tenant_id = $1 AND action = 'consent.granted' AND entity_id = $2`,
      [tenantId, first.id],
    );
    expect(events.rows[0]!.n).toBe(2); // both grants audited
  });

  it("the floors: the purpose shape, the channel axis, the evidence, the A7 contact floor", async () => {
    await expect(
      consent.grant(actorId, tenantId, {
        partnerContactId: contactId,
        purpose: "Not-Valid",
        channel: "EMAIL",
        evidenceSource: "x",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ConsentPurposeInvalidError);
    await expect(
      consent.grant(actorId, tenantId, {
        partnerContactId: contactId,
        purpose: "marketing",
        channel: "PUSH" as "EMAIL",
        evidenceSource: "x",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ConsentChannelInvalidError);
    await expect(
      consent.grant(actorId, tenantId, {
        partnerContactId: contactId,
        purpose: "marketing",
        channel: "EMAIL",
        evidenceSource: "   ",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ConsentEvidenceRequiredError);
    // The A7 contact floor: unknown == foreign — one typed shape.
    await expect(
      consent.grant(actorId, tenantId, {
        partnerContactId: generateUuidV7(),
        purpose: "marketing",
        channel: "EMAIL",
        evidenceSource: "x",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ConsentContactNotFoundError);
    await expect(
      consent.grant(actorId, tenantId, {
        partnerContactId: foreignContactId,
        purpose: "marketing",
        channel: "EMAIL",
        evidenceSource: "x",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ConsentContactNotFoundError);
  });

  it("the contact's matrix read renders the purpose × channel rows", async () => {
    await grant("marketing", "WHATSAPP");
    await grant("newsletter", "EMAIL");
    const matrix = await consent.listForContact(tenantId, contactId);
    expect(matrix.length).toBe(3); // marketing EMAIL + marketing WHATSAPP + newsletter EMAIL
    expect(matrix.some((row) => row.purpose === "newsletter" && row.channel === "EMAIL")).toBe(true);
    // The unknown contact's matrix read refuses typed (A7).
    await expect(consent.listForContact(tenantId, generateUuidV7())).rejects.toBeInstanceOf(
      ConsentContactNotFoundError,
    );
  });
});

describe("the withdrawal (the frozen evidence)", () => {
  it("withdrawn_at stamps the row; idempotent; audited; the A7 floor", async () => {
    const row = await grant("newsletter", "WHATSAPP");
    const withdrawn = await consent.withdraw(actorId, tenantId, row.id);
    expect(withdrawn.withdrawnAt).not.toBeNull();
    // Idempotent — the second withdrawal never re-stamps.
    const again = await consent.withdraw(actorId, tenantId, row.id);
    expect(again.withdrawnAt).toBe(withdrawn.withdrawnAt);
    // The row SURVIVES (frozen evidence — never a delete).
    const count = await su.query(
      `SELECT count(*)::int AS n FROM consent_records WHERE id = $1`,
      [row.id],
    );
    expect(count.rows[0]!.n).toBe(1);
    // The withdrawal is audited exactly once (the ledger is the history).
    const events = await su.query(
      `SELECT count(*)::int AS n FROM audit_events WHERE tenant_id = $1 AND action = 'consent.withdrawn' AND entity_id = $2`,
      [tenantId, row.id],
    );
    expect(events.rows[0]!.n).toBe(1);
    // The A7 floor: unknown == foreign.
    await expect(consent.withdraw(actorId, tenantId, generateUuidV7())).rejects.toBeInstanceOf(
      ConsentNotFoundError,
    );
    // The re-grand REPLACES the record — the withdrawal clears (the
    // current state; the ledger keeps the history).
    const regranted = await grant("newsletter", "WHATSAPP");
    expect(regranted.id).toBe(row.id);
    expect(regranted.withdrawnAt).toBeNull();
    await consent.withdraw(actorId, tenantId, row.id); // restore the withdrawn state
  });
});

describe("THE 041 SUPPRESSION HOOK (D-12 — the ADDITIVE filter class)", () => {
  it("a withdrawn (purpose, channel) consent suppresses the declared send; granted + absent fire", async () => {
    // The EMAIL/marketing consent is WITHDRAWN (the row from the grant
    // arm — withdraw it now).
    const granted = await consent.list(tenantId, {
      partnerContactId: contactId,
      purpose: "marketing",
      channel: "EMAIL",
    });
    expect(granted.length).toBe(1);
    await consent.withdraw(actorId, tenantId, granted[0]!.id);
    // A GRANTED consent fires: a fresh purpose's matrix cell, granted now.
    await grant("product_updates", "WHATSAPP");
    const fired = await enqueueMarketingSend({
      channel: "WHATSAPP",
      recipient: contactPhone,
      purpose: "product_updates",
    });
    expect(fired.id).toBeDefined();
    // THE SUPPRESSED SEND: the declared marketing purpose + the contact's
    // email on EMAIL → the typed refusal at the 041 enqueue seam.
    await expect(enqueueMarketingSend()).rejects.toBeInstanceOf(ConsentWithdrawnError);
    // An ABSENT row fires (absent consent rows NEVER widen an existing
    // behavior — the ADDITIVE law).
    const absent = await enqueueMarketingSend({
      channel: "SMS",
      recipient: contactPhone,
      purpose: "alerts",
    });
    expect(absent.id).toBeDefined();
    // The channel axis: a withdrawn EMAIL consent never suppresses a
    // WHATSAPP send (the matrix cell is per-channel).
    const otherChannel = await enqueueMarketingSend({ channel: "WHATSAPP", recipient: contactPhone });
    expect(otherChannel.id).toBeDefined();
  });

  it("an UNDECLARED purpose never triggers the check (transactional + legal sends unsuppressed)", async () => {
    // The same recipient + partner, NO declared consent purpose — the
    // standing 041 behavior (the dunning/payment-link class: a marketing
    // withdrawal never blocks a legal send).
    const fired = await enqueueMarketingSend({ purpose: null });
    expect(fired.id).toBeDefined();
    // And a different partner's send is never suppressed by this
    // partner's withdrawal (the probe resolves within the partner).
    const otherPartner = await su.query<{ id: string }>(
      `INSERT INTO partners (id, tenant_id, kind, code, name)
       VALUES ($1, $2, 'CUSTOMER', 'CONS-P-02', 'Second Consent Partner')
       RETURNING id`,
      [generateUuidV7(), tenantId],
    );
    const crossPartner = await enqueueMarketingSend({ partnerId: otherPartner.rows[0]!.id });
    expect(crossPartner.id).toBeDefined();
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the register's rows; the foreign detail renders the A7 not-found", async () => {
    const own = await consent.list(tenantId);
    expect(own.length).toBeGreaterThan(0);
    const inB = await consent.list(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(consent.withdraw(actorId, TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(
      ConsentNotFoundError,
    );
  });
});
