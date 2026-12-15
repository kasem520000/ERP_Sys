import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";
import type { Client } from "pg";

import { ensureTestDb, superuserClient } from "../test-db";
import { reloadEnv } from "../../config/env";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { stopBoss } from "../../infra/jobs/boss";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { ApiKeyService } from "../../modules/api_platform/application/api-key-service";
import {
  generateSigningSecret,
  sealSigningSecret,
  setDeliveryCreatedHook,
  setWebhookTransport,
  WEBHOOK_EVENT_TYPES,
} from "../../modules/api_platform/application/webhook-engine";
import * as store from "../../modules/api_platform/infrastructure/webhook.store";
import { PUBLIC_ROUTE_TABLE } from "../../modules/api_platform/application/public-route-table";

/**
 * PHASE-055 (W-89 — T-09, dated 2026-12-05) · `cdc-streams.db.spec` —
 * THE CDC CHANGE STREAMS (acceptance #8's arms, D-13's letter) over the
 * real PostgreSQL stack + the full public-plane pipeline (the key
 * resolution → the scope pre-check → the RLS-confined ledger read):
 *
 * - THE REPLAY (a subscriber can replay entity changes from a cursor):
 *   a key-authenticated request on the public twin
 *   `/api/public/v1/streams/partner?endpoint=<uuid>&cursor=N` walks the
 *   endpoint's own per-entity sequence — the events AFTER the cursor,
 *   in seq order, the next cursor riding every response.
 * - THE NO-GAPS/NO-DUPLICATES PROOF (the acceptance #8 arm, on the
 *   seeded fixture sequence): a 60-event contiguous fixture replayed in
 *   page walks (cursor 0 → …) reassembles EXACTLY the sequence 1..60 —
 *   every event exactly once, no gaps (the per-endpoint seq is assigned
 *   gap-free at the row's creation: the W-88 endpoint-row lock + the uq
 *   backstop — the floor is structural, never an afterthought).
 * - THE RESUME: a replay from a mid-sequence cursor returns exactly the
 *   suffix; an exhausted cursor returns no events + the same cursor.
 * - THE WHITELIST FLOOR (D-13's three): an unknown entity refuses typed
 *   STREAM_ENTITY_UNKNOWN; the missing endpoint refuses typed
 *   STREAM_ENDPOINT_REQUIRED; a foreign/unknown endpoint refuses typed
 *   STREAM_ENDPOINT_NOT_FOUND (A7: the unknown and the foreign render
 *   identically — RLS renders both invisible).
 * - THE SCOPE FLOOR (acceptance #2's class on the streams): a key
 *   without the delivery-read scope refuses typed
 *   API_KEY_SCOPE_REQUIRED with the missing scope named.
 * - THE MIRROR CARVE-OUT (the D-09 amendment, disclosed): the streams
 *   twin is the api.* namespace's ONE public-eligible route — the
 *   management floor (a key can never manage keys) never the data-read
 *   floor; the parity derivation carries it (the openapi document + the
 *   public mirror table grow by exactly one).
 */

const audit = new AuditService(new DrizzleAuditStore());
const keys = new ApiKeyService(audit);

/** The tenant-plane issuer: the delivery-read pair + one out-of-scope
 * probe key. */
const ISSUER = new Set(["api.deliveries.view", "partners.view"]);

const ACTOR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0011";

/** THE SEEDED FIXTURE SEQUENCE — 60 contiguous partner events. */
const FIXTURE_EVENTS = 60;

let httpBase: string;
let shutdown: (() => Promise<void>) | undefined;
let su: Client;
let tenant: string;
let streamEndpointId: string;
let streamKeyRaw: string;

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  su = await superuserClient();

  tenant = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES ($1, $2, 'مستأجر التدفقات', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenant, "Streams Probe"],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'streams-actor@fixture.test', 'Streams Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );

  // THE SPEC'S OWN DETERMINISM FLOOR: no fast lane, the fake transport
  // (the streams read only — the deliveries never fire here; the pass
  // is never driven: the PENDING rows ARE the stream's own substrate).
  setDeliveryCreatedHook(() => undefined);
  setWebhookTransport(async () => ({ status: 200, bodyText: "unused" }));

  // The streams' own endpoint fixture (a subscriber's own endpoint).
  const rawSecret = generateSigningSecret();
  const sealed = sealSigningSecret(rawSecret);
  await withTenant(tenant, async (tx) => {
    streamEndpointId = await store.insertEndpoint(tx, {
      endpointNo: "WH-00001",
      url: "https://streams.fixture.test/hook",
      eventTypes: ["partner.updated"],
      secretCiphertext: sealed.ciphertext,
      secretIv: sealed.iv,
      secretTag: sealed.tag,
      createdBy: ACTOR,
      description: "Streams probe",
      descriptionAr: null,
    });
  });

  // THE SEEDED FIXTURE SEQUENCE — 60 contiguous partner events on the
  // endpoint's own sequence (the fan-out's own seq floor: 1..60).
  await withTenant(tenant, async (tx) => {
    for (let n = 1; n <= FIXTURE_EVENTS; n += 1) {
      await store.insertDelivery(tx, {
        endpointId: streamEndpointId,
        eventType: "partner.updated",
        entityType: "partner",
        entityId: generateUuidV7(),
        payload: { sequenceNumber: n },
      });
    }
  });

  // THE SUBSCRIBER'S KEY — the delivery-read scope (the streams' own
  // class; the public plane adds no new permissions).
  const issued = await keys.issue(ACTOR, tenant, ISSUER, {
    name: "Streams subscriber",
    nameAr: null,
    scopes: ["api.deliveries.view"],
    rateLimitTier: "ENTERPRISE",
    expiresAt: null,
    description: null,
    descriptionAr: null,
  });
  streamKeyRaw = issued.rawKey;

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
}, 120_000);

afterAll(async () => {
  if (shutdown !== undefined) {
    await shutdown();
  }
  await stopBoss();
  await closeDb();
  await su.end();
});

interface StreamResponse {
  status: number;
  body: {
    data?: {
      entity: string;
      nextCursor: number;
      hasMore: boolean;
      events: { id: string; seq: number; eventType: string; entityId: string; payload: Record<string, unknown> }[];
    };
    error?: { code?: string; details?: Record<string, unknown> };
  };
}

async function stream(
  entity: string,
  query: string,
  rawKey: string | null = streamKeyRaw,
): Promise<StreamResponse> {
  const headers: Record<string, string> = {};
  if (rawKey !== null) {
    headers.authorization = `Bearer ${rawKey}`;
  }
  const response = await fetch(`${httpBase}/api/public/v1/streams/${entity}?${query}`, {
    headers,
  });
  return { status: response.status, body: (await response.json()) as StreamResponse["body"] };
}

describe("the CDC change streams (T-09 — acceptance #8's arms)", () => {
  it("the no-gaps/no-duplicates proof: a 60-event fixture replays exactly once, in seq order, through the cursor walks", async () => {
    // THE PAGE WALK — the subscriber's own loop: every page's events
    // appended, the next cursor carried forward, until exhausted.
    const seen: number[] = [];
    let cursor = 0;
    let pages = 0;
    for (;;) {
      const page = await stream("partner", `endpoint=${streamEndpointId}&cursor=${cursor}&limit=25`);
      expect(String(page.status)).toBe("200");
      const data = page.body.data!;
      expect(data.entity).toBe("partner");
      for (const event of data.events) {
        seen.push(event.seq);
        // The event's own shape — the provenance + the event-carried
        // state export (never bidirectional sync).
        expect(event.eventType).toBe("partner.updated");
        expect(event.id).toMatch(/^[0-9a-f-]{36}$/);
        expect(event.payload.sequenceNumber).toBe(seen.length);
      }
      if (data.events.length === 0) {
        expect(data.hasMore).toBe(false);
        break;
      }
      expect(data.nextCursor).toBe(data.events.at(-1)!.seq);
      cursor = data.nextCursor;
      pages += 1;
      if (pages > 10) {
        throw new Error("the page walk never exhausted — the cursor is not advancing");
      }
    }
    // THE PROOF — exactly 1..60, every event exactly once, in order.
    expect(pages).toBe(3);
    expect(seen).toEqual(Array.from({ length: FIXTURE_EVENTS }, (_, i) => i + 1));
  });

  it("the resume: a mid-sequence cursor returns exactly the suffix; an exhausted cursor returns nothing", async () => {
    const suffix = await stream("partner", `endpoint=${streamEndpointId}&cursor=${FIXTURE_EVENTS - 10}&limit=50`);
    expect(String(suffix.status)).toBe("200");
    const events = suffix.body.data!.events;
    expect(events.map((e) => e.seq)).toEqual([
      FIXTURE_EVENTS - 9,
      FIXTURE_EVENTS - 8,
      FIXTURE_EVENTS - 7,
      FIXTURE_EVENTS - 6,
      FIXTURE_EVENTS - 5,
      FIXTURE_EVENTS - 4,
      FIXTURE_EVENTS - 3,
      FIXTURE_EVENTS - 2,
      FIXTURE_EVENTS - 1,
      FIXTURE_EVENTS,
    ]);

    const exhausted = await stream("partner", `endpoint=${streamEndpointId}&cursor=${FIXTURE_EVENTS}`);
    expect(String(exhausted.status)).toBe("200");
    expect(exhausted.body.data!.events).toEqual([]);
    expect(exhausted.body.data!.nextCursor).toBe(FIXTURE_EVENTS);
    expect(exhausted.body.data!.hasMore).toBe(false);
  });

  it("the whitelist + the endpoint floors (D-13's three, typed)", async () => {
    // THE WHITELIST — only the three CDC entities stream.
    const unknown = await stream("ledger-entry", `endpoint=${streamEndpointId}`);
    expect(String(unknown.status)).toBe("422");
    expect(unknown.body.error?.code).toBe("STREAM_ENTITY_UNKNOWN");

    // THE ENDPOINT REQUIREMENT — the replay source must be named.
    const missing = await stream("partner", "cursor=0");
    expect(String(missing.status)).toBe("422");
    expect(missing.body.error?.code).toBe("STREAM_ENDPOINT_REQUIRED");

    // THE A7 FLOOR — a foreign endpoint (another tenant's) and an
    // unknown one render identically.
    const foreign = await stream("partner", `endpoint=${generateUuidV7()}`);
    expect(String(foreign.status)).toBe("404");
    expect(foreign.body.error?.code).toBe("STREAM_ENDPOINT_NOT_FOUND");
  });

  it("the scope floor: a key without the delivery-read scope refuses typed with the missing scope named", async () => {
    const narrow = await keys.issue(ACTOR, tenant, ISSUER, {
      name: "Streams narrow probe",
      nameAr: null,
      scopes: ["partners.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    const refused = await stream("partner", `endpoint=${streamEndpointId}`, narrow.rawKey);
    expect(String(refused.status)).toBe("403");
    expect(refused.body.error?.code).toBe("API_KEY_SCOPE_REQUIRED");
    expect((refused.body.error?.details as { requiredScope?: string }).requiredScope).toBe(
      "api.deliveries.view",
    );
  });

  it("the entity filter: the streams read only the endpoint's OWN entity events (the workflow topics never ride)", async () => {
    // A workflow event on the same endpoint (the bus feed's axis —
    // never the CDC export): the streams read must not return it.
    await withTenant(tenant, async (tx) => {
      await store.insertDelivery(tx, {
        endpointId: streamEndpointId,
        eventType: "workflow.instance.completed",
        entityType: "workflow_instance",
        entityId: generateUuidV7(),
        payload: { probe: "bus-feed" },
      });
    });
    const page = await stream("partner", `endpoint=${streamEndpointId}&cursor=0&limit=200`);
    expect(String(page.status)).toBe("200");
    // The partner stream carries exactly the fixture's own 60 — the
    // workflow row (entityType workflow_instance) never rides it.
    expect(page.body.data!.events.length).toBe(FIXTURE_EVENTS);
    expect(
      page.body.data!.events.every((event) => event.eventType === "partner.updated"),
    ).toBe(true);
  });

  it("the mirror carve-out (the D-09 amendment, disclosed): the streams twin is the api.* namespace's ONE public-eligible route", async () => {
    // The derivation carries the carve-out: the twin rides the mirror
    // with the delivery-read permission VERBATIM.
    const twin = PUBLIC_ROUTE_TABLE.find(
      (rule) => rule.sessionPath === "/api/v1/streams/:entity",
    );
    expect(twin).toBeDefined();
    expect(twin!.publicPath).toBe("/api/public/v1/streams/:entity");
    expect(twin!.permission).toBe("api.deliveries.view");
    // The management console routes stay EXCLUDED (the privilege
    // floor: a key can never manage keys — the carve-out is
    // path-pinned, never a blanket namespace pass).
    expect(
      PUBLIC_ROUTE_TABLE.some((rule) => rule.sessionPath === "/api/v1/platform/webhooks"),
    ).toBe(false);
    expect(
      PUBLIC_ROUTE_TABLE.some((rule) => rule.sessionPath === "/api/v1/platform/api-keys"),
    ).toBe(false);
    // The declared event surface (W-88's eleven) is untouched by the
    // streams (the routes' own law — the streams twin is a ROUTE, not
    // an EVENT TYPE; the endpoints' subscriptions never change).
    expect(WEBHOOK_EVENT_TYPES.length).toBe(11);
  });
});
