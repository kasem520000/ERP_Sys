import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-134 — T-02, CR-28/H-20/IN-28, dated 2026-12-08) SSO domain
 * errors. Codes are stable API contracts (ERROR_MODEL §4) — the HTTP layer
 * maps each to its status; A7-sensitive not-founds render identically for
 * unknown-vs-foreign ids (no existence disclosure). The family follows the
 * D-01…D-04 settled readings: the status ladder is DRAFT → VERIFIED →
 * ACTIVE → SUSPENDED (never a silent skip — the tenant's own
 * test-this-configuration button drives DRAFT → VERIFIED), ONE ACTIVE per
 * protocol (the partial unique's typed face), the SAML metadata import is
 * metadata-first (parse + shape-validated at save, D-02), the OIDC
 * discovery is fetched + validated at save (D-03), and an unverified domain
 * is the typed JIT-provisioning-abuse refusal (D-04).
 *
 * This module NEVER posts (ledger-free by design — the SSO register gates
 * authentication, it never journals; the red line §6.3).
 */

export class SsoConfigNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("SSO_CONFIG_NOT_FOUND", `sso configuration ${id} does not exist in this tenant`);
  }
}

/** The display-name floor (the register's own required act). */
export class SsoNameRequiredError extends DomainError {
  constructor() {
    super("SSO_NAME_REQUIRED", "the configuration must carry a display name (1–200 chars)");
  }
}

/** D-01: the protocol floor — SAML | OIDC, exactly one, never both. */
export class SsoProtocolInvalidError extends DomainError {
  constructor(protocol: string) {
    super(
      "SSO_PROTOCOL_INVALID",
      `the protocol ${protocol} is not one of SAML | OIDC`,
      { protocol },
    );
  }
}

/**
 * D-02: the SAML metadata import's typed refusal — the XML is unparseable
 * or the parsed document is not an IdP entity descriptor with the required
 * shape (entityID + at least one signing certificate + at least one SSO
 * redirect endpoint).
 */
export class SsoSamlMetadataInvalidError extends DomainError {
  constructor(cause: string) {
    super(
      "SSO_SAML_METADATA_INVALID",
      `the SAML IdP metadata is invalid: ${cause}`,
      { cause },
    );
  }
}

/**
 * D-02/D-03: the protocol-payload XOR floor (the DB CHECK's own service-side
 * face — the typed refusal BEFORE the database constraint, so the tenant
 * sees a readable error): SAML requires the metadata XML and refuses a
 * discovery URL; OIDC requires the discovery URL and refuses the metadata.
 */
export class SsoProtocolPayloadMismatchError extends DomainError {
  constructor(protocol: "SAML" | "OIDC", cause: string) {
    super(
      "SSO_PROTOCOL_PAYLOAD_MISMATCH",
      `the ${protocol} configuration payload is wrong: ${cause}`,
      { protocol, cause },
    );
  }
}

/** D-03: the OIDC discovery URL's transport floor — https only, never http. */
export class SsoDiscoveryUrlInvalidError extends DomainError {
  constructor(url: string) {
    super(
      "SSO_DISCOVERY_URL_INVALID",
      `the OIDC discovery url ${url} is not a valid https endpoint (the transport floor)`,
      { url },
    );
  }
}

/**
 * D-03: the OIDC discovery fetch's typed refusal — the issuer's well-known
 * document is unreachable or not a valid issuer document (the fetch's own
 * cause carried in details, never swallowed).
 */
export class SsoDiscoveryFailedError extends DomainError {
  constructor(issuer: string, cause: string) {
    super(
      "SSO_DISCOVERY_FAILED",
      `the OIDC discovery for ${issuer} failed: ${cause}`,
      { issuer, cause },
    );
  }
}

/**
 * D-01: the status ladder's typed refusal — only the declared transitions
 * exist (DRAFT → VERIFIED via the test button; VERIFIED → ACTIVE; ACTIVE →
 * SUSPENDED; SUSPENDED → ACTIVE); every other step is refused with the
 * ladder's own readable reason (never a silent skip).
 */
export class SsoStatusTransitionError extends DomainError {
  constructor(from: string, to: string, cause: string) {
    super(
      "SSO_STATUS_TRANSITION_INVALID",
      `the status transition ${from} → ${to} is refused: ${cause}`,
      { from, to, cause },
    );
  }
}

/**
 * D-01: the ONE-ACTIVE-per-protocol floor — the partial unique
 * `ux_sso_configurations_tenant_active_protocol`'s typed face: a second
 * activation for the same protocol is refused with the incumbent's own
 * number (the tenant sees WHICH configuration holds the slot).
 */
export class SsoActiveConflictError extends DomainError {
  constructor(protocol: "SAML" | "OIDC", incumbentConfigNo: string) {
    super(
      "SSO_ACTIVE_CONFLICT",
      `an ACTIVE ${protocol} configuration already exists (${incumbentConfigNo}) — suspend it first (one active per protocol)`,
      { protocol, incumbentConfigNo },
    );
  }
}

/**
 * D-01/the DB CHECK `ck_sso_configurations_verified_implies_tested`'s
 * service-side face: a configuration may only leave DRAFT (toward
 * VERIFIED/ACTIVE) when at least one verified email domain is recorded —
 * the domain verification is mandatory before activation (the phase doc
 * §7's own mitigation).
 */
export class SsoVerifiedDomainRequiredError extends DomainError {
  constructor(configNo: string) {
    super(
      "SSO_VERIFIED_DOMAIN_REQUIRED",
      `configuration ${configNo} records no verified email domain — verify at least one domain before this act (the JIT-provisioning floor)`,
      { configNo },
    );
  }
}

/** The verified-domains shape floor: lower-cased dotted domains, ≥2 chars. */
export class SsoDomainInvalidError extends DomainError {
  constructor(domain: string) {
    super(
      "SSO_DOMAIN_INVALID",
      `the email domain ${domain} is not a valid lower-cased dotted domain (e.g. acme.com)`,
      { domain },
    );
  }
}

/**
 * D-04: the account-linking/JIT floor at the configuration seam — JIT
 * provisioning rules must name at least one allowed domain when enabled,
 * and every allowed domain must be a VERIFIED domain of the same
 * configuration (the three-way AND's own floor, checked at save so the
 * misconfiguration never reaches the login seam).
 */
export class SsoJitDomainNotVerifiedError extends DomainError {
  constructor(domain: string) {
    super(
      "SSO_JIT_DOMAIN_NOT_VERIFIED",
      `the JIT allowed domain ${domain} is not a verified email domain of this configuration — verify the domain before enabling JIT for it`,
      { domain },
    );
  }
}

/** The attribute-mapping shape floor: the platform user fields are a closed
 * set (email · fullName · externalId) — an unknown target refuses typed. */
export class SsoAttributeMappingInvalidError extends DomainError {
  constructor(field: string) {
    super(
      "SSO_ATTRIBUTE_MAPPING_INVALID",
      `the attribute mapping targets the unknown platform user field ${field} (the closed set: email · fullName · externalId)`,
      { field },
    );
  }
}

/**
 * D-02: the strict-verification harness's typed failure family — the
 * test-this-configuration run's own verdict shapes (unsigned assertions,
 * audience mismatches, expired/not-yet-valid windows — each a named cause,
 * never a generic parse error).
 */
export class SsoTestFailedError extends DomainError {
  constructor(configNo: string, protocol: "SAML" | "OIDC", cause: string) {
    super(
      "SSO_TEST_FAILED",
      `the ${protocol} test for configuration ${configNo} failed: ${cause}`,
      { configNo, protocol, cause },
    );
  }
}

/** The OIDC client-id floor — a discovery-validated configuration needs its
 * client id before the harness can build the authorization URL. */
export class SsoClientIdRequiredError extends DomainError {
  constructor(configNo: string) {
    super(
      "SSO_CLIENT_ID_REQUIRED",
      `configuration ${configNo} records no OIDC client id — set it before testing/activating the OIDC flow`,
      { configNo },
    );
  }
}

/** The client-secret floor: an empty string is not a secret (the sealed
 * envelope's own input shape — omit the field when there is none). */
export class SsoClientSecretInvalidError extends DomainError {
  constructor(cause: string) {
    super("SSO_CLIENT_SECRET_INVALID", `the client secret is invalid: ${cause}`, { cause });
  }
}

/**
 * PHASE-058 (W-135 — T-03, dated 2026-12-08): the LOGIN INTEGRATION family —
 * the two PUBLIC routes' typed rejections (the pre-session class; the state
 * + the protocol verification + the D-04 account-linking/JIT floors).
 */

/** The redirect resolution's refusal — no ACTIVE configuration verifies the
 * presented email's domain (the email-first login surface's own typed
 * answer; never an oracle beyond the domain itself, which the user typed). */
export class SsoLoginNotFoundError extends DomainError {
  constructor(emailDomain: string) {
    super(
      "SSO_LOGIN_NOT_FOUND",
      `no active SSO configuration verifies the email domain ${emailDomain} — sign in with your password or contact your administrator`,
      { emailDomain },
    );
  }
}

/** The single-use state's refusal — missing, expired, or already consumed
 * (the D-03 single-use law; a replayed state never resolves twice). */
export class SsoStateInvalidError extends DomainError {
  constructor() {
    super(
      "SSO_STATE_INVALID",
      "the login state is missing, expired, or already used — restart the sign-in flow",
    );
  }
}

/** The SAML verification refusal — the strict-verification harness at the
 * login seam (D-02): signature, audience, or window failures, each a named
 * cause (never a generic parse error). */
export class SsoAssertionInvalidError extends DomainError {
  constructor(cause: string) {
    super("SSO_ASSERTION_INVALID", `the SAML assertion was refused: ${cause}`, { cause });
  }
}

/** The OIDC exchange refusal — the code grant's own failure (the token
 * endpoint's or the id-token validation's named cause — iss · aud · exp ·
 * iat · nonce ride openid-client's own validated path). */
export class SsoCodeExchangeError extends DomainError {
  constructor(cause: string) {
    super("SSO_CODE_EXCHANGE_FAILED", `the OIDC code exchange was refused: ${cause}`, { cause });
  }
}

/**
 * D-04 THE ACCOUNT-LINKING/JIT FLOOR (the phase doc §7's own mitigation,
 * at the login seam): an assertion whose email domain is NOT verified on
 * the tenant's ACTIVE configuration refuses TYPED — an unverified domain
 * can never link an account nor provision one, whether JIT is enabled or
 * not (the identity/sso-domain-not-verified law).
 */
export class SsoDomainNotVerifiedError extends DomainError {
  constructor(email: string) {
    super(
      "SSO_DOMAIN_NOT_VERIFIED",
      `the email domain of ${email} is not verified on this tenant's SSO configuration — the account cannot be linked or provisioned`,
      { email },
    );
  }
}

/** The JIT three-way AND's refusal (D-04): the user does not exist and the
 * JIT rules do not provision this domain (JIT disabled, or the domain not
 * in the allowlist). */
export class SsoJitNotPermittedError extends DomainError {
  constructor(email: string) {
    super(
      "SSO_JIT_NOT_PERMITTED",
      `no platform account exists for ${email} and the just-in-time provisioning rules do not permit creating one — contact your administrator`,
      { email },
    );
  }
}
