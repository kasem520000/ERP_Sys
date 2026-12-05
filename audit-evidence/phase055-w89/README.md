# PHASE-055 — W-89 THE CDC CHANGE STREAMS — the wave's evidence envelope

**Delivered 2026-12-05** (T-09; the standing order honored — this step
pushed at its own completion, on the W-88 webhook-engine head `e08f717`).

§0a first: the remote verified — `main @ e08f717` = the W-88 head (local =
remote 0/0 beyond the wave's own WIP; the NINE tag anchors intact).

## THE DELIVERY (T-09 — D-13, acceptance #8's arms)

- **THE CURSOR REPLAY ENDPOINT** (`presentation/streams.controller.ts`
  — the session twin `GET /api/v1/streams/:entity`; the public twin
  `/api/public/v1/streams/:entity` rides the SAME handler through the
  public auth guard): the delivery ledger's own read — 0157's designed
  replay source («the cursor reads ride THIS ledger — no sixth table»).
  The read: an ENDPOINT's own per-entity sequence — `?endpoint=<uuid>`
  (the subscriber's own endpoint, the replay source must be named — a
  typed STREAM_ENDPOINT_REQUIRED refusal, never an implicit
  cross-endpoint merge) + `?cursor=N` (the last-seen per-endpoint seq,
  default 0 — from the start) + `?limit=K` (1..200, default 50); the
  events after the cursor in seq order, the nextCursor riding every
  response, hasMore paging the walk.
- **THE NO-GAPS/NO-DUPLICATES PROOF (acceptance #8's arm, on the seeded
  fixture sequence)**: the 60-event contiguous fixture replays through
  the cursor walks (page 25s) reassembling EXACTLY the sequence 1..60 —
  every event exactly once, in order; the resume from a mid-sequence
  cursor returns exactly the suffix; an exhausted cursor returns no
  events + the same cursor. The floor is STRUCTURAL: the per-endpoint
  seq is assigned gap-free at the row's creation (the W-88
  endpoint-row FOR UPDATE lock + the uq backstop).
- **THE WHITELIST FLOOR (D-13's own three — the iPaaS recipe set)**:
  `invoice` · `payment` · `partner` — the stored entityType axis; an
  unknown entity refuses typed STREAM_ENTITY_UNKNOWN; a foreign or
  unknown endpoint refuses typed STREAM_ENDPOINT_NOT_FOUND (A7: the
  unknown and the foreign render identically — RLS renders both
  invisible); the workflow.* topics never ride the streams (the bus
  feed's axis, not the CDC export — structurally filtered by the
  entityType axis, the arm proves it).
- **THE SCOPE FLOOR**: the streams' read class is the EXISTING
  `api.deliveries.view` matrix key (the delivery ledger's own read
  class — the phase doc §4's law: the public surface adds NO new
  permissions); a key without it refuses typed API_KEY_SCOPE_REQUIRED
  with the missing scope named.
- **THE MIRROR CARVE-OUT (the D-09 amendment, disclosed)**: the api.*
  namespace's exclusion is the MANAGEMENT floor (a key can never manage
  keys — the privilege-escalation floor), never the data-read floor;
  the streams twin — 0157's designed replay source — rides the mirror
  by EXPLICIT path-pinned exception (`PUBLIC_ELIGIBLE_API_ROUTES` —
  never a blanket namespace pass; the management console routes stay
  excluded, the arm proves it). PUBLIC_ROUTE_TABLE 1,321 → **1,322**;
  the openapi document grows exactly one operation (1,067 → **1,068
  paths**, 1,321 → **1,322 operations** — the parity test green).

**TWO LATENT W-84 DEFECTS SURFACED BY THE STREAMS ROUTE (the first
parameterized twin ever exercised on the public plane), both honest
catches disclosed + fixed in the same increment:**

1. **THE EXACT-MATCH RESOLVER**: `findPublicRoute` compared the twin's
   PATTERN path with `===` — a parameterized request
   (`/api/public/v1/streams/partner`) never matched its twin
   (`/api/public/v1/streams/:entity`) → typed
   API_KEY_ROUTE_NOT_PUBLIC. The W-84/W-86 same-handler proofs rode
   static listing paths only. THE FIX: the resolver now rides the
   registry's own `pathMatches` segment matcher (exported from
   route-permissions.ts — never a second matcher, never a divergent
   law).
2. **THE PATTERN-LITERAL REWRITE**: the middleware rewrote the request
   URL to the RULE's sessionPath — the PATTERN twin — rewriting
   `:entity` LITERALLY (the controller received the pattern segment,
   not the actual one). THE FIX: the structural prefix replace on the
   ACTUAL path (`url.replace(/^\/api\/public\//, "/api/")` — the exact
   reverse of D-09's toPublicPath; every parameterized segment rides
   through verbatim).

## THE WAVE'S BATTERY (every log this envelope)

| Check | The result |
|---|---|
| THE FAMILY (`__db__/api_platform/`: lifecycle 6 + public-auth 7 + rate-limits 6 + openapi-parity 4 + webhook-engine 11 + **cdc-streams 6 — the new spec**) | **40/40 GREEN** |
| THE REGISTRY WALKERS (the 1,401st row): identity-flows 21 + readonly-sweep 6 | **27/27 GREEN** |
| typecheck (api) | clean |
| lint (api) | clean |
| depcruise | **no violations (2,544 modules)** |
| THE API UNIT BATTERY | **99 · 1,250 GREEN** |
| docs:validate | **34/34** |
| permissions drift | **401 = 401** |
| id-ledger | **0 errors — implemented G 72 · INV 39 · BR 108** |
| ROUTE_PERMISSIONS | **1,400 → 1,401** + SESSION_ROUTES 31 + PUBLIC_ROUTES 16 |
| the public mirror | **PUBLIC_ROUTE_TABLE 1,321 → 1,322 · the openapi document 1,068 paths / 1,322 operations · parity OK** |

## THE CONSTANTS (the wave's close)

the chain **162 unchanged** · the catalog **405** · the drift **401 =
401** · ROUTE_PERMISSIONS **1,401** + SESSION_ROUTES 31 ·
PUBLIC_ROUTES 16 · PUBLIC_ROUTE_TABLE **1,322** · the api unit **1,250
standing**. NEXT: W-90 — the BI feeds (the read-only OData-subset +
CSV dual face over the whitelisted entities — partners · items ·
invoices · journal lines — + the `bi.read` scoped-key class + the
no-write-verbs floor; acceptance #7's arm). NOT production approval —
تسليم لا قبول.
