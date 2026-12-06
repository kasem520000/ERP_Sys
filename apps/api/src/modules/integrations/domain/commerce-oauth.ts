import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import { env } from "../../../config/env";

/**
 * PHASE-056 (W-104 — T-09, D-10, dated 2026-12-06): THE SEALED-TOKEN
 * ENVELOPE + THE OAUTH GRANT SHAPES — the commerce connections' credential
 * substrate:
 *
 * - THE SEALED ENVELOPE (the 055 webhook-secret pattern verbatim — the
 *   sealed-credential law): the Salla/Zid/Shopify/WooCommerce tokens live at
 *   rest ONLY as the AES-256-GCM envelope's triple (ciphertext + iv + tag,
 *   base64url) — NEVER a plain credential column, never a log line. The key
 *   comes from the environment (INTEGRATION_SECRET_KEY, base64, 32 bytes —
 *   falling back to IDENTITY_SECRET_KEY, the webhook engine's own law);
 *   dev/test derive a deterministic local key so flows stay exercisable;
 *   production fails closed when unset.
 * - THE OAUTH GRANT (the normalized platform token response): the four
 *   platforms' documented token responses normalize onto ONE grant shape —
 *   access_token (+ refresh_token where the platform issues one) (+ the
 *   seconds until expiry where documented) (+ the granted scopes). Fail-closed
 *   parsing: a response without an access_token is a typed refusal, never a
 *   guessed grant.
 */

const DEV_KEY_MATERIAL = createHash("sha256")
  .update("erp-dev-integration-secret-key-do-not-use-in-prod")
  .digest();

function keyMaterial(): { keyId: string; key: Buffer } {
  const raw = env.INTEGRATION_SECRET_KEY ?? env.IDENTITY_SECRET_KEY;
  if (raw !== undefined && raw !== "") {
    const key = Buffer.from(raw, "base64");
    if (key.length !== 32) {
      throw new Error("INTEGRATION_SECRET_KEY must be 32 bytes (base64)");
    }
    return { keyId: env.INTEGRATION_SECRET_KEY_ID ?? env.IDENTITY_SECRET_KEY_ID ?? "v1", key };
  }
  if (env.NODE_ENV === "production") {
    throw new Error("INTEGRATION_SECRET_KEY (or IDENTITY_SECRET_KEY) is required in production");
  }
  return { keyId: "dev", key: DEV_KEY_MATERIAL };
}

/** The platform ladder — the 0166 CHECK's own four (the canon's set). */
export type CommercePlatform = "salla" | "zid" | "shopify" | "woocommerce";

/** The sealed triple (the 0166 columns' own shape — base64url parts). */
export interface SealedTokenTriple {
  readonly ciphertext: string;
  readonly iv: string;
  readonly tag: string;
}

/** Seal a raw credential into the AES-256-GCM triple (at-rest law). */
export function sealCommerceToken(raw: string): SealedTokenTriple {
  const { key } = keyMaterial();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
  };
}

/** Open a sealed triple (the adapter calls' own unseal). Fails closed. */
export function openCommerceToken(sealed: SealedTokenTriple): string {
  const { key } = keyMaterial();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64url"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(sealed.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * The normalized OAuth grant (the four platforms' documented token responses
 * onto ONE shape — Salla/Zid per RFC 6749 with access+refresh+expires_in;
 * Shopify's documented {access_token, scope} (offline tokens — no refresh,
 * no expiry); WooCommerce's admin-created keys arrive as the connect input
 * itself, never an exchange response).
 */
export interface OAuthTokenGrant {
  readonly accessToken: string;
  readonly refreshToken: string | null;
  /** Seconds until the access token expires (null = the platform's token does not expire). */
  readonly expiresInSeconds: number | null;
  /** The granted scopes (the platform's own grant record — verbatim). */
  readonly scopes: readonly string[];
}

function asRecord(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new Error("the token response is not a JSON object");
  }
  return body as Record<string, unknown>;
}

function requireString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`the token response is missing the "${key}" string (fail-closed)`);
  }
  return value;
}

function optionalString(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`the token response's "${key}" is not a non-empty string (fail-closed)`);
  }
  return value;
}

/**
 * Parse the RFC 6749 token response shape (Salla/Zid — the documented
 * authorization-code + refresh responses: access_token, refresh_token,
 * expires_in seconds, token_type, scope). Fail-closed on every drift.
 */
export function parseStandardOAuthGrant(body: unknown): OAuthTokenGrant {
  const record = asRecord(body);
  const accessToken = requireString(record, "access_token");
  const refreshToken = optionalString(record, "refresh_token");
  const rawExpires = record.expires_in;
  let expiresInSeconds: number | null = null;
  if (rawExpires !== undefined && rawExpires !== null) {
    // The documented expires_in is an integer seconds count (RFC 6749's own
    // NUMBER shape) — an integral value is accepted verbatim (ADR-0009: no
    // floating-point rounding anywhere); any drift refuses fail-closed.
    if (typeof rawExpires === "number" && Number.isInteger(rawExpires) && rawExpires > 0) {
      expiresInSeconds = rawExpires;
    } else if (typeof rawExpires === "string" && /^[0-9]+$/.test(rawExpires)) {
      expiresInSeconds = Number(rawExpires);
    } else {
      throw new Error('the token response\'s "expires_in" is not an integer seconds count (fail-closed)');
    }
  }
  const rawScope = optionalString(record, "scope");
  const scopes = rawScope === null ? [] : rawScope.split(/[ ,]+/).filter((s) => s.length > 0);
  return { accessToken, refreshToken, expiresInSeconds, scopes };
}

/**
 * Parse Shopify's documented token-exchange response {access_token, scope}
 * (the offline access-token shape: the scope is a comma-separated list;
 * offline tokens carry no expiry and no refresh token — the documented
 * letter recorded in the refresh refusal's own reason).
 */
export function parseShopifyGrant(body: unknown): OAuthTokenGrant {
  const record = asRecord(body);
  const accessToken = requireString(record, "access_token");
  const rawScope = optionalString(record, "scope");
  const scopes = rawScope === null ? [] : rawScope.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
  return { accessToken, refreshToken: null, expiresInSeconds: null, scopes };
}
