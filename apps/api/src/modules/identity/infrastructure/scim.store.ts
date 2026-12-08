import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08): THE SCIM TOKEN
 * STORE — the ONLY writer of `scim_tokens` (0182's own register, the 055
 * api-keys class). Every statement runs in the caller's ambient tenant UoW
 * (the stores-before pattern).
 *
 * THE HASHED-ONLY LAW (D-05 — the 055 INV-040 discipline verbatim): the
 * store accepts ONLY the SHA-256 `tokenHash` — the raw token NEVER passes
 * through any write path (it exists exactly once, in the issuance
 * response). The `tokenPrefix` is the non-secret display fragment. The
 * token NEVER appears in logs (the log-scrub law).
 *
 * THE HONEST TERMINAL: the revoke (revoked_at + the refusal at every
 * later resolution — frozen evidence). This register has NO delete.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("scim token access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface ScimTokenRow {
  readonly id: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly rotatedFrom: string | null;
  readonly expiresAt: string | null;
  readonly lastUsedAt: string | null;
  readonly revokedAt: string | null;
  readonly createdAt: string;
}

const SCIM_TOKEN_COLUMNS = sql`id, name, token_prefix AS "tokenPrefix",
  rotated_from AS "rotatedFrom", expires_at AS "expiresAt",
  last_used_at AS "lastUsedAt", revoked_at AS "revokedAt",
  created_at AS "createdAt"`;

export interface InsertScimTokenInput {
  readonly name: string;
  readonly tokenHash: string;
  readonly tokenPrefix: string;
  readonly rotatedFrom: string | null;
  readonly expiresAt: string | null;
  readonly createdBy: string | null;
}

export async function insertToken(tx: TenantDb, input: InsertScimTokenInput): Promise<string> {
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO "scim_tokens" ("id", "tenant_id", "created_by", "name",
      "token_hash", "token_prefix", "rotated_from", "expires_at")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${input.name},
      ${input.tokenHash}, ${input.tokenPrefix}, ${input.rotatedFrom}, ${input.expiresAt})
  `);
  return id;
}

export async function findTokenById(id: string): Promise<ScimTokenRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCIM_TOKEN_COLUMNS} FROM "scim_tokens" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as ScimTokenRow[])[0];
}

export async function listTokens(): Promise<readonly ScimTokenRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCIM_TOKEN_COLUMNS} FROM "scim_tokens"
    ORDER BY "created_at" DESC, "id"
  `);
  return rows.rows as unknown as ScimTokenRow[];
}

/** The revoke — immediate; the row survives as frozen evidence. */
export async function revokeToken(id: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "scim_tokens" SET "revoked_at" = now(), "updated_at" = now()
    WHERE "id" = ${id} AND "revoked_at" IS NULL
  `);
}

/** The rotation's old-key half: revoke + link the successor in the SAME
 * caller transaction (the 055 rotation-pair law). */
export async function markRotated(id: string, successorId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "scim_tokens" SET "revoked_at" = now(), "updated_at" = now()
    WHERE "id" = ${id} AND "revoked_at" IS NULL
  `);
  await tenantTx().execute(sql`
    UPDATE "scim_tokens" SET "rotated_from" = ${id}
    WHERE "id" = ${successorId}
  `);
}

/** The throttled last-used audit stamp (the provisioning audit's own
 * axis — never a per-request write without the throttle discipline). */
export async function touchLastUsed(tx: TenantDb, id: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "scim_tokens" SET "last_used_at" = now(), "updated_at" = now()
    WHERE "id" = ${id}
  `);
}

/**
 * THE PRE-AUTH RESOLUTION (migration 0189 — the 0159 api_key_by_hash
 * precedent): the exact-hash definer projection, the ONLY pre-tenant read
 * (RLS cannot serve it: the tenant is the resolution's OUTPUT). The
 * status/expiry/revocation floors live in the service.
 */
export interface ResolvedScimToken {
  readonly tenantId: string;
  readonly tokenId: string;
  readonly name: string;
  readonly expiresAt: string | null;
  readonly revokedAt: string | null;
  readonly lastUsedAt: string | null;
  readonly tenantStatus: "ACTIVE" | "SUSPENDED";
  readonly tenantKind: "STANDARD" | "SANDBOX";
  readonly sandboxExpired: boolean;
}

export async function resolveTokenByHash(tokenHash: string): Promise<ResolvedScimToken | undefined> {
  // The projection's snake_case outputs alias onto the row's own
  // camelCase interface (the 0159 api_key_by_hash resolution's own
  // shape — the first run's honest catch: an unaliased SELECT *
  // rendered every field undefined and the revoked floor fired on
  // undefined !== null).
  const rows = await getDb().execute(sql`
    SELECT tenant_id AS "tenantId", token_id AS "tokenId", name,
           expires_at AS "expiresAt", revoked_at AS "revokedAt",
           last_used_at AS "lastUsedAt", tenant_status AS "tenantStatus",
           tenant_kind AS "tenantKind", sandbox_expired AS "sandboxExpired"
    FROM erp.scim_token_by_hash(${tokenHash})
  `);
  return (rows.rows as unknown as ResolvedScimToken[])[0];
}
