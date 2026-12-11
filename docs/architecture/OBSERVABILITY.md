# Observability

> **Status:** STABLE · **Owner:** Platform Architecture · **Updated:** 2026-12-11 (PHASE-059 T-14 — §Tracing + §Metrics: the OTLP exporter completion, DR-003's amendment)

## Principles

1. Tenant-aware by default, privacy-safe by construction: every log line carries
   `tenant_id` + `correlation_id`; no PII, no secrets, no full document payloads.
2. Health, logs, metrics, and traces are wired from PHASE-001 onward — observability is
   a phase exit criterion, not a GA-afterthought (directive §16).
3. Alerts point to runbooks ([../operations/TROUBLESHOOTING.md](../operations/TROUBLESHOOTING.md)).

## Structured logging

- Library: `pino` (API + workers + web). JSON to stdout; sinks collect per environment.
- Mandatory fields: `ts`, `level`, `correlation_id`, `tenant_id` (when in tenant scope),
   `module`, `action`, `duration_ms` (where relevant), `error.code` (never raw stack in
   prod-logged user requests; stacks go to the error tracker).
- Request correlation: BFF/API generates `correlation_id` (or accepts incoming
   `X-Request-Id` validated as UUID); propagated to jobs via job payload; returned in
   responses and error envelopes ([../api/ERROR_MODEL.md](../api/ERROR_MODEL.md)) — so
   users can quote an id to support.
- Redaction: a centralized serializer allow-lists fields; unknown objects are serialized
   with keys only (`[REDACTED-OBJECT]`) — fail-closed against accidental PII.

## Health & readiness

- `GET /health/live` (process up) and `GET /health/ready` (DB round-trip + migration
   state + job queue liveness) — used by LB and deploy gates.
- Worker heartbeat row; stale heartbeat pages on-call.

## Metrics (initial set)

| Area | Metrics |
|------|---------|
| HTTP | request count/latency by route, status; p95/p99 vs NFR-006 |
| Domain | documents posted/min by type, posting failures by invariant, sync push success/latency |
| Jobs | queue depth, attempts, dead-letter count per category |
| DB | connection pool saturation, slow queries (>250ms), cache hit ratio |
| Business SLO | failed logins spike, tenant suspension events, RLS denial counts (should be 0 in normal traffic — anything > 0 is investigated) |

Collection: Prometheus-style exporter endpoint initially; vendor-agnostic metric naming
(`erp_<module>_<name>_<unit>`). **The OTLP exporter landed 2026-12-11 (PHASE-059 T-14):**
the metrics leg rides the periodic OTLP/HTTP reader over the in-process registry
bridge — the SAME names, ONE source of truth (the in-app SLO screen keeps its own
reader); the definition files (dashboards + alert rules) ship in
[deploy/observability/](../../deploy/observability/), and the operating model is
[../operations/MONITORING.md](../operations/MONITORING.md) §7.

## Error tracking & alerting

- Sentry (or equivalent) with tenant tag (id only) + correlation id; source maps
  uploaded in CI.
- Alert routing: SLO burn alerts, dead-letter growth, RLS denials, backup job failure,
   migration failure, certificate-expiry (TLS + e-invoicing certs —
   [../localization/E_INVOICING_ARCHITECTURE.md](../localization/E_INVOICING_ARCHITECTURE.md)).

## Tracing

- OpenTelemetry SDK wired from PHASE-002; **the OTLP export completed 2026-12-11
  (PHASE-059 T-14)** — `OTEL_ENABLED=1` + `OTEL_EXPORTER_OTLP_ENDPOINT` boots the
  NodeSDK registration (BatchSpanProcessor → OTLP/HTTP traces) with the
  auto-instrumentation HTTP + pg legs — the promise this section carried since
  PHASE-002, now closed per the OTLP standard with **no vendor lock beyond it**
  (the collector/sink is the operator's choice; DR-003's amendment). Spans: request →
  module service → posting engine → SQL — the HTTP + pg legs instrumented, the module
  legs ride the standing `tracer()` call sites. The sampling, endpoint, and headers
  configuration rides the validated env contract (`OTEL_TRACES_SAMPLER`/`_ARG`,
  `OTEL_EXPORTER_OTLP_ENDPOINT`/`_HEADERS`); `OTEL_ENABLED=0` (the default) keeps the
  no-op posture unchanged — the instrumentation contract stays stable, and export is a
  configuration flip, never a code change.

## Audit vs telemetry

Audit events (`audit_events` table) are a **domain record**, not logs: immutable,
transactional, queryable by tenants/admins with permissions. Logs are operational and
ephemeral (retention 30d hot / 1y cold). Never rely on logs for financial audit.

## Dashboards & runbooks (built per phase)

- Phase adds dashboard: e.g., PHASE-007 adds "posting health" (invariant failures by
  rule), PHASE-020 adds "sync health" (push/pull success, conflicts by type).
- Every alert links a runbook section; runbooks live in [../operations/](../operations/MONITORING.md).
