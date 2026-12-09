import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import type { TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-138 — T-06, CR-28/IN-31/IN-32/G-20, dated 2026-12-08): THE
 * PASSKEY STORE — the ONLY writer of `user_passkeys` (0182's own register,
 * W-133's foundation). Every statement runs in the caller's ambient tenant
 * UoW (the stores-before pattern; the scim store's own class).
 *
 * D-07's own columns: the credential id (the base64url of the
 * authenticator's own identifier — GLOBALLY how WebAuthn resolves the
 * key), the public key (the base64url COSE — the verification substrate,
 * never a secret), the transports, the sign counter (the clone-detection
 * axis), the nickname, the last-used stamp.
 *
 * THE HONEST TERMINAL: `active = false` (the revoke — the row survives;
 * this register has NO delete; the recovery path is the EXISTING stack —
 * password + TOTP + admin reset).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("passkey access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row (the read face renders the credential's own display
 * fragment — never the public key material). */
export interface PasskeyRow {
  readonly id: string;
  readonly userId: string;
  readonly credentialId: string;
  readonly transports: readonly string[];
  readonly nickname: string;
  readonly active: boolean;
  readonly signCount: number;
  readonly lastUsedAt: string | null;
  readonly createdAt: string;
}

const PASSKEY_COLUMNS = sql`p.id, p.user_id AS "userId", p.credential_id AS "credentialId",
  p.transports, p.nickname, p.active, p.sign_count AS "signCount",
  p.last_used_at AS "lastUsedAt", p.created_at AS "createdAt"`;

export interface InsertPasskeyInput {
  readonly userId: string;
  readonly credentialId: string;
  readonly publicKey: string;
  readonly transports: readonly string[];
  readonly nickname: string;
}

export async function insertPasskey(tx: TenantDb, input: InsertPasskeyInput): Promise<string> {
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO "user_passkeys" ("id", "tenant_id", "user_id", "credential_id",
      "public_key", "transports", "sign_count", "nickname", "active")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.userId}, ${input.credentialId},
      ${input.publicKey},
      ${input.transports.length === 0 ? sql`'{}'::text[]` : sql`ARRAY[${sql.join(
        input.transports.map((transport) => sql`${transport}`),
        sql`, `,
      )}]::text[]`},
      0, ${input.nickname}, true)
  `);
  return id;
}

/** The user's own register read (the self plane's list face). */
export async function listPasskeysForUser(userId: string): Promise<readonly PasskeyRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PASSKEY_COLUMNS} FROM user_passkeys p
    WHERE p.tenant_id = erp.current_tenant_id() AND p.user_id = ${userId} AND p.active
    ORDER BY p.created_at, p.id
  `);
  return rows.rows as unknown as PasskeyRow[];
}

/** The active credential lookup (the login-time verification's own
 * read — the credential id resolves to exactly one row; the user match
 * rides the service). */
export async function findActivePasskeyByCredentialId(
  credentialId: string,
): Promise<PasskeyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PASSKEY_COLUMNS} FROM user_passkeys p
    WHERE p.tenant_id = erp.current_tenant_id() AND p.credential_id = ${credentialId} AND p.active
    LIMIT 1
  `);
  return (rows.rows as unknown as PasskeyRow[])[0];
}

/** Does the user hold ANY active passkey (the MFA satisfaction seam —
 * "a passkey satisfies MFA exactly as TOTP does")? */
export async function hasActivePasskey(userId: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    SELECT 1 FROM user_passkeys p
    WHERE p.tenant_id = erp.current_tenant_id() AND p.user_id = ${userId} AND p.active
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

/** The stored public key material (the verification's own read — the
 * COSE base64url; never rendered through the self plane's list face,
 * which deliberately omits the key: it is not display data). */
export async function readPublicKey(id: string): Promise<string | undefined> {
  const rows = await tenantTx().execute<{ publicKey: string }>(sql`
    SELECT public_key AS "publicKey" FROM user_passkeys
    WHERE "id" = ${id} AND "tenant_id" = erp.current_tenant_id()
  `);
  return (rows.rows as unknown as { publicKey: string }[])[0]?.publicKey;
}

/** THE USAGE STAMP — the counter advance + the last-used touch (the
 * verification's own write; the clone-detection axis updates AT the
 * verified counter). */
export async function updatePasskeyUsage(id: string, signCount: number): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE user_passkeys SET sign_count = ${signCount}, last_used_at = now(),
      updated_at = now(), version = version + 1
    WHERE "id" = ${id}
  `);
}

/** The revoke — `active = false` (the honest terminal; the row survives
 * as evidence; a revoked credential never authenticates again). */
export async function deactivatePasskey(id: string, userId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE user_passkeys SET active = false, updated_at = now(), version = version + 1
    WHERE "id" = ${id} AND "user_id" = ${userId} AND "tenant_id" = erp.current_tenant_id()
  `);
}
