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
import {
  WEBHOOK_SWEEP_QUEUE,
} from "../../modules/api_platform/application/webhook-jobs";
import {
  drainWebhookBusFanOuts,
  fanOutEvent,
  emitCdcEvent,
  nextRetryAfter,
  resetWebhookTransport,
  runWebhookDeliveryPass,
  setDeliveryCreatedHook,
  setWebhookTransport,
  signWebhookPayload,
  WEBHOOK_ATTEMPT_CAP,
  WEBHOOK_BACKOFF_BASE_SECONDS,
  type WebhookTransportResult,
} from "../../modules/api_platform/application/webhook-engine";
import { publishWorkflowEvent } from "../../modules/workflow/application/workflow-events";
import * as store from "../../modules/api_platform/infrastructure/webhook.store";

/**
 * PHASE-055 (W-88 — T-08, dated 2026-12-05) · `webhook-engine.db.spec` —
 * THE OUTBOUND WEBHOOK ENGINE (acceptance #5's arms, D-12's letter) over
 * the full Nest pipeline (the management routes) + the real PostgreSQL
 * stack (the delivery ledger + the endpoints register):
 *
 * - THE SEEDED INVOICE EVENT THROUGH THE 052 EVENT BUS: a
 *   workflow.instance.completed event (an invoice's own chain) published
 *   through the REAL bus reaches a subscribed endpoint with a VALID
 *   HMAC-SHA256 signature (`X-ERP-Signature: sha256=<hex>` over
 *   `timestamp + "." + rawBody` — recomputed with the show-once secret
 *   and compared, byte for byte).
 * - THE CDC WRITE-SEAM EMITTER (D-13's partner half): a REAL partner
 *   created through the REAL PartnerService fires partner.updated at
 *   the seam — the delivery rows ride the same tenant UoW.
 * - THE FAILING ENDPOINT: retried with the exponential backoff ladder
 *   (base × 2^attempt, asserted per hop) and AUTO-DISABLED at the
 *   attempt cap EIGHT (the delivery EXHAUSTED + the endpoint DISABLED
 *   with the typed reason — the fake delivery harness driving every
 *   attempt).
 * - THE MANUAL RESEND (the console's act): the SAME row re-fired — the
 *   seq never moves (the stream replay never duplicates the event); a
 *   disabled endpoint's resend refuses typed.
 * - THE CONCURRENCY SEQ FLOOR: parallel fan-outs produce the gap-free
 *   monotonic seq (the endpoint-row lock's own law).
 * - THE QUOTA: the per-endpoint hourly budget skips the over-quota
 *   endpoint's events; a malformed stored row refuses fail-closed (the
 *   W-85 law).
 * - THE MANAGEMENT ROUTES: the endpoints board (the sealed triple NEVER
 *   in the response — the state-only display law) · the show-once
 *   creation + the sealed rotation (the new secret signs the next
 *   delivery; the old one never again) · the disable/enable ladder ·
 *   the parked delivery (a disabled endpoint's row parks PENDING,
 *   never hammered) · the delivery console reads (the per-endpoint
 *   history + the payload viewer).
 */

const audit = new AuditService(new DrizzleAuditStore());
const partners = new PartnerService(audit);

const BASE_PASSWORD = "Webhook-Engine-2026!";

/** The fake delivery harness — every attempt captured; the per-URL
 * status map is the spec's own control surface. */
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
  // THE IDEMPOTENCY LAW (IDEMPOTENCY §1): every POST write carries the
  // Idempotency-Key header — the rate-limits spec's own helper shape.
  if (method === "POST") {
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

/** Create an endpoint through the MANAGEMENT ROUTE (the show-once secret
 * is the spec's HMAC oracle). */
async function createEndpoint(
  name: string,
  path: string,
  eventTypes: readonly string[],
): Promise<EndpointFixture> {
  const url = `https://webhooks.fixture.test${path}`;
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

/** The endpoint's delivery rows (the console's own read face). */
async function deliveriesOf(endpointId: string): Promise<readonly store.WebhookDeliveryRow[]> {
  return withTenant(tenant, async () => store.listDeliveriesByEndpoint(endpointId, 200));
}

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  su = await superuserClient();

  // The spec's own tenant (the onboarding-equivalent seeds — the
  // rate-limits spec's pattern verbatim).
  tenant = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES ($1, $2, 'مستأجر الويب-هوكس', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenant, "Webhook Engine Probe"],
  );

  // The owner (the template copy — all the owner template's permissions,
  // the api.* keys included by the 0158 grants).
  const passwordService = new PasswordService();
  const hash = await passwordService.hashFromNewPassword(BASE_PASSWORD);
  const user = await identityStore.insertUser({
    email: `wh-owner-${generateUuidV7().slice(0, 8)}@fixture.test`,
    fullName: "Webhook Engine Owner",
    passwordHash: hash,
    status: "ACTIVE",
  });
  ownerUserId = user.id;
  const template = await su.query<{ id: string }>(
    `SELECT id FROM roles WHERE tenant_id IS NULL AND key = 'owner'`,
  );
  const roleId = generateUuidV7();
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES ($1, $2, 'owner_wh', 'owner', 'المالك')`,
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

  // THE DETERMINISM FLOOR (the pre-isolation mandate's own class, applied
  // to this spec's process): the fast lane's enqueue is neutralized (the
  // delivery row is the source of truth) + the standby sweep's cron is
  // unscheduled (the spec drives every pass itself — the ladder's virtual
  // clock is the only clock that moves these rows).
  setDeliveryCreatedHook(() => undefined);
  await getBoss().unschedule(WEBHOOK_SWEEP_QUEUE).catch(() => undefined);

  // THE FAKE DELIVERY HARNESS — the acceptance #5 arm's own transport.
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

describe("the outbound webhook engine (T-08 — acceptance #5's arms)", () => {
  let busEndpoint: EndpointFixture;

  it("the management floors: the transport floor + the eligibility floor + the show-once creation", async () => {
    // THE TRANSPORT FLOOR — http is never shipped.
    const http = await call("POST", "/api/v1/platform/webhooks", {
      token: ownerToken,
      body: { url: "http://insecure.fixture.test/hook", eventTypes: ["partner.updated"] },
    });
    expect(String(http.status)).toBe("422");
    expect((http.body.error as { code?: string }).code).toBe("WEBHOOK_URL_INVALID");

    // THE ELIGIBILITY FLOOR — only declared event types subscribe.
    const unknown = await call("POST", "/api/v1/platform/webhooks", {
      token: ownerToken,
      body: { url: "https://webhooks.fixture.test/x", eventTypes: ["not.a.real.topic"] },
    });
    expect(String(unknown.status)).toBe("422");
    expect((unknown.body.error as { code?: string }).code).toBe("WEBHOOK_EVENT_TYPE_UNKNOWN");

    // THE REQUIRED SET — an endpoint without a subscription refuses.
    const empty = await call("POST", "/api/v1/platform/webhooks", {
      token: ownerToken,
      body: { url: "https://webhooks.fixture.test/x", eventTypes: [] },
    });
    expect(String(empty.status)).toBe("422");

    // THE SHOW-ONCE CREATION + THE STATE-ONLY DISPLAY LAW.
    busEndpoint = await createEndpoint("Bus probe", "/ok-bus", ["workflow.instance.completed"]);
    const board = await call("GET", "/api/v1/platform/webhooks", { token: ownerToken });
    expect(String(board.status)).toBe("200");
    const rows = board.body.data as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const rendered = rows.find((row) => row.id === busEndpoint.id);
    expect(rendered).toBeDefined();
    expect(rendered!.url).toBe(busEndpoint.url);
    // The sealed triple NEVER leaves the server.
    expect(rendered!.secretCiphertext).toBeUndefined();
    expect(rendered!.secretIv).toBeUndefined();
    expect(rendered!.secretTag).toBeUndefined();
  });

  it("the seeded invoice event through the 052 bus: delivered with a valid HMAC-SHA256 signature (acceptance #5's first half)", async () => {
    const instanceId = generateUuidV7();
    const triggerEntityId = generateUuidV7();
    const before = captures.length;
    // The bus's own law: the emission rides the emitting request's tenant
    // envelope (the instance's own chain closing on the invoice).
    await withTenant(tenant, async () => {
      publishWorkflowEvent({
        type: "workflow.instance.completed",
        tenantId: tenant,
        instanceId,
        triggerEntity: "sales_invoice",
        triggerEntityId,
        verdict: "APPROVED",
      });
    });
    await drainWebhookBusFanOuts();

    // The delivery row exists — PENDING, seq 1, the event verbatim.
    const rows = await deliveriesOf(busEndpoint.id);
    expect(rows.length).toBe(1);
    expect(rows[0]!.status).toBe("PENDING");
    expect(rows[0]!.seq).toBe(1);
    expect(rows[0]!.eventType).toBe("workflow.instance.completed");
    expect(rows[0]!.entityType).toBe("workflow_instance");
    expect(rows[0]!.entityId).toBe(instanceId);

    // The worker pass delivers through the fake harness.
    const pass = await runPass();
    expect(pass.delivered).toBe(1);
    const rowsAfter = await deliveriesOf(busEndpoint.id);
    expect(rowsAfter[0]!.status).toBe("DELIVERED");
    expect(rowsAfter[0]!.httpStatus).toBe(200);

    // THE CAPTURED DELIVERY — exactly one, this endpoint's URL.
    const mine = captures.slice(before).filter((c) => c.url === busEndpoint.url);
    expect(mine.length).toBe(1);
    const captured = mine[0]!;
    expect(captured.headers["x-erp-timestamp"]).toMatch(/^\d{10}$/);
    // THE BODY ENVELOPE — the provenance + the event-carried state export
    // (the tenant id never rides the payload).
    const body = JSON.parse(captured.rawBody) as {
      id: string;
      seq: number;
      eventType: string;
      entityType: string;
      entityId: string;
      payload: Record<string, unknown>;
    };
    expect(body.id).toBe(rowsAfter[0]!.id);
    expect(body.seq).toBe(1);
    expect(body.eventType).toBe("workflow.instance.completed");
    expect(body.entityType).toBe("workflow_instance");
    expect(body.payload).toEqual({
      type: "workflow.instance.completed",
      instanceId,
      triggerEntity: "sales_invoice",
      triggerEntityId,
      verdict: "APPROVED",
    });
    // THE HMAC VERIFICATION — recomputed with the show-once secret,
    // compared byte for byte.
    const busTimestamp = captured.headers["x-erp-timestamp"]!;
    const busSignature = captured.headers["x-erp-signature"]!;
    const recomputed = signWebhookPayload(busEndpoint.rawSecret, busTimestamp, captured.rawBody);
    expect(busSignature).toBe(recomputed);
    expect(busSignature).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it("the CDC write-seam emitter: a real partner fires partner.updated at the seam (D-13's partner half)", async () => {
    const partnerEndpoint = await createEndpoint("Partner probe", "/ok-partner", ["partner.updated"]);
    let created: { id: string; code: string } | undefined;
    await withTenant(tenant, async () => {
      created = await partners.create(ownerUserId, {
        kind: "CUSTOMER",
        name: "Webhook CDC Probe",
        nameAr: "مسبار التغييرات",
        taxNumber: null,
        creditLimit: null,
        creditTermsId: null,
        priceListId: null,
      });
    });
    // THE SEAM'S OWN ROW — the delivery rode the same tenant UoW.
    const rows = await deliveriesOf(partnerEndpoint.id);
    expect(rows.length).toBe(1);
    expect(rows[0]!.eventType).toBe("partner.updated");
    expect(rows[0]!.entityType).toBe("partner");
    expect(rows[0]!.entityId).toBe(created!.id);
    expect((rows[0]!.payload as { code?: string }).code).toBe(created!.code);

    const pass = await runPass();
    expect(pass.delivered).toBeGreaterThanOrEqual(1);
    const delivered = await deliveriesOf(partnerEndpoint.id);
    expect(delivered[0]!.status).toBe("DELIVERED");
  });

  it("the failing endpoint: retried with the backoff ladder and auto-disabled at the cap EIGHT (acceptance #5's second half)", async () => {
    const failEndpoint = await createEndpoint("Failing probe", "/fail", ["partner.updated"]);
    urlStatus.set(failEndpoint.url, 500);
    const before = captures.length;

    // One partner event → the failing endpoint's PENDING row.
    await withTenant(tenant, async () => {
      await emitCdcEvent({
        eventType: "partner.updated",
        entityType: "partner",
        entityId: generateUuidV7(),
        payload: { probe: "ladder" },
      });
    });
    const rows = await deliveriesOf(failEndpoint.id);
    expect(rows.length).toBe(1);
    expect(rows[0]!.status).toBe("PENDING");

    // THE LADDER — the virtual clock drives every hop deterministically:
    // after failed attempt k, next_retry = passNow + base × 2^k.
    const t0 = Date.now();
    let clock = t0;
    for (let k = 1; k <= WEBHOOK_ATTEMPT_CAP; k += 1) {
      const pass = await runPass(() => new Date(clock));
      expect(pass.processed).toBeGreaterThanOrEqual(1);
      const row = (await deliveriesOf(failEndpoint.id))[0]!;
      expect(row.attempts).toBe(k);
      if (k < WEBHOOK_ATTEMPT_CAP) {
        expect(row.status).toBe("PENDING");
        const expected = nextRetryAfter(k, new Date(clock)).getTime();
        expect(new Date(row.nextRetryAt!).getTime()).toBe(expected);
        // advance the clock past the row's next_retry for the next pass
        clock = expected + 1_000;
      } else {
        // THE CAP — EXHAUSTED (FAILED is never stored) + the typed
        // auto-disable with the reason + the last_failure stamp.
        expect(row.status).toBe("EXHAUSTED");
        expect(row.httpStatus).toBe(500);
      }
    }

    // THE AUTO-DISABLE — the endpoint's own register row.
    const board = await call("GET", "/api/v1/platform/webhooks", { token: ownerToken });
    const disabled = (board.body.data as Record<string, unknown>[]).find((r) => r.id === failEndpoint.id);
    expect(disabled!.status).toBe("DISABLED");
    expect(String(disabled!.disabledReason)).toContain("attempt cap EIGHT");
    expect(disabled!.lastFailureAt).not.toBeNull();

    // Exactly the cap's own attempts through the harness — never more.
    const attempts = captures.slice(before).filter((c) => c.url === failEndpoint.url);
    expect(attempts.length).toBe(WEBHOOK_ATTEMPT_CAP);

    // A later pass never re-fires an EXHAUSTED row.
    const idle = await runPass(() => new Date(clock + 3_600_000));
    const attemptsAfter = captures.slice(before).filter((c) => c.url === failEndpoint.url);
    expect(attemptsAfter.length).toBe(WEBHOOK_ATTEMPT_CAP);
    expect(idle.processed).toBe(0);

    // THE MANUAL RESEND REFUSES A DISABLED ENDPOINT (typed).
    const exhausted = (await deliveriesOf(failEndpoint.id))[0]!;
    const refused = await call(
      "POST",
      `/api/v1/platform/webhooks/${failEndpoint.id}/deliveries/${exhausted.id}/resend`,
      { token: ownerToken },
    );
    expect(String(refused.status)).toBe("409");
    expect((refused.body.error as { code?: string }).code).toBe("WEBHOOK_ENDPOINT_DISABLED");
  });

  it("the manual resend: the same row re-fired — the seq never moves, the stream replay never duplicates", async () => {
    const delivered = (await deliveriesOf(busEndpoint.id))[0]!;
    expect(delivered.status).toBe("DELIVERED");
    const before = captures.length;

    const resent = await call(
      "POST",
      `/api/v1/platform/webhooks/${busEndpoint.id}/deliveries/${delivered.id}/resend`,
      { token: ownerToken },
    );
    expect(String(resent.status)).toBe("200");
    expect((resent.body.data as { seq: number }).seq).toBe(delivered.seq);

    // The row reset: PENDING, the ladder reset.
    const rows = await deliveriesOf(busEndpoint.id);
    expect(rows[0]!.status).toBe("PENDING");
    expect(rows[0]!.attempts).toBe(0);
    expect(rows[0]!.nextRetryAt).toBeNull();

    // The payload viewer (the console's own read).
    const viewer = await call(
      "GET",
      `/api/v1/platform/webhooks/${busEndpoint.id}/deliveries/${delivered.id}`,
      { token: ownerToken },
    );
    expect(String(viewer.status)).toBe("200");
    expect((viewer.body.data as { eventType: string }).eventType).toBe("workflow.instance.completed");

    // The pass delivers the resend — ONE more capture, the seq unchanged.
    await runPass();
    const after = (await deliveriesOf(busEndpoint.id))[0]!;
    expect(after.status).toBe("DELIVERED");
    expect(after.seq).toBe(delivered.seq);
    expect(captures.slice(before).filter((c) => c.url === busEndpoint.url).length).toBe(1);
  });

  it("the concurrency seq floor: parallel fan-outs produce the gap-free monotonic seq", async () => {
    const seqEndpoint = await createEndpoint("Seq probe", "/ok-seq", ["partner.updated"]);
    await withTenant(tenant, async () => {
      await Promise.all(
        [1, 2, 3, 4, 5].map((n) =>
          fanOutEvent({
            eventType: "partner.updated",
            entityType: "partner",
            entityId: generateUuidV7(),
            payload: { n },
          }),
        ),
      );
    });
    const rows = await deliveriesOf(seqEndpoint.id);
    expect(rows.length).toBe(5);
    const seqs = rows.map((row) => row.seq).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);
    await runPass();
  });

  it("the quota: the per-endpoint hourly budget skips the over-quota endpoint; a malformed row refuses fail-closed", async () => {
    const quotaEndpoint = await createEndpoint("Quota probe", "/ok-quota", ["partner.updated"]);
    await su.query(
      `INSERT INTO tenant_settings (id, tenant_id, key, value, updated_by)
       VALUES ($1, $2, 'api.webhook_quota', $3::jsonb, NULL)
       ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
      [generateUuidV7(), tenant, JSON.stringify({ perEndpointPerHour: 2 })],
    );
    try {
      await withTenant(tenant, async () => {
        for (let n = 1; n <= 3; n += 1) {
          await fanOutEvent({
            eventType: "partner.updated",
            entityType: "partner",
            entityId: generateUuidV7(),
            payload: { n },
          });
        }
      });
      // THE STORM GUARD — the third event never created a row.
      const rows = await deliveriesOf(quotaEndpoint.id);
      expect(rows.length).toBe(2);

      // THE FAIL-CLOSED FLOOR (the W-85 law): a malformed stored row
      // refuses the fan-out typed — never an unbounded pass.
      await su.query(
        `UPDATE tenant_settings SET value = '"not-quota"'::jsonb WHERE tenant_id = $1 AND key = 'api.webhook_quota'`,
        [tenant],
      );
      await expect(
        withTenant(tenant, async () =>
          fanOutEvent({
            eventType: "partner.updated",
            entityType: "partner",
            entityId: generateUuidV7(),
            payload: { probe: "fail-closed" },
          }),
        ),
      ).rejects.toThrow();
      expect((await deliveriesOf(quotaEndpoint.id)).length).toBe(2);
    } finally {
      await su.query(
        `DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'api.webhook_quota'`,
        [tenant],
      );
    }
  });

  it("the sealed rotation: the new secret signs the next delivery; the old one never again", async () => {
    const before = captures.length;
    // A pre-rotation delivery baseline (already DELIVERED by the earlier
    // arms — the resend arm's row).
    const rotate = await call(
      "POST",
      `/api/v1/platform/webhooks/${busEndpoint.id}/rotate-secret`,
      { token: ownerToken },
    );
    expect(String(rotate.status)).toBe("200");
    const data = rotate.body.data as { rawSecret: string; endpoint: Record<string, unknown> };
    expect(data.rawSecret).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(data.rawSecret).not.toBe(busEndpoint.rawSecret);
    expect(data.endpoint.secretRotatedAt).not.toBeNull();

    // The next delivery signs with the NEW secret — the old never again.
    await withTenant(tenant, async () => {
      publishWorkflowEvent({
        type: "workflow.instance.completed",
        tenantId: tenant,
        instanceId: generateUuidV7(),
        triggerEntity: "sales_invoice",
        triggerEntityId: generateUuidV7(),
        verdict: "APPROVED",
      });
    });
    await drainWebhookBusFanOuts();
    await runPass();
    const mine = captures.slice(before).filter((c) => c.url === busEndpoint.url);
    expect(mine.length).toBe(1);
    const newTimestamp = mine[0]!.headers["x-erp-timestamp"]!;
    const newSignature = mine[0]!.headers["x-erp-signature"]!;
    const withNew = signWebhookPayload(data.rawSecret, newTimestamp, mine[0]!.rawBody);
    expect(newSignature).toBe(withNew);
    const withOld = signWebhookPayload(busEndpoint.rawSecret, newTimestamp, mine[0]!.rawBody);
    expect(withOld).not.toBe(newSignature);
    busEndpoint = { id: busEndpoint.id, url: busEndpoint.url, rawSecret: data.rawSecret };
  });

  it("the disable/enable ladder + the parked delivery (a disabled endpoint's row parks, never hammered)", async () => {
    const parkEndpoint = await createEndpoint("Park probe", "/ok-park", ["partner.updated"]);
    await withTenant(tenant, async () => {
      await fanOutEvent({
        eventType: "partner.updated",
        entityType: "partner",
        entityId: generateUuidV7(),
        payload: { probe: "park" },
      });
    });
    expect((await deliveriesOf(parkEndpoint.id)).length).toBe(1);

    // The manual disable — the DISABLED shape floor.
    const disabled = await call("POST", `/api/v1/platform/webhooks/${parkEndpoint.id}/disable`, {
      token: ownerToken,
    });
    expect(String(disabled.status)).toBe("200");
    expect((disabled.body.data as { status: string }).status).toBe("DISABLED");

    // A DISABLED endpoint never subscribes (no new rows) and its pending
    // row PARKS on the pass — PENDING with the far probe, never hammered.
    await withTenant(tenant, async () => {
      await fanOutEvent({
        eventType: "partner.updated",
        entityType: "partner",
        entityId: generateUuidV7(),
        payload: { probe: "park-2" },
      });
    });
    expect((await deliveriesOf(parkEndpoint.id)).length).toBe(1);
    const before = captures.length;
    const pass = await runPass();
    expect(pass.retried).toBeGreaterThanOrEqual(1);
    const row = (await deliveriesOf(parkEndpoint.id))[0]!;
    expect(row.status).toBe("PENDING");
    expect(row.nextRetryAt).not.toBeNull();
    expect(captures.slice(before).filter((c) => c.url === parkEndpoint.url).length).toBe(0);

    // THE RE-ENABLE + the manual resend resume it (the console's path).
    const enabled = await call("POST", `/api/v1/platform/webhooks/${parkEndpoint.id}/enable`, {
      token: ownerToken,
    });
    expect(String(enabled.status)).toBe("200");
    expect((enabled.body.data as { status: string }).status).toBe("ACTIVE");
    const resent = await call(
      "POST",
      `/api/v1/platform/webhooks/${parkEndpoint.id}/deliveries/${row.id}/resend`,
      { token: ownerToken },
    );
    expect(String(resent.status)).toBe("200");
    await runPass();
    const resumed = (await deliveriesOf(parkEndpoint.id))[0]!;
    expect(resumed.status).toBe("DELIVERED");
  });

  it("the delivery console reads: the per-endpoint history renders the ledger rows verbatim", async () => {
    const history = await call("GET", `/api/v1/platform/webhooks/${busEndpoint.id}/deliveries`, {
      token: ownerToken,
    });
    expect(String(history.status)).toBe("200");
    const rows = history.body.data as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) {
      expect(row.eventType).toBe("workflow.instance.completed");
      expect(row.payload).toBeDefined();
      expect(row.seq).toBeDefined();
    }
    // THE NOT-FOUND PAIR renders typed (A7 parity — the unknown and
    // the foreign render identically; the deliveries read's own floor).
    const missing = await call(
      "GET",
      "/api/v1/platform/webhooks/00000000-0000-0000-0000-000000000000/deliveries",
      { token: ownerToken },
    );
    expect(String(missing.status)).toBe("404");
    expect((missing.body.error as { code?: string }).code).toBe("WEBHOOK_NOT_FOUND");
  });
});

/** The spec's own drive — the real clock by default (the ladder's arms
 * pass the virtual one). */
async function runPass(now?: () => Date): Promise<{
  processed: number;
  delivered: number;
  retried: number;
  exhausted: number;
  errors: number;
}> {
  return runWebhookDeliveryPass(now === undefined ? undefined : { now });
}

// THE LADDER'S OWN ARITHMETIC — the base × 2^attempt law asserted once
// directly (the pass arms above drive it end-to-end).
describe("the backoff ladder arithmetic (the base × 2^attempt law)", () => {
  it("the next_retry after each failed attempt", () => {
    const t0 = new Date("2026-12-05T12:00:00.000Z");
    expect(nextRetryAfter(1, t0).toISOString()).toBe(
      new Date(t0.getTime() + WEBHOOK_BACKOFF_BASE_SECONDS * 2 * 1000).toISOString(),
    );
    expect(nextRetryAfter(2, t0).toISOString()).toBe(
      new Date(t0.getTime() + WEBHOOK_BACKOFF_BASE_SECONDS * 4 * 1000).toISOString(),
    );
    expect(nextRetryAfter(7, t0).toISOString()).toBe(
      new Date(t0.getTime() + WEBHOOK_BACKOFF_BASE_SECONDS * 128 * 1000).toISOString(),
    );
  });
});
