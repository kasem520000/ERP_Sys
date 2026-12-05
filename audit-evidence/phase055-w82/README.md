# PHASE-055 — W-82 THE FOUNDATION — the wave's evidence envelope

**Delivered 2026-12-05** (T-01 + T-02, the foundation wave; the standing order
honored — this step pushed at its own completion, on the W-0 plan head `254a82d`).

§0a first: the remote verified — `main @ 254a82d` = the W-0 plan head; the NINE
tag anchors intact (`phase/046`…`phase/053` as ever + `phase/054` = `b889627`);
the working tree clean at HEAD.

## THE THREE MIGRATIONS (the plan §2 D-01's honest count — the doc §4's two + the grants block its own slot per the 0152 precedent)

| Slot | The delivery |
|---|---|
| `0156_api_keys` | `api_keys` (INV-040's register: the SHA-256 `key_hash` the ONLY stored credential form — GLOBALLY unique, one presented key resolves to exactly one row; the `key_prefix` a non-secret display fragment; the scopes text[] with the shape floor — the matrix membership validated at the service; the plan-tiered rate limit; the rotation pair law) + `api_ip_allowlists` (the exact-match law — CIDR deliberately NOT shipped; the cluster's only DELETE-bearing table) + `api_usage_counters` (the sliding-window ledger — the minute/hour pair) |
| `0157_webhooks` | `webhook_endpoints` (the OUTBOUND subscription register: the https floor + the event types + the SEALED signing secret — the AES-256-GCM envelope's ciphertext+iv+tag triple, never a plain secret) + `webhook_deliveries` (the append-only delivery ledger: the per-endpoint monotonic `seq` — the CDC cursor replay's own floor, NO sixth table by design) |
| `0158_api_platform_grants` | **THE DATA-ONLY GRANTS BLOCK**: the SEVEN `platform.api.*` keys (the drift 394 → 401 — the naming disclosure: the `platform.` prefix is the API-platform MODULE namespace, never the platform-staff plane of matrix §3.10) + the FOUR feature flags (`platform.api.public` on the ENTERPRISE row only per the doc §4's own explicit sentence; the other three on business+enterprise; STARTER none; the three-segment shape disclosed — the DB CHECK admits it, the closed catalog carries the registration, no manifest surface ever sees them) |

## THE MIRRORS (every one in the same increment)

- `_journal.json` +3 (idx 155–157) · `migrations.ts` +3 tags with the dated
  comments · `migrations.spec.ts` (the dated ledger note + the last-tag
  assertion `0158_api_platform_grants`)
- **The Drizzle mirror**: the FIVE tables in `apps/api/src/db/schema.ts`
- **`ENTITY_CATALOG.md`**: +5 rows (the count **400 → 405 EXACT**, verified by
  check-rls both chain runs) + the new `platform` section + the dated header
  note
- **The A-suite registry** (`tables.registry.ts`): +5 registrations (the
  generated A1–A10 family covers every new table; `api_ip_allowlists` the
  deleteGranted member)
- **The closed catalog** (`feature-catalog.ts`): the FOUR flags registered IN
  THE SAME INCREMENT as the 0158 plan grants (the W-73 honest-catch lesson —
  the closure-safe honest edges: keys the base, public + bi_feeds ride the
  key-authenticated plane, webhooks the session-plane engine)
- **The matrix** (`AUTHORIZATION_MATRIX.md` §3.31): the seven rows + the
  guarded-routes note + the dated ROUTE_PERMISSIONS-stays-1,383 note
- **The drift CLI's own seed list** (`permissions-drift.ts`): the 0158 path —
  and **the spec's SEED_PATHS copy too** (the honest catch below)

## THE WAVE'S BATTERY (every log this envelope, this session's own runs)

| Check | The result | The log |
|---|---|---|
| permissions drift | **401 = 401** (394 → 401, zero-drift from the first increment, both sides together) | `permissions-drift.log` |
| docs:validate | **34/34** | `docs-validate.log` |
| id-ledger | **0 errors** (implemented G 72 · INV 39 · BR 108; the reservations standing) | `id-ledger.log` |
| THE 158-CHAIN FROM ZERO | **TWICE** (CHAIN_158_APPLIED — schema_version=158 · journal=158 → [check-rls] OK — **405 catalog tables**, BOTH runs) | `chain-from-zero-1.log` + `chain-from-zero-2.log` |
| THE A-SUITE (the generated A1–A10 family over the 5 new registrations) | **12/12 GREEN** (the whole chain 158 applied from zero by the suite's own boot; the first run targeted the wrong file — sandbox-isolation 7/7, also green, disclosed) | `isolation-a-suite.log` |
| identity-flows | **21/21 GREEN** (the count 394 → 401 with the dated note; the viewer whitelist untouched — the W-66 drift class avoided by design) | `identity-flows.log` |
| typecheck | **8/8 clean — the forced re-run** (no cache) | `typecheck.log` |
| lint | **8/8 clean — the forced re-run** | `lint.log` |
| THE API UNIT BATTERY | **99 files · 1,250 tests standing GREEN** (after the honest catch below) | `unit-api.log` |
| ROUTE_PERMISSIONS | **1,383 + SESSION_ROUTES 31 — UNCHANGED** (the tsx recount; keys-seed-first — the routes land with the service waves) | (the recount, this session) |

## THE TWO HONEST CATCHES (both fixed in the same increment)

1. **THE PG CHECK-SUBQUERY LAW**: the first chain-from-zero run FAILED —
   `ERROR: cannot use subquery in check constraint` (the two array-shape
   floors `ck_api_keys_scope_shape` + `ck_webhook_endpoints_event_shape`
   were written as `NOT EXISTS (SELECT … FROM unnest(…))` — PostgreSQL
   CHECK constraints admit NO subqueries). Fixed before the first green run:
   both floors re-expressed as `array_to_string(…, ',', '') ~ '^[a-z0-9_.]+(,…)*$'`
   (the joined-text character-class floor, no empty elements) — the full
   dotted-shape + membership enforcement stays at the service layer, exactly
   as the migration comments record. The failed run's log was overwritten by
   the green re-run (disclosed here verbatim: the error quote above is the
   session's own catch record).
2. **THE SPEC'S SEED_PATHS COPY — THE THIRD FACE OF THE 0086/W-67 LESSON**:
   the drift CLI's list was extended (the second face) but the SPEC's own
   `SEED_PATHS` copy lagged — the api unit battery caught it honestly
   (permissions-drift.spec 1 failed / 1,250: the seven keys missing from the
   spec's seed side). Fixed in the same increment (`0158_api_platform_grants.sql`
   appended to the spec's list with the dated note); the battery re-run
   **99 · 1,250 GREEN**.

## THE CONSTANTS (the wave's close)

the chain 155 → 158 · the catalog 400 → 405 · the RLS registry 396 → 401 ·
the drift 394 → 401 (the +7 keys, zero-drift from the first increment) · the
flags +4 (public on enterprise only) · ROUTE_PERMISSIONS 1,383 unchanged.
NEXT: W-83 — the key lifecycle (T-03: the show-once raw + the SHA-256 at rest
+ the rotation pair + the revocation + the last_used throttle + INV-040's first
proof arms). NOT production approval — تسليم لا قبول.
