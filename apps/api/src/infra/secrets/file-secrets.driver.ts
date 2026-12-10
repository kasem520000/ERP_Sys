import { readFileSync } from "node:fs";

import { childLogger } from "../observability/logger";

import {
  type KnownSecretDriver,
  SecretsDriverConfigError,
  type SecretsPort,
  type SecretRef,
  SecretsNotFoundError,
} from "./secrets.port";

/**
 * PHASE-059 (W-160 — T-08, D-08, dated 2026-12-10; ADR-0021 §2): THE
 * FILE DRIVER — the sealed local vault file, THE DEV/TEST HARNESS.
 * `secretref://file/{key}` materializes the key's value from a flat
 * JSON string map at SECRETS_VAULT_FILE (the dev/test deployments
 * that keep secrets off the environment without standing up a
 * store; production rides vault/awssm — the runbook's own scope
 * table).
 *
 * THE SEALING DISCIPLINE (documented, enforced where the platform
 * can): the file is a flat JSON object of string→string, owned by
 * the deploying user, mode 0600, NEVER committed (the .env
 * precedent's own class — `check-history-secrets` guards the
 * history), never logged. The driver's construction validates the
 * SHAPE strictly: unreadable (absent, wrong permissions, encoding)
 * or unparseable (not JSON, not a flat string map) fails at BOOT
 * with SecretsDriverConfigError — the env contract's own rule (never
 * silently coerced).
 *
 * THE SNAPSHOT LAW: the driver reads the file ONCE at construction
 * (the boot's own moment) and serves from the snapshot — the
 * restart IS the pickup; there is no live file watching. The
 * rotation drill proves exactly this law: the value rotates in the
 * file, the NEXT boot serves the new value, the OLD value is gone
 * everywhere (the store's history scope is the store's own — the
 * retired value never lingers in a process).
 */
export class FileSecretsDriver implements SecretsPort {
  readonly driver: KnownSecretDriver = "file";

  private readonly record: ReadonlyMap<string, string>;

  constructor(readonly vaultFilePath: string) {
    this.record = FileSecretsDriver.load(vaultFilePath);
  }

  private static load(vaultFilePath: string): ReadonlyMap<string, string> {
    let raw: string;
    try {
      raw = readFileSync(vaultFilePath, "utf8");
    } catch (cause) {
      throw new SecretsDriverConfigError(
        "file",
        `cannot read the vault file ${vaultFilePath} (${(cause as Error).message})`,
      );
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      throw new SecretsDriverConfigError("file", `the vault file ${vaultFilePath} is not valid JSON`);
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new SecretsDriverConfigError(
        "file",
        `the vault file ${vaultFilePath} must be a flat JSON object of string keys to string values`,
      );
    }
    const record = new Map<string, string>();
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== "string") {
        throw new SecretsDriverConfigError(
          "file",
          `the vault file ${vaultFilePath} key ${key} carries a non-string value (the flat string-map law)`,
        );
      }
      record.set(key, value);
    }
    childLogger({ module: "secrets-file" }).debug(
      { action: "loaded", keys: record.size, path: vaultFilePath },
      "file vault loaded at boot",
    );
    return record;
  }

  async resolve(ref: SecretRef): Promise<string> {
    const value = this.record.get(ref.path);
    if (value === undefined) {
      throw new SecretsNotFoundError(ref, `no key ${ref.path} in the vault file`);
    }
    return value;
  }
}
