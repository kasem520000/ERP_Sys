import "reflect-metadata";

import { config as loadDotenv } from "dotenv";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { env } from "./config/env";
import { resolveEnvSecretRefs } from "./infra/secrets/secrets";
import { initOtel, shutdownOtel } from "./infra/observability/otel";
import { logger, childLogger } from "./infra/observability/logger";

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
 * - WORKER_MODE=0 → HTTP API + jobs client (compose `api` service).
 * - WORKER_MODE=1 → worker entrypoint of the same image (compose `worker`
 *   profile, ADR-0008): lifecycle hooks run, handlers register, no HTTP
 *   listen — the worker exits with the queue drain on SIGTERM.
 */
const bootstrapLog = childLogger({ module: "bootstrap" });

async function bootstrap(): Promise<void> {
  loadDotenv();
  await resolveEnvSecretRefs();
  initOtel();
  const app = await NestFactory.create(AppModule, { logger: false });
  app.enableShutdownHooks();
  if (env.WORKER_MODE === 0) {
    await app.listen(env.PORT);
    bootstrapLog.info({ action: "listening", port: env.PORT }, "erp-api listening");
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
    });
  }
}

bootstrap().catch((error: unknown) => {
  logger.fatal({ err: error }, "erp-api bootstrap failed");
  process.exitCode = 1;
});
