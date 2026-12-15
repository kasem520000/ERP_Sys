import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";
import type { Client } from "pg";

import { ensureTestDb, superuserClient } from "../test-db";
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
 * PHASE-055 (W-90 — T-10, dated 2026-12-05) · `bi-feeds.db.spec` — THE
 * BI FEEDS (acceptance #7's arms, D-14's letter): a Power BI-style
 * extract client served with a SCOPED key (`bi.read` — the feed
 * surface's own matrix class, migration 0163) over the four
 * whitelisted entities:
 *
 * - THE SUBSET: `$filter` (the conjunction of field-op-value terms) ·
 *   `$select` (⊆ the field whitelist) · `$orderby` (≤ 2 fields) ·
 *   `$top`/`$skip` — every operator proven over the seeded partner
 *   fixture.
 * - THE CSV FACE: `$format=csv` — the RFC 4180 extract (text/csv, the
 *   selected fields' header, the quote-doubling escape).
 * - THE NO-WRITE FLOOR (acceptance #7's arm): the write verbs are
 *   ABSENT from the feed surface — POST/PUT/DELETE on the public feed
 *   twin refuse typed API_KEY_ROUTE_NOT_PUBLIC (the mirror carries
 *   exactly ONE row — the GET; the registry carries exactly ONE row —
 *   the GET).
 * - THE INJECTION FLOOR: an unknown field in `$select`/`$filter`/
 *   `$orderby` refuses typed BI_FEED_INVALID (the whitelisted
 *   projection, never interpolated input); an out-of-subset
 *   `$filter` expression refuses typed.
 * - THE WHITELIST FLOOR: an unknown entity refuses typed.
 * - THE SCOPE FLOOR: a key without bi.read refuses typed with the
 *   missing scope named; the cross-tenant RLS floor (a foreign
 *   tenant's key reads nothing of this tenant's rows).
 */

const audit = new AuditService(new DrizzleAuditStore());
const keys = new ApiKeyService(audit);

/** The issuer holds the feed class + the delivery class (the probe key
 * needs an in-set scope to exist). */
const ISSUER = new Set(["bi.read", "api.deliveries.view"]);

const ACTOR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0021";

/** THE SEEDED FIXTURE — 12 partners across three kinds + statuses. */
const PARTNERS_SEEDED = 12;

let httpBase: string;
let shutdown: (() => Promise<void>) | undefined;
let su: Client;
let tenant: string;
let otherTenant: string;
let feedKeyRaw: string;
let otherKeyRaw: string;

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  su = await superuserClient();

  tenant = generateUuidV7();
  otherTenant = generateUuidV7();
  for (const [id, name] of [
    [tenant, "BI Feeds Probe"],
    [otherTenant, "BI Feeds Other"],
  ] as const) {
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES ($1, $2, 'مستأجر الخلاصات', 'SAR', 'SA', 'Asia/Riyadh')`,
      [id, name],
    );
  }
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'bi-actor@fixture.test', 'BI Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );

  // THE SEEDED PARTNER FIXTURE — 12 rows, three kinds × two statuses,
  // a third carrying a CSV-hostile name (quote + comma + newline — the
  // escape arm's own probe).
  for (let n = 1; n <= PARTNERS_SEEDED; n += 1) {
    const kind = n <= 4 ? "CUSTOMER" : n <= 8 ? "SUPPLIER" : "BOTH";
    const status = n % 2 === 0 ? "ACTIVE" : "INACTIVE";
    const name = n === 3 ? `Probe "three", line` : `BI Partner ${n}`;
    await su.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, status) VALUES ($1, $2, $3, $4, $5, $6)`,
      [generateUuidV7(), tenant, kind, `BI-${String(n).padStart(4, "0")}`, name, status],
    );
  }
  // A foreign-tenant partner (the RLS arm's own control — the OTHER
  // tenant's key sees it, THIS tenant's key never does).
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, status) VALUES ($1, $2, 'CUSTOMER', 'BI-FOREIGN', 'Foreign Probe', 'ACTIVE')`,
    [generateUuidV7(), otherTenant],
  );

  // THE SCOPED KEYS — the feed class (this tenant) + the RLS probe
  // (the other tenant's own feed key).
  const issued = await keys.issue(ACTOR, tenant, ISSUER, {
    name: "BI feed probe",
    nameAr: null,
    scopes: ["bi.read"],
    rateLimitTier: "ENTERPRISE",
    expiresAt: null,
    description: null,
    descriptionAr: null,
  });
  feedKeyRaw = issued.rawKey;
  const otherIssued = await keys.issue(ACTOR, otherTenant, ISSUER, {
    name: "BI foreign probe",
    nameAr: null,
    scopes: ["bi.read"],
    rateLimitTier: "ENTERPRISE",
    expiresAt: null,
    description: null,
    descriptionAr: null,
  });
  otherKeyRaw = otherIssued.rawKey;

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

async function feed(
  entity: string,
  query: string,
  rawKey: string | null = feedKeyRaw,
  method = "GET",
): Promise<{ status: number; body: Record<string, unknown>; text: string; contentType: string }> {
  const headers: Record<string, string> = {};
  if (rawKey !== null) {
    headers.authorization = `Bearer ${rawKey}`;
  }
  const response = await fetch(`${httpBase}/api/public/v1/bi/${entity}?${query}`, {
    method,
    headers,
  });
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    body = {};
  }
  return {
    status: response.status,
    body,
    text,
    contentType: response.headers.get("content-type") ?? "",
  };
}

describe("the BI feeds (T-10 — acceptance #7's arms)", () => {
  it("a Power BI-style client: the scoped key reads the seeded fixture with the full subset", async () => {
    // THE BASE READ — the whole fixture (the RLS-confined tenant's own rows).
    const base = await feed("partners", "$top=50");
    expect(String(base.status)).toBe("200");
    const data = base.body.data as { entity: string; fields: string[]; count: number; rows: Record<string, unknown>[] };
    expect(data.count).toBe(PARTNERS_SEEDED);
    expect(data.fields).toContain("id");
    expect(data.fields).toContain("code");
    // THE FOREIGN ROW NEVER RIDES (the RLS floor).
    expect(data.rows.every((row) => String(row.code).startsWith("BI-"))).toBe(true);

    // $filter — the kind conjunction.
    const suppliers = await feed("partners", "$filter=kind eq 'SUPPLIER'");
    const supplierData = suppliers.body.data as { count: number };
    expect(supplierData.count).toBe(4);

    // $filter contains — the subset's OWN infix shape (`field contains
    // 'value'` — never OData's function form: the honest subset, the
    // parser's own refusal names the difference).
    const third = await feed("partners", "$filter=code contains 'BI-0003'&$select=code,name");
    const thirdData = third.body.data as { rows: { code: string; name: string }[] };
    expect(thirdData.rows.length).toBe(1);
    expect(thirdData.rows[0]!.code).toBe("BI-0003");

    // $orderby + $top + $skip — the descending code walk.
    const page = await feed("partners", "$orderby=code desc&$top=3&$skip=0&$select=code");
    const pageData = page.body.data as { rows: { code: string }[] };
    expect(pageData.rows.map((row) => row.code)).toEqual(["BI-0012", "BI-0011", "BI-0010"]);

    // $orderby + $filter together (the conjunction + the ordering).
    const oddCustomers = await feed("partners", "$filter=kind eq 'CUSTOMER' and status eq 'ACTIVE'&$select=code");
    const oddData = oddCustomers.body.data as { count: number };
    expect(oddData.count).toBe(2);
  });

  it("the CSV face: $format=csv serves the RFC 4180 extract (text/csv, the escape arm's own probe)", async () => {
    const csv = await feed("partners", "$select=code,name&$filter=code eq 'BI-0003'&$format=csv");
    expect(String(csv.status)).toBe("200");
    expect(csv.contentType).toContain("text/csv");
    // THE HEADER ROW — the selected fields verbatim.
    const lines = csv.text.split("\r\n").filter((line) => line !== "");
    expect(lines[0]).toBe("code,name");
    // THE ESCAPE ARM — the hostiles ride quoted with the inner quote
    // doubled (RFC 4180); the clean field stays unquoted (the minimal
    // quoting the honest core ships).
    expect(lines[1]).toBe('BI-0003,"Probe ""three"", line"');
  });

  it("the four whitelisted feeds ride (partners · items · invoices · journal-lines)", async () => {
    for (const entity of ["partners", "items", "invoices", "journal-lines"]) {
      const response = await feed(entity, "$top=5");
      expect(String(response.status)).toBe(`200`);
      const data = response.body.data as { entity: string; rows: unknown[] };
      expect(data.entity).toBe(entity);
      expect(Array.isArray(data.rows)).toBe(true);
    }
  });

  it("THE NO-WRITE FLOOR (acceptance #7's arm): the write verbs are absent from the feed surface", async () => {
    // The write verbs on the public feed twin refuse typed — the
    // mirror carries exactly ONE row (the GET).
    for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
      const refused = await feed("partners", "$top=1", feedKeyRaw, method);
      expect(String(refused.status)).toBe("404");
      expect((refused.body.error as { code?: string }).code).toBe("API_KEY_ROUTE_NOT_PUBLIC");
    }
    // The registry + the mirror carry exactly the GET row.
    expect(
      PUBLIC_ROUTE_TABLE.filter((rule) => rule.sessionPath.startsWith("/api/v1/bi/")).length,
    ).toBe(1);
    const twin = PUBLIC_ROUTE_TABLE.find((rule) => rule.sessionPath === "/api/v1/bi/:entity");
    expect(twin!.method).toBe("GET");
    expect(twin!.permission).toBe("bi.read");
  });

  it("the injection floor: an unknown field or an out-of-subset expression refuses typed", async () => {
    const unknownSelect = await feed("partners", "$select=code,not_a_field");
    expect(String(unknownSelect.status)).toBe("422");
    expect((unknownSelect.body.error as { code?: string }).code).toBe("BI_FEED_INVALID");

    const unknownFilter = await feed("partners", "$filter=not_a_field eq 'x'");
    expect(String(unknownFilter.status)).toBe("422");
    expect((unknownFilter.body.error as { code?: string }).code).toBe("BI_FEED_INVALID");

    // THE OUT-OF-SUBSET EXPRESSION — no OR, no functions.
    const outOfSubset = await feed("partners", "$filter=kind eq 'CUSTOMER' or kind eq 'SUPPLIER'");
    expect(String(outOfSubset.status)).toBe("422");
    expect((outOfSubset.body.error as { code?: string }).code).toBe("BI_FEED_INVALID");
  });

  it("the whitelist floor: an unknown entity refuses typed", async () => {
    const unknown = await feed("ledger-entries", "$top=1");
    expect(String(unknown.status)).toBe("422");
    expect((unknown.body.error as { code?: string }).code).toBe("BI_FEED_INVALID");
  });

  it("the scope floor: a key without bi.read refuses typed with the missing scope named", async () => {
    const narrow = await keys.issue(ACTOR, tenant, ISSUER, {
      name: "BI narrow probe",
      nameAr: null,
      scopes: ["api.deliveries.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    const refused = await feed("partners", "$top=1", narrow.rawKey);
    expect(String(refused.status)).toBe("403");
    expect((refused.body.error as { code?: string }).code).toBe("API_KEY_SCOPE_REQUIRED");
    expect(((refused.body.error as { details?: { requiredScope?: string } }).details as { requiredScope?: string }).requiredScope).toBe("bi.read");
  });

  it("the cross-tenant RLS floor: the other tenant's key sees only its own rows", async () => {
    const foreign = await feed("partners", "$top=50", otherKeyRaw);
    expect(String(foreign.status)).toBe("200");
    const data = foreign.body.data as { count: number; rows: { code: string }[] };
    expect(data.count).toBe(1);
    expect(data.rows[0]!.code).toBe("BI-FOREIGN");
  });
});
