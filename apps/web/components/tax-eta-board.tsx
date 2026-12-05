"use client";

/**
 * PHASE-054 (W-79 — T-15, D-16) THE EGYPT ETA MIRROR BOARD over the
 * tax/eta/submissions route (the 0152-seeded tax.eta.manage key —
 * owner-only): the submissions table (the mirror pipeline —
 * SUBMITTED → ACCEPTED with the structured rejection triage + the
 * resubmission chaining: a FIXED document = a NEW row via retry_of,
 * history append-only) + the submit dialog + THE GATE NOTE (the
 * documented stub refuses live submission until the verification
 * log's ETA rows turn VERIFIED — DR-003's DEFERRED record stands;
 * the refusal renders through the dedicated typed sentence when the
 * act refuses).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the submissions; the
 * acts ride the bffFetch client path with the typed-refusal
 * surfaces; the document digests and every stamp render the
 * engine's own values VERBATIM — zero client-side recomputation.
 */
import { useState } from "react";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  useToast,
  type DataTableColumn,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiErrorBody, EtaSubmissionRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { DefList } from "./def-list";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

const REJECTIONS_VISIBLE = 8;

export function TaxEtaBoard({
  locale,
  initialSubmissions,
  submissionsError,
  canManage,
}: {
  locale: Locale;
  initialSubmissions: readonly EtaSubmissionRow[] | null;
  submissionsError: ApiErrorBody | null;
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    submissionsError !== null ? localizedTaxError(d, submissionsError) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<readonly EtaSubmissionRow[] | null>(
    initialSubmissions,
  );

  // Submit dialog state.
  const [submitOpen, setSubmitOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");

  // The rejection triage dialog state.
  const [rejectionOf, setRejectionOf] = useState<EtaSubmissionRow | null>(null);

  async function refreshSubmissions(): Promise<void> {
    const refreshed = await bffFetch<readonly EtaSubmissionRow[]>("tax/eta/submissions");
    if (refreshed.ok) {
      setSubmissions(refreshed.data);
    }
  }

  const submitReady = invoiceId.trim().length >= 8;

  async function submitInvoice(retryInvoiceId: string | null, retryOf: string | null): Promise<void> {
    setError(null);
    setNotice(null);
    const ready = retryInvoiceId !== null || submitReady;
    if (!ready) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("submit");
    const submitted = await bffFetch<EtaSubmissionRow>("tax/eta/submissions", {
      method: "POST",
      body: {
        invoiceId: retryInvoiceId !== null ? retryInvoiceId : invoiceId.trim(),
        retryOf,
      },
    });
    setBusy(null);
    if (!submitted.ok) {
      setError(localizedTaxError(d, submitted.error, submitted.retryAfterSeconds));
      return;
    }
    setSubmitOpen(false);
    setInvoiceId("");
    await refreshSubmissions();
    setNotice(d.taxEtaSubmittedToast);
    toast({ tone: "success", title: d.taxEtaSubmittedToast });
  }

  function statusBadge(row: EtaSubmissionRow): JSX.Element {
    switch (row.status) {
      case "ACCEPTED":
        return <Badge tone="primary">{d.statusAccepted}</Badge>;
      case "REJECTED":
        return <Badge tone="neutral">{d.statusRejected}</Badge>;
      case "FAILED":
        return <Badge tone="neutral">{d.taxStatusFailed}</Badge>;
      default:
        return <Badge tone="neutral">{d.taxStatusSubmitted}</Badge>;
    }
  }

  const submissionColumns: DataTableColumn<EtaSubmissionRow>[] = [
    {
      id: "submissionNo",
      header: activeLocaleHeader(d.taxEtaColSubmissionNo),
      accessor: (row) => row.submissionNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.submissionNo}
        </span>
      ),
    },
    {
      id: "invoiceNo",
      header: activeLocaleHeader(d.taxEtaColInvoiceNo),
      accessor: (row) => row.invoiceNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.invoiceNo}
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => statusBadge(row),
    },
    {
      id: "digest",
      header: activeLocaleHeader(d.taxEtaColDigest),
      accessor: (row) => row.documentDigest,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.documentDigest.slice(0, 16)}…
        </span>
      ),
    },
    {
      id: "acceptedAt",
      header: activeLocaleHeader(d.taxZatcaColClearedAt),
      accessor: (row) => row.acceptedAt ?? "",
      render: (row) => (
        <span dir="ltr">
          {row.acceptedAt === null ? "—" : formatDateTime(row.acceptedAt, locale)}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(d.taxEtaRejectionCodes),
      accessor: (row) => (row.rejection !== null ? "R" : row.status),
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {row.rejection !== null ? (
            <Button
              variant="secondary"
              onClick={() => setRejectionOf(row)}
              disabled={busy !== null}
            >
              {d.taxEtaRejectionCodes}
            </Button>
          ) : null}
          {canManage && row.status === "REJECTED" ? (
            <Button
              variant="secondary"
              onClick={() => void submitInvoice(row.sourceId, row.id)}
              disabled={busy !== null}
            >
              {d.taxEtaRetry}
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      <Card
        title={d.taxEtaTitle}
        actions={
          canManage ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setInvoiceId("");
                setSubmitOpen(true);
              }}
            >
              {d.taxEtaSubmitTitle}
            </Button>
          ) : null
        }
      >
        <InfoNotice>{d.taxEtaGateNote}</InfoNotice>
        <DataTable
          columns={submissionColumns}
          rows={[...(submissions ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxEtaEmpty }}
        />
      </Card>

      {submitOpen ? (
        <Dialog open onOpenChange={(open) => setSubmitOpen(open)} title={d.taxEtaSubmitTitle}>
          <div className="mt-4 flex flex-col gap-3">
            <InfoNotice>{d.taxEtaGateNote}</InfoNotice>
            <Input
              label={d.taxEtaInvoiceId}
              value={invoiceId}
              onValueChange={setInvoiceId}
              required
              mono
              bidiIsolate
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setSubmitOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === "submit"}
                disabled={!submitReady}
                onClick={() => void submitInvoice(null, null)}
              >
                {d.taxEtaSubmitTitle}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {rejectionOf !== null && rejectionOf.rejection !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setRejectionOf(null);
          }}
          title={d.taxEtaRejectionCodes}
        >
          <div className="mt-4 flex flex-col gap-3">
            <DefList
              items={[
                {
                  term: d.taxEtaRejectionCodes,
                  children: (
                    <span className="font-mono text-xs" dir="ltr">
                      {rejectionOf.rejection.codes.slice(0, REJECTIONS_VISIBLE).join(" · ")}
                    </span>
                  ),
                },
                {
                  term: d.taxZatcaRejectionNote,
                  children: <span>{rejectionOf.rejection.note}</span>,
                },
              ]}
            />
            {canManage ? (
              <Button
                variant="secondary"
                onClick={() => {
                  const retryInvoice = rejectionOf.sourceId;
                  const retryParent = rejectionOf.id;
                  setRejectionOf(null);
                  void submitInvoice(retryInvoice, retryParent);
                }}
                disabled={busy !== null}
              >
                {d.taxEtaRetry}
              </Button>
            ) : null}
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
