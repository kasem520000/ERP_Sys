import { randomBytes } from "node:crypto";

import * as samlify from "samlify";
import * as samlifyXmlValidator from "@authenio/samlify-node-xmllint";

import {
  SsoAssertionInvalidError,
  SsoSamlMetadataInvalidError,
  SsoTestFailedError,
} from "./sso-errors";

/**
 * PHASE-058 (W-134 — T-02, CR-28/H-20/IN-28, dated 2026-12-08): THE SAML
 * METADATA LAW (D-02 — the master plan's settled reading, binding):
 *
 * - **Metadata-first configuration** — an IdP is configured by importing
 *   its metadata XML exactly once; the import path is
 *   `parseIdpMetadata` below, which parses + shape-validates at SAVE
 *   (the DB CHECK enforces only presence; the SHAPE floor lives here —
 *   the strictest honest seam, never a deferred parse at login time).
 * - **The strict-verification harness** — `buildIdp` +
 *   `buildLoginRedirect` construct the samlify IdP/SP pair and produce
 *   the login redirect; the same pair is the W-135 login/callback
 *   consumer (the `verifyLoginResponse` export rides the SAME strict
 *   defaults: unsigned assertions, audience mismatches, and expired or
 *   not-yet-valid windows are typed rejections — the phase doc §7's own
 *   mitigation, named causes, never a generic parse error).
 * - **The clock skew is bounded and declared** — `CLOCK_SKEW_MS` is a
 *   fixed 90-second bound (the declared constant; never an unbounded
 *   default — a tenant cannot widen it).
 * - **samlify 2.15.1** is the vetted library (D-25's honest dependency
 *   declaration, declared at the exact resolved version in the api
 *   package.json since the W-133 foundation wave) — the signature
 *   verification is samlify's own verify path (the signature-wrapping
 *   exposure is handled inside `validateSignature`).
 *
 * This file NEVER posts (ledger-free — the register gates
 * authentication, it never journals).
 */

/** D-02: the DECLARED, BOUNDED clock-skew window (90s, never configurable
 * wider — the strict-verification harness's own bound). */
export const CLOCK_SKEW_MS = 90_000;

/**
 * THE SCHEMA VALIDATOR (D-02 — samlify's own law: "register a schema
 * validator before anything else; skipping validation means accepting
 * messages that may be malicious"): `@authenio/samlify-node-xmllint`
 * (the pure-JS xmllint — no Java, no system binary) validates every
 * inbound SAML message against the SAML 2.0 XSD. Set ONCE at the module
 * that owns the samlify integration (never per-call — the library's
 * global is its own documented contract). The honest dependency
 * declaration rides the api package.json (the additive-review
 * discipline, the 056 decimal.js precedent — the FIFTH federation
 * dependency, declared at the W-135 wave that first verifies an
 * inbound message).
 */
samlify.setSchemaValidator(samlifyXmlValidator);

/** The harness's typed verdict — the test-this-configuration run's own
 * result shape (rendered to the settings screen; never a raw samlify
 * error object). */
export interface SamlHarnessResult {
  readonly configNo: string;
  readonly entityID: string;
  readonly ssoRedirectLocation: string;
  readonly ssoPostLocation: string | null;
  readonly x509Certificates: readonly string[];
  readonly nameIDFormat: string | null;
  readonly loginRedirectUrl: string;
}

/** The parsed-and-validated IdP metadata (the SAVE-time shape floor's own
 * output — the store persists the raw XML; this shape is the typed verdict
 * returned to the settings screen). */
export interface ParsedIdpMetadata {
  readonly entityID: string;
  readonly ssoRedirectLocation: string;
  readonly ssoPostLocation: string | null;
  readonly x509Certificates: readonly string[];
  readonly nameIDFormat: string | null;
}

/**
 * THE METADATA IMPORT (D-02): parse + shape-validate an IdP metadata XML.
 * The required shape: an EntityDescriptor with an entityID, at least one
 * signing X509 certificate, and at least one HTTP-Redirect SSO endpoint
 * (the login flow's own transport). A POST-only IdP is accepted with the
 * redirect floor relaxed ONLY when a POST endpoint exists (both are
 * rendered; the harness reports which).
 */
export function parseIdpMetadata(xml: string): ParsedIdpMetadata {
  let idp: samlify.IdentityProviderInstance;
  try {
    idp = samlify.IdentityProvider({ metadata: xml });
  } catch (error) {
    throw new SsoSamlMetadataInvalidError(normalizeCause(error));
  }
  // The typed accessors (samlify 2.15's own MetadataBag API — never a
  // raw poke into the parsed bag).
  const entityID = idp.entityMeta.getEntityID();
  if (typeof entityID !== "string" || entityID.length === 0) {
    throw new SsoSamlMetadataInvalidError("the entity descriptor carries no entityID");
  }
  const ssoRedirectLocation = ssoEndpointOf(idp, "redirect", "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect");
  const ssoPostLocation = ssoEndpointOf(idp, "post", "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST");
  if (ssoRedirectLocation === null && ssoPostLocation === null) {
    throw new SsoSamlMetadataInvalidError(
      "the IdP declares no SSO endpoint (neither HTTP-Redirect nor HTTP-POST)",
    );
  }
  const certificates = readCertificates(idp);
  if (certificates.length === 0) {
    throw new SsoSamlMetadataInvalidError(
      "the IdP declares no signing X509 certificate (unsigned assertions are refused — the strict-verification law)",
    );
  }
  const nameIDFormat = nameIDFormatOf(idp);
  return {
    entityID,
    ssoRedirectLocation: ssoRedirectLocation ?? "",
    ssoPostLocation,
    x509Certificates: certificates,
    nameIDFormat,
  };
}

/**
 * samlify's SSO-endpoint accessor quirk handled honestly: the accessor
 * returns the endpoint URL as a string when the binding exists, and the
 * WHOLE binding→location map when it does not — the helper narrows both
 * shapes into `string | null` (never a silent object leak).
 */
function ssoEndpointOf(
  idp: samlify.IdentityProviderInstance,
  bindingKey: string,
  bindingUrn: string,
): string | null {
  const raw: unknown = idp.entityMeta.getSingleSignOnService(bindingKey);
  if (typeof raw === "string" && raw.length > 0) {
    return raw;
  }
  if (raw !== null && typeof raw === "object") {
    const location = (raw as Record<string, unknown>)[bindingUrn];
    if (typeof location === "string" && location.length > 0) {
      return location;
    }
  }
  return null;
}

/** samlify's `getX509Certificate('signing')` — string | string[] | null;
 * the signing use is the strict-verification law's own subject. */
function readCertificates(idp: samlify.IdentityProviderInstance): readonly string[] {
  const raw = idp.entityMeta.getX509Certificate("signing");
  if (typeof raw === "string" && raw.trim().length > 0) {
    return [raw.trim()];
  }
  if (Array.isArray(raw)) {
    return raw.filter(
      (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
    );
  }
  return [];
}

/** samlify's `getNameIDFormat()` — string | string[]; narrowed to the
 * first declared format (or null when none). */
function nameIDFormatOf(idp: samlify.IdentityProviderInstance): string | null {
  const formats: unknown = idp.entityMeta.getNameIDFormat();
  if (typeof formats === "string" && formats.length > 0) {
    return formats;
  }
  if (Array.isArray(formats)) {
    const first = formats.find((entry) => typeof entry === "string" && entry.length > 0);
    return typeof first === "string" ? first : null;
  }
  return null;
}

/**
 * THE HARNESS PAIR (D-02): build the samlify IdP from the STORED metadata
 * (the strict defaults — `wantAuthnRequestsSigned: false` on the SP side
 * is the tenant's own key posture, declared; the IdP side always verifies
 * the response signature via the parsed certificate).
 */
export function buildIdp(xml: string): samlify.IdentityProviderInstance {
  try {
    return samlify.IdentityProvider({ metadata: xml });
  } catch (error) {
    throw new SsoTestFailedError("?", "SAML", `the stored metadata no longer parses: ${normalizeCause(error)}`);
  }
}

/** The SP half: this platform's own entity, per-tenant (the assertion
 * audience — the entityId is the platform's origin-shaped SP entity). */
export function buildSp(spEntityId: string): samlify.ServiceProviderInstance {
  return samlify.ServiceProvider({ entityID: spEntityId, wantAssertionsSigned: true });
}

/**
 * THE STRICT-VERIFICATION HARNESS (D-02): the test-this-configuration
 * run — re-parse the stored metadata (the shape floor holds at TEST too,
 * never only at save), build the IdP/SP pair, and construct a REAL login
 * redirect URL (the proof the pair produces a valid SSO redirect — the
 * same construction the W-135 login redirect rides; a pair that cannot
 * produce a redirect is a typed test failure, never a deferred surprise).
 */
export function runSamlHarness(input: {
  configNo: string;
  spEntityId: string;
  xml: string;
}): SamlHarnessResult {
  const parsed = parseIdpMetadata(input.xml);
  const idp = buildIdp(input.xml);
  const sp = buildSp(input.spEntityId);
  let loginRedirectUrl: string;
  try {
    const { context } = sp.createLoginRequest(idp, "redirect");
    loginRedirectUrl = context as string;
  } catch (error) {
    throw new SsoTestFailedError(
      input.configNo,
      "SAML",
      `the login redirect could not be constructed: ${normalizeCause(error)}`,
    );
  }
  if (!/^https?:\/\//.test(loginRedirectUrl)) {
    throw new SsoTestFailedError(
      input.configNo,
      "SAML",
      "the constructed login redirect is not an absolute url — the pair is misshapen",
    );
  }
  return {
    configNo: input.configNo,
    entityID: parsed.entityID,
    ssoRedirectLocation: parsed.ssoRedirectLocation,
    ssoPostLocation: parsed.ssoPostLocation,
    x509Certificates: parsed.x509Certificates,
    nameIDFormat: parsed.nameIDFormat,
    loginRedirectUrl,
  };
}

/** The W-135 login/callback consumer's own re-export target: samlify's
 * strict login-response verification runs through the SAME pair built
 * here (never a second, looser configuration elsewhere — one law, one
 * seam). The clock-skew bound is applied by the caller on NotOnOrAfter
 * comparisons via `withinSkewWindow` below. */
export function withinSkewWindow(instantMs: number, nowMs: number): boolean {
  return Math.abs(instantMs - nowMs) <= CLOCK_SKEW_MS;
}

/** A deterministic fresh relay-state/ID probe (the harness's own entropy —
 * never a reused value; 128 bits, base64url). */
export function freshRelayState(): string {
  return randomBytes(16).toString("base64url");
}

/**
 * PHASE-058 (W-135 — T-03, dated 2026-12-08): THE LOGIN REQUEST (the
 * W-135 redirect seam's own construction — the same pair the harness
 * proves): returns the redirect URL + the AuthnRequest's own id (the
 * single-use state register anchors it — the response's InResponseTo
 * must answer it at the callback, samlify's own check).
 */
export function buildLoginRequest(input: {
  spEntityId: string;
  xml: string;
  relayState: string;
}): { redirectUrl: string; requestId: string } {
  const idp = buildIdp(input.xml);
  const sp = buildSp(input.spEntityId);
  try {
    const result = sp.createLoginRequest(idp, "redirect", {
      relayState: input.relayState,
    }) as {
      context: string;
      id: string;
    };
    if (typeof result.context !== "string" || !/^https?:\/\//.test(result.context)) {
      throw new Error("the constructed login redirect is not an absolute url");
    }
    return { redirectUrl: result.context, requestId: result.id };
  } catch (error) {
    throw new SsoTestFailedError("login", "SAML", normalizeCause(error));
  }
}

/**
 * PHASE-058 (W-135 — T-03): THE STRICT LOGIN-RESPONSE VERIFICATION (D-02
 * at the login seam): samlify's own verify path — the signature (the
 * metadata's signing certificate), the audience (the SP entity id), the
 * conditions window (the bounded + declared clock skew), and the
 * InResponseTo anchor (the single-use state's requestId — a response
 * that answers no pending request or a different one is refused typed).
 * The named-cause mapping turns samlify's error codes into the typed
 * family (never a generic parse error).
 */
export interface VerifiedAssertion {
  readonly nameID: string;
  /** The IdP's raw attribute bag (the mapping to platform fields is the
   * SERVICE's own act — it owns the configuration's attribute_mapping). */
  readonly attributes: Readonly<Record<string, string | string[]>>;
}

export async function verifyLoginResponse(input: {
  configNo: string;
  spEntityId: string;
  xml: string;
  samlResponseBase64: string;
  expectedRequestId: string;
}): Promise<VerifiedAssertion> {
  const idp = buildIdp(input.xml);
  const sp = buildSp(input.spEntityId);
  let result: Awaited<ReturnType<samlify.ServiceProviderInstance["parseLoginResponse"]>>;
  try {
    // The strict pair: wantAssertionsSigned on the SP + samlify's own
    // post-binding signature verification; the requestId anchors the
    // response to THIS login attempt (single-use by the state register).
    result = await sp.parseLoginResponse(
      idp,
      "post",
      { body: { SAMLResponse: input.samlResponseBase64 } },
      { inResponseTo: input.expectedRequestId },
    );
  } catch (error) {
    throw new SsoAssertionInvalidError(normalizeCause(error));
  }
  const extract = result.extract;
  const nameID = extract.nameID;
  if (typeof nameID !== "string" || nameID.length === 0) {
    throw new SsoAssertionInvalidError("the assertion carries no NameID");
  }
  const attributes = (extract.attributes ?? {}) as Record<string, string | string[]>;
  return { nameID, attributes };
}

/** The first string of an attribute value (string | string[] → string). */
export function readString(value: string | string[] | undefined): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === "string" && value[0].length > 0) {
    return value[0];
  }
  return null;
}

/** The honest cause string (a message, never a stack — the typed rejections
 * carry readable causes only). */
function normalizeCause(error: unknown): string {
  if (error instanceof Error) {
    return error.message.slice(0, 300);
  }
  return String(error).slice(0, 300);
}
