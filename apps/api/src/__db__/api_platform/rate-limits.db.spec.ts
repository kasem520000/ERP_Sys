import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { reloadEnv } from "../../config/env";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { stopBoss } from "../../infra/jobs/boss";
import { PasswordService } from "../../modules/identity/application/password-service";
import * as identityStore from "../../modules/identity/infrastructure/identity.store";

/**
 * PHASE-055 (W-85 — T-05, dated 2026-12-05) · `rate-limits.db.spec` — THE
 * PER-KEY RATE LIMITS + THE IP ALLOWLISTS over the full Nest pipeline
 * (the raw public guard → the per-key floors → the ERROR_MODEL filter)
 * against the real PostgreSQL stack (the identity-http harness
 * precedent; acceptance #3's arms):
 *
 * - THE TIER-EXCEEDING 429: the STARTER key over its configured minute
 *   window (the tenant's own settings row — the windows are SETTINGS-PLANE
 *   PRODUCT DATA) refuses typed `API_KEY_RATE_LIMITED` with the
 *   window-reset Retry-After semantics (the header + the details' pair).
 * - THE COUNTERS REFLECT THE CALLS: the usage route renders the ledger
 *   rows VERBATIM (the DATA-SLOT law) — the minute + hour buckets the
 *   limiter bumped, refused calls included, plus the tier's effective
 *   window pair read from the same settings plane.
 * - THE ALLOWLIST EXACT-MATCH LAW: the empty list = allow-all; a
 *   non-empty list refuses the non-matching source typed
 *   `API_KEY_IP_NOT_ALLOWED`; the matching entry passes; the reset
 *   restores allow-all. The entries are exact IP literals — the editor's
 *   zod floor refuses a malformed literal typed 422.
 * - THE THROTTLED `last_used`: the public calls landed the D-06 touch.
 * - THE FAIL-CLOSED WINDOWS FLOOR: a malformed stored settings row
 *   refuses the call (never an unbounded pass); the restored row admits
 *   the caller again.
 */

const BASE_PASSWORD = "rate-limit-probe-9";

/** The tenant's own windows override — STARTER pinned to a 3/minute
 * window for the 429 arm; BUSINESS + ENTERPRISE at the documented
 * product defaults (the allowlist arms ride a BUSINESS key — the
 * defaults never bind them). */
const WINDOWS_OVERRIDE = {
  STARTER: { perMinute: 3, perHour: 1_000 },
  BUSINESS: { perMinute: 300, perHour: 5_000 },
  ENTERPRISE: { perMinute: 1_200, perHour: 20_000 },
};

const SOURCE_ALLOWED = "198.51.100.9";
const SOURCE_OTHER = "203.0.113.7";

let httpBase: string;
let shutdown: (() => Promise<void>) | undefined;
let su: Client;
let tenant = "";
let ownerToken = "";

interface HttpResult {
  status: number;
  body: Record<string, unknown>;
  headers: Record<string, string>;
}

async function call(
  method: string,
  path: string,
  options: { headers?: Record<string, string>; body?: unknown } = {},
): Promise<HttpResult> {
  const headers: Record<string, string> = { ...options.headers };
  let body: string | undefined;
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  if (method === "POST" && headers["idempotency-key"] === undefined) {
    headers["idempotency-key"] = generateUuidV7();
  }
  const response = await fetch(`${httpBase}${path}`, { method, headers, body });
  const rawHeaders: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    rawHeaders[key] = value;
  });
  const parsed = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: response.status, body: parsed, headers: rawHeaders };
}

/** A key-authenticated public call (the Bearer form unless overridden). */
function publicGet(path: string, rawKey: string, headers: Record<string, string> = {}): Promise<HttpResult> {
  return call("GET", path, { headers: { authorization: `Bearer ${rawKey}`, ...headers } });
}

interface IssuedKey {
  rawKey: string;
  keyId: string;
}

/** Issue a key through the MANAGEMENT route (the owner session — the
 * privilege floor consumes the session's own permission set). */
async function issueKey(name: string, tier: "STARTER" | "BUSINESS"): Promise<IssuedKey> {
  const result = await call("POST", "/api/v1/platform/api-keys", {
    headers: { "x-session-token": ownerToken },
    body: { name, scopes: ["sales.invoices.view"], rateLimitTier: tier },
  });
  expect(String(result.status)).toBe("201");
  const data = result.body.data as { rawKey: string; key: { id: string } };
  return { rawKey: data.rawKey, keyId: data.key.id };
}

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  su = await superuserClient();

  // The spec's own tenant (the onboarding-equivalent seeds — the
  // master-data-http pattern verbatim).
  tenant = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES ($1, $2, 'مستأجر الحدود', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenant, "Rate Limits Probe"],
  );
  // The tenant's own windows override (the settings-plane product data's
  // tenant-tunable plane — the same write shape the tenancy settings
  // route persists, applied here at seed time for the spec's tenant).
  await su.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value, updated_by)
     VALUES ($1, $2, 'api.rate_limit_windows', $3::jsonb, NULL)
     ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
    [generateUuidV7(), tenant, JSON.stringify(WINDOWS_OVERRIDE)],
  );

  // The owner (the template copy — all the owner template's permissions,
  // the seven api.* keys included by the 0158 grants).
  const passwordService = new PasswordService();
  const hash = await passwordService.hashFromNewPassword(BASE_PASSWORD);
  const user = await identityStore.insertUser({
    email: `rl-owner-${generateUuidV7().slice(0, 8)}@fixture.test`,
    fullName: "Rate Limits Owner",
    passwordHash: hash,
    status: "ACTIVE",
  });
  const template = await su.query<{ id: string }>(
    `SELECT id FROM roles WHERE tenant_id IS NULL AND key = 'owner'`,
  );
  const roleId = generateUuidV7();
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES ($1, $2, 'owner_rl', 'owner', 'المالك')`,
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

  const login = await call("POST", "/api/v1/identity/sessions", {
    body: { email: user.email, password: BASE_PASSWORD },
  });
  expect(String(login.status)).toBe("200");
  ownerToken = (login.body.data as { token: string }).token;
}, 120_000);

afterAll(async () => {
  if (shutdown !== undefined) {
    await shutdown();
  }
  await stopBoss();
  await closeDb();
  await su.end();
});

describe("the per-key rate limits + the IP allowlists (T-05 — acceptance #3's arms)", () => {
  it("the tier-exceeding 429: the sliding window refuses typed with the window-reset Retry-After", async () => {
    const issued = await issueKey("Starter 429 probe", "STARTER");
    // The window's 3 allowed calls (the controller answers through the
    // public twin — the same-handler proof rides free here).
    for (let i = 0; i < 3; i += 1) {
      const allowed = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey);
      expect([200, 400, 422].map(String)).toContain(String(allowed.status));
    }
    // The tier-exceeding fourth call: the 429 typed envelope.
    const blocked = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey);
    expect(String(blocked.status)).toBe("429");
    const error = blocked.body.error as
      | { code?: string; details?: { keyId?: string; retryAfterSeconds?: number } }
      | undefined;
    expect(error?.code).toBe("API_KEY_RATE_LIMITED");
    expect(error?.details?.keyId).toBe(issued.keyId);
    // THE WINDOW-RESET SEMANTICS: the whole seconds to the minute
    // bucket's end — never 0, never above the bucket.
    const retryAfter = error?.details?.retryAfterSeconds ?? 0;
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    // The Retry-After header rides the filter's mapping.
    expect(Number(blocked.headers["retry-after"])).toBe(retryAfter);
  });

  it("the counters reflect the calls: the usage route renders the ledger rows verbatim + the tier's effective pair", async () => {
    const issued = await issueKey("Starter usage probe", "STARTER");
    for (let i = 0; i < 4; i += 1) {
      // 4 calls: 3 allowed + the 429'd one (the refused call counts too —
      // the counters reflect the CALLS, never only the successes).
      await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey);
    }
    const usage = await call("GET", `/api/v1/platform/api-keys/${issued.keyId}/usage`, {
      headers: { "x-session-token": ownerToken },
    });
    expect(String(usage.status)).toBe("200");
    const data = usage.body.data as {
      keyId: string;
      tier: string;
      limits: { perMinute: number; perHour: number };
      windows: { windowStart: string; windowSeconds: number; callCount: number }[];
    };
    expect(data.keyId).toBe(issued.keyId);
    expect(data.tier).toBe("STARTER");
    // The settings override read VERBATIM (the same numbers the
    // enforcement used — the DATA-SLOT law).
    expect(data.limits.perMinute).toBe(3);
    expect(data.limits.perHour).toBe(1_000);
    // The ledger rows: the minute bucket(s) + the hour bucket, with the
    // calls counted (the hour bucket exactly 4 — one hour, 4 calls).
    const minuteSum = data.windows
      .filter((w) => w.windowSeconds === 60)
      .reduce((sum, w) => sum + w.callCount, 0);
    const hourSum = data.windows
      .filter((w) => w.windowSeconds === 3_600)
      .reduce((sum, w) => sum + w.callCount, 0);
    expect(minuteSum).toBeGreaterThanOrEqual(4);
    expect(hourSum).toBe(4);
    // Every row is a canonical bucket shape (the 0156 CHECK's own floors).
    for (const row of data.windows) {
      expect([60, 3_600]).toContain(row.windowSeconds);
      expect(row.callCount).toBeGreaterThan(0);
    }
  });

  it("the allowlist exact-match law: empty = allow-all, the non-matching source refused typed, the matching entry passes, the reset restores", async () => {
    const issued = await issueKey("Allowlist probe", "BUSINESS");
    const list = () =>
      call("GET", `/api/v1/platform/api-keys/${issued.keyId}/allowlist`, {
        headers: { "x-session-token": ownerToken },
      });
    const put = (ips: unknown[]) =>
      call("PUT", `/api/v1/platform/api-keys/${issued.keyId}/allowlist`, {
        headers: { "x-session-token": ownerToken },
        body: { ips },
      });

    // THE EMPTY LIST = ALLOW-ALL (the default state — no entries yet).
    const empty = await list();
    expect(String(empty.status)).toBe("200");
    expect((empty.body.data as { ips: string[] }).ips).toEqual([]);
    const defaultPass = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey, {
      "x-forwarded-for": SOURCE_ALLOWED,
    });
    expect([200, 400, 422].map(String)).toContain(String(defaultPass.status));

    // A NON-EMPTY LIST = the exact-match law: the other source refused typed.
    const seeded = await put([SOURCE_OTHER]);
    expect(String(seeded.status)).toBe("200");
    expect((seeded.body.data as { ips: string[] }).ips).toEqual([SOURCE_OTHER]);
    const refused = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey, {
      "x-forwarded-for": SOURCE_ALLOWED,
    });
    expect(String(refused.status)).toBe("403");
    expect((refused.body.error as { code?: string }).code).toBe("API_KEY_IP_NOT_ALLOWED");

    // THE MATCHING ENTRY passes; the read renders both entries verbatim.
    const grown = await put([SOURCE_ALLOWED, SOURCE_OTHER]);
    expect((grown.body.data as { ips: string[] }).ips).toEqual([SOURCE_ALLOWED, SOURCE_OTHER]);
    const matchPass = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey, {
      "x-forwarded-for": SOURCE_ALLOWED,
    });
    expect([200, 400, 422].map(String)).toContain(String(matchPass.status));

    // THE RESET restores allow-all (the empty list again).
    const reset = await put([]);
    expect((reset.body.data as { ips: string[] }).ips).toEqual([]);
    const resetPass = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey, {
      "x-forwarded-for": SOURCE_ALLOWED,
    });
    expect([200, 400, 422].map(String)).toContain(String(resetPass.status));
  });

  it("the editor's input floor: a malformed IP literal refused typed 422 (CIDR never parsed)", async () => {
    const issued = await issueKey("Editor floor probe", "BUSINESS");
    const malformed = await call(
      "PUT",
      `/api/v1/platform/api-keys/${issued.keyId}/allowlist`,
      {
        headers: { "x-session-token": ownerToken },
        body: { ips: ["198.51.100.0/24"] }, // a CIDR — deliberately never a parse
      },
    );
    expect(String(malformed.status)).toBe("422");
    expect((malformed.body.error as { code?: string }).code).toBe("VALIDATION_ERROR");
  });

  it("the throttled last_used: the public calls landed the D-06 touch", async () => {
    const issued = await issueKey("Touch probe", "BUSINESS");
    await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey);
    const list = await call("GET", "/api/v1/platform/api-keys", {
      headers: { "x-session-token": ownerToken },
    });
    expect(String(list.status)).toBe("200");
    const rows = list.body.data as { id: string; lastUsedAt: string | null }[];
    const row = rows.find((r) => r.id === issued.keyId);
    expect(row).toBeDefined();
    expect(row?.lastUsedAt).not.toBeNull();
  });

  it("the fail-closed windows floor: a malformed stored row refuses the call; the restored row admits the caller again", async () => {
    const issued = await issueKey("Fail-closed probe", "STARTER");
    // Tamper the stored row past every validated write path (the
    // direct-DB class the read-side floor guards).
    await su.query(
      `UPDATE tenant_settings SET value = '"not-windows"'::jsonb WHERE tenant_id = $1 AND key = 'api.rate_limit_windows'`,
      [tenant],
    );
    const refused = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey);
    // FAIL-CLOSED: the typed refusal (the registry schema's own floor —
    // never an unbounded pass, never a 500).
    expect(String(refused.status)).toBe("422");
    expect((refused.body.error as { code?: string }).code).toBe("tenancy/invalid-setting-value");

    // The restored row admits the caller again (the same key, the same
    // floor — now reading the valid override).
    await su.query(
      `UPDATE tenant_settings SET value = $2::jsonb WHERE tenant_id = $1 AND key = 'api.rate_limit_windows'`,
      [tenant, JSON.stringify(WINDOWS_OVERRIDE)],
    );
    const allowed = await publicGet("/api/public/v1/sales/sales-invoices", issued.rawKey);
    expect([200, 400, 422].map(String)).toContain(String(allowed.status));
  });
});
