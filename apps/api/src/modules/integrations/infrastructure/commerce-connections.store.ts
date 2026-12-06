/**
 * PHASE-056 (W-104 — T-09, D-10): the commerce connections store — the
 * 0166 register's ONLY read/write face (Drizzle-parameterized SQL, the
 * ambient tenant UoW — the stores-before pattern).
 *
 * THE SEALED-TOKEN LAW (the 055 sealed-credential pattern verbatim): the
 * store accepts ONLY the AES-256-GCM envelope's triples (ciphertext + iv +
 * tag, base64url) — a raw platform token NEVER passes through any write
 * path of this store (it exists exactly once, in the connect response's
 * own scope, sealed before any persistence decision).
 *
 * THE HEALTH FLOOR (D-10's law): `recordCallOutcome` is the register's
 * ONLY health write — the REAL last-call outcome verbatim (last_call_ok,
 * last_call_at, last_error); never a fabricated healthy face. The
 * TOKEN_EXPIRED transition rides the same write when the call failed on
 * auth (the 0166 ladder's own transition).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { SealedTokenTriple } from "../domain/commerce-oauth";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("commerce connection access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The escaped text[] literal (the webhook store's own pattern — the
 * platform scopes never carry a quote, but the escape is the law). */
function textArrayLiteral(values: readonly string[]): string {
  return `ARRAY[${values.map((value) => `'${value.replace(/'/g, "''")}'`).join(",")}]::text[]`;
}

/** The commerce_channel_connections row (migration 0166 — D-10's register). */
export interface CommerceConnectionRow {
  readonly id: string;
  readonly connectionNo: string;
  readonly platform: "salla" | "zid" | "shopify" | "woocommerce";
  readonly storeName: string;
  readonly storeUrl: string | null;
  readonly accessTokenCiphertext: string;
  readonly accessTokenIv: string;
  readonly accessTokenTag: string;
  readonly refreshTokenCiphertext: string | null;
  readonly refreshTokenIv: string | null;
  readonly refreshTokenTag: string | null;
  readonly grantedScopes: readonly string[] | null;
  readonly tokenExpiresAt: string | null;
  readonly tokenRotatedAt: string | null;
  readonly status: "CONNECTED" | "TOKEN_EXPIRED" | "DISCONNECTED" | "ERROR";
  readonly disconnectedAt: string | null;
  readonly disconnectedBy: string | null;
  readonly lastCallOk: boolean;
  readonly lastCallAt: string | null;
  readonly lastError: string | null;
  readonly lastSyncAt: string | null;
  readonly lastSyncCursor: unknown;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

export const COMMERCE_CONNECTION_COLUMNS = sql`id, connection_no AS "connectionNo", platform,
  store_name AS "storeName", store_url AS "storeUrl",
  access_token_ciphertext AS "accessTokenCiphertext",
  access_token_iv AS "accessTokenIv", access_token_tag AS "accessTokenTag",
  refresh_token_ciphertext AS "refreshTokenCiphertext",
  refresh_token_iv AS "refreshTokenIv", refresh_token_tag AS "refreshTokenTag",
  granted_scopes AS "grantedScopes", token_expires_at AS "tokenExpiresAt",
  token_rotated_at AS "tokenRotatedAt", status,
  disconnected_at AS "disconnectedAt", disconnected_by AS "disconnectedBy",
  last_call_ok AS "lastCallOk", last_call_at AS "lastCallAt", last_error AS "lastError",
  last_sync_at AS "lastSyncAt", last_sync_cursor AS "lastSyncCursor",
  description, description_ar AS "descriptionAr",
  created_at AS "createdAt", created_by AS "createdBy"`;

export interface InsertCommerceConnectionInput {
  readonly connectionNo: string;
  readonly platform: "salla" | "zid" | "shopify" | "woocommerce";
  readonly storeName: string;
  readonly storeUrl: string | null;
  readonly accessToken: SealedTokenTriple;
  readonly refreshToken: SealedTokenTriple | null;
  readonly grantedScopes: readonly string[] | null;
  readonly tokenExpiresAt: string | null;
  readonly lastCallOk: boolean;
  readonly lastError: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdBy: string | null;
}

export async function insertConnection(
  input: InsertCommerceConnectionInput,
): Promise<CommerceConnectionRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO commerce_channel_connections
      (id, tenant_id, connection_no, platform, store_name, store_url,
       access_token_ciphertext, access_token_iv, access_token_tag,
       refresh_token_ciphertext, refresh_token_iv, refresh_token_tag,
       granted_scopes, token_expires_at, status, last_call_ok, last_call_at,
       last_error, description, description_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.connectionNo}, ${input.platform},
            ${input.storeName}, ${input.storeUrl},
            ${input.accessToken.ciphertext}, ${input.accessToken.iv}, ${input.accessToken.tag},
            ${input.refreshToken?.ciphertext ?? null}, ${input.refreshToken?.iv ?? null},
            ${input.refreshToken?.tag ?? null},
            ${input.grantedScopes === null ? null : sql.raw(textArrayLiteral(input.grantedScopes))},
            ${input.tokenExpiresAt}, 'CONNECTED', ${input.lastCallOk}, now(),
            ${input.lastError}, ${input.description}, ${input.descriptionAr}, ${input.createdBy})
    RETURNING ${COMMERCE_CONNECTION_COLUMNS}`);
  return (rows.rows as unknown as CommerceConnectionRow[])[0]!;
}

export async function findConnectionById(
  id: string,
): Promise<CommerceConnectionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COMMERCE_CONNECTION_COLUMNS} FROM commerce_channel_connections
    WHERE id = ${id} LIMIT 1`);
  return (rows.rows as unknown as CommerceConnectionRow[])[0];
}

export async function listConnections(filter: {
  platform?: string;
  status?: string;
  limit: number;
}): Promise<readonly CommerceConnectionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COMMERCE_CONNECTION_COLUMNS} FROM commerce_channel_connections
    WHERE (${filter.platform ?? null}::text IS NULL OR platform = ${filter.platform ?? null}::text)
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null}::text)
    ORDER BY created_at DESC LIMIT ${filter.limit}`);
  return rows.rows as unknown as CommerceConnectionRow[];
}

/**
 * THE SEALED ROTATION (the 055 webhook-secret rotation's own law): the new
 * triples replace the old in ONE write; token_rotated_at records the
 * rotation. The refresh path never writes a partial triple.
 */
export async function rotateConnectionTokens(input: {
  readonly connectionId: string;
  readonly accessToken: SealedTokenTriple;
  readonly refreshToken: SealedTokenTriple | null;
  readonly tokenExpiresAt: string | null;
  readonly grantedScopes: readonly string[] | null;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE commerce_channel_connections SET
      access_token_ciphertext = ${input.accessToken.ciphertext},
      access_token_iv = ${input.accessToken.iv},
      access_token_tag = ${input.accessToken.tag},
      refresh_token_ciphertext = ${input.refreshToken?.ciphertext ?? null},
      refresh_token_iv = ${input.refreshToken?.iv ?? null},
      refresh_token_tag = ${input.refreshToken?.tag ?? null},
      granted_scopes = ${input.grantedScopes === null ? null : sql.raw(textArrayLiteral(input.grantedScopes))},
      token_expires_at = ${input.tokenExpiresAt},
      token_rotated_at = now(),
      status = 'CONNECTED',
      updated_at = now(), version = version + 1
    WHERE id = ${input.connectionId}`);
}

/**
 * THE HEALTH FLOOR (D-10's law): the REAL last-call outcome verbatim — the
 * register's ONLY health write. An auth failure carries the TOKEN_EXPIRED
 * transition (the 0166 ladder's own); a success on a TOKEN_EXPIRED row
 * restores CONNECTED only through the refresh path's own write (never a
 * bare health flip — the ladder's transitions stay owned).
 */
export async function recordCallOutcome(input: {
  readonly connectionId: string;
  readonly ok: boolean;
  readonly error: string | null;
  readonly authFailure: boolean;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE commerce_channel_connections SET
      last_call_ok = ${input.ok}, last_call_at = now(), last_error = ${input.error},
      status = CASE WHEN ${input.authFailure} THEN 'TOKEN_EXPIRED' ELSE status END,
      updated_at = now(), version = version + 1
    WHERE id = ${input.connectionId}`);
}

/** The deliberate disconnect — the operator's own act with its stamps. */
export async function disconnectConnection(
  connectionId: string,
  disconnectedBy: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE commerce_channel_connections SET
      status = 'DISCONNECTED', disconnected_at = now(), disconnected_by = ${disconnectedBy},
      updated_at = now(), version = version + 1
    WHERE id = ${connectionId}`);
}

/**
 * The sync state (the staging import's own resume point): the cursor the
 * next pull resumes from + the last successful pull's stamp.
 */
export async function updateLastSync(
  connectionId: string,
  cursor: unknown,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE commerce_channel_connections SET
      last_sync_at = now(),
      last_sync_cursor = CASE WHEN ${JSON.stringify(cursor ?? null)}::jsonb IS NULL
        THEN last_sync_cursor ELSE ${JSON.stringify(cursor ?? null)}::jsonb END,
      updated_at = now(), version = version + 1
    WHERE id = ${connectionId}`);
}
