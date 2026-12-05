# PHASE-055 — W-87 THE OPENAPI 3.1 GENERATION — the wave's evidence envelope

**Delivered 2026-12-05** (T-07; the standing order honored — this step
pushed at its own completion, on the W-86 public-surface head `c3146cf`).

§0a first: the remote verified — `main @ c3146cf` = the W-86 head (the
tag `phase/054` and the eight older tag anchors intact). THE HONEST
CATCH, disclosed: this session opened on a working tree that had LOST
2,684 tracked files (audit-evidence logs of phases 048–053, the early
migration files 0001–0011/0015/0016, the W-73–W-78 tax sources, 89 web
pages, 138 docs — a sandbox file-loss, never a code decision) and carried
318 stale versions of others; the §0a law executed exactly: EVERY file
restored verbatim from the remote head FIRST (the remote is the single
source of truth), the W-87 WIP alone preserved across the restore (the
three new files + the three modified — disclosed below), the tree
re-verified ZERO-DIFF against `origin/main` except exactly those six
paths, and the full standing battery re-run green at the restored head
BEFORE the wave's own arms were read. One environment note, also
disclosed: the sandbox had lost the Playwright chromium binary — the
standing unit battery's ZATCA QR-decode spec refused to boot until
`playwright install chromium` restored it (an environment restore, never
a code change; the battery then green 99·1,250).

## THE DELIVERY (T-07 — D-11, acceptance #4's arms)

- **THE GENERATOR** (`application/openapi-generator.ts` — the wave's
  new engine): the OpenAPI **3.1.0** document is GENERATED from the
  same registry walk as the enforcement table (D-09's
  `PUBLIC_ROUTE_TABLE`, itself derived from `ROUTE_PERMISSIONS`) —
  never hand-written, never stored on disk: computed at module load,
  the same derivation class as the public mirror table itself. Every
  table row becomes exactly ONE path entry: the `publicPath` with the
  `/api/public/v1` server prefix stripped, the `:param` segments
  translated to OpenAPI `{param}`, the same method, and the row's
  permission carried VERBATIM in the `x-required-permission` extension
  (the matrix twin the key's scope set must hold — the scope
  enforcement floor's own machine face). The namespace tags group by
  the permission's first segment (the matrix's own taxonomy). THE WIRE
  PRECISION PATTERNS ride the shared component schemas VERBATIM from
  `packages/contracts/src/wire.ts` (ADR-0009: money/quantities/rates
  travel as JSON decimal strings, never numbers — MoneyAmount
  numeric(19,4) · Quantity numeric(19,6) · FxRate numeric(19,8) ·
  Percentage numeric(7,4) · IsoDate · UtcTimestamp); the standing
  ERROR_MODEL envelope (`error: { code, message, details, traceId,
  retryable }`) rides as the `ErrorEnvelope` component referenced by
  every operation's typed refusals (401/403/404/429 — the public
  plane's own family). Both presentation forms (the Bearer header and
  the X-API-Key header — D-08's pair) are declared on EVERY operation.
- **THE SERVED DOCUMENT**
  (`presentation/public-openapi.controller.ts`):
  `/api/public/v1/openapi.json`, **PRE-AUTH read-only** (the discovery
  document is public by design — the routes it DESCRIBES still
  require a key; the document itself carries no tenant data). The
  public auth guard EXEMPTS this exact path BEFORE the key requirement
  and BEFORE the URL rewrite (the document's controller lives at its
  own public path — there is no `/api/v1/openapi.json` session twin);
  the controller declares no permission (the PermissionsGuard's
  session-only class); the ROUTE_REGISTRY's `PUBLIC_ROUTES` row
  declares the pre-auth surface EXPLICITLY (never an implicit
  exemption — the pre-auth surface is registry-declared, the same
  discipline as every pre-auth row: PUBLIC_ROUTES 15 → **16**). The
  document is served RAW (the machine-consumed artifact — Swagger UI /
  Postman / the iPaaS recipe flows import it at its own URL).
- **THE PARITY CONTRACT TEST**
  (`__db__/api_platform/openapi-parity.db.spec.ts` — the drift
  breaker, four arms):
  1. **THE SERVED DOCUMENT** — NO key on the request: 200 with the
     body EXACTLY the generated document (the served ↔ generated
     agreement, byte-structural); the discovery route itself never
     rides the described surface (`/openapi.json` absent from the
     paths — the document describes the KEY-guarded plane, never its
     own pre-auth face).
  2. **THE PARITY GREEN ARM** — the real document passes
     `assertOpenApiParity` (the table ↔ the document, both
     directions); the coverage arithmetic: the document's operation
     count is EXACTLY the public mirror table's row count
     (**1,321 = 1,321**, one row ⇔ one operation); the excluded
     namespaces never ride the described surface.
  3. **THE DRIFT-REFUSAL ARMS** — mutated copies of the real document
     each REFUSE the parity contract: a DELETED operation (the
     table's row lost its entry) · a ROGUE path entry (a path the
     table does not carry) · a MUTATED permission (the entry rides
     the wrong matrix twin) · a STRIPPED security pair (the operation
     lost its two presentation forms) — **any route or permission
     drift fails the build** (acceptance #4's own letter).
  4. **THE PRECISION PATTERNS ARM** — the wire registry's six
     transport precision patterns ride the component schemas VERBATIM
     + the error model's required pair.

## THE WAVE'S BATTERY (every log this envelope)

| Check | The result |
|---|---|
| THE FAMILY (`__db__/api_platform/`: lifecycle 6 + public-auth 7 + rate-limits 6 + **openapi-parity 4 — the new spec**) | **23/23 GREEN** |
| typecheck (api) | clean |
| lint (api) | clean |
| THE API UNIT BATTERY | **99 · 1,250 GREEN** |
| docs:validate | **34/34** |
| permissions drift | **401 = 401** |
| id-ledger | **0 errors — implemented G 72 · INV 39 · BR 108** |
| ROUTE_PERMISSIONS | **1,391 + SESSION_ROUTES 31 unchanged** (PUBLIC_ROUTES 15 → 16 — the openapi.json row) |
| the generated document (the derivation count, this session) | **OpenAPI 3.1.0 · 1,067 paths · 1,321 operations = PUBLIC_ROUTE_TABLE 1,321 rows · parity OK** |

## THE CONSTANTS (the wave's close)

the chain **161 unchanged** · the catalog **405** · the drift
**401 = 401** · ROUTE_PERMISSIONS **1,391** + SESSION_ROUTES 31 ·
PUBLIC_ROUTES **16** · the api unit **1,250 standing**. NEXT: W-88 —
the webhook engine (the 052 bus consumer over the eight workflow
topics + the CDC emitters at the write seams + the subscription
matching + the HMAC-SHA256 signing + the delivery worker with the
backoff ladder, the attempt cap EIGHT, the auto-disable + the
deliveries ledger + the session-plane webhook-management routes).
NOT production approval — تسليم لا قبول.
