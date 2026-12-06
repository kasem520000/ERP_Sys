import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-055 (W-93 — D-16, dated 2026-12-06) · the api-platform query
 * surface for the two platform report contracts (registry/api_platform/):
 * `platform.api-usage` · `platform.webhook-deliveries` — the registry
 * query-service convention (the 052 workflow / 053 depth / 054 tax
 * pattern verbatim): read-only over the ambient tenant transaction,
 * composing the W-85 counters' own ledger rows + the W-88 delivery
 * ledger's own rows VERBATIM (the DATA-SLOT law — zero parallel
 * computation; every figure is the ledger's own read), stateless, zero
 * injected dependencies.
 *
 * THE CLOCK LAW (carried verbatim from the 052 convention): the retry
 * aging figures are computed INSIDE the SQL at the database's own
 * now(), never a JS wall clock (no Date.now() anywhere in this file).
 */

/** One api-usage row: the counters' ledger read at the key's breadth —
 * the key's own register axes + the trailing-minute/hour windows' own
 * bucket sums (the limiter's own rows, summed the same way the limiter
 * sums them: the trailing buckets per window class). */
export interface ApiUsageRow {
  readonly keyId: string;
  readonly keyNo: string;
  readonly keyName: string;
  readonly tier: string;
  readonly status: string;
  readonly lastUsedAt: string | null;
  readonly minuteCount: number;
  readonly hourCount: number;
}

/** One webhook-delivery row: the delivery ledger's own read — the
 * endpoint's axes + the delivery's own outcome ladder + the retry aging
 * at the DB's own clock. */
export interface WebhookDeliveryRow {
  readonly deliveryId: string;
  readonly endpointId: string;
  readonly endpointNo: string;
  readonly url: string;
  readonly seq: number;
  readonly eventType: string;
  readonly entityType: string;
  readonly status: string;
  readonly attempts: number;
  readonly httpStatus: number | null;
  readonly minutesInFlight: number | null;
  readonly lastOutcomeAt: string | null;
}

@Injectable()
export class ApiPlatformReportQueriesService {
  /** `platform.api-usage` — the counters' ledger windows at the key's
   * breadth (every key row of the tenant; the trailing sums computed
   * inside the SQL over the same rows the limiter bumps — the
   * DATA-SLOT source). */
  async apiUsage(): Promise<readonly ApiUsageRow[]> {
    const tx = this.requireTx();
    const rows = await tx.execute(sql`
      SELECT k.id AS "keyId", k.key_no AS "keyNo", k.name AS "keyName",
             k.rate_limit_tier AS "tier", k.status AS "status",
             k.last_used_at::text AS "lastUsedAt",
             COALESCE(m.minute_count, 0)::int AS "minuteCount",
             COALESCE(h.hour_count, 0)::int AS "hourCount"
      FROM api_keys k
      LEFT JOIN LATERAL (
        SELECT SUM(c.call_count)::int AS minute_count
        FROM api_usage_counters c
        WHERE c.api_key_id = k.id
          AND c.window_seconds = 60
          AND c.window_start > now() - interval '1 minute' * 60
      ) m ON TRUE
      LEFT JOIN LATERAL (
        SELECT SUM(c.call_count)::int AS hour_count
        FROM api_usage_counters c
        WHERE c.api_key_id = k.id
          AND c.window_seconds = 3600
          AND c.window_start > now() - interval '1 hour' * 24
      ) h ON TRUE
      ORDER BY k.key_no ASC
      LIMIT 500
    `);
    return rows.rows as unknown as ApiUsageRow[];
  }

  /** `platform.webhook-deliveries` — the delivery ledger's own outcome
   * register at the endpoint's breadth: the most recent 500 rows with
   * the retry aging at the DB's own clock. */
  async webhookDeliveries(): Promise<readonly WebhookDeliveryRow[]> {
    const tx = this.requireTx();
    const rows = await tx.execute(sql`
      SELECT d.id AS "deliveryId", e.id AS "endpointId", e.endpoint_no AS "endpointNo",
             e.url AS "url", d.seq::int AS "seq", d.event_type AS "eventType",
             d.entity_type AS "entityType", d.status AS "status",
             d.attempts::int AS "attempts", d.http_status AS "httpStatus",
             (CASE WHEN d.status = 'PENDING' AND d.last_attempt_at IS NOT NULL
                   THEN EXTRACT(EPOCH FROM (now() - d.last_attempt_at)) / 60
              END)::int AS "minutesInFlight",
             COALESCE(d.delivered_at, d.last_attempt_at)::text AS "lastOutcomeAt"
      FROM webhook_deliveries d
      JOIN webhook_endpoints e ON e.id = d.endpoint_id
      ORDER BY e.endpoint_no ASC, d.seq DESC
      LIMIT 500
    `);
    return rows.rows as unknown as WebhookDeliveryRow[];
  }

  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("api-platform report queries require an ambient tenant scope");
    }
    return context.tx;
  }
}
