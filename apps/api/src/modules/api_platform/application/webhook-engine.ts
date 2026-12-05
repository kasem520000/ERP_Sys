import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

import { Injectable, type OnModuleDestroy } from "@nestjs/common";

import { env } from "../../../config/env";
import { childLogger } from "../../../infra/observability/logger";
import { requireTenantContext, withTenant } from "../../../infra/db/tenant-context";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { parseSettingValue } from "../../configuration/domain/settings-schema";
import {
  onWorkflowEvent,
  WORKFLOW_EVENT_TOPICS,
  type WorkflowEvent,
} from "../../workflow/application/workflow-events";
import * as store from "../infrastructure/webhook.store";

/**
 * PHASE-055 (W-88 — T-08, IN-21/UX-09, D-12, dated 2026-12-05): THE
 * OUTBOUND WEBHOOK ENGINE — the tenant's events fanned out to the
 * tenant's own subscribed https endpoints, HMAC-signed, retried on the
 * exponential backoff ladder, auto-disabled at the attempt cap EIGHT.
 *
 * THE EVENT SOURCES (D-12's pair):
 * - THE 052 BUS CONSUMER (`WebhookBusConsumer` below) — the eight
 *   `workflow.*` topics (the first feed, delivered by PHASE-052): the
 *   consumer subscribes at provider instantiation and acts INSIDE the
 *   emitting request's envelope (the bus's own law — the envelope
 *   precedent is the 052 alert adapter's own shape verbatim: the
 *   in-flight set, the drain surface, the catch-and-continue). The
 *   fan-out's delivery rows ride the SAME ambient tenant UoW as the
 *   business act (a rolled-back act leaves no event behind) — the
 *   ambient tx IS the emitting transaction, never a nested one.
 * - THE CDC EMITTERS (D-13's write-seam half, riding this wave): the
 *   three-entity whitelist — `invoice.created` (the sales-invoice
 *   POSTED seam) · `payment.received` (the treasury receipt POSTED
 *   seam) · `partner.updated` (the partners create/update seams) — the
 *   application-layer emitters at the modules' own posting seams, never
 *   DB triggers (the audited-adapter law). Every emitter is
 *   best-effort (`emitCdcEvent`'s own catch-and-continue): a webhook
 *   failure NEVER blocks the business act (the feature degrades,
 *   never the platform — the einvoicing precedent).
 *
 * THE SIGNATURE (D-12's letter): HMAC-SHA256 over `timestamp + "." +
 * rawBody` with the endpoint's unsealed signing secret — the
 * `X-ERP-Signature: sha256=<hex>` + `X-ERP-Timestamp` header pair. The
 * raw signing secret exists exactly ONCE (the creation/rotation
 * response — the show-once law, INV-040's own class); at rest it is the
 * AES-256-GCM sealed triple (ciphertext + iv + tag), the
 * sealed-credential pattern the communication providers set.
 *
 * THE RETRY LADDER: the exponential backoff base × 2^attempt (the base
 * 30 seconds — the storm guard), the attempt cap EIGHT (at the cap the
 * delivery row lands EXHAUSTED + the endpoint auto-DISABLED with the
 * typed reason — FAILED is never stored, one ladder to keep honest).
 *
 * THE QUOTA (the per-endpoint delivery budget — D-12's storm guard):
 * settings-plane product data (`api.webhook_quota`, the per-endpoint
 * trailing-hour budget, default 1,000/hour), counted from the ledger
 * rows, fail-closed on a malformed stored row (the W-85 law — never
 * an unbounded pass).
 */

const log = childLogger({ module: "webhooks" });

// -- the declared event surface -----------------------------------------------

/** The CDC entity events (D-13's three-entity whitelist — the iPaaS
 * recipe set's own three: invoice-created · payment-received ·
 * partner-updated). The entityType axis is the CDC streams' own entity
 * (W-89's `/streams/:entity` reads the SAME axis). */
export const CDC_EVENT_TYPES = Object.freeze(["invoice.created", "payment.received", "partner.updated"]);

/** The declared subscription surface — the eight workflow topics + the
 * three CDC entity events (the eligibility floor: an endpoint can only
 * subscribe to event types the platform declares — never a silent
 * subscription to a topic nobody emits). */
export const WEBHOOK_EVENT_TYPES: readonly string[] = Object.freeze([
  ...WORKFLOW_EVENT_TOPICS,
  ...CDC_EVENT_TYPES,
]);

// -- the signing secret (the sealed-credential pattern) ------------------------

const DEV_KEY_MATERIAL = createHash("sha256").update("erp-dev-webhook-secret-key-do-not-use-in-prod").digest();

function keyMaterial(): { keyId: string; key: Buffer } {
  const raw = env.WEBHOOK_SECRET_KEY ?? env.IDENTITY_SECRET_KEY;
  if (raw !== undefined && raw !== "") {
    const key = Buffer.from(raw, "base64");
    if (key.length !== 32) {
      throw new Error("WEBHOOK_SECRET_KEY must be 32 bytes (base64)");
    }
    return { keyId: env.WEBHOOK_SECRET_KEY_ID ?? env.IDENTITY_SECRET_KEY_ID ?? "v1", key };
  }
  if (env.NODE_ENV === "production") {
    throw new Error("WEBHOOK_SECRET_KEY (or IDENTITY_SECRET_KEY) is required in production");
  }
  return { keyId: "dev", key: DEV_KEY_MATERIAL };
}

/** The raw signing secret shape: whsec_ + 256 bits of entropy
 * (base64url) — shown exactly ONCE, at creation/rotation. */
export function generateSigningSecret(): string {
  return `whsec_${randomBytes(32).toString("base64url")}`;
}

export interface SealedSecret {
  readonly ciphertext: string;
  readonly iv: string;
  readonly tag: string;
}

export function sealSigningSecret(raw: string): SealedSecret {
  const { key } = keyMaterial();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
  };
}

export function openSigningSecret(sealed: SealedSecret): string {
  const { key } = keyMaterial();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64url"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(sealed.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

// -- the signature (D-12's letter) ---------------------------------------------

/** HMAC-SHA256 over `timestamp + "." + rawBody` — the X-ERP-Signature
 * value (`sha256=<hex>`); the X-ERP-Timestamp carries the same unix
 * seconds (the verifier recomputes the MAC over exactly these bytes). */
export function signWebhookPayload(secret: string, timestamp: string, rawBody: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex")}`;
}

/** The delivered body envelope — the event's provenance + the
 * event-carried state export (never bidirectional sync, the doc's own
 * boundary). The consumer reconciles by the delivery id (stable) and the
 * per-endpoint seq (the CDC streams' own floor). */
export interface WebhookBodyEnvelope {
  readonly id: string;
  readonly seq: number;
  readonly eventType: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly occurredAt: string;
  readonly payload: Record<string, unknown>;
}

// -- the transport (the fake delivery harness's injection point) -----------------

export interface WebhookTransportResult {
  readonly status: number;
  readonly bodyText: string;
}

export type WebhookTransport = (
  url: string,
  rawBody: string,
  headers: Record<string, string>,
) => Promise<WebhookTransportResult>;

/** The default transport — the real https POST with a 10-second abort
 * (a hanging endpoint never hangs the worker). */
const defaultTransport: WebhookTransport = async (url, rawBody, headers) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: rawBody,
    signal: AbortSignal.timeout(10_000),
  });
  const bodyText = await response.text().catch(() => "");
  return { status: response.status, bodyText };
};

let transport: WebhookTransport = defaultTransport;

/** The fake delivery harness's injection point — the specs install a
 * capturing transport (the acceptance #5 arm's own harness); restored
 * with resetWebhookTransport. Test-only, never a production path. */
export function setWebhookTransport(custom: WebhookTransport): void {
  transport = custom;
}

export function resetWebhookTransport(): void {
  transport = defaultTransport;
}

// -- the fast-lane hook (the module wires the pg-boss enqueue at boot) ----------

/** The delivery-created hook — the fast lane's injection point: the
 * module wires the pg-boss enqueue at boot (webhook-jobs.ts); the
 * default no-op keeps the engine free of any queue dependency (the
 * delivery row is the source of truth; the sweep delivers everything
 * the queue misses). */
let onDeliveryCreated: (tenantId: string, deliveryId: string) => void = () => undefined;

export function setDeliveryCreatedHook(hook: (tenantId: string, deliveryId: string) => void): void {
  onDeliveryCreated = hook;
}

// -- the backoff ladder (D-12's letter) ------------------------------------------

/** The exponential backoff base — 30 seconds (the storm guard; the
 * ladder 30 · 60 · 120 · 240 · 480 · 960 · 1920 · EXHAUSTED at 8). */
export const WEBHOOK_BACKOFF_BASE_SECONDS = 30;

/** The attempt cap EIGHT (D-12's letter — the auto-disable feed). */
export const WEBHOOK_ATTEMPT_CAP = 8;

/** The next_retry after `attempts` failed attempts: base × 2^attempt. */
export function nextRetryAfter(attempts: number, now: Date = new Date()): Date {
  const seconds = WEBHOOK_BACKOFF_BASE_SECONDS * 2 ** attempts;
  return new Date(now.getTime() + seconds * 1000);
}

/** A parked delivery's probe interval (an endpoint that is not ACTIVE —
 * the row stays PENDING, never hammered: one probe per hour). */
const PARKED_PROBE_SECONDS = 3600;

// -- the fan-out (the subscription matching + the ledger writes) -----------------

export interface OutboundEventInput {
  readonly eventType: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly payload: Record<string, unknown>;
}

/**
 * THE FAN-OUT — the ambient tenant's ACTIVE endpoints whose
 * event_types carry the event each get ONE delivery row (the
 * per-endpoint monotonic seq assigned at the row's creation — D-13's
 * replay floor, the endpoint-row lock the concurrency floor). The
 * per-endpoint quota is counted from the ledger FIRST (fail-closed on
 * a malformed stored row — the W-85 law); an over-quota endpoint's
 * event is skipped (the storm guard, logged — the feature degrades,
 * never the platform).
 *
 * THE ENVELOPE LAW (the 052 bus's own): the fan-out runs inside the
 * EMITTING request's ambient tenant UoW — the rows ride the emitter's
 * own transaction (never a nested one: a rolled-back act leaves no
 * event behind).
 */
export async function fanOutEvent(input: OutboundEventInput): Promise<readonly store.WebhookDeliveryRow[]> {
  const context = requireTenantContext();
  const tx = context.tx;
  if (tx === undefined) {
    throw new Error("webhook fan-out requires an ambient tenant scope (the emitting request's envelope)");
  }
  return fanOutOver(tx, context.tenantId, input);
}

/** The fan-out's own-UoW form — the bus consumer's path (disclosed
 * below): the delivery rows open the VERIFIED tenant's own transaction
 * (never the committing emitter's handle — the async-consumer race). */
async function fanOutOver(
  tx: Parameters<typeof store.listMatchingEndpoints>[0],
  tenantId: string,
  input: OutboundEventInput,
): Promise<readonly store.WebhookDeliveryRow[]> {
  const endpoints = await store.listMatchingEndpoints(tx, input.eventType);
  const quota = parseSettingValue(
    "api.webhook_quota",
    await readEffectiveSetting("api.webhook_quota"),
  ) as { perEndpointPerHour: number };
  const created: store.WebhookDeliveryRow[] = [];
  for (const endpoint of endpoints) {
    const recent = await store.countRecentDeliveries(tx, endpoint.id);
    if (recent >= quota.perEndpointPerHour) {
      log.warn(
        { action: "webhook-quota-skip", endpointId: endpoint.id, eventType: input.eventType, recent },
        "webhook fan-out skipped an over-quota endpoint (the per-endpoint hourly budget)",
      );
      continue;
    }
    const row = await store.insertDelivery(tx, {
      endpointId: endpoint.id,
      eventType: input.eventType,
      entityType: input.entityType,
      entityId: input.entityId,
      payload: input.payload,
    });
    created.push(row);
    // The fast lane's own enqueue (best-effort — the hook's default
    // no-op holds the engine queue-free; the sweep is the backstop).
    onDeliveryCreated(tenantId, row.id);
  }
  return created;
}

/**
 * THE CDC EMITTER (the write-seam half, D-13) — the best-effort fan-out
 * the posting/issuance seams call: a webhook failure NEVER blocks the
 * business act (caught + logged; the delivery rows that were created
 * ride the same UoW — a rolled-back act leaves no event behind).
 */
export async function emitCdcEvent(input: OutboundEventInput): Promise<void> {
  try {
    await fanOutEvent(input);
  } catch (error) {
    log.warn(
      { action: "webhook-cdc-degraded", eventType: input.eventType, err: error },
      "the cdc webhook fan-out degraded (the business act is untouched)",
    );
  }
}

// -- the delivery worker (the retry ladder + the auto-disable) -------------------

export interface DeliveryPassResult {
  readonly processed: number;
  readonly delivered: number;
  readonly retried: number;
  readonly exhausted: number;
  readonly errors: number;
}

/**
 * THE DELIVERY PASS — the worker's own hop (plain-callable, the specs
 * drive it without pg-boss — the einvoicing precedent): every ACTIVE
 * tenant's due PENDING deliveries (the fresh rows + the retry rows
 * whose next_retry has arrived) POST through the transport. One
 * delivery's failure never stops the pass (the per-row catch); the
 * success/retry/cap hops write the ledger + the endpoint stamps. The
 * `now` parameter is the pass's own clock (the specs' virtual clock
 * drives the ladder deterministically; production runs the real one).
 */
export async function runWebhookDeliveryPass(
  options?: { limit?: number; now?: () => Date },
): Promise<DeliveryPassResult> {
  const limit = options?.limit ?? 50;
  const now = options?.now ?? (() => new Date());
  const tally = { processed: 0, delivered: 0, retried: 0, exhausted: 0, errors: 0 };
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async () => {
      const due = await store.findDueDeliveries(limit, now());
      for (const delivery of due) {
        tally.processed += 1;
        try {
          const outcome = await deliverOne(delivery, now);
          if (outcome === "DELIVERED") {
            tally.delivered += 1;
          } else if (outcome === "EXHAUSTED") {
            tally.exhausted += 1;
          } else {
            tally.retried += 1;
          }
        } catch (error) {
          tally.errors += 1;
          log.warn(
            { action: "webhook-delivery-error", deliveryId: delivery.id, err: error },
            "a webhook delivery pass row failed (the pass continues)",
          );
        }
      }
    });
  }
  return tally;
}

/** One delivery's own hop: the signed POST → the ledger hop (DELIVERED
 * · RETRIED · EXHAUSTED-at-the-cap). Returns the outcome class. */
export async function deliverOne(
  delivery: store.WebhookDeliveryRow,
  now: () => Date = () => new Date(),
): Promise<"DELIVERED" | "RETRIED" | "EXHAUSTED"> {
  const endpoint = await store.findEndpointById(delivery.endpointId);
  if (endpoint === undefined || endpoint.status !== "ACTIVE") {
    // The endpoint vanished or was disabled — the delivery PARKS (one
    // probe per hour, never auto-EXHAUSTED by an absence; the console
    // shows the row + the re-enable act resumes it).
    log.warn(
      { action: "webhook-delivery-parked", deliveryId: delivery.id, endpointId: delivery.endpointId },
      "the delivery's endpoint is not ACTIVE — the row parks PENDING",
    );
    await store.parkDelivery(delivery.id, new Date(now().getTime() + PARKED_PROBE_SECONDS * 1000));
    return "RETRIED";
  }
  const secret = openSigningSecret({
    ciphertext: endpoint.secretCiphertext,
    iv: endpoint.secretIv,
    tag: endpoint.secretTag,
  });
  const body: WebhookBodyEnvelope = {
    id: delivery.id,
    seq: delivery.seq,
    eventType: delivery.eventType,
    entityType: delivery.entityType,
    entityId: delivery.entityId,
    occurredAt: delivery.createdAt,
    payload: delivery.payload,
  };
  const rawBody = JSON.stringify(body);
  // The house integer idiom (the W-85 Retry-After precedent): `| 0`
  // coerces the seconds — never Math.floor (the ADR-0009 lint law).
  const timestamp = ((now().getTime() / 1000) | 0).toString();
  const signature = signWebhookPayload(secret, timestamp, rawBody);
  const response = await transport(endpoint.url, rawBody, {
    "x-erp-signature": signature,
    "x-erp-timestamp": timestamp,
  });
  const digest = createHash("sha256").update(response.bodyText, "utf8").digest("hex").slice(0, 64);
  if (response.status >= 200 && response.status <= 299) {
    await store.markDeliveryDelivered(delivery.id, response.status, digest);
    return "DELIVERED";
  }
  if (delivery.attempts + 1 >= WEBHOOK_ATTEMPT_CAP) {
    await store.markDeliveryExhausted(delivery.id, response.status, digest);
    return "EXHAUSTED";
  }
  await store.markDeliveryRetry(
    delivery.id,
    response.status,
    digest,
    nextRetryAfter(delivery.attempts + 1, now()),
  );
  return "RETRIED";
}

// -- the 052 bus consumer (the first feed — the eight workflow topics) ------------

/** The workflow event's own outbound mapping: the entityType/entityId
 * axes (the streams' own axes) + the event-carried state export (the
 * event object minus the tenant id — the export never claims another
 * tenant's scope). */
export function toOutboundEvent(event: WorkflowEvent): OutboundEventInput {
  const { tenantId: _tenantId, ...payload } = event;
  const stepEvent = "stepInstanceId" in event ? event.stepInstanceId : undefined;
  return {
    eventType: event.type,
    entityType: event.type.startsWith("workflow.step.") ? "workflow_step" : "workflow_instance",
    entityId: stepEvent ?? event.instanceId,
    payload: payload as Record<string, unknown>,
  };
}

/**
 * THE BUS CONSUMER — the eight workflow topics' own subscription (the
 * first feed), the 052 alert adapter's envelope law verbatim: the
 * consumer acts INSIDE the emitting request's envelope (the ambient
 * tenant IS the emitter's own — a rogue emission with no ambient scope
 * or a foreign tenant skips silently), the in-flight set carries the
 * async fan-outs (the single-connection serialization lands them
 * inside the emitting transaction), and the catch-and-continue holds:
 * a failed fan-out NEVER blocks the emitting chain.
 */
/** The in-flight fan-outs (the spec's own drain surface — the wiring
 * never awaits them; the single-connection serialization lands them
 * inside the emitting transaction). */
const busInFlight = new Set<Promise<void>>();

/** The spec's drain surface: await every in-flight bus fan-out (the DB
 * spec's assert phase — deterministic regardless of the interleaving;
 * the wiring never calls this). */
export async function drainWebhookBusFanOuts(): Promise<void> {
  while (busInFlight.size > 0) {
    await Promise.all([...busInFlight]);
  }
}

@Injectable()
export class WebhookBusConsumer implements OnModuleDestroy {
  private readonly unsubscribers: readonly (() => void)[];

  constructor() {
    this.unsubscribers = WORKFLOW_EVENT_TOPICS.map((topic) =>
      onWorkflowEvent(topic as WorkflowEvent["type"], (event) => {
        handleWorkflowEvent(event);
      }),
    );
  }

  onModuleDestroy(): void {
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
  }
}

function handleWorkflowEvent(event: WorkflowEvent): void {
  const run = (async () => {
    // THE ENVELOPE LAW (the 052 bus's own): the ambient tenant must BE
    // the emitter's own — the guard runs SYNCHRONOUSLY, before the first
    // await (a rogue emission with no ambient scope or a foreign tenant
    // skips silently — never a foreign fan-out).
    const context = requireTenantContext();
    if (context.tx === undefined || context.tenantId !== event.tenantId) {
      return;
    }
    // THE OWN-UoW DISCLOSURE (the async-consumer race, caught honestly at
    // this wave's spec): an async bus consumer CANNOT structurally ride
    // the emitting transaction — the emitter's commit resets the
    // transaction-local tenant GUC while the consumer's statements are
    // still in flight (the RLS floor's own refusal — proven at the spec).
    // The webhook delivery rows are PLATFORM queue rows, never ledger
    // rows: the fan-out opens the VERIFIED tenant's OWN transaction
    // (the CDC emitters at the write seams are the AWAITED path — THEY
    // ride the business act's transaction, the seam's own law).
    await withTenant(event.tenantId, async (tx) => {
      await fanOutOver(tx, event.tenantId, toOutboundEvent(event));
    });
  })().then(
    () => undefined,
    (error) => {
      log.warn(
        { action: "webhook-bus-degraded", topic: event.type, err: error },
        "the workflow-bus webhook fan-out degraded (the emitting act is untouched)",
      );
    },
  );
  busInFlight.add(run);
  void run.finally(() => {
    busInFlight.delete(run);
  });
}
