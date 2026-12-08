import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import type { TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-137 — T-05, CR-29/IN-29, dated 2026-12-08): THE LDAP
 * CONFIGURATION STORE — the ONLY writer of `ldap_configurations` (0182's
 * own register, W-133's foundation). Every statement runs in the caller's
 * ambient tenant UoW (the stores-before pattern; the sso store's own
 * class verbatim).
 *
 * THE SEALED-SECRET LAW (the 055/056 sealed-credential pattern, the sso
 * register's own letter): the store accepts ONLY the AES-256-GCM
 * envelope's jsonb triple (`{ envelope, sealedAt }` — the bind
 * credentials); a raw password NEVER passes through any write path of
 * this store. The READ face (`LDAP_CONFIG_COLUMNS`) deliberately OMITS
 * the envelope column — the sealed credential never leaves the server
 * through any list/detail read; the connector job re-opens it
 * server-side only (`readBindEnvelope`).
 *
 * THE SYNC STATE (D-06 — the job console's own register): last_sync_at ·
 * last_sync_status (OK | FAILED) · last_sync_error — the per-config
 * truth the settings screen renders (the failures surface with the
 * actionable error text).
 *
 * THE HONEST TERMINAL: this register has NO delete (the grants block —
 * SELECT/INSERT/UPDATE only; the 0182 RLS + grants wave). A connector is
 * SUSPENDED, never dropped. The store carries no delete function — the
 * law is structural, not conventional.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ldap configuration access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row — the envelope column deliberately absent (the sealed
 * bind credential never leaves the server through any read). */
export interface LdapConfigRow {
  readonly id: string;
  readonly configNo: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly host: string;
  readonly port: number;
  readonly useLdaps: boolean;
  readonly bindDn: string;
  readonly searchBase: string;
  readonly userFilter: string;
  readonly groupFilters: readonly string[];
  readonly groupRoleMap: Record<string, string>;
  readonly attributeMap: Record<string, string>;
  readonly syncCron: string;
  readonly status: "DRAFT" | "VERIFIED" | "ACTIVE" | "SUSPENDED";
  readonly lastSyncAt: string | null;
  readonly lastSyncStatus: "OK" | "FAILED" | null;
  readonly lastSyncError: string | null;
  readonly hasSealedCredentials: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const LDAP_CONFIG_COLUMNS = sql`id, config_no AS "configNo", name, name_ar AS "nameAr",
  host, port, use_ldaps AS "useLdaps", bind_dn AS "bindDn",
  search_base AS "searchBase", user_filter AS "userFilter",
  group_filters AS "groupFilters", group_role_map AS "groupRoleMap",
  attribute_map AS "attributeMap", sync_cron AS "syncCron", status,
  last_sync_at AS "lastSyncAt", last_sync_status AS "lastSyncStatus",
  last_sync_error AS "lastSyncError",
  (bind_credentials_envelope IS NOT NULL) AS "hasSealedCredentials",
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

/** The next number in the tenant's LDAP sequence (per-tenant, gap-free by
 * construction — the uq backstop catches any race; the `LDAP-YYYY-NNNNNN`
 * shape pins the CHECK constraint). */
export async function nextConfigNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "ldap_configurations"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `LDAP-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertLdapConfigInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly host: string;
  readonly port: number;
  readonly useLdaps: boolean;
  readonly bindDn: string;
  readonly bindCredentialsEnvelope: Record<string, unknown>;
  readonly searchBase: string;
  readonly userFilter: string;
  readonly groupFilters: readonly string[];
  readonly groupRoleMap: Record<string, string>;
  readonly attributeMap: Record<string, string>;
  readonly syncCron: string;
  readonly createdBy: string | null;
}

export async function insertConfig(tx: TenantDb, input: InsertLdapConfigInput): Promise<string> {
  const id = generateUuidV7();
  const configNo = await nextConfigNo(tx);
  await tx.execute(sql`
    INSERT INTO "ldap_configurations" ("id", "tenant_id", "created_by",
      "config_no", "name", "name_ar", "host", "port", "use_ldaps", "bind_dn",
      "bind_credentials_envelope", "search_base", "user_filter", "group_filters",
      "group_role_map", "attribute_map", "sync_cron", "status")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${configNo},
      ${input.name}, ${input.nameAr}, ${input.host}, ${input.port}, ${input.useLdaps},
      ${input.bindDn}, ${JSON.stringify(input.bindCredentialsEnvelope)}::jsonb,
      ${input.searchBase}, ${input.userFilter},
      ${JSON.stringify(input.groupFilters)}::jsonb,
      ${JSON.stringify(input.groupRoleMap)}::jsonb,
      ${JSON.stringify(input.attributeMap)}::jsonb,
      ${input.syncCron}, 'DRAFT')
  `);
  return id;
}

export async function findConfigById(id: string): Promise<LdapConfigRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LDAP_CONFIG_COLUMNS} FROM "ldap_configurations" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as LdapConfigRow[])[0];
}

/** The SEALED envelope (server-side only — the connector job opens it
 * through the secret-envelope module; never rendered through the API
 * surface). */
export async function readBindEnvelope(id: string): Promise<Record<string, unknown> | null> {
  const rows = await tenantTx().execute<{ envelope: Record<string, unknown> | null }>(sql`
    SELECT bind_credentials_envelope AS "envelope" FROM "ldap_configurations" WHERE "id" = ${id}
  `);
  return rows.rows[0]?.envelope ?? null;
}

/** The sealed-credential rotation (the update seam's dedicated writer —
 * the raw password NEVER passes through any other path; the column
 * carries only the AES-256-GCM triple). */
export async function updateBindEnvelope(
  id: string,
  envelope: Record<string, unknown>,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "ldap_configurations" SET "bind_credentials_envelope" = ${JSON.stringify(envelope)}::jsonb,
      "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

export interface UpdateLdapConfigInput {
  /** PATCH semantics: `undefined` keeps the column; a provided value
   * replaces it. */
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly host?: string;
  readonly port?: number;
  readonly useLdaps?: boolean;
  readonly bindDn?: string;
  readonly searchBase?: string;
  readonly userFilter?: string;
  readonly groupFilters?: readonly string[];
  readonly groupRoleMap?: Record<string, string>;
  readonly attributeMap?: Record<string, string>;
  readonly syncCron?: string;
  readonly updatedBy: string | null;
}

export async function updateConfig(id: string, input: UpdateLdapConfigInput): Promise<void> {
  const jsonColumn = (
    value: unknown,
    column: string,
  ): ReturnType<typeof sql> =>
    value === undefined ? sql.raw(column) : sql`${JSON.stringify(value)}::jsonb`;
  await tenantTx().execute(sql`
    UPDATE "ldap_configurations" SET
      name = COALESCE(${input.name ?? null}, name),
      name_ar = COALESCE(${input.nameAr ?? null}, name_ar),
      host = COALESCE(${input.host ?? null}, host),
      port = COALESCE(${input.port ?? null}, port),
      use_ldaps = COALESCE(${input.useLdaps ?? null}, use_ldaps),
      bind_dn = COALESCE(${input.bindDn ?? null}, bind_dn),
      search_base = COALESCE(${input.searchBase ?? null}, search_base),
      user_filter = COALESCE(${input.userFilter ?? null}, user_filter),
      group_filters = ${jsonColumn(input.groupFilters, "group_filters")},
      group_role_map = ${jsonColumn(input.groupRoleMap, "group_role_map")},
      attribute_map = ${jsonColumn(input.attributeMap, "attribute_map")},
      sync_cron = COALESCE(${input.syncCron ?? null}, sync_cron),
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
    UPDATE "ldap_configurations" SET "status" = ${status},
      "updated_at" = now(), "version" = "version" + 1, "updated_by" = ${updatedBy}
    WHERE "id" = ${id}
  `);
}

/** The one-ACTIVE-per-tenant conflict probe (the partial unique's OWN
 * service-side face — the incumbent's number renders in the typed
 * refusal; the DB unique remains the backstop, never the only guard). */
export async function findActiveConfig(tx: TenantDb): Promise<LdapConfigRow | undefined> {
  const rows = await tx.execute(sql`
    SELECT ${LDAP_CONFIG_COLUMNS} FROM "ldap_configurations"
    WHERE "tenant_id" = ${requireTenantContext().tenantId}
      AND "status" = 'ACTIVE'
    LIMIT 1
  `);
  return (rows.rows as unknown as LdapConfigRow[])[0];
}

export async function listConfigs(): Promise<readonly LdapConfigRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LDAP_CONFIG_COLUMNS} FROM "ldap_configurations"
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as LdapConfigRow[];
}

/** The sweep's own read: the tenant's ACTIVE connectors (the ones the
 * scheduled sync runs — D-06's letter: the sync runs the ACTIVE
 * register only). */
export async function listActiveConfigs(tx: TenantDb): Promise<readonly LdapConfigRow[]> {
  const rows = await tx.execute(sql`
    SELECT ${LDAP_CONFIG_COLUMNS} FROM "ldap_configurations"
    WHERE "tenant_id" = ${requireTenantContext().tenantId}
      AND "status" = 'ACTIVE'
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as LdapConfigRow[];
}

/** THE SYNC STATE — the OK write (the job console's own register: the
 * honest timestamp + status; the error column clears — a green run
 * leaves no stale red text). */
export async function markSyncOk(id: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "ldap_configurations" SET
      last_sync_at = now(), last_sync_status = 'OK', last_sync_error = NULL
    WHERE "id" = ${id}
  `);
}

/** THE SYNC STATE — the FAILED write (the acceptance #3 law: the failure
 * surfaces in the job console with the ACTIONABLE error text, the
 * row's own readable surface). */
export async function markSyncFailed(id: string, errorText: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "ldap_configurations" SET
      last_sync_at = now(), last_sync_status = 'FAILED', last_sync_error = ${errorText.slice(0, 2000)}
    WHERE "id" = ${id}
  `);
}
