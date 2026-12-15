import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { reloadEnv } from "../../config/env";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { stopBoss } from "../../infra/jobs/boss";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { ApiKeyService } from "../../modules/api_platform/application/api-key-service";
import { PUBLIC_ROUTE_TABLE } from "../../modules/api_platform/application/public-route-table";

/**
 * PHASE-055 (W-84 — T-04, dated 2026-12-05) · `public-auth.db.spec` — THE
 * PUBLIC AUTH GUARD over the full Nest pipeline (middleware → guards →
 * controllers → the ERROR_MODEL filter) against the real PostgreSQL stack
 * (the identity-http harness precedent):
 *
 * - THE SAME-HANDLER PROOF: a key-authenticated request on a public twin
 *   reaches the ORDINARY controller (the sales invoices listing) — the
 *   URL rewrite + the synthetic key-principal + the PermissionsGuard's
 *   second floor all ride.
 * - THE SCOPE ENFORCEMENT FLOOR (acceptance #2's arm): a NARROW-scope key
 *   (partners.view only) invoking an out-of-scope route (the sales
 *   invoices twin) refuses typed `API_KEY_SCOPE_REQUIRED` with the
 *   missing scope NAMED in the payload.
 * - THE ELIGIBILITY FILTER (D-09): a public twin of an EXCLUDED plane
 *   (the platform key-management route itself) refuses typed
 *   `API_KEY_ROUTE_NOT_PUBLIC` — a key can never manage keys.
 * - THE PRESENTATION FLOOR: no key on the request refuses typed
 *   `API_KEY_REQUIRED`; an unknown key refuses the generic
 *   `API_KEY_INVALID` (no existence disclosure).
 * - THE DERIVATION: the public mirror table derives from
 *   ROUTE_PERMISSIONS with the documented exclusion filter — every row's
 *   twin is verbatim (the same permission) and NO excluded-namespace
 *   row rides the table (the W-87 parity test's substrate).
 *
 * PHASE-055 (W-86 — T-06, dated 2026-12-05) — THE CROSS-TENANT ATTACK
 * (acceptance #1's arm at the HTTP level, the wave's own exit bar): one
 * tenant's key can never reach another tenant's data — the synthetic
 * principal's tenant GUC confines the ordinary controller's reads to the
 * KEY's OWN tenant (RLS preserved on public paths; the positive control
 * proves the fixture is visible to its own tenant's key, so the
 * invisibility is the RLS floor, never absence).
 */

const audit = new AuditService(new DrizzleAuditStore());
const keys = new ApiKeyService(audit);

/** The tenant-plane issuer: the narrow read pair the arms ride on. */
const ISSUER = new Set(["sales.invoices.view", "partners.view", "api.keys.manage", "api.scopes.manage"]);

let httpBase: string;
let shutdown: (() => Promise<void>) | undefined;
let suKey: Awaited<ReturnType<typeof superuserClient>>;

/** A fixture user for the actor (the audit floor). */
const ACTOR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0001";

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  suKey = await superuserClient();
  await seedTenants(suKey);
  await suKey.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'publicauth-actor@fixture.test', 'Public Auth Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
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
}, 120_000);

afterAll(async () => {
  if (shutdown !== undefined) {
    await shutdown();
  }
  await stopBoss();
  await closeDb();
  await suKey.end();
});

async function get(
  path: string,
  headers: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${httpBase}${path}`, { headers });
  const body = (await response.json()) as Record<string, unknown>;
  return { status: response.status, body };
}

async function issueKey(
  name: string,
  scopes: readonly string[],
  tenantId: string = TENANT_A,
): Promise<string> {
  const issued = await keys.issue(ACTOR, tenantId, ISSUER, {
    name,
    nameAr: null,
    scopes,
    rateLimitTier: "BUSINESS",
    expiresAt: null,
    description: null,
    descriptionAr: null,
  });
  return issued.rawKey;
}

describe("the public auth guard (T-04 — acceptance #2's arm at the HTTP level)", () => {
  it("the same-handler proof: a key-authenticated request reaches the ordinary controller through the public twin", async () => {
    const rawKey = await issueKey("Same-handler probe", ["sales.invoices.view"]);
    // The sales invoices twin: the ordinary controller behind the public
    // mirror (the rewritten path is /api/v1/sales/invoices).
    const result = await get("/api/public/v1/sales/sales-invoices", {
      authorization: `Bearer ${rawKey}`,
    });
    // The controller answers (200 with the listing envelope — OR the
    // module's own business refusal if the tenant has no data; BOTH prove
    // the rewrite reached the handler: not 401, not 403, not 404).
    expect([200, 400, 422].map(String)).toContain(String(result.status));
    const code = (result.body.error as { code?: string } | undefined)?.code;
    expect(code).not.toBe("API_KEY_REQUIRED");
    expect(code).not.toBe("API_KEY_SCOPE_REQUIRED");
    expect(code).not.toBe("API_KEY_ROUTE_NOT_PUBLIC");
  });

  it("the scope enforcement floor: the narrow-scope key refuses typed with the missing scope named", async () => {
    const rawKey = await issueKey("Narrow probe", ["partners.view"]);
    const result = await get("/api/public/v1/sales/sales-invoices", {
      authorization: `Bearer ${rawKey}`,
    });
    expect(String(result.status)).toBe("403");
    const error = result.body.error as
      | { code?: string; details?: { requiredScope?: string } }
      | undefined;
    expect(error?.code).toBe("API_KEY_SCOPE_REQUIRED");
    expect(error?.details?.requiredScope).toBe("sales.invoices.view");
  });

  it("the eligibility filter: the excluded plane refuses typed — a key can never manage keys", async () => {
    const rawKey = await issueKey("Eligibility probe", ["api.keys.manage", "api.scopes.manage"]);
    const result = await get("/api/public/v1/platform/api-keys", {
      authorization: `Bearer ${rawKey}`,
    });
    expect(String(result.status)).toBe("404");
    const error = result.body.error as { code?: string } | undefined;
    expect(error?.code).toBe("API_KEY_ROUTE_NOT_PUBLIC");
  });

  it("the presentation floor: no key refuses typed; the unknown key refuses the generic invalid", async () => {
    const missing = await get("/api/public/v1/sales/sales-invoices", {});
    expect(String(missing.status)).toBe("401");
    expect((missing.body.error as { code?: string }).code).toBe("API_KEY_REQUIRED");

    const unknown = await get("/api/public/v1/sales/sales-invoices", {
      "x-api-key": `erp_live_${"x".repeat(43)}`,
    });
    expect(String(unknown.status)).toBe("401");
    expect((unknown.body.error as { code?: string }).code).toBe("API_KEY_INVALID");
  });

  it("the X-API-Key presentation form rides the same floors", async () => {
    const rawKey = await issueKey("Header-form probe", ["partners.view"]);
    const result = await get("/api/public/v1/partners/partners", {
      "x-api-key": rawKey,
    });
    expect([200, 400, 422].map(String)).toContain(String(result.status));
  });

  it("the derivation: the public mirror table excludes the documented namespaces and mirrors verbatim", async () => {
    expect(PUBLIC_ROUTE_TABLE.length).toBeGreaterThan(0);
    for (const rule of PUBLIC_ROUTE_TABLE) {
      // Verbatim twins: the same permission, the versioned public prefix.
      expect(rule.publicPath).toBe(rule.sessionPath.replace(/^\/api\//, "/api/public/"));
      expect(rule.permission).not.toMatch(/^(platform|identity|tenancy)\./);
    }
    // The excluded planes never ride the table.
    const namespaces = new Set(PUBLIC_ROUTE_TABLE.map((rule) => rule.permission.split(".")[0]));
    expect(namespaces.has("platform")).toBe(false);
    expect(namespaces.has("identity")).toBe(false);
    expect(namespaces.has("tenancy")).toBe(false);
    // The sales invoices twin IS public-eligible (the same-handler arm's own).
    expect(
      PUBLIC_ROUTE_TABLE.some(
        (rule) =>
          rule.sessionPath === "/api/v1/sales/sales-invoices" && rule.permission === "sales.invoices.view",
      ),
    ).toBe(true);
  });

  // PHASE-055 (W-86 — T-06): the wave's own exit bar — the cross-tenant
  // attack refused at the RLS floor (acceptance #1's arm at the HTTP
  // level, on the SAME ordinary controller the same-handler proof rides).
  it("the cross-tenant attack: one tenant's key can never reach another tenant's data (RLS confines the synthetic principal)", async () => {
    // The A-side fixture: a partner ONLY tenant A holds (a unique fragment
    // in the name — the listing's own q filter isolates the row, so the
    // page never hides the proof behind pagination).
    const crossCode = `XT-${generateUuidV7().slice(0, 8).toUpperCase()}`;
    await suKey.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name) VALUES ($1, $2, 'CUSTOMER', $3, $4)`,
      [generateUuidV7(), TENANT_A, crossCode, `Cross Tenant Fixture ${crossCode}`],
    );
    // THE POSITIVE CONTROL: A's own key sees the fixture (the invisibility
    // below is the RLS floor, never absence).
    const aKey = await issueKey("Cross-tenant A probe", ["partners.view"]);
    const aList = await get(`/api/public/v1/partners/partners?q=${crossCode}`, {
      authorization: `Bearer ${aKey}`,
    });
    expect(String(aList.status)).toBe("200");
    expect(JSON.stringify(aList.body)).toContain(crossCode);
    // THE ATTACK: B's key reads the SAME filtered listing — A's fixture is
    // INVISIBLE (the tenant GUC is the KEY's own tenant; the ordinary
    // controller's reads never cross the RLS floor).
    const bKey = await issueKey("Cross-tenant B probe", ["partners.view"], TENANT_B);
    const bList = await get(`/api/public/v1/partners/partners?q=${crossCode}`, {
      authorization: `Bearer ${bKey}`,
    });
    expect(String(bList.status)).toBe("200");
    expect(JSON.stringify(bList.body)).not.toContain(crossCode);
  });
});
