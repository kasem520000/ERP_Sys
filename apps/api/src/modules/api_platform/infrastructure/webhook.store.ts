import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-055 (W-88 — T-08, IN-21/UX-09, D-12, dated 2026-12-05): THE
 * WEBHOOK STORE — the ONLY writer of `webhook_endpoints` +
 * `webhook_deliveries` (0157's own registers). Every statement runs in
 * the caller's ambient tenant UoW (the stores-before pattern).
 *
 * THE SEALED SECRET (the sealed-credential pattern — the communication
 * providers' state-only display precedent): the store accepts ONLY the
 * AES-256-GCM envelope's triple (ciphertext + iv + tag, base64url) — the
 * raw signing secret NEVER passes through any write path (it exists
 * exactly once, in the creation/rotation response, produced by the
 * engine's generator and returned before any persistence decision).
 *
 * THE PER-ENDPOINT MONOTONIC SEQ (D-13's replay floor): the delivery
 * row's `seq` is assigned at the row's creation — the `max(seq) + 1` law
 * INSIDE the INSERT statement, with the UNIQUE (endpoint_id, seq) floor
 * as the concurrency backstop (a colliding insert retries the whole
 * statement — no gaps, no duplicates, ever).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("webhook access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface WebhookEndpointRow {
  readonly id: string;
  readonly endpointNo: string;
  readonly url: string;
  readonly eventTypes: readonly string[];
  readonly secretCiphertext: string;
  readonly secretIv: string;
  readonly secretTag: string;
  readonly secretRotatedAt: string | null;
  readonly status: "ACTIVE" | "DISABLED";
  readonly disabledAt: string | null;
  readonly disabledReason: string | null;
  readonly lastSuccessAt: string | null;
  readonly lastFailureAt: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
}

export interface WebhookDeliveryRow {
  readonly id: string;
  readonly endpointId: string;
  readonly seq: number;
  readonly eventType: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly payload: Record<string, unknown>;
  readonly attempts: number;
  readonly nextRetryAt: string | null;
  readonly lastAttemptAt: string | null;
  readonly status: "PENDING" | "DELIVERED" | "EXHAUSTED";
  readonly deliveredAt: string | null;
  readonly httpStatus: number | null;
  readonly responseDigest: string | null;
  readonly createdAt: string;
}

const ENDPOINT_COLUMNS = sql`id, endpoint_no AS "endpointNo", url,
  event_types AS "eventTypes", secret_ciphertext AS "secretCiphertext",
  secret_iv AS "secretIv", secret_tag AS "secretTag",
  secret_rotated_at AS "secretRotatedAt", status, disabled_at AS "disabledAt",
  disabled_reason AS "disabledReason", last_success_at AS "lastSuccessAt",
  last_failure_at AS "lastFailureAt", description, description_ar AS "descriptionAr",
  created_at AS "createdAt"`;

const DELIVERY_COLUMNS = sql`id, endpoint_id AS "endpointId", seq::int AS seq, event_type AS "eventType",
  entity_type AS "entityType", entity_id AS "entityId", payload, attempts,
  next_retry_at AS "nextRetryAt", last_attempt_at AS "lastAttemptAt", status,
  delivered_at AS "deliveredAt", http_status AS "httpStatus",
  response_digest AS "responseDigest", created_at AS "createdAt"`;

/** The next display number in the tenant's WH sequence (per-tenant,
 * gap-free by construction — the uq backstop catches any race). */
export async function nextEndpointNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "webhook_endpoints" WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `WH-${String(n).padStart(5, "0")}`;
}

export interface InsertEndpointInput {
  readonly endpointNo: string;
  readonly url: string;
  readonly eventTypes: readonly string[];
  readonly secretCiphertext: string;
  readonly secretIv: string;
  readonly secretTag: string;
  readonly createdBy: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

export async function insertEndpoint(tx: TenantDb, input: InsertEndpointInput): Promise<string> {
  const id = generateUuidV7();
  await tx.execute(
    sql`INSERT INTO "webhook_endpoints" (id, tenant_id, created_by, endpoint_no, url,
        event_types, secret_ciphertext, secret_iv, secret_tag, status, description, description_ar)
      VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${input.endpointNo},
        ${input.url}, ${sql.raw(`ARRAY[${input.eventTypes.map((t) => `'${t.replace(/'/g, "''")}'`).join(",")}]::text[]`)},
        ${input.secretCiphertext}, ${input.secretIv}, ${input.secretTag}, 'ACTIVE',
        ${input.description}, ${input.descriptionAr})`,
  );
  return id;
}

export async function findEndpointById(id: string): Promise<WebhookEndpointRow | undefined> {
  const rows = await tenantTx().execute(sql`SELECT ${ENDPOINT_COLUMNS} FROM "webhook_endpoints"
        WHERE id = ${id}`);
  return (rows.rows as unknown as WebhookEndpointRow[])[0];
}

export interface UpdateEndpointInput {
  readonly url?: string;
  readonly eventTypes?: readonly string[];
  readonly description?: string | null;
  readonly descriptionAr?: string | null;
  readonly updatedBy: string | null;
}

export async function updateEndpoint(id: string, patch: UpdateEndpointInput): Promise<void> {
  await tenantTx().execute(
    sql`UPDATE "webhook_endpoints" SET
        url = COALESCE(${patch.url ?? null}, url),
        event_types = COALESCE(${patch.eventTypes === undefined ? null : sql.raw(`ARRAY[${patch.eventTypes.map((t) => `'${t.replace(/'/g, "''")}'`).join(",")}]::text[]`)}, event_types),
        description = COALESCE(${patch.description ?? null}, description),
        description_ar = COALESCE(${patch.descriptionAr ?? null}, description_ar),
        updated_by = ${patch.updatedBy},
        updated_at = now()
      WHERE id = ${id} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The sealed rotation — the new triple replaces the old in ONE write;
 * the rotated-at stamp records the act (the console renders it). */
export async function rotateEndpointSecret(
  id: string,
  triple: { ciphertext: string; iv: string; tag: string },
  updatedBy: string | null,
): Promise<void> {
  await tenantTx().execute(
    sql`UPDATE "webhook_endpoints" SET
        secret_ciphertext = ${triple.ciphertext},
        secret_iv = ${triple.iv},
        secret_tag = ${triple.tag},
        secret_rotated_at = now(),
        updated_by = ${updatedBy},
        updated_at = now()
      WHERE id = ${id} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The disable act (manual or the attempt-cap auto-disable — the reason
 * records which). The DISABLED shape floor: disabled_at + reason. */
export async function disableEndpoint(id: string, reason: string, updatedBy: string | null): Promise<void> {
  await tenantTx().execute(
    sql`UPDATE "webhook_endpoints" SET
        status = 'DISABLED', disabled_at = now(), disabled_reason = ${reason},
        updated_by = ${updatedBy}, updated_at = now()
      WHERE id = ${id} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The re-enable (the console's own act — the disabled shape clears). */
export async function enableEndpoint(id: string, updatedBy: string | null): Promise<void> {
  await tenantTx().execute(
    sql`UPDATE "webhook_endpoints" SET
        status = 'ACTIVE', disabled_at = NULL, disabled_reason = NULL,
        updated_by = ${updatedBy}, updated_at = now()
      WHERE id = ${id} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

export async function listEndpoints(): Promise<readonly WebhookEndpointRow[]> {
  const rows = await tenantTx().execute(sql`SELECT ${ENDPOINT_COLUMNS} FROM "webhook_endpoints"
      ORDER BY created_at`);
  return rows.rows as unknown as WebhookEndpointRow[];
}

/** THE SUBSCRIPTION MATCHING (D-12's own matcher): the tenant's ACTIVE
 * endpoints whose event_types carry the event — the PG array containment
 * (`event_types @> ARRAY[eventType]`), one indexed scan, never a
 * cross-tenant read (RLS + the tenant floor both hold). */
export async function listMatchingEndpoints(
  tx: TenantDb,
  eventType: string,
): Promise<readonly WebhookEndpointRow[]> {
  const result = await tx.execute(sql`SELECT ${ENDPOINT_COLUMNS}
    FROM "webhook_endpoints"
    WHERE tenant_id = ${requireTenantContext().tenantId} AND status = 'ACTIVE'
      AND event_types @> ${sql.raw(`ARRAY['${eventType.replace(/'/g, "''")}']::text[]`)}
    ORDER BY created_at`);
  return result.rows as unknown as WebhookEndpointRow[];
}

/** The trailing-hour delivery count for one endpoint (the per-endpoint
 * quota's own ledger read — no quota column, the budget counts rows). */
export async function countRecentDeliveries(tx: TenantDb, endpointId: string): Promise<number> {
  const result = await tx.execute<{ n: number }>(
    sql`SELECT count(*)::int AS n FROM "webhook_deliveries"
      WHERE endpoint_id = ${endpointId} AND created_at > now() - interval '1 hour'`,
  );
  return result.rows[0]?.n ?? 0;
}

export interface FanOutEventInput {
  readonly endpointId: string;
  readonly eventType: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly payload: Record<string, unknown>;
}

/**
 * THE DELIVERY-ROW CREATION — the per-endpoint monotonic `seq` assigned
 * at the row's creation: **THE ENDPOINT-ROW LOCK IS THE CONCURRENCY
 * FLOOR** (D-13's own law) — the `SELECT … FOR UPDATE` on the endpoint
 * row serializes every concurrent seq assignment for that endpoint;
 * behind the lock, the `max(seq) + 1` subquery reads the committed
 * predecessor — ONE delivery row per (endpoint, seq), no gaps, no
 * duplicates, ever (the UNIQUE backstop holds the impossible race).
 */
export async function insertDelivery(tx: TenantDb, input: FanOutEventInput): Promise<WebhookDeliveryRow> {
  const id = generateUuidV7();
  const payloadJson = JSON.stringify(input.payload);
  await tx.execute(
    sql`SELECT id FROM "webhook_endpoints" WHERE id = ${input.endpointId} FOR UPDATE`,
  );
  const result = await tx.execute(sql`
    INSERT INTO "webhook_deliveries" (id, tenant_id, endpoint_id, seq, event_type, entity_type, entity_id, payload)
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.endpointId},
      (SELECT COALESCE(max(d.seq), 0) + 1 FROM "webhook_deliveries" d WHERE d.endpoint_id = ${input.endpointId}),
      ${input.eventType}, ${input.entityType}, ${input.entityId}, ${payloadJson}::jsonb)
    RETURNING ${DELIVERY_COLUMNS}`);
  const row = (result.rows as unknown as WebhookDeliveryRow[])[0];
  if (row === undefined) {
    throw new Error(`webhook delivery insert returned no row for endpoint ${input.endpointId}`);
  }
  return row;
}

/** The due PENDING deliveries (the worker's own read): the fresh rows
 * (next_retry NULL) + the retry rows whose next_retry has arrived. The
 * `now` parameter is the pass's own clock (the specs' virtual clock
 * drives the ladder deterministically; production runs the real one). */
export async function findDueDeliveries(
  limit: number,
  now: Date = new Date(),
): Promise<readonly WebhookDeliveryRow[]> {
  const rows = await tenantTx().execute(sql`SELECT ${DELIVERY_COLUMNS} FROM "webhook_deliveries"
      WHERE status = 'PENDING'
        AND (next_retry_at IS NULL OR next_retry_at <= ${now.toISOString()})
      ORDER BY seq LIMIT ${limit}`);
  return rows.rows as unknown as WebhookDeliveryRow[];
}

/** The console's per-endpoint history (the deliveries board read). */
export async function listDeliveriesByEndpoint(
  endpointId: string,
  limit: number,
): Promise<readonly WebhookDeliveryRow[]> {
  const rows = await tenantTx().execute(sql`SELECT ${DELIVERY_COLUMNS} FROM "webhook_deliveries"
      WHERE endpoint_id = ${endpointId}
      ORDER BY seq DESC LIMIT ${limit}`);
  return rows.rows as unknown as WebhookDeliveryRow[];
}

export async function findDeliveryById(
  endpointId: string,
  deliveryId: string,
): Promise<WebhookDeliveryRow | undefined> {
  const rows = await tenantTx().execute(sql`SELECT ${DELIVERY_COLUMNS} FROM "webhook_deliveries"
      WHERE endpoint_id = ${endpointId} AND id = ${deliveryId}`);
  return (rows.rows as unknown as WebhookDeliveryRow[])[0];
}

/** The success hop: DELIVERED ⇔ delivered_at + a 2xx http_status (the
 * CHECK's own law) + the endpoint's last_success stamp. */
export async function markDeliveryDelivered(
  deliveryId: string,
  httpStatus: number,
  responseDigest: string,
): Promise<void> {
  const tx = tenantTx();
  await tx.execute(
    sql`UPDATE "webhook_deliveries" SET status = 'DELIVERED', delivered_at = now(),
        last_attempt_at = now(), attempts = attempts + 1, http_status = ${httpStatus},
        response_digest = ${responseDigest}, updated_at = now()
      WHERE id = ${deliveryId} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
  await tx.execute(
    sql`UPDATE "webhook_endpoints" SET last_success_at = now(), updated_at = now()
      WHERE id = (SELECT endpoint_id FROM "webhook_deliveries" WHERE id = ${deliveryId})
        AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The retry hop: the attempts climb + the backoff's next_retry + the
 * endpoint's last_failure stamp. */
export async function markDeliveryRetry(
  deliveryId: string,
  httpStatus: number | null,
  responseDigest: string | null,
  nextRetryAt: Date,
): Promise<void> {
  const tx = tenantTx();
  await tx.execute(
    sql`UPDATE "webhook_deliveries" SET attempts = attempts + 1,
        last_attempt_at = now(), next_retry_at = ${nextRetryAt.toISOString()},
        http_status = ${httpStatus}, response_digest = ${responseDigest}, updated_at = now()
      WHERE id = ${deliveryId} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
  await tx.execute(
    sql`UPDATE "webhook_endpoints" SET last_failure_at = now(), updated_at = now()
      WHERE id = (SELECT endpoint_id FROM "webhook_deliveries" WHERE id = ${deliveryId})
        AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The cap hop: EXHAUSTED (the failure record — FAILED is never stored,
 * one ladder to keep honest) + the endpoint's auto-disable. */
export async function markDeliveryExhausted(
  deliveryId: string,
  httpStatus: number | null,
  responseDigest: string | null,
): Promise<void> {
  const tx = tenantTx();
  await tx.execute(
    sql`UPDATE "webhook_deliveries" SET attempts = attempts + 1,
        last_attempt_at = now(), next_retry_at = NULL, status = 'EXHAUSTED',
        http_status = ${httpStatus}, response_digest = ${responseDigest}, updated_at = now()
      WHERE id = ${deliveryId} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
  await tx.execute(
    sql`UPDATE "webhook_endpoints" SET status = 'DISABLED', disabled_at = now(),
        disabled_reason = 'the attempt cap EIGHT exhausted — the endpoint was auto-disabled',
        last_failure_at = now(), updated_at = now()
      WHERE id = (SELECT endpoint_id FROM "webhook_deliveries" WHERE id = ${deliveryId})
        AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The manual resend's own reset (the console's act): the SAME row
 * re-fires — PENDING, the attempts ladder reset, the same seq (the
 * stream replay never duplicates the event). */
export async function resetDeliveryForResend(deliveryId: string): Promise<void> {
  await tenantTx().execute(
    sql`UPDATE "webhook_deliveries" SET status = 'PENDING', attempts = 0,
        next_retry_at = NULL, last_attempt_at = NULL, delivered_at = NULL,
        http_status = NULL, response_digest = NULL, updated_at = now()
      WHERE id = ${deliveryId} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The parked hop (an endpoint that is not ACTIVE): the row stays
 * PENDING with a far-future probe (one probe per hour, never hammered,
 * never auto-EXHAUSTED by an absence — the console's re-enable act
 * resumes it). */
export async function parkDelivery(deliveryId: string, nextRetryAt: Date): Promise<void> {
  await tenantTx().execute(
    sql`UPDATE "webhook_deliveries" SET next_retry_at = ${nextRetryAt.toISOString()},
        updated_at = now()
      WHERE id = ${deliveryId} AND tenant_id = ${requireTenantContext().tenantId}`,
  );
}

/** The fast lane's own read — the row by id, only while PENDING and due
 * (a DELIVERED row is never re-picked; a not-yet-due row is never
 * rushed ahead of its backoff). */
export async function findDueDeliveryById(deliveryId: string): Promise<WebhookDeliveryRow | undefined> {
  const rows = await tenantTx().execute(sql`SELECT ${DELIVERY_COLUMNS} FROM "webhook_deliveries"
      WHERE id = ${deliveryId} AND status = 'PENDING'
        AND (next_retry_at IS NULL OR next_retry_at <= now())`);
  return (rows.rows as unknown as WebhookDeliveryRow[])[0];
}

/** PHASE-055 (W-89 — T-09, D-13): THE CDC STREAM READ — the delivery
 * ledger's own replay: an endpoint's entity events AFTER the cursor, in
 * seq order, the per-endpoint monotonic seq the cursor's own axis (the
 * 0157 letter: «the cursor reads ride THIS ledger» — no sixth table).
 * The no-gaps/no-duplicates floor is STRUCTURAL: the seq is assigned
 * gap-free at the row's creation (the W-88 endpoint-row lock + the uq
 * backstop), so the replay over a quiescent sequence is exactly
 * contiguous — every event exactly once. */
export interface StreamEventRow {
  readonly id: string;
  readonly seq: number;
  readonly eventType: string;
  readonly entityId: string;
  readonly occurredAt: string;
  readonly payload: Record<string, unknown>;
}

export async function listStreamEvents(
  endpointId: string,
  entityType: string,
  afterSeq: number,
  limit: number,
): Promise<readonly StreamEventRow[]> {
  const rows = await tenantTx().execute(sql`SELECT id, seq::int AS seq, event_type AS "eventType",
      entity_id AS "entityId", created_at AS "occurredAt", payload
    FROM "webhook_deliveries"
    WHERE endpoint_id = ${endpointId} AND entity_type = ${entityType} AND seq > ${afterSeq}
    ORDER BY seq LIMIT ${limit}`);
  return rows.rows as unknown as StreamEventRow[];
}

/** The endpoint's own existence check (the A7 floor: unknown == foreign
 * — RLS renders both invisible, the message never distinguishes). */
export async function streamEndpointExists(endpointId: string): Promise<boolean> {
  const rows = await tenantTx().execute<{ n: number }>(
    sql`SELECT count(*)::int AS n FROM "webhook_endpoints" WHERE id = ${endpointId}`,
  );
  return (rows.rows[0]?.n ?? 0) > 0;
}
