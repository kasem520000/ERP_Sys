import "reflect-metadata";

import { config as loadDotenv } from "dotenv";
import { NestFactory } from "@nestjs/core";
import { WsAdapter } from "@nestjs/platform-ws";

import { AppModule } from "./app.module";
import { env } from "./config/env";
import { resolveEnvSecretRefs } from "./infra/secrets/secrets";
import { initOtel, shutdownOtel } from "./infra/observability/otel";
import { logger, childLogger } from "./infra/observability/logger";
import { getPool } from "./infra/db/client";
import { startRealtimeBridge, stopRealtimeBridge } from "./infra/realtime/notify";

/**
 * PHASE-002 bootstrap (ADR-0001 modular monolith):
 * - `.env` is loaded when present (compose/dev convenience; no-op otherwise).
 * - PHASE-059 (W-160 — T-08, D-08; ADR-0021 §2): the boot-time
 *   `secretref://` walk runs BEFORE the app's first consumer reads
 *   the env container — every reference materializes through its
 *   named driver (env/file/vault/awssm), a plain value NEVER changes
 *   behavior (the compatibility floor), an unresolvable reference
 *   fails the boot with the env KEY named (never a silently empty
 *   secret).
 * - OpenTelemetry registers its no-op providers before anything else
 *   (PHASE-059 W-166: OTEL_ENABLED=1 + an OTLP endpoint boots the real
 *   OTLP export — traces + metrics, MONITORING §7; the termination
 *   signals flush both legs best-effort alongside Nest's own shutdown
 *   hooks — the batch's pending spans + the reader's final collection,
 *   bounded by the exporter timeout).
 * - PHASE-062 (W-220 — T-12, D-11; TB-05/UX-07): the WS ADAPTER mounts
 *   on the SAME HTTP server (the realtime gateway's /realtime upgrade
 *   path — one port, one process, never a second listener) and the
 *   LISTEN BRIDGE attaches the API process to the erp_realtime channel
 *   (the cross-process fan-out substrate — worker-side publishes reach
 *   the connected sockets through Postgres NOTIFY; a failed bridge
 *   start degrades to the polling fallback, never a boot failure).
 * - WORKER_MODE=0 → HTTP API + jobs client (compose `api` service).
 * - WORKER_MODE=1 → worker entrypoint of the same image (compose `worker`
 *   profile, ADR-0008): lifecycle hooks run, handlers register, no HTTP
 *   listen — the worker exits with the queue drain on SIGTERM. The WS
 *   gateway + the bridge ride the HTTP process only (the worker
 *   publishes NOTIFY events; it never holds sockets).
 */
const bootstrapLog = childLogger({ module: "bootstrap" });

async function bootstrap(): Promise<void> {
  loadDotenv();
  await resolveEnvSecretRefs();
  initOtel();
  const app = await NestFactory.create(AppModule, { logger: false });
  app.enableShutdownHooks();
  // PHASE-062 (W-220): the ws adapter BEFORE listen — the gateway's
  // server binds the app's own HTTP server upgrade path.
  app.useWebSocketAdapter(new WsAdapter(app));
  if (env.WORKER_MODE === 0) {
    await app.listen(env.PORT);
    bootstrapLog.info({ action: "listening", port: env.PORT }, "erp-api listening");
    // The bridge AFTER listen (the sockets' own process) — degraded:
    // a failure logs and the polling fallback stays the floor.
    await startRealtimeBridge(getPool()).catch((error: unknown) => {
      bootstrapLog.warn({ err: error }, "realtime bridge degraded (polling fallback active)");
    });
  } else {
    await app.init();
    bootstrapLog.info({ action: "worker-mode" }, "erp-api worker initialized (no HTTP listener)");
  }
  // PHASE-059 (W-166 — T-14): the OTLP flush on the termination signals —
  // coexists with Nest's own shutdown-hook listeners (enableShutdownHooks
  // registers its set; this one drains the telemetry). Best-effort, bounded
  // by the exporter timeout; the once-guard keeps double signals idempotent.
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      void shutdownOtel();
      void stopRealtimeBridge();
    });
  }
}

bootstrap().catch((error: unknown) => {
  logger.fatal({ err: error }, "erp-api bootstrap failed");
  process.exitCode = 1;
});
