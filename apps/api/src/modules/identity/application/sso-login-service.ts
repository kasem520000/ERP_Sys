import { randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  SsoAssertionInvalidError,
  SsoCodeExchangeError,
  SsoDomainNotVerifiedError,
  SsoJitNotPermittedError,
  SsoLoginNotFoundError,
} from "../domain/sso-errors";
import {
  buildLoginRequest,
  readString,
  verifyLoginResponse,
} from "../domain/saml-metadata";
import {
  buildAuthorizationUrl,
  exchangeCode,
  validateDiscovery,
  type DiscoveryFetch,
} from "../domain/oidc-discovery";
import { openSecret, sealSecret } from "../infrastructure/secret-envelope";
import {
  mintStateToken,
  popState,
  putState,
} from "../infrastructure/sso-login-state";
import * as store from "../infrastructure/sso.store";
import * as users from "../infrastructure/identity.store";
import { SessionService } from "./session-service";

/**
 * PHASE-058 (W-135 — T-03, CR-28/H-20/IN-28, dated 2026-12-08): THE SSO
 * LOGIN INTEGRATION — the two PUBLIC routes' service (the pre-session
 * class; matrix §3.34's own route-plane reading):
 *
 * - THE TENANT-RESOLVED IDP REDIRECT (`resolveRedirect`): the email-first
 *   login surface — the email's DOMAIN resolves the tenant + its ACTIVE
 *   configuration through `erp.sso_login_resolve` (migration 0188, the
 *   0181 pre-GUC precedent; only ACTIVE rows resolve — the activation
 *   ladder's own letter). The protocol preference is SAML first (the
 *   deterministic convention, disclosed), then OIDC. The redirect is
 *   minted with a single-use 128-bit state the server registers (the
 *   SAML AuthnRequest's id / the OIDC state + nonce + PKCE verifier —
 *   the register's own word binds tenant + configuration; the callback
 *   NEVER trusts a client-supplied tenant).
 *
 * - THE CALLBACK (`completeLogin`): pops the single-use state (a replay
 *   never resolves twice), re-reads the configuration under the tenant
 *   scope, and verifies STRICTLY — SAML through samlify's own path
 *   (signature + audience + window + the InResponseTo anchor), OIDC
 *   through openid-client's authorizationCodeGrant (iss · aud · exp ·
 *   iat · nonce + the PKCE verifier). Then THE ACCOUNT-LINKING POLICY
 *   (D-04): the ASSERTION email's domain must be VERIFIED on the
 *   configuration (an unverified domain never links, never provisions —
 *   the typed SSO_DOMAIN_NOT_VERIFIED refusal, the phase doc §7's own
 *   mitigation); an existing platform user links (with a membership
 *   added under the JIT rules when they permit); a new user provisions
 *   ONLY through the three-way AND (JIT enabled + the domain in the
 *   allowlist + the domain verified — defaulting to the least-privileged
 *   `viewer` role template when the rules name none). The session rides
 *   the SAME SessionService the password login issues through
 *   (mfaGatePassed: true — the federated assertion IS the primary
 *   authentication; the shipped password/TOTP stack is untouched).
 *
 * This service NEVER posts (ledger-free by design — the login plane gates
 * authentication, it never journals; the red line §6.3).
 */

const DEFAULT_SP_ENTITY_ID = "https://erp.platform/saml/metadata";
const DEFAULT_CALLBACK_URL = "https://erp.platform/sso/callback";

/** The JIT default role (the least-privileged template — the safe default;
 * the tenant composes the membership upward from the console). */
const JIT_DEFAULT_ROLE_KEY = "viewer";

const EMAIL_SHAPE = /^[^@\s]+@([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)$/;

export interface SsoRedirectOptions {
  readonly fetchImpl?: DiscoveryFetch;
  readonly spEntityId?: string;
  readonly callbackUrl?: string;
}

export interface SsoLoginRedirect {
  readonly protocol: "SAML" | "OIDC";
  readonly redirectUrl: string;
}

export type SsoCallbackPayload =
  | { readonly samlResponse: string; readonly relayState: string }
  | { readonly code: string; readonly state: string };

export interface SsoLoginResult {
  readonly token: string;
  readonly sessionId: string;
  readonly expiresAt: string;
  readonly user: { id: string; email: string; fullName: string; locale: string };
  readonly provisioned: boolean;
}

@Injectable()
export class SsoLoginService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  /** THE TENANT-RESOLVED IDP REDIRECT (the login route's act). */
  async resolveRedirect(
    email: string,
    options?: SsoRedirectOptions,
  ): Promise<SsoLoginRedirect> {
    const normalized = email.trim().toLowerCase();
    const match = EMAIL_SHAPE.exec(normalized);
    if (match === null) {
      throw new SsoLoginNotFoundError("(the email shape is not an address)");
    }
    const domain = match[1]!.toLowerCase();
    const configs = await store.resolveLoginByEmailDomain(domain);
    if (configs.length === 0) {
      throw new SsoLoginNotFoundError(domain);
    }
    // THE PROTOCOL PREFERENCE: SAML first (the deterministic convention —
    // at most one ACTIVE per protocol, the strict partial unique's letter).
    const config =
      configs.find((row) => row.protocol === "SAML") ??
      configs.find((row) => row.protocol === "OIDC");
    if (config === undefined) {
      throw new SsoLoginNotFoundError(domain);
    }
    const stateToken = mintStateToken();
    if (config.protocol === "SAML") {
      if (config.samlMetadata === null) {
        throw new SsoLoginNotFoundError(`${domain} (a SAML configuration without stored metadata)`);
      }
      const request = buildLoginRequest({
        spEntityId: options?.spEntityId ?? DEFAULT_SP_ENTITY_ID,
        xml: config.samlMetadata,
        relayState: stateToken,
      });
      putState(stateToken, {
        tenantId: config.tenantId,
        configId: config.configId,
        protocol: "SAML",
        requestId: request.requestId,
        email: normalized,
      });
      return { protocol: "SAML", redirectUrl: request.redirectUrl };
    }
    if (config.oidcDiscoveryUrl === null) {
      throw new SsoLoginNotFoundError(`${domain} (an OIDC configuration without a discovery URL)`);
    }
    // The discovery document re-validated at the redirect seam (the same
    // shape floor as the save seam — D-03), then the PKCE authorization
    // URL (S256 mandatory). The BUILT URL's own state + nonce + PKCE pair
    // are the register's entry — the challenge in the URL and the
    // verifier in the register are the SAME pair, bound at construction.
    const discovery = await validateDiscovery(config.oidcDiscoveryUrl, {
      fetchImpl: options?.fetchImpl,
    });
    const built = buildAuthorizationUrl({
      configNo: config.configNo,
      clientId: config.oidcClientId ?? "",
      authorizationEndpoint: discovery.authorizationEndpoint,
      redirectUri: options?.callbackUrl ?? DEFAULT_CALLBACK_URL,
      codeChallengeMethodsOfDiscovery: discovery.codeChallengeMethods,
    });
    putState(built.state, {
      tenantId: config.tenantId,
      configId: config.configId,
      protocol: "OIDC",
      pkceVerifier: built.verifier,
      nonce: built.nonce,
      email: normalized,
    });
    return { protocol: "OIDC", redirectUrl: built.url };
  }

  /** THE CALLBACK (the strict verification + the account-linking/JIT policy
   * + the session issuance). */
  async completeLogin(
    payload: SsoCallbackPayload,
    options?: SsoRedirectOptions,
  ): Promise<SsoLoginResult> {
    const stateToken = "samlResponse" in payload ? payload.relayState : payload.state;
    const entry = popState(stateToken);
    const resolved = await withTenant(entry.tenantId, async (tx) => {
      const config = await store.findConfigById(entry.configId);
      if (config === undefined || config.status !== "ACTIVE") {
        throw new SsoLoginNotFoundError(entry.email.split("@")[1] ?? "");
      }
      const verifiedDomains = new Set(config.verifiedDomains);
      let email: string | null;
      let fullName: string | null;
      let claimsSub: string | null = null;
      if (entry.protocol === "SAML") {
        if (!("samlResponse" in payload)) {
          throw new SsoAssertionInvalidError("the SAML callback carries no SAMLResponse");
        }
        const metadata = await store.readSamlMetadata(entry.configId);
        if (metadata === undefined) {
          throw new SsoAssertionInvalidError("the stored IdP metadata is absent");
        }
        const verified = await verifyLoginResponse({
          configNo: config.configNo,
          spEntityId: options?.spEntityId ?? DEFAULT_SP_ENTITY_ID,
          xml: metadata,
          samlResponseBase64: payload.samlResponse,
          expectedRequestId: entry.requestId ?? "",
        });
        // THE ATTRIBUTE MAPPING (the IdP claim → the platform field): the
        // closed set is email · fullName · externalId; unmapped claims are
        // ignored (never an open string surface).
        const mapping = config.attributeMapping as Record<string, unknown>;
        const emailClaim = typeof mapping.email === "string" && mapping.email.length > 0
          ? mapping.email
          : "email";
        const nameClaim = typeof mapping.fullName === "string" && mapping.fullName.length > 0
          ? mapping.fullName
          : "displayname";
        email =
          readString(verified.attributes[emailClaim]) ??
          (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(verified.nameID) ? verified.nameID : null);
        fullName = readString(verified.attributes[nameClaim]);
      } else {
        if (!("code" in payload)) {
          throw new SsoCodeExchangeError("the OIDC callback carries no code");
        }
        if (config.oidcDiscoveryUrl === null) {
          throw new SsoCodeExchangeError("the stored discovery URL is absent");
        }
        const envelope = await store.readSealedEnvelope(entry.configId);
        const clientSecret =
          envelope !== null && typeof envelope.envelope === "string"
            ? openSecret(envelope.envelope)
            : null;
        const claims = await exchangeCode({
          configNo: config.configNo,
          discoveryUrl: config.oidcDiscoveryUrl,
          clientId: config.oidcClientId ?? "",
          clientSecret,
          callbackUrl: options?.callbackUrl ?? DEFAULT_CALLBACK_URL,
          code: payload.code,
          pkceVerifier: entry.pkceVerifier ?? "",
          expectedState: stateToken,
          expectedNonce: entry.nonce ?? "",
          fetchImpl: options?.fetchImpl,
        });
        email = claims.email;
        fullName = claims.name;
        claimsSub = claims.sub;
      }
      if (email === null || !EMAIL_SHAPE.test(email)) {
        throw new SsoAssertionInvalidError("the assertion carries no usable email claim");
      }
      const normalizedEmail = email.trim().toLowerCase();
      const emailDomain = normalizedEmail.split("@")[1] ?? "";
      if (!verifiedDomains.has(emailDomain)) {
        // D-04 THE TYPED REFUSAL (the phase doc §7's own mitigation): an
        // unverified domain never links an account nor provisions one.
        throw new SsoDomainNotVerifiedError(normalizedEmail);
      }

      // THE ACCOUNT-LINKING POLICY (D-04): the existing user links (the
      // domain is verified); the membership floor applies (the JIT rules
      // add one when they permit).
      let user = await users.findUserByEmail(normalizedEmail);
      let provisioned = false;
      if (user === undefined) {
        const jit = jitRulesOf(config.jitRules);
        const allowed =
          jit.enabled && jit.allowedDomains.includes(emailDomain);
        if (!allowed) {
          throw new SsoJitNotPermittedError(normalizedEmail);
        }
        // JIT PROVISIONING (the three-way AND held): the least-privileged
        // default role; the password hash is a never-guessable random value
        // (the federated user never uses a password — the shipped stack
        // untouched).
        user = await users.insertUser(
          {
            email: normalizedEmail,
            fullName: fullName ?? normalizedEmail.split("@")[0]!,
            passwordHash: sealSecret(randomBytes(32).toString("base64url")),
            status: "ACTIVE",
          },
          tx,
        );
        provisioned = true;
      }
      // The membership floor: an ACTIVE membership in THIS tenant (a
      // globally-existing user without one provisions through the same JIT
      // rules — the honest reading of the account-linking policy).
      const memberships = await users.membershipOptions(user.id);
      const own = memberships.find(
        (row) => row.tenantId === entry.tenantId && row.membershipStatus === "ACTIVE" && row.tenantStatus === "ACTIVE",
      );
      if (own === undefined) {
        const jit = jitRulesOf(config.jitRules);
        const existingMembership = memberships.find(
          (row) => row.tenantId === entry.tenantId,
        );
        if (existingMembership === undefined) {
          if (!(jit.enabled && jit.allowedDomains.includes(emailDomain))) {
            throw new SsoJitNotPermittedError(normalizedEmail);
          }
          await this.addJitMembership(entry.tenantId, user.id, jit.defaultRole);
        } else {
          throw new SsoJitNotPermittedError(
            `${normalizedEmail} (the platform account exists but its membership in this tenant is not active — contact your administrator)`,
          );
        }
      }
      await users.markLoginSuccess(user.id, tx);
      await this.audit.record({
        action: provisioned ? "sso_login.user_provisioned" : "sso_login.succeeded",
        entityType: "user",
        entityId: user.id,
        actorId: user.id,
        after: {
          protocol: entry.protocol,
          configNo: config.configNo,
          email: normalizedEmail,
          claimsSub,
        },
      });
      // The withTenant return shape: the provisioning commits HERE (the
      // session issuance rides a SEPARATE pool connection — a JIT-provided
      // user row is only visible to the sessions FK once the provisioning
      // transaction has committed; the same atomicity reading as the
      // invitation accept).
      return {
        user,
        provisioned,
        normalizedEmail,
      };
    });
    const issued = await this.sessions.issue({
      userId: resolved.user.id,
      activeTenantId: entry.tenantId,
    });
    return {
      token: issued.token,
      sessionId: issued.sessionId,
      expiresAt: issued.expiresAt,
      user: {
        id: resolved.user.id,
        email: resolved.user.email,
        fullName: resolved.user.fullName,
        locale: resolved.user.locale,
      },
      provisioned: resolved.provisioned,
    };
  }

  /** The JIT membership (the role resolution: the tenant's own role by
   * key, else the system template clone — defaulting to the
   * least-privileged template; the ambient tenant scope owns the
   * writes). */
  private async addJitMembership(
    tenantId: string,
    userId: string,
    roleKey: string | null,
  ): Promise<void> {
    const key = roleKey !== null && roleKey.length > 0 ? roleKey : JIT_DEFAULT_ROLE_KEY;
    const existing = await users.findTenantRoleByKey(tenantId, key);
    const role =
      existing ??
      (await users
        .cloneSystemTemplate(key, tenantId)
        .catch(() => users.cloneSystemTemplate(JIT_DEFAULT_ROLE_KEY, tenantId)));
    await users.insertMembership({ tenantId, userId, roleId: role.id });
  }
}

/** The JIT rules' runtime shape (the save seam's own normalized form). */
function jitRulesOf(
  rules: Record<string, unknown>,
): { enabled: boolean; allowedDomains: readonly string[]; defaultRole: string | null } {
  const enabled = rules.enabled === true;
  const allowedDomains = Array.isArray(rules.allowedDomains)
    ? rules.allowedDomains.filter((entry): entry is string => typeof entry === "string")
    : [];
  const defaultRole = typeof rules.defaultRole === "string" && rules.defaultRole.length > 0
    ? rules.defaultRole
    : null;
  return { enabled, allowedDomains, defaultRole };
}
