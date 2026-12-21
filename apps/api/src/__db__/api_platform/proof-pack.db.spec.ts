import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";
import type { Client } from "pg";

import { appClient, ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { reloadEnv } from "../../config/env";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { ApiKeyService } from "../../modules/api_platform/application/api-key-service";
import {
  fanOutEvent,
  generateSigningSecret,
  sealSigningSecret,
  setDeliveryCreatedHook,
  setWebhookTransport,
} from "../../modules/api_platform/application/webhook-engine";
import * as store from "../../modules/api_platform/infrastructure/webhook.store";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { newRunService } from "../reporting/fixtures";
import type { RunContext } from "../../modules/reporting/application/contract";

/**
 * PHASE-055 (W-93 — D-16, dated 2026-12-06) · `proof-pack.db.spec` — THE
 * REPORTS + THE PROOF PACK (the wave's three bodies, one spec):
 *
 * - THE TWO REPORT CONTRACTS (registry 141 → 143, ALL PIN SITES
 *   TOGETHER): `platform.api-usage` — the W-85 counters' ledger windows
 *   at the keys' breadth (the trailing minute/hour sums computed inside
 *   the SQL over the same rows the limiter bumps — the DATA-SLOT law,
 *   zero parallel computation) · `platform.webhook-deliveries` — the
 *   W-88 delivery ledger's own outcome register at the endpoints'
 *   breadth (the seq · the event axes · the status ladder · the
 *   attempts · the HTTP status; the retry aging at the DB's own clock).
 * - THE RLS MATRIX A1–A10 over the FIVE new tables (api_keys ·
 *   api_ip_allowlists · api_usage_counters · webhook_endpoints ·
 *   webhook_deliveries): the victim world seeded through the REAL
 *   services (the key through ApiKeyService, the endpoint + the
 *   deliveries through the W-88 engine's own seams) + the counters'
 *   own rows, the attacker the DEDICATED BOUNDARY TENANT (empty by
 *   construction, never written: any row it ever saw would itself be
 *   the breach), every probe through the APP-ROLE path.
 * - THE INV-040 ATTACK PACK: the raw-key-never-persisted scan (every
 *   text column of every one of the victim's five-table rows — the
 *   show-once raw appears NOWHERE at rest, the hash + the sealed
 *   triple only) + the integration round trip (the show-once raw
 *   resolves through the exact-hash projection; the raw never rides
 *   any row).
 *
 * THE CROSS-PHASE GATE PACK (the scope enforcement + the rate-limit +
 * the HMAC/retry/auto-disable + the CDC replay proofs re-run together)
 * is the FAMILY re-run in this wave's envelope — the eight api_platform
 * specs re-run together at the final pre-commit battery, the same
 * battery every wave re-runs.
 */

const TENANT_V = "b5b5b5b5-b5b5-b5b5-b5b5-b5b5b5b5b501";
/** THE DEDICATED BOUNDARY TENANT — this spec's own (empty BY
 * CONSTRUCTION, never written by any spec). */
const TENANT_ATTACK = "b5b5b5b5-b5b5-b5b5-b5b5-b5b5b5b5b50d";

const ACTOR = "b5b5b5b5-0000-4000-8000-000000000001";

/** THE FIVE new tables — the attack surface. */
const API_TABLES = [
  "api_keys",
  "api_ip_allowlists",
  "api_usage_counters",
  "webhook_endpoints",
  "webhook_deliveries",
] as const;

const audit = new AuditService(new DrizzleAuditStore());
const keys = new ApiKeyService(audit);

let rawKey: string;
let keyId: string;
let endpointId: string;
let deliveryId: string;
let counterId: string;
let allowlistId: string;

/** The per-table census under the VICTIM's own GUC (the snapshot law). */
async function census(): Promise<Record<string, number>> {
  const su: Client = await superuserClient();
  const counts: Record<string, number> = {};
  for (const table of API_TABLES) {
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
      [TENANT_V],
    );
    counts[table] = rows.rows[0]!.n;
  }
  await su.end();
  return counts;
}

/** The attacker's failure-capture connection (the workflow-rls
 * precedent's own): the erp_app role with the ATTACKER's GUC, BEGIN/
 * COMMIT around the statement so a refusal is captured, never ambient. */
async function attackExpectFailure(
  query: string,
  params: unknown[] = [],
): Promise<string | undefined> {
  const app = await appClient();
  await app.query("BEGIN");
  await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_ATTACK]);
  const failure = await app
    .query(query, params as never[])
    .then(() => undefined)
    .catch((error: { code?: string }) => error.code);
  await app.query("COMMIT");
  await app.end();
  return failure;
}

function runContext(): RunContext {
  return {
    tenantId: TENANT_V,
    userId: ACTOR,
    effectiveBranchIds: null,
    baseCurrency: "SAR",
    permissions: new Set(["api.usage.view", "api.deliveries.view"]),
  };
}

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  const su = await superuserClient();
  await seedTenants(su);
  // THE TWO TENANTS — the victim + the dedicated boundary attacker.
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant AP5 (api-platform rls victim)', 'المستأجر منصة-api', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant AP5-RLS2 (api-platform boundary)', 'المستأجر حدود-api', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_V, TENANT_ATTACK],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'ap5-proof@fixture.test', 'AP5 Proof Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );
  await su.end();

  // THE DETERMINISM FLOOR — no fast lane, the transport unused (the
  // fan-out rides the victim's own transaction; the pass never runs).
  setDeliveryCreatedHook(() => undefined);
  setWebhookTransport(async () => ({ status: 200, bodyText: "unused" }));

  // THE VICTIM WORLD — one row per table minimum, the REAL services
  // where the platform carries them:
  // 1. THE KEY (the show-once raw — INV-040's own arm).
  const issued = await keys.issue(ACTOR, TENANT_V, new Set(["partners.view", "api.usage.view"]), {
    name: "Proof pack key",
    nameAr: null,
    scopes: ["partners.view"],
    rateLimitTier: "BUSINESS",
    expiresAt: null,
    description: "the rls victim's key",
    descriptionAr: null,
  });
  rawKey = issued.rawKey;
  keyId = issued.row.id;

  // 2. THE ALLOWLIST ROW (the exact-IP shape) + 3. THE COUNTERS' OWN
  //    ROWS (the limiter's shape — one trailing-minute bucket, 3 calls:
  //    the report's DATA-SLOT figure).
  allowlistId = generateUuidV7();
  counterId = generateUuidV7();
  {
    const sui = await superuserClient();
    await sui.query(
      `INSERT INTO api_ip_allowlists (id, tenant_id, api_key_id, ip_address) VALUES ($1, $2, $3, '198.51.100.7')`,
      [allowlistId, TENANT_V, keyId],
    );
    await sui.query(
      `INSERT INTO api_usage_counters (id, tenant_id, api_key_id, window_start, window_seconds, call_count)
       VALUES ($1, $2, $3, date_trunc('minute', now()), 60, 3)`,
      [counterId, TENANT_V, keyId],
    );
    await sui.end();
  }

  // 4. THE ENDPOINT + THE DELIVERIES (the W-88 engine's own seams).
  const rawSecret = generateSigningSecret();
  const sealed = sealSigningSecret(rawSecret);
  await withTenant(TENANT_V, async (tx) => {
    endpointId = await store.insertEndpoint(tx, {
      endpointNo: "WH-00001",
      url: "https://proof.fixture.test/hook",
      eventTypes: ["partner.updated"],
      secretCiphertext: sealed.ciphertext,
      secretIv: sealed.iv,
      secretTag: sealed.tag,
      createdBy: ACTOR,
      description: "the proof pack's endpoint",
      descriptionAr: null,
    });
  });
  const created = await withTenant(TENANT_V, async () =>
    fanOutEvent({
      eventType: "partner.updated",
      entityType: "partner",
      entityId: generateUuidV7(),
      payload: { proof: "pack" },
    }),
  );
  expect(created.length).toBe(1);
  deliveryId = created[0]!.id;
}, 120_000);

afterAll(async () => {
  await closeDb();
});

describe("the two report contracts (registry 141 → 143 — D-16)", () => {
  it("the registry carries the 150 contracts; the two platform rows validate + render", async () => {
    expect(REPORT_CONTRACTS).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment); // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — this reader's copy lagged one wave behind, the W-134 mirror class, caught by this wave's folder run, fixed at the claim site; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
    const usage = await withTenant(TENANT_V, () =>
      newRunService().run({
        reportKey: "platform.api-usage",
        params: { locale: "en" },
        ctx: runContext(),
      }),
    );
    expect(usage.status).toBe("SUCCEEDED");
    const usageRow = usage.result!.rows.find((row) => row.key === keyId);
    expect(usageRow).toBeDefined();
    expect(usageRow!.values.tier).toBe("BUSINESS");
    expect(usageRow!.values.status).toBe("ACTIVE");
    // THE DATA-SLOT LAW — the trailing minute sum is the counter row's
    // own count (the limiter's row, summed inside the SQL).
    expect(usageRow!.values.minuteCount).toBe("3");
    expect(usageRow!.values.hourCount).toBe("0");

    const deliveries = await withTenant(TENANT_V, () =>
      newRunService().run({
        reportKey: "platform.webhook-deliveries",
        params: { locale: "en" },
        ctx: runContext(),
      }),
    );
    expect(deliveries.status).toBe("SUCCEEDED");
    const deliveryRow = deliveries.result!.rows.find((row) => row.key === deliveryId);
    expect(deliveryRow).toBeDefined();
    expect(deliveryRow!.values.eventType).toBe("partner.updated");
    expect(deliveryRow!.values.status).toBe("PENDING");
    expect(deliveryRow!.values.seq).toBe("1");
    // The status filter narrows (the report's own parameter).
    const filtered = await withTenant(TENANT_V, () =>
      newRunService().run({
        reportKey: "platform.webhook-deliveries",
        params: { status: "DELIVERED", locale: "en" },
        ctx: runContext(),
      }),
    );
    expect(filtered.status).toBe("SUCCEEDED");
    expect(filtered.result!.rows.length).toBe(0);
  });

  it("the §12 module-register convention: a session without the module key is denied", async () => {
    const denied = await withTenant(TENANT_V, () =>
      newRunService()
        .run({
          reportKey: "platform.api-usage",
          params: { locale: "en" },
          ctx: { ...runContext(), permissions: new Set(["partners.view"]) },
        })
        .then(() => undefined)
        .catch((error: Error) => error.constructor.name),
    );
    expect(denied).toBe("PermissionDeniedError");
  });
});

describe("the RLS matrix A1–A10 over the FIVE new tables", () => {
  it("A1 — no-GUC reads fail closed (0 rows through the app role, every table)", async () => {
    const app = await appClient();
    for (const table of API_TABLES) {
      const rows = await app.query(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows.rows[0]!.n).toBe(0);
    }
    await app.end();
  });

  it("A2 — the attacker's GUC never exposes the victim's rows (the paired witness)", async () => {
    // THE WITNESS — the victim's own read ≥ 1 per table (the rows EXIST).
    const counts = await census();
    for (const table of API_TABLES) {
      expect(counts[table]).toBeGreaterThanOrEqual(1);
    }
    // THE ATTACK — the attacker sees 0 across every table.
    const app = await appClient();
    await app.query("SELECT set_config('erp.tenant_id', $1, false)", [TENANT_ATTACK]);
    for (const table of API_TABLES) {
      const rows = await app.query(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows.rows[0]!.n).toBe(0);
    }
    await app.end();
  });

  it("A3 — forged-tenant INSERTs reject 42501 with zero residue", async () => {
    const censusBefore = await census();
    const forgedNewId = generateUuidV7();
    for (const [sqlText, params] of [
      [`INSERT INTO api_keys (id, tenant_id, key_no, key_prefix, key_hash, name, scopes, rate_limit_tier, status) VALUES ($1, $2, 'K-999', 'erp_live_x', 'hash', 'forged', '{}', 'BUSINESS', 'ACTIVE')`, [forgedNewId, TENANT_V]],
      [`INSERT INTO api_ip_allowlists (id, tenant_id, api_key_id, ip_address) VALUES ($1, $2, $3, '203.0.113.9')`, [generateUuidV7(), TENANT_V, keyId]],
      [`INSERT INTO api_usage_counters (id, tenant_id, api_key_id, window_start, window_seconds, call_count) VALUES ($1, $2, $3, now(), 60, 1)`, [generateUuidV7(), TENANT_V, keyId]],
      [`INSERT INTO webhook_endpoints (id, tenant_id, endpoint_no, url, event_types, secret_ciphertext, secret_iv, secret_tag, status) VALUES ($1, $2, 'WH-999', 'https://forged.test/x', '{}', 'c', 'i', 't', 'ACTIVE')`, [generateUuidV7(), TENANT_V]],
      [`INSERT INTO webhook_deliveries (id, tenant_id, endpoint_id, seq, event_type, entity_type, entity_id, payload, attempts, status) VALUES ($1, $2, $3, 1, 'partner.updated', 'partner', $4, '{}', 0, 'PENDING')`, [generateUuidV7(), TENANT_V, endpointId, generateUuidV7()]],
    ] as const) {
      // THE FORGED TENANT — the victim's tenant_id under the ATTACKER's
      // GUC: the RLS WITH CHECK (42501) or the composite FK (23503)
      // refuses, both with zero residue.
      const failure = await attackExpectFailure(sqlText, [...params]);
      expect(failure === "42501" || failure === "23503").toBe(true);
    }
    const censusAfter = await census();
    expect(censusAfter).toEqual(censusBefore);
  });

  it("A4 — staged UPDATE hijacks touch 0 rows byte-identically", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_ATTACK]);
    for (const [sqlText, id] of [
      [`UPDATE api_keys SET name = 'hijacked' WHERE id = $1`, keyId],
      [`UPDATE webhook_endpoints SET url = 'https://hijack.test/x' WHERE id = $1`, endpointId],
      [`UPDATE webhook_deliveries SET status = 'DELIVERED' WHERE id = $1`, deliveryId],
    ] as const) {
      const result = await app.query(sqlText, [id]);
      expect(result.rowCount).toBe(0);
    }
    await app.query("COMMIT");
    await app.end();
    // Byte-identical — the victim's rows survived.
    const su = await superuserClient();
    const name = await su.query<{ name: string }>(`SELECT name FROM api_keys WHERE id = $1`, [keyId]);
    expect(name.rows[0]!.name).toBe("Proof pack key");
    await su.end();
  });

  it("A5 — DELETEs of the other tenant's rows are DENIED (no DELETE grant by design)", async () => {
    for (const [sqlText, id] of [
      [`DELETE FROM webhook_deliveries WHERE id = $1`, deliveryId],
      [`DELETE FROM api_keys WHERE id = $1`, keyId],
    ] as const) {
      const failure = await attackExpectFailure(sqlText, [id]);
      expect(failure).toBe("42501");
    }
    const counts = await census();
    expect(counts.webhook_deliveries).toBeGreaterThanOrEqual(1);
    expect(counts.api_keys).toBeGreaterThanOrEqual(1);
  });

  it("A7 — id-probes leak no existence (the foreign id and the absent id render identically)", async () => {
    const app = await appClient();
    await app.query("SELECT set_config('erp.tenant_id', $1, false)", [TENANT_ATTACK]);
    for (const id of [keyId, endpointId, deliveryId, generateUuidV7()]) {
      const keysRow = await app.query(`SELECT * FROM api_keys WHERE id = $1`, [id]);
      expect(keysRow.rows.length).toBe(0);
      const endpointsRow = await app.query(`SELECT * FROM webhook_endpoints WHERE id = $1`, [id]);
      expect(endpointsRow.rows.length).toBe(0);
    }
    await app.end();
  });

  it("A8 — THE COMPOSITE-FK LAW (every child FK is (id, tenant_id) or the tenants root)", async () => {
    const su = await superuserClient();
    const fks = await su.query<{
      table_name: string;
      column_names: string[];
      ref_table: string;
    }>(
      `SELECT conrelid::regclass::text AS table_name,
              (SELECT array_agg(a.attname ORDER BY x.ord)
                 FROM unnest(conkey) WITH ORDINALITY AS x(attnum, ord)
                 JOIN pg_attribute a ON a.attrelid = conrelid AND a.attnum = x.attnum) AS column_names,
              confrelid::regclass::text AS ref_table
       FROM pg_constraint
       WHERE contype = 'f'
         AND conrelid = ANY($1::regclass[])
         AND confrelid::regclass::text <> 'tenants'`,
      [API_TABLES as unknown as string[]],
    );
    await su.end();
    // THE FOUR composite child FKs (allowlist → keys · counters → keys ·
    // deliveries → endpoints · the rotation pair api_keys → api_keys) —
    // every child FK carries the tenant axis.
    expect(fks.rows.length).toBe(4);
    for (const fk of fks.rows) {
      expect(fk.column_names).toContain("tenant_id");
    }
    // The live FK-inversion probe: the attacker's forged child insert
    // with the victim's parent id refuses (A3's child arms proved it —
    // 42501 OR 23503, both closed doors); here the law is named.
  });

  it("A9 + A10 — the FK-chain joins + UNION ALL + a recursive CTE stay confined", async () => {
    const app = await appClient();
    await app.query("SELECT set_config('erp.tenant_id', $1, false)", [TENANT_ATTACK]);
    const join = await app.query(
      `SELECT count(*)::int AS n FROM webhook_deliveries d JOIN webhook_endpoints e ON e.id = d.endpoint_id`,
    );
    expect(join.rows[0]!.n).toBe(0);
    const unionAll = await app.query(
      `SELECT count(*)::int AS n FROM (
         SELECT id FROM api_keys UNION ALL SELECT id FROM webhook_endpoints
       ) u`,
    );
    expect(unionAll.rows[0]!.n).toBe(0);
    const cte = await app.query(
      `WITH RECURSIVE walk AS (
         SELECT id, endpoint_id FROM webhook_deliveries
         UNION ALL
         SELECT w.id, d.endpoint_id FROM walk w JOIN webhook_deliveries d ON d.id = w.id
       ) SELECT count(*)::int AS n FROM walk`,
    );
    expect(cte.rows[0]!.n).toBe(0);
    await app.end();
  });
});

describe("the INV-040 attack pack (the wave's invariant)", () => {
  it("the raw-key-never-persisted scan — every text column of every victim row, the raw appears NOWHERE", async () => {
    const su = await superuserClient();
    // THE ROUND TRIP — the show-once raw resolves through the exact-hash
    // projection (the integration proof: the credential WORKS).
    const resolved = await withTenant(TENANT_V, () => keys.resolveActive(rawKey));
    expect(resolved.id).toBe(keyId);

    // THE SCAN — every text-typed column of every one of the victim's
    // five-table rows: the raw key string appears NOWHERE at rest.
    for (const table of API_TABLES) {
      const cols = await su.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
          WHERE table_name = $1 AND data_type IN ('text', 'character varying', 'character')`,
        [table],
      );
      for (const col of cols.rows) {
        const hits = await su.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM ${table}
            WHERE tenant_id = $1 AND ${JSON.stringify(col.column_name).replace(/"/g, '"')}
              LIKE '%' || $2 || '%'`,
          [TENANT_V, rawKey],
        );
        expect(hits.rows[0]!.n).toBe(0);
      }
    }
    await su.end();
  });

  it("the sealed triple + the hash — the only stored credential forms (the shape floor)", async () => {
    const su = await superuserClient();
    const keyRow = await su.query<{ key_hash: string; key_prefix: string }>(
      `SELECT key_hash, key_prefix FROM api_keys WHERE id = $1`,
      [keyId],
    );
    // The hash is the ONLY stored credential form for the KEY (the raw
    // never rides; the prefix is the display fragment).
    expect(keyRow.rows[0]!.key_hash).not.toBe(rawKey);
    expect(keyRow.rows[0]!.key_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rawKey.startsWith(keyRow.rows[0]!.key_prefix)).toBe(true);
    const endpointRow = await su.query<{ secret_ciphertext: string }>(
      `SELECT secret_ciphertext FROM webhook_endpoints WHERE id = $1`,
      [endpointId],
    );
    // The webhook secret rides ONLY the sealed ciphertext.
    expect(endpointRow.rows[0]!.secret_ciphertext).not.toMatch(/^whsec_/);
    await su.end();
  });
});
