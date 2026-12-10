import { childLogger } from "../observability/logger";

import {
  type KnownSecretDriver,
  type SecretsPort,
  type SecretRef,
  SecretsNotFoundError,
  SecretsUnresolvableError,
} from "./secrets.port";

/**
 * PHASE-059 (W-160 — T-08, D-08, dated 2026-12-10; ADR-0021 §2): THE
 * ENV DRIVER — the standing fallback. `secretref://env/{NAME}`
 * materializes the environment variable NAME's value at boot: the
 * deployment that keeps its secrets in the environment (the
 * platform's whole standing posture — every existing key rides env
 * today) needs NO new infrastructure to name them through the
 * adapter plane.
 *
 * THE COMPATIBILITY FLOOR'S OWN DRIVER: always constructible (no
 * configuration), never degrades (the source is the process's own
 * environment). The source seam (constructor argument, default
 * `process.env`) is the tests' deterministic harness — the driver
 * reads through it verbatim, never caching: the boot walk is the
 * one resolution point, a restart the one pickup (the same law as
 * every other driver — the rotation runbook's §7 own letter).
 */

/** The source seam: a flat string map (the real driver's default: process.env). */
export type EnvSecretsSource = Record<string, string | undefined>;

export class EnvSecretsDriver implements SecretsPort {
  readonly driver: KnownSecretDriver = "env";

  constructor(private readonly source: EnvSecretsSource = process.env) {}

  async resolve(ref: SecretRef): Promise<string> {
    if (ref.field !== undefined) {
      throw new SecretsUnresolvableError(
        ref,
        "the env driver resolves the WHOLE variable; a #field selector is not valid on env refs",
      );
    }
    const value = this.source[ref.path];
    if (value === undefined) {
      throw new SecretsNotFoundError(ref, `the environment variable ${ref.path} is not set`);
    }
    childLogger({ module: "secrets-env" }).debug(
      { action: "resolve", name: ref.path },
      "secret resolved from the environment",
    );
    return value;
  }
}
