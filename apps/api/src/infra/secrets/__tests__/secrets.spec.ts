import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, describe, expect, it } from "vitest";

import { AwsSmSecretsDriver, type AwsSmSender } from "../awssm-secrets.driver";
import { EnvSecretsDriver } from "../env-secrets.driver";
import { FileSecretsDriver } from "../file-secrets.driver";
import {
  formatSecretRef,
  isSecretRef,
  KNOWN_SECRET_DRIVERS,
  parseSecretRef,
  SecretsParseError,
} from "../secrets.port";
import {
  buildSecretsRegistry,
  resolveEnvSecretRefs,
  resolveSecretRef,
  resolveSecretRefs,
  resetSecretsForTests,
} from "../secrets";
import { VaultSecretsDriver } from "../vault-secrets.driver";

/**
 * PHASE-059 (W-160 — T-08, CR-29, D-08, dated 2026-12-10) · the
 * secrets adapter's OWN unit proof (the deterministic-harness law:
 * the vault/awssm drivers prove their WIRE SHAPES against local
 * fakes, never a live store; the env + file modes prove END-TO-END
 * — D-08's letter: «tests prove env + file BOTH modes
 * end-to-end»):
 *
 * - U1 THE REFERENCE GRAMMAR: the four drivers' refs parse; the
 *   typed refusals (prefix · driver · path · field · the unknown
 *   driver at BOOT, never at first use).
 * - U2 THE ENV DRIVER (the standing fallback, both source modes):
 *   the explicit source + the live process.env default; the honest
 *   not-found; the #field refusal (the whole-variable law).
 * - U3 THE FILE DRIVER END-TO-END (the dev/test harness): the
 *   0600-sealed temp vault roundtrip; the missing key not-found;
 *   the construction fail-fast family (unreadable · bad JSON ·
 *   non-flat shapes); THE SNAPSHOT LAW (a rewritten file NEVER
 *   changes a constructed driver's answers — the restart IS the
 *   pickup).
 * - U4 THE VAULT DRIVER'S WIRE SHAPES (the recording fake fetch):
 *   the /data/ infix URL · the X-Vault-Token/X-Vault-Request
 *   headers · the field selection + the default `value` field ·
 *   404 not-found · non-200 unresolvable · the malformed-record
 *   family · the network failure · the half-config construction
 *   refusal · the no-mount path refusal.
 * - U5 THE AWSSM DRIVER'S WIRE SHAPES (the recording fake sender):
 *   GetSecretValue({SecretId}) verbatim (ids carry `/`) · the
 *   whole SecretString · the JSON record + field ·
 *   ResourceNotFound not-found · the unresolvable family ·
 *   binary-only · non-JSON · non-object · missing field.
 * - U6 THE RESOLUTION LAW: the registry build (env always · file
 *   config-gated · vault both-or-refused · awssm always); the pure
 *   walk (env + file BOTH modes together, D-08's letter); plain
 *   values NEVER enter the walk (the compatibility floor); the
 *   unconfigured-driver refusal; THE ONE-LEVEL LAW (a ref that
 *   resolves to another ref is a typed refusal naming the env key).
 * - U7 THE BOOT WALK + THE CIRCULARITY GUARD:
 *   resolveEnvSecretRefs materializes INTO the container; a
 *   zero-reference container resolves NOTHING (the floor, the
 *   standing behavior byte-identical); the resolver's own config
 *   key riding a reference is the typed circular refusal.
 */

const vaultDir = mkdtempSync(join(tmpdir(), "erp-secrets-w160-"));

afterEach(() => {
  resetSecretsForTests();
});

afterAll(() => {
  rmSync(vaultDir, { recursive: true, force: true });
});

function vaultFile(name: string): string {
  return join(vaultDir, name);
}

function writeSealedVault(path: string, record: Record<string, unknown>, mode = 0o600): void {
  writeFileSync(path, JSON.stringify(record, null, 2) + "\n", { mode });
}

describe("U1 — the reference grammar", () => {
  it("parses the four drivers' refs (the field optional, the paths slash-bearing)", () => {
    expect(parseSecretRef("secretref://env/SMTP_PASS")).toEqual({ driver: "env", path: "SMTP_PASS" });
    expect(parseSecretRef("secretref://file/payments_moyasar")).toEqual({
      driver: "file",
      path: "payments_moyasar",
    });
    expect(parseSecretRef("secretref://vault/secret/payments/moyasar#secret_key")).toEqual({
      driver: "vault",
      path: "secret/payments/moyasar",
      field: "secret_key",
    });
    expect(parseSecretRef("secretref://awssm/prod/payments/moyasar")).toEqual({
      driver: "awssm",
      path: "prod/payments/moyasar",
    });
  });

  it("the prefix gate + the format roundtrip", () => {
    expect(isSecretRef("secretref://env/X")).toBe(true);
    expect(isSecretRef("smtp://host")).toBe(false);
    expect(isSecretRef("")).toBe(false);
    const ref = parseSecretRef("secretref://vault/secret/a/b#value");
    expect(formatSecretRef(ref)).toBe("secretref://vault/secret/a/b#value");
    expect(KNOWN_SECRET_DRIVERS).toEqual(["env", "file", "vault", "awssm"]);
  });

  it("the typed refusals: prefix · empty driver/path · empty field · unknown driver", () => {
    expect(() => parseSecretRef("plain-value")).toThrow(SecretsParseError);
    expect(() => parseSecretRef("secretref:///x")).toThrow(/invalid secret reference/);
    expect(() => parseSecretRef("secretref://env")).toThrow(/the grammar is/);
    expect(() => parseSecretRef("secretref://env/X#")).toThrow(/empty #field/);
    const unknown = (() => {
      try {
        parseSecretRef("secretref://vault2/secret/x");
      } catch (error) {
        return error as SecretsParseError;
      }
      return undefined;
    })();
    expect(unknown).toBeInstanceOf(SecretsParseError);
    expect(unknown?.code).toBe("platform/secrets-ref-invalid");
    expect(unknown?.message).toMatch(/unknown driver vault2/);
  });
});

describe("U2 — the env driver (the standing fallback, both source modes)", () => {
  it("resolves through an EXPLICIT source (the deterministic mode)", async () => {
    const driver = new EnvSecretsDriver({ MY_APP_KEY: "explicit-source-value" });
    await expect(
      driver.resolve(parseSecretRef("secretref://env/MY_APP_KEY")),
    ).resolves.toBe("explicit-source-value");
  });

  it("resolves through the live process.env (the default source mode)", async () => {
    process.env.ERP_W160_ENV_PROBE = "live-env-value";
    try {
      const driver = new EnvSecretsDriver();
      await expect(
        driver.resolve(parseSecretRef("secretref://env/ERP_W160_ENV_PROBE")),
      ).resolves.toBe("live-env-value");
    } finally {
      delete process.env.ERP_W160_ENV_PROBE;
    }
  });

  it("the honest not-found (never an invented default) + the whole-variable law", async () => {
    const driver = new EnvSecretsDriver({});
    const error = await driver
      .resolve(parseSecretRef("secretref://env/ERP_W160_ABSENT"))
      .catch((cause: unknown) => cause);
    expect((error as { code?: string }).code).toBe("platform/secrets-not-found");
    expect((error as Error).message).toMatch(/ERP_W160_ABSENT is not set/);
    await expect(
      driver.resolve(parseSecretRef("secretref://env/ERP_W160_ABSENT#field")),
    ).rejects.toThrow(/#field selector is not valid on env refs/);
  });
});

describe("U3 — the file driver end-to-end (the dev/test harness)", () => {
  it("the 0600-sealed vault roundtrip + the missing-key not-found", async () => {
    const path = vaultFile("u3-roundtrip.json");
    writeSealedVault(path, { payments_moyasar: "sk_live_file_1", smtp_pass: "file-smtp" });
    expect(statSync(path).mode & 0o777).toBe(0o600);
    const driver = new FileSecretsDriver(path);
    await expect(
      driver.resolve(parseSecretRef("secretref://file/payments_moyasar")),
    ).resolves.toBe("sk_live_file_1");
    await expect(
      driver.resolve(parseSecretRef("secretref://file/smtp_pass")),
    ).resolves.toBe("file-smtp");
    await expect(
      driver.resolve(parseSecretRef("secretref://file/absent_key")),
    ).rejects.toThrow(/no key absent_key in the vault file/);
  });

  it("the construction fail-fast family (the env contract's own rule — never silently coerced)", () => {
    expect(() => new FileSecretsDriver(vaultFile("u3-never-written.json"))).toThrow(
      /cannot read the vault file/,
    );
    const badJson = vaultFile("u3-bad-json.json");
    writeFileSync(badJson, "{not-json");
    expect(() => new FileSecretsDriver(badJson)).toThrow(/is not valid JSON/);
    const arrayShape = vaultFile("u3-array.json");
    writeFileSync(arrayShape, JSON.stringify(["a", "b"]) + "\n");
    expect(() => new FileSecretsDriver(arrayShape)).toThrow(/flat JSON object/);
    const nonString = vaultFile("u3-nonstring.json");
    writeSealedVault(nonString, { a_number: 42 });
    expect(() => new FileSecretsDriver(nonString)).toThrow(/non-string value/);
  });

  it("THE SNAPSHOT LAW: a rewritten file NEVER changes a constructed driver's answers", async () => {
    const path = vaultFile("u3-snapshot.json");
    writeSealedVault(path, { canary: "before-rotation" });
    const driver = new FileSecretsDriver(path);
    writeSealedVault(path, { canary: "after-rotation" });
    await expect(driver.resolve(parseSecretRef("secretref://file/canary"))).resolves.toBe(
      "before-rotation",
    );
    // The RESTART is the pickup: a fresh construction serves the new value.
    await expect(
      new FileSecretsDriver(path).resolve(parseSecretRef("secretref://file/canary")),
    ).resolves.toBe("after-rotation");
  });
});

/** The recording fake fetch (the deterministic harness — never a live vault). */
class FakeFetch {
  readonly calls: { url: string; init: RequestInit | undefined }[] = [];
  private responder: ((url: string) => Response) | undefined;

  respondWith(responder: (url: string) => Response): void {
    this.responder = responder;
  }

  readonly fetcher: typeof globalThis.fetch = (url, init) => {
    this.calls.push({ url: String(url), init });
    const responder = this.responder;
    if (responder === undefined) {
      return Promise.resolve(new Response("{}", { status: 200 }));
    }
    return Promise.resolve(responder(String(url)));
  };
}

describe("U4 — the vault driver's wire shapes (the KV v2 HTTP API, fetch + token, no SDK)", () => {
  it("GET {addr}/v1/{mount}/data/{path} with X-Vault-Token + X-Vault-Request; the field selection", async () => {
    const fake = new FakeFetch();
    fake.respondWith(
      () =>
        new Response(
          JSON.stringify({
            data: { data: { secret_key: "vault-value", metadata: { version: 3 } } },
          }),
          { status: 200 },
        ),
    );
    const driver = new VaultSecretsDriver("http://vault:8200", "hvs.token", fake.fetcher);
    await expect(
      driver.resolve(parseSecretRef("secretref://vault/secret/payments/moyasar#secret_key")),
    ).resolves.toBe("vault-value");
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.url).toBe("http://vault:8200/v1/secret/data/payments/moyasar");
    expect(fake.calls[0]?.init?.headers).toEqual({
      "X-Vault-Token": "hvs.token",
      "X-Vault-Request": "true",
    });
  });

  it("the default `value` field (the KV single-record convention)", async () => {
    const fake = new FakeFetch();
    fake.respondWith(
      () => new Response(JSON.stringify({ data: { data: { value: "the-one-value" } } }), { status: 200 }),
    );
    const driver = new VaultSecretsDriver("http://vault:8200", "hvs.token", fake.fetcher);
    await expect(
      driver.resolve(parseSecretRef("secretref://vault/kv/app/smtp")),
    ).resolves.toBe("the-one-value");
    expect(fake.calls[0]?.url).toBe("http://vault:8200/v1/kv/data/app/smtp");
  });

  it("the honest status family: 404 not-found · non-200 unresolvable · network failure", async () => {
    const fake = new FakeFetch();
    fake.respondWith(() => new Response("not found", { status: 404 }));
    const driver = new VaultSecretsDriver("http://vault:8200", "hvs.token", fake.fetcher);
    await expect(
      driver.resolve(parseSecretRef("secretref://vault/secret/absent")),
    ).rejects.toThrow(/not found \(vault has no secret/);
    fake.respondWith(() => new Response("forbidden", { status: 403 }));
    await expect(
      driver.resolve(parseSecretRef("secretref://vault/secret/x")),
    ).rejects.toThrow(/vault answered HTTP 403/);
    const throwing = new VaultSecretsDriver(
      "http://vault:8200",
      "hvs.token",
      (() => Promise.reject(new Error("ECONNREFUSED"))) as unknown as typeof globalThis.fetch,
    );
    await expect(throwing.resolve(parseSecretRef("secretref://vault/secret/x"))).rejects.toThrow(
      /vault unreachable/,
    );
  });

  it("the malformed-record family: 404-status JSON · non-JSON 200 · absent envelope · missing field", async () => {
    const fake = new FakeFetch();
    const driver = new VaultSecretsDriver("http://vault:8200", "hvs.token", fake.fetcher);
    fake.respondWith(() => new Response("<html>proxy error</html>", { status: 200 }));
    await expect(
      driver.resolve(parseSecretRef("secretref://vault/secret/x#f")),
    ).rejects.toThrow(/not JSON/);
    fake.respondWith(() => new Response(JSON.stringify({ data: { metadata: {} } }), { status: 200 }));
    await expect(
      driver.resolve(parseSecretRef("secretref://vault/secret/x#f")),
    ).rejects.toThrow(/no KV v2 record/);
    fake.respondWith(
      () => new Response(JSON.stringify({ data: { data: { other: "v" } } }), { status: 200 }),
    );
    await expect(
      driver.resolve(parseSecretRef("secretref://vault/secret/x#f")),
    ).rejects.toThrow(/has no field f/);
  });

  it("the half-config construction refusal + the no-mount path refusal", async () => {
    expect(() => new VaultSecretsDriver("", "hvs.token")).toThrow(
      /VAULT_ADDR and VAULT_TOKEN must both be set/,
    );
    expect(() => new VaultSecretsDriver("http://vault:8200", "")).toThrow(
      /VAULT_ADDR and VAULT_TOKEN must both be set/,
    );
    const fake = new FakeFetch();
    const driver = new VaultSecretsDriver("http://vault:8200", "hvs.token", fake.fetcher);
    await expect(driver.resolve(parseSecretRef("secretref://vault/secretless"))).rejects.toThrow(
      /must be \{mount\}\/\{secret-path\}/,
    );
  });
});

/** The recording fake sender (the deterministic harness — never a live store). */
class FakeAwsSm {
  readonly inputs: { SecretId: string }[] = [];
  private responder: ((input: { SecretId: string }) => Promise<{ SecretString?: string | null }>) | undefined;
  private nextError: { name: string; message: string } | undefined;

  respondWith(
    responder: (input: { SecretId: string }) => Promise<{ SecretString?: string | null }>,
  ): void {
    this.responder = responder;
  }

  failWith(name: string, message: string): void {
    this.nextError = { name, message };
  }

  readonly sender: AwsSmSender = (input) => {
    this.inputs.push(input);
    if (this.nextError !== undefined) {
      const error = new Error(this.nextError.message) as Error & { name: string };
      error.name = this.nextError.name;
      this.nextError = undefined;
      return Promise.reject(error);
    }
    const responder = this.responder;
    if (responder === undefined) {
      return Promise.resolve({ SecretString: "{}" });
    }
    return responder(input);
  };
}

describe("U5 — the awssm driver's wire shapes (the S3 client precedent)", () => {
  it("GetSecretValue({SecretId}) verbatim (ids carry `/`) — the whole SecretString without a field", async () => {
    const fake = new FakeAwsSm();
    fake.respondWith(async (input) => ({ SecretString: `whole-${input.SecretId}` }));
    const driver = new AwsSmSecretsDriver("eu-central-1", fake.sender);
    await expect(
      driver.resolve(parseSecretRef("secretref://awssm/prod/payments/moyasar")),
    ).resolves.toBe("whole-prod/payments/moyasar");
    expect(fake.inputs).toEqual([{ SecretId: "prod/payments/moyasar" }]);
  });

  it("the JSON record + field selection (the multi-value convention)", async () => {
    const fake = new FakeAwsSm();
    fake.respondWith(async () => ({
      SecretString: JSON.stringify({ secret_key: "sm-field-value", note: "unused" }),
    }));
    const driver = new AwsSmSecretsDriver(undefined, fake.sender);
    await expect(
      driver.resolve(parseSecretRef("secretref://awssm/app/sm#secret_key")),
    ).resolves.toBe("sm-field-value");
  });

  it("ResourceNotFound is the honest not-found; other SDK failures unresolvable", async () => {
    const fake = new FakeAwsSm();
    fake.failWith("ResourceNotFoundException", "secret not found");
    const driver = new AwsSmSecretsDriver("eu-central-1", fake.sender);
    await expect(driver.resolve(parseSecretRef("secretref://awssm/absent"))).rejects.toThrow(
      /secrets manager has no secret id absent/,
    );
    fake.failWith("AccessDeniedException", "denied");
    await expect(driver.resolve(parseSecretRef("secretref://awssm/forbidden"))).rejects.toThrow(
      /GetSecretValue call failed/,
    );
  });

  it("binary-only · non-JSON · non-object · missing field (the honest family, never a coerced default)", async () => {
    const fake = new FakeAwsSm();
    const driver = new AwsSmSecretsDriver("eu-central-1", fake.sender);
    fake.respondWith(async () => ({ SecretString: undefined }));
    await expect(driver.resolve(parseSecretRef("secretref://awssm/bin"))).rejects.toThrow(
      /carries no SecretString/,
    );
    fake.respondWith(async () => ({ SecretString: "not-json" }));
    await expect(driver.resolve(parseSecretRef("secretref://awssm/app#f"))).rejects.toThrow(
      /SecretString is not JSON/,
    );
    fake.respondWith(async () => ({ SecretString: JSON.stringify(["a"]) }));
    await expect(driver.resolve(parseSecretRef("secretref://awssm/app#f"))).rejects.toThrow(
      /not a JSON object/,
    );
    fake.respondWith(async () => ({ SecretString: JSON.stringify({ other: "v" }) }));
    await expect(driver.resolve(parseSecretRef("secretref://awssm/app#f"))).rejects.toThrow(
      /has no field f/,
    );
  });
});

describe("U6 — the resolution law (the registry + the pure walk + the floor)", () => {
  it("the registry build: env ALWAYS · file/vault config-gated (vault both-or-refused) · awssm always", () => {
    const bare = buildSecretsRegistry({});
    expect(bare.has("env")).toBe(true);
    expect(bare.has("file")).toBe(false);
    expect(bare.has("vault")).toBe(false);
    expect(bare.has("awssm")).toBe(true);
    expect(() =>
      buildSecretsRegistry({ VAULT_ADDR: "http://vault:8200" }),
    ).toThrow(/VAULT_ADDR and VAULT_TOKEN must both be set/);
    expect(() => buildSecretsRegistry({ VAULT_TOKEN: "hvs.token" })).toThrow(
      /VAULT_ADDR and VAULT_TOKEN must both be set/,
    );
  });

  it("env + file BOTH modes end-to-end in ONE walk (D-08's letter) — plain values never enter it", async () => {
    const path = vaultFile("u6-both-modes.json");
    writeSealedVault(path, { payments_moyasar: "sk_live_file_u6" });
    const registry = buildSecretsRegistry(
      { SECRETS_VAULT_FILE: path },
      { env: new EnvSecretsDriver({ LEGACY_SMTP: "env-mode-value" }) },
    );
    const resolved = await resolveSecretRefs(
      {
        PAYMENTS_MOYASAR_SECRET_KEY: "secretref://file/payments_moyasar",
        SMTP_PASS: "secretref://env/LEGACY_SMTP",
        SMTP_FROM: "no-reply@erp.local",
      },
      registry,
    );
    expect(resolved).toEqual({
      PAYMENTS_MOYASAR_SECRET_KEY: "sk_live_file_u6",
      SMTP_PASS: "env-mode-value",
    });
  });

  it("the unconfigured-driver refusal names the fix (never a silent miss)", async () => {
    const registry = buildSecretsRegistry({}); // No SECRETS_VAULT_FILE.
    const error = await resolveSecretRef(parseSecretRef("secretref://file/x"), registry).catch(
      (cause: unknown) => cause,
    );
    expect((error as { code?: string }).code).toBe("platform/secrets-ref-invalid");
    expect((error as Error).message).toMatch(
      /SECRETS_VAULT_FILE is not set.*secretref:\/\/env/,
    );
  });

  it("THE ONE-LEVEL LAW: a ref resolving to another ref is the typed refusal naming the env key", async () => {
    const path = vaultFile("u6-chain.json");
    writeSealedVault(path, { alias: "secretref://env/REAL" });
    const registry = buildSecretsRegistry({ SECRETS_VAULT_FILE: path });
    const source = { MY_KEY: "secretref://file/alias" };
    const error = await resolveSecretRefs(source, registry).catch((cause: unknown) => cause);
    expect((error as { code?: string }).code).toBe("platform/secrets-ref-invalid");
    expect((error as Error).message).toMatch(/MY_KEY resolved to ANOTHER reference/);
  });
});

describe("U7 — the boot walk + the circularity guard", () => {
  it("resolveEnvSecretRefs materializes INTO the container (the boot's one write)", async () => {
    const path = vaultFile("u7-boot.json");
    writeSealedVault(path, { canary: "boot-materialized" });
    const registry = buildSecretsRegistry({ SECRETS_VAULT_FILE: path });
    const container = {
      SMTP_FROM: "no-reply@erp.local",
      PAYMENTS_MOYASAR_SECRET_KEY: "secretref://file/canary",
    } as Record<string, unknown>;
    await resolveEnvSecretRefs(container as never, registry);
    expect(container).toEqual({
      SMTP_FROM: "no-reply@erp.local",
      PAYMENTS_MOYASAR_SECRET_KEY: "boot-materialized",
    });
  });

  it("THE COMPATIBILITY FLOOR: a zero-reference container resolves NOTHING (the standing behavior byte-identical)", async () => {
    const registry = buildSecretsRegistry({});
    const container = {
      SMTP_FROM: "no-reply@erp.local",
      SMTP_PORT: 1025,
      REDIS_URL: undefined,
    } as Record<string, unknown>;
    const resolvedKeys = await resolveEnvSecretRefs(container as never, registry);
    expect(resolvedKeys).toEqual([]);
    expect(container).toEqual({
      SMTP_FROM: "no-reply@erp.local",
      SMTP_PORT: 1025,
      REDIS_URL: undefined,
    });
  });

  it("THE CIRCULARITY GUARD: the resolver's own config key riding a reference is the typed refusal", async () => {
    const previous = process.env.VAULT_ADDR;
    process.env.VAULT_ADDR = "secretref://vault/secret/platform/vault-addr";
    try {
      const registry = buildSecretsRegistry({});
      await expect(resolveEnvSecretRefs({} as never, registry)).rejects.toThrow(
        /VAULT_ADDR must be a plain value, never a secretref/,
      );
    } finally {
      if (previous === undefined) {
        delete process.env.VAULT_ADDR;
      } else {
        process.env.VAULT_ADDR = previous;
      }
    }
  });
});
