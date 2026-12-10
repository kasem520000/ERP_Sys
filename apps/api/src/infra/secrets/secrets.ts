import { type Env, env } from "../../config/env";
import { childLogger } from "../observability/logger";

import { EnvSecretsDriver, type EnvSecretsSource } from "./env-secrets.driver";
import { FileSecretsDriver } from "./file-secrets.driver";
import { VaultSecretsDriver } from "./vault-secrets.driver";
import { AwsSmSecretsDriver } from "./awssm-secrets.driver";
import {
  isSecretRef,
  KNOWN_SECRET_DRIVERS,
  parseSecretRef,
  type SecretsPort,
  SecretsCircularConfigError,
  SecretsParseError,
  type SecretRef,
} from "./secrets.port";

/**
 * PHASE-059 (W-160 — T-08, D-08, dated 2026-12-10; ADR-0021 §2): THE
 * SECRETS RESOLUTION — the boot-time reference walk. Called ONCE at
 * bootstrap (main.ts, before the app's first consumer reads the env
 * container): every STRING-typed env value that IS a `secretref://`
 * reference is materialized into the container through its named
 * driver's port; plain values pass through UNTOUCHED (the
 * compatibility floor — a deployment with zero references boots
 * byte-identically to the standing behavior, proven in the specs).
 *
 * THE DRIVER RESOLUTION LAW (the registry, built at boot from the
 * typed env container):
 * - `env`  — ALWAYS constructed (the standing fallback; no config).
 * - `file` — constructed only when SECRETS_VAULT_FILE is set (the
 *   sealed local vault file — the dev/test harness); unreadable or
 *   not a flat string map fails the BOOT (the env contract's own
 *   fail-fast rule).
 * - `vault` — constructed only when VAULT_ADDR and VAULT_TOKEN are
 *   BOTH set; ONE without the other is a typed config error at
 *   boot (a half-configured store is a config error, never a
 *   silently degraded driver).
 * - `awssm` — always constructible (the client is lazy; the SDK's
 *   own credential chain resolves at CALL time; AWS_SM_REGION only
 *   overrides the region when the chain's default differs).
 *
 * THE CIRCULARITY GUARD: the resolver's own configuration keys
 * (SECRETS_VAULT_FILE · VAULT_ADDR · VAULT_TOKEN · AWS_SM_REGION)
 * must never themselves be references — the guard throws
 * SecretsCircularConfigError BEFORE the first store call (a store
 * reachable only through a secret it holds is a boot loop).
 *
 * THE ONE-LEVEL LAW: a resolved value that is ITSELF a reference
 * is a typed refusal (SecretsParseError naming the key) — the
 * reference grammar names a STORE, never a chain; an aliasing
 * chain would let a rotation's drift hide one hop deep (the same
 * drift law that forbids the silent env fallback on the store
 * drivers).
 *
 * THE VALUE DISCIPLINE: the boot log line records the resolved KEY
 * NAMES and the count, never the values (the logger's own law —
 * the secrets never ride the logs).
 *
 * THE TEST SEAMS (the deterministic-harness law): the registry is
 * injectable (`ports` overrides the construction), the source
 * container injectable (`container`), and `resetSecretsForTests`
 * clears the cached registry — the same shape as the cache
 * resolution's own seams (W-158).
 */

/** The resolver's own configuration keys (the circularity guard's set). */
const RESOLVER_CONFIG_KEYS = [
  "SECRETS_VAULT_FILE",
  "VAULT_ADDR",
  "VAULT_TOKEN",
  "AWS_SM_REGION",
] as const;

const log = childLogger({ module: "secrets" });

/** The resolved registry: one port per configured driver, keyed by driver name. */
export type SecretsRegistry = ReadonlyMap<string, SecretsPort>;

/** The registry build's config source (the typed env container is the default). */
export interface SecretsRegistryConfig {
  readonly SECRETS_VAULT_FILE?: string;
  readonly VAULT_ADDR?: string;
  readonly VAULT_TOKEN?: string;
  readonly AWS_SM_REGION?: string;
}

/** The awssm sender seam (the spec's recording fake). */
export type { AwsSmSender } from "./awssm-secrets.driver";

/**
 * Build the driver registry from the configuration. The env driver
 * always; file/vault config-gated (their construction validates —
 * the fail-fast law); awssm always constructible (lazy client).
 */
export function buildSecretsRegistry(
  config: SecretsRegistryConfig,
  overrides?: Partial<Record<(typeof KNOWN_SECRET_DRIVERS)[number], SecretsPort>>,
): SecretsRegistry {
  const registry = new Map<string, SecretsPort>();
  const envPort = overrides?.env ?? new EnvSecretsDriver(process.env);
  registry.set("env", envPort);
  const filePort =
    overrides?.file ??
    (config.SECRETS_VAULT_FILE !== undefined ? new FileSecretsDriver(config.SECRETS_VAULT_FILE) : undefined);
  if (filePort !== undefined) {
    registry.set("file", filePort);
  }
  const vaultPort =
    overrides?.vault ??
    (config.VAULT_ADDR !== undefined || config.VAULT_TOKEN !== undefined
      ? new VaultSecretsDriver(config.VAULT_ADDR ?? "", config.VAULT_TOKEN ?? "")
      : undefined);
  if (vaultPort !== undefined) {
    registry.set("vault", vaultPort);
  }
  const awssmPort = overrides?.awssm ?? new AwsSmSecretsDriver(config.AWS_SM_REGION);
  registry.set("awssm", awssmPort);
  return registry;
}

/** The boot-time cached registry (the process's own one resolution point). */
let cachedRegistry: SecretsRegistry | undefined;

/** The cached registry accessor (built once per process from the live env). */
export function secretsRegistry(): SecretsRegistry {
  if (cachedRegistry === undefined) {
    cachedRegistry = buildSecretsRegistry(env);
  }
  return cachedRegistry;
}

/** The test lever: clear the cached registry (the fresh-boot law). */
export function resetSecretsForTests(): void {
  cachedRegistry = undefined;
}

/**
 * Resolve ONE reference through the registry: the route by driver,
 * the honest unknown-driver refusal (a ref that passed the grammar
 * but names an unconfigured driver — the file driver without
 * SECRETS_VAULT_FILE, the vault driver without VAULT_ADDR — is a
 * CONFIG error surfaced at boot, never a silent miss).
 */
export async function resolveSecretRef(
  ref: SecretRef,
  registry: SecretsRegistry = secretsRegistry(),
): Promise<string> {
  const port = registry.get(ref.driver);
  if (port === undefined) {
    const reason =
      ref.driver === "file"
        ? "SECRETS_VAULT_FILE is not set (the file driver is not configured)"
        : ref.driver === "vault"
          ? "VAULT_ADDR/VAULT_TOKEN are not set (the vault driver is not configured)"
          : "the driver is not configured";
    throw new SecretsParseError(
      `secretref://${ref.driver}/${ref.path}`,
      `${reason} — set the driver's configuration or use secretref://env/… (the standing fallback)`,
    );
  }
  return port.resolve(ref);
}

/**
 * THE ONE-LEVEL GUARD: a resolved value that is itself a reference
 * is a typed refusal naming the env key (the aliasing chain is a
 * drift-hiding smell — the one-level law).
 */
function assertResolvedPlain(value: string, ref: SecretRef, key: string): string {
  if (isSecretRef(value)) {
    throw new SecretsParseError(
      value,
      `the reference for ${key} resolved to ANOTHER reference (the one-level law: name the store, never a chain)`,
    );
  }
  void ref;
  return value;
}

/**
 * The pure resolution walk over a flat string source: every value
 * that IS a reference resolves through the registry; plain values
 * pass through UNTOUCHED (the compatibility floor's own function).
 * Returns the resolved map (the caller merges); fails fast on the
 * FIRST unresolvable reference — the error names the env KEY (the
 * operator's own next step readable in the message).
 */
export async function resolveSecretRefs(
  source: EnvSecretsSource,
  registry: SecretsRegistry,
): Promise<Record<string, string>> {
  const resolved: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || !isSecretRef(value)) {
      continue; // The compatibility floor: plain values never enter the walk.
    }
    const ref = parseSecretRef(value);
    const materialized = await resolveSecretRef(ref, registry);
    resolved[key] = assertResolvedPlain(materialized, ref, key);
  }
  return resolved;
}

/**
 * THE BOOT WALK — materialize every reference in the typed env
 * container. Called once from bootstrap (main.ts) BEFORE the app's
 * first consumer: the container's STRING-typed keys are walked (a
 * reference in a numeric/boolean key already failed the zod parse
 * at import — the env contract's own gate, documented at the
 * port).
 *
 * The circularity guard runs FIRST (the resolver's own config keys
 * must be plain); the boot log line carries the resolved KEY NAMES
 * and the count, never the values.
 */
export async function resolveEnvSecretRefs(
  container: Env = env,
  registry: SecretsRegistry = secretsRegistry(),
): Promise<string[]> {
  for (const configKey of RESOLVER_CONFIG_KEYS) {
    const value = process.env[configKey];
    if (value !== undefined && isSecretRef(value)) {
      throw new SecretsCircularConfigError(configKey);
    }
  }
  const stringSource: Record<string, string | undefined> = {};
  for (const key of Object.keys(container) as (keyof Env)[]) {
    const value = container[key];
    if (typeof value === "string") {
      stringSource[key] = value;
    }
  }
  const resolved = await resolveSecretRefs(stringSource, registry);
  for (const [key, value] of Object.entries(resolved)) {
    (container as Record<string, unknown>)[key] = value;
  }
  const resolvedKeys = Object.keys(resolved);
  if (resolvedKeys.length > 0) {
    log.info(
      { action: "secrets-resolved", keys: resolvedKeys, count: resolvedKeys.length },
      "secret references resolved at boot",
    );
  }
  return resolvedKeys;
}
