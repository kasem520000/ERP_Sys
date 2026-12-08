import { createHash, randomBytes } from "node:crypto";

import * as oidc from "openid-client";

import {
  SsoCodeExchangeError,
  SsoDiscoveryFailedError,
  SsoDiscoveryUrlInvalidError,
  SsoTestFailedError,
} from "./sso-errors";

/**
 * PHASE-058 (W-134 — T-02, CR-28/H-20/IN-28, dated 2026-12-08): THE OIDC
 * LAW (D-03 — the master plan's settled reading, binding):
 *
 * - **Discovery-URL bootstrap** — the tenant's discovery document is
 *   fetched + validated AT SAVE (`validateDiscovery`): https only, the
 *   document must be a valid issuer document (openid-client 6.9.1's own
 *   validation — D-25's honest dependency declaration at the exact
 *   resolved version, declared since the W-133 foundation wave).
 * - **The authorization-code + PKCE flow is MANDATORY** — every
 *   authorization URL this module constructs carries a S256 code
 *   challenge; `buildPkcePair` generates the verifier/challenge pair and
 *   `buildAuthorizationUrl` refuses (typed) when the issuer's discovery
 *   omits `code_challenge_methods_supported` without S256 in it.
 * - **state + nonce single-use** — both are 128-bit base64url values
 *   generated fresh per construction; the W-135 callback binds them.
 * - **The id-token validation** (iss · aud · exp · iat · nonce) is
 *   openid-client's own validated code grant at the W-135 callback —
 *   never hand-rolled here; the harness proves the discovery document
 *   supports the flow's endpoints before the tenant activates.
 * - **The clock skew is bounded and declared** — `CLOCK_TOLERANCE_SECONDS`
 *   is a fixed 90-second tolerance passed to the client configuration
 *   (never an unbounded default).
 *
 * This file NEVER posts (ledger-free — the register gates authentication,
 * it never journals).
 */

/** D-03: the DECLARED, BOUNDED clock tolerance (90s, applied through
 * openid-client's `clockTolerance` — never wider). */
export const CLOCK_TOLERANCE_SECONDS = 90;

/** The harness's typed verdict — the test-this-configuration run's own
 * result shape for the OIDC arm (rendered to the settings screen). */
export interface OidcHarnessResult {
  readonly configNo: string;
  readonly issuer: string;
  readonly authorizationEndpoint: string;
  readonly tokenEndpoint: string;
  readonly jwksUri: string;
  readonly scopesSupported: readonly string[];
  readonly codeChallengeMethods: readonly string[];
  readonly pkceRequired: boolean;
  readonly authorizationUrl: string;
}

/** The validated discovery verdict (the SAVE-time fetch's own output —
 * persisted NOWHERE beyond the column the caller already holds; this is
 * the typed shape returned to the settings screen). */
export interface ValidatedDiscovery {
  readonly issuer: string;
  readonly authorizationEndpoint: string;
  readonly tokenEndpoint: string;
  readonly jwksUri: string;
  readonly scopesSupported: readonly string[];
  readonly codeChallengeMethods: readonly string[];
}

/** The transport floor (D-03): https only — http is never shipped. */
export function assertDiscoveryUrlShape(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new SsoDiscoveryUrlInvalidError(url);
  }
  if (parsed.protocol !== "https:") {
    throw new SsoDiscoveryUrlInvalidError(url);
  }
  return parsed;
}

/** The discovery URL transport floor + the fetch hook's honest type: the
 * spec stubs serve `(url) => Response`; production rides the global fetch
 * (adapted to openid-client's CustomFetch shape at the seam). */
export type DiscoveryFetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * THE DISCOVERY FETCH + VALIDATION AT SAVE (D-03): openid-client's own
 * discovery validation over the issuer document. The tenant's discovery
 * URL may be the ISSUER identifier (https://idp.example.com — openid-client
 * transforms it to the well-known path) or the well-known document itself
 * (…/.well-known/openid-configuration — the issuer derived by stripping
 * the suffix). `fetchImpl` is injectable for the DB specs (the customFetch
 * hook — production always rides the global fetch; the specs stub a
 * fixture document, never a live network). The failure is TYPED
 * (`SSO_DISCOVERY_FAILED` with the issuer + the cause — never a swallowed
 * fetch error).
 */
export async function validateDiscovery(
  discoveryUrl: string,
  options?: { fetchImpl?: DiscoveryFetch },
): Promise<ValidatedDiscovery> {
  const parsedUrl = assertDiscoveryUrlShape(discoveryUrl);
  const server = issuerIdentifierOf(parsedUrl);
  // openid-client's CustomFetch narrows RequestInit to its own options
  // shape (FetchBody includes Uint8Array) — the global fetch satisfies it
  // at runtime; the adapter cast is the documented seam (the spec stubs
  // ride the same hook).
  const fetchHook = (options?.fetchImpl ?? fetch) as unknown as oidc.CustomFetch;
  let config: oidc.Configuration;
  try {
    config = await oidc.discovery(
      server,
      "erp-sso-probe",
      // The DECLARED, BOUNDED clock tolerance rides the client metadata
      // (openid-client's own ClientMetadata symbol key — never the
      // unbounded default).
      { [oidc.clockTolerance]: CLOCK_TOLERANCE_SECONDS },
      undefined,
      {
        [oidc.customFetch]: fetchHook,
        // The sandbox/test stacks may serve the discovery document over http;
        // production NEVER does (the transport floor above already refused a
        // non-https discovery URL — this flag only covers the fetch layer's
        // own https-only restriction inside non-production environments).
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { execute: [oidc.allowInsecureRequests] }),
      },
    );
  } catch (error) {
    throw new SsoDiscoveryFailedError(parsedUrl.origin, normalizeCause(error));
  }
  const metadata = config.serverMetadata();
  const authorizationEndpoint = metadata.authorization_endpoint;
  const tokenEndpoint = metadata.token_endpoint;
  if (typeof authorizationEndpoint !== "string" || authorizationEndpoint.length === 0) {
    throw new SsoDiscoveryFailedError(
      parsedUrl.origin,
      "the issuer document declares no authorization_endpoint",
    );
  }
  if (typeof tokenEndpoint !== "string" || tokenEndpoint.length === 0) {
    throw new SsoDiscoveryFailedError(
      parsedUrl.origin,
      "the issuer document declares no token_endpoint",
    );
  }
  return {
    issuer: metadata.issuer,
    authorizationEndpoint,
    tokenEndpoint,
    jwksUri: metadata.jwks_uri ?? "",
    scopesSupported: [...(metadata.scopes_supported ?? [])],
    codeChallengeMethods: [...(metadata.code_challenge_methods_supported ?? [])],
  };
}

/** The issuer identifier of a discovery URL: the well-known suffix is
 * stripped when present (openid-client re-appends its own transform). */
function issuerIdentifierOf(discoveryUrl: URL): URL {
  const wellKnownSuffix = "/.well-known/openid-configuration";
  if (discoveryUrl.pathname.endsWith(wellKnownSuffix)) {
    const issuerPath = discoveryUrl.pathname.slice(0, -wellKnownSuffix.length);
    return new URL(`${discoveryUrl.origin}${issuerPath}`);
  }
  return discoveryUrl;
}

/** The PKCE pair (D-03 — MANDATORY, S256 only; 256-bit verifier). */
export interface PkcePair {
  readonly verifier: string;
  readonly codeChallenge: string;
}

export function buildPkcePair(): PkcePair {
  const verifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, codeChallenge };
}

/**
 * THE SINGLE-USE STATE + NONCE (D-03): 128-bit base64url, fresh per
 * construction — the W-135 callback compares them once and discards.
 */
export function freshState(): string {
  return randomBytes(16).toString("base64url");
}

export function freshNonce(): string {
  return randomBytes(16).toString("base64url");
}

/**
 * THE AUTHORIZATION URL (D-03): the authorization-code + PKCE flow's own
 * construction — S256 MANDATORY (a discovery without S256 in
 * code_challenge_methods_supported refuses typed — the PKCE floor, never
 * a silent downgrade), state + nonce fresh, and the redirect_uri bound to
 * the platform's own callback origin.
 */
export function buildAuthorizationUrl(input: {
  configNo: string;
  clientId: string;
  authorizationEndpoint: string;
  redirectUri: string;
  scopes?: readonly string[];
  /** The discovery document's code_challenge_methods_supported — S256 must
   * be among them (the PKCE floor, never a silent downgrade to plain). */
  codeChallengeMethodsOfDiscovery: readonly string[];
}): { url: string; state: string; nonce: string; codeChallenge: string; verifier: string } {
  const methods = input.codeChallengeMethodsOfDiscovery ?? [];
  if (!methods.includes("S256")) {
    throw new SsoTestFailedError(
      input.configNo,
      "OIDC",
      "the issuer does not support the S256 code challenge (PKCE is mandatory — never a silent downgrade to plain)",
    );
  }
  const pair = buildPkcePair();
  const state = freshState();
  const nonce = freshNonce();
  const scope = (input.scopes && input.scopes.length > 0
    ? [...input.scopes]
    : ["openid", "email", "profile"]
  ).join(" ");
  const url = new URL(input.authorizationEndpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", scope);
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", pair.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return {
    url: url.toString(),
    state,
    nonce,
    codeChallenge: pair.codeChallenge,
    /** The PKCE verifier (the caller registers it server-side with the
     * state — the challenge in the URL and the verifier in the register
     * are the SAME pair, bound at construction). */
    verifier: pair.verifier,
  };
}

/**
 * THE STRICT-VERIFICATION HARNESS (D-03 — the OIDC arm): the
 * test-this-configuration run — re-fetch + re-validate the discovery
 * document (the shape floor holds at TEST too, never only at save), then
 * construct a REAL authorization URL with the mandatory PKCE pair (the
 * proof the flow's endpoints + the client id produce a valid redirect —
 * the same construction the W-135 login redirect rides).
 */
export async function runOidcHarness(input: {
  configNo: string;
  discoveryUrl: string;
  clientId: string;
  redirectUri: string;
  fetchImpl?: DiscoveryFetch;
}): Promise<OidcHarnessResult> {
  const discovery = await validateDiscovery(input.discoveryUrl, {
    fetchImpl: input.fetchImpl,
  });
  const methods = discovery.codeChallengeMethods;
  const built = buildAuthorizationUrl({
    configNo: input.configNo,
    clientId: input.clientId,
    authorizationEndpoint: discovery.authorizationEndpoint,
    redirectUri: input.redirectUri,
    codeChallengeMethodsOfDiscovery: methods,
  });
  return {
    configNo: input.configNo,
    issuer: discovery.issuer,
    authorizationEndpoint: discovery.authorizationEndpoint,
    tokenEndpoint: discovery.tokenEndpoint,
    jwksUri: discovery.jwksUri,
    scopesSupported: discovery.scopesSupported,
    codeChallengeMethods: methods,
    pkceRequired: methods.includes("S256"),
    authorizationUrl: built.url,
  };
}

/**
 * PHASE-058 (W-135 — T-03, dated 2026-12-08): THE CODE + PKCE EXCHANGE
 * (D-03 at the login seam): openid-client's own authorizationCodeGrant —
 * the id-token validation (iss · aud · exp · iat · nonce) is the library's
 * validated path; the checks carry the single-use state register's own
 * expectedState + expectedNonce + pkceCodeVerifier (a replayed state never
 * reaches this seam — the register popped it). The failure is TYPED with
 * the library's named cause.
 */
export async function exchangeCode(input: {
  configNo: string;
  discoveryUrl: string;
  clientId: string;
  clientSecret: string | null;
  callbackUrl: string;
  code: string;
  pkceVerifier: string;
  expectedState: string;
  expectedNonce: string;
  fetchImpl?: DiscoveryFetch;
}): Promise<{ sub: string; email: string | null; emailVerified: boolean | null; name: string | null }> {
  const parsedUrl = assertDiscoveryUrlShape(input.discoveryUrl);
  const server = issuerIdentifierOf(parsedUrl);
  const fetchHook = (input.fetchImpl ?? fetch) as unknown as oidc.CustomFetch;
  let config: oidc.Configuration;
  try {
    config = await oidc.discovery(
      server,
      input.clientId,
      {
        ...(input.clientSecret === null ? {} : { client_secret: input.clientSecret }),
        [oidc.clockTolerance]: CLOCK_TOLERANCE_SECONDS,
      },
      undefined,
      {
        [oidc.customFetch]: fetchHook,
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { execute: [oidc.allowInsecureRequests] }),
      },
    );
  } catch (error) {
    throw new SsoCodeExchangeError(`the discovery re-fetch failed: ${normalizeCause(error)}`);
  }
  const callbackUrl = new URL(input.callbackUrl);
  callbackUrl.searchParams.set("code", input.code);
  callbackUrl.searchParams.set("state", input.expectedState);
  try {
    const result = await oidc.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: input.pkceVerifier,
      expectedState: input.expectedState,
      expectedNonce: input.expectedNonce,
      idTokenExpected: true,
    });
    const claims = result.claims();
    if (claims === undefined) {
      throw new SsoCodeExchangeError("the token response carries no id-token claims");
    }
    return {
      sub: typeof claims.sub === "string" ? claims.sub : "",
      email: typeof claims.email === "string" ? claims.email : null,
      emailVerified: typeof claims.email_verified === "boolean" ? claims.email_verified : null,
      name: typeof claims.name === "string" ? claims.name : null,
    };
  } catch (error) {
    if (error instanceof SsoCodeExchangeError) {
      throw error;
    }
    throw new SsoCodeExchangeError(normalizeCause(error));
  }
}

/** The honest cause string (a message, never a stack). */
function normalizeCause(error: unknown): string {
  if (error instanceof Error) {
    return error.message.slice(0, 300);
  }
  return String(error).slice(0, 300);
}
