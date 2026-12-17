import { z } from "zod";

/**
 * PHASE-002 environment contract: parsed once, typed everywhere, fail-fast on
 * invalid values (never silently coerced). `.env.example` documents every key;
 * production values arrive via the environment, never from the repo.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  /** 0 = API process (HTTP + jobs client); 1 = worker process (jobs only). */
  WORKER_MODE: z.coerce.number().int().min(0).max(1).default(0),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  /** App-role connection (non-owner; RLS applies — ADR-0005 §2). */
  DATABASE_URL: z.string().optional(),
  /** Bootstrap/migration-role connection; never used by the app at runtime. */
  MIGRATE_DATABASE_URL: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_BUCKET: z.string().default("erp-files"),
  /** Signed-URL lifetime (OBSERVABILITY §security; dev default 15 min). */
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().max(3600).default(900),
  /** Upload size ceiling enforced at issuance (files module §2.7). */
  MAX_UPLOAD_BYTES: z.coerce.number()
    .int()
    .positive()
    .max(2_147_483_647)
    .default(25 * 1024 * 1024),
  /** OpenTelemetry no-op wiring (PHASE-002 §2.10; export off by default). */
  OTEL_ENABLED: z.coerce.number().int().min(0).max(1).default(0),
  /**
   * PHASE-059 (W-166 — T-14, D-16): the OTLP exporter completion (traces +
   * metrics). OTEL_EXPORTER_OTLP_ENDPOINT is the collector base URL
   * (e.g. `http://collector:4318` — the exporter appends `/v1/traces` and
   * `/v1/metrics`; a full `…/v1/traces` URL is respected verbatim for the
   * trace leg only — set the base for both legs). Unset while
   * OTEL_ENABLED=1 → the honest degraded posture: no export, a logged
   * warning, the boot never fails (MONITORING §7).
   */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  /** OTLP headers, the standard `k=v,k2=v2` list format (the auth bearer). */
  OTEL_EXPORTER_OTLP_HEADERS: z.string().optional(),
  /** Trace sampler: `always_on` (default) or `traceidratio` + ARG ratio. */
  OTEL_TRACES_SAMPLER: z.enum(["always_on", "traceidratio"]).default("always_on"),
  /** The traceidratio sampling ratio (0..1); ignored by always_on. */
  OTEL_TRACES_SAMPLER_ARG: z.coerce.number().min(0).max(1).optional(),
  /** The periodic metric reader's export interval (min 1 s; default 60 s). */
  OTEL_METRIC_EXPORT_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .default(60_000),
  /** The OTLP export request timeout (per leg; default 10 s). */
  OTEL_EXPORTER_OTLP_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  /** Service name override; default `erp-api` / `erp-worker` by WORKER_MODE
   * (the ONE-image law — the two planes stay distinguishable in the sink). */
  OTEL_SERVICE_NAME: z.string().min(1).optional(),
  /** `deployment.environment.name` resource attribute (staging/production). */
  OTEL_DEPLOYMENT_ENVIRONMENT: z.string().min(1).optional(),
  /** TOTP-secret envelope key (PHASE-003; ADR-0015 §4). Dev/test derive a
   * local key when unset; production fails closed (SECRETS_MANAGEMENT). */
  IDENTITY_SECRET_KEY: z.string().optional(),
  IDENTITY_SECRET_KEY_ID: z.string().max(8).optional(),
  /**
   * PHASE-024 T6 (S-03 dual-accept window, SECRETS_MANAGEMENT §3): the
   * PREVIOUS identity envelope key + its key id, held for the rotation
   * window only. `sealSecret` always seals with the CURRENT key;
   * `openSecret` accepts envelopes sealed under the previous key while
   * this is set (sealed-in-flight secrets stay readable through the
   * window), then fails closed once it is removed. Unset outside a
   * rotation; production removes it after the window closes (runbook:
   * docs/operations/SECRETS_ROTATION_RUNBOOK.md §2).
   */
  IDENTITY_SECRET_KEY_PREVIOUS: z.string().optional(),
  IDENTITY_SECRET_KEY_ID_PREVIOUS: z.string().max(8).optional(),
  /** SMTP transport (PHASE-003 notifications adapter; mailpit in dev).
   * Unset host → emails disabled with a warning (documented dev shape). */
  SMTP_HOST: z.string().optional(),
  /**
   * PHASE-041 (IN-17/IN-18): the calendar OAuth app credentials (Google/
   * Outlook) — optional; unset → the STUB calendar providers (zero
   * external calls; the flows complete against deterministic shapes).
   */
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  OUTLOOK_OAUTH_CLIENT_ID: z.string().optional(),
  OUTLOOK_OAUTH_CLIENT_SECRET: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default("no-reply@erp.local"),
  /**
   * PHASE-022 DR-P22-07 (integrations §3.5): FCM v1 push credentials — a
   * Google service-account JSON (project_id + client_email + private_key;
   * the firebase.messaging OAuth2 scope is derived from it). Unset → the
   * channel is disabled with an init log line (the DisabledSmtpTransport
   * pattern); set-but-unparseable fails fast at module init (never silently
   * coerced — the env contract's own rule).
   */
  FCM_CREDENTIALS: z.string().optional(),
  /** Public origin of the web/BFF surface (links inside emails). */
  WEB_BASE_URL: z.string().default("http://localhost:3000"),
  /**
   * PHASE-062 (W-220 — T-12, D-11; TB-05/UX-07): the BROWSER-REACHABLE
   * WebSocket origin of the realtime channel (e.g.
   * `wss://erp.example.com/realtime`). Unset ("") → the ticket endpoint
   * answers url: null and the web client stays on the HONEST POLLING
   * FALLBACK (the phase doc's own restrictive-proxy law: the app stays
   * functional; the WS gateway still serves the desktop/server clients
   * presenting X-Session-Token on the API's own origin). The value must
   * carry the full ws(s)://…/realtime URL — never a bare host.
   */
  REALTIME_PUBLIC_URL: z.string().default(""),
  /**
   * PHASE-062 (W-224 — T-18; R-13): the MAP TILE PROVIDER's
   * configuration (the PROVIDER-PORT discipline — the 041 provider
   * plane's own law: NO hard-coded third-party dependency). The URL
   * is a tile template carrying {z}/{x}/{y} (the slippy-map
   * convention every tile provider speaks). Unset ("") → the maps
   * config endpoint answers tileUrl: null and the web map surface
   * DEGRADES TO THE LIST VIEW HONESTLY (the offline-safe fallback —
   * never a fabricated external call, the phase doc's own letter).
   */
  MAP_TILE_URL: z.string().default(""),
  /** The tile provider's attribution line (rendered with the map —
   * the provider's own license requirement; empty when unset). */
  MAP_TILE_ATTRIBUTION: z.string().default(""),
  /** The tile provider's zoom ceiling (the Web-Mercator lattice's
   * own floor; 18 when unset). */
  MAP_TILE_MAX_ZOOM: z.coerce.number().int().min(1).max(21).default(18),
  /**
   * PHASE-014 billing webhook HMAC secret (provider adapter signature
   * scheme). Unset in dev/test → a documented LOCAL-ONLY default is derived
   * (same envelope as IDENTITY_SECRET_KEY); production sets it out-of-band.
   */
  BILLING_WEBHOOK_SECRET: z.string().optional(),
  /**
   * PHASE-024 T6 (S-11 dual-secret window, SECRETS_MANAGEMENT §3): the
   * PREVIOUS billing-webhook signing secret, held for the provider-
   * coordinated rotation window only. Verification tries the CURRENT
   * secret first, then this one (zero-downtime rotation: deliveries
   * signed with either secret pass); once removed, only the current
   * secret verifies. Unset outside a rotation.
   */
  WEBHOOK_SIGNING_SECRET_PREVIOUS: z.string().optional(),
  /**
   * PHASE-023 e-invoicing sealed-artifact key (submission payloads +
   * authority responses at rest, E_INVOICING §6): AES-256-GCM envelope,
   * 32 bytes base64. Falls back to IDENTITY_SECRET_KEY (one platform key
   * envelope is acceptable — the artifact class is tenant-scoped the same
   * way); unset in dev/test → derived local key; production fails closed.
   */
  EINVOICING_SECRET_KEY: z.string().optional(),
  EINVOICING_SECRET_KEY_ID: z.string().max(8).optional(),
  // PHASE-055 (W-88 — T-08, D-12): the webhook signing secrets' own seal
  // key (the AES-256-GCM envelope — the sealed-credential pattern; the
  // identity fallback holds when unset, the einvoicing precedent).
  WEBHOOK_SECRET_KEY: z.string().optional(),
  WEBHOOK_SECRET_KEY_ID: z.string().max(8).optional(),
  // PHASE-056 (W-99 — T-04, DR-002 RESOLVED): the payments provider
  // adapters' configuration — the production candidate (Moyasar: the
  // documented default base) + the sandboxed candidates (Tap: the
  // documented default base, the sk_test key IS the sandbox) + the
  // configured-base pair (HyperPay/PayTabs: NO guessed default — the
  // placeholder-port law, the exact wire validation rides the DR-002
  // pre-production checklist item 1 with the owner's account
  // credentials). The secrets ride the env baseline (never a plain
  // column, never a log).
  PAYMENTS_MOYASAR_BASE_URL: z.string().default("https://api.moyasar.com"),
  PAYMENTS_MOYASAR_SECRET_KEY: z.string().optional(),
  PAYMENTS_TAP_BASE_URL: z.string().default("https://api.tap.company"),
  PAYMENTS_TAP_SECRET_KEY: z.string().optional(),
  PAYMENTS_HYPERPAY_BASE_URL: z.string().default(""),
  PAYMENTS_HYPERPAY_SECRET_KEY: z.string().optional(),
  PAYMENTS_PAYTABS_BASE_URL: z.string().default(""),
  PAYMENTS_PAYTABS_SECRET_KEY: z.string().optional(),
  /**
   * PHASE-056 (W-100 — T-05, D-09): the payment-links public surface's own
   * origin — the token-bearing payer redirect (GET /api/v1/pay/pl/:token)
   * and the provider callback URLs are built on it (the platform's own
   * public base, never a fabricated provider endpoint; the live
   * deployment's host configuration rides the DR-002 pre-production
   * checklist). The local default is the API's own dev port (the
   * WEB_BASE_URL convention's API twin).
   */
  PAYMENTS_LINKS_BASE_URL: z.string().default("http://localhost:3001"),
  /**
   * PHASE-056 (W-101 — T-06, D-07): the inbound provider webhook's signing
   * secrets — the platform's own documented HMAC scheme (the PHASE-014
   * billing-webhook precedent verbatim: t={unix},v1=HMAC-SHA256 over
   * "{t}.{rawBody}"; the timestamp tolerance window; the dual-secret
   * rotation window). The live providers' callback-auth configuration
   * (registering this secret in each provider's dashboard) rides the
   * DR-002 pre-production checklist — never a fabricated provider
   * convention. Unset in dev/test → the documented LOCAL-ONLY default (the
   * BILLING_WEBHOOK_SECRET envelope).
   */
  PAYMENTS_WEBHOOK_SECRET: z.string().optional(),
  /**
   * The rotation window's PREVIOUS secret (the PHASE-024 S-11 dual-secret
   * class — deliveries signed with either the current or the previous
   * secret pass while the provider-coordinated rotation lands).
   */
  PAYMENTS_WEBHOOK_SECRET_PREVIOUS: z.string().optional(),
  /**
   * PHASE-059 (W-163 — T-11, D-11): the public support portal's own
   * ANTI-BOT CHALLENGE key — the in-house signed-timestamp scheme
   * (HMAC-SHA256 over "{unix}.{purpose}", the webhook convention's own
   * class; NO third-party captcha JS on the public plane — a hosted-
   * captcha upgrade stays a config decision, disclosed). Unset in
   * dev/test → the documented LOCAL-ONLY default (the envelope law).
   */
  SUPPORT_CHALLENGE_SECRET: z.string().optional(),
  /** The challenge's rotation window PREVIOUS secret (the S-11 class). */
  SUPPORT_CHALLENGE_SECRET_PREVIOUS: z.string().optional(),
  /**
   * PHASE-060 (W-186 — T-13, D-14): the customer portal's session-plane
   * HMAC key — the scoped-token plane's own seal (the support-challenge
   * convention's own class, adapted to the session purpose: the portal
   * session token is "v1.{accountId}.{unix}.{hmac}" — stateless, 12h, the
   * resolved (tenant, partner, contact) NEVER re-derivable from the token
   * alone; the login's definer probe is the only resolver). Unset in
   * dev/test → the documented LOCAL-ONLY default (the envelope law). The
   * dual-secret rotation window (the S-11 class) keeps revocations
   * orderly: a rotated key accepts the previous secret's unexpired
   * sessions until their own 12h window lapses.
   */
  PORTAL_SESSION_SECRET: z.string().optional(),
  /** The portal session's rotation window PREVIOUS secret (the S-11 class). */
  PORTAL_SESSION_SECRET_PREVIOUS: z.string().optional(),
  /**
   * PHASE-065 (W-271 — T-04, D-09): the PARTNER portal's session-plane
   * HMAC key — the customer-portal seal's own class, mirrored onto the
   * reseller plane with ITS OWN domain ("partner-session:{partnerId}:
   * {unix}" — a partner token never verifies as a portal token and
   * vice versa, the cross-plane contamination structurally impossible).
   * Unset in dev/test → the documented LOCAL-ONLY default (the envelope
   * law). The dual-secret rotation window keeps revocations orderly.
   */
  PARTNER_SESSION_SECRET: z.string().optional(),
  /** The partner session's rotation window PREVIOUS secret (the S-11 class). */
  PARTNER_SESSION_SECRET_PREVIOUS: z.string().optional(),
  /**
   * PHASE-056 (W-104 — T-09, D-10): the commerce OAuth tokens' own seal key
   * (the AES-256-GCM sealed-token envelope — the webhook-secret pattern's
   * own law; the identity fallback holds when unset, the einvoicing/
   * webhook precedents). The Salla/Zid/Shopify/WooCommerce platform tokens
   * live at rest ONLY as the sealed triples.
   */
  INTEGRATION_SECRET_KEY: z.string().optional(),
  INTEGRATION_SECRET_KEY_ID: z.string().max(8).optional(),
  /**
   * PHASE-056 (W-104 — T-09, D-10): the commerce platform adapters'
   * configuration — the OAuth app credentials (per platform) + the
   * documented default bases (Salla: accounts.salla.sa + api.salla.dev —
   * both PROBE-VERIFIED; Zid: the docs-shell-disclosed api.zid.sa — the
   * exact wire paths ride the DR-002-class pre-production checklist, the
   * placeholder-port law; Shopify: the shop's own domain carries the
   * exchange, only the API version is env-typed). The client credentials
   * ride the env baseline (never a plain column, never a log) — an
   * adapter whose credentials are unset is NOT registered (the typed
   * connect refusal discloses the env gap).
   */
  INTEGRATION_SALLA_OAUTH_BASE_URL: z.string().default("https://accounts.salla.sa"),
  INTEGRATION_SALLA_API_BASE_URL: z.string().default("https://api.salla.dev"),
  INTEGRATION_SALLA_CLIENT_ID: z.string().optional(),
  INTEGRATION_SALLA_CLIENT_SECRET: z.string().optional(),
  INTEGRATION_ZID_OAUTH_BASE_URL: z.string().default("https://oauth.zid.sa"),
  INTEGRATION_ZID_API_BASE_URL: z.string().default("https://api.zid.sa"),
  INTEGRATION_ZID_CLIENT_ID: z.string().optional(),
  INTEGRATION_ZID_CLIENT_SECRET: z.string().optional(),
  INTEGRATION_SHOPIFY_API_VERSION: z.string().default("2025-01"),
  INTEGRATION_SHOPIFY_CLIENT_ID: z.string().optional(),
  INTEGRATION_SHOPIFY_CLIENT_SECRET: z.string().optional(),
  /**
   * PHASE-056 (W-108 — T-13, D-12): the DHL carrier adapter — the documented
   * Express REST surface (the production base PROBE-VERIFIED responding; the
   * mock sandbox the documented test base). An adapter whose key is unset is
   * NOT registered (the typed quote refusal discloses the env gap).
   */
  INTEGRATION_DHL_API_BASE_URL: z.string().default("https://api.dhl.com"),
  INTEGRATION_DHL_API_KEY: z.string().optional(),
  /**
   * PHASE-059 (W-158 — T-06, D-06; ADR-0021 §2): the OPTIONAL Redis cache
   * driver's connection — set → the two canon hot paths (the session-claims
   * read + the report snapshot read) ride the ioredis driver (lazyConnect +
   * the degraded-mode breaker: redis down NEVER means API down); unset → the
   * in-process TTL-Map fallback (ADR-0008's original posture: no cache
   * infrastructure required to run). The queue NEVER moves off PostgreSQL
   * (pg-boss stays the queue of record — the cache never fronts it).
   */
  REDIS_URL: z.string().optional(),
  /**
   * PHASE-059 (W-158 — T-06, D-06; ADR-0021 §2): THE KILL SWITCH — 1 =
   * the WHOLE cache bypassed (every consumer reads through every time:
   * get always undefined, writes no-ops). The emergency lever for an
   * incident response; parity tests prove behavior identical on/off.
   */
  CACHE_KILL_SWITCH: z.coerce.number().int().min(0).max(1).default(0),
  /**
   * PHASE-059 (W-160 — T-08, D-08; ADR-0021 §2): the secrets
   * adapter's own configuration — the four keys resolve the
   * `secretref://` drivers (the boot-time reference walk,
   * infra/secrets/secrets.ts). THE CIRCULARITY LAW: these four keys
   * must NEVER themselves be `secretref://` references (the
   * resolver's own config rides plain env — the typed refusal is
   * SecretsCircularConfigError at boot). A plain value NEVER changes
   * behavior (the compatibility floor — only a `secretref://` value
   * triggers resolution, in STRING-typed keys only).
   */
  /** The file driver's sealed local vault file (the dev/test harness); unset → the file driver is not registered. */
  SECRETS_VAULT_FILE: z.string().optional(),
  /** The vault driver's KV v2 address + token (fetch + token, no vendor SDK); ONE without the other fails the boot. */
  VAULT_ADDR: z.string().optional(),
  VAULT_TOKEN: z.string().optional(),
  /** The awssm driver's optional region override (the SDK's standard chain otherwise). */
  AWS_SM_REGION: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export type EnvSource = Record<string, string | undefined>;

/** Parse a given source (split from the singleton for testability). */
export function parseEnv(source: EnvSource): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}

/** The parsed process environment (mutable container, refreshed via reloadEnv). */
export const env: Env = parseEnv(process.env);

/**
 * Re-parse the live `process.env` into the shared `env` object. Needed by
 * test bootstraps that set connection strings AFTER module import (vitest
 * imports specs before beforeAll) and by any process that inherits a
 * polluted ambient environment.
 *
 * PHASE-024 T6 fix: the container is RESET before the fresh values are
 * assigned — zod drops absent optional keys from the parse result, so a
 * plain `Object.assign` would leave STALE values behind when a variable
 * is deleted from the environment (exactly what a rotation drill does
 * when it removes the previous key at window close). A refresh now truly
 * mirrors `process.env`: removed keys read as `undefined` again.
 */
export function reloadEnv(): void {
  const fresh = parseEnv(process.env);
  for (const key of Object.keys(env) as (keyof Env)[]) {
    delete env[key];
  }
  Object.assign(env, fresh);
}
