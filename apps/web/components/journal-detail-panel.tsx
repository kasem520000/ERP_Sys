"use client";

/**
 * P7-T18 — journal detail panel: the manual-journal document (header +
 * lines with account codes) and, once posted, the immutable ledger entry
 * (409 IMMUTABLE_DOCUMENT discipline — no edit affordance exists once
 * status leaves DRAFT; the reverse form is the only correction path).
 *
 * PHASE-062 (W-217 — T-09, D-16): THE ACCOUNTANT POLISH on the entry
 * card — the DETERMINISTIC NARRATIVE (PP-08: the template renders the
 * doc's own fields, no AI — its AI-assisted extension is PP-16 in
 * PHASE-064) + THE POST PREVIEW COMPLETION (PP-03: the existing
 * BR-034 seam — the approver preview IS the EXACT spec the engine
 * will post — rendered read-only, zero new posting behavior).
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  DocumentStatusBadge,
  Input,
  formatMoneyDisplay,
} from "@erp/ui";

import { journalNarrative } from "../lib/accountant-polish";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  AccountRow,
  AiNarrationResult,
  JournalEntryRow,
  JournalLineRow,
  JournalSpecView,
  ManualJournalRow,
  TafqeetLine,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  localizedAccountingError,
  localizedDocumentStatus,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

interface DraftLine {
  direction: string;
  amount: string;
  accountId: string;
  memo: string | null;
}

export function JournalDetailPanel({
  locale,
  journalId,
  draft,
  draftLines,
  posted,
  accounts,
  canApprove,
  canPost,
  canReverse,
  tafqeet,
  narrationEnabled = false,
}: {
  locale: Locale;
  journalId: string;
  draft: ManualJournalRow;
  draftLines: readonly DraftLine[];
  posted: { entry: JournalEntryRow; lines: JournalLineRow[] } | null;
  accounts: readonly AccountRow[];
  canApprove: boolean;
  canPost: boolean;
  canReverse: boolean;
  /** PHASE-063 (W-235 — T-05, DF-03): the journal's on-screen
   * amount-in-words line — the Σ DEBIT total narrated in the
   * entry's own currency (the api's own server-side enrichment
   * through the W-234 platform; null/absent = the honest floor: an
   * unflagged tenant or a typed narrator refusal renders NO row —
   * the pending rider rides while the sign-off record is PENDING). */
  tafqeet?: TafqeetLine | null;
  /** PHASE-064 (W-261 — T-13, PP-16): the entry-narrative floor —
   * FAIL-CLOSED OFF: the «why this entry exists» act renders ONLY
   * for a tenant carrying the ai.suggest family flag AND a session
   * carrying the journal surface's own view key (a failed/un-wired
   * read keeps the panel EXACTLY as before; the api re-checks both
   * at every call either way). The AI-assisted narrative renders
   * BENEATH the PP-08 deterministic floor — the EXTENSION, never a
   * replacement (D-08's own letter). */
  narrationEnabled?: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const [status, setStatus] = useState(draft.status);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseDate, setReverseDate] = useState(new Date().toISOString().slice(0, 10));
  const [reverseReason, setReverseReason] = useState("");
  // PP-03 — the post preview (BR-034's own seam; the canApprove holders —
  // the endpoint's own key — the button renders for no one else).
  const [preview, setPreview] = useState<JournalSpecView | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  // PHASE-064 (W-261 — T-13, PP-16): the entry-narrative state — the
  // «why this entry exists» paragraph + its act's busy/error (the
  // PP-08 deterministic floor above stays BENEATH it — the AI-assisted
  // EXTENSION, never a replacement).
  const [narrative, setNarrative] = useState<string | null>(null);
  const [narrativeBusy, setNarrativeBusy] = useState(false);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);

  /** PHASE-064 (W-261 — T-13, PP-16): THE ENTRY-NARRATIVE ACT — one
   * model call composing «why this entry exists» from the posted
   * entry's OWN SOURCE DOCUMENTS (the api's closed core-financial
   * set); a typed refusal surfaces the honest notice, the panel
   * itself never breaks (the fail-closed floor). */
  async function narrateEntry(): Promise<void> {
    if (posted === null) return;
    setNarrativeBusy(true);
    setNarrativeError(null);
    const result = await bffFetch<AiNarrationResult>(
      `ai/narration/journal/${posted.entry.id}`,
      { method: "POST", body: { locale } },
    );
    setNarrativeBusy(false);
    if (result.ok) {
      setNarrative(result.data.narration);
    } else {
      setNarrative(null);
      setNarrativeError(localizedAccountingError(d, result.error, result.retryAfterSeconds));
    }
  }

  const accountCodeOf = useMemo(() => {
    const map = new Map(accounts.map((account) => [account.id, account.code]));
    return (accountId: string): string => map.get(accountId) ?? accountId.slice(0, 8);
  }, [accounts]);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const line of draftLines) {
      if (line.direction === "DEBIT") {
        debit += Number(line.amount);
      } else {
        credit += Number(line.amount);
      }
    }
    return { debit: debit.toFixed(2), credit: credit.toFixed(2) };
  }, [draftLines]);

  /** PP-08 — the deterministic narrative (the doc's own fields, no AI):
   * the paragraph the reader can audit token-by-token against the row
   * beneath it. (Renamed narrativePp08 at W-261: the PP-16 AI-assisted
   * EXTENSION's own state rides BENEATH it as `narrative` — the floor
   * keeps its place, the extension takes the act's own name.) */
  const narrativePp08 = useMemo(
    () =>
      journalNarrative(d, locale, {
        status: draft.status,
        entryDate: draft.entryDate,
        currencyCode: draft.currencyCode,
        exchangeRate: draft.exchangeRate,
        reference: draft.reference,
        lineCount: draftLines.length,
        totalDebit: totals.debit,
        totalCredit: totals.credit,
      }),
    [d, locale, draft.entryDate, draft.currencyCode, draft.exchangeRate, draft.reference, draft.status, draftLines.length, totals.credit, totals.debit],
  );

  /** PP-03 — the EXACT-spec preview act (BR-034; read-only). */
  async function loadPreview(): Promise<void> {
    setPreviewBusy(true);
    const result = await bffFetch<JournalSpecView>(`accounting/journal-entries/${journalId}/preview`);
    setPreviewBusy(false);
    if (result.ok) {
      setPreview(result.data);
    } else {
      setError(localizedAccountingError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function act(action: "submit" | "approve" | "post"): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(true);
    const result = await bffFetch<ManualJournalRow>(`accounting/journal-entries/${journalId}/${action}`, {
      method: "POST",
      body: action === "approve" ? { note: "detail approve" } : {},
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedAccountingError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setStatus(result.data.status);
    setNotice(
      action === "post" ? d.accountingPost : action === "approve" ? d.accountingApprove : d.accountingSubmit,
    );
    router.refresh();
  }

  async function reverse(): Promise<void> {
    setError(null);
    setBusy(true);
    const result = await bffFetch<ManualJournalRow>(`accounting/journal-entries/${journalId}/reverse`, {
      method: "POST",
      body: { entryDate: reverseDate, reason: reverseReason },
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedAccountingError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setStatus(result.data.status);
    setReverseOpen(false);
    setReverseReason("");
    setNotice(d.accountingReverse);
    router.refresh();
  }

  const isDraftFamily = status === "DRAFT" || status === "PENDING_APPROVAL" || status === "APPROVED";

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}
      {status === "POSTED" || status === "REVERSED" ? (
        <InfoNotice>{d.accountingErrImmutable}</InfoNotice>
      ) : null}

      <Card
        title={draft.description ?? draft.descriptionAr ?? d.accountingPreviewTitle}
        actions={
          <div className="flex flex-wrap gap-2">
            {status === "DRAFT" ? (
              <Button variant="primary" size="sm" onClick={() => void act("submit")} loading={busy}>
                {d.accountingSubmit}
              </Button>
            ) : null}
            {status === "PENDING_APPROVAL" && canApprove ? (
              <Button variant="primary" size="sm" onClick={() => void act("approve")} loading={busy}>
                {d.accountingApprove}
              </Button>
            ) : null}
            {status === "APPROVED" && canPost ? (
              <Button variant="primary" size="sm" onClick={() => void act("post")} loading={busy}>
                {d.accountingPost}
              </Button>
            ) : null}
            {status !== "POSTED" && status !== "REVERSED" && canApprove ? (
              <Button variant="secondary" size="sm" onClick={() => void loadPreview()} loading={previewBusy}>
                {d.polishPreviewPost}
              </Button>
            ) : null}
            {(status === "POSTED" || status === "REVERSED") && canReverse ? (
              <Button variant="secondary" size="sm" onClick={() => setReverseOpen(true)}>
                {d.accountingReverse}
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={() => router.push(`/${locale}/accounting/journals`)}>
              {d.commonCancel}
            </Button>
          </div>
        }
      >
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{d.accountingColStatus}:</dt>
            <dd>
              <DocumentStatusBadge status={status} label={localizedDocumentStatus(d, status)} />
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{d.accountingColEntryDate}:</dt>
            <dd className="font-mono" dir="ltr">{draft.entryDate}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{d.accountingReference}:</dt>
            <dd className="font-mono" dir="ltr">{draft.reference ?? "—"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{d.accountingColCurrency}:</dt>
            <dd className="font-mono" dir="ltr">
              {draft.currencyCode} @ {draft.exchangeRate ?? "—"}
            </dd>
          </div>
          {posted !== null ? (
            <>
              <div className="flex gap-2">
                <dt className="text-muted-foreground">{d.accountingColEntryNo}:</dt>
                <dd className="font-mono" dir="ltr">{posted.entry.entryNo ?? "—"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-muted-foreground">{d.accountingPostedAt}:</dt>
                <dd className="font-mono" dir="ltr">{formatDateTime(posted.entry.postedAt, locale)}</dd>
              </div>
            </>
          ) : null}
        </dl>
        {/* PP-08 — the deterministic narrative: every token the doc's own
         * field (no AI; the audit paragraph rides the card itself). */}
        <p className="mt-3 text-sm leading-6 text-gray-700">{narrativePp08}</p>
        {/* PHASE-064 (W-261 — T-13, PP-16): THE AI-ASSISTED ENTRY
         * NARRATIVE — «why this entry exists» composed from the posted
         * entry's OWN SOURCE DOCUMENTS, BENEATH the PP-08 deterministic
         * floor above (the EXTENSION, never a replacement — D-08's own
         * letter; the source-doc facts remain the ground truth).
         * FAIL-CLOSED OFF: the act renders only for an ai.suggest-flagged
         * tenant + the journal surface's own view key (the page's
         * narrationEnabled floor); a typed refusal surfaces the honest
         * notice, the panel itself never breaks. */}
        {narrationEnabled && posted !== null ? (
          <div
            className="mt-3 rounded-md border border-subtle bg-surface-sunken p-3"
            data-testid="entry-narration-block"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-gray-700" dir="rtl">
                {d.narrationLabel} · <span dir="ltr">Generated narration</span>
              </p>
              <Button
                size="sm"
                variant="secondary"
                loading={narrativeBusy}
                onClick={() => void narrateEntry()}
              >
                {d.narrationEntryAct}
              </Button>
            </div>
            <p className="mt-1 text-xs text-gray-500">{d.narrationEntryNote}</p>
            {narrativeError !== null ? (
              <p className="mt-2 text-sm text-red-700" data-testid="entry-narration-error">
                {narrativeError}
              </p>
            ) : null}
            {narrative !== null ? (
              <p
                className="mt-2 text-sm leading-6 text-gray-800"
                dir="rtl"
                data-testid="entry-narration-text"
              >
                {narrative}
              </p>
            ) : null}
          </div>
        ) : null}
      </Card>

      {reverseOpen ? (
        <Card title={d.accountingReverse}>
          <div className="flex flex-col gap-3">
            <Input
              label={d.accountingReversalDate}
              value={reverseDate}
              onValueChange={setReverseDate}
              mono
              bidiIsolate
            />
            <Input
              label={d.accountingReversalReason}
              value={reverseReason}
              onValueChange={setReverseReason}
              required
            />
            <div className="flex gap-2">
              <Button
                variant="primary"
                onClick={reverse}
                loading={busy}
                disabled={reverseReason.trim().length < 3}
              >
                {d.accountingReverse}
              </Button>
              <Button variant="ghost" onClick={() => setReverseOpen(false)}>
                {d.commonCancel}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <Card title={d.accountingLines}>
        <DataTable
          columns={[
            {
              id: "no",
              header: activeLocaleHeader("#"),
              accessor: (row) => String(row.lineNo ?? ""),
              render: (row) => <span className="font-mono text-xs">{row.lineNo}</span>,
            },
            {
              id: "account",
              header: activeLocaleHeader(d.accountingAccount),
              accessor: (row) => accountCodeOf(row.accountId),
              render: (row) => (
                <span className="font-mono text-sm" dir="ltr">{accountCodeOf(row.accountId)}</span>
              ),
            },
            {
              id: "direction",
              header: activeLocaleHeader(d.accountingColDirection),
              accessor: (row) => row.direction,
              render: (row) =>
                row.direction === "DEBIT" ? d.accountingColDebit : d.accountingColCredit,
            },
            {
              id: "amount",
              header: activeLocaleHeader(d.accountingColAmount),
              accessor: (row) => row.amount,
              numeric: true,
              render: (row) => (
                <span className="font-mono tabular-nums" dir="ltr">{formatMoneyDisplay(row.amount, 2)}</span>
              ),
            },
            {
              id: "memo",
              header: activeLocaleHeader(d.accountingMemo),
              accessor: (row) => row.memo ?? "",
              render: (row) => row.memo ?? "—",
            },
          ]}
          rows={
            posted !== null
              ? [...posted.lines]
              : [...draftLines.map((line, index) => ({ ...line, lineNo: index + 1, id: `${index}` }))]
          }
          rowKey={(row) => `${row.lineNo}-${row.accountId}`}
        />
        <p className="mt-2 text-xs text-muted-foreground" dir="ltr">
          Σ {d.accountingColDebit}: {totals.debit} · Σ {d.accountingColCredit}: {totals.credit} ·{" "}
          {totals.debit === totals.credit ? d.accountingBalanced : d.accountingUnbalanced}
        </p>
        {/* PHASE-063 (W-235 — T-05, DF-03): the journal's own
         * AMOUNT-IN-WORDS ROW — the Σ debit total narrated in the
         * entry's currency under the totals line (the api's
         * enrichment through the W-234 platform; absent member =
         * NO row — the honest floor, never a guessed wording). */}
        {tafqeet !== undefined && tafqeet !== null ? (
          <p className="mt-2 text-xs text-muted-foreground" data-testid="journal-tafqeet-line">
            {d.tafqeetAmountWords}: <span dir="rtl">{tafqeet.words}</span>
            {tafqeet.pendingReview ? ` · ${d.tafqeetPendingReviewNote}` : null}
          </p>
        ) : null}
      </Card>

      {preview !== null ? (
        <Card title={d.polishPreviewTitle} ariaLabel={d.polishPreviewTitle}>
          {/* BR-034 — the EXACT spec the engine will post, read-only. */}
          <p className="mb-3 text-xs text-muted-foreground">{d.polishPreviewNote}</p>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            <div className="flex gap-2">
              <dt className="text-muted-foreground">{d.polishPreviewSource}:</dt>
              <dd className="font-mono" dir="ltr">
                {preview.source.docType}/{preview.source.operation}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-muted-foreground">{d.accountingColEntryDate}:</dt>
              <dd className="font-mono" dir="ltr">{preview.entryDate}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-muted-foreground">{d.accountingColCurrency}:</dt>
              <dd className="font-mono" dir="ltr">
                {preview.currency}
                {preview.exchangeRate !== undefined ? ` @ ${preview.exchangeRate}` : ""}
              </dd>
            </div>
            {preview.book !== undefined ? (
              <div className="flex gap-2">
                <dt className="text-muted-foreground">{d.polishPreviewBook}:</dt>
                <dd>
                  <Badge tone="neutral">{preview.book}</Badge>
                </dd>
              </div>
            ) : null}
          </dl>
          <DataTable
            columns={[
              {
                id: "no",
                header: activeLocaleHeader("#"),
                accessor: (row) => String(row.lineNo ?? ""),
                render: (row) => <span className="font-mono text-xs">{row.lineNo ?? "—"}</span>,
              },
              {
                id: "account",
                header: activeLocaleHeader(d.accountingAccount),
                accessor: (row) =>
                  row.accountId !== undefined
                    ? accountCodeOf(row.accountId)
                    : (row.purpose ?? "—"),
                render: (row) => (
                  <span className="font-mono text-sm" dir="ltr">
                    {row.accountId !== undefined
                      ? accountCodeOf(row.accountId)
                      : (row.purpose ?? "—")}
                  </span>
                ),
              },
              {
                id: "direction",
                header: activeLocaleHeader(d.accountingColDirection),
                accessor: (row) => row.direction,
                render: (row) =>
                  row.direction === "DEBIT" ? d.accountingColDebit : d.accountingColCredit,
              },
              {
                id: "amount",
                header: activeLocaleHeader(d.accountingColAmount),
                accessor: (row) => row.amount,
                numeric: true,
                render: (row) => (
                  <span className="font-mono tabular-nums" dir="ltr">
                    {formatMoneyDisplay(row.amount, 2)}
                  </span>
                ),
              },
              {
                id: "memo",
                header: activeLocaleHeader(d.accountingMemo),
                accessor: (row) =>
                  row.memo?.en ?? row.memo?.ar ?? "",
                render: (row) => row.memo?.en ?? row.memo?.ar ?? "—",
              },
            ]}
            rows={[...preview.lines.map((line, index) => ({ ...line, lineNo: line.lineNo ?? index + 1 }))]}
            rowKey={(row) => `${row.lineNo}-${row.accountId ?? row.purpose ?? ""}`}
          />
        </Card>
      ) : null}

      {posted !== null ? (
        <Card title={d.accountingSource}>
          <p className="text-sm">
            <span className="font-mono text-xs" dir="ltr">
              {posted.entry.sourceType}
              {posted.entry.sourceId === null ? "" : ` · ${posted.entry.sourceId}`}
            </span>
          </p>
          {posted.entry.reversalOfId !== null || posted.entry.reversedById !== null ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {posted.entry.reversalOfId !== null ? (
                <Badge tone="neutral">{`↩ ${posted.entry.reversalOfId.slice(0, 8)}`}</Badge>
              ) : null}
              {posted.entry.reversedById !== null ? (
                <Badge tone="neutral">{`↪ ${posted.entry.reversedById.slice(0, 8)}`}</Badge>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : isDraftFamily ? (
        <InfoNotice>{d.obPostReadyNote}</InfoNotice>
      ) : null}
    </div>
  );
}
