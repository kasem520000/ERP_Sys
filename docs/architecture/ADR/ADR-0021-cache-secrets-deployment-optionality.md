# ADR-0021 — The Cache Layer, the Secrets Adapter, and the Deployment Optionality Ruling

> **Status:** ACCEPTED · **Date:** 2026-12-10 (PHASE-059, CR-29) · **Supersedes:** none (revisits [ADR-0008](ADR-0008-jobs-redis.md) — its Redis deferral is REVISITED here: Redis enters the platform as an OPTIONAL cache driver, never the queue; ADR-0008's own fence "pg-boss on PostgreSQL" stands verbatim)

## Context

The Stage-14 "enterprise" gate's closing phase (PHASE-059 — Platform Operations & Trust)
carries three infrastructure rulings the completeness register binds together as ONE
decision record (PL-14 the cache layer · the W-160 secrets adapter · the §7 deployment
optionality): the platform's hot paths re-read PostgreSQL on every request (the
session-claims definer projection + the report snapshot envelopes); the operations
surfaces need secrets beyond the env baseline (vault-class secret stores); and the
hosted-tier deployment question (Kubernetes, multi-region) must be answered without
converting the docker-compose reference into a mandate. ADR-0008 deferred Redis
behind "the queue stays on PostgreSQL" — that fence is preserved; what changes is
that the CACHE plane now has a port of its own.

## Decision

1. **The cache layer: cache-aside on TWO canon hot paths ONLY** (PL-14, D-06): a
   minimal `CachePort` (get / set / invalidate / invalidateNamespace, values are
   strings, TTL in milliseconds, the namespace as the `ns:` key prefix) carried by
   TWO drivers — the **ioredis driver** (`REDIS_URL` set; `lazyConnect` +
   `maxRetriesPerRequest: 1` + `enableOfflineQueue: false` — a down redis FAILS
   FAST, never a hung request; a **degraded-mode breaker** fail-OPENS after 3
   consecutive failures for a 30 s cool-down: get → undefined, writes → no-ops —
   **redis down never means API down**) and the **in-process TTL-Map fallback**
   (unset — ADR-0008's posture preserved: no cache infrastructure required to run).
   `CACHE_KILL_SWITCH=1` installs the **null port** for every consumer — the
   emergency lever; parity tests prove the two canon paths behave IDENTICALLY with
   the cache on and off.
   The consumers, by name: **the session-claims read** (`erp.user_effective_permissions`
   — the `claims:{userId}:{tenantId}` namespace, **TTL 30 s as the propagation
   bound, disclosed**: a granted permission appears within 30 s, a revoked one
   disappears within 30 s; under NODE_ENV=test the path BYPASSES the cache by
   default — the standing permission-flow assertions must never read a masked
   projection, the evidentiary-value law) and **the report snapshot read** (the
   PHASE-013 report cache REBACKED behind the port — the
   `report:{tenantId}:{hash}` namespace; the PHASE-013 semantics preserved
   verbatim: the as-of/current TTL policy, the 60 s current-window cap, the
   per-instance isolation under the in-process fallback, and the **posting-event
   invalidation** over the ledger-events seam — `journal.posted` / `period.locked`
   drop the tenant's namespace in ONE call; the events are the posting-engine
   event seam, never a second write path). **No other consumer mounts without a
   plan amendment** — never a general caching free-for-all.
   **The queue NEVER moves off PostgreSQL** (ADR-0008's fence, verbatim): pg-boss
   remains the queue of record; the cache never fronts it.
2. **The secrets adapter: reference resolution at boot, env fallback always**
   (the W-160 ruling, recorded here as the architecture): a `SecretsPort` resolves
   `secretref://` references at BOOT — drivers: `env` (the standing fallback —
   existing environment-based configuration NEVER changes behavior, the
   compatibility floor), `file` (a sealed local vault file — the dev/test
   harness), `vault` (the KV v2 HTTP API through fetch + token, no vendor SDK),
   and `awssm` (`@aws-sdk/client-secrets-manager`, the S3 client precedent). The
   drivers prove their request shapes against local fakes (the
   deterministic-harness law); rotation is a runbook executed ONCE on the file
   mode as evidence.
3. **The deployment optionality ruling** (the doc §7's own letter: "not a mandate"):
   the Helm charts (`deploy/k8s/`) and the multi-region runbooks ship as
   **optionality** — docker-compose remains the canonical reference deployment;
   the hosted tier's Kubernetes posture is a configuration decision recorded in
   DEPLOYMENT.md §scope, never a repository obligation. The OTel completion
   (W-166) stays OTLP-standard — no vendor lock beyond the standard exporter.

## Alternatives considered

- **Redis as a hard dependency** (required boot): rejected — ADR-0008's posture
  (no infrastructure required to run) is a deployment virtue the fallback
  preserves; the breaker makes the optional driver SAFE when half-configured.
- **A general caching framework** (decorators, interception, transparent caching):
  rejected — two named hot paths with explicit invalidation legs are auditable;
  transparent caching is where stale-data incidents live.
- **Claims invalidation wired into every identity write** instead of the TTL
  bound: deferred beyond the wave's scope (D-06's letter binds the TTL as the
  policy); the 30 s bound is disclosed at the seam and here.

## Consequences

- The report cache's `get`/`set` surface became ASYNC (the port's law) — the
  reporting consumers + specs traveled in the same increment (the reader-copy
  law); the §6 semantics stand verbatim.
- Under the in-process fallback each ReportCache instance keeps its OWN driver
  (the PHASE-013 per-instance isolation preserved — the DB suite's singleFork
  process never leaks one spec's entries into another's); under REDIS_URL the
  instances SHARE the driver (the cross-instance snapshot sharing — the
  driver's reason to exist).
- The claims TTL bound (30 s) is a security-relevant disclosure: operators
  revoking a role in an incident response should ALSO flip CACHE_KILL_SWITCH=1
  when immediate propagation is required (the lever's own purpose).
- The secrets adapter (W-160) and the deployment optionality (W-165) land as
  their waves deliver them; this record is their shared architectural ruling.

## Revisit triggers

- A third canon hot path emerges with a measured latency case (the plan
  amendment first — never a silent consumer).
- The claims propagation bound tightens below the TTL (wire the identity writes
  into the invalidation leg then).
- Redis Sentinel/Cluster shapes are required by a hosted tier (the driver's
  connection law extends; the breaker stays).
