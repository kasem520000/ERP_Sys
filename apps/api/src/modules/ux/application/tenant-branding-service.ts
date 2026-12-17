/**
 * PHASE-062 (W-211 — T-03, D-04): THE BRANDING SERVICE — the
 * white-label plane's validation floor: the HEX shapes (the token-slot
 * constraint is applied at RENDER with the automatic accessible
 * fallback — the service floor only validates the shape), the login
 * config's known keys, the enabled floor (a color or a logo must exist
 * before enabling — the DB CHECK's own letter).
 */
import { Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import * as store from "../infrastructure/tenant-branding.store";

export class TenantBrandingInvalidError extends DomainError {
  constructor(message: string) {
    super("TENANT_BRANDING_INVALID", message);
  }
}

const HEX = /^#[0-9A-Fa-f]{6}$/;
const LOGIN_CONFIG_KEYS: ReadonlySet<string> = new Set([
  "tagline",
  "taglineAr",
  "background",
  "legalLinks",
]);

export interface BrandingView {
  readonly logoStorageKey: string | null;
  readonly accentPrimary: string | null;
  readonly accentSecondary: string | null;
  readonly loginConfig: Record<string, unknown>;
  readonly enabled: boolean;
}

/**
 * PHASE-065 (W-271 — T-04, D-10): THE PUBLIC SUMMARY's own shape — the
 * 062 PublicBrandingView + the additive `source` marker ("tenant" |
 * "partner"): the existing consumers (the login page + the public
 * shell) default to their current behavior; the marker exists so a
 * consumer CAN tell the tenant's own brand from the partner fallback
 * (the white-label reading — never a second theming engine: the SAME
 * 062 rendering path consumes both).
 */
export interface PublicBrandedSummary {
  readonly logoStorageKey: string | null;
  readonly accentPrimary: string | null;
  readonly accentSecondary: string | null;
  readonly tagline: string | null;
  readonly enabled: boolean;
  readonly source: "tenant" | "partner";
}

/** The pre-auth resolution materials (the 0242 definer projection
 * erp.public_branding_by_name's own return shape — the store maps the
 * row onto this; the composition is THIS module's pure floor). */
export interface PublicBrandingMaterials {
  /** The tenant's OWN enabled branding row (the 062 enabled floor held
   * inside the projection — null when none). */
  readonly own: {
    readonly logoStorageKey: string | null;
    readonly accentPrimary: string | null;
    readonly accentSecondary: string | null;
    readonly tagline: string | null;
  } | null;
  /** The attributed ACTIVE partner's brand candidate (the earliest
   * attribution — the projection's deterministic multi-partner pick). */
  readonly partnerBrand: {
    readonly primaryColor: string | null;
    readonly logoUrl: string | null;
    readonly tagline: string | null;
  } | null;
  /** True only when the tenant's CURRENT subscription's plan carries
   * the platform.theming.branding feature key (the plan floor — the
   * projection's own bind, disclosed at the function). */
  readonly planAllows: boolean;
}

/**
 * THE THREE-WAY COMPOSITION (D-10's own law, the pure floor —
 * unit-proven, consumed by the public branding read):
 *
 * 1. THE TENANT'S OWN BRANDING ALWAYS WINS when set (the fallback is a
 *    FALLBACK — never overriding an explicit tenant choice; the plan's
 *    own reading of "partner-branded login/chrome where the plan
 *    allows" never reaches an enabled tenant row);
 * 2. THE PARTNER FALLBACK when the tenant has NO own enabled branding
 *    AND the attributed ACTIVE partner carries a brand AND the plan
 *    allows (the partner's color/logoUrl/tagline mapped onto the SAME
 *    062 slots — the SAME rendering path consumes them; source
 *    "partner");
 * 3. NOTHING when the plan forbids or no partner brand exists (the
 *    default brand renders — the 062 behavior verbatim).
 */
export function resolvePublicSummary(
  materials: PublicBrandingMaterials | null,
): PublicBrandedSummary | null {
  if (materials === null) {
    // An unknown tenant name — the honest null (no existence oracle).
    return null;
  }
  if (materials.own !== null) {
    return {
      logoStorageKey: materials.own.logoStorageKey,
      accentPrimary: materials.own.accentPrimary,
      accentSecondary: materials.own.accentSecondary,
      tagline: materials.own.tagline,
      enabled: true,
      source: "tenant",
    };
  }
  if (materials.partnerBrand !== null && materials.planAllows) {
    // The white-label fallback: the partner's brand mapped onto the
    // SAME 062 slots (primaryColor → accentPrimary; logoUrl → the logo
    // reference slot — the same rendering path consumes both; the
    // partner carries no secondary accent).
    return {
      logoStorageKey: materials.partnerBrand.logoUrl,
      accentPrimary: materials.partnerBrand.primaryColor,
      accentSecondary: null,
      tagline: materials.partnerBrand.tagline,
      enabled: true,
      source: "partner",
    };
  }
  return null;
}

export interface UpdateBrandingInput {
  readonly logoStorageKey?: unknown;
  readonly accentPrimary?: unknown;
  readonly accentSecondary?: unknown;
  readonly loginConfig?: unknown;
  readonly enabled?: unknown;
}

function validateHex(field: string, value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string" || !HEX.test(value)) {
    throw new TenantBrandingInvalidError(`${field} must be a 6-digit HEX color (#RRGGBB) or null`);
  }
  return value;
}

export async function updateBranding(
  tenantId: string,
  input: UpdateBrandingInput,
): Promise<BrandingView> {
  /** A MUTABLE draft — frozen into the store input at the call (the
   * store's own input interface is readonly by house law; the W-210
   * pattern). */
  const patch: {
    tenantId: string;
    logoStorageKey?: string | null;
    accentPrimary?: string | null;
    accentSecondary?: string | null;
    loginConfig?: Record<string, unknown>;
    enabled?: boolean;
  } = { tenantId };

  if (input.logoStorageKey !== undefined) {
    if (
      input.logoStorageKey !== null &&
      (typeof input.logoStorageKey !== "string" || input.logoStorageKey.length === 0 ||
        input.logoStorageKey.length > 300)
    ) {
      throw new TenantBrandingInvalidError(
        "logoStorageKey must be a non-empty storage key (≤ 300 chars) or null",
      );
    }
    patch.logoStorageKey = input.logoStorageKey as string | null;
  }
  if (input.accentPrimary !== undefined) {
    patch.accentPrimary = validateHex("accentPrimary", input.accentPrimary);
  }
  if (input.accentSecondary !== undefined) {
    patch.accentSecondary = validateHex("accentSecondary", input.accentSecondary);
  }
  if (input.loginConfig !== undefined) {
    if (
      typeof input.loginConfig !== "object" ||
      input.loginConfig === null ||
      Array.isArray(input.loginConfig)
    ) {
      throw new TenantBrandingInvalidError("loginConfig must be a JSON object");
    }
    for (const key of Object.keys(input.loginConfig)) {
      if (!LOGIN_CONFIG_KEYS.has(key)) {
        throw new TenantBrandingInvalidError(
          `unknown loginConfig key "${key}" — the supported keys: ${Array.from(LOGIN_CONFIG_KEYS).sort().join(", ")}`,
        );
      }
    }
    patch.loginConfig = input.loginConfig as Record<string, unknown>;
  }
  if (input.enabled !== undefined) {
    if (typeof input.enabled !== "boolean") {
      throw new TenantBrandingInvalidError("enabled must be a boolean");
    }
    patch.enabled = input.enabled;
  }

  const row = await store.upsertForTenant(patch);
  return {
    logoStorageKey: row.logoStorageKey,
    accentPrimary: row.accentPrimary,
    accentSecondary: row.accentSecondary,
    loginConfig: row.loginConfig,
    enabled: row.enabled,
  };
}

export async function readBranding(tenantId: string): Promise<BrandingView> {
  const row = await store.readForTenant(tenantId);
  return {
    logoStorageKey: row?.logoStorageKey ?? null,
    accentPrimary: row?.accentPrimary ?? null,
    accentSecondary: row?.accentSecondary ?? null,
    loginConfig: row?.loginConfig ?? {},
    enabled: row?.enabled ?? false,
  };
}

/** Injectable wrapper (the DI shape; the pure functions stay unit-testable). */
@Injectable()
export class TenantBrandingService {
  async read(tenantId: string): Promise<BrandingView> {
    return readBranding(tenantId);
  }

  async update(tenantId: string, input: UpdateBrandingInput): Promise<BrandingView> {
    return updateBranding(tenantId, input);
  }
}
