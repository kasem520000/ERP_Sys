import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";
import type { Client } from "pg";

import { ensureTestDb, superuserClient } from "../test-db";
import { reloadEnv } from "../../config/env";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { getBoss, stopBoss } from "../../infra/jobs/boss";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PasswordService } from "../../modules/identity/application/password-service";
import * as identityStore from "../../modules/identity/infrastructure/identity.store";
import { PartnerService } from "../../modules/partners/application/partner-service";
import { ApiKeyService } from "../../modules/api_platform/application/api-key-service";
import {
  emitCdcEvent,
  nextRetryAfter,
  resetWebhookTransport,
  runWebhookDeliveryPass,
  setDeliveryCreatedHook,
  setWebhookTransport,
  signWebhookPayload,
  type WebhookTransportResult,
} from "../../modules/api_platform/application/webhook-engine";
import {
  WEBHOOK_SWEEP_QUEUE,
} from "../../modules/api_platform/application/webhook-jobs";
import * as store from "../../modules/api_platform/infrastructure/webhook.store";

/**
 * PHASE-055 (W-92 — T-12, D-17, dated 2026-12-05) · `ipaas-recipes.db.spec` —
 * THE TESTED RECIPES: the recipe documents' platform-side steps asserted
 * verbatim against the fake delivery harness (the W-88 engine's own injection
 * point) + the public API plane (the W-84 guard's own surface):
 *
 * - THE ZAPIER RECIPE (`docs/api/integrations/recipes/zapier.md`): the
 *   catch-hook subscription (steps 1–2: the eligibility floor + the show-once
 *   secret), the invoice-created delivery (step 3–5: the HMAC-SHA256 signature
 *   recomputed with the show-once secret and compared byte for byte + the
 *   envelope + the payload table VERBATIM), the payment-received flow (the
 *   same contract on the seam's second event), and the catch-up replay
 *   (step 6: the public streams twin read with a `api.deliveries.view`-scoped
 *   key — the no-gaps resume + the exhausted-cursor law).
 * - THE MAKE RECIPE (`docs/api/integrations/recipes/make.md`): the scenario's
 *   subscription + the trust floor's BOTH arms (the delivered signature
 *   verifies with the show-once secret; a WRONG secret never verifies) + the
 *   retry-ladder first hop + the recovery on the SAME row (one `id`, two
 *   attempts, one business event — the idempotency-by-`id` law the recipe's
 *   error-handler path rides).
 * - THE N8N RECIPE (`docs/api/integrations/recipes/n8n.md`): the
 *   partner-updated flow through the REAL PartnerService seams — the create
 *   seam fires the event (the payload table VERBATIM, derived from the
 *   returned row — never a hardcoded expectation), the update seam re-fires
 *   it carrying the entity's CURRENT state, and the mirror's catch-up replay
 *   walks the two-event sequence with no gaps and no duplicates.
 * - THE CRM RECIPE PATTERN (`docs/api/integrations/recipes/crm-sync.md`):
 *   the scoped key (the recipe's own scope set), the bootstrap pull through
 *   the public twins (the partners listing + the invoice history), the lead
 *   intake write (the one write the pattern carries — `crm.leads` feature
 *   entitlement granted MANUAL, BR-039's own gate), and the scope floors
 *   (the boundary is the key's scope set: the read-only partner master, the
 *   missing-scope refusals typed with the scope NAMED — A7's typed surface).
 *   THE KEY-ACTOR AUDIT FLOOR (migration 0164 — the wave's own honest
 *   catch): the lead-intake arm — the FIRST public-plane audited write ever
 *   exercised — surfaced the W-84 defect (the key-principal's actor vs the
 *   users FK on audit_events.actor_id; the pre-fix write 500'd); the fixed
 *   shape is pinned at the very arm that found it: actor_id NULL +
 *   actor_api_key_id = the CRM key's own id.
 *
 * THE SEAM DISCLOSURE (the W-88 precedent, verbatim): the partner flow rides
 * the REAL service seams (create + update through `PartnerService`); the
 * invoice/payment arms drive the seams' own emitter (`emitCdcEvent`) with
 * the payload shapes the seams themselves pass (the engine's documented
 * contract — the payload tables in the recipe docs are byte-asserted, never
 * paraphrased). The vendor-side steps of every recipe are the platforms'
 * definitional webhook/HTTP capabilities — nothing vendor-specific is claimed
 * or tested (the NO-FABRICATION rule, docs/api/integrations/README.md §4).
 */

const audit = new AuditService(new DrizzleAuditStore());
const partners = new PartnerService(audit);
const keys = new ApiKeyService(audit);

const BASE_PASSWORD = "Ipaas-Recipes-2026!";

/** The fake delivery harness — every attempt captured; the per-URL status
 * map is the spec's own control surface (the W-88 harness verbatim). */
interface CapturedCall {
  url: string;
  rawBody: string;
  headers: Record<string, string>;
  responded: number;
}
const captures: CapturedCall[] = [];
const urlStatus = new Map<string, number>();

let httpBase: string;
let shutdown: (() => Promise<void>) | undefined;
let su: Client;
let tenant: string;
let ownerUserId: string;
let ownerToken: string;

/** The recipe's catch-up key + the CRM recipe's key + the narrow probe key. */
let streamKeyRaw: string;
let crmKeyRaw: string;
let narrowKeyRaw: string;

/** The CRM key's row id (the key-actor audit floor's own pin). */
let crmKeyId: string;

/** The n8n recipe's endpoint (hoisted for the CRM pattern's step-4 read —
 * the pattern's own subscription is the recipe's endpoint). */
let n8nEndpointId: string | undefined;

/** The seeded bootstrap partner (the CRM recipe's step 1 fixture). */
let bootstrapPartner: { id: string; code: string; name: string } | undefined;

interface EndpointFixture {
  id: string;
  url: string;
  rawSecret: string;
}

async function call(
  method: string,
  path: string,
  options: { body?: unknown; token?: string } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) {
    headers["x-session-token"] = options.token;
  }
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  // THE IDEMPOTENCY LAW (IDEMPOTENCY §1): every POST/PUT write carries the
  // Idempotency-Key header — the W-88 helper shape.
  if (method === "POST" || method === "PUT") {
    headers["idempotency-key"] = generateUuidV7();
  }
  const response = await fetch(`${httpBase}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: response.status, body };
}

/** The public-plane call — the recipe's key presentation (X-API-Key, the
 * W-84 guard's header form; the Bearer twin is pinned by public-auth.spec). */
async function publicCall(
  method: string,
  path: string,
  options: { key: string; body?: unknown } = { key: "" },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = { "x-api-key": options.key };
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  if (method === "POST" || method === "PUT") {
    headers["idempotency-key"] = generateUuidV7();
  }
  const response = await fetch(`${httpBase}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: response.status, body };
}

/** Create an endpoint through the management route the console rides (the
 * show-once secret is the spec's HMAC oracle — the W-88 helper verbatim). */
async function createEndpoint(
  name: string,
  path: string,
  eventTypes: readonly string[],
): Promise<EndpointFixture> {
  const url = `https://${path}`;
  urlStatus.set(url, 200);
  const result = await call("POST", "/api/v1/platform/webhooks", {
    token: ownerToken,
    body: { url, eventTypes, description: name },
  });
  expect(String(result.status)).toBe("201");
  const data = result.body.data as { rawSecret: string; endpoint: { id: string } };
  expect(data.rawSecret).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
  return { id: data.endpoint.id, url, rawSecret: data.rawSecret };
}

/** The endpoint's delivery rows, seq ASCENDING (the ledger read orders DESC —
 * the mirror's ordering law is the seq, never the read order). */
async function deliveriesOf(endpointId: string): Promise<readonly store.WebhookDeliveryRow[]> {
  const rows = await withTenant(tenant, async () => store.listDeliveriesByEndpoint(endpointId, 200));
  return [...rows].sort((a, b) => a.seq - b.seq);
}

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  su = await superuserClient();

  // The spec's own tenant (the onboarding-equivalent seeds — the W-88
  // rate-limits pattern verbatim).
  tenant = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES ($1, $2, 'مستأجر الوصفات', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenant, "iPaaS Recipes Probe"],
  );

  // The owner (the template copy — all the owner template's permissions,
  // the api.*/crm.*/sales.*/partners.* keys included).
  const passwordService = new PasswordService();
  const hash = await passwordService.hashFromNewPassword(BASE_PASSWORD);
  const user = await identityStore.insertUser({
    email: `recipes-owner-${generateUuidV7().slice(0, 8)}@fixture.test`,
    fullName: "iPaaS Recipes Owner",
    passwordHash: hash,
    status: "ACTIVE",
  });
  ownerUserId = user.id;
  const template = await su.query<{ id: string }>(
    `SELECT id FROM roles WHERE tenant_id IS NULL AND key = 'owner'`,
  );
  const roleId = generateUuidV7();
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES ($1, $2, 'owner_recipes', 'owner', 'المالك')`,
    [roleId, tenant],
  );
  await su.query(
    `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     SELECT $1, $2, rp.permission_id FROM role_permissions rp WHERE rp.role_id = $3`,
    [roleId, tenant, template.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id) VALUES ($1, $2, $3, $4)`,
    [generateUuidV7(), tenant, user.id, roleId],
  );

  // THE CRM RECIPE'S FEATURE GATE (BR-039 — the lead-intake arm rides the
  // crm.leads entitlement; the readonly-sweep's MANUAL grant pattern).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source, expires_at)
     VALUES (gen_random_uuid(), $1, 'crm.leads', 'MANUAL', NULL)
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [tenant],
  );

  const { NestFactory } = await import("@nestjs/core");
  // PHASE-062 (W-220 — dated 2026-12-15, the W-226 harness catch): the realtime
  // gateway made the WS adapter mandatory at app.init() — the specs mount the
  // SAME adapter main.ts mounts (never the socket.io default).
  const server = await NestFactory.create(AppModule, { logger: false });
  server.useWebSocketAdapter(new WsAdapter(server));
  await server.listen(0);
  const httpServer = server.getHttpServer() as import("node:http").Server;
  const port = (httpServer.address() as import("node:net").AddressInfo).port;
  httpBase = `http://127.0.0.1:${port}`;
  shutdown = async () => {
    await server.close();
  };

  // THE DETERMINISM FLOOR (the pre-isolation mandate's class, applied to
  // this spec's process): no fast lane + the standby sweep unscheduled —
  // the spec drives every pass itself (the W-88 law).
  setDeliveryCreatedHook(() => undefined);
  await getBoss().unschedule(WEBHOOK_SWEEP_QUEUE).catch(() => undefined);

  // THE FAKE DELIVERY HARNESS — every recipe's transport.
  setWebhookTransport(async (url, rawBody, headers) => {
    const responded = urlStatus.get(url) ?? 200;
    captures.push({ url, rawBody, headers, responded });
    const result: WebhookTransportResult = {
      status: responded,
      bodyText: responded === 200 ? "ok" : "not ok",
    };
    return result;
  });

  const login = await call("POST", "/api/v1/identity/sessions", {
    body: { email: user.email, password: BASE_PASSWORD },
  });
  expect(String(login.status)).toBe("200");
  ownerToken = (login.body.data as { token: string }).token;

  // THE RECIPE KEYS — the recipe's own scope sets (the least-privilege
  // floor; the issuer set carries exactly their union — the privilege
  // floor's own shape).
  const ISSUER = new Set([
    "partners.view",
    "sales.invoices.view",
    "crm.leads.manage",
    "api.deliveries.view",
  ]);
  streamKeyRaw = (
    await keys.issue(ownerUserId, tenant, ISSUER, {
      name: "Zapier catch-up key",
      nameAr: null,
      scopes: ["api.deliveries.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: "the zapier recipe's streams replay key",
      descriptionAr: null,
    })
  ).rawKey;
  const crmIssued = await keys.issue(ownerUserId, tenant, ISSUER, {
    name: "CRM sync recipe key",
    nameAr: null,
    scopes: ["partners.view", "sales.invoices.view", "crm.leads.manage", "api.deliveries.view"],
    rateLimitTier: "BUSINESS",
    expiresAt: null,
    description: "the crm recipe's scoped key",
    descriptionAr: null,
  });
  crmKeyRaw = crmIssued.rawKey;
  crmKeyId = crmIssued.row.id;
  narrowKeyRaw = (
    await keys.issue(ownerUserId, tenant, ISSUER, {
      name: "Narrow probe key",
      nameAr: null,
      scopes: ["partners.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: "the scope-floor probe",
      descriptionAr: null,
    })
  ).rawKey;

  // THE BOOTSTRAP PARTNER — the CRM recipe's step-1 fixture, created through
  // the REAL create seam (before any partner.updated endpoint exists — the
  // fan-out finds no subscriber, the event-carried state export starts clean).
  await withTenant(tenant, async () => {
    const created = await partners.create(ownerUserId, {
      kind: "CUSTOMER",
      name: "CRM Recipe Bootstrap Partner",
      nameAr: "شريك الوصفة",
      taxNumber: null,
      creditLimit: null,
      creditTermsId: null,
      priceListId: null,
    });
    bootstrapPartner = { id: created.id, code: created.code, name: created.name };
  });
}, 120_000);

afterAll(async () => {
  resetWebhookTransport();
  if (shutdown !== undefined) {
    await shutdown();
  }
  await stopBoss();
  await closeDb();
  await su.end();
});

describe("the Zapier recipe (docs/api/integrations/recipes/zapier.md — the tested sequence)", () => {
  let zapier: EndpointFixture;
  let invoiceId: string;
  const invoicePayload: Record<string, unknown> = {
    invoiceId: "placeholder",
    invoiceNo: "INV-2026-0042",
    status: "POSTED",
    kind: "TAX_INVOICE",
    invoiceDate: "2026-12-05",
    dueDate: "2026-12-19",
    customerId: "placeholder",
    branchId: "placeholder",
    currencyCode: "SAR",
    totalNet: "1150.00",
    totalTax: "172.50",
    totalGross: "1322.50",
  };

  it("steps 1–2: subscribe the catch URL (the eligibility floor) + the show-once secret", async () => {
    zapier = await createEndpoint("Zapier catch hook", "hooks.zapier.com/hooks/catch/2007065/f1x2y3/", [
      "invoice.created",
      "payment.received",
      "partner.updated",
    ]);
    // The endpoint renders on the board (the console's own read).
    const board = await call("GET", "/api/v1/platform/webhooks", { token: ownerToken });
    expect(String(board.status)).toBe("200");
    const rendered = (board.body.data as Record<string, unknown>[]).find((r) => r.id === zapier.id);
    expect(rendered).toBeDefined();
    expect(rendered!.eventTypes).toEqual(["invoice.created", "payment.received", "partner.updated"]);
  });

  it("steps 3–5: the invoice-created delivery — the signature verifies + the envelope + the payload table VERBATIM", async () => {
    invoiceId = generateUuidV7();
    invoicePayload.invoiceId = invoiceId;
    invoicePayload.customerId = generateUuidV7();
    invoicePayload.branchId = generateUuidV7();

    await withTenant(tenant, async () => {
      await emitCdcEvent({
        eventType: "invoice.created",
        entityType: "invoice",
        entityId: invoiceId,
        payload: invoicePayload,
      });
    });

    // THE SEAM'S OWN ROW — PENDING, seq 1, the event verbatim.
    const rows = await deliveriesOf(zapier.id);
    expect(rows.length).toBe(1);
    expect(rows[0]!.status).toBe("PENDING");
    expect(rows[0]!.seq).toBe(1);
    expect(rows[0]!.eventType).toBe("invoice.created");
    expect(rows[0]!.entityType).toBe("invoice");
    expect(rows[0]!.entityId).toBe(invoiceId);

    // The worker pass delivers through the fake harness.
    await runWebhookDeliveryPass();
    const rowsAfter = await deliveriesOf(zapier.id);
    expect(rowsAfter[0]!.status).toBe("DELIVERED");
    expect(rowsAfter[0]!.httpStatus).toBe(200);

    // THE CAPTURED DELIVERY — exactly one, the Zapier catch URL.
    const mine = captures.filter((c) => c.url === zapier.url);
    expect(mine.length).toBe(1);
    const captured = mine[0]!;
    expect(captured.headers["x-erp-timestamp"]).toMatch(/^\d{10}$/);

    // THE BODY ENVELOPE (README §1.2 — the provenance + the event-carried
    // state export; the tenant id never rides the payload).
    const body = JSON.parse(captured.rawBody) as {
      id: string;
      seq: number;
      eventType: string;
      entityType: string;
      entityId: string;
      occurredAt: string;
      payload: Record<string, unknown>;
    };
    expect(body.id).toBe(rowsAfter[0]!.id);
    expect(body.seq).toBe(1);
    expect(body.eventType).toBe("invoice.created");
    expect(body.entityType).toBe("invoice");
    expect(body.entityId).toBe(invoiceId);
    expect(typeof body.occurredAt).toBe("string");
    // THE PAYLOAD TABLE — VERBATIM (the doc's field-for-field table).
    expect(body.payload).toEqual(invoicePayload);

    // THE HMAC VERIFICATION (the recipe's step 3) — recomputed with the
    // show-once secret, compared byte for byte.
    const timestamp = captured.headers["x-erp-timestamp"]!;
    const signature = captured.headers["x-erp-signature"]!;
    const recomputed = signWebhookPayload(zapier.rawSecret, timestamp, captured.rawBody);
    expect(signature).toBe(recomputed);
    expect(signature).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it("the payment-received flow (the second event on the same endpoint — seq 2, the payload table VERBATIM)", async () => {
    const paymentId = generateUuidV7();
    const paymentPayload: Record<string, unknown> = {
      paymentId,
      docNo: "RCP-2026-0017",
      partnerId: generateUuidV7(),
      method: "BANK_TRANSFER",
      currencyCode: "SAR",
      amount: "1322.50",
      valueDate: "2026-12-05",
      reference: "TX-98765",
      status: "POSTED",
    };
    await withTenant(tenant, async () => {
      await emitCdcEvent({
        eventType: "payment.received",
        entityType: "payment",
        entityId: paymentId,
        payload: paymentPayload,
      });
    });
    const rows = await deliveriesOf(zapier.id);
    expect(rows.length).toBe(2);
    expect(rows[1]!.seq).toBe(2);
    expect(rows[1]!.eventType).toBe("payment.received");
    expect(rows[1]!.entityType).toBe("payment");
    expect(rows[1]!.entityId).toBe(paymentId);

    await runWebhookDeliveryPass();
    const rowsAfter = await deliveriesOf(zapier.id);
    expect(rowsAfter[1]!.status).toBe("DELIVERED");

    const mine = captures.filter((c) => c.url === zapier.url);
    const payment = mine.at(-1)!;
    const body = JSON.parse(payment.rawBody) as {
      id: string;
      seq: number;
      eventType: string;
      payload: Record<string, unknown>;
    };
    expect(body.seq).toBe(2);
    expect(body.eventType).toBe("payment.received");
    // THE PAYLOAD TABLE — VERBATIM (the doc's field-for-field table).
    expect(body.payload).toEqual(paymentPayload);
    const recomputed = signWebhookPayload(zapier.rawSecret, payment.headers["x-erp-timestamp"]!, payment.rawBody);
    expect(payment.headers["x-erp-signature"]).toBe(recomputed);
  });

  it("step 6: the catch-up replay through the public streams twin (the no-gaps resume + the exhausted-cursor law)", async () => {
    // The invoice stream from cursor 0 — exactly the invoice event.
    const first = await publicCall("GET", `/api/public/v1/streams/invoice?endpoint=${zapier.id}&cursor=0`, {
      key: streamKeyRaw,
    });
    expect(String(first.status)).toBe("200");
    const firstData = first.body.data as {
      entity: string;
      cursor: number;
      nextCursor: number;
      hasMore: boolean;
      events: { id: string; seq: number; eventType: string; payload: Record<string, unknown> }[];
    };
    expect(firstData.entity).toBe("invoice");
    expect(firstData.events.length).toBe(1);
    expect(firstData.events[0]!.seq).toBe(1);
    expect(firstData.events[0]!.eventType).toBe("invoice.created");
    expect(firstData.events[0]!.payload).toEqual(invoicePayload);
    expect(firstData.nextCursor).toBe(1);

    // The resume from cursor 1 — no events, the same cursor (the exhausted
    // stream's own law).
    const second = await publicCall("GET", `/api/public/v1/streams/invoice?endpoint=${zapier.id}&cursor=1`, {
      key: streamKeyRaw,
    });
    expect(String(second.status)).toBe("200");
    const secondData = second.body.data as { nextCursor: number; events: unknown[] };
    expect(secondData.events.length).toBe(0);
    expect(secondData.nextCursor).toBe(1);

    // The payment stream from cursor 0 — exactly the payment event (seq 2
    // on the endpoint, the first payment on the entity's own stream).
    const payments = await publicCall("GET", `/api/public/v1/streams/payment?endpoint=${zapier.id}&cursor=0`, {
      key: streamKeyRaw,
    });
    expect(String(payments.status)).toBe("200");
    const paymentsData = payments.body.data as {
      events: { seq: number; eventType: string; payload: Record<string, unknown> }[];
    };
    expect(paymentsData.events.length).toBe(1);
    expect(paymentsData.events[0]!.eventType).toBe("payment.received");
  });
});

describe("the Make recipe (docs/api/integrations/recipes/make.md — the tested sequence)", () => {
  let make: EndpointFixture;

  it("steps 1–3: the scenario's subscription + the trust floor's BOTH arms (the signature verifies; a wrong secret never does)", async () => {
    make = await createEndpoint("Make scenario webhook", "hook.eu2.make.com/abc123def", ["invoice.created"]);
    const invoiceId = generateUuidV7();
    const payload = {
      invoiceId,
      invoiceNo: "INV-2026-0055",
      status: "POSTED",
      kind: "TAX_INVOICE",
      invoiceDate: "2026-12-05",
      dueDate: "2026-12-19",
      customerId: generateUuidV7(),
      branchId: generateUuidV7(),
      currencyCode: "SAR",
      totalNet: "500.00",
      totalTax: "75.00",
      totalGross: "575.00",
    };
    await withTenant(tenant, async () => {
      await emitCdcEvent({ eventType: "invoice.created", entityType: "invoice", entityId: invoiceId, payload });
    });
    await runWebhookDeliveryPass();

    const mine = captures.filter((c) => c.url === make.url);
    expect(mine.length).toBe(1);
    const captured = mine[0]!;
    // THE POSITIVE ARM — the show-once secret verifies.
    const good = signWebhookPayload(make.rawSecret, captured.headers["x-erp-timestamp"]!, captured.rawBody);
    expect(captured.headers["x-erp-signature"]).toBe(good);
    // THE NEGATIVE ARM — a wrong secret never verifies (the recipe's
    // verify step refuses tampered deliveries).
    const bad = signWebhookPayload("whsec_not_the_secret_at_all", captured.headers["x-erp-timestamp"]!, captured.rawBody);
    expect(bad).not.toBe(captured.headers["x-erp-signature"]);
  });

  it("step 4: the retry ladder's first hop + the recovery on the SAME row (one id, two attempts, one business event)", async () => {
    const invoiceId = generateUuidV7();
    await withTenant(tenant, async () => {
      await emitCdcEvent({
        eventType: "invoice.created",
        entityType: "invoice",
        entityId: invoiceId,
        payload: { invoiceId, invoiceNo: "INV-2026-0056", status: "POSTED" },
      });
    });
    // The scenario answers 500 — the ladder's first hop.
    urlStatus.set(make.url, 500);
    const before = captures.filter((c) => c.url === make.url).length;
    await runWebhookDeliveryPass();

    const rows = await deliveriesOf(make.id);
    const retryRow = rows.at(-1)!;
    expect(retryRow.status).toBe("PENDING");
    expect(retryRow.attempts).toBe(1);
    // THE LADDER LAW — after failed attempt 1, next_retry ≈ now + base × 2^1.
    const expected = nextRetryAfter(1, new Date()).getTime();
    const observed = new Date(retryRow.nextRetryAt!).getTime();
    expect(observed).toBeGreaterThan(expected - 2_000);
    expect(observed).toBeLessThan(expected + 2_000);

    // THE RECOVERY — the scenario answers 2xx again; the SAME row delivers
    // on the next pass (the idempotency-by-id law).
    urlStatus.set(make.url, 200);
    await runWebhookDeliveryPass({ now: () => new Date(observed + 1_000) });
    const rowsAfter = await deliveriesOf(make.id);
    expect(rowsAfter.at(-1)!.status).toBe("DELIVERED");
    expect(rowsAfter.at(-1)!.httpStatus).toBe(200);

    // ONE `id`, TWO attempts, ONE business event — the recipe's error-handler
    // path rides the delivery id, never the event count.
    const mine = captures.filter((c) => c.url === make.url).slice(before);
    expect(mine.length).toBe(2);
    const first = JSON.parse(mine[0]!.rawBody) as { id: string; seq: number };
    const second = JSON.parse(mine[1]!.rawBody) as { id: string; seq: number };
    expect(second.id).toBe(first.id);
    expect(second.seq).toBe(first.seq);
  });
});

describe("the n8n recipe (docs/api/integrations/recipes/n8n.md — the tested sequence)", () => {
  let n8n: EndpointFixture;
  let mirrorPartner: { id: string; code: string; name: string } | undefined;

  it("steps 1–3: subscribe the workflow's URL + the REAL partner create seam (the payload table VERBATIM)", async () => {
    n8n = await createEndpoint("n8n partner webhook", "n8n.example.test/webhook/erp-partner", ["partner.updated"]);
    n8nEndpointId = n8n.id;

    await withTenant(tenant, async () => {
      const created = await partners.create(ownerUserId, {
        kind: "CUSTOMER",
        name: "n8n Mirror Partner",
        nameAr: "شريك الانعكاس",
        taxNumber: null,
        creditLimit: null,
        creditTermsId: null,
        priceListId: null,
      });
      mirrorPartner = { id: created.id, code: created.code, name: created.name };
    });

    // THE SEAM'S OWN ROW — the create IS the entity's first state export.
    const rows = await deliveriesOf(n8n.id);
    expect(rows.length).toBe(1);
    expect(rows[0]!.seq).toBe(1);
    expect(rows[0]!.eventType).toBe("partner.updated");
    expect(rows[0]!.entityType).toBe("partner");
    expect(rows[0]!.entityId).toBe(mirrorPartner!.id);

    await runWebhookDeliveryPass();
    const rowsAfter = await deliveriesOf(n8n.id);
    expect(rowsAfter[0]!.status).toBe("DELIVERED");

    const mine = captures.filter((c) => c.url === n8n.url);
    expect(mine.length).toBe(1);
    const captured = mine[0]!;
    // THE SIGNATURE (the workflow's verify node) — the show-once secret.
    const recomputed = signWebhookPayload(n8n.rawSecret, captured.headers["x-erp-timestamp"]!, captured.rawBody);
    expect(captured.headers["x-erp-signature"]).toBe(recomputed);

    // THE PAYLOAD TABLE — VERBATIM, derived from the returned row (the
    // doc's field-for-field table; zero hardcoded expectations).
    const body = JSON.parse(captured.rawBody) as {
      entityType: string;
      entityId: string;
      payload: Record<string, unknown>;
    };
    expect(body.entityType).toBe("partner");
    expect(body.entityId).toBe(mirrorPartner!.id);
    // The delivered payload equals the ledger row's own payload VERBATIM
    // (the doc's field-for-field table is the seam's own shape).
    expect(body.payload).toEqual(rowsAfter[0]!.payload);
    expect(body.payload).toMatchObject({
      partnerId: mirrorPartner!.id,
      code: mirrorPartner!.code,
      kind: "CUSTOMER",
      name: "n8n Mirror Partner",
      nameAr: "شريك الانعكاس",
      status: "ACTIVE",
    });
  });

  it("step 3 (the update seam): the same event re-fires carrying the entity's CURRENT state", async () => {
    expect(mirrorPartner).toBeDefined();
    await withTenant(tenant, async () => {
      await partners.update(ownerUserId, mirrorPartner!.id, { name: "n8n Mirror Partner v2" });
    });

    const rows = await deliveriesOf(n8n.id);
    expect(rows.length).toBe(2);
    expect(rows[1]!.seq).toBe(2);
    expect(rows[1]!.entityId).toBe(mirrorPartner!.id);
    // THE CURRENT-STATE LAW — the update seam's export carries the NEW name.
    expect((rows[1]!.payload as { name?: string }).name).toBe("n8n Mirror Partner v2");

    await runWebhookDeliveryPass();
    const rowsAfter = await deliveriesOf(n8n.id);
    expect(rowsAfter[1]!.status).toBe("DELIVERED");
  });

  it("steps 4–5: the dedupe + the catch-up replay (no gaps, no duplicates, the exhausted cursor, the A7 floor)", async () => {
    // The full partner stream from cursor 0 — both events, in seq order.
    const first = await publicCall("GET", `/api/public/v1/streams/partner?endpoint=${n8n.id}&cursor=0`, {
      key: streamKeyRaw,
    });
    expect(String(first.status)).toBe("200");
    const firstData = first.body.data as {
      nextCursor: number;
      events: { seq: number; entityId: string; payload: Record<string, unknown> }[];
    };
    expect(firstData.events.length).toBe(2);
    expect(firstData.events.map((e) => e.seq)).toEqual([1, 2]);
    expect(firstData.events.every((e) => e.entityId === mirrorPartner!.id)).toBe(true);
    expect((firstData.events[1]!.payload as { name?: string }).name).toBe("n8n Mirror Partner v2");
    expect(firstData.nextCursor).toBe(2);

    // The exhausted cursor — no events, the same cursor.
    const second = await publicCall("GET", `/api/public/v1/streams/partner?endpoint=${n8n.id}&cursor=2`, {
      key: streamKeyRaw,
    });
    expect(String(second.status)).toBe("200");
    const secondData = second.body.data as { nextCursor: number; events: unknown[] };
    expect(secondData.events.length).toBe(0);
    expect(secondData.nextCursor).toBe(2);

    // THE A7 FLOOR — the unknown endpoint renders typed (unknown == foreign).
    const missing = await publicCall(
      "GET",
      `/api/public/v1/streams/partner?endpoint=00000000-0000-0000-0000-000000000000&cursor=0`,
      { key: streamKeyRaw },
    );
    expect(String(missing.status)).toBe("404");
    expect((missing.body.error as { code?: string }).code).toBe("STREAM_ENDPOINT_NOT_FOUND");
  });
});

describe("the CRM recipe pattern (docs/api/integrations/recipes/crm-sync.md — the tested sequence)", () => {
  it("steps 1–2: the scoped key + the bootstrap pull through the public twins", async () => {
    // THE PARTNERS LISTING — the fixture partner is visible through the
    // recipe's key (the paginated envelope walk's first page).
    const partnersPage = await publicCall("GET", "/api/public/v1/partners/partners?limit=20", { key: crmKeyRaw });
    expect(String(partnersPage.status)).toBe("200");
    const rows = partnersPage.body.data as { id: string; code: string; name: string }[];
    const found = rows.find((r) => r.id === bootstrapPartner!.id);
    expect(found).toBeDefined();
    expect(found!.code).toBe(bootstrapPartner!.code);
    expect(found!.name).toBe(bootstrapPartner!.name);
    const meta = partnersPage.body.meta as { count: number; hasMore: boolean };
    expect(meta.count).toBe(rows.length);
    expect(typeof meta.hasMore).toBe("boolean");

    // THE INVOICE HISTORY — the same listing shape (an empty page is a
    // page: the walk starts, `hasMore` false ends it).
    const invoicesPage = await publicCall("GET", "/api/public/v1/sales/sales-invoices", { key: crmKeyRaw });
    expect(String(invoicesPage.status)).toBe("200");
    expect(Array.isArray(invoicesPage.body.data)).toBe(true);
  });

  it("step 2 (the lead intake): the one write — POST /api/public/v1/crm/leads through the public twin", async () => {
    const lead = await publicCall("POST", "/api/public/v1/crm/leads", {
      key: crmKeyRaw,
      body: {
        name: "ACME Trading",
        nameAr: "شركة أكمة",
        phone: "+966500000001",
        email: "buyer@acme.test",
        company: "ACME Holding",
        source: "WEBSITE",
        note: "Inbound from the website form",
      },
    });
    expect(String(lead.status)).toBe("201");
    const data = lead.body.data as { id: string; name: string; status: string };
    expect(data.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(data.name).toBe("ACME Trading");
    expect(data.status).toBe("NEW");

    // THE KEY-ACTOR AUDIT FLOOR (migration 0164 — the wave's own honest
    // catch, pinned at the write that surfaced it): the audited public-plane
    // write's trail names the KEY — actor_id NULL (no user did it) +
    // actor_api_key_id = the CRM key's own id (the 0003 users-FK floor
    // holds; the W-84 letter «the audit trails on the public plane carry
    // the KEY, never a user» rides its structural carrier).
    const auditRow = await su.query<{ actor_id: string | null; actor_api_key_id: string | null }>(
      `SELECT actor_id, actor_api_key_id FROM audit_events
        WHERE entity_type = 'lead' AND entity_id = $1 AND tenant_id = $2
        ORDER BY at DESC LIMIT 1`,
      [data.id, tenant],
    );
    expect(auditRow.rows.length).toBe(1);
    expect(auditRow.rows[0]!.actor_id).toBeNull();
    expect(auditRow.rows[0]!.actor_api_key_id).toBe(crmKeyId);
  });

  it("steps 3–4: the near-real-time + recovery arms — the CRM key reads the streams (its api.deliveries.view scope)", async () => {
    // The n8n recipe's endpoint is the pattern's own subscription (the
    // same tenant, the same partner stream — the webhook arm is the n8n
    // recipe's own tested sequence above); the CRM key's scope set
    // carries the streams read — the pattern's step 4 rides it.
    expect(n8nEndpointId).toBeDefined();
    const stream = await publicCall(
      "GET",
      `/api/public/v1/streams/partner?endpoint=${n8nEndpointId}&cursor=0`,
      { key: crmKeyRaw },
    );
    expect(String(stream.status)).toBe("200");
    const data = stream.body.data as {
      nextCursor: number;
      events: { seq: number; entityId: string }[];
    };
    expect(data.events.length).toBe(2);
    expect(data.events.map((e) => e.seq)).toEqual([1, 2]);
    expect(data.nextCursor).toBe(2);
  });

  it("step 5: the scope floors (the boundary is the key's scope set)", async () => {
    // THE NARROW KEY'S POSITIVE CONTROL — the partners read passes.
    const ok = await publicCall("GET", "/api/public/v1/partners/partners?limit=5", { key: narrowKeyRaw });
    expect(String(ok.status)).toBe("200");

    // The missing invoices scope refuses typed, the scope NAMED.
    const invoices = await publicCall("GET", "/api/public/v1/sales/sales-invoices", { key: narrowKeyRaw });
    expect(String(invoices.status)).toBe("403");
    const invoicesError = invoices.body.error as { code?: string; details?: { requiredScope?: string } };
    expect(invoicesError.code).toBe("API_KEY_SCOPE_REQUIRED");
    expect(invoicesError.details?.requiredScope).toBe("sales.invoices.view");

    // The missing lead-write scope refuses typed, the scope NAMED.
    const lead = await publicCall("POST", "/api/public/v1/crm/leads", {
      key: narrowKeyRaw,
      body: { name: "Should refuse" },
    });
    expect(String(lead.status)).toBe("403");
    const leadError = lead.body.error as { code?: string; details?: { requiredScope?: string } };
    expect(leadError.code).toBe("API_KEY_SCOPE_REQUIRED");
    expect(leadError.details?.requiredScope).toBe("crm.leads.manage");

    // THE RECIPE'S KEY IS READ-ONLY ON THE PARTNER MASTER — the update
    // through the public twin refuses typed, partners.update named.
    const update = await publicCall("PATCH", `/api/public/v1/partners/partners/${bootstrapPartner!.id}`, {
      key: crmKeyRaw,
      body: { name: "Should refuse" },
    });
    expect(String(update.status)).toBe("403");
    const updateError = update.body.error as { code?: string; details?: { requiredScope?: string } };
    expect(updateError.code).toBe("API_KEY_SCOPE_REQUIRED");
    expect(updateError.details?.requiredScope).toBe("partners.update");
  });
});
