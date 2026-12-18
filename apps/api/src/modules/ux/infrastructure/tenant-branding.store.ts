/**
 * PHASE-062 (W-211 — T-03, D-04): THE TENANT BRANDING STORE — the ONLY
 * writer of `tenant_branding` (the 0220 register): the white-label
 * plane. Every statement runs in the caller's ambient tenant UoW; the
 * 0220 RLS grants enforce the tenant isolation; exactly ONE row per
 * tenant (uq_tenant_branding_tenant) — the writes are upserts.
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("tenant branding access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface TenantBrandingRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly logoStorageKey: string | null;
  readonly accentPrimary: string | null;
  readonly accentSecondary: string | null;
  readonly loginConfig: Record<string, unknown>;
  readonly enabled: boolean;
  readonly updatedAt: string;
}

/** The 062 public summary's field shape (superseded as the direct
 * return type by the W-271 three-way composition — kept as the wire
 * shape the login screen consumes; the application layer's
 * PublicBrandedSummary extends it with the additive source marker). */
export interface PublicBrandingView {
  [column: string]: unknown;
  readonly logoStorageKey: string | null;
  readonly accentPrimary: string | null;
  readonly accentSecondary: string | null;
  readonly tagline: string | null;
  readonly enabled: boolean;
}

const SELECT_COLUMNS = sql`logo_storage_key AS "logoStorageKey",
  accent_primary AS "accentPrimary", accent_secondary AS "accentSecondary",
  login_config AS "loginConfig", enabled, updated_at AS "updatedAt"`;

/** The tenant's branding row — null when none exists (the studio's empty
 * state; the read never fabricates a row). */
export async function readForTenant(tenantId: string): Promise<TenantBrandingRow | null> {
  const rows = await tenantTx().execute<TenantBrandingRow>(sql`
    SELECT ${SELECT_COLUMNS} FROM tenant_branding WHERE tenant_id = ${tenantId} LIMIT 1`);
  const row = rows.rows[0];
  if (row === undefined) {
    return null;
  }
  return {
    ...row,
    loginConfig: isRecord(row.loginConfig) ? row.loginConfig : {},
  };
}

function isRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export interface UpdateTenantBrandingInput {
  readonly tenantId: string;
  readonly logoStorageKey?: string | null;
  readonly accentPrimary?: string | null;
  readonly accentSecondary?: string | null;
  readonly loginConfig?: Record<string, unknown>;
  readonly enabled?: boolean;
}

/** The upsert: ON CONFLICT (tenant_id) — exactly one row per tenant. */
export async function upsertForTenant(input: UpdateTenantBrandingInput): Promise<TenantBrandingRow> {
  const existing = await readForTenant(input.tenantId);
  const logoStorageKey =
    input.logoStorageKey === undefined ? existing?.logoStorageKey ?? null : input.logoStorageKey;
  const accentPrimary =
    input.accentPrimary === undefined ? existing?.accentPrimary ?? null : input.accentPrimary;
  const accentSecondary =
    input.accentSecondary === undefined
      ? existing?.accentSecondary ?? null
      : input.accentSecondary;
  const loginConfig = input.loginConfig ?? existing?.loginConfig ?? {};
  const enabled = input.enabled ?? existing?.enabled ?? false;
  const rows = await tenantTx().execute<TenantBrandingRow>(sql`
    INSERT INTO tenant_branding (id, tenant_id, logo_storage_key, accent_primary,
      accent_secondary, login_config, enabled)
    VALUES (gen_random_uuid(), ${input.tenantId}, ${logoStorageKey}, ${accentPrimary},
      ${accentSecondary}, ${JSON.stringify(loginConfig)}::jsonb, ${enabled})
    ON CONFLICT (tenant_id) DO UPDATE SET
      logo_storage_key = EXCLUDED.logo_storage_key,
      accent_primary = EXCLUDED.accent_primary,
      accent_secondary = EXCLUDED.accent_secondary,
      login_config = EXCLUDED.login_config,
      enabled = EXCLUDED.enabled,
      updated_at = now(),
      version = tenant_branding.version + 1
    RETURNING ${SELECT_COLUMNS}`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("tenant branding upsert returned no row");
  }
  return { ...row, loginConfig: isRecord(row.loginConfig) ? row.loginConfig : {} };
}

/** The pre-auth resolution materials (the 0242 definer projection
 * erp.public_branding_by_name's own return shape — THIS store maps the
 * projection row onto this; the application service's pure composition
 * floor — resolvePublicSummary — consumes it).
 *
 * PHASE-065 (W-282 — the depcruise repair): THIS shape lives HERE —
 * the store's own return type, reached DOWNWARD by the service (the
 * store.UserRow class — every sibling service's own pattern). The
 * W-271 wave had authored it at the application service and THIS
 * store reached UP for it (a type-only import — still a cycle;
 * DEPENDENCY_RULES §2.1: cyclic needs move responsibility DOWN). */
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

/** The PUBLIC materials read (the login screen's pre-auth read — by
 * tenant NAME; the 0242 SECURITY DEFINER projection
 * erp.public_branding_by_name resolves the tenant + its OWN enabled
 * branding + the attributed ACTIVE partner's brand + the plan-allow
 * flag in ONE call).
 *
 * PHASE-065 (W-271 — T-04, D-10/D-17) — THE HONEST REBIND (disclosed):
 * the 062 shipped read was a plain two-table join under the app role —
 * pre-auth (no tenant GUC, no platform GUC) FORCE RLS filters BOTH
 * tables to zero rows, so the branded login link has been resolving
 * null for every anonymous visitor since W-211 (the 062 shape was
 * inert, never wrong). The definer projection is both the fix and the
 * white-label fallback's own read path (the D-17 public-surfaces law:
 * the data-driven public surfaces ride definer projections — the 0199
 * public_kb class). The THREE-WAY composition (own wins / the partner
 * fallback / nothing) lives at the application service's pure floor
 * (resolvePublicSummary) — never here. */
export async function readPublicBrandingMaterialsByName(
  db: import("drizzle-orm/node-postgres").NodePgDatabase<typeof import("../../../db/schema")>,
  tenantName: string,
): Promise<PublicBrandingMaterials | null> {
  const rows = await db.execute<{
    ownLogo: string | null;
    ownPrimary: string | null;
    ownSecondary: string | null;
    ownTagline: string | null;
    partnerBrand: unknown;
    planAllows: boolean | null;
  }>(sql`
    SELECT own_logo AS "ownLogo", own_primary AS "ownPrimary",
           own_secondary AS "ownSecondary", own_tagline AS "ownTagline",
           partner_brand AS "partnerBrand", plan_allows AS "planAllows"
      FROM erp.public_branding_by_name(${tenantName})`);
  const row = rows.rows[0];
  if (row === undefined) {
    return null;
  }
  // The own presence floor: the projection returns the branding row's
  // columns ONLY when enabled (the 062 read's own law) — by the
  // ck_tenant_branding_enabled_shape CHECK, an enabled row carries a
  // logo or a primary color, so all-NULL ⇔ no own branding.
  const own =
    row.ownLogo === null && row.ownPrimary === null && row.ownSecondary === null
      ? null
      : {
          logoStorageKey: row.ownLogo,
          accentPrimary: row.ownPrimary,
          accentSecondary: row.ownSecondary,
          tagline: row.ownTagline,
        };
  const raw = row.partnerBrand;
  const partnerBrand =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (() => {
          const record = raw as Record<string, unknown>;
          const pick = (key: string): string | null =>
            typeof record[key] === "string" ? (record[key] as string) : null;
          const candidate = {
            primaryColor: pick("primaryColor"),
            logoUrl: pick("logoUrl"),
            tagline: pick("tagline"),
          };
          // The projection's brand candidate is a stored brand row —
          // the 0242 CHECKs guarantee "a color or a logo"; the
          // all-null shape still guards here (never a fabricated
          // candidate).
          return candidate.primaryColor === null && candidate.logoUrl === null
            ? null
            : candidate;
        })()
      : null;
  return {
    own,
    partnerBrand,
    planAllows: row.planAllows === true,
  };
}
