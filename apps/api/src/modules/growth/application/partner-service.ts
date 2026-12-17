/**
 * PHASE-065 (W-270 — T-03 — CR-35, the partner program / the reseller
 * channel): the partner service — the platform console's own
 * application service over the 0236 platform-scoped registers
 * (partner_accounts + partner_tenant_links +
 * partner_commission_statements; D-09's link law). The service runs on
 * the PLATFORM plane: every store call opens its own withPlatformScope
 * UoW (the platform_ops store/service pattern — the 0193
 * platform_scope_only law: the tenant GUC never opens these tables).
 *
 * THE DISCLOSED READINGS (the work order's own letters, recorded here
 * as the module's law):
 *
 * - MULTI-PARTNER ATTRIBUTION IS ALLOWED: re-attributing the same
 *   tenant to a DIFFERENT partner creates a second link row — the
 *   honest reseller reality (a tenant may arrive through more than one
 *   channel over its life; each partner's commission fold rides ITS OWN
 *   link rows only, so a shared tenant counts once per partner and
 *   never double-counts within one partner's statement). The uq pair is
 *   (partner, tenant) — idempotence is per PARTNER, never global. An
 *   unknown TENANT id is refused by the register's own FK floor (the
 *   tenants reference) — the console board lists real tenants; the
 *   tenant-existence typed probe rides the portal wave's surfaces.
 * - THE OPERATOR-RECORDED CONSENT: the platform operator records the
 *   consent on the tenant's behalf (the operator attests the tenant
 *   agreed; consent_granted_by carries the attested identity) — the
 *   tenant-side self-service consent toggle is NOT in this phase's
 *   scope letters; the recorded consent's own floor is the 0241
 *   consent-gated portal projection (a link without consent_granted_at
 *   NEVER surfaces tenant data — the acceptance #3 floor, structural
 *   in the function).
 * - STATEMENTS ARE STATEMENTS, NEVER PAYOUTS (CR-29's deferred-payouts
 *   decision held): the commission statement is a computed record of
 *   attributed revenue × margin — it never posts to any journal, never
 *   executes a payment, never touches the posting engine. Payout
 *   execution stays with the operator, out of scope by the phase doc's
 *   own fence.
 * - THE ONE-TIME PORTAL CREDENTIAL (the 060 api-keys/portal pattern):
 *   createPartner mints a "{salt}.{secret}" pair (16-byte hex salt +
 *   32-byte base64url secret); the login_secret_hash column stores
 *   sha256(salt + "." + secret) ONLY; the raw secret returns EXACTLY
 *   ONCE in the create response and NEVER persists. The credential's
 *   plane: a RETIRED (or SUSPENDED) partner never logs in —
 *   verifyCredential is W-271's consumed floor (the 060 suspended
 *   class: re-activation restores the same credential).
 */
import { createHash, randomBytes, randomInt } from "node:crypto";

import { Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";
import { z } from "zod";

import { childLogger } from "../../../infra/observability/logger";
import * as store from "../infrastructure/growth.store";
import {
  PartnerBrandInvalidError,
  PartnerCodeConflictError,
  PartnerCodeInvalidError,
  PartnerConsentInvalidError,
  PartnerLinkNotFoundError,
  PartnerLoginError,
  PartnerMarginInvalidError,
  PartnerNotFoundError,
  PartnerStatusInvalidError,
  StatementFinalizedError,
  StatementNotFoundError,
} from "../domain/growth-errors";
import {
  PARTNER_CODE_ALPHABET,
  PARTNER_CODE_LENGTH,
  PARTNER_CODE_MAX_ATTEMPTS,
  PARTNER_CONSENT_SCOPES,
  PARTNER_STATEMENT_CURRENCY_FALLBACK,
} from "./growth-config";

const log = childLogger({ module: "growth-partners" });

/** The partner register's own code shape floor (0236's CHECK, mirrored). */
export const PARTNER_CODE_SHAPE = /^[A-Z0-9]{4,20}$/;

/** The portal credential's "{salt}.{secret}" shape floor (the 060
 * sealed pattern's own regexes — the probe refuses early on any other
 * shape; a malformed credential never reaches the hash lookup). */
const SALT_RE = /^[0-9a-f]{32}$/;
const SECRET_RE = /^[A-Za-z0-9_-]{32,64}$/;

/** The closed consent-scope vocabulary's runtime set (the service's own
 * floor — the 0236 CHECK is the structural floor beneath it). */
const CONSENT_SCOPES: ReadonlySet<string> = new Set(PARTNER_CONSENT_SCOPES);

/**
 * One cryptographically random partner code from the unambiguous
 * alphabet (no 0/O, no 1/I — a spoken or re-typed code never guesses
 * wrong; crypto-seeded, never a Math.random float).
 */
export function generatePartnerCodeValue(): string {
  let code = "";
  for (let i = 0; i < PARTNER_CODE_LENGTH; i += 1) {
    code += PARTNER_CODE_ALPHABET[randomInt(PARTNER_CODE_ALPHABET.length)]!;
  }
  return code;
}

/**
 * THE CREDENTIAL MINT (the 060 portal pattern verbatim): the 16-byte
 * salt (hex-32) + the 32-byte secret (base64url) + the sha256 digest of
 * "{salt}.{secret}" — the digest is the ONLY persisted side.
 */
export function mintPartnerCredential(): {
  salt: string;
  secret: string;
  hash: string;
} {
  const salt = randomBytes(16).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(`${salt}.${secret}`).digest("hex");
  return { salt, secret, hash };
}

/** Hash a presented "{salt}.{secret}" credential — the probe's input;
 * a malformed shape returns null (shape-uniform at the caller). */
export function hashPresentedCredential(presented: string): string | null {
  const separator = presented.indexOf(".");
  if (separator === -1) {
    return null;
  }
  const salt = presented.slice(0, separator);
  const secret = presented.slice(separator + 1);
  if (!SALT_RE.test(salt) || !SECRET_RE.test(secret)) {
    return null;
  }
  return createHash("sha256").update(`${salt}.${secret}`).digest("hex");
}

/**
 * THE MARGIN FLOOR (0236's band CHECK, mirrored at the service): a
 * finite number in 0..100 with at most two decimals (numeric(5,2)),
 * normalized to its canonical string — never a guessed default, never
 * a rounded input the operator never sent.
 */
export function normalizeMarginPercent(margin: number | string): string {
  let value: Decimal;
  try {
    value = new Decimal(margin);
  } catch {
    // A non-numeric input (e.g. "abc") — the typed floor, never the
    // library's raw constructor error.
    throw new PartnerMarginInvalidError(`${String(margin)} is not a number`);
  }
  if (!value.isFinite()) {
    throw new PartnerMarginInvalidError(`${String(margin)} is not a finite number`);
  }
  if (value.decimalPlaces() > 2) {
    throw new PartnerMarginInvalidError(
      `${String(margin)} carries more than two decimals (numeric(5,2))`,
    );
  }
  if (value.lessThan(0) || value.greaterThan(100)) {
    throw new PartnerMarginInvalidError(`${String(margin)} is outside the 0..100 band`);
  }
  return value.toFixed(2);
}

/**
 * THE STATEMENT MATH (the 0236 tie CHECK's own arithmetic):
 * commission = round(revenue × margin / 100, 4) — Decimal end to end,
 * HALF_UP to match PG's numeric round, a canonical 4dp string (the
 * money law: never a JS float).
 */
export function computeCommissionAmount(
  attributedRevenue: string,
  marginPercent: string,
): string {
  return new Decimal(attributedRevenue)
    .times(new Decimal(marginPercent))
    .dividedBy(100)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
}

/** The status ladder's legal moves (ACTIVE ⇄ SUSPENDED; either →
 * RETIRED terminal — a retired partner never re-enters; the 060
 * portal-account ladder class). */
const PARTNER_STATUS_LADDER: Record<
  store.PartnerStatus,
  readonly store.PartnerStatus[]
> = {
  ACTIVE: ["SUSPENDED", "RETIRED"],
  SUSPENDED: ["ACTIVE", "RETIRED"],
  RETIRED: [],
};

export interface ConsentInput {
  /** The operator-attested identity (who recorded the tenant's
   * agreement — non-empty; the review-pair law's granted_by side). */
  grantedBy: string;
  scope: (typeof PARTNER_CONSENT_SCOPES)[number];
}

export interface CreatePartnerInput {
  /** Optional explicit code (validated + conflict-checked); absent =
   * generated from the unambiguous alphabet inside the shape floor. */
  code?: string | null;
  name: string;
  contactName?: string | null;
  contactEmail: string;
  marginPercent: number | string;
}

export interface UpdatePartnerInput {
  marginPercent?: number | string;
  status?: store.PartnerStatus;
  contactName?: string | null;
  contactEmail?: string;
  /** The white-label brand patch (0242, D-10): undefined = keep; an
   * object = validate + set. Set from the CONSOLE plane only. */
  brand?: PartnerBrandInput | null;
}

/**
 * PHASE-065 (W-271 — T-04, D-10): THE PARTNER BRAND's zod shape —
 * validated AT THE SERVICE (the work order's own letter): the optional
 * {primaryColor, logoUrl, tagline} triple with the string caps; the
 * typed floors (the HEX regex, the enabled floor "a color or a logo",
 * the non-empty logo reference) are normalizePartnerBrand's own — the
 * 062 tenant_branding shape precedent (the CHECK twins live at the
 * 0242 column).
 */
const PARTNER_BRAND_SHAPE = z
  .object({
    primaryColor: z.string().max(7).nullable().optional(),
    logoUrl: z.string().max(300).nullable().optional(),
    tagline: z.string().max(200).nullable().optional(),
  })
  .strict();

export interface PartnerBrandInput {
  primaryColor?: string | null;
  logoUrl?: string | null;
  tagline?: string | null;
}

/** The normalized partner brand (the canonical wire + storage shape). */
export interface PartnerBrand {
  primaryColor: string | null;
  logoUrl: string | null;
  tagline: string | null;
}

const BRAND_HEX = /^#[0-9A-Fa-f]{6}$/;

/**
 * THE BRAND FLOOR (the 062 tenant_branding service precedent mirrored):
 * a brand is the {primaryColor, logoUrl, tagline} triple — the color a
 * 6-digit HEX (#RRGGBB), the logo a non-empty reference (≤ 300 chars),
 * the tagline ≤ 200 chars — and the ENABLED FLOOR holds: a brand
 * requires a color or a logo (a tagline alone is not a brand). Returns
 * the canonical triple + the store's jsonb literal, or throws the
 * typed PartnerBrandInvalidError (never a zod error surfaced raw).
 */
export function normalizePartnerBrand(
  input: PartnerBrandInput | null | undefined,
): { brand: PartnerBrand; brandSql: string } {
  const parsed = PARTNER_BRAND_SHAPE.safeParse(input ?? {});
  if (!parsed.success) {
    throw new PartnerBrandInvalidError(
      "the brand object carries unknown members or non-string values",
    );
  }
  const color =
    parsed.data.primaryColor === undefined || parsed.data.primaryColor === null
      ? null
      : parsed.data.primaryColor.trim();
  if (color !== null && !BRAND_HEX.test(color)) {
    throw new PartnerBrandInvalidError(
      "primaryColor must be a 6-digit HEX color (#RRGGBB) or null",
    );
  }
  const logo =
    parsed.data.logoUrl === undefined || parsed.data.logoUrl === null
      ? null
      : parsed.data.logoUrl.trim();
  if (logo !== null && logo === "") {
    throw new PartnerBrandInvalidError("logoUrl must be a non-empty reference or null");
  }
  const tagline =
    parsed.data.tagline === undefined || parsed.data.tagline === null
      ? null
      : parsed.data.tagline.trim();
  if (tagline === "") {
    // An all-whitespace tagline is the honest null, never a stored blank.
    return {
      brand: { primaryColor: color, logoUrl: logo, tagline: null },
      brandSql: JSON.stringify({ primaryColor: color, logoUrl: logo, tagline: null }),
    };
  }
  if (color === null && logo === null) {
    throw new PartnerBrandInvalidError(
      "the enabled floor — a brand requires a color or a logo (a tagline alone is not a brand)",
    );
  }
  const brand: PartnerBrand = { primaryColor: color, logoUrl: logo, tagline };
  return { brand, brandSql: JSON.stringify(brand) };
}

export interface AttributionInput {
  partnerId: string;
  tenantId: string;
  /** The optional consent carried WITH the attribution (the single-act
   * shape — the console route's own composition). */
  consent?: ConsentInput | null;
}

export interface AttributionOutcome {
  row: store.PartnerTenantLinkRow;
  /** false = the IDEMPOTENT no-op (the uq pair already existed). */
  created: boolean;
  /** true when THIS call recorded the consent (at insert, or the
   * explicit act on a consent-less existing link). */
  consentRecorded: boolean;
}

export interface RecordConsentInput {
  partnerId: string;
  tenantId: string;
  grantedBy: string;
  scope: (typeof PARTNER_CONSENT_SCOPES)[number];
}

export interface ComputeStatementInput {
  partnerId: string;
  periodStart: string;
  periodEnd: string;
  computedBy?: string | null;
}

/** The consent input floor (the review-pair law's service mirror). */
function requireValidConsent(consent: ConsentInput): ConsentInput {
  const grantedBy = consent.grantedBy.trim();
  if (grantedBy === "") {
    throw new PartnerConsentInvalidError("the granted-by identity is empty");
  }
  if (!CONSENT_SCOPES.has(consent.scope)) {
    throw new PartnerConsentInvalidError(`the scope '${consent.scope}' is not in the closed vocabulary`);
  }
  return { grantedBy, scope: consent.scope };
}

@Injectable()
export class PartnerService {
  // -------------------------------------------------------------------------
  // The partner register (the console's CRUD plane).

  /**
   * THE CREATE ACT: the code (explicit — shape-checked + conflict-
   * checked — or generated with the bounded collision retry), the
   * margin floor, and THE ONE-TIME PORTAL CREDENTIAL — the raw
   * "{salt}.{secret}" returns here and NEVER again (only its sha256
   * digest persists).
   */
  async createPartner(
    input: CreatePartnerInput,
  ): Promise<{ account: store.PartnerAccountRow; credential: string }> {
    const marginPercent = normalizeMarginPercent(input.marginPercent);
    let code: string;
    const explicitCode = input.code?.trim() ?? "";
    if (explicitCode !== "") {
      code = explicitCode;
      if (!PARTNER_CODE_SHAPE.test(code)) {
        throw new PartnerCodeInvalidError(code);
      }
      const existing = await store.findPartnerByCode(code);
      if (existing !== undefined) {
        throw new PartnerCodeConflictError(code);
      }
    } else {
      code = "";
      for (let attempt = 0; attempt < PARTNER_CODE_MAX_ATTEMPTS; attempt += 1) {
        const candidate = generatePartnerCodeValue();
        if (!PARTNER_CODE_SHAPE.test(candidate)) {
          // Defense-in-depth: the alphabet + length sit inside the floor
          // by construction; a shape miss regenerates (never inserts).
          continue;
        }
        const taken = await store.findPartnerByCode(candidate);
        if (taken !== undefined) {
          continue;
        }
        code = candidate;
        break;
      }
      if (code === "") {
        throw new Error(
          "partner code generation exhausted its bounded attempts — regenerate",
        );
      }
    }
    const credential = mintPartnerCredential();
    const account = await store.insertPartner({
      code,
      name: input.name,
      contactName:
        input.contactName === undefined || input.contactName === null
          ? null
          : input.contactName.trim() === ""
            ? null
            : input.contactName,
      contactEmail: input.contactEmail,
      marginPercent,
      loginSecretHash: credential.hash,
    });
    log.info({ partner: account.id, code: account.code }, "partner account created");
    // THE SHOW-ONCE LAW: the credential returns here and NEVER again —
    // only its sha256 digest persists on the row.
    return { account, credential: `${credential.salt}.${credential.secret}` };
  }

  /**
   * THE UPDATE ACT: margin/status/contact/brand on the existing row.
   * The status ladder is the typed floor (RETIRED terminal); a margin
   * patch re-validates the band; a brand patch validates through the
   * 062-shape floor (the HEX color + the enabled floor "a color or a
   * logo" — W-271's D-10 extension, the CONSOLE plane's own write).
   * A same-status PATCH is the idempotent no-op.
   */
  async updatePartner(
    partnerId: string,
    input: UpdatePartnerInput,
  ): Promise<store.PartnerAccountRow> {
    const before = await store.findPartnerById(partnerId);
    if (before === undefined) {
      throw new PartnerNotFoundError(partnerId);
    }
    const marginPercent =
      input.marginPercent === undefined
        ? undefined
        : normalizeMarginPercent(input.marginPercent);
    if (
      input.status !== undefined &&
      input.status !== before.status &&
      !PARTNER_STATUS_LADDER[before.status].includes(input.status)
    ) {
      throw new PartnerStatusInvalidError(before.status, input.status);
    }
    const brand =
      input.brand === undefined || input.brand === null
        ? undefined
        : normalizePartnerBrand(input.brand);
    const after = await store.updatePartner(partnerId, {
      marginPercent,
      status: input.status,
      contactName:
        input.contactName === undefined
          ? undefined
          : input.contactName === null || input.contactName.trim() === ""
            ? null
            : input.contactName,
      contactEmail: input.contactEmail,
      brandSql: brand?.brandSql,
    });
    if (after === undefined) {
      throw new PartnerNotFoundError(partnerId);
    }
    log.info(
      { partner: partnerId, from: before.status, to: after.status, brand: brand !== undefined },
      "partner account updated",
    );
    return after;
  }

  /** The console's board (search over code/name/contact email). */
  async listPartners(search?: string): Promise<store.PartnerAccountRow[]> {
    return store.listPartners(search);
  }

  // -------------------------------------------------------------------------
  // THE ATTRIBUTION + CONSENT ACTS (D-09's link law — the acceptance #3
  // floor's write side; the read-side floor lives in the 0241 projection).

  /**
   * THE ATTRIBUTION ACT: ONE link row per (partner, tenant) pair —
   * IDEMPOTENT (the uq pair: the second call returns the existing row,
   * never a second link). MULTI-PARTNER ATTRIBUTION IS ALLOWED (a
   * different partner × the same tenant is its OWN row — the honest
   * reseller reality, disclosed at the header). When the input carries
   * a complete consent and the existing link has none, THIS call
   * records it (the console route's single-act "attribute/consent"
   * shape); a link that already carries consent returns verbatim (the
   * re-record act is recordConsent).
   */
  async attributeTenant(input: AttributionInput): Promise<AttributionOutcome> {
    await this.requirePartner(input.partnerId);
    const consent = input.consent ? requireValidConsent(input.consent) : null;
    const prior = await store.findLinkByPair(input.partnerId, input.tenantId);
    if (prior !== undefined) {
      // The idempotent path: the existing row returns — and a provided
      // consent lands when the row carries none (the explicit act's
      // same increment; a consented row NEVER re-records through this
      // path — recordConsent is the re-record act).
      if (consent !== null && prior.consentGrantedAt === null) {
        const updated = await store.updateLinkConsent(
          prior.id,
          consent.grantedBy,
          consent.scope,
        );
        log.info(
          { partner: input.partnerId, tenant: input.tenantId },
          "partner consent recorded on the existing attribution link",
        );
        return { row: updated ?? prior, created: false, consentRecorded: true };
      }
      return { row: prior, created: false, consentRecorded: false };
    }
    const row = await store.insertLink({
      partnerId: input.partnerId,
      tenantId: input.tenantId,
      // The review-pair law: granted_at + granted_by land TOGETHER (the
      // caller owns the pairing — the store never mints a half-pair).
      consentGrantedAt: consent === null ? null : new Date().toISOString(),
      consentGrantedBy: consent?.grantedBy ?? null,
      consentScope: consent?.scope ?? null,
    });
    log.info(
      { partner: input.partnerId, tenant: input.tenantId, consent: consent !== null },
      "tenant attributed to partner",
    );
    return { row, created: true, consentRecorded: consent !== null };
  }

  /**
   * THE RECORD-CONSENT ACT: the consent columns' UPDATE on the EXISTING
   * link (the attribution first — the typed not-found otherwise). The
   * latest attestation stands (the operator may re-record); the
   * review-pair CHECK holds by construction (granted_at + granted_by
   * set together in the same statement).
   */
  async recordConsent(
    input: RecordConsentInput,
  ): Promise<store.PartnerTenantLinkRow> {
    const consent = requireValidConsent(input);
    const link = await store.findLinkByPair(input.partnerId, input.tenantId);
    if (link === undefined) {
      throw new PartnerLinkNotFoundError(input.partnerId, input.tenantId);
    }
    const updated = await store.updateLinkConsent(
      link.id,
      consent.grantedBy,
      consent.scope,
    );
    if (updated === undefined) {
      throw new PartnerLinkNotFoundError(input.partnerId, input.tenantId);
    }
    log.info(
      { partner: input.partnerId, tenant: input.tenantId, scope: consent.scope },
      "partner consent recorded",
    );
    return updated;
  }

  /** The attribution + consent board (the operator's whole-board view). */
  async listLinks(partnerId: string): Promise<store.PartnerTenantLinkRow[]> {
    await this.requirePartner(partnerId);
    return store.listPartnerLinks(partnerId);
  }

  // -------------------------------------------------------------------------
  // THE COMMISSION STATEMENTS (D-09 — statements, NEVER payouts: CR-29).

  /**
   * THE COMPUTE ACT: the attributed revenue fold through the 0241
   * definer projection (D-04: the cross-tenant aggregate never
   * iterates tenants in app code), the margin from the partner's OWN
   * row at compute time, the commission tie
   * round(revenue × margin / 100, 4) — then the DRAFT upsert on the uq
   * (partner, period) pair. A FINAL statement NEVER recomputes (the
   * typed refusal — the CR-29 seal); the upsert's own WHERE guard makes
   * the seal structural even under a race (the raced FINAL row wins,
   * the caller re-reads and surfaces the refusal).
   */
  async computeStatement(
    input: ComputeStatementInput,
  ): Promise<store.PartnerCommissionStatementRow> {
    const partner = await this.requirePartner(input.partnerId);
    const existing = await store.findStatementByPeriod(
      input.partnerId,
      input.periodStart,
      input.periodEnd,
    );
    if (existing !== undefined && existing.status === "FINAL") {
      throw new StatementFinalizedError(
        input.partnerId,
        input.periodStart,
        input.periodEnd,
      );
    }
    const fold = await store.readPartnerRevenueFold(
      input.partnerId,
      input.periodStart,
      input.periodEnd,
    );
    const commissionAmount = computeCommissionAmount(
      fold.attributedRevenue,
      partner.marginPercent,
    );
    const upserted = await store.upsertDraftStatement({
      partnerId: input.partnerId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      attributedRevenue: fold.attributedRevenue,
      marginPercent: partner.marginPercent,
      commissionAmount,
      // The single-currency assumption's honest fallback: the fold
      // returns the dominant group's code; an empty window has no group
      // (the PLACEHOLDER config owns the fallback — OQ-002 the real
      // billing-currency decision).
      currencyCode: fold.currency ?? PARTNER_STATEMENT_CURRENCY_FALLBACK,
      computedBy: input.computedBy ?? null,
    });
    if (upserted === undefined) {
      // The raced seal: a concurrent finalize won the uq period between
      // the pre-check and the upsert — the FINAL row stands, the typed
      // refusal is the honest verdict (never a silent recompute).
      const raced = await store.findStatementByPeriod(
        input.partnerId,
        input.periodStart,
        input.periodEnd,
      );
      if (raced !== undefined && raced.status === "FINAL") {
        throw new StatementFinalizedError(
          input.partnerId,
          input.periodStart,
          input.periodEnd,
        );
      }
      throw new StatementNotFoundError(
        `${input.partnerId}:${input.periodStart}..${input.periodEnd}`,
      );
    }
    log.info(
      {
        partner: input.partnerId,
        period: `${input.periodStart}..${input.periodEnd}`,
        revenue: upserted.attributedRevenue,
        commission: upserted.commissionAmount,
      },
      "partner commission statement computed (DRAFT)",
    );
    return upserted;
  }

  /**
   * THE FINALIZE ACT: DRAFT → FINAL — the one-way seal (a FINAL
   * statement never recomputes, never re-finalizes; both refusals are
   * the same typed error — the CR-29 discipline's own guard).
   */
  async finalizeStatement(input: {
    partnerId: string;
    periodStart: string;
    periodEnd: string;
  }): Promise<store.PartnerCommissionStatementRow> {
    await this.requirePartner(input.partnerId);
    const existing = await store.findStatementByPeriod(
      input.partnerId,
      input.periodStart,
      input.periodEnd,
    );
    if (existing === undefined) {
      throw new StatementNotFoundError(
        `${input.partnerId}:${input.periodStart}..${input.periodEnd}`,
      );
    }
    if (existing.status === "FINAL") {
      throw new StatementFinalizedError(
        input.partnerId,
        input.periodStart,
        input.periodEnd,
      );
    }
    const finalized = await store.markStatementFinal(existing.id);
    if (finalized === undefined) {
      // A concurrent finalize won the seal — the FINAL row stands.
      throw new StatementFinalizedError(
        input.partnerId,
        input.periodStart,
        input.periodEnd,
      );
    }
    log.info(
      { partner: input.partnerId, period: `${input.periodStart}..${input.periodEnd}` },
      "partner commission statement FINALIZED",
    );
    return finalized;
  }

  /** The partner's statements board, newest period first. */
  async listStatements(
    partnerId: string,
  ): Promise<store.PartnerCommissionStatementRow[]> {
    await this.requirePartner(partnerId);
    return store.listStatements(partnerId);
  }

  // -------------------------------------------------------------------------
  // THE PORTAL CREDENTIAL PLANE (W-271's consumed floor).

  /**
   * THE CREDENTIAL VERIFICATION: hash the presented "{salt}.{secret}"
   * pair, probe by the digest, and enforce the ACTIVE floor — a
   * RETIRED partner's portal NEVER logs in (and a SUSPENDED partner's
   * plane refuses too, the 060 suspended class: re-activation restores
   * the same credential). SHAPE-UNIFORM: malformed, unknown, and
   * retired/suspended render the IDENTICAL typed refusal (no oracle).
   * W-271's public login route consumes this method; this wave's own
   * probe rides the platform UoW (the console plane's read) — W-271
   * rebinds the lookup to its pre-session definer probe at its wave.
   */
  async verifyCredential(
    presentedCredential: string,
  ): Promise<store.PartnerAccountRow> {
    const hash = hashPresentedCredential(presentedCredential.trim());
    const partner =
      hash === null ? undefined : await store.findPartnerByLoginHash(hash);
    if (hash === null || partner === undefined || partner.status !== "ACTIVE") {
      throw new PartnerLoginError();
    }
    return partner;
  }

  // -- internals -----------------------------------------------------------

  /** The typed not-found anchor every partner-scoped act opens with. */
  private async requirePartner(partnerId: string): Promise<store.PartnerAccountRow> {
    const partner = await store.findPartnerById(partnerId);
    if (partner === undefined) {
      throw new PartnerNotFoundError(partnerId);
    }
    return partner;
  }
}
