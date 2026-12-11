import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  buildOtelConfig,
  initOtel,
  meter,
  otelRuntimeState,
  parseOtlpHeaders,
  resetOtelForTests,
  resolveOtlpSignalEndpoint,
  resolveSampler,
  resolveServiceName,
  shutdownOtel,
  tracer,
} from "./otel";
import { isConformantMetricName, processMetrics } from "./metrics";
import { env } from "../../config/env";

/**
 * PHASE-059 (W-166 — T-14, D-16) — THE OTEL COMPLETION spec:
 *  1. The pure config-resolution arms (endpoint derivation per the OTLP
 *     base-URL semantics, the standard headers list format, the service-name
 *     law, the sampler mapping).
 *  2. The compatibility floor: OTEL_ENABLED=0 (the default) registers
 *     NOTHING (the PHASE-002 posture unchanged); OTEL_ENABLED=1 without an
 *     endpoint is the honest degraded posture (a logged WARN, no export, no
 *     crash).
 *  3. THE LIVE RECEIVER ARM (the honest proof — never a configuration
 *     claim): a local OTLP/HTTP receiver fakes the collector; the real
 *     NodeSDK boots against it; a span emitted through the standing tracer()
 *     accessor AND registry-bridged metrics reach the wire — the exact
 *     OTLP/JSON payloads are decoded and asserted (service.name, the span
 *     name, the erp_ metric names — the name contract). Runs LAST (once the
 *     global providers register, they stay for the process — the api line
 *     has no global unsetters).
 */

afterEach(() => {
  // The state machine re-arms between arms; the live arm's shutdown is its
  // own final assertion step.
  resetOtelForTests();
});

describe("the OTLP signal-endpoint derivation (the base-URL semantics)", () => {
  it("derives both legs from a base endpoint (trailing slashes normalized)", () => {
    expect(resolveOtlpSignalEndpoint("http://collector:4318", "/v1/traces")).toBe(
      "http://collector:4318/v1/traces",
    );
    expect(resolveOtlpSignalEndpoint("http://collector:4318/", "/v1/metrics")).toBe(
      "http://collector:4318/v1/metrics",
    );
    expect(resolveOtlpSignalEndpoint("http://collector:4318///", "/v1/traces")).toBe(
      "http://collector:4318/v1/traces",
    );
  });

  it("respects a full signal URL verbatim (never double-appends)", () => {
    expect(resolveOtlpSignalEndpoint("https://otel.example.com/v1/traces", "/v1/traces")).toBe(
      "https://otel.example.com/v1/traces",
    );
  });

  it("returns null for unset / non-http values (never a guessed endpoint)", () => {
    expect(resolveOtlpSignalEndpoint(undefined, "/v1/traces")).toBeNull();
    expect(resolveOtlpSignalEndpoint("   ", "/v1/traces")).toBeNull();
    expect(resolveOtlpSignalEndpoint("collector:4318", "/v1/traces")).toBeNull();
    expect(resolveOtlpSignalEndpoint("ftp://collector", "/v1/traces")).toBeNull();
  });
});

describe("the OTLP headers list format (the standard k=v list)", () => {
  it("parses the standard comma list with trimming + percent-decoding (case preserved — no silent mutation)", () => {
    expect(parseOtlpHeaders("Authorization=Bearer t0k3n, x-tenant=sandbox")).toEqual({
      Authorization: "Bearer t0k3n",
      "x-tenant": "sandbox",
    });
    expect(parseOtlpHeaders("key=a%20b")).toEqual({ key: "a b" });
  });

  it("drops malformed entries, never throws (a bad header config never breaks the boot)", () => {
    expect(parseOtlpHeaders(undefined)).toEqual({});
    expect(parseOtlpHeaders("")).toEqual({});
    expect(parseOtlpHeaders("novalue,noequals=, =v, a=1, b=2")).toEqual({ a: "1", b: "2" });
    expect(parseOtlpHeaders("bad=%zz, good=ok")).toEqual({ good: "ok" });
  });
});

describe("the service-name law (the ONE-image law's two planes)", () => {
  it("splits by WORKER_MODE unless explicitly overridden", () => {
    expect(resolveServiceName(0, undefined)).toBe("erp-api");
    expect(resolveServiceName(1, undefined)).toBe("erp-worker");
    expect(resolveServiceName(1, "erp-api-eu-central")).toBe("erp-api-eu-central");
    expect(resolveServiceName(0, "")).toBe("erp-api"); // empty override ignored
  });
});

describe("buildOtelConfig (the resolved shape from the env slice)", () => {
  it("the disabled default: enabled=false, both endpoints null (env unset)", () => {
    const config = buildOtelConfig(env);
    expect(config.enabled).toBe(false);
    expect(config.tracesEndpoint).toBeNull();
    expect(config.metricsEndpoint).toBeNull();
    expect(config.sampling.sampler).toBe("always_on");
    expect(config.exportIntervalMs).toBe(60_000);
    expect(config.timeoutMs).toBe(10_000);
    expect(config.serviceName).toBe("erp-api");
  });

  it("the enabled shape: both legs derived from the base endpoint", () => {
    const config = buildOtelConfig({
      OTEL_ENABLED: 1,
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318",
      OTEL_EXPORTER_OTLP_HEADERS: "authorization=Bearer x",
      OTEL_TRACES_SAMPLER: "traceidratio",
      OTEL_TRACES_SAMPLER_ARG: 0.25,
      OTEL_METRIC_EXPORT_INTERVAL_MS: 30_000,
      OTEL_EXPORTER_OTLP_TIMEOUT_MS: 5_000,
      OTEL_SERVICE_NAME: "erp-api-staging",
      OTEL_DEPLOYMENT_ENVIRONMENT: "staging",
      WORKER_MODE: 0,
    });
    expect(config.enabled).toBe(true);
    expect(config.tracesEndpoint).toBe("http://collector:4318/v1/traces");
    expect(config.metricsEndpoint).toBe("http://collector:4318/v1/metrics");
    expect(config.headers).toEqual({ authorization: "Bearer x" });
    expect(config.sampling).toEqual({ sampler: "traceidratio", ratio: 0.25 });
    expect(config.exportIntervalMs).toBe(30_000);
    expect(config.timeoutMs).toBe(5_000);
    expect(config.serviceName).toBe("erp-api-staging");
    expect(config.deploymentEnvironment).toBe("staging");
  });

  it("a non-http endpoint degrades to the no-endpoint posture (never a guessed wire)", () => {
    const config = buildOtelConfig({
      OTEL_ENABLED: 1,
      OTEL_EXPORTER_OTLP_ENDPOINT: "not-a-url",
      OTEL_EXPORTER_OTLP_HEADERS: undefined,
      OTEL_TRACES_SAMPLER: "always_on",
      OTEL_TRACES_SAMPLER_ARG: undefined,
      OTEL_METRIC_EXPORT_INTERVAL_MS: 60_000,
      OTEL_EXPORTER_OTLP_TIMEOUT_MS: 10_000,
      OTEL_SERVICE_NAME: undefined,
      OTEL_DEPLOYMENT_ENVIRONMENT: undefined,
      WORKER_MODE: 0,
    });
    expect(config.enabled).toBe(true);
    expect(config.tracesEndpoint).toBeNull();
    expect(config.metricsEndpoint).toBeNull();
  });
});

describe("the sampler resolution (ParentBased over the two roots)", () => {
  it("always_on resolves a ParentBased(AlwaysOn) root", () => {
    const sampler = resolveSampler({ sampler: "always_on", ratio: undefined });
    expect(sampler).toBeDefined();
  });

  it("traceidratio resolves a ParentBased(TraceIdRatio) root with the ARG ratio (default 1)", () => {
    expect(resolveSampler({ sampler: "traceidratio", ratio: 0.25 })).toBeDefined();
    expect(resolveSampler({ sampler: "traceidratio", ratio: undefined })).toBeDefined();
  });
});

describe("the compatibility floor (the PHASE-002 posture unchanged)", () => {
  it("OTEL_ENABLED=0 (the env default): initOtel registers nothing — the disabled state", () => {
    initOtel();
    expect(otelRuntimeState()).toBe("disabled");
    // The api surface stays usable: the accessors hand out tracers/meters.
    expect(tracer()).toBeDefined();
    expect(meter()).toBeDefined();
  });

  it("OTEL_ENABLED=1 without an endpoint: the honest degraded posture — no export, no crash", () => {
    initOtel({ enabled: true });
    expect(otelRuntimeState()).toBe("no-endpoint");
  });

  it("the once-guard: a second init call is inert (idempotent boot)", () => {
    initOtel();
    initOtel({ enabled: true, tracesEndpoint: "http://127.0.0.1:9/v1/traces", metricsEndpoint: "http://127.0.0.1:9/v1/metrics" });
    expect(otelRuntimeState()).toBe("disabled");
  });
});

describe("THE LIVE RECEIVER ARM (the honest end-to-end proof)", () => {
  it(
    "the real OTLP export reaches the wire: the span through tracer() + the registry-bridged erp_ metrics, with service.name, the auth header, and the name contract",
    { timeout: 30_000 },
    async () => {
      // The local OTLP receiver (the deterministic-harness law — a plain
      // node:http fake, the W-160 vault-fake precedent).
      const received: { url: string; headers: http.IncomingHttpHeaders; body: Buffer }[] = [];
      const server = http.createServer((request, response) => {
        const chunks: Buffer[] = [];
        request.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });
        request.on("end", () => {
          received.push({
            url: request.url ?? "/",
            headers: request.headers,
            body: Buffer.concat(chunks),
          });
          response.writeHead(200, { "content-type": "application/json" });
          response.end(Buffer.alloc(0));
        });
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const port = (server.address() as AddressInfo).port;
      const base = `http://127.0.0.1:${port}`;

      try {
        // The explicit test config (the config-injection pattern — the
        // cache parity spec's own lever): enabled, both legs at the fake,
        // a bearer header, a fast interval, always_on.
        initOtel({
          enabled: true,
          tracesEndpoint: `${base}/v1/traces`,
          metricsEndpoint: `${base}/v1/metrics`,
          headers: { authorization: "Bearer w166-otel-proof" },
          exportIntervalMs: 1_000,
          timeoutMs: 5_000,
        });
        expect(otelRuntimeState()).toBe("exporting");

        // A span through the STANDING accessor (the instrumentation
        // contract unchanged for every call site).
        const span = tracer().startSpan("w166-otel-span-proof");
        span.setAttribute("otel.wave", "W-166");
        span.end();

        // Registry-bumped metrics (the recording API the domain wiring
        // already uses — the bridge observes them at the next interval).
        processMetrics.recordApiRequest("identity", "2xx", 42);
        processMetrics.recordPostingAttempt();
        processMetrics.recordPostingSuccess(7);

        // Await the metrics leg (the periodic reader's interval — poll,
        // bounded well under the test timeout).
        const deadline = Date.now() + 15_000;
        while (
          received.filter((row) => row.url === "/v1/metrics").length === 0 &&
          Date.now() < deadline
        ) {
          await new Promise((resolve) => setTimeout(resolve, 200));
        }

        // Flush both legs (the graceful-shutdown lever — the BatchSpanProcessor's
        // pending span force-exported).
        await shutdownOtel();
        expect(otelRuntimeState()).toBe("shutdown");

        const tracePosts = received.filter((row) => row.url === "/v1/traces");
        const metricPosts = received.filter((row) => row.url === "/v1/metrics");
        expect(tracePosts.length, "the /v1/traces POST arrived").toBeGreaterThan(0);
        expect(metricPosts.length, "the /v1/metrics POST arrived").toBeGreaterThan(0);

        // The TRACE payload: the OTLP/JSON wire decoded + asserted.
        const tracePayload = JSON.parse(tracePosts[0]!.body.toString("utf8")) as {
          resourceSpans?: {
            resource?: { attributes?: { key: string; value?: { stringValue?: string } }[] };
            scopeSpans?: { spans?: { name?: string }[] }[];
          }[];
        };
        expect(tracePosts[0]!.headers["content-type"]).toContain("application/json");
        expect(tracePosts[0]!.headers.authorization).toBe("Bearer w166-otel-proof");
        const traceResource = tracePayload.resourceSpans?.[0]?.resource?.attributes ?? [];
        const serviceName = traceResource.find((row) => row.key === "service.name")?.value
          ?.stringValue;
        expect(serviceName, "the resource carries service.name (the WORKER_MODE default)").toBe("erp-api");
        const spanNames = (tracePayload.resourceSpans?.[0]?.scopeSpans ?? []).flatMap(
          (scope) => (scope.spans ?? []).map((row) => row.name),
        );
        expect(spanNames).toContain("w166-otel-span-proof");

        // The METRIC payload: the registry-bridged erp_ names — THE NAME
        // CONTRACT (the exporter picks the SAME names up).
        const metricPayload = JSON.parse(metricPosts[0]!.body.toString("utf8")) as {
          resourceMetrics?: {
            resource?: { attributes?: { key: string; value?: { stringValue?: string } }[] };
            scopeMetrics?: { metrics?: { name?: string }[] }[];
          }[];
        };
        expect(metricPosts[0]!.headers["content-type"]).toContain("application/json");
        expect(metricPosts[0]!.headers.authorization).toBe("Bearer w166-otel-proof");
        const metricResource = metricPayload.resourceMetrics?.[0]?.resource?.attributes ?? [];
        expect(
          metricResource.find((row) => row.key === "service.name")?.value?.stringValue,
        ).toBe("erp-api");
        const metricNames = (metricPayload.resourceMetrics?.[0]?.scopeMetrics ?? []).flatMap(
          (scope) => (scope.metrics ?? []).map((row) => row.name ?? ""),
        );
        expect(metricNames).toContain("erp_api_requests_total");
        expect(metricNames).toContain("erp_posting_attempts_total");
        for (const name of metricNames) {
          // The exported surface conforms to MONITORING §1 naming.
          expect(isConformantMetricName(name), `exported metric name ${name}`).toBe(true);
        }

        // Shutdown idempotence (the once-guard on the flush lever).
        await expect(shutdownOtel()).resolves.toBeUndefined();
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    },
  );
});
