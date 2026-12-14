"use client";

/**
 * PHASE-062 (W-216 — T-08, D-08): THE RECORD PLANE — the per-record
 * collaboration surface the entity cards carry on their record tab:
 * the TIMELINE (FD-14 — the @erp/ui TimelinePanel over the delivered
 * audit_events register, read-only) · the COMMENTS (FD-15/FD-16 — the
 * thread + the composer; @handle mentions notify through the 041 inbox;
 * the author edits/deletes their own, moderation rides the service
 * floor) · the UNIFIED ATTACHMENTS (FD-17 — the folder keys + the
 * version chain over the file register; the manage acts ride
 * ux.attachments.manage, the panel renders honestly without it).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Input, TimelinePanel, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  RecordCommentRow,
  RecordTimelineEntry,
  UnifiedAttachmentRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function RecordPlane({
  locale,
  recordType,
  recordId,
  canComment,
  canManageAttachments,
  currentUserId,
}: {
  locale: Locale;
  recordType: "partner" | "item" | "sales_invoice";
  recordId: string;
  /** ux.comments.create — the composer's own gate. */
  canComment: boolean;
  /** ux.attachments.manage — the folder/version acts' gate. */
  canManageAttachments: boolean;
  /** The session's userId — the author-or-moderate floor's client half. */
  currentUserId: string;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const base = `ux/records/${recordType}/${recordId}`;

  const [timeline, setTimeline] = useState<readonly RecordTimelineEntry[] | null>(null);
  const [comments, setComments] = useState<readonly RecordCommentRow[] | null>(null);
  const [attachments, setAttachments] = useState<readonly UnifiedAttachmentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // The attachments read declines honestly on record types without an
  // owner plane (the sales_invoice card carries timeline + comments only).
  const attachmentsAvailable = recordType !== "sales_invoice";

  const reload = useCallback(async () => {
    setError(null);
    const reads: Array<Promise<void>> = [
      bffFetch<readonly RecordTimelineEntry[]>(`${base}/timeline`).then((result) => {
        if (result.ok) {
          setTimeline(result.data);
        }
      }),
      bffFetch<readonly RecordCommentRow[]>(`${base}/comments`).then((result) => {
        if (result.ok) {
          setComments(result.data);
        }
      }),
    ];
    if (attachmentsAvailable) {
      reads.push(
        bffFetch<readonly UnifiedAttachmentRow[]>(`${base}/attachments`).then((result) => {
          if (result.ok) {
            setAttachments(result.data);
          }
        }),
      );
    }
    const results = await Promise.allSettled(reads);
    if (results.some((result) => result.status === "rejected")) {
      setError(d.errorsGeneric);
    }
  }, [base, attachmentsAvailable, d.errorsGeneric]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function postComment(): Promise<void> {
    const body = draft.trim();
    if (body === "" || sending) {
      return;
    }
    setSending(true);
    const result = await bffFetch<RecordCommentRow>(`${base}/comments`, {
      method: "POST",
      body: { body },
    });
    setSending(false);
    if (result.ok) {
      setDraft("");
      toast({ tone: "success", title: d.recordNoticeCommentPosted });
      await reload();
    } else {
      setError(d.recordCommentFailed);
    }
  }

  async function deleteComment(commentId: string): Promise<void> {
    const result = await bffFetch(`${base}/comments/${commentId}`, { method: "DELETE" });
    if (result.ok) {
      toast({ tone: "success", title: d.recordNoticeCommentDeleted });
      await reload();
    }
  }

  async function setFolder(attachmentId: string, folder: string | null): Promise<void> {
    const result = await bffFetch(`${base}/attachments/${attachmentId}/folder`, {
      method: "PUT",
      body: { folder },
    });
    if (result.ok) {
      toast({ tone: "success", title: d.recordNoticeFolderSaved });
      await reload();
    }
  }

  async function supersede(newId: string, supersededId: string): Promise<void> {
    const result = await bffFetch(`${base}/attachments/${newId}/supersede`, {
      method: "PUT",
      body: { supersededAttachmentId: supersededId },
    });
    if (result.ok) {
      toast({ tone: "success", title: d.recordNoticeVersionSaved });
      await reload();
    }
  }

  const timelineItems = (timeline ?? []).map((entry) => ({
    date: entry.at.slice(0, 10),
    kind: entry.action,
    title: entry.actorName ?? entry.actorEmail ?? "—",
    subtitle: entry.viaApiKey
      ? d.recordViaApiKey
      : entry.viaScimToken
        ? d.recordViaScimToken
        : undefined,
  }));

  return (
    <div className="flex flex-col gap-6">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}

      <Card title={d.recordTimelineTitle} ariaLabel={d.recordTimelineTitle}>
        <TimelinePanel locale={locale} items={timelineItems} emptyText={d.recordTimelineEmpty} />
      </Card>

      <Card title={d.recordCommentsTitle} ariaLabel={d.recordCommentsTitle}>
        {comments === null ? (
          <p className="text-sm text-gray-600">{d.loading}</p>
        ) : comments.length === 0 ? (
          <p className="text-sm text-gray-600">{d.recordCommentsEmpty}</p>
        ) : (
          <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto pe-1">
            {comments.map((comment) => (
              <li
                key={comment.id}
                className="flex flex-col gap-1 rounded-sm border border-subtle bg-surface-card px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-gray-900">
                    {comment.authorName ?? comment.authorEmail ?? "—"}
                  </span>
                  <span dir="ltr" className="font-mono text-xs text-gray-600">
                    {comment.createdAt.slice(0, 16).replace("T", " ")}
                  </span>
                  {comment.editedAt !== null && (
                    <span className="text-xs text-gray-600">{d.recordCommentEdited}</span>
                  )}
                </div>
                {comment.deletedAt !== null ? (
                  <p className="text-sm italic text-gray-400">{d.recordCommentDeleted}</p>
                ) : (
                  <p className="whitespace-pre-wrap text-sm leading-5 text-gray-900">
                    {comment.body}
                  </p>
                )}
                {comment.deletedAt === null && comment.authorId === currentUserId && (
                  <div className="flex items-center justify-end">
                    <Button variant="ghost" size="sm" onClick={() => void deleteComment(comment.id)}>
                      {d.recordCommentDelete}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {canComment && (
          <div className="mt-3 flex flex-col gap-2">
            <label className="sr-only" htmlFor="record-comment-composer">
              {d.recordCommentsTitle}
            </label>
            <textarea
              id="record-comment-composer"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={d.recordCommentPlaceholder}
              rows={3}
              maxLength={5000}
              className="w-full rounded-sm border border-subtle bg-surface-card px-3 py-2 text-sm text-gray-900"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-600">{d.recordCommentMentionHint}</span>
              <Button size="sm" loading={sending} onClick={() => void postComment()}>
                {d.recordCommentSend}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {attachmentsAvailable &&
        (attachments === null ? (
          <p className="text-sm text-gray-600">{d.loading}</p>
        ) : (
          <Card title={d.recordAttachmentsTitle} ariaLabel={d.recordAttachmentsTitle}>
            {attachments.length === 0 ? (
              <p className="text-sm text-gray-600">{d.recordAttachmentsEmpty}</p>
            ) : (
              <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto pe-1">
                {attachments.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-col gap-1.5 rounded-sm border border-subtle bg-surface-card px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={row.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-medium text-primary-800 underline-offset-2 hover:underline"
                      >
                        {row.name}
                      </a>
                      <Badge mono>{row.contentType}</Badge>
                      {row.folder !== null && <Badge mono>{row.folder}</Badge>}
                    </div>
                    {row.supersedes !== null && (
                      <span className="text-xs text-gray-600">
                        {d.recordAttachmentSupersedes}:{" "}
                        <span className="font-mono">{row.supersedes.slice(0, 8)}</span>
                      </span>
                    )}
                    {canManageAttachments && (
                      <FolderControls
                        locale={locale}
                        row={row}
                        others={attachments.filter((other) => other.id !== row.id)}
                        onSetFolder={setFolder}
                        onSupersede={supersede}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
    </div>
  );
}

/** The folder + version-chain controls (ux.attachments.manage only). */
function FolderControls({
  locale,
  row,
  others,
  onSetFolder,
  onSupersede,
}: {
  locale: Locale;
  row: UnifiedAttachmentRow;
  others: readonly UnifiedAttachmentRow[];
  onSetFolder: (attachmentId: string, folder: string | null) => Promise<void>;
  onSupersede: (newId: string, supersededId: string) => Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [folder, setFolderValue] = useState(row.folder ?? "");
  const [supersedes, setSupersedes] = useState("");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-600" htmlFor={`folder-${row.id}`}>
          {d.recordAttachmentFolder}
        </label>
        <Input
          id={`folder-${row.id}`}
          value={folder}
          onValueChange={(value) => setFolderValue(value)}
          placeholder="/contracts/2026"
        />
      </div>
      <Button size="sm" onClick={() => void onSetFolder(row.id, folder === "" ? null : folder)}>
        {d.recordAttachmentSetFolder}
      </Button>
      {others.length > 0 && (
        <>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-600" htmlFor={`supersede-${row.id}`}>
              {d.recordAttachmentSupersedes}
            </label>
            <select
              id={`supersede-${row.id}`}
              value={supersedes}
              onChange={(event) => setSupersedes(event.target.value)}
              className="h-9 rounded-sm border border-subtle bg-surface-card px-2 text-sm text-gray-900"
            >
              <option value="">—</option>
              {others.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.name}
                </option>
              ))}
            </select>
          </div>
          <Button
            size="sm"
            disabled={supersedes === ""}
            onClick={() => void onSupersede(row.id, supersedes)}
          >
            {d.recordAttachmentLinkVersion}
          </Button>
        </>
      )}
    </div>
  );
}
