import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";
import { reloadEnv } from "../../config/env";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { stopBoss } from "../../infra/jobs/boss";
import {
  assertOpenApiParity,
  generateOpenApiDocument,
  OPENAPI_PUBLIC_PATH,
  type OpenApiDocument,
} from "../../modules/api_platform/application/openapi-generator";
import { PUBLIC_ROUTE_TABLE } from "../../modules/api_platform/application/public-route-table";
import {
  FX_RATE_PATTERN,
  ISO_DATE_PATTERN,
  MONEY_AMOUNT_PATTERN,
  PERCENTAGE_PATTERN,
  QUANTITY_PATTERN,
  UTC_TIMESTAMP_PATTERN,
} from "@erp/contracts";

/**
 * PHASE-055 (W-87 — T-07, dated 2026-12-05) · `openapi-parity.db.spec` —
 * THE GENERATED DOCUMENT + THE PARITY CONTRACT (acceptance #4's arms):
 *
 * - THE SERVED DOCUMENT: `/api/public/v1/openapi.json` is PRE-AUTH
 *   read-only (no key on the request — the discovery document is public;
 *   the routes it DESCRIBES still require one) and the served body is
 *   EXACTLY the generated document (the served ↔ generated agreement).
 * - THE PARITY GREEN ARM: the real document passes the parity contract
 *   (every public mirror table row ↔ exactly one path entry with the
 *   translated method, the `:param` → `{param}` path, and the permission
 *   VERBATIM in `x-required-permission`; both directions, no rogue
 *   entries).
 * - THE DRIFT-REFUSAL ARMS: mutated copies of the real document (a
 *   deleted operation · a rogue path entry · a mutated permission · a
 *   stripped security pair) each REFUSE the parity contract — any route
 *   or schema drift fails.
 * - THE PRECISION PATTERNS ARM: the wire registry's six transport
 *   precision patterns ride the component schemas VERBATIM (the
 *   document never invents a precision the transport does not carry).
 */

let httpBase: string;
let shutdown: (() => Promise<void>) | undefined;

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  const su = await superuserClient();
  await su.end();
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
});

/** A deep-mutated copy of the real document (the drift-refusal arms'
 * own fixture — never the real document itself). */
function copy(): OpenApiDocument {
  return JSON.parse(JSON.stringify(generateOpenApiDocument())) as OpenApiDocument;
}

describe("the generated OpenAPI document + the parity contract (T-07 — acceptance #4's arms)", () => {
  it("the served document: pre-auth read-only, the body exactly the generated document", async () => {
    // NO key on the request — the discovery document is public by design.
    const response = await fetch(`${httpBase}${OPENAPI_PUBLIC_PATH}`);
    expect(String(response.status)).toBe("200");
    expect(response.headers.get("content-type")).toContain("application/json");
    const served = (await response.json()) as OpenApiDocument;
    expect(served.openapi).toBe("3.1.0");
    // THE SERVED ↔ GENERATED AGREEMENT (the tooling consumer and the
    // parity source are the same document, byte-structural).
    expect(served).toEqual(generateOpenApiDocument());
    // The discovery route itself never rides the described surface (the
    // document describes the KEY-guarded plane, never its own pre-auth
    // face).
    expect(served.paths["/openapi.json"]).toBeUndefined();
  });

  it("the parity green arm: the real document passes — every table row one entry, both directions, verbatim permissions", () => {
    const document = generateOpenApiDocument();
    expect(() => assertOpenApiParity(document)).not.toThrow();
    // The coverage arithmetic: the document's operation count is EXACTLY
    // the public mirror table's row count (one row ⇔ one operation).
    let entries = 0;
    for (const methods of Object.values(document.paths)) {
      entries += Object.keys(methods).length;
    }
    expect(entries).toBe(PUBLIC_ROUTE_TABLE.length);
    // The excluded namespaces never ride the described surface.
    for (const [path, methods] of Object.entries(document.paths)) {
      expect(path).not.toContain("platform/api-keys");
      expect(Object.keys(methods).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("the drift-refusal arms: a deleted operation · a rogue entry · a mutated permission · a stripped security pair each refuse", () => {
    // (1) A DELETED operation — the table's row lost its entry.
    const deleted = copy();
    const firstPath = Object.keys(deleted.paths)[0]!;
    const firstMethod = Object.keys(deleted.paths[firstPath]!)[0]!;
    delete deleted.paths[firstPath]![firstMethod];
    expect(() => assertOpenApiParity(deleted)).toThrow(/operations where the public mirror table/);

    // (2) A ROGUE entry — a path the table does not carry.
    const rogue = copy();
    rogue.paths["/not/a/real/route"] = {
      get: rogue.paths[firstPath]![firstMethod as keyof (typeof rogue.paths)[string]]!,
    };
    expect(() => assertOpenApiParity(rogue)).toThrow(/the public mirror table does not/);

    // (3) A MUTATED permission — the entry rides the wrong matrix twin.
    const mutated = copy();
    const operation = mutated.paths[firstPath]![firstMethod as keyof (typeof mutated.paths)[string]]!;
    (operation as { "x-required-permission": string })["x-required-permission"] =
      "not.a.real.permission";
    expect(() => assertOpenApiParity(mutated)).toThrow(/x-required-permission/);

    // (4) A STRIPPED security pair — the operation lost its presentation forms.
    const stripped = copy();
    const bare = stripped.paths[firstPath]![firstMethod as keyof (typeof stripped.paths)[string]]!;
    (bare as { security: readonly unknown[] }).security = [{ bearerAuth: [] }];
    expect(() => assertOpenApiParity(stripped)).toThrow(/presentation forms/);
  });

  it("the precision patterns arm: the wire registry's six transport patterns ride the component schemas verbatim", () => {
    const schemas = generateOpenApiDocument().components.schemas;
    expect(schemas.MoneyAmount).toMatchObject({ type: "string", pattern: MONEY_AMOUNT_PATTERN.source });
    expect(schemas.Quantity).toMatchObject({ type: "string", pattern: QUANTITY_PATTERN.source });
    expect(schemas.FxRate).toMatchObject({ type: "string", pattern: FX_RATE_PATTERN.source });
    expect(schemas.Percentage).toMatchObject({ type: "string", pattern: PERCENTAGE_PATTERN.source });
    expect(schemas.IsoDate).toMatchObject({ type: "string", pattern: ISO_DATE_PATTERN.source });
    expect(schemas.UtcTimestamp).toMatchObject({ type: "string", pattern: UTC_TIMESTAMP_PATTERN.source });
    // The error model component: the standing envelope's required pair.
    expect(schemas.ErrorEnvelope).toMatchObject({ type: "object", required: ["error"] });
  });
});
