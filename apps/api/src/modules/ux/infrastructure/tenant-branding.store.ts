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

/** The PUBLIC summary (the login screen's pre-auth read — by tenant NAME
 * — the tenants table carries no slug axis; the branded login link
 * carries the tenant's own name: /login?tenant=Acme; public-safe fields
 * ONLY: the logo reference, the two accent colors, the tagline — never
 * secrets, never the full login config). */
export async function readPublicSummaryByName(
  db: import("drizzle-orm/node-postgres").NodePgDatabase<typeof import("../../../db/schema")>,
  tenantName: string,
): Promise<PublicBrandingView | null> {
  const rows = await db.execute<PublicBrandingView & { tagline: string | null }>(sql`
    SELECT b.logo_storage_key AS "logoStorageKey", b.accent_primary AS "accentPrimary",
           b.accent_secondary AS "accentSecondary", b.enabled,
           b.login_config ->> 'tagline' AS tagline
      FROM tenant_branding b
      JOIN tenants t ON t.id = b.tenant_id
     WHERE lower(t.name) = lower(${tenantName}) AND b.enabled = true
     LIMIT 1`);
  const row = rows.rows[0];
  if (row === undefined) {
    return null;
  }
  return {
    logoStorageKey: row.logoStorageKey,
    accentPrimary: row.accentPrimary,
    accentSecondary: row.accentSecondary,
    tagline: row.tagline,
    enabled: row.enabled,
  };
}
