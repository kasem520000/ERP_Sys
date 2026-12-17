/* eslint-disable erp-ui/no-raw-design-values -- the DB payload fixtures (the seeded brand colors ride the tenant_branding/partner_accounts columns as DATA — never a rendered design token; the rule's own DB-payload exemption class, the tenant-branding-service.spec precedent). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { reloadEnv } from "../../config/env";
import { closeDb } from "../../infra/db/client";
import { startBoss, stopBoss } from "../../infra/jobs/boss";
import { PartnerService } from "../../modules/growth/application/partner-service";
import { PartnerPortalService } from "../../modules/growth/application/partner-portal-service";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";

/**
 * PHASE-065 (W-271 — T-04, CR-35/D-09/D-10) · `partner-portal.db.spec`
 * — THE PARTNER PORTAL's HTTP-PLANE ACCEPTANCE against the REAL
 * embedded PostgreSQL + the REAL Nest app (the webhook-http harness
 * class; the partner-program.db.spec world-building precedent):
 *
 * - L1 THE LOGIN → ME FLOW (over HTTP): the presented "{salt}.{secret}"
 *   credential logs in (the 12h stateless session token + the partner
 *   identity tuple); the token then carries the board's own reads; the
 *   SHAPE-UNIFORM refusal (a garbage credential → 401
 *   PARTNER_LOGIN_INVALID — malformed, unknown, and inactive render
 *   identically, no oracle); a session-less view → 401
 *   PARTNER_SESSION_INVALID.
 * - L2 THE CONSENT TEETH (over HTTP — the acceptance #3 floor): a
 *   partner holding TWO attributed tenants (one consented, one NOT) →
 *   GET /partner/tenants returns ONLY the consented one + the
 *   UNCONSENTED COUNT 1 (a number — no name, no stage, no band of the
 *   unconsented tenant anywhere in the payload).
 * - L3 THE STATEMENTS READ (over HTTP): the computed commission
 *   statement (attribution drives revenue — the consent NEVER gates
 *   the commission: both tenants' invoices folded) renders as the
 *   canonical numeric strings.
 * - L4 THE LIVE-SESSION DEATH: a session minted BEFORE the suspension
 *   refuses at its NEXT request (the console suspend act → the held
 *   token's me → 401; the register IS the revocation list); the
 *   suspended partner's own re-login → the same 401 login refusal.
 * - L5 THE ISOLATION NEGATIVE (the staff-plane unreachability): the
 *   partner token NEVER reaches any staff route — GET
 *   /api/v1/tenancy/subscriptions with the partner Bearer → 401 (the
 *   staff plane is unreachable from the partner plane).
 * - L6 THE WHITE-LABEL FALLBACK (over HTTP — D-10's three-way through
 *   the PUBLIC branding summary): an attributed tenant with NO own
 *   branding + the business plan (platform.theming.branding) → the
 *   PARTNER's brand with source "partner"; the tenant's OWN enabled
 *   branding set → source stays "tenant" (own ALWAYS wins); a STARTER
 *   plan tenant (the flag absent) attributed to a branded partner →
 *   the honest null (the plan floor); an unknown tenant name → the
 *   same null (no existence oracle).
 */

/** The W-271 probe id block (the 66271000 series — disjoint from the
 * W-270 partner-program 66270000 probes + the growth-foundation
 * 66010000 probes). */
const P = (slot: string, serial: string): string =>
  `66271000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const STARTER_TENANT = "33333333-3333-4333-8333-333333333331";
const STARTER_TENANT_NAME = "W-271 Starter Tenant";

const BUSINESS_PLAN = "30000000-0000-4000-8000-000000000002";
const STARTER_PLAN = "30000000-0000-4000-8000-000000000001";

const STATEMENT_FROM = "2026-12-01";
const STATEMENT_TO = "2027-01-10";

const partners = new PartnerService();
const portal = new PartnerPortalService(partners);

let app: Awaited<ReturnType<typeof import("@nestjs/core").NestFactory.create>>;
let httpBase = "";
let shutdown: (() => Promise<void>) | undefined;

interface ApiResponse {
  status: number;
  body: { data?: unknown; error?: { code: string; message: string; details?: unknown } };
}

async function request(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<ApiResponse> {
  const hasBody = body !== undefined && method === "POST";
  const response = await fetch(`${httpBase}${path}`, {
    method,
    headers: {
      ...(hasBody ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: hasBody ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text === "" ? {} : (JSON.parse(text) as ApiResponse["body"]),
  };
}

// The W-271 world (the dedicated-partner determinism law).
let partner1Token = "";
let partner1Id = "";
let partner2Id = "";
let partner3Id = "";
let partner3Token = "";
let partner3Credential = "";

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  await startBoss();

  const su = await superuserClient();
  await seedTenants(su);

  // The starter-plan tenant (the plan-forbids arm's own world — the
  // webhook-http ensureTenant class: the superuser tenants row).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, $2, 'مستأجر البداية W-271', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [STARTER_TENANT, STARTER_TENANT_NAME],
  );

  // The current-subscription corpus (the current bind = the latest
  // non-CANCELLED by created_at — the 0241/0242 projections' own law):
  // TENANT_A + TENANT_B on the BUSINESS plan (the flag present),
  // STARTER_TENANT on STARTER (the flag ABSENT).
  await su.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end, created_at)
     VALUES
       ($1, $4, $6, 'ACTIVE', '2026-12-01', '2026-12-31', '2026-12-17T00:00:05Z'),
       ($2, $5, $6, 'ACTIVE', '2026-12-01', '2026-12-31', '2026-12-17T00:00:05Z'),
       ($3, $7, $8, 'ACTIVE', '2026-12-01', '2026-12-31', '2026-12-17T00:00:05Z')
     ON CONFLICT (id) DO NOTHING`,
    [
      P("0001", "1"), P("0001", "2"), P("0001", "3"),
      TENANT_A, TENANT_B, BUSINESS_PLAN,
      STARTER_TENANT, STARTER_PLAN,
    ],
  );

  // The invoice corpus for the statements arm (TENANT_A 180 PAID inside
  // the window + TENANT_B 120 OPEN inside the window — attribution
  // drives revenue: BOTH count, the consent NEVER gates the commission).
  // NB: the placeholder set is renumbered CONSECUTIVELY ($1..$10 — a
  // skipped index leaves PG unable to infer the unreferenced parameter's
  // type, the beforeAll catch repaired in the same increment).
  await su.query(
    `INSERT INTO subscription_invoices (
       id, tenant_id, subscription_id, number, plan_key, period_start, period_end,
       amount, currency_code, status, source, due_date, paid_at, placeholder_price)
     VALUES
       ($1, $3, $5, 'BI-2710-0001', 'business', $7, $8, 180.0000, 'SAR', 'PAID', 'manual', $9, $10, true),
       ($2, $4, $6, 'BI-2710-0002', 'business', $7, $8, 120.0000, 'SAR', 'OPEN', 'manual', $9, NULL, true)
     ON CONFLICT (id) DO NOTHING`,
    [
      P("0002", "1"), P("0002", "2"),
      TENANT_A, TENANT_B,
      P("0001", "1"), P("0001", "2"),
      STATEMENT_FROM, "2026-12-31", "2026-12-15",
      "2026-12-20T00:00:00Z",
    ],
  );

  // TENANT_A's health band (the board's health arm) + TENANT_B's own
  // ENABLED branding row (the own-wins arm — the tenant's explicit
  // choice, set through the tenant's own register shape).
  await su.query(
    `INSERT INTO customer_health_scores (
       id, tenant_id, score, band, login_cadence_score, breadth_score, support_score,
       risk_flags, computed_by)
     VALUES ($1, $2, 91.00, 'HEALTHY', 90.00, 92.00, 91.00, '{}', 'MANUAL')
     ON CONFLICT (id) DO NOTHING`,
    [P("0003", "1"), TENANT_A],
  );
  await su.query(
    `INSERT INTO tenant_branding (id, tenant_id, logo_storage_key, accent_primary,
       accent_secondary, login_config, enabled)
     VALUES ($1, $2, NULL, '#1A7F37', NULL, '{"tagline": "The tenant own tagline"}'::jsonb, true)
     ON CONFLICT (tenant_id) DO NOTHING`,
    [P("0003", "2"), TENANT_B],
  );
  await su.end();

  // THE PARTNERS (the service's own platform-UoW acts):
  // (1) the BOARD partner — margin 12.50, branded (the white-label
  //     candidate), holding TENANT_A WITH consent + TENANT_B WITHOUT;
  const created1 = await partners.createPartner({
    name: "W-271 Reseller One",
    contactName: "The Board Contact",
    contactEmail: "reseller1@w271.test",
    marginPercent: 12.5,
  });
  partner1Id = created1.account.id;
  const attributedA = await partners.attributeTenant({
    partnerId: partner1Id,
    tenantId: TENANT_A,
    consent: { grantedBy: "w271-spec-operator", scope: "STATUS_ONLY" },
  });
  expect(attributedA.consentRecorded).toBe(true);
  const attributedB = await partners.attributeTenant({
    partnerId: partner1Id,
    tenantId: TENANT_B,
  });
  expect(attributedB.consentRecorded).toBe(false);
  // The white-label brand (the console act — D-10's write side).
  await partners.updatePartner(partner1Id, {
    brand: { primaryColor: "#345C31", logoUrl: "https://brand.w271.test/logo.png", tagline: "Growth together" },
  });

  // (2) the PLAN-FORBIDS partner — branded, holding the STARTER tenant;
  const created2 = await partners.createPartner({
    name: "W-271 Reseller Two",
    contactEmail: "reseller2@w271.test",
    marginPercent: 10,
  });
  partner2Id = created2.account.id;
  await partners.attributeTenant({ partnerId: partner2Id, tenantId: STARTER_TENANT });
  await partners.updatePartner(partner2Id, {
    brand: { primaryColor: "#5B21B6", logoUrl: null, tagline: null },
  });

  // (3) the LIVE-SESSION DEATH partner (dedicated — no order coupling
  //     with the board arms);
  const created3 = await partners.createPartner({
    name: "W-271 Reseller Three",
    contactEmail: "reseller3@w271.test",
    marginPercent: 5,
  });
  partner3Id = created3.account.id;
  partner3Credential = created3.credential;

  // The commission statement (the service's own fold — 300.0000 × 12.5%
  // = 37.5000; both attributed tenants' invoices, consent never gates).
  await partners.computeStatement({
    partnerId: partner1Id,
    periodStart: STATEMENT_FROM,
    periodEnd: STATEMENT_TO,
    computedBy: "w271-spec-operator",
  });

  // The board partner's own login (the token the L1/L2/L3 arms hold).
  const login1 = await portal.login({ credential: created1.credential });
  partner1Token = login1.sessionToken;

  // The death partner's login (the token the L4 arm holds).
  const login3 = await portal.login({ credential: partner3Credential });
  partner3Token = login3.sessionToken;

  // The HTTP harness (the webhook-http class: the REAL app + the REAL
  // port; the W-220 realtime catch — the WsAdapter mounts like main.ts).
  const { NestFactory } = await import("@nestjs/core");
  app = await NestFactory.create(AppModule, { logger: ["error", "warn"] });
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.listen(0);
  const httpServer = app.getHttpServer() as import("node:http").Server;
  const port = (httpServer.address() as import("node:net").AddressInfo).port;
  httpBase = `http://127.0.0.1:${port}`;
  shutdown = async () => {
    await app.close();
  };
}, 240_000);

afterAll(async () => {
  await shutdown?.();
  await stopBoss();
  await closeDb();
});

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

describe("PHASE-065 W-271 L1 — the login → me flow (over HTTP)", () => {
  it("the credential logs in; the token carries the me tuple", async () => {
    const me = await request("GET", "/api/v1/partner/me", undefined, bearer(partner1Token));
    expect(me.status).toBe(200);
    const partner = me.body.data as {
      id: string;
      code: string;
      name: string;
      contactName: string | null;
      contactEmail: string;
      marginPercent: string;
      status: string;
      brand: { primaryColor: string | null; logoUrl: string | null; tagline: string | null } | null;
    };
    expect(partner.id).toBe(partner1Id);
    expect(partner.name).toBe("W-271 Reseller One");
    expect(partner.contactEmail).toBe("reseller1@w271.test");
    expect(partner.marginPercent).toBe("12.50");
    expect(partner.brand?.primaryColor).toBe("#345C31");
    expect(partner.brand?.tagline).toBe("Growth together");
  });

  it("SHAPE-UNIFORM login refusals: a garbage credential → 401; a malformed shape → the input floor; no session → 401", async () => {
    const garbage = await request("POST", "/api/v1/partner/login", {
      credential: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    });
    expect(garbage.status).toBe(401);
    expect(garbage.body.error?.code).toBe("PARTNER_LOGIN_INVALID");

    const malformed = await request("POST", "/api/v1/partner/login", { credential: "short" });
    // The house zod input floor is 422 (the registration controller's
    // own fail-loud convention — the shape refusal, never the 400 guess).
    expect(malformed.status).toBe(422);

    const noSession = await request("GET", "/api/v1/partner/me");
    expect(noSession.status).toBe(401);
    expect(noSession.body.error?.code).toBe("PARTNER_SESSION_INVALID");
  });
});

describe("PHASE-065 W-271 L2 — THE CONSENT TEETH (over HTTP)", () => {
  it("GET /partner/tenants returns ONLY the consented tenant + the unconsented count 1", async () => {
    const board = await request("GET", "/api/v1/partner/tenants", undefined, bearer(partner1Token));
    expect(board.status).toBe(200);
    const payload = board.body.data as {
      tenants: {
        tenantName: string;
        planKey: string | null;
        lifecycleStage: string | null;
        healthBand: string | null;
        consentGrantedAt: string | null;
      }[];
      unconsentedCount: number;
    };
    // ONLY the consented TENANT_A row — status/health ONLY.
    expect(payload.tenants).toHaveLength(1);
    expect(payload.tenants[0]!.tenantName).toBe("Tenant A (test)");
    expect(payload.tenants[0]!.planKey).toBe("business");
    expect(payload.tenants[0]!.lifecycleStage).toBe("ACTIVE");
    expect(payload.tenants[0]!.healthBand).toBe("HEALTHY");
    expect(payload.tenants[0]!.consentGrantedAt).not.toBeNull();
    // THE TEETH: the unconsented tenant's name NEVER appears — not even
    // its band; the count is a NUMBER ONLY.
    expect(payload.unconsentedCount).toBe(1);
    expect(JSON.stringify(board.body)).not.toContain("Tenant B (test)");
  });
});

describe("PHASE-065 W-271 L3 — the statements read (over HTTP)", () => {
  it("the computed statement renders as the canonical numeric strings (attribution drives revenue — both tenants)", async () => {
    const statements = await request("GET", "/api/v1/partner/statements", undefined, bearer(partner1Token));
    expect(statements.status).toBe(200);
    const rows = statements.body.data as {
      periodStart: string;
      periodEnd: string;
      attributedRevenue: string;
      marginPercent: string;
      commissionAmount: string;
      currencyCode: string;
      status: string;
    }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.attributedRevenue).toBe("300.0000");
    expect(rows[0]!.marginPercent).toBe("12.50");
    expect(rows[0]!.commissionAmount).toBe("37.5000");
    expect(rows[0]!.currencyCode).toBe("SAR");
  });
});

describe("PHASE-065 W-271 L4 — THE LIVE-SESSION DEATH (the console suspend act)", () => {
  it("a session minted BEFORE the suspension refuses at its NEXT request; the re-login refuses too", async () => {
    // The held token still worked at mint time (the beforeAll login).
    const before = await request("GET", "/api/v1/partner/me", undefined, bearer(partner3Token));
    expect(before.status).toBe(200);

    // THE CONSOLE ACT: suspend (the operator's own ladder move).
    await partners.updatePartner(partner3Id, { status: "SUSPENDED" });

    // The held token's NEXT request refuses — the register IS the
    // revocation list (no token-side revocation exists).
    const after = await request("GET", "/api/v1/partner/me", undefined, bearer(partner3Token));
    expect(after.status).toBe(401);
    expect(after.body.error?.code).toBe("PARTNER_SESSION_INVALID");

    // And the suspended partner cannot RE-LOGIN (the same 401 login
    // refusal class — shape-uniform with unknown, no oracle).
    const relogin = await request("POST", "/api/v1/partner/login", {
      credential: partner3Credential,
    });
    expect(relogin.status).toBe(401);
    expect(relogin.body.error?.code).toBe("PARTNER_LOGIN_INVALID");
  });
});

describe("PHASE-065 W-271 L5 — THE ISOLATION NEGATIVE (the staff plane unreachability)", () => {
  it("the partner token NEVER reaches any staff route — GET /api/v1/tenancy/subscriptions → 401", async () => {
    const probe = await request(
      "GET",
      "/api/v1/tenancy/subscriptions",
      undefined,
      bearer(partner1Token),
    );
    // The partner Bearer is NOT a staff session (its own HMAC domain —
    // never X-Session-Token, never a device JWT): the staff route
    // renders the plain 401, the staff plane unreachable.
    expect(probe.status).toBe(401);
  });
});

describe("PHASE-065 W-271 L6 — THE WHITE-LABEL FALLBACK (over HTTP — D-10's three-way)", () => {
  it("an attributed tenant with NO own branding + the business plan → the PARTNER's brand, source 'partner'", async () => {
    const summary = await request(
      "GET",
      `/api/v1/ux/branding/public?tenant=${encodeURIComponent("Tenant A (test)")}`,
    );
    expect(summary.status).toBe(200);
    const data = summary.body.data as {
      logoStorageKey: string | null;
      accentPrimary: string | null;
      accentSecondary: string | null;
      tagline: string | null;
      enabled: boolean;
      source: "tenant" | "partner";
    };
    expect(data).not.toBeNull();
    expect(data.source).toBe("partner");
    // The partner's brand mapped onto the SAME 062 slots (the same
    // rendering path consumes them).
    expect(data.accentPrimary).toBe("#345C31");
    expect(data.logoStorageKey).toBe("https://brand.w271.test/logo.png");
    expect(data.tagline).toBe("Growth together");
    expect(data.enabled).toBe(true);
  });

  it("the tenant's OWN enabled branding set → source stays 'tenant' (own ALWAYS wins)", async () => {
    const summary = await request(
      "GET",
      `/api/v1/ux/branding/public?tenant=${encodeURIComponent("Tenant B (test)")}`,
    );
    expect(summary.status).toBe(200);
    const data = summary.body.data as {
      accentPrimary: string | null;
      tagline: string | null;
      source: "tenant" | "partner";
    };
    expect(data.source).toBe("tenant");
    expect(data.accentPrimary).toBe("#1A7F37");
    expect(data.tagline).toBe("The tenant own tagline");
  });

  it("a STARTER-plan tenant attributed to a branded partner → the honest null (the plan floor)", async () => {
    const summary = await request(
      "GET",
      `/api/v1/ux/branding/public?tenant=${encodeURIComponent(STARTER_TENANT_NAME)}`,
    );
    expect(summary.status).toBe(200);
    expect(summary.body.data).toBeNull();
  });

  it("an unknown tenant name → the same null (no existence oracle)", async () => {
    const summary = await request(
      "GET",
      `/api/v1/ux/branding/public?tenant=${encodeURIComponent("No Such Tenant W271")}`,
    );
    expect(summary.status).toBe(200);
    expect(summary.body.data).toBeNull();
  });
});
