import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-055 (W-83 — T-03, IN-20/H-21, INV-040): THE API KEY STORE — the
 * ONLY writer of `api_keys` (0156's own register). Every statement runs in
 * the caller's ambient tenant UoW (the stores-before pattern).
 *
 * INV-040's first floor lives HERE: the store accepts only the SHA-256
 * `keyHash` — the raw key material NEVER passes through any write path
 * (it exists exactly once, in the creation response, produced by the
 * service's generator and returned before any persistence decision). The
 * `keyPrefix` is a non-secret display fragment; the columns carry no other
 * credential form (the closure grep proves it across the phase's code).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("api key access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface ApiKeyRow {
  readonly id: string;
  readonly keyNo: string;
  readonly keyPrefix: string;
  readonly keyHash: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitTier: "STARTER" | "BUSINESS" | "ENTERPRISE";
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

const KEY_COLUMNS = sql`id, key_no AS "keyNo", key_prefix AS "keyPrefix",
  key_hash AS "keyHash", name, name_ar AS "nameAr", scopes,
  rate_limit_tier AS "rateLimitTier", expires_at AS "expiresAt",
  last_used_at AS "lastUsedAt", status, revoked_at AS "revokedAt",
  revoked_by AS "revokedBy", rotated_to AS "rotatedTo",
  description, description_ar AS "descriptionAr", created_at AS "createdAt"`;

/** The next display number in the tenant's AK sequence (per-tenant, gap-free
 * by construction — the uq backstop catches any race). */
export async function nextKeyNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "api_keys" WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `AK-${String(n).padStart(5, "0")}`;
}

export interface InsertApiKeyInput {
  readonly keyPrefix: string;
  readonly keyHash: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitTier: "STARTER" | "BUSINESS" | "ENTERPRISE";
  readonly expiresAt: string | null;
  readonly createdBy: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

/** Insert a key row — the hash only, never the raw (INV-040). The
 * scopes ride as a properly-typed PG array literal (drizzle's template
 * expands bare JS arrays into param lists — the ARRAY[..]::text[] shape
 * binds one column). */
export async function insertKey(tx: TenantDb, input: InsertApiKeyInput): Promise<string> {
  const id = generateUuidV7();
  const keyNo = await nextKeyNo(tx);
  const scopesArray = sql`ARRAY[${sql.join(
    input.scopes.map((scope) => sql`${scope}`),
    sql`, `,
  )}]::text[]`;
  await tx.execute(sql`
    INSERT INTO "api_keys" ("id", "tenant_id", "created_by", "key_no", "key_prefix",
      "key_hash", "name", "name_ar", "scopes", "rate_limit_tier", "expires_at", "status",
      "description", "description_ar")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${keyNo},
      ${input.keyPrefix}, ${input.keyHash}, ${input.name}, ${input.nameAr},
      ${scopesArray}, ${input.rateLimitTier}, ${input.expiresAt}, 'ACTIVE',
      ${input.description}, ${input.descriptionAr})
  `);
  return id;
}

export async function findKeyById(id: string): Promise<ApiKeyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${KEY_COLUMNS} FROM "api_keys" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as ApiKeyRow[])[0];
}

/** The hash resolution — ONE presented key resolves to exactly one row
 * across the whole platform (the GLOBALLY unique key_hash). */
export async function findKeyByHash(tx: TenantDb, keyHash: string): Promise<ApiKeyRow | undefined> {
  const rows = await tx.execute(sql`
    SELECT ${KEY_COLUMNS} FROM "api_keys" WHERE "key_hash" = ${keyHash}
  `);
  return (rows.rows as unknown as ApiKeyRow[])[0];
}

/** The matrix membership source — the seeded permissions table IS the
 * catalog (the drift CLI's own seed side; never a parallel list). */
export async function listMatrixKeys(tx: TenantDb): Promise<readonly string[]> {
  const result = await tx.execute<{ key: string }>(
    sql`SELECT "key" FROM "permissions" ORDER BY "key"`,
  );
  return result.rows.map((row) => row.key);
}

/** Immediate revocation — the row's own audit stamps ride the update. */
export async function revokeKey(id: string, revokedBy: string | null): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "api_keys" SET "revoked_at" = now(), "revoked_by" = ${revokedBy},
      "status" = 'REVOKED', "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

/** The rotation pair's OLD-key half: revokes + links the successor in the
 * SAME caller transaction (the pair law — one transaction, never two). */
export async function markRotated(id: string, successorId: string, revokedBy: string | null): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "api_keys" SET "revoked_at" = now(), "revoked_by" = ${revokedBy},
      "status" = 'REVOKED', "rotated_to" = ${successorId},
      "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

/** The throttled usage tracking (D-06 — never a per-request write; the
 * guard's throttle window decides when this rides). */
export async function touchLastUsed(tx: TenantDb, id: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "api_keys" SET "last_used_at" = now(), "updated_at" = now()
    WHERE "id" = ${id}
  `);
}

/** The listing — every row's verbatim register shape (never any raw
 * material: there is none stored to leak). */
export async function listKeys(): Promise<readonly ApiKeyRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${KEY_COLUMNS} FROM "api_keys"
    ORDER BY "created_at" DESC, "id"
  `);
  return rows.rows as unknown as ApiKeyRow[];
}

/** The pre-auth resolution shape — the W-84 public auth guard's own face. */
export interface ResolvedApiKey {
  readonly id: string;
  readonly tenantId: string;
  readonly keyNo: string;
  readonly keyPrefix: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitTier: "STARTER" | "BUSINESS" | "ENTERPRISE";
  readonly expiresAt: string | null;
  readonly lastUsedAt: string | null;
  readonly status: "ACTIVE" | "REVOKED";
  readonly revokedAt: string | null;
  readonly rotatedTo: string | null;
  /** PHASE-055 (W-84, migration 0160): the tenant's live state — the
   * TenantContextInterceptor's key-principal branch consumes it (the
   * SUSPENDED/SANDBOX floors ride the SAME single pre-GUC query). */
  readonly tenantStatus: "ACTIVE" | "SUSPENDED";
  readonly tenantKind: "STANDARD" | "SANDBOX";
  readonly sandboxExpired: boolean;
}

/**
 * THE PRE-AUTH RESOLUTION (W-83 — migration 0159, the 0003
 * invitation_by_token precedent): the exact-hash SECURITY DEFINER
 * projection — the ONLY pre-tenant read (RLS cannot serve it: the tenant
 * is the resolution's OUTPUT, never its input). Unenumerable (only the
 * exact-hash match reads a row); the status/expiry floors live in the
 * service (the revocation + expiry refusals).
 */
export async function resolveKeyByHash(keyHash: string): Promise<ResolvedApiKey | undefined> {
  const rows = await getDb().execute(sql`SELECT * FROM erp.api_key_by_hash(${keyHash})`);
  return (rows.rows as unknown as ResolvedApiKey[])[0];
}

/** The scope-set update (T-04's management face — the same validation
 * floor as issuance: ⊆ the matrix AND ⊆ the issuer's own set, enforced at
 * the service before this write). */
export async function updateScopes(id: string, scopes: readonly string[]): Promise<void> {
  const scopesArray = sql`ARRAY[${sql.join(
    scopes.map((scope) => sql`${scope}`),
    sql`, `,
  )}]::text[]`;
  await tenantTx().execute(sql`
    UPDATE "api_keys" SET "scopes" = ${scopesArray},
      "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

/** PHASE-055 (W-85 — T-05): the per-key allowlist entries (the
 * exact-match law's own read — the empty list = allow-all; a non-empty
 * list requires the source IP to match one entry EXACTLY). */
export async function listAllowlistIps(tx: TenantDb, keyId: string): Promise<readonly string[]> {
  const rows = await tx.execute<{ ip_address: string }>(
    sql`SELECT "ip_address" FROM "api_ip_allowlists" WHERE "api_key_id" = ${keyId}
      ORDER BY "created_at", "ip_address"`,
  );
  return rows.rows.map((row) => row.ip_address);
}

/** PHASE-055 (W-85 — T-05): the allowlist replacement (PUT — the whole
 * list in ONE transaction: delete-then-insert inside the caller's UoW;
 * audited by the service with the before/after pair). */
export async function replaceAllowlist(
  tx: TenantDb,
  keyId: string,
  ips: readonly string[],
): Promise<void> {
  await tx.execute(sql`DELETE FROM "api_ip_allowlists" WHERE "api_key_id" = ${keyId}`);
  if (ips.length === 0) {
    return;
  }
  const rows = sql.join(
    ips.map(
      (ip) => sql`(${generateUuidV7()}, ${requireTenantContext().tenantId}, ${keyId}, ${ip})`,
    ),
    sql`, `,
  );
  await tx.execute(sql`
    INSERT INTO "api_ip_allowlists" ("id", "tenant_id", "api_key_id", "ip_address")
    VALUES ${rows}
  `);
}

/** PHASE-055 (W-85 — T-05, IN-20): the sliding-window bump — ONE atomic
 * upsert-increment returning the new count (the limiter's own read; the
 * usage surfaces read the same rows verbatim — the DATA-SLOT law). The
 * refused calls bump too: the counters reflect the CALLS, never only the
 * successes (the 429 arm's own count). */
export async function bumpUsageCounter(
  tx: TenantDb,
  keyId: string,
  windowStart: string,
  windowSeconds: number,
): Promise<number> {
  const rows = await tx.execute<{ call_count: number }>(sql`
    INSERT INTO "api_usage_counters" ("id", "tenant_id", "api_key_id",
      "window_start", "window_seconds", "call_count")
    VALUES (${generateUuidV7()}, ${requireTenantContext().tenantId}, ${keyId},
      ${windowStart}, ${windowSeconds}, 1)
    ON CONFLICT ("api_key_id", "window_start", "window_seconds")
    DO UPDATE SET "call_count" = "api_usage_counters"."call_count" + 1,
      "updated_at" = now()
    RETURNING "call_count"
  `);
  return rows.rows[0]?.call_count ?? 1;
}

/** PHASE-055 (W-85 — T-05): the usage surfaces' own read — the recent
 * windows' counters VERBATIM (zero client-side recomputation — the
 * DATA-SLOT law; the usage route + the W-93 report contract both read
 * these rows, never a parallel aggregate). */
export type UsageWindowRow = {
  readonly windowStart: string;
  readonly windowSeconds: number;
  readonly callCount: number;
};

export async function listUsageWindows(keyId: string): Promise<readonly UsageWindowRow[]> {
  const rows = await tenantTx().execute<UsageWindowRow>(sql`
    SELECT window_start AS "windowStart", window_seconds AS "windowSeconds",
      call_count AS "callCount"
    FROM "api_usage_counters"
    WHERE "api_key_id" = ${keyId}
    ORDER BY "window_start" DESC, "window_seconds"
    LIMIT 120
  `);
  return rows.rows;
}
