/**
 * PHASE-062 (W-216 — T-08, D-08): THE RECORD-PLANE SERVICE — the timeline
 * + comments + attachments acts over the registry's record types.
 *
 * THE GATES (the phase doc's own law): every READ (timeline, comments,
 * attachments) follows THE RECORD'S OWN view permission — checked here at
 * the seam against the caller's effective permission set (a generic
 * polymorphic surface never gets a blanket key); the comment CREATE rides
 * ux.comments.create (the route gate) + the record's view; the comment
 * EDIT/DELETE are the author's own act OR ux.comments.moderate; the
 * folder/supersede acts ride ux.attachments.manage (the route gate) + the
 * record's view.
 *
 * THE MENTIONS (FD-16): the body's @handle tokens parse (the [a-z0-9._-]
 * local-part vocabulary) and resolve EXACTLY against the tenant's users'
 * email local parts — no fuzzy matching, no fabrication; an unresolvable
 * token stays plain text. Each resolved mention delivers an inbox
 * notification through the 041 inbox plane (the REALTIME channel lands
 * W-220 — the inbox IS the current delivery, disclosed); the once-only
 * discipline rides the dedupe key per (comment, user).
 *
 * THE TIMELINE (FD-14): read-only over the delivered audit_events register
 * — ZERO audit-mechanism change (the phase doc's own law); every ACT this
 * service performs records its OWN audit event through the audit module's
 * same seam.
 */
import { generateUuidV7 } from "@erp/domain-core";
import { Inject, Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";
import { AuditService } from "../../audit/api/audit";
import { InboxService } from "../../notifications/application/inbox-service";
import { findRecordType, type RecordTypeDefinition } from "../domain/record-registry";
import * as store from "../infrastructure/record-plane.store";

export class RecordPlaneForbiddenError extends DomainError {
  constructor(message: string) {
    super("ux/record-forbidden", message);
  }
}

export class RecordPlaneInvalidError extends DomainError {
  constructor(message: string) {
    super("ux/record-invalid", message);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HANDLE_RE = /^[a-z0-9._-]{2,64}$/;
const FOLDER_RE = /^(\/[a-z0-9\p{L}._-]{1,60})*\/?$/u;
const COMMENT_MAX = 5000;
const TIMELINE_LIMIT = 100;
const COMMENTS_LIMIT = 200;

export interface RecordPlaneDeps {
  readonly audit: AuditService;
  readonly inbox: InboxService;
}

export interface RecordGateDeps {
  readonly tenantId: string;
  readonly actorId: string;
  readonly permissions: ReadonlySet<string>;
}

/** The registry's floor: a known record type + the record's own view key. */
function requireReadableRecord(
  deps: RecordGateDeps,
  recordType: string,
): { definition: RecordTypeDefinition; definitionKey: string } {
  const definition = findRecordType(recordType);
  if (definition === undefined) {
    throw new RecordPlaneInvalidError(`unknown record type ${recordType}`);
  }
  if (!deps.permissions.has(definition.viewPermission)) {
    throw new RecordPlaneForbiddenError(
      `the ${recordType} record plane requires ${definition.viewPermission}`,
    );
  }
  return { definition, definitionKey: recordType };
}

function requireRecordId(recordId: string): string {
  if (!UUID_RE.test(recordId)) {
    throw new RecordPlaneInvalidError("recordId must be a UUID");
  }
  return recordId;
}

/** Extract the distinct @handle tokens from a comment body (the local-part
 * vocabulary; @word boundaries keep emails' own @ out of the parse). */
export function parseMentionHandles(body: string): readonly string[] {
  const tokens = body.match(/(?:^|[^A-Za-z0-9._-])@([A-Za-z0-9._-]{2,64})/g) ?? [];
  const handles = tokens.map((token) => token.slice(token.indexOf("@") + 1).toLowerCase());
  return [...new Set(handles)].filter((handle) => HANDLE_RE.test(handle));
}

/** The mention notification copy (bilingual — the addressee's locale picks
 * its own rendering at the inbox; both arms always ride). */
function mentionNotification(commentId: string, authorName: string, recordKey: string, cardPath: string) {
  return {
    category: "ux" as const,
    severity: "info" as const,
    title: { ar: "تمت إشارتك في تعليق", en: "You were mentioned in a comment" },
    body: {
      ar: `أشار إليك ${authorName} في تعليق على سجل (${recordKey})`,
      en: `${authorName} mentioned you in a comment on a record (${recordKey})`,
    },
    actionLabel: { ar: "عرض السجل", en: "Open the record" },
    actionUrl: cardPath,
    dedupeKey: `ux.mention.${commentId}`,
  };
}

@Injectable()
export class RecordPlaneService {
  private readonly deps: RecordPlaneDeps;

  constructor(@Inject(AuditService) audit: AuditService, @Inject(InboxService) inbox: InboxService) {
    this.deps = { audit, inbox };
  }

  /**
   * PHASE-062 (W-219 — T-11, D-10): the ⌘K palette's DOCUMENT arm — the
   * file register's name search. THE GATE (the W-216 record-read law's
   * own letter applied to the register as a whole): the file reads' OWN
   * key (files.view) — enforced at the ROUTE (the search-endpoint law);
   * the term floor: 0..100 chars, the empty term returns the exact-0
   * list (the palette's own degrade).
   */
  async searchDocuments(gate: RecordGateDeps, q: string) {
    void gate; // the route's files.view key is the gate (the seam's own law)
    const term = q.trim().slice(0, 100);
    return store.searchDocuments(term);
  }

  // -- the timeline (FD-14 — read-only over audit_events) -----------------------

  async timeline(deps: RecordGateDeps, recordType: string, recordId: string) {
    const { definition } = requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    const rows = await store.listTimeline(definition.auditEntityType, recordId, TIMELINE_LIMIT);
    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      at: row.at,
      actorName: row.actorName,
      actorEmail: row.actorEmail,
      viaApiKey: row.viaApiKey,
      viaScimToken: row.viaScimToken,
    }));
  }

  // -- the comments (FD-15) ------------------------------------------------------

  async listComments(deps: RecordGateDeps, recordType: string, recordId: string) {
    requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    return store.listComments(recordType, recordId, COMMENTS_LIMIT);
  }

  async createComment(
    deps: RecordGateDeps,
    recordType: string,
    recordId: string,
    input: { body?: unknown },
  ) {
    const { definition, definitionKey } = requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    const body = typeof input.body === "string" ? input.body.trim() : "";
    if (body.length < 1 || body.length > COMMENT_MAX) {
      throw new RecordPlaneInvalidError(`the comment body must be 1..${COMMENT_MAX} characters`);
    }
    const handles = parseMentionHandles(body);
    const resolved = handles.length > 0 ? await store.resolveMentionHandles(handles) : [];
    const commentId = generateUuidV7();
    const row = await store.insertComment({
      id: commentId,
      authorId: deps.actorId,
      recordType,
      recordId,
      body,
      mentions: resolved.map((user) => user.id),
    });
    await this.deps.audit.record({
      action: "record_comment.created",
      entityType: definition.auditEntityType,
      entityId: recordId,
      actorId: deps.actorId,
      after: { comment_id: commentId, mention_count: resolved.length },
    });
    // FD-16: each resolved mention notifies through the 041 inbox (the
    // realtime channel lands W-220 — the inbox is the current delivery,
    // disclosed; the dedupe key keeps it once per comment).
    const author = row.authorName ?? row.authorEmail ?? deps.actorId;
    const cardPath = definition.cardPath("ar", recordId);
    for (const user of resolved) {
      if (user.id === deps.actorId) {
        continue; // the author's own mention never notifies themselves.
      }
      await this.deps.inbox.record({
        ...mentionNotification(commentId, author, definitionKey, cardPath),
        userId: user.id,
      });
    }
    return row;
  }

  async editComment(
    deps: RecordGateDeps,
    recordType: string,
    recordId: string,
    commentId: string,
    input: { body?: unknown },
  ) {
    const { definition } = requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    if (!UUID_RE.test(commentId)) {
      throw new RecordPlaneInvalidError("commentId must be a UUID");
    }
    const body = typeof input.body === "string" ? input.body.trim() : "";
    if (body.length < 1 || body.length > COMMENT_MAX) {
      throw new RecordPlaneInvalidError(`the comment body must be 1..${COMMENT_MAX} characters`);
    }
    const existing = await store.findComment(commentId);
    if (existing === undefined || existing.deletedAt !== null) {
      throw new RecordPlaneInvalidError("the comment does not exist");
    }
    if (existing.authorId !== deps.actorId && !deps.permissions.has("ux.comments.moderate")) {
      throw new RecordPlaneForbiddenError(
        "editing another author's comment requires ux.comments.moderate",
      );
    }
    const handles = parseMentionHandles(body);
    const resolved = handles.length > 0 ? await store.resolveMentionHandles(handles) : [];
    await store.stampCommentEdit(commentId, body, resolved.map((user) => user.id));
    await this.deps.audit.record({
      action: "record_comment.edited",
      entityType: definition.auditEntityType,
      entityId: recordId,
      actorId: deps.actorId,
      after: { comment_id: commentId, moderated: existing.authorId !== deps.actorId },
    });
    return store.findComment(commentId);
  }

  async deleteComment(
    deps: RecordGateDeps,
    recordType: string,
    recordId: string,
    commentId: string,
  ) {
    const { definition } = requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    if (!UUID_RE.test(commentId)) {
      throw new RecordPlaneInvalidError("commentId must be a UUID");
    }
    const existing = await store.findComment(commentId);
    if (existing === undefined || existing.deletedAt !== null) {
      throw new RecordPlaneInvalidError("the comment does not exist");
    }
    if (existing.authorId !== deps.actorId && !deps.permissions.has("ux.comments.moderate")) {
      throw new RecordPlaneForbiddenError(
        "deleting another author's comment requires ux.comments.moderate",
      );
    }
    await store.stampCommentDelete(commentId);
    await this.deps.audit.record({
      action: "record_comment.deleted",
      entityType: definition.auditEntityType,
      entityId: recordId,
      actorId: deps.actorId,
      after: { comment_id: commentId, moderated: existing.authorId !== deps.actorId },
    });
    return { deleted: true };
  }

  // -- the unified attachments (FD-17) -------------------------------------------

  /** The unified read: the record's file register with the folder + version
   * chain, each row carrying a FRESH signed download URL (the files
   * module's own seam — never a stored URL). */
  async listAttachments(
    deps: RecordGateDeps,
    recordType: string,
    recordId: string,
    issueDownloadUrl: (storageKey: string) => Promise<string>,
  ) {
    const { definition } = requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    if (definition.attachmentOwnerType === undefined) {
      throw new RecordPlaneInvalidError(
        `the ${recordType} record type has no attachment owner plane`,
      );
    }
    const rows = await store.listFileObjects(definition.attachmentOwnerType, recordId);
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        name: row.name,
        contentType: row.contentType,
        sizeBytes: row.sizeBytes,
        folder: row.folder,
        supersedes: row.supersedes,
        createdAt: row.createdAt,
        downloadUrl: await issueDownloadUrl(row.storageKey),
      })),
    );
  }

  /** ux.attachments.manage (the route gate): the folder stamp (the 0222
   * CHECK shape re-validated at the seam — '/'-rooted segments, the
   * DB's own floor never trusted alone). */
  async setAttachmentFolder(
    deps: RecordGateDeps,
    recordType: string,
    recordId: string,
    attachmentId: string,
    folderInput: unknown,
  ) {
    const { definition } = requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    if (!UUID_RE.test(attachmentId)) {
      throw new RecordPlaneInvalidError("attachmentId must be a UUID");
    }
    const folder =
      typeof folderInput === "string" || folderInput === null
        ? (folderInput as string | null)
        : undefined;
    if (folder === undefined) {
      throw new RecordPlaneInvalidError("folder must be a '/'-rooted key or null");
    }
    if (folder !== null && !FOLDER_RE.test(folder)) {
      throw new RecordPlaneInvalidError("folder must be a '/'-rooted key (segments 1..60)");
    }
    await store.setFileObjectFolder(attachmentId, folder);
    await this.deps.audit.record({
      action: "attachment.folder_changed",
      entityType: definition.auditEntityType,
      entityId: recordId,
      actorId: deps.actorId,
      after: { attachment_id: attachmentId, folder },
    });
    return { updated: true };
  }

  /** ux.attachments.manage: the version chain — the NEW row supersedes its
   * predecessor; BOTH rows retained (the audit trail intact, 0222 §2). */
  async supersedeAttachment(
    deps: RecordGateDeps,
    recordType: string,
    recordId: string,
    newAttachmentId: string,
    supersededAttachmentId: string,
  ) {
    const { definition } = requireReadableRecord(deps, recordType);
    requireRecordId(recordId);
    if (!UUID_RE.test(newAttachmentId) || !UUID_RE.test(supersededAttachmentId)) {
      throw new RecordPlaneInvalidError("the attachment ids must be UUIDs");
    }
    if (newAttachmentId === supersededAttachmentId) {
      throw new RecordPlaneInvalidError("an attachment cannot supersede itself");
    }
    await store.setFileObjectSupersedes(newAttachmentId, supersededAttachmentId);
    await this.deps.audit.record({
      action: "attachment.superseded",
      entityType: definition.auditEntityType,
      entityId: recordId,
      actorId: deps.actorId,
      after: { new_attachment_id: newAttachmentId, superseded_attachment_id: supersededAttachmentId },
    });
    return { updated: true };
  }
}
