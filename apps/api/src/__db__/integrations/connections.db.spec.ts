import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { TENANT_S, S_ACTOR, setupSalesFixture } from "../sales/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { FakeCommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import type { CommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import {
  CommerceConnectionsService,
} from "../../modules/integrations/application/commerce-connections";
import type { CommerceConnectionRow } from "../../modules/integrations/infrastructure/commerce-connections.store";
import { openCommerceToken } from "../../modules/integrations/domain/commerce-oauth";
import {
  CommerceConnectionNotFoundError,
  CommerceRefreshUnsupportedError,
} from "../../modules/integrations/domain/commerce-connection-errors";

/**
 * PHASE-056 (W-104 — T-09, D-10) · the commerce connections DB suite — the
 * sealed-token OAuth store over real PostgreSQL:
 *
 * - THE SEALED-TOKEN STORE: connect exchanges through the documented-shape
 *   harness (the fake adapter — the fake-eta pattern) and the tokens land
 *   at rest ONLY as the AES-256-GCM triples (the raw token NEVER appears in
 *   any column — the at-rest law);
 * - THE REFRESH: the documented refresh grant rotates the sealed triples in
 *   ONE write (token_rotated_at moves; the new token unseals; the old
 *   triple is GONE), the honest per-platform readings refuse typed where
 *   no refresh exists (Shopify's offline tokens · WooCommerce's admin
 *   keys);
 * - THE HEALTH FLOOR (D-10's law): the REAL last-call outcome recorded
 *   verbatim — the ok outcome keeps last_call_ok, the auth-failure outcome
 *   flips the row TOKEN_EXPIRED with last_error, never a fabricated
 *   healthy face;
 * - THE DISCIPLINE: the deliberate disconnect with its stamps; the
 *   lifecycle's typed refusals (refresh/disconnect on DISCONNECTED — 409);
 *   the cross-tenant isolation arm (tenant B sees NONE of tenant S's
 *   connections — RLS).
 */

const fakeSalla = new FakeCommerceAdapter();
const fakeShopify = new FakeCommerceAdapter();
const fakeWoo = new FakeCommerceAdapter();

let service: CommerceConnectionsService;
let connections: readonly CommerceConnectionRow[] = [];

function buildService(): CommerceConnectionsService {
  const audit = new AuditService(new DrizzleAuditStore());
  const numbering = new NumberingService(audit);
  const adapters = new Map<string, CommerceAdapter>([
    ["salla", fakeSalla],
    ["shopify", fakeShopify],
    ["woocommerce", fakeWoo],
  ]) as unknown as ReadonlyMap<"salla" | "zid" | "shopify" | "woocommerce", CommerceAdapter>;
  return new CommerceConnectionsService(adapters, numbering, audit);
}

beforeAll(async () => {
  ensureTestDb();
  await setupSalesFixture();
  service = buildService();
});

async function connectSalla(storeUrl = "https://my-store.example.com"): Promise<CommerceConnectionRow> {
  fakeSalla.scriptExchange({
    accessToken: "salla-at-initial-secret",
    refreshToken: "salla-rt-initial-secret",
    expiresInSeconds: 1_209_560,
    scopes: ["orders.read", "products.write"],
  });
  return service.connect({
    platform: "salla",
    storeName: "My Salla Store",
    storeUrl,
    authorizationCode: "auth-code-1",
    redirectUri: "https://erp.example.com/integrations/salla/callback",
    consumerKey: null,
    consumerSecret: null,
    description: null,
    descriptionAr: null,
    actorId: S_ACTOR,
  });
}

describe("PHASE-056 W-104: the sealed-token OAuth store (connect)", () => {
  it("connects a Salla store through the documented exchange and seals the tokens at rest", async () => {
    const connection = await withTenant(TENANT_S, () => connectSalla());
    connections = [...connections, connection];
    // The official CC- number (the 0166 CHECK shape).
    expect(connection.connectionNo).toMatch(/^CC-[0-9]{4}-[0-9]{6}$/);
    expect(connection.platform).toBe("salla");
    expect(connection.status).toBe("CONNECTED");
    expect(connection.grantedScopes).toEqual(["orders.read", "products.write"]);
    expect(connection.tokenExpiresAt).not.toBeNull();
    // THE SEALED TRIPLES (the 0166 columns' own shape).
    expect(connection.accessTokenCiphertext).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(connection.accessTokenIv).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(connection.accessTokenTag).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    // The unseal round-trip (the adapter calls' own path).
    expect(
      openCommerceToken({
        ciphertext: connection.accessTokenCiphertext,
        iv: connection.accessTokenIv,
        tag: connection.accessTokenTag,
      }),
    ).toBe("salla-at-initial-secret");
    expect(
      openCommerceToken({
        ciphertext: connection.refreshTokenCiphertext!,
        iv: connection.refreshTokenIv!,
        tag: connection.refreshTokenTag!,
      }),
    ).toBe("salla-rt-initial-secret");
  });

  it("NEVER stores the raw token in any column (the at-rest law)", async () => {
    const su = await superuserClient();
    const rows = await su.query<{ acc: string; ref: string | null }>(
      `SELECT access_token_ciphertext AS acc, refresh_token_ciphertext AS ref
       FROM commerce_channel_connections
       WHERE tenant_id = $1 AND platform = 'salla'
       ORDER BY created_at DESC LIMIT 1`,
      [TENANT_S],
    );
    const row = rows.rows[0]!;
    expect(row.acc).not.toContain("salla-at-initial-secret");
    expect(row.ref).not.toContain("salla-rt-initial-secret");
  });

  it("connects a WooCommerce store through the admin-created keys (no exchange exists)", async () => {
    const connection = await withTenant(TENANT_S, () =>
      service.connect({
        platform: "woocommerce",
        storeName: "My Woo Store",
        storeUrl: "https://woo-store.example.com",
        authorizationCode: null,
        redirectUri: null,
        consumerKey: "ck_admin_created_key",
        consumerSecret: "cs_admin_created_secret",
        description: null,
        descriptionAr: null,
        actorId: S_ACTOR,
      }),
    );
    connections = [...connections, connection];
    expect(connection.platform).toBe("woocommerce");
    expect(connection.status).toBe("CONNECTED");
    expect(connection.refreshTokenCiphertext).toBeNull();
    // The documented key shape: the pair sealed as the credential.
    expect(
      openCommerceToken({
        ciphertext: connection.accessTokenCiphertext,
        iv: connection.accessTokenIv,
        tag: connection.accessTokenTag,
      }),
    ).toBe("ck_admin_created_key:cs_admin_created_secret");
  });

  it("refuses a non-https store URL typed (the 0166 https floor)", async () => {
    await expect(
      withTenant(TENANT_S, () => connectSalla("http://insecure.example.com")),
    ).rejects.toThrow(/must be an https URL/);
  });

  it("refuses an unknown connection id with NO existence oracle (A7 parity)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        service.getConnection("00000000-0000-4000-8000-00000000000f"),
      ),
    ).rejects.toThrow(CommerceConnectionNotFoundError);
  });
});

describe("PHASE-056 W-104: the sealed token rotation (refresh)", () => {
  it("rotates the sealed triples in ONE write through the documented refresh grant", async () => {
    const before = connections.find((c) => c.platform === "salla")!;
    fakeSalla.scriptRefresh({
      accessToken: "salla-at-rotated-secret",
      refreshToken: "salla-rt-rotated-secret",
      expiresInSeconds: 1_209_560,
      scopes: ["orders.read", "products.write"],
    });
    const refreshed = await withTenant(TENANT_S, () =>
      service.refreshTokens({ connectionId: before.id, actorId: S_ACTOR }),
    );
    // The rotation's own stamp (the 055 sealed-rotation law).
    expect(refreshed.tokenRotatedAt).not.toBeNull();
    expect(refreshed.status).toBe("CONNECTED");
    // The NEW tokens unseal; the OLD triple is gone (ONE write, never a stack).
    expect(
      openCommerceToken({
        ciphertext: refreshed.accessTokenCiphertext,
        iv: refreshed.accessTokenIv,
        tag: refreshed.accessTokenTag,
      }),
    ).toBe("salla-at-rotated-secret");
    expect(refreshed.accessTokenCiphertext).not.toBe(before.accessTokenCiphertext);
    // The refresh call carried the UNSEALED old refresh token (the adapter's own path).
    expect(fakeSalla.lastRefreshToken).toBe("salla-rt-initial-secret");
  });

  it("refuses the refresh typed on Shopify (the documented offline tokens do not expire)", async () => {
    fakeShopify.scriptExchange({
      accessToken: "shpat_offline_token",
      refreshToken: null,
      expiresInSeconds: null,
      scopes: ["read_orders"],
    });
    const shopify = await withTenant(TENANT_S, () =>
      service.connect({
        platform: "shopify",
        storeName: "My Shopify Store",
        storeUrl: "https://my-shop.myshopify.com",
        authorizationCode: "shopify-code-1",
        redirectUri: "https://erp.example.com/integrations/shopify/callback",
        consumerKey: null,
        consumerSecret: null,
        description: null,
        descriptionAr: null,
        actorId: S_ACTOR,
      }),
    );
    connections = [...connections, shopify];
    await expect(
      withTenant(TENANT_S, () =>
        service.refreshTokens({ connectionId: shopify.id, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(CommerceRefreshUnsupportedError);
  });

  it("refuses the refresh typed on WooCommerce (the admin-created keys do not expire)", async () => {
    const woo = connections.find((c) => c.platform === "woocommerce")!;
    await expect(
      withTenant(TENANT_S, () =>
        service.refreshTokens({ connectionId: woo.id, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(CommerceRefreshUnsupportedError);
  });
});

describe("PHASE-056 W-104: the connection health floor (the REAL last-call outcome)", () => {
  it("records the ok outcome verbatim (never a fabricated healthy face)", async () => {
    fakeSalla.scriptHealth({ ok: true, authFailure: false });
    const salla = connections.find((c) => c.platform === "salla")!;
    const probed = await withTenant(TENANT_S, () =>
      service.healthCheck({ connectionId: salla.id, actorId: S_ACTOR }),
    );
    expect(probed.lastCallOk).toBe(true);
    expect(probed.lastError).toBeNull();
    expect(probed.status).toBe("CONNECTED");
  });

  it("records the auth-failure outcome verbatim and flips the row TOKEN_EXPIRED", async () => {
    fakeSalla.scriptHealth({
      ok: false,
      statusCode: 401,
      authFailure: true,
      error: "401 the platform refused the access token",
    });
    const salla = connections.find((c) => c.platform === "salla")!;
    const probed = await withTenant(TENANT_S, () =>
      service.healthCheck({ connectionId: salla.id, actorId: S_ACTOR }),
    );
    expect(probed.lastCallOk).toBe(false);
    expect(probed.lastError).toBe("401 the platform refused the access token");
    expect(probed.status).toBe("TOKEN_EXPIRED");
    // The recovery: the documented refresh grant restores CONNECTED.
    fakeSalla.scriptRefresh({
      accessToken: "salla-at-recovered-secret",
      refreshToken: "salla-rt-recovered-secret",
      expiresInSeconds: 1_209_560,
      scopes: ["orders.read"],
    });
    const refreshed = await withTenant(TENANT_S, () =>
      service.refreshTokens({ connectionId: salla.id, actorId: S_ACTOR }),
    );
    expect(refreshed.status).toBe("CONNECTED");
  });

  it("records a non-auth failure verbatim WITHOUT the TOKEN_EXPIRED flip", async () => {
    fakeSalla.scriptHealth({
      ok: false,
      statusCode: 500,
      authFailure: false,
      error: "500 the platform had a hiccup",
    });
    const salla = connections.find((c) => c.platform === "salla")!;
    const probed = await withTenant(TENANT_S, () =>
      service.healthCheck({ connectionId: salla.id, actorId: S_ACTOR }),
    );
    expect(probed.lastCallOk).toBe(false);
    expect(probed.lastError).toBe("500 the platform had a hiccup");
    expect(probed.status).toBe("CONNECTED");
  });
});

describe("PHASE-056 W-104: the deliberate disconnect (a state, never a removal)", () => {
  it("disconnects with its stamps and refuses the lifecycle's wrong acts typed", async () => {
    const shopify = connections.find((c) => c.platform === "shopify")!;
    const disconnected = await withTenant(TENANT_S, () =>
      service.disconnect({ connectionId: shopify.id, actorId: S_ACTOR }),
    );
    expect(disconnected.status).toBe("DISCONNECTED");
    expect(disconnected.disconnectedAt).not.toBeNull();
    expect(disconnected.disconnectedBy).toBe(S_ACTOR);
    // The row is a STATE, never a removal: the register still resolves it.
    const found = await withTenant(TENANT_S, () => service.getConnection(shopify.id));
    expect(found.status).toBe("DISCONNECTED");
    // Refresh on a DISCONNECTED row refuses typed (the lifecycle ladder).
    await expect(
      withTenant(TENANT_S, () =>
        service.refreshTokens({ connectionId: shopify.id, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(/DISCONNECTED/);
    // A second disconnect refuses typed.
    await expect(
      withTenant(TENANT_S, () =>
        service.disconnect({ connectionId: shopify.id, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(/DISCONNECTED/);
  });
});

describe("PHASE-056 W-104: the isolation arm (RLS — tenant B sees NONE of tenant S's connections)", () => {
  it("the cross-tenant read finds nothing (the register's own tenant floor)", async () => {
    const su = await superuserClient();
    // Tenant B exists (the attack suite's own substrate).
    const rows = await su.query<{ id: string }>(
      `SELECT id FROM commerce_channel_connections WHERE tenant_id = $1`,
      [TENANT_S],
    );
    expect(rows.rows.length).toBeGreaterThan(0);
    // The register read under tenant B's scope finds NONE of them.
    const foreign = await withTenant("22222222-2222-2222-2222-222222222222", async () => {
      const list = await service.list({ limit: 500 });
      return list.filter((row) => connections.some((mine) => mine.id === row.id));
    });
    expect(foreign).toEqual([]);
  });
});
