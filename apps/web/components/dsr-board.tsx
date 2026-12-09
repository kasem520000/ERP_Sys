"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the DSR board (the
 * DATA-SLOT law: the register rows render VERBATIM — the request numbers,
 * the subject refs, the SLA clocks; the identifiers render mono dir=ltr,
 * never translated).
 *
 * THE INV-042 LAW (the phase's highest-consequence law): the ERASE
 * fulfillment is the LEDGER-PRESERVING anonymization — never a hard
 * delete of journal-bearing records; the legal hold is SUPREME (blocks
 * both the DSR erase and the retention sweep). The fulfill confirm's body
 * cites the law in user language — the deliberate act.
 *
 * THE LADDER: INTAKE → VERIFIED → IN_PROGRESS → FULFILLED (the honest
 * terminals REJECTED/WITHDRAWN). The acts are the API's own — verify,
 * start, fulfill, reject, the legal-hold pair.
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
import type { DsrRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type DsrStatus = DsrRowView["status"];

function statusTone(status: DsrStatus): "primary" | "neutral" {
  return status === "FULFILLED" ? "primary" : "neutral";
}

function statusLabel(d: ReturnType<typeof getDictionary>, status: DsrStatus): string {
  if (status === "INTAKE") return d.dsrStatusIntake;
  if (status === "VERIFIED") return d.dsrStatusVerified;
  if (status === "IN_PROGRESS") return d.dsrStatusInProgress;
  if (status === "FULFILLED") return d.dsrStatusFulfilled;
  if (status === "REJECTED") return d.dsrStatusRejected;
  return d.dsrStatusWithdrawn;
}

export function DsrBoard({
  locale,
  initialRequests,
  requestsError,
  canManage,
}: {
  locale: Locale;
  initialRequests: readonly DsrRowView[];
  requestsError: string | null;
  /** governance.dsr — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [requests, setRequests] = useState<readonly DsrRowView[]>(initialRequests);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(requestsError);

  // The status filter (the register's own query).
  const [statusFilter, setStatusFilter] = useState("ALL");

  // The intake dialog.
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [subjectType, setSubjectType] = useState<"PARTNER_CONTACT" | "EMPLOYEE" | "USER">(
    "PARTNER_CONTACT",
  );
  const [subjectRef, setSubjectRef] = useState("");
  const [subjectEmail, setSubjectEmail] = useState("");
  const [requestType, setRequestType] = useState<"ACCESS" | "ERASE" | "PORTABILITY" | "RECTIFICATION">(
    "ACCESS",
  );
  const [slaDays, setSlaDays] = useState("");
  const [notes, setNotes] = useState("");
  const [intakeBusy, setIntakeBusy] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);

  // The act confirms.
  const [actRow, setActRow] = useState<DsrRowView | null>(null);
  const [actKind, setActKind] = useState<"verify" | "start" | "fulfill" | null>(null);
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  // The reject + the legal-hold pair (the reason recorded).
  const [reasonRow, setReasonRow] = useState<DsrRowView | null>(null);
  const [reasonKind, setReasonKind] = useState<"reject" | "hold" | "holdClear" | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [reasonBusy, setReasonBusy] = useState(false);
  const [reasonError, setReasonError] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const suffix = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
    const result = await bffFetch<readonly DsrRowView[]>(`governance/dsr${suffix}`);
    if (result.ok) {
      setRequests(result.data);
      setNotice(null);
    } else {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function confirmIntake(): Promise<void> {
    if (subjectRef.trim().length < 20) {
      setIntakeError(d.dsrErrSubjectRefInvalid);
      return;
    }
    setIntakeBusy(true);
    setIntakeError(null);
    const result = await bffFetch<DsrRowView>("governance/dsr", {
      method: "POST",
      body: {
        subjectType,
        subjectRef: subjectRef.trim(),
        ...(subjectEmail.trim() === "" ? {} : { subjectEmail: subjectEmail.trim() }),
        requestType,
        ...(slaDays.trim() === "" ? {} : { slaDays: Number(slaDays) }),
        ...(notes.trim() === "" ? {} : { notes: notes.trim() }),
      },
    });
    setIntakeBusy(false);
    if (!result.ok) {
      setIntakeError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRequests((rows) => [result.data, ...rows]);
    setIntakeOpen(false);
    setSubjectRef("");
    setSubjectEmail("");
    setSlaDays("");
    setNotes("");
    toast({ tone: "success", title: d.dsrIntakeToast });
    router.refresh();
  }

  async function runAct(): Promise<void> {
    if (actRow === null || actKind === null) return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<DsrRowView>(`governance/dsr/${actRow.id}/${actKind}`, {
      method: "POST",
      body: actKind === "fulfill" ? {} : {},
    });
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRequests((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({
      tone: "success",
      title:
        actKind === "verify" ? d.dsrVerifyToast : actKind === "start" ? d.dsrStartToast : d.dsrFulfillToast,
    });
    setActRow(null);
    setActKind(null);
    router.refresh();
  }

  async function confirmReason(): Promise<void> {
    if (reasonRow === null || reasonKind === null) return;
    if (reasonKind !== "holdClear" && reasonText.trim().length < 1) {
      setReasonError(d.dsrErrReasonRequired);
      return;
    }
    setReasonBusy(true);
    setReasonError(null);
    const suffix =
      reasonKind === "reject" ? "reject" : reasonKind === "hold" ? "legal-hold" : "legal-hold/clear";
    const result = await bffFetch<DsrRowView>(`governance/dsr/${reasonRow.id}/${suffix}`, {
      method: "POST",
      body: { reason: reasonText.trim() },
    });
    setReasonBusy(false);
    if (!result.ok) {
      setReasonError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRequests((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({
      tone: "success",
      title:
        reasonKind === "reject"
          ? d.dsrRejectToast
          : reasonKind === "hold"
            ? d.dsrHoldToast
            : d.dsrHoldClearToast,
    });
    setReasonRow(null);
    setReasonKind(null);
    setReasonText("");
    router.refresh();
  }

  const columns = [
    {
      id: "requestNo",
      header: { ar: d.dsrColNo, en: d.dsrColNo },
      accessor: (row: DsrRowView) => row.requestNo,
      mono: true,
      render: (row: DsrRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.requestNo}</span>
      ),
    },
    {
      id: "subject",
      header: { ar: d.dsrColSubject, en: d.dsrColSubject },
      accessor: (row: DsrRowView) => row.subjectRef,
      render: (row: DsrRowView) => (
        <div className="flex flex-col gap-1">
          <code dir="ltr" className="font-mono text-xs">{row.subjectRef.slice(0, 8)}</code>
          <Badge>{row.subjectType}</Badge>
        </div>
      ),
    },
    {
      id: "requestType",
      header: { ar: d.dsrColType, en: d.dsrColType },
      accessor: (row: DsrRowView) => row.requestType,
      sortable: true,
      render: (row: DsrRowView) => <Badge>{row.requestType}</Badge>,
    },
    {
      id: "status",
      header: { ar: d.dsrColStatus, en: d.dsrColStatus },
      accessor: (row: DsrRowView) => row.status,
      sortable: true,
      render: (row: DsrRowView) => (
        <div className="flex flex-col gap-1">
          <Badge tone={statusTone(row.status)}>{statusLabel(d, row.status)}</Badge>
          {row.legalHold ? <Badge>{d.dsrLegalHoldBadge}</Badge> : null}
        </div>
      ),
    },
    {
      id: "receivedAt",
      header: { ar: d.dsrColReceived, en: d.dsrColReceived },
      accessor: (row: DsrRowView) => row.receivedAt,
      sortable: true,
      render: (row: DsrRowView) => formatDateTime(row.receivedAt, locale),
    },
    {
      id: "dueAt",
      header: { ar: d.dsrColDue, en: d.dsrColDue },
      accessor: (row: DsrRowView) => row.dueAt ?? "",
      sortable: true,
      render: (row: DsrRowView) =>
        row.dueAt === null ? <span className="text-gray-500">—</span> : formatDateTime(row.dueAt, locale),
    },
  ];

  const rowActions = [
    {
      id: "verify",
      label: d.dsrActVerify,
      onSelect: (row: DsrRowView) => {
        setActRow(row);
        setActKind("verify");
      },
    },
    {
      id: "start",
      label: d.dsrActStart,
      onSelect: (row: DsrRowView) => {
        setActRow(row);
        setActKind("start");
      },
    },
    {
      id: "fulfill",
      label: d.dsrActFulfill,
      onSelect: (row: DsrRowView) => {
        setActRow(row);
        setActKind("fulfill");
      },
    },
    {
      id: "reject",
      label: d.dsrActReject,
      onSelect: (row: DsrRowView) => {
        setReasonRow(row);
        setReasonKind("reject");
      },
    },
    {
      id: "hold",
      label: d.dsrActHold,
      onSelect: (row: DsrRowView) => {
        setReasonRow(row);
        setReasonKind("hold");
      },
    },
    {
      id: "holdClear",
      label: d.dsrActHoldClear,
      onSelect: (row: DsrRowView) => {
        setReasonRow(row);
        setReasonKind("holdClear");
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.dsrSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.dsrTitle}
        actions={
          <div className="flex items-end gap-2">
            <div className="w-44">
              <Select
                label={d.dsrFilterLabel}
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value ?? "ALL")}
                options={[
                  { value: "ALL", label: d.dsrFilterAll },
                  { value: "INTAKE", label: d.dsrStatusIntake },
                  { value: "VERIFIED", label: d.dsrStatusVerified },
                  { value: "IN_PROGRESS", label: d.dsrStatusInProgress },
                  { value: "FULFILLED", label: d.dsrStatusFulfilled },
                  { value: "REJECTED", label: d.dsrStatusRejected },
                  { value: "WITHDRAWN", label: d.dsrStatusWithdrawn },
                ]}
              />
            </div>
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              {d.dsrRefreshButton}
            </Button>
            {canManage ? (
              <Button size="sm" onClick={() => setIntakeOpen(true)}>
                {d.dsrIntakeButton}
              </Button>
            ) : undefined}
          </div>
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
              title: d.dsrEmptyTitle,
              description: d.dsrEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The intake dialog. */}
      <Dialog
        open={intakeOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIntakeOpen(false);
            setIntakeError(null);
          }
        }}
        title={d.dsrIntakeTitle}
      >
        <div className="space-y-3">
          <div className="w-56">
            <Select
              label={d.dsrFieldSubjectType}
              value={subjectType}
              onValueChange={(value) =>
                setSubjectType((value ?? "PARTNER_CONTACT") as typeof subjectType)
              }
              options={[
                { value: "PARTNER_CONTACT", label: "PARTNER_CONTACT" },
                { value: "EMPLOYEE", label: "EMPLOYEE" },
                { value: "USER", label: "USER" },
              ]}
            />
          </div>
          <Input
            label={d.dsrFieldSubjectRef}
            value={subjectRef}
            onValueChange={(value) => setSubjectRef(value)}
            bidiIsolate
          />
          <Input
            label={d.dsrFieldSubjectEmail}
            value={subjectEmail}
            onValueChange={(value) => setSubjectEmail(value)}
            bidiIsolate
          />
          <div className="w-56">
            <Select
              label={d.dsrFieldType}
              value={requestType}
              onValueChange={(value) => setRequestType((value ?? "ACCESS") as typeof requestType)}
              options={[
                { value: "ACCESS", label: "ACCESS" },
                { value: "ERASE", label: "ERASE" },
                { value: "PORTABILITY", label: "PORTABILITY" },
                { value: "RECTIFICATION", label: "RECTIFICATION" },
              ]}
            />
          </div>
          <Input
            label={d.dsrFieldSlaDays}
            value={slaDays}
            onValueChange={(value) => setSlaDays(value)}
            inputMode="numeric"
          />
          <p className="text-xs text-gray-500">{d.dsrSlaHint}</p>
          <Textarea
            label={d.dsrFieldNotes}
            value={notes}
            onValueChange={(value) => setNotes(value)}
            rows={3}
          />
          {intakeError !== null ? <ErrorNotice>{intakeError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIntakeOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmIntake()} loading={intakeBusy}>
              {d.dsrIntakeConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The ladder act confirms (the fulfill's INV-042 wording the deliberate
          act's own carrier). */}
      <Dialog
        open={actRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActRow(null);
            setActKind(null);
            setActError(null);
          }
        }}
        title={
          actKind === "verify"
            ? d.dsrVerifyTitle
            : actKind === "start"
              ? d.dsrStartTitle
              : d.dsrFulfillTitle
        }
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.requestNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {actKind === "verify"
              ? d.dsrVerifyBody
              : actKind === "start"
                ? d.dsrStartBody
                : actRow !== null && actRow.requestType === "ERASE"
                  ? d.dsrFulfillEraseBody
                  : d.dsrFulfillBody}
          </p>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setActRow(null);
                setActKind(null);
                setActError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void runAct()} loading={actBusy}>
              {d.dsrActConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The reason-recorded acts (reject + the legal-hold pair). */}
      <Dialog
        open={reasonRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReasonRow(null);
            setReasonKind(null);
            setReasonError(null);
          }
        }}
        title={
          reasonKind === "reject"
            ? d.dsrRejectTitle
            : reasonKind === "hold"
              ? d.dsrHoldTitle
              : d.dsrHoldClearTitle
        }
        description={
          reasonRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{reasonRow.requestNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {reasonKind === "reject"
              ? d.dsrRejectBody
              : reasonKind === "hold"
                ? d.dsrHoldBody
                : d.dsrHoldClearBody}
          </p>
          <Textarea
            label={d.dsrFieldReason}
            value={reasonText}
            onValueChange={(value) => setReasonText(value)}
            rows={3}
          />
          {reasonError !== null ? <ErrorNotice>{reasonError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setReasonRow(null);
                setReasonKind(null);
                setReasonError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmReason()} loading={reasonBusy}>
              {d.dsrReasonConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
