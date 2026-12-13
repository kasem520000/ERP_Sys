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
