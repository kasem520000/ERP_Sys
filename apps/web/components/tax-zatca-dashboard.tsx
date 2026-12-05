"use client";

/**
 * PHASE-054 (W-79 — T-15, D-16) THE ZATCA PHASE-2 DASHBOARD over the
 * tax/zatca routes (the 0152-seeded tax.zatca.submit/manage keys —
 * the owner-only trio): the submissions table (the clearance/reporting
 * pipeline — SUBMITTED → CLEARED/REPORTED with the structured
 * rejection triage + the resubmission chaining: a FIXED document =
 * a NEW row via retry_of, history append-only) + the submit dialog
 * (the invoice + the environment) + THE REJECTION TRIAGE PANEL (the
 * authority's reason codes + the note) + the CSID lifecycle table
 * (ENROLLING → ACTIVE → EXPIRED/REVOKED with the activate/revoke
 * acts — the recorded-enrollment surface under the GATE law: the
 * private key is SEALED at rest, the board never renders it) + THE
 * REGIME-GATE NOTICE (the live submission refuses with the explicit
 * UNVERIFIED error naming the unmet gate items while the regime
 * stays unverified — rendered through the dedicated typed-refusal
 * sentence, never a generic validation).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the submissions + the
 * CSID register; every act rides the bffFetch client path with the
 * typed-refusal surfaces; the counters (ICV), the hashes (PIH) and
 * every stamp render the engine's own values VERBATIM — zero
 * client-side recomputation.
 */
import { useState } from "react";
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
  type DataTableColumn,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiErrorBody, ZatcaCsidRow, ZatcaSubmissionRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { DefList } from "./def-list";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

const REJECTIONS_VISIBLE = 8;

export function TaxZatcaDashboard({
  locale,
  initialSubmissions,
  submissionsError,
  initialCsids,
  csidsError,
  canSubmit,
  canManage,
}: {
  locale: Locale;
  initialSubmissions: readonly ZatcaSubmissionRow[] | null;
  submissionsError: ApiErrorBody | null;
  initialCsids: readonly ZatcaCsidRow[] | null;
  csidsError: ApiErrorBody | null;
  canSubmit: boolean;
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    submissionsError !== null
      ? localizedTaxError(d, submissionsError)
      : csidsError !== null
        ? localizedTaxError(d, csidsError)
        : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<readonly ZatcaSubmissionRow[] | null>(
    initialSubmissions,
  );
  const [csids, setCsids] = useState<readonly ZatcaCsidRow[] | null>(initialCsids);

  // Submit dialog state (the invoice + the optional environment).
  const [submitOpen, setSubmitOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");
  const [environment, setEnvironment] = useState("SIMULATION");

  // The rejection triage dialog state.
  const [rejectionOf, setRejectionOf] = useState<ZatcaSubmissionRow | null>(null);

  // CSID acts state.
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState("");

  async function refreshSubmissions(): Promise<void> {
    const refreshed = await bffFetch<readonly ZatcaSubmissionRow[]>("tax/zatca/submissions");
    if (refreshed.ok) {
      setSubmissions(refreshed.data);
    }
  }

  async function refreshCsids(): Promise<void> {
    const refreshed = await bffFetch<readonly ZatcaCsidRow[]>("tax/zatca/csid");
    if (refreshed.ok) {
      setCsids(refreshed.data);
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
    const submitted = await bffFetch<ZatcaSubmissionRow>("tax/zatca/submissions", {
      method: "POST",
      body: {
        invoiceId: retryInvoiceId !== null ? retryInvoiceId : invoiceId.trim(),
        environment,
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
    setNotice(d.taxZatcaSubmittedToast);
    toast({ tone: "success", title: d.taxZatcaSubmittedToast });
  }

  async function activateCsid(csidId: string): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(csidId);
    const activated = await bffFetch<ZatcaCsidRow>(`tax/zatca/csid/${csidId}/activate`, {
      method: "POST",
      body: {},
    });
    setBusy(null);
    if (!activated.ok) {
      setError(localizedTaxError(d, activated.error, activated.retryAfterSeconds));
      return;
    }
    await refreshCsids();
    setNotice(d.taxZatcaCsidActivatedToast);
    toast({ tone: "success", title: d.taxZatcaCsidActivatedToast });
  }

  async function revokeCsid(): Promise<void> {
    if (revokeId === null) {
      return;
    }
    setError(null);
    setNotice(null);
    if (revokeReason.trim() === "") {
      setError(d.errorsValidation);
      return;
    }
    setBusy(revokeId);
    const revoked = await bffFetch<ZatcaCsidRow>(`tax/zatca/csid/${revokeId}/revoke`, {
      method: "POST",
      body: { reason: revokeReason.trim() },
    });
    setBusy(null);
    if (!revoked.ok) {
      setError(localizedTaxError(d, revoked.error, revoked.retryAfterSeconds));
      return;
    }
    setRevokeId(null);
    setRevokeReason("");
    await refreshCsids();
    setNotice(d.taxZatcaCsidRevokedToast);
    toast({ tone: "success", title: d.taxZatcaCsidRevokedToast });
  }

  function statusBadge(row: ZatcaSubmissionRow): JSX.Element {
    switch (row.status) {
      case "CLEARED":
        return <Badge tone="primary">{d.taxStatusCleared}</Badge>;
      case "REPORTED":
        return <Badge tone="primary">{d.taxStatusReported}</Badge>;
      case "REJECTED":
        return <Badge tone="neutral">{d.statusRejected}</Badge>;
      case "FAILED":
        return <Badge tone="neutral">{d.taxStatusFailed}</Badge>;
      default:
        return <Badge tone="neutral">{d.taxStatusSubmitted}</Badge>;
    }
  }

  function csidStatusBadge(row: ZatcaCsidRow): JSX.Element {
    switch (row.status) {
      case "ACTIVE":
        return <Badge tone="primary">{d.statusActive}</Badge>;
      case "EXPIRED":
        return <Badge tone="neutral">{d.statusExpired}</Badge>;
      case "REVOKED":
        return <Badge tone="neutral">{d.statusRevoked}</Badge>;
      default:
        return <Badge tone="neutral">{d.taxZatcaCsidStatusEnrolling}</Badge>;
    }
  }

  const submissionColumns: DataTableColumn<ZatcaSubmissionRow>[] = [
    {
      id: "submissionNo",
      header: activeLocaleHeader(d.taxZatcaColSubmissionNo),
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
      header: activeLocaleHeader(d.taxZatcaColInvoiceNo),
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
      id: "counter",
      header: activeLocaleHeader(d.taxZatcaColCounter),
      accessor: (row) => String(row.invoiceCounter),
      numeric: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono tabular-nums" dir="ltr">
          {row.invoiceCounter}
        </span>
      ),
    },
    {
      id: "pih",
      header: activeLocaleHeader(d.taxZatcaColPih),
      accessor: (row) => row.previousInvoiceHash ?? "",
      render: (row) =>
        row.previousInvoiceHash === null ? (
          <span>—</span>
        ) : (
          <span className="font-mono text-xs" dir="ltr">
            {row.previousInvoiceHash.slice(0, 16)}…
          </span>
        ),
    },
    {
      id: "clearedAt",
      header: activeLocaleHeader(d.taxZatcaColClearedAt),
      accessor: (row) => row.clearedAt ?? "",
      render: (row) => (
        <span dir="ltr">
          {row.clearedAt === null ? "—" : formatDateTime(row.clearedAt, locale)}
        </span>
      ),
    },
    {
      id: "reportedAt",
      header: activeLocaleHeader(d.taxZatcaColReportedAt),
      accessor: (row) => row.reportedAt ?? "",
      render: (row) => (
        <span dir="ltr">
          {row.reportedAt === null ? "—" : formatDateTime(row.reportedAt, locale)}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(d.taxZatcaRejectionTitle),
      accessor: (row) => (row.rejection !== null ? "R" : row.status),
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {row.rejection !== null ? (
            <Button
              variant="secondary"
              onClick={() => setRejectionOf(row)}
              disabled={busy !== null}
            >
              {d.taxZatcaRejectionTitle}
            </Button>
          ) : null}
          {canSubmit && row.status === "REJECTED" ? (
            <Button
              variant="secondary"
              onClick={() => void submitInvoice(row.sourceId, row.id)}
              disabled={busy !== null}
            >
              {d.taxZatcaRetry}
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  const csidColumns: DataTableColumn<ZatcaCsidRow>[] = [
    {
      id: "serialNo",
      header: activeLocaleHeader(d.taxZatcaColSerialNo),
      accessor: (row) => row.serialNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.serialNo}
        </span>
      ),
    },
    {
      id: "environment",
      header: activeLocaleHeader(d.taxZatcaEnvironment),
      accessor: (row) => row.environment,
      render: (row) => (
        <Badge tone="neutral">
          {row.environment === "SIMULATION" ? d.taxZatcaEnvSimulation : d.taxZatcaEnvProduction}
        </Badge>
      ),
    },
    {
      id: "notBefore",
      header: activeLocaleHeader(d.taxZatcaColNotBefore),
      accessor: (row) => row.notBefore,
      render: (row) => (
        <span dir="ltr" className="text-xs">
          {formatDateTime(row.notBefore, locale)}
        </span>
      ),
    },
    {
      id: "notAfter",
      header: activeLocaleHeader(d.taxZatcaColNotAfter),
      accessor: (row) => row.notAfter,
      render: (row) => (
        <span dir="ltr" className="text-xs">
          {formatDateTime(row.notAfter, locale)}
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => csidStatusBadge(row),
    },
    {
      id: "actions",
      header: activeLocaleHeader(d.taxZatcaCsidActivate),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {canManage && row.status === "ENROLLING" ? (
            <Button
              variant="secondary"
              onClick={() => void activateCsid(row.id)}
              disabled={busy !== null}
            >
              {d.taxZatcaCsidActivate}
            </Button>
          ) : null}
          {canManage && row.status === "ACTIVE" ? (
            <Button
              variant="danger"
              onClick={() => {
                setError(null);
                setRevokeReason("");
                setRevokeId(row.id);
              }}
              disabled={busy !== null}
            >
              {d.taxZatcaCsidRevoke}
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
      {/* THE REGIME GATE renders through the typed refusal (the dedicated
          ZATCA_REGIME_UNVERIFIED sentence) when a submission attempt refuses —
          the honest surface, never a pre-emptive claim. */}

      <Card
        title={d.taxZatcaSubmissionsTitle}
        actions={
          canSubmit ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setInvoiceId("");
                setEnvironment("SIMULATION");
                setSubmitOpen(true);
              }}
            >
              {d.taxZatcaSubmitTitle}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={submissionColumns}
          rows={[...(submissions ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxZatcaSubmissionsEmpty }}
        />
      </Card>

      <Card title={d.taxZatcaCsidTitle}>
        <DataTable
          columns={csidColumns}
          rows={[...(csids ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxZatcaCsidEmpty }}
        />
      </Card>

      {submitOpen ? (
        <Dialog
          open
          onOpenChange={(open) => setSubmitOpen(open)}
          title={d.taxZatcaSubmitTitle}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Input
              label={d.taxZatcaInvoiceId}
              value={invoiceId}
              onValueChange={setInvoiceId}
              required
              mono
              bidiIsolate
            />
            <Select
              label={d.taxZatcaEnvironment}
              value={environment}
              onValueChange={setEnvironment}
              options={[
                { value: "SIMULATION", label: d.taxZatcaEnvSimulation },
                { value: "PRODUCTION", label: d.taxZatcaEnvProduction },
              ]}
              required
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
                {d.taxZatcaSubmitTitle}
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
          title={d.taxZatcaRejectionTitle}
        >
          <div className="mt-4 flex flex-col gap-3">
            <DefList
              items={[
                {
                  term: d.taxZatcaRejectionCodes,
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
            {canSubmit ? (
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
                {d.taxZatcaRetry}
              </Button>
            ) : null}
          </div>
        </Dialog>
      ) : null}

      {revokeId !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setRevokeId(null);
          }}
          title={d.taxZatcaCsidRevoke}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Textarea
              label={d.taxZatcaCsidRevokeReason}
              value={revokeReason}
              onValueChange={setRevokeReason}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRevokeId(null)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="danger"
                loading={busy === revokeId}
                disabled={revokeReason.trim() === ""}
                onClick={() => void revokeCsid()}
              >
                {d.taxZatcaCsidRevoke}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
