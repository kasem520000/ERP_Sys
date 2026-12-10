import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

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
 * AWS SECRETS MANAGER DRIVER — `@aws-sdk/client-secrets-manager`,
 * the S3 client precedent (@aws-sdk/client-s3 in the files module:
 * the same SDK family, the same constructor config, the same
 * credential chain).
 *
 * THE WIRE SHAPES (the exact request, proven against the recording
 * fake sender in this wave's spec — the deterministic-harness law,
 * never a live store):
 * - `secretref://awssm/{secretId}[#{field}]`
 *   → `GetSecretValue({ SecretId: {secretId} })` (the id verbatim —
 *   AWS secret ids carry `/` themselves: `prod/payments/moyasar`
 *   is one id, never a mount/path split)
 * - the response's `SecretString`: absent the `#field`, the WHOLE
 *   SecretString is the value (the single-secret convention);
 *   with a field, the SecretString is a JSON object and the field
 *   selects one key (the multi-value record convention — the
 *   same shape the vault driver serves).
 * - a non-JSON SecretString under a field selector, a missing
 *   field, a binary-only secret (`SecretBinary`): the honest
 *   typed errors below — never a coerced default.
 *
 * THE HONEST STATUS FAMILY: `ResourceNotFoundException` →
 *   SecretsNotFoundError (the id is not in the store); every other
 *   SDK failure (credentials, throttling, region) →
 *   SecretsUnresolvableError with the cause named. NEVER a silent
 *   fallback to env for a reference that NAMES awssm (the drift law
 *   — the vault driver's own header).
 *
 * THE CREDENTIAL LAW: the client rides the SDK's STANDARD chain
 *   (the deployment's own AWS_ACCESS_KEY_ID/AWS_REGION/IAM-role
 *   plane) — the adapter never re-invents AWS credentials as its
 *   own env keys; the optional AWS_SM_REGION only overrides the
 *   region when the platform's AWS footprint differs from the
 *   default chain's.
 */
export type AwsSmSender = (input: { SecretId: string }) => Promise<{ SecretString?: string | null }>;

export class AwsSmSecretsDriver implements SecretsPort {
  readonly driver: KnownSecretDriver = "awssm";

  private readonly send: AwsSmSender;

  constructor(region: string | undefined, sender?: AwsSmSender) {
    this.send =
      sender ?? AwsSmSecretsDriver.defaultSender(new SecretsManagerClient(region ? { region } : {}));
  }

  private static defaultSender(client: SecretsManagerClient): AwsSmSender {
    return (input) => client.send(new GetSecretValueCommand(input));
  }

  async resolve(ref: SecretRef): Promise<string> {
    let response: { SecretString?: string | null };
    try {
      response = await this.send({ SecretId: ref.path });
    } catch (cause) {
      const name = (cause as { name?: unknown }).name;
      if (name === "ResourceNotFoundException") {
        throw new SecretsNotFoundError(ref, `secrets manager has no secret id ${ref.path}`);
      }
      throw new SecretsUnresolvableError(ref, "the GetSecretValue call failed", {
        cause: String(cause),
      });
    }
    const secretString = response.SecretString;
    if (secretString === undefined || secretString === null) {
      throw new SecretsUnresolvableError(
        ref,
        `secret ${ref.path} carries no SecretString (a binary-only secret is out of the adapter's contract)`,
      );
    }
    if (ref.field === undefined) {
      childLogger({ module: "secrets-awssm" }).debug(
        { action: "resolve", id: ref.path },
        "secret resolved from secrets manager",
      );
      return secretString;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(secretString) as unknown;
    } catch {
      throw new SecretsUnresolvableError(
        ref,
        `secret ${ref.path}'s SecretString is not JSON (a #field selector needs a JSON record)`,
      );
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new SecretsUnresolvableError(
        ref,
        `secret ${ref.path}'s SecretString is not a JSON object (a #field selector needs a record)`,
      );
    }
    const value = (parsed as Record<string, unknown>)[ref.field];
    if (typeof value !== "string") {
      throw new SecretsNotFoundError(ref, `secret ${ref.path} has no field ${ref.field}`);
    }
    childLogger({ module: "secrets-awssm" }).debug(
      { action: "resolve", id: ref.path, field: ref.field },
      "secret resolved from secrets manager",
    );
    return value;
  }
}
