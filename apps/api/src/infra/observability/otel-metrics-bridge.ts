import type { Meter } from "@opentelemetry/api";

import {
  METRIC_API_ERRORS_TOTAL,
  METRIC_API_REQUEST_DURATION_MS,
  METRIC_API_REQUEST_OVER_BUDGET_TOTAL,
  METRIC_API_REQUESTS_TOTAL,
  METRIC_BACKUPS_RESTORE_SMOKE_ATTEMPTS_TOTAL,
  METRIC_BACKUPS_RESTORE_SMOKE_SUCCESS_TOTAL,
  METRIC_POSTING_ATTEMPTS_TOTAL,
  METRIC_POSTING_DURATION_MS,
  METRIC_POSTING_FAILURES_TOTAL,
  METRIC_POSTING_INVARIANT_FAILURES_TOTAL,
  METRIC_POSTING_SUCCESS_TOTAL,
  METRIC_REPORTING_RENDER_ATTEMPTS_TOTAL,
  METRIC_REPORTING_RENDER_DURATION_MS,
  METRIC_REPORTING_RENDER_OVER_BUDGET_TOTAL,
  METRIC_REPORTING_RENDER_SUCCESS_TOTAL,
  METRIC_SYNC_PUSH_ATTEMPTS_TOTAL,
  METRIC_SYNC_PUSH_DEFERRED_TOTAL,
  METRIC_SYNC_PUSH_SUCCESS_TOTAL,
  ROUTE_GROUPS,
  type MetricsRegistry,
} from "./metrics";

/**
 * PHASE-059 (W-166 — T-14, D-16): THE METRICS BRIDGE — the OTLP metric
 * export leg over the in-process registry (the documented contract, metrics.ts
 * header: "the OTel exporter swap picks the SAME names up"): observable
 * instruments registered on the SDK's MeterProvider that read the registry's
 * CUMULATIVE counters at every collection interval and observe them onto the
 * OTLP wire — ONE source of truth (the registry keeps feeding the in-app SLO
 * screen at `GET /api/v1/platform/slo`, SF-024-021 — its readers are
 * untouched), zero dual-write (no second recording path, no drift risk), the
 * exact `erp_<module>_<name>_<unit>` names (MONITORING §1's vendor-agnostic
 * naming; never renamed without a docs pass).
 *
 * Honest window semantics carried to the wire: counters are cumulative for
 * the PROCESS LIFETIME (restart resets them — the registry's own law); the
 * latency series export as LastValue GAUGES per {route_group|template} ×
 * stat ∈ {p50, p95, p99} — the ring-sampler's recent-window percentile
 * (never a full-window histogram; no samples are re-observed, so no
 * double-count across intervals).
 *
 * Cardinality is BOUNDED BY CONSTRUCTION: the API plane is the eight
 * ROUTE_GROUPS × three stats; posting failures by error `code` (the
 * registry's own fixed code set); report renders by `class` (inline|job)
 * and by template id (the registry's own per-template series — the same
 * bound the in-app snapshot already carries).
 */

/** The stats exported per latency series (the §1 "p50/p95/p99" panel rows). */
export const LATENCY_STATS = ["p50", "p95", "p99"] as const;

/**
 * Register every observable instrument on the given meter. Called ONCE per
 * SDK boot (initOtel's own wiring — the meter belongs to the registered
 * MeterProvider; a bridge registered on the no-op meter exports nothing,
 * exactly the disabled posture).
 */
export function registerOtelMetricsBridge(meter: Meter, registry: MetricsRegistry): void {
  const requests = meter.createObservableCounter(METRIC_API_REQUESTS_TOTAL, {
    description: "API requests by route group (cumulative, process lifetime).",
  });
  requests.addCallback((observable) => {
    const { api } = registry.snapshot();
    for (const group of ROUTE_GROUPS) {
      observable.observe(api.requestsByGroup[group], { route_group: group });
    }
  });

  const errors = meter.createObservableCounter(METRIC_API_ERRORS_TOTAL, {
    description: "API 4xx/5xx errors by status class and route group (cumulative).",
  });
  errors.addCallback((observable) => {
    const { api } = registry.snapshot();
    for (const row of api.errors) {
      observable.observe(row.value, { class: row.statusClass, route_group: row.group });
    }
  });

  const overBudget = meter.createObservableCounter(METRIC_API_REQUEST_OVER_BUDGET_TOTAL, {
    description: "Requests whose duration exceeded the route group's NFR-006 budget.",
  });
  overBudget.addCallback((observable) => {
    const { api } = registry.snapshot();
    for (const group of ROUTE_GROUPS) {
      const value = api.overBudgetByGroup[group];
      if (value > 0) {
        observable.observe(value, { route_group: group });
      }
    }
  });

  const latency = meter.createObservableGauge(METRIC_API_REQUEST_DURATION_MS, {
    description:
      "Recent-window API latency percentiles per route group (ring-sampler LastValue, ms).",
  });
  latency.addCallback((observable) => {
    const { api } = registry.snapshot();
    for (const row of api.latencyByGroup) {
      if (row.stats.n === 0) {
        continue; // no data ≠ zero (the registry's percentile law)
      }
      for (const stat of LATENCY_STATS) {
        observable.observe(row.stats[stat], { route_group: row.group, stat });
      }
    }
  });

  const postingAttempts = meter.createObservableCounter(METRIC_POSTING_ATTEMPTS_TOTAL, {
    description: "Posting engine attempts (post + reverse; cumulative).",
  });
  postingAttempts.addCallback((observable) => {
    observable.observe(registry.snapshot().posting.attempts);
  });

  const postingSuccess = meter.createObservableCounter(METRIC_POSTING_SUCCESS_TOTAL, {
    description: "Completed postings (fresh + idempotent replay; cumulative).",
  });
  postingSuccess.addCallback((observable) => {
    observable.observe(registry.snapshot().posting.successes);
  });

  const postingFailures = meter.createObservableCounter(METRIC_POSTING_FAILURES_TOTAL, {
    description: "Thrown postings by error code (cumulative).",
  });
  postingFailures.addCallback((observable) => {
    for (const row of registry.snapshot().posting.failuresByCode) {
      observable.observe(row.value, { code: row.code });
    }
  });

  const invariantFailures = meter.createObservableCounter(METRIC_POSTING_INVARIANT_FAILURES_TOTAL, {
    description:
      "Zero-tolerance invariant-class engine failures (RISK-009; any occurrence is Sev-1).",
  });
  invariantFailures.addCallback((observable) => {
    observable.observe(registry.snapshot().posting.invariantFailures);
  });

  const postingLatency = meter.createObservableGauge(METRIC_POSTING_DURATION_MS, {
    description: "Recent-window posting engine-path latency percentiles (ms).",
  });
  postingLatency.addCallback((observable) => {
    const { posting } = registry.snapshot();
    if (posting.latency.n === 0) {
      return; // no data ≠ zero
    }
    for (const stat of LATENCY_STATS) {
      observable.observe(posting.latency[stat], { stat });
    }
  });

  const syncAttempts = meter.createObservableCounter(METRIC_SYNC_PUSH_ATTEMPTS_TOTAL, {
    description: "Terminal sync push attempts (accepted + rejected; cumulative).",
  });
  syncAttempts.addCallback((observable) => {
    observable.observe(registry.snapshot().syncPush.attempts);
  });

  const syncSuccess = meter.createObservableCounter(METRIC_SYNC_PUSH_SUCCESS_TOTAL, {
    description: "Accepted sync pushes (cumulative).",
  });
  syncSuccess.addCallback((observable) => {
    observable.observe(registry.snapshot().syncPush.successes);
  });

  const syncDeferred = meter.createObservableCounter(METRIC_SYNC_PUSH_DEFERRED_TOTAL, {
    description: "Deferred sync pushes (excluded from the success-rate denominator).",
  });
  syncDeferred.addCallback((observable) => {
    observable.observe(registry.snapshot().syncPush.deferred);
  });

  const smokeAttempts = meter.createObservableCounter(METRIC_BACKUPS_RESTORE_SMOKE_ATTEMPTS_TOTAL, {
    description: "Restore-smoke attempts (NO in-process producer — pipeline-fed; MONITORING §3 honest note).",
  });
  smokeAttempts.addCallback((observable) => {
    observable.observe(registry.snapshot().restoreSmoke.attempts);
  });

  const smokeSuccess = meter.createObservableCounter(METRIC_BACKUPS_RESTORE_SMOKE_SUCCESS_TOTAL, {
    description: "Successful restore smokes (NO in-process producer — pipeline-fed).",
  });
  smokeSuccess.addCallback((observable) => {
    observable.observe(registry.snapshot().restoreSmoke.successes);
  });

  const renderAttempts = meter.createObservableCounter(METRIC_REPORTING_RENDER_ATTEMPTS_TOTAL, {
    description: "Report renders by execution class (inline|job; cumulative).",
  });
  renderAttempts.addCallback((observable) => {
    for (const row of registry.snapshot().reporting.byClass) {
      observable.observe(row.attempts, { class: row.executionClass });
    }
  });

  const renderSuccess = meter.createObservableCounter(METRIC_REPORTING_RENDER_SUCCESS_TOTAL, {
    description: "Successful report renders by execution class (cumulative).",
  });
  renderSuccess.addCallback((observable) => {
    for (const row of registry.snapshot().reporting.byClass) {
      observable.observe(row.successes, { class: row.executionClass });
    }
  });

  const renderOverBudget = meter.createObservableCounter(METRIC_REPORTING_RENDER_OVER_BUDGET_TOTAL, {
    description: "Report renders exceeding the tier budget (T-04 budgets by class).",
  });
  renderOverBudget.addCallback((observable) => {
    for (const row of registry.snapshot().reporting.byClass) {
      if (row.overBudget > 0) {
        observable.observe(row.overBudget, { class: row.executionClass });
      }
    }
  });

  const renderLatency = meter.createObservableGauge(METRIC_REPORTING_RENDER_DURATION_MS, {
    description: "Recent-window report render latency percentiles per template (ms).",
  });
  renderLatency.addCallback((observable) => {
    for (const row of registry.snapshot().reporting.byTemplate) {
      if (row.stats.n === 0) {
        continue; // no data ≠ zero
      }
      for (const stat of LATENCY_STATS) {
        observable.observe(row.stats[stat], { template: row.template, stat });
      }
    }
  });
}
