"use client";

/**
 * PHASE-064 (W-263 — T-15) THE AI SUGGESTIONS REVIEW BOARD — the family's
 * SHARED review plane over the staged `ai_suggestions` rows (D-05 THE
 * STAGING LAW): EVERY staged type reads through the one queue
 * (GET /api/v1/ai/suggestions?type=&status= — gl_account · bank_match ·
 * reorder_recommendation · ocr_invoice_draft), and the review act rides
 * the one shared resolve (POST /ai/suggestions/:id/resolve
 * {status: accepted|rejected|dismissed, note?}) under the REVIEWING
 * user's identity — the review-pair law (only pending rows transition;
 * the recorded row IS the deterministic loop's learning signal, D-06).
 *
 * THE DISCIPLINE NOTES:
 * - THE HONEST RENDER: every figure renders verbatim from the api (the
 *   confidence is the canonical decimal string — zero client-side float
 *   math, ADR-0009); the payload renders its KEY FIELDS generically (the
 *   gl_account proposal's account + the ranking arm + the target) with
 *   the full JSON summary collapsible in a <details> — never a guessed
 *   typed render for a family this board does not own.
 * - THE SURFACE LAW: the OCR drafts keep their OWN board (the
 *   field-confidence review drawer, W-254); the reorder recommendations
 *   keep the MRP adjacency (W-258); THIS board is the cross-family
 *   register — the one review plane every staged type shares.
 * - THE TYPED ERROR SURFACES: the shared resolve's typed refusals
 *   (state/not-found) surface localized — a concurrent reviewer's act
 *   never renders as a raw code, and the queue refreshes honestly.
 */
import { useCallback, useRef, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Select, Textarea } from "@erp/ui";

import { getDictionary, type Dictionary, type Locale } from "../i18n/dictionaries";
import type { AiSuggestionQueueRow, ApiErrorBody } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";

/** The staged types the family's closed 0233 CHECK owns (the type
 * filter's own vocabulary — the api re-validates either way). */
const SUGGESTION_TYPES = ["gl_account", "bank_match", "reorder_recommendation", "ocr_invoice_draft"] as const;

/** The review states the 0233 CHECK owns (the resolve's own closed set). */
const SUGGESTION_STATUSES = ["pending", "accepted", "rejected", "dismissed"] as const;

/** The typed AI error surfaces localized (the W-252/W-254 precedent —
 * the family's shared typed refusals carry stable codes; the rest falls
 * back to the shared planes). */
export function mapSuggestionsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "AI_SUGGESTION_STATE":
      return d.aiSuggestionsErrState;
    case "AI_SUGGESTION_NOT_FOUND":
      return d.aiSuggestionsErrNotFound;
    case "NETWORK_ERROR":
      return d.aiSuggestionsErrNetwork;
    case "VALIDATION_ERROR":
      return d.aiSuggestionsErrValidation;
    case "INTERNAL_ERROR":
    case "SERVICE_UNAVAILABLE":
      return d.aiSuggestionsErrGeneric;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

function statusLabel(d: Dictionary, status: string): string {
  switch (status) {
    case "pending":
      return d.aiSuggestionsStatusPending;
    case "accepted":
      return d.aiSuggestionsStatusAccepted;
    case "rejected":
      return d.aiSuggestionsStatusRejected;
    case "dismissed":
      return d.aiSuggestionsStatusDismissed;
    default:
      return status;
  }
}

function typeLabel(d: Dictionary, type: string): string {
  switch (type) {
    case "gl_account":
      return d.aiSuggestionsTypeGlAccount;
    case "bank_match":
      return d.aiSuggestionsTypeBankMatch;
    case "reorder_recommendation":
      return d.aiSuggestionsTypeReorder;
    case "ocr_invoice_draft":
      return d.aiSuggestionsTypeOcr;
    default:
      return type;
  }
}

/** The gl_account payload's own labeled key fields (the W-256 staged
 * shape): the proposal's account + the ranking arm + the target it
 * answers — rendered only when the shape is complete, never guessed. */
function glAccountFields(
  payload: Record<string, unknown>,
): { account: string; arm: string; target: string } | null {
  const proposal = payload.proposal as { accountId?: unknown } | undefined;
  const arm = payload.arm;
  const target = payload.target;
  if (
    proposal === undefined ||
    typeof proposal !== "object" ||
    typeof proposal.accountId !== "string" ||
    proposal.accountId === "" ||
    typeof arm !== "string"
  ) {
    return null;
  }
  const targetText =
    typeof target === "string"
      ? target
      : JSON.stringify(target ?? {}) === "{}"
        ? ""
        : JSON.stringify(target ?? {});
  return { account: proposal.accountId, arm, target: targetText };
}

/** The payload's own compact render: the key fields generically + the
 * honest full JSON summary — a collapsible <details> (the task's own
 * letter: keep it honest and simple; never a fabricated typed render). */
function PayloadDetails({ d, payload }: { d: Dictionary; payload: Record<string, unknown> }): JSX.Element {
  const gl = glAccountFields(payload);
  return (
    <details
      data-testid="suggestions-payload"
      className="mt-2 rounded-md border border-subtle bg-surface px-3 py-2"
    >
      <summary className="cursor-pointer text-xs text-gray-600">{d.aiSuggestionsPayloadTitle}</summary>
      {gl !== null ? (
        <div className="mt-2 flex flex-col gap-1 text-xs text-gray-700">
          <p>
            <span className="text-gray-500">{d.aiSuggestionsPayloadProposalLabel}:{" "}</span>
            <span dir="ltr" className="font-mono">{gl.account}</span>
          </p>
          <p>
            <span className="text-gray-500">{d.aiSuggestionsPayloadArmLabel}:{" "}</span>
            <span dir="ltr" className="font-mono">{gl.arm}</span>
          </p>
          {gl.target !== "" ? (
            <p>
              <span className="text-gray-500">{d.aiSuggestionsPayloadTargetLabel}:{" "}</span>
              <span dir="ltr" className="font-mono">{gl.target}</span>
            </p>
          ) : null}
        </div>
      ) : null}
      <p className="mt-2 text-xs text-gray-500">{d.aiSuggestionsPayloadRawTitle}</p>
      <pre
        dir="ltr"
        className="mt-1 max-h-48 overflow-auto rounded-md bg-surface-sunken p-2 text-xs leading-4 text-gray-700"
      >
        {JSON.stringify(payload, null, 2)}
      </pre>
    </details>
  );
}

export function AiSuggestionsBoard({
  locale,
  initialQueue,
}: {
  locale: Locale;
  initialQueue: readonly AiSuggestionQueueRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [queue, setQueue] = useState<readonly AiSuggestionQueueRow[]>(initialQueue);
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busyAct, setBusyAct] = useState<string | null>(null);
  const runRef = useRef(0);

  const loadQueue = useCallback(
    async (nextStatus: string, nextType: string): Promise<void> => {
      const run = runRef.current + 1;
      runRef.current = run;
      setLoading(true);
      setError(null);
      const search = new URLSearchParams();
      if (nextStatus !== "") {
        search.set("status", nextStatus);
      }
      if (nextType !== "") {
        search.set("type", nextType);
      }
      const query = search.toString();
      const result = await bffFetch<{ rows: AiSuggestionQueueRow[] }>(
        `ai/suggestions${query === "" ? "" : `?${query}`}`,
      );
      if (run !== runRef.current) {
        return; // a newer filter superseded this read
      }
      setLoading(false);
      if (!result.ok) {
        setError(mapSuggestionsError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setQueue(result.data.rows);
    },
    [d],
  );

  /** THE SHARED RESOLVE ACT — the review-pair law: only pending rows
   * transition; the note rides the POST when written; the recorded row
   * IS the loop's learning signal. */
  async function resolve(rowId: string, status: "accepted" | "rejected" | "dismissed"): Promise<void> {
    if (busyAct !== null) {
      return;
    }
    setBusyAct(`${rowId}:${status}`);
    setError(null);
    setNotice(null);
    const trimmedNote = note.trim();
    const result = await bffFetch<AiSuggestionQueueRow>(`ai/suggestions/${rowId}/resolve`, {
      method: "POST",
      body: trimmedNote === "" ? { status } : { status, note: trimmedNote },
    });
    setBusyAct(null);
    if (!result.ok) {
      setError(mapSuggestionsError(d, result.error, result.retryAfterSeconds));
      // The concurrent-review refusal (state) refreshes the queue —
      // another reviewer's act already transitioned the row.
      if (result.error.code === "AI_SUGGESTION_STATE" || result.error.code === "AI_SUGGESTION_NOT_FOUND") {
        await loadQueue(statusFilter, typeFilter);
      }
      return;
    }
    setNotice(d.aiSuggestionsResolvedToast);
    setReviewId(null);
    setNote("");
    await loadQueue(statusFilter, typeFilter);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.aiSuggestionsTitle} description={d.aiSuggestionsSubtitle}>
        <p className="text-sm text-gray-600">{d.aiSuggestionsHint}</p>
      </Card>

      <Card
        title={d.aiSuggestionsTitle}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-44">
              <Select
                label={d.aiSuggestionsStatusFilterLabel}
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  void loadQueue(value, typeFilter);
                }}
                options={[
                  { value: "", label: d.aiSuggestionsStatusAll },
                  ...SUGGESTION_STATUSES.map((status) => ({
                    value: status,
                    label: statusLabel(d, status),
                  })),
                ]}
              />
            </div>
            <div className="w-52">
              <Select
                label={d.aiSuggestionsTypeFilterLabel}
                value={typeFilter}
                onValueChange={(value) => {
                  setTypeFilter(value);
                  void loadQueue(statusFilter, value);
                }}
                options={[
                  { value: "", label: d.aiSuggestionsTypeAll },
                  ...SUGGESTION_TYPES.map((type) => ({
                    value: type,
                    label: typeLabel(d, type),
                  })),
                ]}
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => void loadQueue(statusFilter, typeFilter)}
            >
              {d.aiSuggestionsRefreshAction}
            </Button>
          </div>
        }
      >
        {loading ? (
          <p data-testid="suggestions-loading" className="text-sm text-gray-600">
            {d.aiSuggestionsLoading}
          </p>
        ) : queue.length === 0 ? (
          <p data-testid="suggestions-empty" className="text-sm text-gray-500">
            {d.aiSuggestionsEmpty}
          </p>
        ) : (
          <div role="status" aria-live="polite" className="flex max-h-96 flex-col gap-3 overflow-y-auto">
            {queue.map((row) => (
              <div
                key={row.id}
                data-testid="suggestions-queue-row"
                className="rounded-md border border-subtle bg-surface px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">{statusLabel(d, row.status)}</Badge>
                  <Badge>{typeLabel(d, row.type)}</Badge>
                  <span className="text-xs text-gray-500" dir="ltr">
                    {row.created_at.slice(0, 10)}
                  </span>
                  <span className="ms-auto text-xs text-gray-500">
                    {d.aiSuggestionsRowConfidenceLabel}:{" "}
                    <span dir="ltr" className="font-mono tabular-nums">
                      {row.confidence ?? "—"}
                    </span>
                  </span>
                </div>
                <PayloadDetails d={d} payload={row.payload} />
                {row.status === "pending" ? (
                  reviewId === row.id ? (
                    <div data-testid={`suggestions-review-${row.id}`} className="mt-2 flex flex-col gap-2">
                      <Textarea
                        id={`suggestions-note-${row.id}`}
                        label={d.aiSuggestionsNoteLabel}
                        rows={2}
                        maxLength={500}
                        value={note}
                        onValueChange={setNote}
                        disabled={busyAct !== null}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          disabled={busyAct !== null}
                          onClick={() => void resolve(row.id, "accepted")}
                        >
                          {d.aiSuggestionsAcceptAction}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busyAct !== null}
                          onClick={() => void resolve(row.id, "rejected")}
                        >
                          {d.aiSuggestionsRejectAction}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busyAct !== null}
                          onClick={() => void resolve(row.id, "dismissed")}
                        >
                          {d.aiSuggestionsDismissAction}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2">
                      <Button size="sm" onClick={() => {
                        setReviewId(row.id);
                        setNote("");
                        setError(null);
                        setNotice(null);
                      }}>
                        {d.aiSuggestionsReviewAction}
                      </Button>
                    </div>
                  )
                ) : null}
              </div>
            ))}
          </div>
        )}
        {notice !== null ? (
          <div className="mt-3">
            <SuccessNotice>{notice}</SuccessNotice>
          </div>
        ) : null}
        {error !== null ? (
          <div className="mt-3" role="alert">
            <p className="text-sm font-semibold text-gray-900">{d.aiSuggestionsErrorTitle}</p>
            <div className="mt-1">
              <ErrorNotice>{error}</ErrorNotice>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
