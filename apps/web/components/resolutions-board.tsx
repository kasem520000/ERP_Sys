"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the board-resolutions
 * board (the DATA-SLOT law: the BR-YYYY-NNNNNN resolution numbers, the
 * meeting/effective dates, the bilingual resolution text AS RECORDED —
 * the identifiers render mono dir=ltr, never translated).
 *
 * THE APPEND-ONLY AMENDMENT LAW (D-18/L1-17): an amendment ADDS its
 * {at, by, text} entry — never a rewrite; the history viewer renders the
 * COMPLETE ledger; the amend dialog makes the additive nature visible.
 *
 * THE LADDER: DRAFT → ADOPTED | RESIDED (the rescission terminal); the
 * effective date ≥ the meeting date — the API's own floor.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  Select,
  Textarea,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { BoardResolutionRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function ResolutionsBoard({
  locale,
  initialResolutions,
  resolutionsError,
  canManage,
}: {
  locale: Locale;
  initialResolutions: readonly BoardResolutionRowView[];
  resolutionsError: string | null;
  /** governance.resolutions — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [resolutions, setResolutions] =
    useState<readonly BoardResolutionRowView[]>(initialResolutions);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(resolutionsError);

  // The status filter.
  const [statusFilter, setStatusFilter] = useState("ALL");

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [meetingDate, setMeetingDate] = useState("");
  const [title, setTitle] = useState("");
  const [resolutionText, setResolutionText] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [notes, setNotes] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The amend dialog (THE APPEND-ONLY ACT).
  const [amendRow, setAmendRow] = useState<BoardResolutionRowView | null>(null);
  const [amendText, setAmendText] = useState("");
  const [amendBusy, setAmendBusy] = useState(false);
  const [amendError, setAmendError] = useState<string | null>(null);

  // The history viewer (the complete append-only ledger).
  const [historyRow, setHistoryRow] = useState<BoardResolutionRowView | null>(null);

  // The text viewer (the bilingual text AS RECORDED).
  const [textRow, setTextRow] = useState<BoardResolutionRowView | null>(null);

  // The status ladder act.
  const [actRow, setActRow] = useState<BoardResolutionRowView | null>(null);
  const [actStatus, setActStatus] = useState<string>("");
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const suffix = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
    const result = await bffFetch<readonly BoardResolutionRowView[]>(
      `governance/resolutions${suffix}`,
    );
    if (result.ok) {
      setResolutions(result.data);
      setNotice(null);
    } else {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function confirmCreate(): Promise<void> {
    if (
      meetingDate.trim().length < 10 ||
      title.trim().length < 1 ||
      resolutionText.trim().length < 1 ||
      effectiveDate.trim().length < 10
    ) {
      setCreateError(d.errorsValidation);
      return;
    }
    if (effectiveDate.trim() < meetingDate.trim()) {
      setCreateError(d.boardResErrEffectiveBeforeMeeting);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<BoardResolutionRowView>("governance/resolutions", {
      method: "POST",
      body: {
        meetingDate: meetingDate.trim(),
        title: title.trim(),
        resolutionText: resolutionText.trim(),
        effectiveDate: effectiveDate.trim(),
        ...(notes.trim() === "" ? {} : { notes: notes.trim() }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setResolutions((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setMeetingDate("");
    setTitle("");
    setResolutionText("");
    setEffectiveDate("");
    setNotes("");
    toast({ tone: "success", title: d.boardResCreateToast });
    router.refresh();
  }

  async function confirmAmend(): Promise<void> {
    if (amendRow === null) return;
    if (amendText.trim().length < 1) {
      setAmendError(d.errorsValidation);
      return;
    }
    setAmendBusy(true);
    setAmendError(null);
    const result = await bffFetch<BoardResolutionRowView>(
      `governance/resolutions/${amendRow.id}/amend`,
      { method: "POST", body: { text: amendText.trim() } },
    );
    setAmendBusy(false);
    if (!result.ok) {
      setAmendError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setResolutions((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.boardResAmendToast });
    setAmendRow(null);
    setAmendText("");
    router.refresh();
  }

  async function confirmStatus(): Promise<void> {
    if (actRow === null || actStatus === "") return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<BoardResolutionRowView>(
      `governance/resolutions/${actRow.id}/status`,
      { method: "POST", body: { status: actStatus } },
    );
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setResolutions((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.boardResStatusToast });
    setActRow(null);
    setActStatus("");
    router.refresh();
  }

  const columns = [
    {
      id: "resolutionNo",
      header: { ar: d.boardResColNo, en: d.boardResColNo },
      accessor: (row: BoardResolutionRowView) => row.resolutionNo,
      mono: true,
      render: (row: BoardResolutionRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.resolutionNo}</span>
      ),
    },
    {
      id: "title",
      header: { ar: d.boardResColTitle, en: d.boardResColTitle },
      accessor: (row: BoardResolutionRowView) => row.title,
      sortable: true,
    },
    {
      id: "meetingDate",
      header: { ar: d.boardResColMeeting, en: d.boardResColMeeting },
      accessor: (row: BoardResolutionRowView) => row.meetingDate,
      sortable: true,
    },
    {
      id: "effectiveDate",
      header: { ar: d.boardResColEffective, en: d.boardResColEffective },
      accessor: (row: BoardResolutionRowView) => row.effectiveDate,
      sortable: true,
    },
    {
      id: "amendments",
      header: { ar: d.boardResColAmendments, en: d.boardResColAmendments },
      accessor: (row: BoardResolutionRowView) => String(row.amendments.length),
      sortable: true,
      render: (row: BoardResolutionRowView) =>
        row.amendments.length === 0 ? (
          <span className="text-gray-500">—</span>
        ) : (
          <Badge>{row.amendments.length}</Badge>
        ),
    },
    {
      id: "status",
      header: { ar: d.boardResColStatus, en: d.boardResColStatus },
      accessor: (row: BoardResolutionRowView) => row.status,
      sortable: true,
      render: (row: BoardResolutionRowView) => (
        <Badge tone={row.status === "ADOPTED" ? "primary" : "neutral"}>
          {row.status === "DRAFT"
            ? d.boardResStatusDraft
            : row.status === "ADOPTED"
              ? d.boardResStatusAdopted
              : d.boardResStatusResided}
        </Badge>
      ),
    },
  ];

  const rowActions = [
    {
      id: "viewText",
      label: d.boardResActViewText,
      onSelect: (row: BoardResolutionRowView) => {
        setTextRow(row);
      },
    },
    {
      id: "amend",
      label: d.boardResActAmend,
      onSelect: (row: BoardResolutionRowView) => {
        setAmendRow(row);
      },
    },
    {
      id: "history",
      label: d.boardResActHistory,
      onSelect: (row: BoardResolutionRowView) => {
        setHistoryRow(row);
      },
    },
    {
      id: "status",
      label: d.boardResActStatus,
      onSelect: (row: BoardResolutionRowView) => {
        setActRow(row);
        setActStatus(row.status);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.boardResSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.boardResTitle}
        actions={
          <div className="flex items-end gap-2">
            <div className="w-44">
              <Select
                label={d.boardResFilterLabel}
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value ?? "ALL")}
                options={[
                  { value: "ALL", label: d.boardResFilterAll },
                  { value: "DRAFT", label: d.boardResStatusDraft },
                  { value: "ADOPTED", label: d.boardResStatusAdopted },
                  { value: "RESIDED", label: d.boardResStatusResided },
                ]}
              />
            </div>
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              {d.boardResRefreshButton}
            </Button>
            {canManage ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                {d.boardResCreateButton}
              </Button>
            ) : undefined}
          </div>
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...resolutions]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.boardResEmptyTitle,
              description: d.boardResEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog (the bilingual text + the ordered dates). */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.boardResCreateTitle}
      >
        <div className="space-y-3">
          <div className="flex gap-3">
            <div className="flex-1">
              <Input
                label={d.boardResFieldMeetingDate}
                value={meetingDate}
                onValueChange={(value) => setMeetingDate(value)}
                bidiIsolate
              />
            </div>
            <div className="flex-1">
              <Input
                label={d.boardResFieldEffectiveDate}
                value={effectiveDate}
                onValueChange={(value) => setEffectiveDate(value)}
                bidiIsolate
              />
            </div>
          </div>
          <p className="text-xs text-gray-500">{d.boardResDatesHint}</p>
          <Input
            label={d.boardResFieldTitle}
            value={title}
            onValueChange={(value) => setTitle(value)}
          />
          <Textarea
            label={d.boardResFieldText}
            value={resolutionText}
            onValueChange={(value) => setResolutionText(value)}
            rows={5}
          />
          <Textarea
            label={d.boardResFieldNotes}
            value={notes}
            onValueChange={(value) => setNotes(value)}
            rows={2}
          />
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.boardResCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* THE TEXT VIEWER — the bilingual text AS RECORDED. */}
      <Dialog
        open={textRow !== null}
        onOpenChange={(open) => {
          if (!open) setTextRow(null);
        }}
        title={d.boardResTextTitle}
        description={
          textRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{textRow.resolutionNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <div className="max-h-72 space-y-3 overflow-y-auto">
            {textRow?.titleAr !== null && textRow !== null ? (
              <div>
                <p className="text-xs font-semibold text-gray-500">{d.boardResTitleAr}</p>
                <p className="text-sm text-gray-900">{textRow.titleAr}</p>
              </div>
            ) : null}
            {textRow !== null ? (
              <div>
                <p className="text-xs font-semibold text-gray-500">{d.boardResTitleEn}</p>
                <p className="text-sm text-gray-900">{textRow.title}</p>
              </div>
            ) : null}
            {textRow?.resolutionTextAr != null ? (
              <div>
                <p className="text-xs font-semibold text-gray-500">{d.boardResTextAr}</p>
                <p className="whitespace-pre-wrap text-sm text-gray-900">
                  {textRow.resolutionTextAr}
                </p>
              </div>
            ) : null}
            {textRow !== null ? (
              <div>
                <p className="text-xs font-semibold text-gray-500">{d.boardResTextEn}</p>
                <p className="whitespace-pre-wrap text-sm text-gray-900">
                  {textRow.resolutionText}
                </p>
              </div>
            ) : null}
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setTextRow(null)}>
              {d.boardResTextClose}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* THE APPEND-ONLY AMEND DIALOG — an amendment ADDS its entry, never
          a rewrite. */}
      <Dialog
        open={amendRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAmendRow(null);
            setAmendError(null);
          }
        }}
        title={d.boardResAmendTitle}
        description={
          amendRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{amendRow.resolutionNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.boardResAmendBody}</p>
          <Textarea
            label={d.boardResFieldAmendText}
            value={amendText}
            onValueChange={(value) => setAmendText(value)}
            rows={4}
          />
          {amendError !== null ? <ErrorNotice>{amendError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAmendRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmAmend()} loading={amendBusy}>
              {d.boardResAmendConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* THE HISTORY VIEWER — the complete append-only ledger. */}
      <Dialog
        open={historyRow !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryRow(null);
        }}
        title={d.boardResHistoryTitle}
        description={
          historyRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{historyRow.resolutionNo}</span>
          )
        }
      >
        <div className="space-y-3">
          {historyRow !== null && historyRow.amendments.length === 0 ? (
            <p className="text-sm text-gray-600">{d.boardResNoAmendments}</p>
          ) : null}
          <div className="max-h-96 space-y-2 overflow-y-auto">
            {historyRow?.amendments.map((entry, index) => (
              <div
                key={`${entry.at}-${index}`}
                className="rounded-md border border-subtle bg-surface-card p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>#{index + 1}</Badge>
                  <span className="text-xs text-gray-500">{formatDateTime(entry.at, locale)}</span>
                  {entry.by !== null ? (
                    <code dir="ltr" className="font-mono text-xs">{entry.by.slice(0, 8)}</code>
                  ) : null}
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{entry.text}</p>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setHistoryRow(null)}>
              {d.boardResHistoryClose}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The status ladder act (DRAFT → ADOPTED | RESIDED). */}
      <Dialog
        open={actRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActRow(null);
            setActStatus("");
            setActError(null);
          }
        }}
        title={d.boardResStatusTitle}
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.resolutionNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.boardResStatusBody}</p>
          <div className="w-56">
            <Select
              label={d.boardResFieldStatus}
              value={actStatus}
              onValueChange={(value) => setActStatus(value ?? "DRAFT")}
              options={[
                { value: "DRAFT", label: d.boardResStatusDraft },
                { value: "ADOPTED", label: d.boardResStatusAdopted },
                { value: "RESIDED", label: d.boardResStatusResided },
              ]}
            />
          </div>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setActRow(null);
                setActStatus("");
                setActError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmStatus()} loading={actBusy}>
              {d.boardResStatusConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
