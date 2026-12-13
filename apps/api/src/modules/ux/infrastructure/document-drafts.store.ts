/**
 * PHASE-062 (W-214 — T-06, D-06): THE DOCUMENT DRAFTS STORE — the ONLY
 * writer of `document_drafts` (the 0221 register): the autosave drafts'
 * server-side persistence (FD-09/PP-34 — local-first, then the server).
 *
 * THE OWN-ROW LAW: the draft is the caller's OWN (user_id from the
 * session, never the body); the read/write/delete all narrow to the
 * caller (the seam's own WHERE — the same per-user isolation the
 * report_views self-plane carries).
 *
 * THE UPSERT LAW: exactly ONE draft per (tenant, user, surface,
 * entity) INCLUDING the NULL-entity new-draft case (the 0221 NULLS NOT
 * DISTINCT unique — the dedupe floor) — the writes are upserts on the
 * four-column key; a second row can never exist.
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("document drafts access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface DocumentDraftRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly userId: string;
  readonly surfaceKey: string;
  readonly entityId: string | null;
  readonly payload: Record<string, unknown>;
  readonly savedAt: string;
  readonly version: number;
}

const SELECT_COLUMNS = sql`id, user_id AS "userId", surface_key AS "surfaceKey",
  entity_id AS "entityId", payload, saved_at AS "savedAt", version`;

/** The caller's own draft for a surface (+entity) — undefined when none
 * (the read never fabricates a row). */
export async function findDraft(input: {
  userId: string;
  surfaceKey: string;
  entityId: string | null;
}): Promise<DocumentDraftRow | undefined> {
  const rows = await tenantTx().execute<DocumentDraftRow>(sql`
    SELECT ${SELECT_COLUMNS} FROM document_drafts
    WHERE user_id = ${input.userId} AND surface_key = ${input.surfaceKey}
      AND entity_id IS NOT DISTINCT FROM ${input.entityId}
    LIMIT 1`);
  return rows.rows[0];
}

/** The autosave upsert — the four-column key's own row, version-bumped
 * (the 0221 NULLS NOT DISTINCT unique: exactly one draft per key). */
export async function upsertDraft(input: {
  userId: string;
  surfaceKey: string;
  entityId: string | null;
  payload: Record<string, unknown>;
}): Promise<DocumentDraftRow> {
  const payload = JSON.stringify(input.payload);
  const rows = await tenantTx().execute<DocumentDraftRow>(sql`
    INSERT INTO document_drafts (id, user_id, surface_key, entity_id, payload)
    VALUES (gen_random_uuid(), ${input.userId}, ${input.surfaceKey}, ${input.entityId},
      ${payload}::jsonb)
    ON CONFLICT ("tenant_id", "user_id", "surface_key", "entity_id") DO UPDATE SET
      payload = EXCLUDED.payload,
      saved_at = now(),
      updated_at = now(),
      version = document_drafts.version + 1
    RETURNING ${SELECT_COLUMNS}`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("document draft upsert returned no row");
  }
  return row;
}

/** The discard act — the caller's own row only (the WHERE carries the
 * user; a foreign draft is a no-op, never an error oracle). */
export async function deleteDraft(input: {
  userId: string;
  surfaceKey: string;
  entityId: string | null;
}): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    DELETE FROM document_drafts
    WHERE user_id = ${input.userId} AND surface_key = ${input.surfaceKey}
      AND entity_id IS NOT DISTINCT FROM ${input.entityId}
    RETURNING id`);
  return rows.rows.length > 0;
}
