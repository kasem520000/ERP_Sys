# PHASE-059 W-158 (T-06) — THE REDIS CACHE LAYER — the evidence envelope

The CachePort + the two drivers + the kill-switch + the two canon hot paths' cache-aside +
the posting-event invalidation + the parity proofs — **PL-14 closes on the recorded
machinery (the drivers' wire shapes + the two seams against the real PostgreSQL
projection/engine), never a configuration claim.** Every log same-session at the wave's
head (this session's clone: `/home/z/ERP_Sys`).

## The delivered increments

- **ADR-0021** (`docs/architecture/ADR/ADR-0021-cache-secrets-deployment-optionality.md`)
  — the wave's architecture record: the cache layer (cache-aside on the TWO canon hot
  paths ONLY; ADR-0008's Redis deferral REVISITED — Redis enters as an OPTIONAL cache
  driver, **the queue NEVER moves off PostgreSQL**) + the secrets adapter ruling
  (boot-time `secretref://` resolution, env fallback always — W-160's implementation
  bound here) + the deployment optionality ruling (Helm/multi-region as optionality;
  docker-compose the canonical reference). The index row
  (`ARCHITECTURE_DECISIONS.md`), the docs README cross-reference pin
  (`ADR-0001 … ADR-0021`), and **the validator's own ADR pin 0020 → 0021 traveled in
  the same increment** (`validate_docs.py` check 4b — the reader-copy law; docs:validate
  re-proven 35/35 after).
- **THE CACHE PORT** (`infra/cache/cache.port.ts`) — the minimal string-keyed
  get/set/invalidate/invalidateNamespace surface + the `ns:` namespace key law +
  the NullCachePort (the kill-switch's total bypass: get always undefined, writes
  no-ops).
- **THE TWO DRIVERS** — the in-process TTL-Map fallback (`memory-cache.driver.ts`:
  the Date.now() clock law — fake-timer-drivable; the lazy expiry sweep; the
  namespace prefix walks; the honest sync size hook) and the ioredis driver
  (`redis-cache.driver.ts`, **ioredis 6.1.1 added**: `lazyConnect` +
  `maxRetriesPerRequest: 1` + `enableOfflineQueue: false` — a down redis FAILS FAST,
  never a hung request; the wire shapes GET · SET key value PX ttl · DEL · SCAN MATCH
  `ns:*` COUNT 500 + the 500-key DEL batches; **THE DEGRADED-MODE BREAKER** — 3
  consecutive failures OPEN a 30 s passthrough cool-down, the first command after the
  window probes and re-arms: **redis down never means API down**; the transitions log
  through the platform logger, never silent).
- **THE RESOLUTION LAW** (`infra/cache/cache.ts`) — `sharedCache()` (the process-wide
  port: the claims path's own L1 under the fallback, the one shared redis driver when
  configured) + `scopedCache()` (a FRESH in-process driver per consumer under the
  fallback — **the PHASE-013 per-instance isolation preserved**: the DB suite's
  `singleFork + isolate: false` never leaks one spec's entries into another's; the
  shared redis driver when configured — the cross-instance snapshot sharing) +
  `CACHE_KILL_SWITCH=1` → the null port for EVERY consumer + the test levers
  (`resetCacheForTests`, `closeCache`).
- **THE SESSION-CLAIMS SEAM** (identity.store's `effectivePermissions` — the FIRST
  canon hot path): cache-aside on the `claims:{userId}:{tenantId}` namespace,
  **TTL 30 s as the propagation bound, disclosed** (a granted permission appears
  within 30 s, a revoked one disappears within 30 s — the ADR's own §; the
  role/permission writes do not invalidate, per D-06's letter); a miss OR a driver
  failure is a FALL-THROUGH (the projection re-reads; the write-through never awaits
  into the caller's latency path). **THE EVIDENTIARY-VALUE LAW**: under NODE_ENV=test
  the claims path BYPASSES the cache by default — the standing permission-flow
  assertions (grant → assert → revoke → assert; the hr-bridge SoD law's before/after
  identity proof) must never read a masked projection (a cached second read would
  pass FOR THE WRONG REASON — the W-156b "A2 arm" catch's own class); the wave's
  parity spec arms the path explicitly against the real projection.
- **THE REPORT SNAPSHOT REBACK** (the SECOND canon hot path — the PHASE-013 report
  cache rebacked behind the port): the entries live at `report:{tenantId}:{hash}`
  (the namespace prefix gives the posting-event drop in ONE call under either
  driver); the PHASE-013 semantics stand verbatim — the as-of/current TTL policy, the
  **60 s current-window cap** (the consumer-tighter re-check — defense in depth over
  the driver's own expiry), the lazy expiry sweep, the per-instance isolation; the
  get/set surface became ASYNC (the port's law) and `get` carries the tenantId — the
  consumers + specs traveled in the same increment (run-service + the §6 unit spec +
  the asof §6.3 DB spec — the reader-copy law); a cache write failure NEVER fails a
  completed run (the run row is the record).
- **THE ENV CONTRACT** — `REDIS_URL` (optional; unset → the in-process fallback —
  ADR-0008's posture: no cache infrastructure required to run) + `CACHE_KILL_SWITCH`
  (the emergency lever), documented in `.env.example` with the ADR references.
- **THE COMPOSE CONFIG** (`docker-compose.yml`) — the `redis:7-alpine` service
  (healthchecked) + `REDIS_URL` wired on the api + worker (the compose remains the
  reference deployment; the cache driver optional by the URL's own presence).
- **THE PARITY PROOFS** (D-06: «parity tests with the cache on and off»):
  `infra/cache/__tests__/cache.spec.ts` (12 arms — the fallback driver's
  roundtrip/TTL/namespace/size honesty · the null port · **the redis wire shapes
  against the recording fake** (the deterministic-harness law) · **the breaker's
  OPEN/no-wire-call/probe-re-arm** · the resolution law) +
  `__db__/infra/cache-parity.db.spec.ts` (3 arms against the real PostgreSQL
  projection/engine — P1: the claims cache-aside hit proven by a POISONED entry
  served verbatim + the namespace invalidation's fall-through back to the real
  projection; P2: the live CACHE_KILL_SWITCH flip serves the DB truth OVER the armed
  cache's own poison, the lever released leaves the armed state untouched; P3: the
  report snapshot through the REAL RunService — the same-instance second run rides
  the cache (the SAME runId, byte-identical envelope), the journal.posted event drops
  the tenant's namespace, the recomputed run carries a NEW runId with IDENTICAL
  content, the kill-switch recomputes every time with IDENTICAL content — behavior
  parity on/off, only the cache's own observables differ).

## The honest catches (self-caught, fixed/disclosed in the same increment)

1. **THE TYPECHECK-OOM CATCH (the W-156 catch #5's own class, third occurrence):**
   the direct per-package `tsc` OOMs in this 3 GB sandbox (exit 134/137) — re-run
   with the raised heap (`NODE_OPTIONS=--max-old-space-size=2048`), green; the
   monorepo turbo run then re-ran the api workspace fresh (1 executed / 7 replays).
2. **THE CLAIMS-CACHE EVIDENTIARY-VALUE CATCH (designed-in, disclosed):** the first
   draft cached the claims path unconditionally — the hr-bridge SoD arm
   (`permsBefore` vs `permsAfter` identity) would have passed FOR THE WRONG REASON
   (the second read serving the first's cached set), and any standing grant→revoke
   assertion would read a masked projection. Fixed by the test-env bypass default +
   the explicit parity lever (the evidentiary-value law, proven in the parity spec's
   own P1/P2 arms).
3. **THE READER-COPY CATCHES (the same-increment law held):** the §6 unit spec + the
   asof §6.3 DB spec traveled with the async/tenant-aware reback in the same commit
   (the first run of the rebacked cache red-flagged exactly the call sites the port's
   law moves — the reader copies never lag the writer).
4. **THE PARITY-SPEC FIXTURE CATCHES:** the permissions catalog's PK is `"key"`
   (not `permission_id` — the seeding SELECT fixed); the content-parity comparison
   excludes the volatile axes (the runId + the computedAt stamp — the envelope's own
   cache observables; the as-of spec's own comparison law), comparing
   rows/totals/assertions instead.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| The wave's own unit suite (cache.spec — the drivers + the wire shapes + the breaker + the resolution) | **12/12 GREEN** | `regression-w158.log` (the standalone dev run) |
| The wave's own DB suite (cache-parity.db.spec — the two canon hot paths against the real PostgreSQL projection/engine, parity on/off) | **3/3 GREEN** | `regression-w158.log` |
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first — the parsed `Tests N passed` lines the gate) | **19/19 GREEN (124 tests)** — soak 1 · fcm 8 · email 5 · cmms 4 · quality 4 · trade 6 · workflow 9 · guarantees 5 · tax 4 · webhook 11 · store-import 12 · carrier 8 · bank-feed 5 · schedule-delivery 6 · alert-eval 6 · kpi 4 · retention 7 · ldap 13 · fraud 6 | `isolates-progress-w158.log` + the 19 isolate logs |
| The COMBINED regression: the platform-ops folder (×5) + the isolation twins + the infra parity spec + the reporting as-of suite + migrations.db.spec + identity-flows + jobs.db.spec + the hr bridge (the claims-evidentiary-value proof at the rebacked head) | **13 files / 2,599 tests GREEN** (W-157's 10/2,591 + the parity 3 + the as-of 2 + the bridge 3) | `regression-w158.log` |
| The drift CLI | **441 = 441** (zero new keys, zero new routes this wave) | (run inline) |
| docs:validate (the validator's ADR pin widened 0020 → 0021 in the same increment) | **35/35** | (run inline) |
| id-ledger | **0 errors** (G 74 · INV 42 · BR 108) | (run inline) |
| api unit battery | **1,359/1,359** (108 files — W-157's 107/1,347 + this wave's cache.spec 12) | `battery-w158.log` |
| typecheck (the FULL monorepo; the raised-heap law — catch #1) | **8/8** | `typecheck-w158.log` |
| lint (the FULL monorepo) | **8/8** | `lint-w158.log` |
| ROUTE_PERMISSIONS / SESSION_ROUTES / PUBLIC_ROUTES | **1,577 / 41 / 22 — all unchanged** (no new routes; counted at the array) | (counted inline) |
