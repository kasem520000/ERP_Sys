import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-061 (W-199 — T-07, D-07): THE POS API TOKEN STORE — the ONLY
 * writer of `pos_api_tokens` (the 0214 register). Every tenant-scoped
 * statement runs in the caller's ambient tenant UoW (the
 * stores-before-pattern); the ONE pre-tenant read is the definer
 * projection (migration 0217 — the 055 api-key store's own split).
 *
 * THE HASH-ONLY LAW (the 055 INV-040 first floor, carried verbatim):
 * the store accepts only the SHA-256 `keyHash` — the raw token material
 * NEVER passes through any write path (it exists exactly once, in the
 * creation/rotation response, produced by the service's generator and
 * returned before any persistence decision). The `key_prefix` is the
 * non-secret display fragment; the columns carry no other credential
 * form. The revoke is an UPDATE stamp, never a DELETE (the 0214 grants
 * block's own law — the token's history is the evidence).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("pos token access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface PosApiTokenRow {
  readonly id: string;
  readonly tokenNo: string;
  readonly keyPrefix: string;
  readonly keyHash: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitPerMinute: number;
  readonly expiresAt: string | null;
  readonly lastUsedAt: string | null;
  readonly status: "ACTIVE" | "REVOKED";
  readonly revokedAt: string | null;
  readonly revokedBy: string | null;
  readonly rotatedTo: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
}

const TOKEN_COLUMNS = sql`id, token_no AS "tokenNo", key_prefix AS "keyPrefix",
  key_hash AS "keyHash", name, name_ar AS "nameAr", scopes,
  rate_limit_per_minute AS "rateLimitPerMinute", expires_at AS "expiresAt",
  last_used_at AS "lastUsedAt", status, revoked_at AS "revokedAt",
  revoked_by AS "revokedBy", rotated_to AS "rotatedTo",
  description, description_ar AS "descriptionAr", created_at AS "createdAt"`;

/** The next display number in the tenant's PT sequence (per-tenant,
 * gap-free by construction — the 055 AK- sequence's own shape; the uq
 * backstop catches any race). */
export async function nextTokenNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "pos_api_tokens" WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `PT-${String(n).padStart(5, "0")}`;
}

export interface InsertTokenInput {
  readonly keyPrefix: string;
  readonly keyHash: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitPerMinute: number;
  readonly expiresAt: string | null;
  readonly createdBy: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

/** Insert a token row — the hash only, never the raw (the hash-only law).
 * The scopes ride as a properly-typed PG array literal (the 055 store's
 * own ARRAY[..]::text[] binding shape). */
export async function insertToken(tx: TenantDb, input: InsertTokenInput): Promise<string> {
  const id = generateUuidV7();
  const tokenNo = await nextTokenNo(tx);
  const scopesArray = sql`ARRAY[${sql.join(
    input.scopes.map((scope) => sql`${scope}`),
    sql`, `,
  )}]::text[]`;
  await tx.execute(sql`
    INSERT INTO "pos_api_tokens" ("id", "tenant_id", "created_by", "token_no", "key_prefix",
      "key_hash", "name", "name_ar", "scopes", "rate_limit_per_minute", "expires_at", "status",
      "description", "description_ar")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${tokenNo},
      ${input.keyPrefix}, ${input.keyHash}, ${input.name}, ${input.nameAr},
      ${scopesArray}, ${input.rateLimitPerMinute}, ${input.expiresAt}, 'ACTIVE',
      ${input.description}, ${input.descriptionAr})
  `);
  return id;
}

export async function findTokenById(id: string): Promise<PosApiTokenRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TOKEN_COLUMNS} FROM "pos_api_tokens" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as PosApiTokenRow[])[0];
}

export async function listTokens(limit: number): Promise<readonly PosApiTokenRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TOKEN_COLUMNS} FROM "pos_api_tokens"
    ORDER BY "created_at" DESC LIMIT ${limit}
  `);
  return rows.rows as unknown as PosApiTokenRow[];
}

/** The rotation pair's OLD-side stamp (the successor link + the revoke —
 * the D-06 rotation pair law: ONE act). */
export async function markRotated(id: string, successorId: string, actorId: string | null): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "pos_api_tokens" SET
      "status" = 'REVOKED', "revoked_at" = now(), "revoked_by" = ${actorId},
      "rotated_to" = ${successorId}, "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

/** The revocation — an UPDATE stamp, never a DELETE (the frozen
 * evidence law). */
export async function revokeToken(id: string, actorId: string | null): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "pos_api_tokens" SET
      "status" = 'REVOKED', "revoked_at" = now(), "revoked_by" = ${actorId},
      "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

/** The throttled `last_used` touch (D-06's law — the caller decides via
 * the throttle window; the write rides the caller's ambient UoW). */
export async function touchLastUsed(id: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "pos_api_tokens" SET "last_used_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

export interface ResolvedPosToken {
  readonly id: string;
  readonly tenantId: string;
  readonly tokenNo: string;
  readonly keyPrefix: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitPerMinute: number;
  readonly expiresAt: string | null;
  readonly lastUsedAt: string | null;
  readonly status: string;
  readonly rotatedTo: string | null;
}

/**
 * THE PRE-TENANT RESOLUTION — the 0217 definer projection (the 055
 * resolveKeyByHash split verbatim): RLS cannot serve it (the tenant is
 * the resolution's OUTPUT, never its input); unenumerable (only the
 * exact-hash match reads a row); the status/expiry floors live in the
 * service.
 */
export async function resolveTokenByHash(keyHash: string): Promise<ResolvedPosToken | undefined> {
  const rows = await getDb().execute(sql`SELECT * FROM erp.pos_api_token_by_hash(${keyHash})`);
  return (rows.rows as unknown as ResolvedPosToken[])[0];
}

/**
 * THE BARCODE PROBE (D-07: "items/barcodes/qty/prices OR the resolved
 * item refs") — the external payload's barcode lines resolve to item
 * ids through the (tenant, code) unique read (the 0009 register's own
 * key; the W-201 scale wave's resolution class rides the same probe —
 * the honest first-come reader, disclosed).
 */
export async function findItemIdByBarcode(code: string): Promise<string | undefined> {
  const rows = await tenantTx().execute<{ itemId: string }>(
    sql`SELECT item_id AS "itemId" FROM barcodes WHERE code = ${code} LIMIT 1`,
  );
  return (rows.rows as unknown as { itemId: string }[])[0]?.itemId;
}
