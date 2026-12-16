"use client";

/**
 * PHASE-064 (W-254 — T-07) THE OCR REVIEW BOARD — the review queue over
 * the staged `ai_suggestions` rows (type `ocr_invoice_draft`, D-05 THE
 * STAGING LAW):
 *
 * 1. THE QUEUE LIST (GET /api/v1/ai/ocr/queue?status=): each row shows
 *    the extracted supplier + invoice no/date/total + the SOURCE chip
 *    (direct upload / inbound email) + the overall-confidence badge.
 * 2. THE SUPPLIER-MATCH PROPOSAL CARD: the deterministic match proposes
 *    (the supplier + the score) — NEVER assigns; no proposal renders
 *    the honest "pick manually" note.
 * 3. THE REVIEW DRAWER with THE FIELD-LEVEL CONFIDENCE HIGHLIGHTING:
 *    each field's confidence < 0.8 → the AMBER chip + the value; ≥ 0.8
 *    → the GREEN chip (the phase doc §2 item 2's own letter: the
 *    low-confidence fields are highlighted for review).
 * 4. THE EDITABLE FIELDS (the user disposes): the supplier picker (the
 *    proposal pre-selected + a manual supplier id override) · the
 *    branch · the invoice no/date/due/currency · the lines editor
 *    (description/qty/unitPrice + the EXPENSE ACCOUNT the extraction
 *    cannot know — required before the accept).
 * 5. THE REVIEW ACTS: accept → POST /ocr/suggestions/:id/confirm → the
 *    AP DRAFT through the EXISTING SupplierInvoiceService under the
 *    confirming user's identity (INV-045's no-auto-write floor — the
 *    created DRAFT's number is shown and posting rides the existing AP
 *    flow, never this board); reject + dismiss with the optional reason
 *    (the review-pair law).
 * 6. THE UPLOAD PATH (POST /ocr/ingest): a photo/PDF read as base64 →
 *    the extraction lands in the queue (every extraction audited +
 *    cost-accounted at the api).
 */
import { useCallback, useMemo, useRef, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Input, Select } from "@erp/ui";

import { getDictionary, type Dictionary, type Locale } from "../i18n/dictionaries";
import type { AccountRow, ApiErrorBody, BranchRow, PartnerRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatMessage, localizedName, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

/** The review-highlighting floor (the phase doc's own letter): fields
 * below 0.8 are amber-highlighted for review; ≥ 0.8 render green. */
export const OCR_CONFIDENCE_THRESHOLD = 0.8;

/** The upload bound (the api's own zod floor). */
const MAX_UPLOAD_BYTES = 11 * 1024 * 1024;

interface OcrExtractionLine {
  readonly description: string;
  readonly descriptionConfidence: number;
  readonly qty: string;
  readonly qtyConfidence: number;
  readonly unitPrice: string;
  readonly unitPriceConfidence: number;
}

export interface OcrExtraction {
  readonly supplierName: string;
  readonly supplierNameConfidence: number;
  readonly supplierTaxId: string | null;
  readonly supplierTaxIdConfidence: number;
  readonly invoiceNo: string;
  readonly invoiceNoConfidence: number;
  readonly invoiceDate: string;
  readonly invoiceDateConfidence: number;
  readonly dueDate: string | null;
  readonly dueDateConfidence: number;
  readonly currencyCode: string;
  readonly currencyCodeConfidence: number;
  readonly lines: readonly OcrExtractionLine[];
  readonly vatTotal: string;
  readonly vatTotalConfidence: number;
  readonly netTotal: string;
  readonly netTotalConfidence: number;
  readonly grossTotal: string;
  readonly grossTotalConfidence: number;
  readonly usageTokens: number;
}

export interface OcrPartnerMatch {
  readonly supplierId: string;
  readonly supplierName: string;
  readonly score: number;
}

/** The staged suggestion (the api's ai_suggestions row verbatim). */
export interface OcrSuggestionRow {
  readonly id: string;
  readonly type: string;
  readonly status: string;
  readonly confidence: string | null;
  readonly source: string;
  readonly created_at: string;
  readonly payload: { extraction: OcrExtraction; partnerMatch: OcrPartnerMatch | null };
}

/** The typed AI error surfaces localized (the W-252 copilot precedent —
 * the typed refusals carry stable codes; the rest falls back to the
 * shared planes). */
export function mapOcrError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "AI_NOT_OPTED_IN":
      return d.aiOcrErrNotOptedIn;
    case "AI_COST_CAP_EXCEEDED":
      return d.aiOcrErrCostCap;
    case "AI_PROVIDER_UNAVAILABLE":
      return d.aiOcrErrProviderUnavailable;
    case "AI_PROVIDER_MISCONFIGURED":
      return d.aiOcrErrProviderMisconfigured;
    case "AI_SUGGESTION_STATE":
      return d.aiOcrErrState;
    case "AI_SUGGESTION_NOT_FOUND":
      return d.aiOcrErrNotFound;
    case "INTERNAL_ERROR":
    case "SERVICE_UNAVAILABLE":
      return d.aiOcrErrGeneric;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** The per-field confidence chip: AMBER below the threshold (the
 * review highlight), GREEN at or above it. */
function ConfidenceChip({
  d,
  confidence,
}: {
  d: Dictionary;
  confidence: number;
}): JSX.Element {
  const low = confidence < OCR_CONFIDENCE_THRESHOLD;
  return (
    <span
      data-testid={`ocr-confidence-${low ? "low" : "high"}`}
      aria-label={formatMessage(d.aiOcrFieldConfidenceLabel, { confidence })}
      className={
        low
          ? "inline-flex w-fit items-center rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs leading-4 text-warning-text"
          : "inline-flex w-fit items-center rounded-sm border border-success-border bg-success-bg px-1.5 py-0.5 text-xs leading-4 text-success-text"
      }
    >
      {d.aiOcrFieldConfidenceLabel} {confidence.toFixed(2)}
    </span>
  );
}

/** One field row: the label + the value + its confidence chip (the
 * amber highlight wraps the whole row when below the floor). */
function FieldReadout({
  d,
  label,
  value,
  confidence,
  mono = false,
}: {
  d: Dictionary;
  label: string;
  value: string;
  confidence: number;
  mono?: boolean;
}): JSX.Element {
  const low = confidence < OCR_CONFIDENCE_THRESHOLD;
  return (
    <div
      className={`flex flex-col gap-1 rounded-md border px-3 py-2 ${
        low ? "border-2 border-dashed border-warning-border bg-warning-bg" : "border-subtle bg-surface"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-gray-500">{label}</span>
        <ConfidenceChip d={d} confidence={confidence} />
      </div>
      <span dir="auto" className={`text-sm text-gray-900 ${mono ? "font-mono tabular-nums" : ""}`}>
        {value === "" ? "—" : value}
      </span>
    </div>
  );
}

/** One editable line of the review drawer. */
interface DraftLineState {
  description: string;
  qty: string;
  unitPrice: string;
  accountId: string;
}

/** The review drawer's editable state (the user disposes over the
 * staged extraction). */
interface ReviewState {
  suggestion: OcrSuggestionRow;
  supplierId: string;
  supplierManualId: string;
  branchId: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string;
  currencyCode: string;
  lines: DraftLineState[];
}

function statusLabel(d: Dictionary, status: string): string {
  switch (status) {
    case "pending":
      return d.aiOcrStatusPending;
    case "accepted":
      return d.aiOcrStatusAccepted;
    case "rejected":
      return d.aiOcrStatusRejected;
    case "dismissed":
      return d.aiOcrStatusDismissed;
    default:
      return status;
  }
}

export function AiOcrBoard({
  locale,
  initialQueue,
  suppliers,
  branches,
  expenseAccounts,
}: {
  locale: Locale;
  initialQueue: readonly OcrSuggestionRow[];
  suppliers: readonly PartnerRow[];
  branches: readonly BranchRow[];
  expenseAccounts: readonly AccountRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [queue, setQueue] = useState<readonly OcrSuggestionRow[]>(initialQueue);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [review, setReview] = useState<ReviewState | null>(null);
  const [busyAct, setBusyAct] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const runRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadQueue = useCallback(
    async (nextStatus: string): Promise<void> => {
      const run = runRef.current + 1;
      runRef.current = run;
      setLoading(true);
      setError(null);
      const search = new URLSearchParams();
      if (nextStatus !== "") {
        search.set("status", nextStatus);
      }
      const query = search.toString();
      const result = await bffFetch<{ rows: OcrSuggestionRow[] }>(
        `ai/ocr/queue${query === "" ? "" : `?${query}`}`,
      );
      if (run !== runRef.current) {
        return; // a newer filter superseded this read
      }
      setLoading(false);
      if (!result.ok) {
        setError(mapOcrError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setQueue(result.data.rows);
    },
    [d],
  );

  function openReview(row: OcrSuggestionRow): void {
    const extraction = row.payload.extraction;
    setReview({
      suggestion: row,
      supplierId: row.payload.partnerMatch?.supplierId ?? "",
      supplierManualId: "",
      branchId: branches[0]?.id ?? "",
      invoiceNo: extraction.invoiceNo,
      invoiceDate: extraction.invoiceDate,
      dueDate: extraction.dueDate ?? "",
      currencyCode: extraction.currencyCode,
      lines: extraction.lines.map((line) => ({
        description: line.description,
        qty: line.qty,
        unitPrice: line.unitPrice,
        accountId: "",
      })),
    });
    setReason("");
    setError(null);
    setNotice(null);
  }

  const supplierOptions = useMemo(
    () =>
      suppliers.map((supplier) => ({
        value: supplier.id,
        label: `${supplier.code} — ${localizedName(supplier.name, supplier.nameAr, locale)}`,
      })),
    [suppliers, locale],
  );

  const accountOptions = useMemo(
    () =>
      expenseAccounts.map((account) => ({
        value: account.id,
        label: `${account.code} — ${localizedName(account.name, account.nameAr, locale)}`,
      })),
    [expenseAccounts, locale],
  );

  /** The effective supplier: the manual id overrides the picker (the
   * user disposes — the proposal pre-fills the picker only). */
  const effectiveSupplierId =
    review === null ? "" : review.supplierManualId.trim() !== "" ? review.supplierManualId.trim() : review.supplierId;

  const missingAccounts =
    review !== null && review.lines.some((line) => line.accountId === "");
  const acceptDisabled =
    review === null ||
    effectiveSupplierId === "" ||
    review.branchId === "" ||
    missingAccounts ||
    busyAct !== null;

  async function accept(): Promise<void> {
    if (review === null || acceptDisabled) {
      return;
    }
    setBusyAct("accept");
    setError(null);
    setNotice(null);
    const result = await bffFetch<{ draftId: string }>(
      `ai/ocr/suggestions/${review.suggestion.id}/confirm`,
      {
        method: "POST",
        body: {
          edits: {
            branchId: review.branchId,
            supplierId: effectiveSupplierId,
            invoiceNo: review.invoiceNo,
            invoiceDate: review.invoiceDate,
            dueDate: review.dueDate === "" ? null : review.dueDate,
            currencyCode: review.currencyCode,
            lines: review.lines.map((line) => ({
              description: line.description,
              qty: line.qty,
              unitPrice: line.unitPrice,
              accountId: line.accountId,
            })),
          },
        },
      },
    );
    setBusyAct(null);
    if (!result.ok) {
      setError(mapOcrError(d, result.error, result.retryAfterSeconds));
      return;
    }
    // The created DRAFT's own provenance: the accept message names the
    // draft the api created through the EXISTING AP service (the
    // supplier's own invoice number — the SIN-… internal number is
    // assigned at POSTING, never at draft creation; posting rides the
    // existing AP flow).
    const draft = await bffFetch<{ invoiceNo: string; status: string }>(
      `purchasing/supplier-invoices/${result.data.draftId}`,
    );
    const draftNo = draft.ok ? draft.data.invoiceNo : review.invoiceNo;
    setNotice(draftNo);
    setReview(null);
    await loadQueue(statusFilter);
  }

  async function reviewAct(kind: "discard" | "reject"): Promise<void> {
    if (review === null || busyAct !== null) {
      return;
    }
    setBusyAct(kind);
    setError(null);
    setNotice(null);
    const result = await bffFetch<unknown>(`ai/ocr/suggestions/${review.suggestion.id}/${kind}`, {
      method: "POST",
      body: reason.trim() === "" ? {} : { reason: reason.trim() },
    });
    setBusyAct(null);
    if (!result.ok) {
      setError(mapOcrError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setNotice(kind === "discard" ? d.aiOcrDismissedNotice : d.aiOcrRejectedNotice);
    setReview(null);
    await loadQueue(statusFilter);
  }

  async function upload(file: File): Promise<void> {
    if (file.type !== "image/png" && file.type !== "image/jpeg" && file.type !== "application/pdf") {
      setError(d.aiOcrUploadWrongType);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(d.aiOcrUploadWrongType);
      return;
    }
    setUploading(true);
    setError(null);
    setNotice(null);
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result ?? "");
        resolve(text.slice(text.indexOf(",") + 1));
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const result = await bffFetch<{ suggestionId: string }>("ai/ocr/ingest", {
      method: "POST",
      body: { mimeType: file.type, dataBase64 },
    });
    setUploading(false);
    if (!result.ok) {
      setError(mapOcrError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setNotice(d.aiOcrUploadDone);
    await loadQueue(statusFilter);
  }

  const extraction = review?.suggestion.payload.extraction ?? null;

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.aiOcrTitle} description={d.aiOcrSubtitle}>
        <div className="mt-2">
          <InfoNotice>{d.aiOcrAuditNote}</InfoNotice>
        </div>
      </Card>

      <Card title={d.aiOcrUploadTitle} description={d.aiOcrUploadHint}>
        <input
          ref={fileInputRef}
          data-testid="ocr-upload-input"
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file !== undefined) {
              void upload(file);
            }
          }}
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? d.aiOcrUploadBusy : d.aiOcrUploadAction}
          </Button>
        </div>
      </Card>

      <Card
        title={d.aiOcrTitle}
        actions={
          <div className="flex items-center gap-2">
            <div className="w-48">
              <Select
                label={d.aiOcrStatusFilterLabel}
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  void loadQueue(value);
                }}
                options={[
                  { value: "", label: d.aiOcrStatusAll },
                  { value: "pending", label: d.aiOcrStatusPending },
                  { value: "accepted", label: d.aiOcrStatusAccepted },
                  { value: "rejected", label: d.aiOcrStatusRejected },
                  { value: "dismissed", label: d.aiOcrStatusDismissed },
                ]}
              />
            </div>
          </div>
        }
      >
        {loading ? (
          <p className="text-sm text-gray-600">{d.aiOcrLoadingQueue}</p>
        ) : queue.length === 0 ? (
          <p data-testid="ocr-queue-empty" className="text-sm text-gray-500">
            {d.aiOcrEmpty}
          </p>
        ) : (
          <div role="status" aria-live="polite" className="flex flex-col gap-3">
            {queue.map((row) => (
              <div
                key={row.id}
                data-testid="ocr-queue-row"
                className="rounded-md border border-subtle bg-surface px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">{statusLabel(d, row.status)}</Badge>
                  <Badge>{row.source === "email_intake" ? d.aiOcrSourceEmailIntake : d.aiOcrSourceInline}</Badge>
                  <span className="text-xs text-gray-500" dir="ltr">
                    {row.created_at.slice(0, 10)}
                  </span>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  <FieldReadout
                    d={d}
                    label={d.aiOcrRowSupplierLabel}
                    value={row.payload.extraction.supplierName}
                    confidence={row.payload.extraction.supplierNameConfidence}
                  />
                  <FieldReadout
                    d={d}
                    label={d.aiOcrRowInvoiceNoLabel}
                    value={row.payload.extraction.invoiceNo}
                    confidence={row.payload.extraction.invoiceNoConfidence}
                    mono
                  />
                  <FieldReadout
                    d={d}
                    label={d.aiOcrRowDateLabel}
                    value={row.payload.extraction.invoiceDate}
                    confidence={row.payload.extraction.invoiceDateConfidence}
                    mono
                  />
                  <FieldReadout
                    d={d}
                    label={d.aiOcrRowAmountLabel}
                    value={row.payload.extraction.grossTotal}
                    confidence={row.payload.extraction.grossTotalConfidence}
                    mono
                  />
                  <FieldReadout
                    d={d}
                    label={d.aiOcrRowConfidenceLabel}
                    value={row.confidence ?? "—"}
                    confidence={Number.parseFloat(row.confidence ?? "0")}
                    mono
                  />
                </div>
                {row.payload.partnerMatch !== null ? (
                  <p className="mt-2 text-xs text-gray-600">
                    {d.aiOcrProposalTitle}
                    {" · "}
                    <span className="font-medium">{row.payload.partnerMatch.supplierName}</span>
                    {" · "}
                    {d.aiOcrProposalScoreLabel} {row.payload.partnerMatch.score.toFixed(2)}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-gray-500">{d.aiOcrProposalNone}</p>
                )}
                {row.status === "pending" ? (
                  <div className="mt-2">
                    <Button size="sm" onClick={() => openReview(row)}>
                      {d.aiOcrReviewAction}
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
        {notice !== null ? (
          <div className="mt-3">
            <SuccessNotice>
              <span className="font-semibold">{d.aiOcrDraftCreatedTitle}</span>
              {" — "}
              <span dir="ltr" className="font-mono">
                {notice}
              </span>
              <span className="block text-xs text-gray-600">{d.aiOcrDraftCreatedNote}</span>
            </SuccessNotice>
          </div>
        ) : null}
        {error !== null ? (
          <div className="mt-3" role="alert">
            <p className="text-sm font-semibold text-gray-900">{d.aiOcrErrorTitle}</p>
            <div className="mt-1">
              <ErrorNotice>{error}</ErrorNotice>
            </div>
          </div>
        ) : null}
      </Card>

      {review !== null && extraction !== null ? (
        <Card title={d.aiOcrDrawerTitle}>
          <p className="text-xs text-gray-500">{d.aiOcrFieldLowConfidenceNote}</p>

          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <FieldReadout
              d={d}
              label={d.aiOcrSupplierLabel}
              value={extraction.supplierName}
              confidence={extraction.supplierNameConfidence}
            />
            <FieldReadout
              d={d}
              label={d.aiOcrRowInvoiceNoLabel}
              value={review.invoiceNo}
              confidence={extraction.invoiceNoConfidence}
              mono
            />
            <FieldReadout
              d={d}
              label={d.aiOcrRowDateLabel}
              value={review.invoiceDate}
              confidence={extraction.invoiceDateConfidence}
              mono
            />
            <FieldReadout
              d={d}
              label={d.aiOcrDueDateLabel}
              value={review.dueDate}
              confidence={extraction.dueDateConfidence}
              mono
            />
            <FieldReadout
              d={d}
              label={d.aiOcrCurrencyLabel}
              value={review.currencyCode}
              confidence={extraction.currencyCodeConfidence}
              mono
            />
            <FieldReadout
              d={d}
              label={d.aiOcrGrossTotalLabel}
              value={extraction.grossTotal}
              confidence={extraction.grossTotalConfidence}
              mono
            />
          </div>

          <div className="mt-3 rounded-md border border-subtle bg-surface-card px-3 py-2">
            <p className="text-xs text-gray-500">{d.aiOcrTotalsTitle}</p>
            <p className="mt-1 text-sm text-gray-900" dir="ltr">
              {d.aiOcrNetTotalLabel} {extraction.netTotal} · {d.aiOcrVatTotalLabel} {extraction.vatTotal} ·{" "}
              {d.aiOcrGrossTotalLabel} {extraction.grossTotal}
            </p>
            {review.suggestion.payload.partnerMatch !== null ? (
              <p className="mt-1 text-xs text-primary-800">
                {d.aiOcrProposalTitle}
                {" · "}
                {review.suggestion.payload.partnerMatch.supplierName}
                {" · "}
                {d.aiOcrProposalScoreLabel} {review.suggestion.payload.partnerMatch.score.toFixed(2)}
              </p>
            ) : (
              <p className="mt-1 text-xs text-gray-500">{d.aiOcrProposalNone}</p>
            )}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label={d.aiOcrSupplierLabel}
              value={review.supplierId}
              onValueChange={(value) => setReview({ ...review, supplierId: value })}
              options={supplierOptions}
              required
            />
            <Input
              label={d.aiOcrSupplierManualLabel}
              value={review.supplierManualId}
              onValueChange={(value) => setReview({ ...review, supplierManualId: value })}
              hint={d.aiOcrSupplierManualHint}
              placeholder="00000000-0000-0000-0000-000000000000"
            />
            <Select
              label={d.aiOcrBranchLabel}
              value={review.branchId}
              onValueChange={(value) => setReview({ ...review, branchId: value })}
              options={branches.map((branch) => ({
                value: branch.id,
                label: localizedName(branch.name, branch.nameAr, locale),
              }))}
              required
            />
            <Input
              label={d.aiOcrCurrencyLabel}
              value={review.currencyCode}
              onValueChange={(value) => setReview({ ...review, currencyCode: value })}
              required
            />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Input
              label={d.aiOcrInvoiceNoLabel}
              value={review.invoiceNo}
              onValueChange={(value) => setReview({ ...review, invoiceNo: value })}
              required
            />
            <Input
              label={d.aiOcrInvoiceDateLabel}
              value={review.invoiceDate}
              onValueChange={(value) => setReview({ ...review, invoiceDate: value })}
              required
            />
            <Input
              label={d.aiOcrDueDateLabel}
              value={review.dueDate}
              onValueChange={(value) => setReview({ ...review, dueDate: value })}
            />
          </div>

          <div className="mt-4">
            <p className="text-sm font-medium text-gray-700">{d.aiOcrLinesTitle}</p>
            <div className="mt-2 flex flex-col gap-3">
              {review.lines.map((line, index) => (
                <div
                  key={`${review.suggestion.id}-line-${index}`}
                  data-testid={`ocr-line-${index}`}
                  className="grid gap-2 rounded-md border border-subtle bg-surface px-3 py-2 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-gray-500">{d.aiOcrLineDescriptionLabel}</span>
                    <ConfidenceChip
                      d={d}
                      confidence={extraction.lines[index]?.descriptionConfidence ?? 0}
                    />
                    <Input
                      value={line.description}
                      onValueChange={(value) => {
                        const next = [...review.lines];
                        next[index] = { ...line, description: value };
                        setReview({ ...review, lines: next });
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-gray-500">{d.aiOcrLineQtyLabel}</span>
                    <ConfidenceChip
                      d={d}
                      confidence={extraction.lines[index]?.qtyConfidence ?? 0}
                    />
                    <Input
                      value={line.qty}
                      onValueChange={(value) => {
                        const next = [...review.lines];
                        next[index] = { ...line, qty: value };
                        setReview({ ...review, lines: next });
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-gray-500">{d.aiOcrLineUnitPriceLabel}</span>
                    <ConfidenceChip
                      d={d}
                      confidence={extraction.lines[index]?.unitPriceConfidence ?? 0}
                    />
                    <Input
                      value={line.unitPrice}
                      onValueChange={(value) => {
                        const next = [...review.lines];
                        next[index] = { ...line, unitPrice: value };
                        setReview({ ...review, lines: next });
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1 lg:col-span-2">
                    <span className="text-xs text-gray-500">{d.aiOcrLineAccountLabel}</span>
                    <Select
                      value={line.accountId}
                      onValueChange={(value) => {
                        const next = [...review.lines];
                        next[index] = { ...line, accountId: value };
                        setReview({ ...review, lines: next });
                      }}
                      options={accountOptions}
                      error={line.accountId === "" ? d.aiOcrLineAccountRequired : undefined}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                data-testid="ocr-accept-button"
                disabled={acceptDisabled}
                onClick={() => void accept()}
              >
                {busyAct === "accept" ? d.aiOcrAcceptBusy : d.aiOcrAcceptAction}
              </Button>
              <Button
                data-testid="ocr-reject-button"
                variant="secondary"
                size="sm"
                disabled={busyAct !== null}
                onClick={() => void reviewAct("reject")}
              >
                {d.aiOcrRejectAction}
              </Button>
              <Button
                data-testid="ocr-dismiss-button"
                variant="secondary"
                size="sm"
                disabled={busyAct !== null}
                onClick={() => void reviewAct("discard")}
              >
                {d.aiOcrDismissAction}
              </Button>
            </div>
            <div className="max-w-md">
              <Input
                label={d.aiOcrReasonLabel}
                value={reason}
                onValueChange={setReason}
                placeholder={d.aiOcrReasonLabel}
              />
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
