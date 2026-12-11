# PHASE-059 W-166 (T-14) — THE OTEL COMPLETION — the evidence envelope

The OpenTelemetry exporter completion (the phase doc §4/T-14 + §2.12; D-16's letter —
the traces/metrics pipeline leg with OTLP endpoint configuration, dashboards, and
alert rules; **no vendor lock beyond the OTLP standard** — PL-11 closed; DR-003's
Amendment 1). **Deploy workflows untouched; the W-165 fence stands.**

## The delivered increments

- **THE OTLP EXPORTER WIRING** (`apps/api/src/infra/observability/otel.ts` rewritten +
  the NEW `otel-metrics-bridge.ts`): `OTEL_ENABLED=0` (the standing default) keeps the
  PHASE-002 no-op posture — the compatibility floor (nothing registered, the pg driver
  never patched); `OTEL_ENABLED=1` + `OTEL_EXPORTER_OTLP_ENDPOINT` boots the **NodeSDK**
  registration (the deferred PHASE-002 seam question resolved — NodeSDK constructs and
  registers the providers; no global setter is ever called from here): traces ride a
  BatchSpanProcessor → **OTLPTraceExporter** (`/v1/traces`, the endpoint derivation
  respecting the OTLP base-URL semantics: a base gains the signal path, a full signal
  URL is verbatim) with the **HTTP + pg auto-instrumentations** (OBSERVABILITY
  §Tracing's promised span chain: request → … → SQL) and the resolved sampler
  (**ParentBased(AlwaysOn | TraceIdRatio)** per `OTEL_TRACES_SAMPLER`/`_ARG`);
  metrics ride a **PeriodicExportingMetricReader** (`OTEL_METRIC_EXPORT_INTERVAL_MS`)
  → **OTLPMetricExporter** (`/v1/metrics`). **THE METRICS BRIDGE**:
  observable instruments over the in-process registry (`processMetrics`) — the SAME
  `erp_<module>_<name>_<unit>` names (metrics.ts's documented contract: "the OTel
  exporter swap picks the SAME names up"), **ONE source of truth** (the in-app SLO
  screen at `GET /api/v1/platform/slo` keeps its own reader — untouched), zero
  dual-write; the latency series export as LastValue gauges per {route_group|template}
  × stat ∈ {p50, p95, p99} with the **no data ≠ zero law** carried (zero-sample series
  are skipped, never zero-fabricated).
- **THE HONEST DEGRADED POSTURES**: `OTEL_ENABLED=1` WITHOUT a usable endpoint → a
  logged WARN, no export, **the boot never fails** (an observability gap never takes
  the platform down — the same fail-open posture as the cache driver's breaker);
  malformed headers/endpoint values degrade to dropped entries / the no-endpoint arm —
  never a guessed wire. The resource carries `service.name` = `erp-api` | `erp-worker`
  by WORKER_MODE (the ONE-image law's two planes stay distinguishable in the sink) +
  `service.version` + `deployment.environment.name`; `shutdownOtel()` flushes both legs
  (the batch's pending spans + the reader's final collection — idempotent) and rides
  the termination signals in `main.ts` alongside Nest's own shutdown-hook listeners.
- **THE ENV CONTRACT** (`apps/api/src/config/env.ts` + `.env.example`'s full documented
  block — `OTEL_ENABLED` documented for the first time + the eight new knobs):
  `OTEL_EXPORTER_OTLP_ENDPOINT` · `OTEL_EXPORTER_OTLP_HEADERS` (the standard `k=v`
  list, parsed with percent-decoding, case preserved — never silently mutated) ·
  `OTEL_TRACES_SAMPLER`/`_ARG` · `OTEL_METRIC_EXPORT_INTERVAL_MS` (floor 1 s) ·
  `OTEL_EXPORTER_OTLP_TIMEOUT_MS` · `OTEL_SERVICE_NAME` ·
  `OTEL_DEPLOYMENT_ENVIRONMENT`. The compose stack wires the knobs for BOTH planes
  (`api` + `worker`); the k8s chart flows them through its generic `env:` values map
  (no chart change — the D-15 posture).
- **THE DEFINITION FILES** (`deploy/observability/` — Grafana-compatible JSON, the
  OTLP standard in, no vendor contract beyond it): **three dashboards** —
  `erp-api-golden-signals.json` (request rate by route group, the 5xx share, per-group
  p95 vs the NFR-006 budgets, the over-budget share, the SLO burn ladder) ·
  `erp-posting-health.json` (attempts/completions, the **zero-tolerance
  invariant-failures panel** (RISK-009), failures by code, the engine-path p95 vs the
  300 ms budget) · `erp-platform-operations.json` (sync push success ratio 15 m + the
  ≥ 20 volume guard, report renders by class + over-budget, the per-template p95
  top-10, **the honest NO-DATA restore-smoke panel**) + **THE ALERT-RULES FILE**
  (`erp-platform-alert-rules.json`) — the six MONITORING §3 rows whose inputs are the
  exported metrics, each carrying its §3 threshold verbatim + severity + runbook:
  Api5xxSpike (> 0.02 for 5 m; the 0.10 Sev-1 escalation annotated) · ApiP95Breach
  (the per-group budget disjunction — identity 1500 / document planes 500 / sync 3000 /
  platform 2000 ms — for 10 m) · **SLOBurn2x + SLOBurn4x** (§3's own 2×/4× ladder
  against the api_availability allowed rate 0.001) · PostingInvariantFail (> 0, for
  0m, critical — zero tolerance) · SyncPushFailSpike (> 0.05 over 15 m AND the ≥ 20
  attempts volume guard) · RestoreSmokeFailed (**pipeline-READY with its NO-DATA
  honest note** — the registry seam exists, no in-process producer emits until the
  nightly-smoke pipeline lands; never a fabricated green).
- **THE HONEST MAPPING TABLE** (`deploy/observability/README.md` §2 — all nineteen §3
  catalog rows): a row is marked PIPELINE only when its input metrics have LIVE
  producers; the in-product rows (the cert/reject/cursor/crash sweeps, the heartbeat,
  the jobs console, the deploy gates) stay at their documented homes; the
  pipeline-PENDING rows (RLSDenial, PoolSaturation, SlowQueryRate, StorageGrowth,
  ReplicationLag) state exactly what instruments must join the exported registry first
  — the wave adds NO new instruments (the exporter completion's own fence).
- **THE DOCS**: `MONITORING.md` §7 NEW (the wiring law + the knobs + the
  definitions inventory + the spec law; the header date + the SLO row's
  "exporter swap lands" phrase resolved) · `OBSERVABILITY.md` (§Tracing's PHASE-002
  promise closed + §Metrics' collection note) · **DR-003's Amendment 1** (the
  tracing-export leg resolves as THE OTLP STANDARD — the platform's code carries no
  vendor contract beyond OTLP; the error-tracker + log-sink procurement items stay
  OPEN; `OTEL_ENABLED=0` keeps the compatibility floor) ·
  `ENVIRONMENT_CONFIGURATION.md` §2.1 (the knob table) · the compose + `.env.example`
  blocks.

## The proofs

- **`apps/api/src/infra/observability/otel.spec.ts` — 15 arms** (the colocated
  convention — request-context.spec/slo.burn.spec's folder): the pure config-resolution
  arms (the endpoint derivation incl. trailing-slash normalization + full-signal-URL
  verbatim + the non-http nulls; the standard headers list parser incl. percent-decoding
  + malformed-entry dropping; the service-name law; the sampler mapping; the resolved
  shape from the env slice incl. the non-http → no-endpoint degradation) + the
  compatibility floor (the disabled default registers nothing; enabled-without-endpoint
  = the no-endpoint state; the once-guard) + **THE LIVE RECEIVER ARM** (the honest
  proof — never a configuration claim): a local node:http OTLP fake (the W-160
  vault-fake precedent) receives the REAL export; the span emitted through the standing
  `tracer()` accessor + the registry-bridged metrics are **decoded on the wire and
  asserted** — `content-type: application/json`, the configured `authorization` header
  on both legs, `service.name=erp-api` in both resources, the exact span name, the
  `erp_api_requests_total` + `erp_posting_attempts_total` names (THE NAME CONTRACT),
  every exported name conformant; `shutdownOtel()` flushes the pending span (the
  deterministic-flush lever) and is idempotent. See `otel-spec-w166.log`.
- **`apps/api/src/modules/platform_ops/__tests__/deploy-observability.spec.ts` — 15
  arms** (the deploy-pipelines precedent, over parsed JSON — stdlib only): the
  dashboards register (parse + unique uids + titles + ≥ 3 panels + **every panel
  target references ONLY metrics the registry actually exports** — the name contract's
  machine rule, asserted against metrics.ts's own constants so the spec can never
  drift; the §1 letter's own golden-signal panels; the zero-tolerance invariant panel;
  the honest NO-DATA restore-smoke panel) + the alert-rules register (the provisioning
  shape; every rule name maps to the §3 catalog — the SLOBurn ladder's two documented
  arms; conformant exported metrics only + `for` windows + severities + the annotation
  set; **the §3 threshold letters verbatim** — 0.02/5m + the 0.10 escalation, the
  per-group budget disjunction + 10m, /0.001 > 2 and > 4, > 0/0m/critical, 0.05/15m +
  >= 20, the NO-DATA honest note; **every rule's runbook reference resolves** — the
  file exists + the § section heading matches, the check-observability resolution
  logic re-implemented at spec level) + **THE HONEST MAPPING TABLE** (every one of the
  nineteen §3 rows covered; every pipeline rule claimed PIPELINE — never a pending
  rule) + the wiring documentation (every knob in `.env.example` +
  ENVIRONMENT_CONFIGURATION.md; the compose wires BOTH planes; the k8s `env:` map
  flows the knobs — no chart change). See `deploy-observability-spec-w166.log`.
- The combined regression (the platform-ops folder ×10 + jobs.db.spec + identity-flows
  + migrations + offboarding-purge): **14 files / 96 tests GREEN** (`regression-w166.log`).
- THE PRE-ISOLATION MANDATE: the NINETEEN standing isolates honored —
  **19/19 standalone GREEN, 124 tests** (`isolates-progress-w166.log` + the per-isolate
  logs; the runner chunked 1..6/7..13/14..19 for the sandbox's command ceiling —
  disclosed, the runs are the same standalone shape).
- The api unit battery: **1,436/1,436** (113 files — 110 standing + W-165's
  deploy-pipelines + the wave's 2). The web battery: **621/621** (117 files —
  unchanged; the wave touches no web code).
- The drift CLI: **441 = 441** (zero new keys — the wave adds no routes).
  docs:validate: **35/35** (the DR-003 amendment + the MONITORING/OBSERVABILITY/
  ENVIRONMENT_CONFIGURATION extensions pass the link + register checks). id-ledger:
  **0 errors** (G 74 · INV 42 · BR 108 — unchanged; the wave's reservation law held).
  check:deps: **11 manifests, 0 violations**. **check:observability: GREEN at the
  extended head** — 19 alerts linked / 11 dashboards / **37 metric literal
  occurrences (20 distinct names) conformant** (the +2 conformant literals are the
  otel spec's own live-arm name assertions) / retention documented / redaction
  fail-closed (D-16's "check-observability stays green" — honored).
- i18n parity: **9,785 = 9,785 UNCHANGED** (the wave adds no user-facing keys) ·
  mobile **371 = 371**.
- typecheck (the FULL monorepo, `--concurrency=1` — the reaping law): **8/8**. lint:
  **8/8**.
- ROUTE_PERMISSIONS **1,597** / SESSION_ROUTES **42** / PUBLIC_ROUTES **30** /
  NAV_ITEMS **176** — ALL unchanged (`registry-counts-w166.log`, the W-113 recount
  script re-run).
- The dependency additions (the @aws-sdk/client-secrets-manager precedent — W-160):
  `@opentelemetry/sdk-node@^0.302.0` + `exporter-trace-otlp-http@^0.302.0` +
  `exporter-metrics-otlp-http@^0.302.0` + `instrumentation-http@^0.302.0` +
  `instrumentation-pg@^0.79.1` + `sdk-metrics@^3.1.2` + `sdk-trace@^3.1.2` +
  `resources@^3.1.2` — all OTLP-standard surface, no vendor SDK; **the api line bumped
  1.9.0 → 1.10.0** (the 0.302 line's peer floor; backward-compatible — the repo's only
  api usage is getTracer/getMeter, stable since 1.0); the lockfile committed with the
  manifest (caret ranges — the check:deps law).

## The honest catches (self-caught, fixed in the same increment)

1. **THE PEER-VARIANT CATCH:** the first `pnpm install` of the 0.302.0 OTel line
   surfaced **unmet peer `@opentelemetry/api@^1.10.0`** (found 1.9.0 — the repo's
   pin). Fixed by the documented bump 1.9.0 → 1.10.0 in the same increment; verified
   `apps/api`'s whole OTel closure links the `api@1.10.0` peer variants (pnpm's
   per-consumer instances checked link-by-link — no dual-api runtime).
2. **THE MISSING-FILE CATCH:** the definitions spec's first run failed on
   `erp-api-golden-signals.json` — the file's first Write had bounced off the
   not-yet-existing parent directory (the posting + operations boards wrote fine
   after the mkdir; the golden-signals board was re-written + the spec GREEN).
3. **THE TYPECHECK-INDEX CATCH:** the full monorepo typecheck caught
   `rule.annotations.runbook` indexing as `string | undefined`
   (`noUncheckedIndexedAccess` on Record indexing — invisible to vitest's esbuild
   transform, which strips types without checking). Fixed with the explicit `?? ""`
   null-coalescing; **the api battery re-run at the fixed head** (1,436/1,436) — the
   repair + the re-proof in the same increment.
4. **THE ENV-BINARY CATCH** (the standing recall, honored again): the first battery
   run on this FRESH container failed `zatca-qr-decode.spec.ts` — the
   `chromium_headless_shell-1248` environmental binary missing (the W-110 §0a class,
   documented in NEXT_ACTION.md's standing recalls). Re-provisioned with
   `pnpm exec playwright install chromium-headless-shell`; the spec standalone GREEN
   (3/3) + the full battery re-run GREEN. The provisioning is the documented recovery
   for every fresh-container session — no code change.
5. **THE REGRESSION FLAKE CATCH:** the FIRST combined 14-file regression run failed
   2 specs (`status-page.db.spec.ts` E5 + `support-portal.db.spec.ts` E3 —
   cross-spec interference in the singleFork/no-isolation process, this sandbox's
   2-CPU/3.9 GB resource-pressure class — the documented worker-IPC/teardown family).
   BOTH specs standalone GREEN (5/5 + 4/4) + the combined re-run GREEN 14/14 · 96/96.
   **Both logs kept** (`regression-w166-attempt1-flake.log` — the RED first attempt;
   `regression-w166.log` — the GREEN re-proof); the wave touches no DB plane (the
   flakes are environmental, not a code interaction — the isolated re-runs prove the
   standing set unaffected).

NOT production approval — تسليم لا قبول. NEXT (W-167, T-15): THE FINOPS + ARCHIVAL —
cost ingestion + the allocation views per tenant/module; the archival policy jobs per
entity class + the restore-from-archive path.
