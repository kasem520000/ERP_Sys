import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-134 — T-02, CR-28/H-20/IN-28, dated 2026-12-08): THE SSO
 * CONFIGURATION STORE — the ONLY writer of `sso_configurations` (0182's
 * own register, W-133's foundation). Every statement runs in the caller's
 * ambient tenant UoW (the stores-before pattern; the api-key store's own
 * class).
 *
 * THE SEALED-SECRET LAW (the 055/056 sealed-credential pattern verbatim):
 * the store accepts ONLY the AES-256-GCM envelope's jsonb triple
 * (`{ envelope, sealedAt }` — the sealed client secret / SP key); a raw
 * secret NEVER passes through any write path of this store. The READ face
 * (`SSO_CONFIG_COLUMNS`) deliberately OMITS the envelope column — the
 * sealed secret never leaves the server through any list/detail read; the
 * login/callback plane (W-135) re-opens it server-side only.
 *
 * THE HONEST TERMINAL: this register has NO delete (the grants block —
 * SELECT/INSERT/UPDATE only; the 0182 RLS + grants wave). A configuration
 * is SUSPENDED, never dropped (the isolation registry's own reading). The
 * store carries no delete function — the law is structural, not
 * conventional.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sso configuration access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row — the envelope column deliberately absent (the sealed
 * secret never leaves the server through any read). */
export interface SsoConfigRow {
  readonly id: string;
  readonly configNo: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly protocol: "SAML" | "OIDC";
  readonly status: "DRAFT" | "VERIFIED" | "ACTIVE" | "SUSPENDED";
  readonly oidcDiscoveryUrl: string | null;
  readonly oidcClientId: string | null;
  readonly attributeMapping: Record<string, unknown>;
  readonly jitRules: Record<string, unknown>;
  readonly verifiedDomains: readonly string[];
  readonly displayOrder: number;
  readonly hasSealedSecret: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const SSO_CONFIG_COLUMNS = sql`id, config_no AS "configNo", name, name_ar AS "nameAr",
  protocol, status, oidc_discovery_url AS "oidcDiscoveryUrl",
  oidc_client_id AS "oidcClientId", attribute_mapping AS "attributeMapping",
  jit_rules AS "jitRules", verified_domains AS "verifiedDomains",
  display_order AS "displayOrder",
  (client_secret_envelope IS NOT NULL) AS "hasSealedSecret",
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

/** The next display number in the tenant's SSO sequence (per-tenant,
 * gap-free by construction — the uq backstop catches any race; the
 * `SSO-YYYY-NNNNNN` shape pins the CHECK constraint). */
export async function nextConfigNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "sso_configurations"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `SSO-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertSsoConfigInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly protocol: "SAML" | "OIDC";
  readonly samlMetadata: string | null;
  readonly oidcDiscoveryUrl: string | null;
  readonly oidcClientId: string | null;
  readonly clientSecretEnvelope: Record<string, unknown> | null;
  readonly attributeMapping: Record<string, unknown>;
  readonly jitRules: Record<string, unknown>;
  readonly verifiedDomains: readonly string[];
  readonly displayOrder: number;
  readonly createdBy: string | null;
}

export async function insertConfig(tx: TenantDb, input: InsertSsoConfigInput): Promise<string> {
  const id = generateUuidV7();
  const configNo = await nextConfigNo(tx);
  const domainsArray = sql`ARRAY[${sql.join(
    input.verifiedDomains.map((domain) => sql`${domain}`),
    sql`, `,
  )}]::text[]`;
  await tx.execute(sql`
    INSERT INTO "sso_configurations" ("id", "tenant_id", "created_by",
      "config_no", "name", "name_ar", "protocol", "status", "saml_metadata",
      "oidc_discovery_url", "oidc_client_id", "client_secret_envelope",
      "attribute_mapping", "jit_rules", "verified_domains", "display_order")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${configNo},
      ${input.name}, ${input.nameAr}, ${input.protocol}, 'DRAFT', ${input.samlMetadata},
      ${input.oidcDiscoveryUrl}, ${input.oidcClientId}, ${input.clientSecretEnvelope === null ? null : sql`${JSON.stringify(input.clientSecretEnvelope)}::jsonb`},
      ${JSON.stringify(input.attributeMapping)}::jsonb, ${JSON.stringify(input.jitRules)}::jsonb,
      ${domainsArray}, ${input.displayOrder})
  `);
  return id;
}

export async function findConfigById(id: string): Promise<SsoConfigRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SSO_CONFIG_COLUMNS} FROM "sso_configurations" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as SsoConfigRow[])[0];
}

/** The STORED SAML metadata (server-side only — the W-135 login/callback
 * plane's own read; never rendered through the API surface). */
export async function readSamlMetadata(id: string): Promise<string | undefined> {
  const rows = await tenantTx().execute<{ samlMetadata: string | null }>(sql`
    SELECT saml_metadata AS "samlMetadata" FROM "sso_configurations" WHERE "id" = ${id}
  `);
  return rows.rows[0]?.samlMetadata ?? undefined;
}

/** The SEALED envelope (server-side only — the W-135 token exchange opens
 * it through the secret-envelope module; never rendered through the API
 * surface). */
export async function readSealedEnvelope(id: string): Promise<Record<string, unknown> | null> {
  const rows = await tenantTx().execute<{ envelope: Record<string, unknown> | null }>(sql`
    SELECT client_secret_envelope AS "envelope" FROM "sso_configurations" WHERE "id" = ${id}
  `);
  return rows.rows[0]?.envelope ?? null;
}

export interface UpdateSsoConfigInput {
  /** PATCH semantics (the updateDefinition house pattern): `undefined`
   * keeps the column; a provided value replaces it. */
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly samlMetadata?: string;
  readonly oidcDiscoveryUrl?: string;
  readonly oidcClientId?: string | null;
  /** THREE states (the sealed-secret law): `undefined` keeps, `null`
   * clears, an object replaces — the only column with the clear arm. */
  readonly clientSecretEnvelope?: Record<string, unknown> | null;
  readonly attributeMapping?: Record<string, unknown>;
  readonly jitRules?: Record<string, unknown>;
  readonly verifiedDomains?: readonly string[];
  readonly displayOrder?: number;
  readonly updatedBy: string | null;
}

/** The register update (COALESCE per column — the PATCH semantics, the
 * updateDefinition house pattern; the `clientSecretEnvelope` field keeps
 * its three-state presence distinction). */
export async function updateConfig(id: string, input: UpdateSsoConfigInput): Promise<void> {
  const secretColumn =
    input.clientSecretEnvelope === undefined
      ? sql`client_secret_envelope`
      : input.clientSecretEnvelope === null
        ? sql`NULL`
        : sql`${JSON.stringify(input.clientSecretEnvelope)}::jsonb`;
  const domainsArray =
    input.verifiedDomains === undefined
      ? sql`verified_domains`
      : input.verifiedDomains.length === 0
        ? sql`'{}'::text[]`
        : sql`ARRAY[${sql.join(
            input.verifiedDomains.map((domain) => sql`${domain}`),
            sql`, `,
          )}]::text[]`;
  await tenantTx().execute(sql`
    UPDATE "sso_configurations" SET
      name = COALESCE(${input.name ?? null}, name),
      name_ar = COALESCE(${input.nameAr ?? null}, name_ar),
      saml_metadata = COALESCE(${input.samlMetadata ?? null}, saml_metadata),
      oidc_discovery_url = COALESCE(${input.oidcDiscoveryUrl ?? null}, oidc_discovery_url),
      oidc_client_id = COALESCE(${input.oidcClientId ?? null}, oidc_client_id),
      client_secret_envelope = ${secretColumn},
      attribute_mapping = COALESCE(${input.attributeMapping === undefined ? null : sql`${JSON.stringify(input.attributeMapping)}::jsonb`}, attribute_mapping),
      jit_rules = COALESCE(${input.jitRules === undefined ? null : sql`${JSON.stringify(input.jitRules)}::jsonb`}, jit_rules),
      verified_domains = ${domainsArray},
      display_order = COALESCE(${input.displayOrder ?? null}, display_order),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

/** The status-ladder write (the service's OWN validation decides the
 * transition's legality; the store applies the terminal state atomically
 * with the version bump). */
export async function updateStatus(
  id: string,
  status: "DRAFT" | "VERIFIED" | "ACTIVE" | "SUSPENDED",
  updatedBy: string | null,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "sso_configurations" SET "status" = ${status},
      "updated_at" = now(), "version" = "version" + 1, "updated_by" = ${updatedBy}
    WHERE "id" = ${id}
  `);
}

/** The one-active-per-protocol conflict probe (the partial unique's OWN
 * service-side face — the incumbent's number renders in the typed
 * refusal; the DB unique remains the backstop, never the only guard). */
export async function findActiveByProtocol(
  tx: TenantDb,
  protocol: "SAML" | "OIDC",
): Promise<SsoConfigRow | undefined> {
  const rows = await tx.execute(sql`
    SELECT ${SSO_CONFIG_COLUMNS} FROM "sso_configurations"
    WHERE "tenant_id" = ${requireTenantContext().tenantId}
      AND "protocol" = ${protocol} AND "status" = 'ACTIVE'
    LIMIT 1
  `);
  return (rows.rows as unknown as SsoConfigRow[])[0];
}

export async function listConfigs(): Promise<readonly SsoConfigRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SSO_CONFIG_COLUMNS} FROM "sso_configurations"
    ORDER BY "display_order", "created_at", "id"
  `);
  return rows.rows as unknown as SsoConfigRow[];
}

/**
 * PHASE-058 (W-135 — T-03, dated 2026-12-08): THE PRE-GUC LOGIN
 * RESOLUTION — `erp.sso_login_resolve` (migration 0188, the 0181
 * report-share precedent): the PUBLIC login route carries no session;
 * the email's domain resolves the tenant + the ACTIVE configuration
 * (at most one per protocol — the strict partial unique's own letter).
 * The service applies the protocol preference (SAML first, the
 * deterministic convention); the status floor rides the function
 * (only ACTIVE rows resolve).
 */
export interface LoginResolvedConfig {
  readonly tenantId: string;
  readonly configId: string;
  readonly configNo: string;
  readonly protocol: "SAML" | "OIDC";
  readonly samlMetadata: string | null;
  readonly oidcDiscoveryUrl: string | null;
  readonly oidcClientId: string | null;
  readonly clientSecretEnvelope: Record<string, unknown> | null;
  readonly attributeMapping: Record<string, unknown>;
  readonly jitRules: Record<string, unknown>;
  readonly verifiedDomains: readonly string[];
}

export interface LoginResolvedConfigRow {
  readonly tenant_id: string;
  readonly config_id: string;
  readonly config_no: string;
  readonly protocol: "SAML" | "OIDC";
  readonly saml_metadata: string | null;
  readonly oidc_discovery_url: string | null;
  readonly oidc_client_id: string | null;
  readonly client_secret_envelope: Record<string, unknown> | null;
  readonly attribute_mapping: Record<string, unknown>;
  readonly jit_rules: Record<string, unknown>;
  readonly verified_domains: readonly string[];
}

export async function resolveLoginByEmailDomain(
  emailDomain: string,
): Promise<readonly LoginResolvedConfig[]> {
  // The projection's snake_case output aliases to the store's own
  // camelCase row shape (the api-keys' KEY_COLUMNS convention).
  const rows = await getDb().execute(sql`
    SELECT tenant_id AS "tenantId", config_id AS "configId",
      config_no AS "configNo", protocol, saml_metadata AS "samlMetadata",
      oidc_discovery_url AS "oidcDiscoveryUrl", oidc_client_id AS "oidcClientId",
      client_secret_envelope AS "clientSecretEnvelope",
      attribute_mapping AS "attributeMapping", jit_rules AS "jitRules",
      verified_domains AS "verifiedDomains"
    FROM erp.sso_login_resolve(${emailDomain.toLowerCase()})
  `);
  return rows.rows as unknown as LoginResolvedConfig[];
}
