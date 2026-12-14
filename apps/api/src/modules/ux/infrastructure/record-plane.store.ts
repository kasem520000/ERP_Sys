/**
 * PHASE-062 (W-216 — T-08, D-08): THE RECORD-PLANE STORE — the ONLY
 * reader/writer of the W-216 surfaces: the audit_events TIMELINE read
 * (FD-14 — read-only over the delivered register, ZERO audit-mechanism
 * change; the actor display joins users so the panel names people, not
 * UUIDs) · the record_comments thread (FD-15 — the list/create/edit/soft
 * -delete; a comment is NEVER hard-deleted, the audit letter) · the
 * MENTION probe (the @handle resolution against the tenant's users) ·
 * the unified file_objects read (FD-17 — folder + the supersedes version
 * chain) + the folder/supersede acts (ux.attachments.manage, the route
 * gate; the store stamps the columns, both version rows retained).
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("record-plane access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- the timeline (FD-14) ------------------------------------------------------

export interface TimelineEntryRow {
  [column: string]: unknown;
  readonly id: string;
  readonly action: string;
  readonly at: string;
  readonly actorName: string | null;
  readonly actorEmail: string | null;
  readonly viaApiKey: boolean;
  readonly viaScimToken: boolean;
}

/** The record's audit trail (newest first, bounded — the panel's own page). */
export async function listTimeline(
  auditEntityType: string,
  recordId: string,
  limit = 100,
): Promise<readonly TimelineEntryRow[]> {
  const rows = await tenantTx().execute<TimelineEntryRow>(sql`
    SELECT a.id, a.action, a.at,
      u.full_name AS "actorName", u.email AS "actorEmail",
      (a.actor_api_key_id IS NOT NULL) AS "viaApiKey",
      (a.actor_scim_token_id IS NOT NULL) AS "viaScimToken"
    FROM audit_events a
    LEFT JOIN users u ON u.id = a.actor_id
    WHERE a.entity_type = ${auditEntityType} AND a.entity_id = ${recordId}
    ORDER BY a.at DESC, a.id DESC
    LIMIT ${limit}
  `);
  return rows.rows;
}

// -- the comments (FD-15) -------------------------------------------------------

export interface CommentRow {
  [column: string]: unknown;
  readonly id: string;
  readonly body: string;
  readonly mentions: readonly string[];
  readonly authorId: string;
  readonly authorName: string | null;
  readonly authorEmail: string | null;
  readonly createdAt: string;
  readonly editedAt: string | null;
  readonly deletedAt: string | null;
}

const COMMENT_COLUMNS = sql`c.id, c.body, c.mentions, c.created_by AS "authorId",
  u.full_name AS "authorName", u.email AS "authorEmail",
  c.created_at AS "createdAt", c.edited_at AS "editedAt", c.deleted_at AS "deletedAt"`;

/** The record's comment thread (newest first; soft-deleted rows render as
 * tombstones — deleted_at set, body preserved in the register, the audit
 * letter; the panel shows the honest tombstone, never the body). */
export async function listComments(
  recordType: string,
  recordId: string,
  limit = 200,
): Promise<readonly CommentRow[]> {
  const rows = await tenantTx().execute<CommentRow>(sql`
    SELECT ${COMMENT_COLUMNS}
    FROM record_comments c
    LEFT JOIN users u ON u.id = c.created_by
    WHERE c.record_type = ${recordType} AND c.record_id = ${recordId}
    ORDER BY c.created_at DESC, c.id DESC
    LIMIT ${limit}
  `);
  return rows.rows;
}

export async function findComment(commentId: string): Promise<CommentRow | undefined> {
  const rows = await tenantTx().execute<CommentRow>(sql`
    SELECT ${COMMENT_COLUMNS}
    FROM record_comments c
    LEFT JOIN users u ON u.id = c.created_by
    WHERE c.id = ${commentId}
    LIMIT 1
  `);
  return rows.rows[0];
}

export interface InsertCommentInput {
  id: string;
  authorId: string;
  recordType: string;
  recordId: string;
  body: string;
  mentions: readonly string[];
}

export async function insertComment(input: InsertCommentInput): Promise<CommentRow> {
  const rows = await tenantTx().execute<CommentRow>(sql`
    INSERT INTO record_comments (id, tenant_id, created_by, record_type, record_id, body, mentions)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.authorId}, ${input.recordType},
      ${input.recordId}, ${input.body}, ${JSON.stringify(input.mentions)}::jsonb)
    RETURNING id
  `);
  void rows;
  const inserted = await findComment(input.id);
  if (inserted === undefined) {
    throw new Error("record comment insert returned no row");
  }
  return inserted;
}

/** The edit stamp (own or moderated) — body + edited_at; NEVER a delete. */
export async function stampCommentEdit(
  commentId: string,
  body: string,
  mentions: readonly string[],
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE record_comments
    SET body = ${body}, mentions = ${JSON.stringify(mentions)}::jsonb,
      edited_at = now(), updated_at = now(), version = version + 1
    WHERE id = ${commentId}
  `);
}

/** The soft delete (the tombstone — the register keeps the body). */
export async function stampCommentDelete(commentId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE record_comments
    SET deleted_at = now(), updated_at = now(), version = version + 1
    WHERE id = ${commentId}
  `);
}

// -- the mention probe (FD-16) --------------------------------------------------

export interface MentionCandidateRow {
  [column: string]: unknown;
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
}

/** Resolve @handle tokens against the tenant's users by the email LOCAL
 * PART (exact, case-insensitive — never a fuzzy name match; an
 * unresolvable token stays plain text, no notification, no fabrication). */
export async function resolveMentionHandles(
  handles: readonly string[],
): Promise<readonly MentionCandidateRow[]> {
  if (handles.length === 0) {
    return [];
  }
  const rows = await tenantTx().execute<MentionCandidateRow>(sql`
    SELECT id, email, full_name AS "fullName" FROM users
    WHERE lower(split_part(email, '@', 1)) IN (${sql.join(
      handles.map((handle) => sql`${handle.toLowerCase()}`),
      sql`, `,
    )})
    LIMIT ${handles.length}
  `);
  return rows.rows;
}

/** The mention notification's addressee (their locale for the bilingual copy). */
export async function findUserLocale(userId: string): Promise<string | null> {
  const rows = await tenantTx().execute<{ locale: string }>(sql`
    SELECT locale FROM users WHERE id = ${userId} LIMIT 1
  `);
  return rows.rows[0]?.locale ?? null;
}

// -- the unified attachments read (FD-17) ---------------------------------------

export interface UnifiedAttachmentRow {
  [column: string]: unknown;
  readonly id: string;
  readonly name: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly folder: string | null;
  readonly supersedes: string | null;
  readonly createdAt: string;
}

/** The record's file register with the folder + version-chain columns (the
 * storage keys stay internal — the SERVICE issues the fresh download URLs
 * through the files module's own signed-URL seam). */
export async function listFileObjects(
  ownerType: string,
  recordId: string,
): Promise<readonly (UnifiedAttachmentRow & { storageKey: string })[]> {
  const rows = await tenantTx().execute<UnifiedAttachmentRow & { storageKey: string }>(sql`
    SELECT id, storage_key AS "storageKey", name, content_type AS "contentType",
      size_bytes AS "sizeBytes", folder, supersedes, created_at AS "createdAt"
    FROM file_objects
    WHERE owner_type = ${ownerType} AND owner_id = ${recordId} AND deleted_at IS NULL
    ORDER BY created_at DESC, id DESC
  `);
  return rows.rows;
}

/**
 * PHASE-062 (W-219 — T-11, D-10): the ⌘K palette's DOCUMENT arm — the
 * tenant's file register searched by NAME (the R-08 central-DMS home's
 * own surface; the existing search-endpoint law — the exact-0 results
 * on an empty term; the owner axis rides the row so the palette maps
 * the navigable records).
 */
export async function searchDocuments(
  q: string,
  limit = 20,
): Promise<
  readonly {
    readonly id: string;
    readonly name: string;
    readonly contentType: string;
    readonly ownerType: string;
    readonly ownerId: string;
    readonly createdAt: string;
  }[]
> {
  const term = q.trim();
  if (term === "") {
    return [];
  }
  const rows = await tenantTx().execute<{
    id: string;
    name: string;
    contentType: string;
    ownerType: string;
    ownerId: string;
    createdAt: string;
  }>(sql`
    SELECT id, name, content_type AS "contentType",
      owner_type AS "ownerType", owner_id AS "ownerId",
      created_at AS "createdAt"
    FROM file_objects
    WHERE deleted_at IS NULL AND name ILIKE ${"%" + term + "%"}
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit}
  `);
  return rows.rows;
}

/** ux.attachments.manage: the folder stamp (the '/'-rooted key the 0222
 * CHECK shape-limits — the service validates the shape BEFORE the write). */
export async function setFileObjectFolder(fileId: string, folder: string | null): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE file_objects SET folder = ${folder}, updated_at = now(), version = version + 1
    WHERE id = ${fileId}
  `);
}

/** ux.attachments.manage: the version chain — the NEW version's row points
 * at its predecessor (supersedes); BOTH rows retained (the audit trail). */
export async function setFileObjectSupersedes(
  newFileId: string,
  supersededFileId: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE file_objects SET supersedes = ${supersededFileId}, updated_at = now(), version = version + 1
    WHERE id = ${newFileId}
  `);
}
