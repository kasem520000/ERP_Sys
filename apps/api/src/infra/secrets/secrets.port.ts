import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-160 — T-08, CR-29, D-08, dated 2026-12-10; ADR-0021 §2):
 * THE SECRETS PORT — the platform's one secret-reference contract: a
 * `SecretsPort` resolves `secretref://` references at BOOT (the env
 * values may carry a reference INSTEAD of a plain value; the
 * boot walk materializes every reference into the parsed env
 * container before the app's first consumer reads it).
 *
 * THE REFERENCE GRAMMAR: `secretref://{driver}/{path}[#{field}]`
 * - `secretref://env/{NAME}`            — the standing fallback: the
 *   value of the environment variable NAME (always available, never
 *   configured — the compatibility floor's own driver).
 * - `secretref://file/{key}`            — the sealed local vault file
 *   (SECRETS_VAULT_FILE): a flat JSON string map, 0600, never
 *   committed — THE DEV/TEST HARNESS (the deterministic-harness law:
 *   tests prove this mode end-to-end; production rides vault/awssm).
 * - `secretref://vault/{mount}/{path}[#{field}]` — the KV v2 HTTP API
 *   (VAULT_ADDR + VAULT_TOKEN; fetch + token, NO vendor SDK):
 *   GET {addr}/v1/{mount}/data/{path} → data.data[field ?? "value"]
 *   (the /data/ infix is the KV v2 API's own law).
 * - `secretref://awssm/{secretId}[#{field}]` — AWS Secrets Manager
 *   (@aws-sdk/client-secrets-manager, the S3 client precedent):
 *   GetSecretValue(secretId); the field (when present) selects one
 *   key from a JSON SecretString, absent = the whole SecretString.
 *
 * THE HONEST LAWS (each proven in this wave's specs):
 * - THE COMPATIBILITY FLOOR: a plain value NEVER changes behavior —
 *   only a `secretref://` value triggers resolution (D-08's letter:
 *   «NO existing env-based configuration changes behavior»).
 * - FAIL-FAST AT BOOT: an unresolvable reference fails the boot with
 *   a typed error naming the env KEY — never a silently empty secret
 *   (an empty secret is a live credential failure at 3 a.m., the
 *   class the fail-fast law exists to prevent).
 * - THE CIRCULARITY GUARD: the resolver's own configuration keys
 *   (SECRETS_VAULT_FILE · VAULT_ADDR · VAULT_TOKEN · AWS_SM_REGION)
 *   must NEVER themselves be references — a secret store reachable
 *   only through a secret it holds is a boot loop; the typed
 *   refusal is SecretsCircularConfigError.
 * - References live in STRING-typed env keys only: a reference in a
 *   numeric/boolean key fails the zod parse BEFORE the resolution
 *   walk ever sees it (the env contract's own gate — documented,
 *   never worked around).
 * - THE VALUE DISCIPLINE: resolved values are never logged (the boot
 *   log records the KEY NAMES and the count, never the material).
 */

/** The one prefix every reference carries (the grammar's own gate). */
export const SECRET_REF_PREFIX = "secretref://";

/** The reference's own shape (driver + path + the optional field). */
export interface SecretRef {
  /** One of the KNOWN_SECRET_DRIVERS (the router's key). */
  readonly driver: string;
  /** The driver-specific selector (env var name · vault-file key · KV v2 mount+path · the SM secret id). */
  readonly path: string;
  /** The field within a multi-value record (vault KV v2 · awssm JSON). */
  readonly field?: string;
}

/** The registry's own route set (a reference naming anything else is a parse error). */
export const KNOWN_SECRET_DRIVERS = ["env", "file", "vault", "awssm"] as const;

export type KnownSecretDriver = (typeof KNOWN_SECRET_DRIVERS)[number];

/** A malformed or unknown-driver reference (the grammar's typed refusal). */
export class SecretsParseError extends DomainError {
  constructor(value: string, reason: string) {
    super(
      "platform/secrets-ref-invalid",
      `invalid secret reference ${value}: ${reason}`,
      { value, reason },
    );
  }
}

/** A driver whose configuration key is set but incomplete/wrong (fail-fast at construction). */
export class SecretsDriverConfigError extends DomainError {
  constructor(driver: string, message: string) {
    super(`platform/secrets-driver-unconfigured`, `${driver} driver: ${message}`, {
      driver,
    });
  }
}

/** The honest not-found (the A7 class — names the ref, never invents a default). */
export class SecretsNotFoundError extends DomainError {
  constructor(ref: SecretRef, where: string) {
    super("platform/secrets-not-found", `secret ${formatSecretRef(ref)} not found (${where})`, {
      driver: ref.driver,
      path: ref.path,
      field: ref.field,
    });
  }
}

/** The store answered but could not serve (HTTP failure · malformed record · network). */
export class SecretsUnresolvableError extends DomainError {
  constructor(ref: SecretRef, cause: string, extra?: Record<string, unknown>) {
    super("platform/secrets-unresolvable", `secret ${formatSecretRef(ref)} unresolvable: ${cause}`, {
      driver: ref.driver,
      path: ref.path,
      field: ref.field,
      ...extra,
    });
  }
}

/** The circularity guard's typed refusal (the resolver's own config riding a reference). */
export class SecretsCircularConfigError extends DomainError {
  constructor(key: string) {
    super(
      "platform/secrets-circular-config",
      `resolver configuration key ${key} must be a plain value, never a secretref:// reference`,
      { key },
    );
  }
}

/** The reference grammar's own gate (the compatibility floor: only refs trigger resolution). */
export function isSecretRef(value: string): boolean {
  return value.startsWith(SECRET_REF_PREFIX);
}

/** Format a ref back to its wire shape (error messages + the drill's evidence lines). */
export function formatSecretRef(ref: SecretRef): string {
  const base = `${SECRET_REF_PREFIX}${ref.driver}/${ref.path}`;
  return ref.field === undefined ? base : `${base}#${ref.field}`;
}

/**
 * Parse one reference: `secretref://{driver}/{path}[#{field}]`.
 * The manual split (never the URL parser): the grammar is our own
 * law — driver to the first `/`, path the remainder, field after
 * `#` — and a path may contain `/` (the KV v2 mount + the SM id
 * both do).
 *
 * The typed refusals: empty driver · empty path (the driver must
 * have a selector) · an unknown driver (the KNOWN_SECRET_DRIVERS
 * route set — a typo like `secretref://vault2/x` fails HERE, at
 * boot, not at first use).
 */
export function parseSecretRef(value: string): SecretRef {
  if (!isSecretRef(value)) {
    throw new SecretsParseError(value, "missing the secretref:// prefix");
  }
  const body = value.slice(SECRET_REF_PREFIX.length);
  const hashAt = body.indexOf("#");
  const field = hashAt >= 0 ? body.slice(hashAt + 1) : undefined;
  const driverAndPath = hashAt >= 0 ? body.slice(0, hashAt) : body;
  const slashAt = driverAndPath.indexOf("/");
  const driver = slashAt >= 0 ? driverAndPath.slice(0, slashAt) : "";
  const path = slashAt >= 0 ? driverAndPath.slice(slashAt + 1) : "";
  if (driver === "" || path === "") {
    throw new SecretsParseError(value, "the grammar is secretref://{driver}/{path}[#{field}]");
  }
  if (hashAt >= 0 && (field === undefined || field === "")) {
    throw new SecretsParseError(value, "an empty #field is a malformed field selector");
  }
  if (!(KNOWN_SECRET_DRIVERS as readonly string[]).includes(driver)) {
    throw new SecretsParseError(
      value,
      `unknown driver ${driver} (known: ${KNOWN_SECRET_DRIVERS.join(", ")})`,
    );
  }
  return field === undefined ? { driver, path } : { driver, path, field };
}

/**
 * THE PORT — one driver's resolve surface. The registry routes by
 * `ref.driver`; a driver resolves ONLY its own references (never
 * inspects the others). Construction validates the driver's own
 * configuration (SecretsDriverConfigError); resolution is the
 * honest not-found / unresolvable family — both proven in the
 * wave's specs against the deterministic fakes (the vault driver's
 * HTTP wire shape + the awssm driver's request shape, never a live
 * store — the deterministic-harness law).
 */
export interface SecretsPort {
  readonly driver: KnownSecretDriver;
  /** Resolve the ref's path (+ field) into the secret's value; typed errors above, never a default. */
  resolve(ref: SecretRef): Promise<string>;
}
