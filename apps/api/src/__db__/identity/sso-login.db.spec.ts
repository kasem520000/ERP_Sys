import { generateKeyPairSync, createSign, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import * as samlify from "samlify";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SessionService } from "../../modules/identity/application/session-service";
import { SsoConfigService } from "../../modules/identity/application/sso-config-service";
import { SsoLoginService } from "../../modules/identity/application/sso-login-service";
import {
  SsoDomainNotVerifiedError,
  SsoJitNotPermittedError,
  SsoLoginNotFoundError,
  SsoStateInvalidError,
} from "../../modules/identity/domain/sso-errors";
import type { DiscoveryFetch } from "../../modules/identity/domain/oidc-discovery";
import { FIXTURE_IDP_CERT_B64, FIXTURE_IDP_KEY_PKCS8 } from "./sso-login-fixture";

/**
 * PHASE-058 (W-135 — T-03, dated 2026-12-08) · `sso-login.db.spec` — THE
 * LOGIN INTEGRATION over real PG16 (the chain 188 from zero by the
 * suite's own boot): the two PUBLIC routes' proof arms —
 *
 * - THE TENANT-RESOLVED REDIRECT (0188's definer projection): an email on
 *   a tenant's ACTIVE SAML configuration resolves and mints the
 *   SAMLRequest redirect; an email on an ACTIVE OIDC configuration mints
 *   the PKCE authorization URL; an unconfigured domain refuses TYPED.
 * - THE FULL SAML ROUND-TRIP (the strict-verification law proven against
 *   a REAL signature): the spec wears the IdP hat — the same fixture
 *   private key the metadata's certificate publishes signs a genuine
 *   login response through samlify's own IdP half — and the service's
 *   callback verifies it (the XSD schema validator + the signature + the
 *   audience + the InResponseTo anchor), then provisions the user (JIT)
 *   and issues the session through the SAME SessionService the password
 *   login rides.
 * - THE REPLAY + TAMPER ARMS: a consumed state never resolves twice
 *   (typed SSO_STATE_INVALID); a tampered response refuses typed.
 * - THE ACCOUNT-LINKING POLICY (D-04): an existing user on a verified
 *   domain links without provisioning; an assertion whose email domain is
 *   NOT verified refuses TYPED (SSO_DOMAIN_NOT_VERIFIED — the phase doc
 *   §7's own mitigation); JIT disabled + an unknown user refuses TYPED.
 * - THE OIDC ROUND-TRIP (the strict PKCE + id-token law): the stubbed
 *   fetch serves the discovery + the JWKS + the token endpoint; the token
 *   response's id-token is a REAL RS256 JWT (the spec generates its own
 *   keypair and signs it), carrying the nonce the redirect minted — the
 *   exchange validates (iss · aud · exp · iat · nonce + the PKCE
 *   verifier), then links/provisions/issues exactly like the SAML arm.
 */

const audit = new AuditService(new DrizzleAuditStore());
const sessions = new SessionService();
const configService = new SsoConfigService(audit);
const login = new SsoLoginService(audit, sessions);

const DOMAIN = "sso-login-a.test";

let su: Client;

/** The IdP metadata the fixture pair publishes (entityID + the real
 * signing certificate + the HTTP-Redirect SSO endpoint). */
function fixtureIdpMetadata(entityId: string): string {
  return `<?xml version="1.0"?>
<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">
  <IDPSSODescriptor WantAuthnRequestsSigned="false" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <KeyDescriptor use="signing">
      <ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
        <ds:X509Data><ds:X509Certificate>${FIXTURE_IDP_CERT_B64}</ds:X509Certificate></ds:X509Data>
      </ds:KeyInfo>
    </KeyDescriptor>
    <NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</NameIDFormat>
    <SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="https://idp.fixture.test/sso"/>
  </IDPSSODescriptor>
</EntityDescriptor>`;
}

/** The IdP hat (the same samlify, wearing the fixture's private key). */
function fixtureIdpHat(entityId: string): samlify.IdentityProviderInstance {
  return samlify.IdentityProvider({
    metadata: fixtureIdpMetadata(entityId),
    privateKey: `-----BEGIN PRIVATE KEY-----\n${FIXTURE_IDP_KEY_PKCS8}\n-----END PRIVATE KEY-----`,
  });
}

const SP_ENTITY_ID = "https://erp.platform/saml/metadata";

/** Extract the AuthnRequest's ID + RelayState from the redirect URL (what
 * a real IdP reads from the inbound redirect). */
async function parseRedirect(redirectUrl: string): Promise<{ requestId: string; relayState: string }> {
  const url = new URL(redirectUrl);
  const samlRequest = url.searchParams.get("SAMLRequest");
  const relayState = url.searchParams.get("RelayState");
  if (samlRequest === null || relayState === null) {
    throw new Error("the redirect carries no SAMLRequest/RelayState");
  }
  const { inflateRawSync } = await import("node:zlib");
  const xml = inflateRawSync(Buffer.from(samlRequest, "base64")).toString("utf8");
  const id = /ID="([^"]+)"/.exec(xml)?.[1];
  if (id === undefined) {
    throw new Error("the AuthnRequest carries no ID");
  }
  return { requestId: id, relayState };
}

/** The OIDC stub: discovery + JWKS + the token endpoint (a REAL RS256
 * id-token signed with the generated fixture keypair). */
const OIDC_ISSUER = "https://idp-oidc.fixture.test";
const oidcKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function jwkOfPublicKey(): Record<string, unknown> {
  const jwk = oidcKeys.publicKey.export({ format: "jwk" });
  return { ...jwk, use: "sig", alg: "RS256", kid: "fixture-oidc-key" };
}

function signIdToken(payload: Record<string, unknown>): string {
  const header = { alg: "RS256", typ: "JWT", kid: "fixture-oidc-key" };
  const signer = createSign("RSA-SHA256");
  signer.update(`${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`);
  const signature = signer.sign(oidcKeys.privateKey).toString("base64url");
  return `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}.${signature}`;
}

interface OidcStubState {
  pending: { nonce: string; email: string }[];
}

const oidcStubState: OidcStubState = { pending: [] };

const oidcStubFetch: DiscoveryFetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const target = String(url);
  if (target.includes("openid-configuration")) {
    return new Response(
      JSON.stringify({
        issuer: OIDC_ISSUER,
        authorization_endpoint: `${OIDC_ISSUER}/authorize`,
        token_endpoint: `${OIDC_ISSUER}/token`,
        jwks_uri: `${OIDC_ISSUER}/jwks`,
        scopes_supported: ["openid", "email", "profile"],
        code_challenge_methods_supported: ["S256"],
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }
  if (target.includes("/jwks")) {
    return new Response(JSON.stringify({ keys: [jwkOfPublicKey()] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  if (target.includes("/token")) {
    const body = new URLSearchParams(String(init?.body ?? ""));
    const verifier = body.get("code_verifier") ?? "";
    const code = body.get("code") ?? "";
    const pending = oidcStubState.pending.find((entry) => entry.nonce.length > 0);
    if (pending === undefined || code.length === 0 || verifier.length === 0) {
      return new Response(JSON.stringify({ error: "invalid_grant" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
    // Epoch seconds by exact integer arithmetic (ADR-0009 — never
    // floating-point rounding).
    const nowMs = Date.now();
    const now = (nowMs - (nowMs % 1000)) / 1000;
    const idToken = signIdToken({
      iss: OIDC_ISSUER,
      sub: `fixture-sub-${b64url(randomBytes(8))}`,
      aud: "erp-fixture-client",
      exp: now + 600,
      iat: now,
      nonce: pending.nonce,
      email: pending.email,
      email_verified: true,
      name: "SSO OIDC User",
    });
    oidcStubState.pending = oidcStubState.pending.filter((entry) => entry !== pending);
    return new Response(
      JSON.stringify({ access_token: "fixture-access", token_type: "Bearer", id_token: idToken }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }
  return new Response("not found", { status: 404 });
}) as unknown as DiscoveryFetch;

beforeAll(async () => {
  ensureTestDb();
    // The cross-spec slot hygiene (the full-suite run shares one DB:
    // every spec frees the tenant's ACTIVE SSO slots before its own
    // ladder runs — the one-active floor never leaks between specs).
    for (const row of await configService.list(TENANT_A)) {
      if (row.status === "ACTIVE") {
        await configService.suspend(null, TENANT_A, row.id);
      }
    }

  su = await superuserClient();
  await seedTenants(su);
});

afterAll(async () => {
  await su.end();
  // PHASE-058 (W-149 — the full-sweep's own honest catch, disclosed):
  // the app's LAZY DB SINGLETON (the login flow's own withTenant pool)
  // must close BEFORE the global teardown stops the embedded PG — the
  // Node-24 container surfaces the force-terminated clients' unhandled
  // 'error' events as a process crash at the PG stop (the xmllint frame
  // at the crash's top is the async-context red herring; the W-135/W-139
  // containers exited before the error callbacks fired — the 5/5 GREEN
  // tests were never the question). closeDb() is the graceful-shutdown
  // path the Nest lifecycle rides in production — the spec now rides it
  // too (the same law the sso-core spec's own pool hygiene rides).
  await closeDb();
});

/** Create + test + activate an ACTIVE SAML configuration with JIT enabled
 * on the fixture domain (the W-134 service's own ladder). */
async function activateSamlConfig(name: string, jitEnabled: boolean, domain: string) {
  const created = await configService.create(
    null,
    TENANT_A,
    {
      name,
      nameAr: null,
      protocol: "SAML",
      samlMetadata: fixtureIdpMetadata(`https://idp.fixture.test/${encodeURIComponent(name)}`),
      oidcDiscoveryUrl: null,
      oidcClientId: null,
      clientSecret: null,
      attributeMapping: {},
      jitRules: jitEnabled
        ? { enabled: true, allowedDomains: [domain], defaultRole: "viewer" }
        : { enabled: false },
      verifiedDomains: [domain],
    },
  );
  await configService.test(null, TENANT_A, created.id);
  return configService.activate(null, TENANT_A, created.id);
}

describe("the SSO login integration (T-03 — the two public routes' proof arms)", () => {
  it("the tenant-resolved redirect: an ACTIVE SAML config mints the SAMLRequest redirect; an unconfigured domain refuses typed", async () => {
    const config = await activateSamlConfig("Login SAML A", true, DOMAIN);
    expect(config.status).toBe("ACTIVE");

    const redirect = await login.resolveRedirect(`worker@${DOMAIN}`);
    expect(redirect.protocol).toBe("SAML");
    const url = new URL(redirect.redirectUrl);
    expect(url.origin).toBe("https://idp.fixture.test");
    expect(url.searchParams.get("SAMLRequest")).toBeTruthy();
    expect(url.searchParams.get("RelayState")).toBeTruthy();

    await expect(login.resolveRedirect("nobody@not-configured.test")).rejects.toBeInstanceOf(
      SsoLoginNotFoundError,
    );
    // A malformed email refuses the same typed refusal (the shape floor).
    await expect(login.resolveRedirect("not-an-email")).rejects.toBeInstanceOf(
      SsoLoginNotFoundError,
    );
  });

  it("the full SAML round-trip: the strict verification (signature + audience + anchor) provisions the JIT user and issues the session", async () => {
    const redirect = await login.resolveRedirect(`jit.user@${DOMAIN}`);
    const { requestId, relayState } = await parseRedirect(redirect.redirectUrl);

    // THE IDP HAT: sign a genuine login response with the fixture's
    // private key — the metadata's certificate publishes its public half.
    const idp = fixtureIdpHat(`https://idp.fixture.test/Login%20SAML%20A`);
    const sp = samlify.ServiceProvider({ entityID: SP_ENTITY_ID, wantAssertionsSigned: true });
    const response = await idp.createLoginResponse(
      sp,
      { extract: { request: { id: requestId } } },
      "post",
      { email: `jit.user@${DOMAIN}` },
      undefined,
      false,
      relayState,
    );

    const result = await login.completeLogin({
      samlResponse: response.context,
      relayState,
    });
    expect(result.provisioned).toBe(true);
    expect(result.user.email).toBe(`jit.user@${DOMAIN}`);
    expect(result.token).toBeTruthy();
    expect(result.sessionId).toBeTruthy();

    // The session validates through the SAME SessionService the password
    // login rides (the shipped stack's own validation path).
    const validation = await sessions.validate(result.token);
    expect(validation.userId).toBe(result.user.id);
    expect(validation.activeTenantId).toBe(TENANT_A);

    // The re-login (the existing user now links — no second provisioning).
    const redirect2 = await login.resolveRedirect(`jit.user@${DOMAIN}`);
    const anchor2 = await parseRedirect(redirect2.redirectUrl);
    const response2 = await idp.createLoginResponse(
      sp,
      { extract: { request: { id: anchor2.requestId } } },
      "post",
      { email: `jit.user@${DOMAIN}` },
      undefined,
      false,
      anchor2.relayState,
    );
    const result2 = await login.completeLogin({
      samlResponse: response2.context,
      relayState: anchor2.relayState,
    });
    expect(result2.provisioned).toBe(false);
    expect(result2.user.id).toBe(result.user.id);
  });

  it("the replay + tamper arms: a consumed state never resolves twice; a tampered response refuses typed", async () => {
    const redirect = await login.resolveRedirect(`replay.user@${DOMAIN}`);
    const { requestId, relayState } = await parseRedirect(redirect.redirectUrl);
    const idp = fixtureIdpHat(`https://idp.fixture.test/Login%20SAML%20A`);
    const sp = samlify.ServiceProvider({ entityID: SP_ENTITY_ID, wantAssertionsSigned: true });
    const response = await idp.createLoginResponse(
      sp,
      { extract: { request: { id: requestId } } },
      "post",
      { email: `replay.user@${DOMAIN}` },
      undefined,
      false,
      relayState,
    );
    await login.completeLogin({ samlResponse: response.context, relayState });
    // THE SINGLE-USE LAW: the same state refuses typed on replay.
    await expect(
      login.completeLogin({ samlResponse: response.context, relayState }),
    ).rejects.toBeInstanceOf(SsoStateInvalidError);

    // The tamper arm: a mutated response under a FRESH state refuses typed.
    const fresh = await login.resolveRedirect(`tamper.user@${DOMAIN}`);
    const anchor = await parseRedirect(fresh.redirectUrl);
    const tamperResponse = await idp.createLoginResponse(
      sp,
      { extract: { request: { id: anchor.requestId } } },
      "post",
      { email: `tamper.user@${DOMAIN}` },
      undefined,
      false,
      anchor.relayState,
    );
    const tampered = tamperResponse.context.slice(0, -8) + "AAAAAAAA";
    await expect(
      login.completeLogin({ samlResponse: tampered, relayState: anchor.relayState }),
    ).rejects.toMatchObject({ code: "SSO_ASSERTION_INVALID" });
  });

  it("the account-linking policy (D-04): an unverified-domain assertion refuses typed; JIT disabled + an unknown user refuses typed", async () => {
    const redirect = await login.resolveRedirect(`link.user@${DOMAIN}`);
    const { requestId, relayState } = await parseRedirect(redirect.redirectUrl);
    const idp = fixtureIdpHat(`https://idp.fixture.test/Login%20SAML%20A`);
    const sp = samlify.ServiceProvider({ entityID: SP_ENTITY_ID, wantAssertionsSigned: true });

    // THE UNVERIFIED-DOMAIN ASSERTION: the login email resolved the
    // tenant, but the ASSERTION carries an email on a DIFFERENT domain —
    // the D-04 typed refusal (never a link, never a provisioning).
    const foreignResponse = await idp.createLoginResponse(
      sp,
      { extract: { request: { id: requestId } } },
      "post",
      { email: "attacker@unverified-domain.test" },
      undefined,
      false,
      relayState,
    );
    await expect(
      login.completeLogin({ samlResponse: foreignResponse.context, relayState }),
    ).rejects.toBeInstanceOf(SsoDomainNotVerifiedError);

    // JIT DISABLED (a second configuration over a different domain). The
    // one-active-per-protocol floor applies: the incumbent suspends first
    // (the honest terminal frees the slot), the no-JIT configuration
    // activates, runs the arm, then the incumbent resumes (the re-entry
    // pair — the slot is returned to its owner at the test's own end).
    const incumbentRow = (await configService.list(TENANT_A)).find(
      (row) => row.name === "Login SAML A",
    );
    if (incumbentRow === undefined) {
      throw new Error("the incumbent configuration is absent");
    }
    const incumbent = await configService.suspend(null, TENANT_A, incumbentRow.id);
    expect(incumbent.status).toBe("SUSPENDED");
    const noJit = await activateSamlConfig("Login SAML no-JIT", false, "nojit-a.test");
    expect(noJit.status).toBe("ACTIVE");
    const redirect2 = await login.resolveRedirect("stranger@nojit-a.test");
    const anchor2 = await parseRedirect(redirect2.redirectUrl);
    const idp2 = fixtureIdpHat(`https://idp.fixture.test/Login%20SAML%20no-JIT`);
    const response2 = await idp2.createLoginResponse(
      samlify.ServiceProvider({ entityID: SP_ENTITY_ID, wantAssertionsSigned: true }),
      { extract: { request: { id: anchor2.requestId } } },
      "post",
      { email: "stranger@nojit-a.test" },
      undefined,
      false,
      anchor2.relayState,
    );
    await expect(
      login.completeLogin({ samlResponse: response2.context, relayState: anchor2.relayState }),
    ).rejects.toBeInstanceOf(SsoJitNotPermittedError);
    // The incumbent resumes (the slot returned; the later tests' redirects
    // resolve on the ACTIVE configuration again).
    await configService.suspend(null, TENANT_A, noJit.id);
    await configService.resume(null, TENANT_A, incumbentRow.id);
    expect((await configService.get(TENANT_A, incumbentRow.id)).status).toBe("ACTIVE");
  });

  it("the OIDC round-trip: the PKCE + id-token law — the strict exchange links/provisions/issues through the stubbed issuer", async () => {
    // An ACTIVE OIDC configuration on a second domain.
    const created = await configService.create(
      null,
      TENANT_A,
      {
        name: "Login OIDC A",
        nameAr: null,
        protocol: "OIDC",
        samlMetadata: null,
        oidcDiscoveryUrl: `${OIDC_ISSUER}/.well-known/openid-configuration`,
        oidcClientId: "erp-fixture-client",
        clientSecret: "oidc-fixture-secret",
        attributeMapping: {},
        jitRules: { enabled: true, allowedDomains: ["oidc-a.test"], defaultRole: "viewer" },
        verifiedDomains: ["oidc-a.test"],
      },
      { fetchImpl: oidcStubFetch },
    );
    await configService.test(null, TENANT_A, created.id, { fetchImpl: oidcStubFetch });
    const active = await configService.activate(null, TENANT_A, created.id);
    expect(active.status).toBe("ACTIVE");

    const redirect = await login.resolveRedirect("oidc.user@oidc-a.test", {
      fetchImpl: oidcStubFetch,
    });
    expect(redirect.protocol).toBe("OIDC");
    const url = new URL(redirect.redirectUrl);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    const state = url.searchParams.get("state") ?? "";
    const nonce = url.searchParams.get("nonce") ?? "";
    expect(state.length).toBeGreaterThanOrEqual(16);
    expect(nonce.length).toBeGreaterThanOrEqual(16);

    // The stub's issuer answers the exchange with a REAL signed id-token
    // carrying THIS nonce (the state register's own word).
    oidcStubState.pending.push({ nonce, email: "oidc.user@oidc-a.test" });
    const result = await login.completeLogin(
      { code: "fixture-auth-code", state },
      { fetchImpl: oidcStubFetch },
    );
    expect(result.provisioned).toBe(true);
    expect(result.user.email).toBe("oidc.user@oidc-a.test");
    expect(result.token).toBeTruthy();
    const validation = await sessions.validate(result.token);
    expect(validation.activeTenantId).toBe(TENANT_A);
    // The OIDC slot is freed at the test's own end (the register's honest
    // terminal — the full-suite run's later waves expect free slots).
    await configService.suspend(null, TENANT_A, created.id);
  });
});
