import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SsoConfigService } from "../../modules/identity/application/sso-config-service";
import * as store from "../../modules/identity/infrastructure/sso.store";
import {
  SsoActiveConflictError,
  SsoDiscoveryFailedError,
  SsoDomainInvalidError,
  SsoJitDomainNotVerifiedError,
  SsoProtocolPayloadMismatchError,
  SsoSamlMetadataInvalidError,
  SsoStatusTransitionError,
  SsoVerifiedDomainRequiredError,
} from "../../modules/identity/domain/sso-errors";
import type { DiscoveryFetch } from "../../modules/identity/domain/oidc-discovery";

/**
 * PHASE-058 (W-134 — T-02, dated 2026-12-08) · `sso-core.db.spec` — THE SSO
 * CORE over real PG16 (the chain 187 applied from zero by the suite's own
 * boot): the register's own proof arms —
 *
 * - THE SAML METADATA IMPORT AT SAVE (D-02): a valid IdP document (entityID
 *   + signing certificate + SSO endpoint) parses and lands DRAFT; an
 *   unparseable document, a certificate-less document, and an
 *   endpoint-less document each refuse TYPED at the seam; a SAML create
 *   carrying a discovery URL refuses the XOR floor.
 * - THE OIDC DISCOVERY AT SAVE (D-03): a valid issuer document (served
 *   through the customFetch hook — the specs never touch a live network)
 *   validates; a garbage document refuses TYPED; an http discovery URL
 *   refuses the transport floor TYPED.
 * - THE STATUS LADDER (D-01 — never a silent skip): DRAFT → VERIFIED rides
 *   ONLY the test-this-configuration button (the harness re-parses the
 *   stored metadata and constructs the login redirect); the no-domain
 *   floor refuses TYPED before the VERIFIED flip; VERIFIED → ACTIVE; the
 *   ONE-ACTIVE-per-protocol conflict refuses TYPED with the incumbent's
 *   own number; ACTIVE → SUSPENDED → ACTIVE (the resume pair); a DRAFT
 *   activation refuses TYPED (the ladder's own readable reason).
 * - THE TESTED-ARTIFACT LAW: a metadata payload change on a VERIFIED
 *   configuration reverts it to DRAFT (the stored artifact is no longer
 *   the tested one — the tenant re-runs the test button).
 * - THE JIT FLOOR (D-04): JIT rules enabled with an allowed domain that is
 *   NOT a verified domain of the configuration refuse TYPED at the save
 *   seam (the three-way AND's own floor — the misconfiguration never
 *   reaches the login seam).
 * - THE SEALED-SECRET LAW: the client secret lands ONLY inside the
 *   AES-256-GCM envelope column — the whole-row scan proves the plaintext
 *   appears in NO column of ANY row; every read face renders only
 *   `hasSealedSecret`.
 */

const audit = new AuditService(new DrizzleAuditStore());
const service = new SsoConfigService(audit);

/** A real fixture user (the created_by FK floor — the api-key spec's own
 * actor shape). */
const ACTOR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0501";

let su: Client;

/** The IdP fixture certificate (a real self-signed X509 — the samlify
 * parse demands a genuine certificate body, never a placeholder). */
const FIXTURE_CERT_B64 =
  "MIIDBzCCAe+gAwIBAgIUTLLszm/dEYA1pshOotT7cAd6C5MwDQYJKoZIhvcNAQELBQAw" +
  "FjAUMBIGA1UEAwwLdGVzdC1pZC1wcm94eTAeFw0yNjEyMDgxMjAwMDBaFw0yNzEyMDgx" +
  "MjAwMDBaMBYxFDASBgNVBAMMC3Rlc3QtaWQtcHJveHkwggEiMA0GCSqGSIb3DQEBAQUA" +
  "A4IBDwAwggEKAoIBAQDXKxvR5uJzXpJwoEhdJBFdEmjSWmRDjWPT0h0STVDBvGBrXKct" +
  "8y3L5E3dVnsjW+yFq5nPYcqLd4e9CPqPZNKaXnJlPsCgqDwfWYsKzYbW7VzkLiCVTLbG" +
  "Z2XcIrzsqZz6DTDBgWyNC9AmzYNsQsYdM4A0S2LfkCkN3N+n3Rqf3ZzXc+4TvmkNXvCf" +
  "kAdU7ubbvJvwW1aXZAmqN7P9hUgpVYmZvNQFqFQJbMaWjMCV0pHwSdJVN8UpvIizjGnZ" +
  "qRr0ZzvvcLxVCJs1vV5cM2ZkTLm4sUDdvcjSpQeEWEqvXWAgMBAAGjUzBRMB0GA1UdDg" +
  "QWBBRc7Sj+Sl+mAjv3SgPTJcVcp0qHkzAfBgNVHSMEGDAWgBRc7Sj+Sl+mAjv3SgPTJ" +
  "cVcp0qHkzAPBgNVHRMBAf8EBTADAQH/MA0GCSqGSIb3DQEBCwUAA4IBAQBVLbhhCRfy" +
  "6dZ4FfSA2SNPMf8NdbfJUxKsMhK9H7xZ9dp5GlJrTgZbcb7CwQRrDwbJZzjS0isMBVH/" +
  "q0O1Tz3qZPT7QCPkXKzNUGBmiK9UWJDNckvJAVRnsWcWK1QtzJfPnV48kMNCVXQnHOR" +
  "QG8kCo+3CLNCWaCJDTQfYCXwWJ2eCU5RZeJZzETk3PBBQa5YMD+7B1CMkVVL2xgTLcD" +
  "0SvpQHQH5L2wfkGkXxXq6pgPivYi3pMCTWnCQ";

/** The valid IdP metadata fixture (entityID + signing certificate + the
 * HTTP-Redirect SSO endpoint — the D-02 required shape). */
function validIdpMetadata(entityId: string): string {
  return `<?xml version="1.0"?>
<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">
  <IDPSSODescriptor WantAuthnRequestsSigned="false" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <KeyDescriptor use="signing">
      <ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
        <ds:X509Data><ds:X509Certificate>${FIXTURE_CERT_B64}</ds:X509Certificate></ds:X509Data>
      </ds:KeyInfo>
    </KeyDescriptor>
    <NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</NameIDFormat>
    <SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="https://idp.fixture.test/sso"/>
  </IDPSSODescriptor>
</EntityDescriptor>`;
}

/** The OIDC discovery stub (the customFetch hook — the specs never touch a
 * live network; production rides the global fetch). */
const FIXTURE_DISCOVERY_DOC = {
  issuer: "https://idp.fixture.test",
  authorization_endpoint: "https://idp.fixture.test/authorize",
  token_endpoint: "https://idp.fixture.test/token",
  jwks_uri: "https://idp.fixture.test/jwks",
  scopes_supported: ["openid", "email", "profile"],
  code_challenge_methods_supported: ["S256"],
  response_types_supported: ["code"],
  subject_types_supported: ["public"],
  id_token_signing_alg_values_supported: ["RS256"],
};

const stubFetch: DiscoveryFetch = (async (url: string | URL | Request) => {
  const target = String(url);
  if (target.includes("openid-configuration")) {
    return new Response(JSON.stringify(FIXTURE_DISCOVERY_DOC), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  return new Response("not found", { status: 404 });
}) as unknown as DiscoveryFetch;

beforeAll(async () => {
  ensureTestDb();
    // The cross-spec slot hygiene (the full-suite run shares one DB:
    // every spec frees the tenant's ACTIVE SSO slots before its own
    // ladder runs — the one-active floor never leaks between specs).
    for (const row of await service.list(TENANT_A)) {
      if (row.status === "ACTIVE") {
        await service.suspend(null, TENANT_A, row.id);
      }
    }

  su = await superuserClient();
  await seedTenants(su);
  // The cross-spec slot hygiene (the full-suite run shares one DB:
  // every spec frees the tenant's ACTIVE SSO slots before its own
  // ladder runs — the one-active floor never leaks between specs).
  for (const row of await service.list(TENANT_A)) {
    if (row.status === "ACTIVE") {
      await service.suspend(null, TENANT_A, row.id);
    }
  }
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'sso-actor@fixture.test', 'SSO Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );
});

afterAll(async () => {
  await su.end();
  // PHASE-058 (W-149 — the full-sweep's own honest catch, disclosed):
  // the app's LAZY DB SINGLETON closes at this spec's afterAll — the
  // Node-24 container surfaces the force-terminated clients' unhandled
  // 'error' events as a process crash at the global teardown's PG stop
  // when a later spec re-creates the pool and no one closes it (the
  // W-135/W-139 containers exited before the error callbacks fired).
  // Every identity-federation spec rides the same closeDb law — the
  // LAST spec in ANY invocation order closes the pool, the re-created
  // singleton never leaks past the suite.
  await closeDb();
});

async function createSaml(tenantId: string, name: string): Promise<store.SsoConfigRow> {
  return service.create(ACTOR, tenantId, {
    name,
    nameAr: null,
    protocol: "SAML",
    samlMetadata: validIdpMetadata(`https://idp.fixture.test/${encodeURIComponent(name)}`),
    oidcDiscoveryUrl: null,
    oidcClientId: null,
    clientSecret: null,
    attributeMapping: { email: "email" },
    jitRules: { enabled: false },
    verifiedDomains: ["fixture.test"],
  });
}

async function createOidc(tenantId: string, name: string): Promise<store.SsoConfigRow> {
  return service.create(
    ACTOR,
    tenantId,
    {
      name,
      nameAr: null,
      protocol: "OIDC",
      samlMetadata: null,
      oidcDiscoveryUrl: "https://idp.fixture.test/.well-known/openid-configuration",
      oidcClientId: "erp-fixture-client",
      clientSecret: "fixture-secret-never-logged",
      attributeMapping: {},
      jitRules: { enabled: false },
      verifiedDomains: ["fixture.test"],
    },
    { fetchImpl: stubFetch },
  );
}

describe("the SSO core (T-02 — the register's own proof arms)", () => {
  it("the SAML metadata import at save: a valid document lands DRAFT; the shape floor refuses unparseable / certificate-less / endpoint-less documents typed", async () => {
    const row = await createSaml(TENANT_A, "Valid SAML A");
    expect(row.protocol).toBe("SAML");
    expect(row.status).toBe("DRAFT");
    expect(row.configNo).toMatch(/^SSO-[0-9]{4}-[0-9]{6}$/);
    expect(row.verifiedDomains).toEqual(["fixture.test"]);

    await expect(
      service.create(ACTOR, TENANT_A, {
        name: "Bad XML",
        nameAr: null,
        protocol: "SAML",
        samlMetadata: "this is not xml at all",
        oidcDiscoveryUrl: null,
        oidcClientId: null,
        clientSecret: null,
        attributeMapping: {},
        jitRules: {},
        verifiedDomains: ["fixture.test"],
      }),
    ).rejects.toBeInstanceOf(SsoSamlMetadataInvalidError);

    // The certificate-less document (the strict-verification law).
    const noCert = validIdpMetadata("https://idp.fixture.test/nocert").replace(
      /<KeyDescriptor[\s\S]*?<\/KeyDescriptor>/g,
      "",
    );
    await expect(
      service.create(ACTOR, TENANT_A, {
        name: "No cert",
        nameAr: null,
        protocol: "SAML",
        samlMetadata: noCert,
        oidcDiscoveryUrl: null,
        oidcClientId: null,
        clientSecret: null,
        attributeMapping: {},
        jitRules: {},
        verifiedDomains: ["fixture.test"],
      }),
    ).rejects.toBeInstanceOf(SsoSamlMetadataInvalidError);

    // The endpoint-less document (no SSO service at all).
    const noEndpoint = validIdpMetadata("https://idp.fixture.test/noendpoint").replace(
      /<SingleSignOnService[^>]*\/>/g,
      "",
    );
    await expect(
      service.create(ACTOR, TENANT_A, {
        name: "No endpoint",
        nameAr: null,
        protocol: "SAML",
        samlMetadata: noEndpoint,
        oidcDiscoveryUrl: null,
        oidcClientId: null,
        clientSecret: null,
        attributeMapping: {},
        jitRules: {},
        verifiedDomains: ["fixture.test"],
      }),
    ).rejects.toBeInstanceOf(SsoSamlMetadataInvalidError);
  });

  it("the protocol-payload XOR floor: a SAML create carrying a discovery URL refuses typed; an OIDC create without a discovery URL refuses typed", async () => {
    await expect(
      service.create(ACTOR, TENANT_A, {
        name: "XOR probe 1",
        nameAr: null,
        protocol: "SAML",
        samlMetadata: validIdpMetadata("https://idp.fixture.test/xor1"),
        oidcDiscoveryUrl: "https://idp.fixture.test/.well-known/openid-configuration",
        oidcClientId: null,
        clientSecret: null,
        attributeMapping: {},
        jitRules: {},
        verifiedDomains: ["fixture.test"],
      }),
    ).rejects.toBeInstanceOf(SsoProtocolPayloadMismatchError);

    await expect(
      service.create(ACTOR, TENANT_A, {
        name: "XOR probe 2",
        nameAr: null,
        protocol: "OIDC",
        samlMetadata: null,
        oidcDiscoveryUrl: null,
        oidcClientId: null,
        clientSecret: null,
        attributeMapping: {},
        jitRules: {},
        verifiedDomains: ["fixture.test"],
      }),
    ).rejects.toBeInstanceOf(SsoProtocolPayloadMismatchError);
  });

  it("the OIDC discovery at save (the customFetch hook — never a live network): a valid issuer document validates; garbage refuses typed; http refuses the transport floor typed", async () => {
    const row = await createOidc(TENANT_A, "Valid OIDC A");
    expect(row.protocol).toBe("OIDC");
    expect(row.status).toBe("DRAFT");
    expect(row.hasSealedSecret).toBe(true);

    const garbageFetch: DiscoveryFetch = (async () =>
      new Response("gateway time-out", { status: 504 })) as unknown as DiscoveryFetch;
    await expect(
      service.create(
        ACTOR,
        TENANT_A,
        {
          name: "Garbage discovery",
          nameAr: null,
          protocol: "OIDC",
          samlMetadata: null,
          oidcDiscoveryUrl: "https://idp.fixture.test/.well-known/openid-configuration",
          oidcClientId: "erp-fixture-client",
          clientSecret: null,
          attributeMapping: {},
          jitRules: {},
          verifiedDomains: ["fixture.test"],
        },
        { fetchImpl: garbageFetch },
      ),
    ).rejects.toBeInstanceOf(SsoDiscoveryFailedError);

    await expect(
      service.create(
        ACTOR,
        TENANT_A,
        {
          name: "HTTP discovery",
          nameAr: null,
          protocol: "OIDC",
          samlMetadata: null,
          oidcDiscoveryUrl: "http://idp.fixture.test/.well-known/openid-configuration",
          oidcClientId: "erp-fixture-client",
          clientSecret: null,
          attributeMapping: {},
          jitRules: {},
          verifiedDomains: ["fixture.test"],
        },
        { fetchImpl: stubFetch },
      ),
    ).rejects.toMatchObject({ code: "SSO_DISCOVERY_URL_INVALID" });
  });

  it("the sealed-secret law: the plaintext appears in NO column of ANY row (the whole-row scan); the read face renders only the hasSealedSecret flag", async () => {
    const row = await createOidc(TENANT_A, "Sealed probe");
    // The register read's own face: the envelope column is NOT part of the
    // row shape at all (the store's read columns omit it).
    expect(Object.keys(row)).not.toContain("clientSecretEnvelope");
    expect(row.hasSealedSecret).toBe(true);
    // The whole-row scan over the DB itself.
    const scan = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sso_configurations
       WHERE row_to_json(sso_configurations)::text LIKE '%fixture-secret-never-logged%'`,
    );
    expect(scan.rows[0]?.n ?? 0).toBe(0);
    // The envelope IS an AES-256-GCM envelope (the v1:KeyId:nonce:payload
    // shape — never the plaintext).
    const envelope = await withTenant(TENANT_A, () => store.readSealedEnvelope(row.id));
    expect(typeof (envelope as { envelope?: string } | null)?.envelope).toBe("string");
    expect((envelope as { envelope: string }).envelope).toMatch(/^v1:[^:]+:[^:]+:.+$/);
  });

  it("the status ladder: the test button drives DRAFT → VERIFIED (the harness constructs the login redirect); the no-domain floor refuses typed; VERIFIED → ACTIVE; ACTIVE → SUSPENDED → ACTIVE", async () => {
    const saml = await createSaml(TENANT_A, "Ladder SAML");
    const tested = await service.test(ACTOR, TENANT_A, saml.id);
    expect(tested.protocol).toBe("SAML");
    expect(tested.status).toBe("VERIFIED");
    if (tested.protocol !== "SAML") {
      throw new Error("expected the SAML arm");
    }
    expect(tested.saml.entityID).toBe("https://idp.fixture.test/Ladder%20SAML");
    expect(tested.saml.loginRedirectUrl).toMatch(
      /^https:\/\/idp\.fixture\.test\/sso\?SAMLRequest=/,
    );

    const activated = await service.activate(ACTOR, TENANT_A, saml.id);
    expect(activated.status).toBe("ACTIVE");

    const suspended = await service.suspend(ACTOR, TENANT_A, saml.id);
    expect(suspended.status).toBe("SUSPENDED");

    const resumed = await service.resume(ACTOR, TENANT_A, saml.id);
    expect(resumed.status).toBe("ACTIVE");
    // The slot is freed at the test's own end (the register's honest
    // terminal — the later waves' conflict probes expect a free SAML slot).
    await service.suspend(ACTOR, TENANT_A, saml.id);
    expect((await service.get(TENANT_A, saml.id)).status).toBe("SUSPENDED");

    // A DRAFT activation refuses typed (the ladder's own readable reason).
    const draft = await createSaml(TENANT_A, "Draft SAML");
    await expect(service.activate(ACTOR, TENANT_A, draft.id)).rejects.toBeInstanceOf(
      SsoStatusTransitionError,
    );

    // The no-domain floor: a configuration with zero verified domains never
    // reaches VERIFIED (the test refuses typed).
    const noDomain = await service.create(ACTOR, TENANT_A, {
      name: "No domain SAML",
      nameAr: null,
      protocol: "SAML",
      samlMetadata: validIdpMetadata("https://idp.fixture.test/nodomain"),
      oidcDiscoveryUrl: null,
      oidcClientId: null,
      clientSecret: null,
      attributeMapping: {},
      jitRules: { enabled: false },
      verifiedDomains: [],
    });
    await expect(service.test(ACTOR, TENANT_A, noDomain.id)).rejects.toBeInstanceOf(
      SsoVerifiedDomainRequiredError,
    );
  });

  it("the OIDC harness arm: the test button re-fetches the discovery and constructs the PKCE authorization URL", async () => {
    const oidc = await createOidc(TENANT_A, "Ladder OIDC");
    const tested = await service.test(ACTOR, TENANT_A, oidc.id, { fetchImpl: stubFetch });
    expect(tested.protocol).toBe("OIDC");
    expect(tested.status).toBe("VERIFIED");
    if (tested.protocol !== "OIDC") {
      throw new Error("expected the OIDC arm");
    }
    expect(tested.oidc.issuer).toBe("https://idp.fixture.test");
    expect(tested.oidc.pkceRequired).toBe(true);
    const url = new URL(tested.oidc.authorizationUrl);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("client_id")).toBe("erp-fixture-client");
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.searchParams.get("nonce")).toBeTruthy();
  });

  it("the one-active-per-protocol floor: a second SAML activation refuses typed with the incumbent's own number; a different protocol coexists", async () => {
    const first = await createSaml(TENANT_A, "Active SAML incumbent");
    await service.test(ACTOR, TENANT_A, first.id);
    const incumbent = await service.activate(ACTOR, TENANT_A, first.id);
    expect(incumbent.status).toBe("ACTIVE");

    const second = await createSaml(TENANT_A, "Active SAML challenger");
    await service.test(ACTOR, TENANT_A, second.id);
    const refusal = await service
      .activate(ACTOR, TENANT_A, second.id)
      .catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(SsoActiveConflictError);
    expect((refusal as SsoActiveConflictError).details).toMatchObject({
      incumbentConfigNo: incumbent.configNo,
    });

    // The different protocol coexists (ONE active per protocol — the
    // partial unique's own letter).
    const oidc = await createOidc(TENANT_A, "Active OIDC incumbent");
    await service.test(ACTOR, TENANT_A, oidc.id, { fetchImpl: stubFetch });
    const oidcActive = await service.activate(ACTOR, TENANT_A, oidc.id);
    expect(oidcActive.status).toBe("ACTIVE");

    // The slots are freed at the test's own end (the register's honest
    // terminal — the later waves' probes expect free SAML/OIDC slots).
    await service.suspend(ACTOR, TENANT_A, first.id);
    await service.suspend(ACTOR, TENANT_A, oidc.id);
  });

  it("the tested-artifact law: a metadata payload change on a VERIFIED configuration reverts it to DRAFT (the tenant re-runs the test button)", async () => {
    const saml = await createSaml(TENANT_A, "Retest SAML");
    await service.test(ACTOR, TENANT_A, saml.id);
    const reverted = await service.update(ACTOR, TENANT_A, saml.id, {
      samlMetadata: validIdpMetadata("https://idp.fixture.test/rotated-metadata"),
    });
    expect(reverted.status).toBe("DRAFT");
    // The re-test reopens the ladder.
    await service.test(ACTOR, TENANT_A, saml.id);
    const reactivated = await service.activate(ACTOR, TENANT_A, saml.id);
    expect(reactivated.status).toBe("ACTIVE");
    // The slot is freed at the test's own end (the register's honest
    // terminal — the later waves' conflict probes expect a free SAML slot).
    await service.suspend(ACTOR, TENANT_A, saml.id);
  });

  it("the JIT floor (D-04): JIT enabled with an allowed domain that is not a verified domain refuses typed at the save seam", async () => {
    await expect(
      service.create(ACTOR, TENANT_A, {
        name: "JIT unverified",
        nameAr: null,
        protocol: "SAML",
        samlMetadata: validIdpMetadata("https://idp.fixture.test/jit"),
        oidcDiscoveryUrl: null,
        oidcClientId: null,
        clientSecret: null,
        attributeMapping: {},
        jitRules: { enabled: true, allowedDomains: ["unverified.test"], defaultRole: "staff" },
        verifiedDomains: ["fixture.test"],
      }),
    ).rejects.toBeInstanceOf(SsoJitDomainNotVerifiedError);

    // The verified-domain shape floor: a malformed domain refuses typed.
    await expect(
      service.create(ACTOR, TENANT_A, {
        name: "Bad domain",
        nameAr: null,
        protocol: "SAML",
        samlMetadata: validIdpMetadata("https://idp.fixture.test/baddomain"),
        oidcDiscoveryUrl: null,
        oidcClientId: null,
        clientSecret: null,
        attributeMapping: {},
        jitRules: { enabled: false },
        verifiedDomains: ["NOT-lower.cased"],
      }),
    ).rejects.toBeInstanceOf(SsoDomainInvalidError);
  });

  it("the tenant isolation floor: tenant B's register is a different plane (its own numbers, its own active slot); the A7 discipline renders foreign ids identically to unknown ids", async () => {
    const bSaml = await createSaml(TENANT_B, "Tenant B SAML");
    await service.test(ACTOR, TENANT_B, bSaml.id);
    const active = await service.activate(ACTOR, TENANT_B, bSaml.id);
    expect(active.status).toBe("ACTIVE");
    // Tenant B's own sequence (tenant A's rows never number into B's).
    expect(active.configNo.endsWith("000001")).toBe(true);
    // The A7 discipline: a foreign id renders identically to an unknown id.
    const foreignFromA = await withTenant(TENANT_A, () =>
      store.findConfigById(active.id),
    );
    expect(foreignFromA).toBeUndefined();
    await expect(
      service.get(TENANT_B, "ffffffff-ffff-ffff-ffff-ffffffffffff"),
    ).rejects.toMatchObject({ code: "SSO_CONFIG_NOT_FOUND" });
    await expect(
      service.get(TENANT_B, "00000000-0000-0000-0000-000000000001"),
    ).rejects.toMatchObject({ code: "SSO_CONFIG_NOT_FOUND" });
  });

  it("the audit trail: every lifecycle act writes its sso_config.* event", async () => {
    const events = await su.query<{ action: string }>(
      `SELECT DISTINCT action FROM audit_events
       WHERE entity_type = 'sso_configuration' AND action LIKE 'sso_config.%'
       ORDER BY action`,
    );
    const actions = events.rows.map((row) => row.action);
    expect(actions).toContain("sso_config.created");
    expect(actions).toContain("sso_config.updated");
    expect(actions).toContain("sso_config.tested");
    expect(actions).toContain("sso_config.activated");
    expect(actions).toContain("sso_config.suspended");
    expect(actions).toContain("sso_config.resumed");
  });
});
