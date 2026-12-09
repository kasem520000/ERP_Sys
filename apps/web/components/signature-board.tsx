"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the e-signature
 * board (the DATA-SLOT law: the SG-YYYY-NNNNNN request numbers, the
 * 64-hex document hashes, the authority records render VERBATIM — mono
 * dir=ltr, never translated).
 *
 * THE APPEND-ONLY EVIDENCE LAW: the events ledger (SENT · VIEWED ·
 * SIGNED · DECLINED · INVALIDATED) renders VERBATIM in the viewer — no
 * edit, no delete, the viewer ALONE; a later mutation invalidates
 * visibly (the INVALIDATED state + the hash-verification outcome as
 * recorded).
 *
 * THE SIGN/DECLINE ACTS carry the current hash (the 64-hex floor — the
 * evidence seam's own input); the sign seam consults the authority
 * matrix (the W-146 binding — the AUTHORITY_OUTSIDE_MATRIX refusal
 * renders typed).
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
import type { SignatureEventRowView, SignatureRequestRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type SigStatus = SignatureRequestRowView["status"];

function statusTone(status: SigStatus): "primary" | "neutral" {
  return status === "SIGNED" ? "primary" : "neutral";
}

export function SignatureBoard({
  locale,
  initialRequests,
  requestsError,
  canManage,
}: {
  locale: Locale;
  initialRequests: readonly SignatureRequestRowView[];
  requestsError: string | null;
  /** governance.signatures — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [requests, setRequests] = useState<readonly SignatureRequestRowView[]>(initialRequests);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(requestsError);
  void setNotice;

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [docType, setDocType] = useState<"DOCUMENT" | "REPORT_SNAPSHOT">("DOCUMENT");
  const [docRef, setDocRef] = useState("");
  const [docLabel, setDocLabel] = useState("");
  const [documentHash, setDocumentHash] = useState("");
  const [signerType, setSignerType] = useState<"USER" | "PARTNER_CONTACT">("USER");
  const [signerRef, setSignerRef] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [notes, setNotes] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The events viewer (the append-only evidence).
  const [eventsRow, setEventsRow] = useState<SignatureRequestRowView | null>(null);
  const [events, setEvents] = useState<readonly SignatureEventRowView[]>([]);
  const [eventsBusy, setEventsBusy] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);

  // The evidence acts (viewed/sign/decline — the current hash carries).
  const [actRow, setActRow] = useState<SignatureRequestRowView | null>(null);
  const [actKind, setActKind] = useState<"viewed" | "sign" | "decline" | null>(null);
  const [currentHash, setCurrentHash] = useState("");
  const [actNote, setActNote] = useState("");
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  async function openEvents(row: SignatureRequestRowView): Promise<void> {
    setEventsRow(row);
    setEvents([]);
    setEventsError(null);
    setEventsBusy(true);
    // The detail read carries the request + its append-only events together
    // (the get's own envelope shape — the viewer renders them VERBATIM).
    const result = await bffFetch<SignatureRequestRowView & {
      events: readonly SignatureEventRowView[];
    }>(`governance/signatures/${row.id}`);
    setEventsBusy(false);
    if (!result.ok) {
      setEventsError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEvents(result.data.events);
  }

  async function confirmCreate(): Promise<void> {
    if (docRef.trim().length < 20 || documentHash.trim().length !== 64 || signerRef.trim().length < 20) {
      setCreateError(d.esignErrCreateInvalid);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<SignatureRequestRowView>("governance/signatures", {
      method: "POST",
      body: {
        docType,
        docRef: docRef.trim(),
        ...(docLabel.trim() === "" ? {} : { docLabel: docLabel.trim() }),
        documentHash: documentHash.trim(),
        signerType,
        ...(signerType === "USER" ? { signerUserId: signerRef.trim() } : { signerPartnerContactId: signerRef.trim() }),
        ...(expiresAt.trim() === "" ? {} : { expiresAt: new Date(expiresAt.trim()).toISOString() }),
        ...(notes.trim() === "" ? {} : { notes: notes.trim() }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRequests((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setDocRef("");
    setDocLabel("");
    setDocumentHash("");
    setSignerRef("");
    setExpiresAt("");
    setNotes("");
    toast({ tone: "success", title: d.esignCreateToast });
    router.refresh();
  }

  async function runAct(): Promise<void> {
    if (actRow === null || actKind === null) return;
    if (currentHash.trim().length !== 64) {
      setActError(d.esignErrHashInvalid);
      return;
    }
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<SignatureRequestRowView>(
      `governance/signatures/${actRow.id}/${actKind}`,
      {
        method: "POST",
        body: {
          currentHash: currentHash.trim(),
          ...(actNote.trim() === "" ? {} : { note: actNote.trim() }),
        },
      },
    );
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRequests((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({
      tone: "success",
      title:
        actKind === "viewed"
          ? d.esignViewedToast
          : actKind === "sign"
            ? d.esignSignToast
            : d.esignDeclineToast,
    });
    setActRow(null);
    setActKind(null);
    setCurrentHash("");
    setActNote("");
    router.refresh();
  }

  const columns = [
    {
      id: "requestNo",
      header: { ar: d.esignColNo, en: d.esignColNo },
      accessor: (row: SignatureRequestRowView) => row.requestNo,
      mono: true,
      render: (row: SignatureRequestRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.requestNo}</span>
      ),
    },
    {
      id: "doc",
      header: { ar: d.esignColDoc, en: d.esignColDoc },
      accessor: (row: SignatureRequestRowView) => row.docLabel ?? row.docRef,
      render: (row: SignatureRequestRowView) => (
        <div className="flex flex-col gap-1">
          <Badge>{row.docType}</Badge>
          <span>{row.docLabel ?? "—"}</span>
        </div>
      ),
    },
    {
      id: "documentHash",
      header: { ar: d.esignColHash, en: d.esignColHash },
      accessor: (row: SignatureRequestRowView) => row.documentHash,
      render: (row: SignatureRequestRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.documentHash.slice(0, 16)}…</code>
      ),
    },
    {
      id: "signer",
      header: { ar: d.esignColSigner, en: d.esignColSigner },
      accessor: (row: SignatureRequestRowView) => row.signerName,
      sortable: true,
      render: (row: SignatureRequestRowView) => (
        <div className="flex flex-col gap-1">
          <span>{row.signerName}</span>
          <Badge>{row.signerType}</Badge>
        </div>
      ),
    },
    {
      id: "authority",
      header: { ar: d.esignColAuthority, en: d.esignColAuthority },
      accessor: (row: SignatureRequestRowView) => row.authorityOutcome ?? "",
      render: (row: SignatureRequestRowView) =>
        row.authorityOutcome === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <div className="flex flex-col gap-1">
            <Badge>{row.authorityOutcome}</Badge>
            {row.authorityRuleNo !== null ? (
              <code dir="ltr" className="font-mono text-xs">{row.authorityRuleNo}</code>
            ) : null}
          </div>
        ),
    },
    {
      id: "status",
      header: { ar: d.esignColStatus, en: d.esignColStatus },
      accessor: (row: SignatureRequestRowView) => row.status,
      sortable: true,
      render: (row: SignatureRequestRowView) => (
        <Badge tone={statusTone(row.status)}>{row.status}</Badge>
      ),
    },
    {
      id: "createdAt",
      header: { ar: d.esignColCreated, en: d.esignColCreated },
      accessor: (row: SignatureRequestRowView) => row.createdAt,
      sortable: true,
      render: (row: SignatureRequestRowView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    {
      id: "events",
      label: d.esignActEvents,
      onSelect: (row: SignatureRequestRowView) => {
        void openEvents(row);
      },
    },
    {
      id: "viewed",
      label: d.esignActViewed,
      onSelect: (row: SignatureRequestRowView) => {
        setActRow(row);
        setActKind("viewed");
        setCurrentHash(row.documentHash);
      },
    },
    {
      id: "sign",
      label: d.esignActSign,
      onSelect: (row: SignatureRequestRowView) => {
        setActRow(row);
        setActKind("sign");
        setCurrentHash(row.documentHash);
      },
    },
    {
      id: "decline",
      label: d.esignActDecline,
      onSelect: (row: SignatureRequestRowView) => {
        setActRow(row);
        setActKind("decline");
        setCurrentHash(row.documentHash);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.esignSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.esignTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.esignCreateButton}
            </Button>
          ) : undefined
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...requests]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.esignEmptyTitle,
              description: d.esignEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog. */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.esignCreateTitle}
      >
        <div className="space-y-3">
          <div className="w-56">
            <Select
              label={d.esignFieldDocType}
              value={docType}
              onValueChange={(value) => setDocType((value ?? "DOCUMENT") as typeof docType)}
              options={[
                { value: "DOCUMENT", label: "DOCUMENT" },
                { value: "REPORT_SNAPSHOT", label: "REPORT_SNAPSHOT" },
              ]}
            />
          </div>
          <Input
            label={d.esignFieldDocRef}
            value={docRef}
            onValueChange={(value) => setDocRef(value)}
            bidiIsolate
          />
          <Input
            label={d.esignFieldDocLabel}
            value={docLabel}
            onValueChange={(value) => setDocLabel(value)}
          />
          <Input
            label={d.esignFieldHash}
            value={documentHash}
            onValueChange={(value) => setDocumentHash(value)}
            mono
          />
          <p className="text-xs text-gray-500">{d.esignHashHint}</p>
          <div className="w-56">
            <Select
              label={d.esignFieldSignerType}
              value={signerType}
              onValueChange={(value) => setSignerType((value ?? "USER") as typeof signerType)}
              options={[
                { value: "USER", label: "USER" },
                { value: "PARTNER_CONTACT", label: "PARTNER_CONTACT" },
              ]}
            />
          </div>
          <Input
            label={d.esignFieldSignerRef}
            value={signerRef}
            onValueChange={(value) => setSignerRef(value)}
            bidiIsolate
          />
          <p className="text-xs text-gray-500">{d.esignSignerRefHint}</p>
          <Input
            label={d.esignFieldExpires}
            value={expiresAt}
            onValueChange={(value) => setExpiresAt(value)}
            bidiIsolate
          />
          <Textarea
            label={d.esignFieldNotes}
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
              {d.esignCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* THE EVENTS VIEWER — the append-only evidence (no edit, no delete,
          the viewer ALONE). */}
      <Dialog
        open={eventsRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEventsRow(null);
            setEvents([]);
            setEventsError(null);
          }
        }}
        title={d.esignEventsTitle}
        description={
          eventsRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{eventsRow.requestNo}</span>
          )
        }
      >
        <div className="space-y-3">
          {eventsBusy ? (
            <p className="text-sm text-gray-600">{d.loading}</p>
          ) : eventsError !== null ? (
            <ErrorNotice>{eventsError}</ErrorNotice>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {events.map((event) => (
                <div
                  key={event.id}
                  className="rounded-md border border-subtle bg-surface-card p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{event.eventKind}</Badge>
                    {event.hashVerified ? (
                      <Badge tone="primary">{d.esignHashVerified}</Badge>
                    ) : (
                      <Badge>{d.esignHashNotVerified}</Badge>
                    )}
                    <span className="text-xs text-gray-500">
                      {formatDateTime(event.createdAt, locale)}
                    </span>
                  </div>
                  {event.note !== null ? (
                    <p className="mt-1 text-sm text-gray-700">{event.note}</p>
                  ) : null}
                </div>
              ))}
              {events.length === 0 ? (
                <p className="text-sm text-gray-600">{d.esignNoEvents}</p>
              ) : null}
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setEventsRow(null)}>
              {d.esignEventsClose}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The evidence acts (the current hash carries — the sign seam's own
          input; the authority refusal renders typed). */}
      <Dialog
        open={actRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActRow(null);
            setActKind(null);
            setCurrentHash("");
            setActNote("");
            setActError(null);
          }
        }}
        title={
          actKind === "viewed"
            ? d.esignViewedTitle
            : actKind === "sign"
              ? d.esignSignTitle
              : d.esignDeclineTitle
        }
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.requestNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {actKind === "viewed" ? d.esignViewedBody : actKind === "sign" ? d.esignSignBody : d.esignDeclineBody}
          </p>
          <Input
            label={d.esignFieldCurrentHash}
            value={currentHash}
            onValueChange={(value) => setCurrentHash(value)}
            mono
          />
          <p className="text-xs text-gray-500">{d.esignCurrentHashHint}</p>
          <Textarea
            label={d.esignFieldNote}
            value={actNote}
            onValueChange={(value) => setActNote(value)}
            rows={2}
          />
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setActRow(null);
                setActKind(null);
                setCurrentHash("");
                setActNote("");
                setActError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void runAct()} loading={actBusy}>
              {d.esignActConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
