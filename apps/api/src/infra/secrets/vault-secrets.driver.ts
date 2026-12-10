import { childLogger } from "../observability/logger";

import {
  type KnownSecretDriver,
  SecretsDriverConfigError,
  type SecretsPort,
  type SecretRef,
  SecretsNotFoundError,
  SecretsUnresolvableError,
} from "./secrets.port";

/**
 * PHASE-059 (W-160 — T-08, D-08, dated 2026-12-10; ADR-0021 §2): THE
 * VAULT DRIVER — the KV v2 HTTP API through fetch + token, NO
 * VENDOR SDK (D-08's own letter: «vault (the KV v2 HTTP API, no
 * vendor SDK — fetch + token)»).
 *
 * THE WIRE SHAPES (the exact request, proven against the recording
 * fake fetch in this wave's spec — the deterministic-harness law,
 * never a live server):
 * - `secretref://vault/{mount}/{path}[#{field}]`
 *   → `GET {VAULT_ADDR}/v1/{mount}/data/{path}`
 *   (the `/data/` infix is the KV v2 API's own law — the mount is
 *   the ref's first path segment, the remainder the secret's path)
 * - headers: `X-Vault-Token: {VAULT_TOKEN}` · `X-Vault-Request: true`
 * - the response's secret record: `body.data.data` (the KV v2
 *   envelope's own double-`data`), the field's value — the field
 *   defaults to `value` (the KV convention for a single-value
 *   record), a missing field is the honest not-found (never an
 *   invented default).
 *
 * THE HONEST STATUS FAMILY: HTTP 404 → SecretsNotFoundError (the
 *   path is not in the store); any other non-200 (403 permissions,
 *   the token expired, the seal stepped down) →
 *   SecretsUnresolvableError carrying the status — the boot fails
 *   fast with the operator's own next step readable in the message;
 *   a network failure (connection refused, DNS) is the same typed
 *   class with the cause named. NEVER a silent fallback to env for
 *   a reference that NAMES vault: the reference is the deployment's
 *   own declaration that this secret lives THERE (the fallback
 *   would silently serve a stale env value past a rotation —
 *   exactly the drift the fail-fast law exists to prevent).
 */
export class VaultSecretsDriver implements SecretsPort {
  readonly driver: KnownSecretDriver = "vault";

  constructor(
    private readonly addr: string,
    private readonly token: string,
    private readonly fetcher: typeof globalThis.fetch = globalThis.fetch,
  ) {
    if (addr === "" || token === "") {
      throw new SecretsDriverConfigError(
        "vault",
        "VAULT_ADDR and VAULT_TOKEN must both be set (a half-configured store is a config error)",
      );
    }
  }

  async resolve(ref: SecretRef): Promise<string> {
    // The KV v2 law: {mount}/{secret path} — at least one separator required.
    const slashAt = ref.path.indexOf("/");
    if (slashAt < 0) {
      throw new SecretsUnresolvableError(
        ref,
        "the vault path must be {mount}/{secret-path} (the KV v2 mount + the secret's path)",
      );
    }
    const mount = ref.path.slice(0, slashAt);
    const secretPath = ref.path.slice(slashAt + 1);
    const url = `${this.addr}/v1/${mount}/data/${secretPath}`;
    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: "GET",
        headers: {
          "X-Vault-Token": this.token,
          "X-Vault-Request": "true",
        },
      });
    } catch (cause) {
      throw new SecretsUnresolvableError(ref, `vault unreachable at ${this.addr}`, {
        cause: String(cause),
      });
    }
    if (response.status === 404) {
      throw new SecretsNotFoundError(ref, `vault has no secret at ${url}`);
    }
    if (response.status !== 200) {
      throw new SecretsUnresolvableError(ref, `vault answered HTTP ${response.status}`, {
        status: response.status,
        url,
      });
    }
    let body: { data?: { data?: Record<string, unknown> } };
    try {
      body = (await response.json()) as { data?: { data?: Record<string, unknown> } };
    } catch {
      throw new SecretsUnresolvableError(ref, "vault's response body is not JSON");
    }
    const record = body.data?.data;
    if (record === undefined) {
      throw new SecretsUnresolvableError(
        ref,
        "vault's response carries no KV v2 record (the data.data envelope is absent)",
      );
    }
    const field = ref.field ?? "value";
    const value = record[field];
    if (typeof value !== "string") {
      throw new SecretsNotFoundError(ref, `the KV v2 record has no field ${field}`);
    }
    childLogger({ module: "secrets-vault" }).debug(
      { action: "resolve", path: ref.path, field },
      "secret resolved from vault",
    );
    return value;
  }
}
