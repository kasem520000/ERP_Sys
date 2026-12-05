import {
  FX_RATE_PATTERN,
  ISO_DATE_PATTERN,
  MONEY_AMOUNT_PATTERN,
  PERCENTAGE_PATTERN,
  QUANTITY_PATTERN,
  UTC_TIMESTAMP_PATTERN,
} from "@erp/contracts";

import { PUBLIC_ROUTE_TABLE } from "./public-route-table";

/**
 * PHASE-055 (W-87 — T-07, D-11, dated 2026-12-05): THE OPENAPI 3.1
 * GENERATOR — the public API's machine-readable contract document,
 * **GENERATED from the same registry walk as the public mirror table**
 * (D-09's `PUBLIC_ROUTE_TABLE` — itself derived from `ROUTE_PERMISSIONS`),
 * never hand-written: the spec-generated-never-hand-authored law
 * (OPENAPI_STRATEGY).
 *
 * THE DERIVATION (deterministic, documented — the parity contract's own
 * source):
 * - EVERY `PUBLIC_ROUTE_TABLE` row becomes exactly ONE path entry: the
 *   `publicPath` with the `/api/public/v1` server prefix stripped, the
 *   `:param` segments translated to OpenAPI `{param}` — the same
 *   method, and the row's permission carried VERBATIM in the
 *   `x-required-permission` extension (the matrix twin the key's scope
 *   set must hold — the scope enforcement floor's own machine face).
 * - THE SECURITY DECLARATION: both presentation forms (the Bearer header
 *   and the X-API-Key header — D-08's pair) on every operation.
 * - THE WIRE PRECISION PATTERNS (the transport precision registry —
 *   `packages/contracts/src/wire.ts`, ADR-0009: money/quantities/rates
 *   travel as JSON strings, never numbers): carried VERBATIM as the
 *   shared component schemas' `pattern`s — the document never invents a
 *   precision the transport does not carry.
 * - THE ERROR MODEL COMPONENT: the standing `{ error: { code, message,
 *   details, traceId, retryable } }` envelope — the same shape the
 *   ERROR_MODEL filter emits, referenced by every operation's typed
 *   refusal responses (401/403/404/429 — the public plane's own family).
 *
 * THE PARITY CONTRACT (`assertOpenApiParity` — the drift breaker): the
 * spec's paths ↔ the public mirror table ↔ the ROUTE_PERMISSIONS
 * derivation — ANY route or permission drift throws (the served
 * document and the enforcement table can never diverge; the spec's
 * drift-refusal arms prove it on mutated copies).
 */

/** The document's own route (the pre-auth read-only serving face, D-11). */
export const OPENAPI_PUBLIC_PATH = "/api/public/v1/openapi.json";

/** The server prefix every public twin rides (D-09's path pair law). */
const PUBLIC_SERVER_PREFIX = "/api/public/v1";

/** The `:param` → `{param}` translation (OpenAPI path parameters). */
function toOpenApiPath(publicPath: string): string {
  return publicPath
    .slice(PUBLIC_SERVER_PREFIX.length)
    .replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

/** The namespace tag (the permission's first segment — the matrix's own
 * grouping, the same taxonomy the ⌘K palette rides). */
function namespaceOf(permission: string): string {
  return permission.split(".")[0] ?? "erp";
}

interface OpenApiOperation {
  readonly tags: readonly string[];
  readonly summary: string;
  readonly "x-required-permission": string;
  readonly security: readonly Record<string, readonly string[]>[];
  readonly responses: Record<string, { readonly description: string; readonly $ref?: string }>;
}

export interface OpenApiDocument {
  readonly openapi: string;
  readonly info: {
    readonly title: string;
    readonly version: string;
    readonly description: string;
  };
  readonly servers: readonly { readonly url: string; readonly description: string }[];
  readonly tags: readonly { readonly name: string; readonly description: string }[];
  readonly paths: Record<string, Record<string, OpenApiOperation>>;
  readonly components: {
    readonly securitySchemes: Record<string, Record<string, string>>;
    readonly schemas: Record<string, Record<string, unknown>>;
  };
}

/** THE GENERATED DOCUMENT — computed at module load, never stored (the
 * same derivation class as the public mirror table itself). */
export function generateOpenApiDocument(): OpenApiDocument {
  const paths: Record<string, Record<string, OpenApiOperation>> = {};
  const tagNames = new Set<string>();
  for (const rule of PUBLIC_ROUTE_TABLE) {
    const openApiPath = toOpenApiPath(rule.publicPath);
    const method = rule.method.toLowerCase();
    const tag = namespaceOf(rule.permission);
    tagNames.add(tag);
    const operation: OpenApiOperation = {
      tags: [tag],
      summary: `${method.toUpperCase()} ${rule.sessionPath} — requires the scope ${rule.permission}`,
      "x-required-permission": rule.permission,
      security: [{ bearerAuth: [] }, { apiKeyHeader: [] }],
      responses: {
        "200": { description: "the route's own response envelope (the same handler as the session plane)" },
        "401": { description: "API_KEY_REQUIRED / API_KEY_INVALID — the credential plane", $ref: "#/components/schemas/ErrorEnvelope" },
        "403": { description: "API_KEY_SCOPE_REQUIRED (the missing scope named) / API_KEY_IP_NOT_ALLOWED", $ref: "#/components/schemas/ErrorEnvelope" },
        "404": { description: "API_KEY_ROUTE_NOT_PUBLIC — the eligibility filter", $ref: "#/components/schemas/ErrorEnvelope" },
        "429": { description: "API_KEY_RATE_LIMITED — the sliding window (the Retry-After header carries the window reset)", $ref: "#/components/schemas/ErrorEnvelope" },
      },
    };
    const entry = (paths[openApiPath] ??= {});
    entry[method] = operation;
  }
  const tags = [...tagNames].sort().map((name) => ({
    name,
    description: `the ${name} plane — the permission matrix's own namespace`,
  }));
  return {
    openapi: "3.1.0",
    info: {
      title: "ERP Platform Public API",
      version: "1.0.0",
      description:
        "The tenant-facing public API — the versioned /api/public/v1 mirror of the session-plane routes, generated from the route registry (never hand-written). Every operation requires an API key (the Bearer or the X-API-Key presentation form) holding the operation's x-required-permission scope; the money/quantity/rate precision patterns ride the shared component schemas (ADR-0009: decimal strings, never numbers).",
    },
    servers: [
      {
        url: PUBLIC_SERVER_PREFIX,
        description: "the versioned public plane (the /api/public/v1 mirror — the v1 policy, API_VERSIONING)",
      },
    ],
    tags,
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "erp_live",
          description: "the API key in the Authorization: Bearer erp_live_… form",
        },
        apiKeyHeader: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key",
          description: "the API key in the X-API-Key header form",
        },
      },
      schemas: {
        // THE ERROR MODEL — the standing envelope (ERROR_MODEL §2), the
        // same shape the filter emits.
        ErrorEnvelope: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message", "traceId", "retryable"],
              properties: {
                code: { type: "string", description: "the stable error code — a contract" },
                message: { type: "string", description: "display-only, never parsed" },
                details: { type: "object", description: "the typed payload (e.g. the missing scope, the retryAfterSeconds)" },
                traceId: { type: "string" },
                retryable: { type: "boolean" },
              },
            },
          },
        },
        // THE WIRE PRECISION PATTERNS — carried VERBATIM from
        // packages/contracts/src/wire.ts (the transport's own registry).
        MoneyAmount: {
          type: "string",
          pattern: MONEY_AMOUNT_PATTERN.source,
          description: "monetary amounts: numeric(19,4) storage, max 4 dp — decimal strings, never numbers (ADR-0009)",
        },
        Quantity: {
          type: "string",
          pattern: QUANTITY_PATTERN.source,
          description: "quantities: numeric(19,6), max 6 dp",
        },
        FxRate: {
          type: "string",
          pattern: FX_RATE_PATTERN.source,
          description: "FX rates: numeric(19,8), max 8 dp",
        },
        Percentage: {
          type: "string",
          pattern: PERCENTAGE_PATTERN.source,
          description: "percentages: numeric(7,4), max 4 dp",
        },
        IsoDate: {
          type: "string",
          pattern: ISO_DATE_PATTERN.source,
          description: "business dates: ISO 8601 calendar date (YYYY-MM-DD)",
        },
        UtcTimestamp: {
          type: "string",
          pattern: UTC_TIMESTAMP_PATTERN.source,
          description: "timestamps: ISO 8601 UTC with offset/Z",
        },
      },
    },
  };
}

/**
 * THE PARITY CONTRACT — the drift breaker: the document's paths ↔ the
 * public mirror table, EVERY row and EVERY entry, both directions:
 *
 * - every table rule has exactly one path entry with the translated
 *   method, the `:param` → `{param}` path, and the permission VERBATIM
 *   in `x-required-permission`;
 * - every document entry maps back to exactly one table rule (no rogue
 *   paths, no rogue methods — the served surface IS the enforced
 *   surface);
 * - the security declaration rides every operation (both presentation
 *   forms).
 *
 * THROWS on any drift (the parity spec's mutated-copy arms prove each
 * refusal class; the served document and the enforcement table can
 * never diverge — the same derivation, asserted).
 */
export function assertOpenApiParity(document: OpenApiDocument): void {
  const byPathMethod = new Map<string, string>();
  for (const rule of PUBLIC_ROUTE_TABLE) {
    const openApiPath = toOpenApiPath(rule.publicPath);
    const method = rule.method.toLowerCase();
    const existing = byPathMethod.get(`${openApiPath} ${method}`);
    if (existing !== undefined) {
      throw new Error(
        `openapi parity: the public mirror table carries a duplicate ${method.toUpperCase()} ${openApiPath} (${existing} and ${rule.permission})`,
      );
    }
    byPathMethod.set(`${openApiPath} ${method}`, rule.permission);
  }

  let entries = 0;
  for (const [path, methods] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      entries += 1;
      const permission = byPathMethod.get(`${path} ${method}`);
      if (permission === undefined) {
        throw new Error(
          `openapi parity: the document carries a path the public mirror table does not — ${method.toUpperCase()} ${path}`,
        );
      }
      if (operation["x-required-permission"] !== permission) {
        throw new Error(
          `openapi parity: ${method.toUpperCase()} ${path} carries x-required-permission ${operation["x-required-permission"]} where the table's twin is ${permission}`,
        );
      }
      if (operation.security === undefined || operation.security.length < 2) {
        throw new Error(
          `openapi parity: ${method.toUpperCase()} ${path} misses the two presentation forms (the Bearer + the X-API-Key pair)`,
        );
      }
    }
  }
  if (entries !== byPathMethod.size) {
    throw new Error(
      `openapi parity: the document carries ${entries} operations where the public mirror table carries ${byPathMethod.size}`,
    );
  }
}
