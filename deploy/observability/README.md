# Platform observability definitions (OTLP — PHASE-059 T-14)

> **Status:** SHIPPED 2026-12-11 (PHASE-059 W-166 — T-14, D-16) · **Owner:** Platform
> Operations · **Canon:** [docs/operations/MONITORING.md §7](../../docs/operations/MONITORING.md)
> · [docs/architecture/OBSERVABILITY.md](../../docs/architecture/OBSERVABILITY.md) ·
> [DR-003 amendment](../../docs/decisions/technical/DR-003-observability-vendors.md)

The **definition files** of the observability pipeline leg: Grafana-compatible
dashboards + alert rules shipped AS FILES over the exported OTLP surface —
**the OTLP standard in, no vendor contract beyond it** (DR-003's amendment; the
collector/sink is the operator's choice, the file formats are portable).

## 1. The inventory

| File | What it is |
|---|---|
| `grafana/dashboards/erp-api-golden-signals.json` | The API golden-signals board: request rate by route group, the 5xx share, per-group p95 vs the NFR-006 budgets, the over-budget share, the SLO burn ladder — the MONITORING §1 "API golden signals" + "SLO & error budgets" rows' pipeline form |
| `grafana/dashboards/erp-posting-health.json` | The posting board: attempts/completions, the **zero-tolerance invariant-failures panel** (RISK-009), failures by error code, the engine-path p95 vs the 300 ms budget — the MONITORING §1 "Posting health" row's pipeline form |
| `grafana/dashboards/erp-platform-operations.json` | The operations board: sync push success ratio (15 m), report renders by class + over-budget, the per-template p95 top-10, the restore-smoke panel (honest NO-DATA — §3 below) |
| `grafana/alerting/erp-platform-alert-rules.json` | The alert rules: the six MONITORING §3 rows whose inputs are the exported `erp_*` metrics, each carrying its §3 threshold verbatim + severity + runbook reference |

**How to wire:** point the collector at the platform's OTLP/HTTP receiver legs
(`OTEL_EXPORTER_OTLP_ENDPOINT`, e.g. an OpenTelemetry Collector at
`http://collector:4318` — the exporter appends `/v1/traces` + `/v1/metrics`), expose
the metrics leg to a Prometheus-compatible datasource, then import the dashboards
(Grafana → Dashboards → Import; the `DS_PROMETHEUS` input binds the datasource) and
drop the alert-rules file into the Grafana provisioning folder
(`provisioning/alerting/`). The k8s chart flows the knobs through its generic
`env:` values map (deploy/k8s/values.yaml — no chart change needed); the compose
stack carries the same knobs as configuration (docker-compose.yml `api`/`worker`).

## 2. The honest §3 mapping (all nineteen catalog rows)

| MONITORING §3 row | Where it is evaluated | Why |
|---|---|---|
| `Api5xxSpike` | **PIPELINE (in the rules file)** | `erp_api_errors_total` / `erp_api_requests_total` — live producers (the metrics middleware) |
| `ApiP95Breach` | **PIPELINE (in the rules file)** | the per-group p95 gauges + the over-budget counter — live producers |
| `SLOBurn` | **PIPELINE (in the rules file — `SLOBurn2x` + `SLOBurn4x`)** | the api_availability leg's burn from live counters; §3's own 2×/4× ladder as two rules (the catalog name + its two arms) |
| `PostingInvariantFail` | **PIPELINE (in the rules file)** | `erp_posting_invariant_failures_total` — live producer (the PostingService wiring), zero-tolerance |
| `SyncPushFailSpike` | **PIPELINE (in the rules file)** | `erp_sync_push_*` — live producers; the 15-minute + ≥ 20 volume guard are §3's own pipeline clauses |
| `RestoreSmokeFailed` | **PIPELINE-READY (in the rules file, NO DATA honestly)** + IN-PRODUCT escalation | the counters exist as the registry seam but NO in-process producer emits them yet (metrics.ts's own note) — the rule never fires until the nightly-smoke pipeline emits (never a fabricated green); the nightly smoke's own failure path alerts in-product meanwhile (BACKUP_RESTORE_RUNBOOK §9) |
| `RLSDenial` | IN-PRODUCT + PIPELINE-PENDING | the RLS denial counter is a database-plane counter; the in-product alert path is the audit/monitoring sweep — the pipeline rule lands when the counter joins the exported registry (never fabricated before) |
| `BackupJobFailed` | IN-PRODUCT (notifications plane) | the backup jobs are pg-boss jobs — their failure alerts ride the in-app notifications + the jobs console (W-159), not the metrics plane |
| `WorkerHeartbeatStale` | IN-PRODUCT (heartbeat row) | the worker heartbeat is a DB row (MONITORING §2) — its staleness is read from the DB plane, not the metrics plane |
| `DeadLetterGrowth` | IN-PRODUCT (jobs console) | queue depth/dead-letter counts are read from the boss schema (the W-159 jobs console), not the metrics plane |
| `PoolSaturation` | PIPELINE-PENDING | the pg pool metrics are not yet in the exported registry — the rule lands when the pool instruments join (the wave adds no new instruments — the exporter completion's own fence) |
| `SlowQueryRate` | PIPELINE-PENDING | same class as PoolSaturation (DB-plane instruments pending) |
| `MigrationFailed` | THE DEPLOY PIPELINE | the migration job's non-zero exit aborts the deploy (DEPLOYMENT §3 + the W-165 workflows) — a deploy-time gate, not a metrics-plane rule |
| `CertExpiry` | IN-PRODUCT (the daily sweep) | the `einvoicing.cert.expiry` sweep + the `expires_alerted_at` dedupe ladder (MONITORING §3's own letter — live 2026-11-05) |
| `EInvoiceRejectSpike` | IN-PRODUCT (the 5-min sweep) | the `einvoicing.reject.spike` sweep (live 2026-11-05) — the funnel aggregate is a DB read, not a metric |
| `SyncCursorStall` | IN-PRODUCT (the lag audit) | the daily `sync.cursor.compact` audit + the health aggregate (live 2026-11-04) |
| `ClientCrashRate` | IN-PRODUCT (the telemetry gates) | the trailing-24 h crash-free rate feeds the rollout gates in-product (live 2026-11-04) |
| `StorageGrowth` | PIPELINE-PENDING | DB storage sizing is a provider-plane signal (the managed-PostgreSQL posture) — not yet in the exported registry |
| `ReplicationLag` | PIPELINE-PENDING | the replication-plane signal (managed-PostgreSQL posture — MULTI_REGION §1's own fence: read replicas at most) |

**The law this table keeps:** a catalog row is marked PIPELINE only when its input
metrics have LIVE producers in the exported registry — `RestoreSmokeFailed` ships
pipeline-READY with its NO-DATA note, and nothing is claimed beyond what runs.

## 3. The exporter wiring knobs (MONITORING §7)

| Knob | Default | Meaning |
|---|---|---|
| `OTEL_ENABLED` | `0` | `0` = the PHASE-002 no-op posture (nothing registered, the pg driver never patched — the compatibility floor); `1` = the OTLP export |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | unset | the collector base URL; unset-with-enabled = the honest degraded posture (a logged WARN, no export, the boot continues) |
| `OTEL_EXPORTER_OTLP_HEADERS` | unset | the standard `k=v,k2=v2` request headers (the collector auth bearer) |
| `OTEL_TRACES_SAMPLER` / `OTEL_TRACES_SAMPLER_ARG` | `always_on` | the sampler: `always_on` or `traceidratio` + ratio 0..1 |
| `OTEL_METRIC_EXPORT_INTERVAL_MS` | `60000` | the periodic metric reader's export interval (floor 1 s) |
| `OTEL_EXPORTER_OTLP_TIMEOUT_MS` | `10000` | the per-leg OTLP request timeout |
| `OTEL_SERVICE_NAME` | `erp-api` / `erp-worker` | the resource `service.name`; the default is the WORKER_MODE split — the ONE-image law's two planes stay distinguishable in the sink |
| `OTEL_DEPLOYMENT_ENVIRONMENT` | unset | the `deployment.environment.name` resource attribute (staging/production) |

The name contract (metrics.ts's own law): every exported metric is
`erp_<module>_<name>_<unit>` — the SAME names the in-process registry already uses
(the in-app SLO screen at `GET /api/v1/platform/slo` keeps its own reader, untouched;
ONE source of truth, no dual-write).
