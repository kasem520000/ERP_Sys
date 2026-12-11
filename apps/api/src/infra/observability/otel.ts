import { metrics, trace } from "@opentelemetry/api";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { AlwaysOnSampler, ParentBasedSampler, TraceIdRatioBasedSampler, type Sampler } from "@opentelemetry/sdk-trace";
import { NodeSDK } from "@opentelemetry/sdk-node";

import { env, type Env } from "../../config/env";
import { logger } from "./logger";
import { registerOtelMetricsBridge } from "./otel-metrics-bridge";
import { processMetrics } from "./metrics";

/**
 * PHASE-059 (W-166 — T-14, D-16, dated 2026-12-11): THE OTLP EXPORTER
 * COMPLETION — the traces/metrics pipeline leg (PL-11; MONITORING §7; the
 * OBSERVABILITY §Tracing promise "export enabled when a backend is chosen"
 * resolves as THE OTLP STANDARD — no vendor contract beyond it, DR-003's
 * amendment).
 *
 * The registration path (the PHASE-002 seam's own deferred question — "the
 * 2.x SDK line removed the global provider setters"): `NodeSDK` is the
 * supported registration surface in the current line — it constructs the
 * providers and registers them on the global API itself; no global setter
 * is ever called from here.
 *
 * THE COMPATIBILITY FLOOR (the law carried from PHASE-002): OTEL_ENABLED=0
 * (the default) changes NOTHING — the api surface's default providers stay
 * inert, every instrumentation call site works, nothing is registered, the
 * pg driver is never patched. OTEL_ENABLED=1 WITHOUT an endpoint is the
 * honest degraded posture: a logged warning, no export, the boot never
 * fails (an observability gap must never take the platform down — the same
 * posture as the cache driver's degraded-mode breaker). OTEL_ENABLED=1 WITH
 * an endpoint boots the real wiring:
 *
 * - TRACES: BatchSpanProcessor → OTLPTraceExporter (OTLP/HTTP, the
 *   `/v1/traces` leg) with the resolved sampler (always_on | traceidratio
 *   via OTEL_TRACES_SAMPLER/_ARG) and the http + pg auto-instrumentations —
 *   the OBSERVABILITY §Tracing span chain (request → module service → … →
 *   SQL) spans for the two instrumented legs; the module-service leg rides
 *   the existing tracer() call sites.
 * - METRICS: PeriodicExportingMetricReader (OTEL_METRIC_EXPORT_INTERVAL_MS)
 *   → OTLPMetricExporter (the `/v1/metrics` leg) over the in-process
 *   registry bridge (otel-metrics-bridge — the SAME erp_ names, ONE source
 *   of truth, the in-app SLO screen untouched).
 * - RESOURCE: service.name = OTEL_SERVICE_NAME | (erp-api | erp-worker by
 *   WORKER_MODE — the ONE-image law's two planes stay distinguishable in
 *   the sink) + service.version + deployment.environment.name when set.
 *
 * `shutdownOtel()` flushes both legs (the BatchSpanProcessor's pending
 * batch + the reader's final collection) — the graceful-shutdown + spec
 * lever; idempotent.
 */

/** The exporter legs' URL suffixes (the OTLP/HTTP signal paths). */
const TRACES_PATH = "/v1/traces";
const METRICS_PATH = "/v1/metrics";

/** The API package version riding the resource (service.version). */
const SERVICE_VERSION = "0.1.0";

/** The runtime state, surfaced for the spec + the health plane. */
export type OtelRuntimeState = "disabled" | "no-endpoint" | "exporting" | "shutdown";

export interface OtelConfig {
  readonly enabled: boolean;
  /** The OTLP traces endpoint (full URL); null → the no-endpoint posture. */
  readonly tracesEndpoint: string | null;
  /** The OTLP metrics endpoint (full URL); null → the no-endpoint posture. */
  readonly metricsEndpoint: string | null;
  /** OTLP request headers (the standard k=v list format, parsed). */
  readonly headers: Record<string, string>;
  readonly sampling: {
    readonly sampler: "always_on" | "traceidratio";
    /** The ratio for traceidratio; undefined for always_on. */
    readonly ratio: number | undefined;
  };
  /** The periodic metric reader's interval (ms). */
  readonly exportIntervalMs: number;
  /** The OTLP request timeout (ms). */
  readonly timeoutMs: number;
  /** The resource service.name. */
  readonly serviceName: string;
  /** The optional deployment.environment.name resource attribute. */
  readonly deploymentEnvironment: string | undefined;
}

/**
 * The standard OTEL_EXPORTER_OTLP_HEADERS list format parser
 * (`k1=v1,k2=v2` — W3C-style list entries, URL-decoded per entry, the
 * header value chars tolerated; empty/malformed entries are DROPPED with
 * nothing guessed — a malformed header config never breaks the boot).
 */
export function parseOtlpHeaders(raw: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {};
  if (raw === undefined || raw.trim() === "") {
    return headers;
  }
  for (const entry of raw.split(",")) {
    const equals = entry.indexOf("=");
    if (equals <= 0) {
      continue;
    }
    const key = entry.slice(0, equals).trim();
    const value = entry.slice(equals + 1).trim();
    if (key === "" || value === "") {
      continue;
    }
    try {
      headers[decodeURIComponent(key)] = decodeURIComponent(value);
    } catch {
      // Malformed percent-encoding — the entry is dropped, never fatal.
      continue;
    }
  }
  return headers;
}

/**
 * The signal-endpoint derivation (the OTLP spec's own semantics): a base
 * endpoint (`http://collector:4318`) gains the signal path; a full signal
 * URL (`…/v1/traces`) is respected verbatim. Returns null when unset or
 * not an http(s) URL (the honest degraded posture — never a guessed
 * endpoint).
 */
export function resolveOtlpSignalEndpoint(
  base: string | undefined,
  signalPath: string,
): string | null {
  if (base === undefined || base.trim() === "") {
    return null;
  }
  const trimmed = base.trim();
  if (!/^https?:\/\//.test(trimmed)) {
    return null;
  }
  if (trimmed.endsWith(signalPath)) {
    return trimmed;
  }
  return `${trimmed.replace(/\/+$/, "")}${signalPath}`;
}

/** The service-name law: the explicit override, else the WORKER_MODE split. */
export function resolveServiceName(
  workerMode: number,
  explicit: string | undefined,
): string {
  if (explicit !== undefined && explicit !== "") {
    return explicit;
  }
  return workerMode === 1 ? "erp-worker" : "erp-api";
}

/** The sampler resolution (always_on | traceidratio + ARG; default on). */
export function resolveSampler(config: OtelConfig["sampling"]): Sampler {
  if (config.sampler === "traceidratio") {
    const ratio = config.ratio ?? 1;
    return new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(ratio) });
  }
  return new ParentBasedSampler({ root: new AlwaysOnSampler() });
}

/** The env slice the config reads (the spec passes the same shape). */
export type OtelEnvSlice = Pick<
  Env,
  | "OTEL_ENABLED"
  | "OTEL_EXPORTER_OTLP_ENDPOINT"
  | "OTEL_EXPORTER_OTLP_HEADERS"
  | "OTEL_TRACES_SAMPLER"
  | "OTEL_TRACES_SAMPLER_ARG"
  | "OTEL_METRIC_EXPORT_INTERVAL_MS"
  | "OTEL_EXPORTER_OTLP_TIMEOUT_MS"
  | "OTEL_SERVICE_NAME"
  | "OTEL_DEPLOYMENT_ENVIRONMENT"
  | "WORKER_MODE"
>;

/** Build the resolved config from the parsed env (pure; the spec's lever). */
export function buildOtelConfig(source: OtelEnvSlice): OtelConfig {
  return {
    enabled: source.OTEL_ENABLED === 1,
    tracesEndpoint: resolveOtlpSignalEndpoint(source.OTEL_EXPORTER_OTLP_ENDPOINT, TRACES_PATH),
    metricsEndpoint: resolveOtlpSignalEndpoint(source.OTEL_EXPORTER_OTLP_ENDPOINT, METRICS_PATH),
    headers: parseOtlpHeaders(source.OTEL_EXPORTER_OTLP_HEADERS),
    sampling: {
      sampler: source.OTEL_TRACES_SAMPLER,
      ratio: source.OTEL_TRACES_SAMPLER_ARG,
    },
    exportIntervalMs: source.OTEL_METRIC_EXPORT_INTERVAL_MS,
    timeoutMs: source.OTEL_EXPORTER_OTLP_TIMEOUT_MS,
    serviceName: resolveServiceName(source.WORKER_MODE, source.OTEL_SERVICE_NAME),
    deploymentEnvironment: source.OTEL_DEPLOYMENT_ENVIRONMENT,
  };
}

let initialized = false;
let runtimeState: OtelRuntimeState = "disabled";
let activeSdk: NodeSDK | undefined;

/** The runtime state (the spec + health surfaces read this). */
export function otelRuntimeState(): OtelRuntimeState {
  return runtimeState;
}

/** Idempotent; the disabled default stays the validated no-op (PHASE-002). */
export function initOtel(configOverride?: Partial<OtelConfig>): void {
  if (initialized) {
    return;
  }
  initialized = true;
  const config: OtelConfig = { ...buildOtelConfig(env), ...configOverride };
  if (!config.enabled) {
    // No-op by configuration: the api surface stays usable (default
    // providers) so instrumentation calls need no feature flags.
    runtimeState = "disabled";
    return;
  }
  if (config.tracesEndpoint === null || config.metricsEndpoint === null) {
    // The honest degraded posture: enabled without a usable endpoint —
    // a WARN, no export, the boot continues (never a crash on a
    // telemetry gap).
    runtimeState = "no-endpoint";
    logger.warn(
      {
        module: "otel",
        action: "otel-no-endpoint",
        endpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT ?? null,
      },
      "OTEL_ENABLED=1 without a resolvable OTLP endpoint — telemetry stays in-process (no export); set OTEL_EXPORTER_OTLP_ENDPOINT",
    );
    return;
  }

  const resourceAttributes: Record<string, string> = {
    "service.name": config.serviceName,
    "service.version": SERVICE_VERSION,
  };
  if (config.deploymentEnvironment !== undefined) {
    resourceAttributes["deployment.environment.name"] = config.deploymentEnvironment;
  }

  const sdk = new NodeSDK({
    serviceName: config.serviceName,
    resource: resourceFromAttributes(resourceAttributes),
    traceExporter: new OTLPTraceExporter({
      url: config.tracesEndpoint,
      headers: config.headers,
      timeoutMillis: config.timeoutMs,
    }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: config.metricsEndpoint,
          headers: config.headers,
          timeoutMillis: config.timeoutMs,
        }),
        exportIntervalMillis: config.exportIntervalMs,
      }),
    ],
    sampler: resolveSampler(config.sampling),
    instrumentations: [new HttpInstrumentation(), new PgInstrumentation()],
  });
  sdk.start();
  activeSdk = sdk;
  runtimeState = "exporting";

  // The metrics bridge over the in-process registry (the same erp_ names —
  // the documented contract; the in-app SLO screen's own reader untouched).
  registerOtelMetricsBridge(metrics.getMeter(config.serviceName, SERVICE_VERSION), processMetrics);

  logger.info(
    {
      module: "otel",
      action: "otel-exporting",
      service_name: config.serviceName,
      traces_endpoint: config.tracesEndpoint,
      metrics_endpoint: config.metricsEndpoint,
      sampler: config.sampling.sampler,
      ratio: config.sampling.ratio ?? null,
      export_interval_ms: config.exportIntervalMs,
    },
    "OpenTelemetry OTLP export started (traces + metrics)",
  );
}

/**
 * Flush both legs and shut the SDK down (the graceful-shutdown lever; the
 * spec's determinism lever — the BatchSpanProcessor's pending batch is
 * force-exported). Idempotent; safe when never booted.
 */
export async function shutdownOtel(): Promise<void> {
  if (activeSdk !== undefined) {
    const sdk = activeSdk;
    activeSdk = undefined;
    await sdk.shutdown();
  }
  if (runtimeState === "exporting") {
    runtimeState = "shutdown";
  }
}

/**
 * The spec's own lever (the resetCacheForTests precedent): re-arm the
 * once-guard + the runtime state so one spec file can walk the disabled /
 * no-endpoint / exporting arms. Does NOT unregister global providers (the
 * api line has no global unsetters — once the live arm registers, it stays
 * for the process; the spec runs it LAST).
 */
export function resetOtelForTests(): void {
  initialized = false;
  activeSdk = undefined;
  runtimeState = "disabled";
}

/** Convenience accessor: the process tracer (no-op until export is enabled). */
export function tracer(): ReturnType<typeof trace.getTracer> {
  return trace.getTracer(resolveServiceName(env.WORKER_MODE, env.OTEL_SERVICE_NAME), SERVICE_VERSION);
}

/** Convenience accessor: the process meter (no-op until export is enabled). */
export function meter(): ReturnType<typeof metrics.getMeter> {
  return metrics.getMeter(resolveServiceName(env.WORKER_MODE, env.OTEL_SERVICE_NAME), SERVICE_VERSION);
}
