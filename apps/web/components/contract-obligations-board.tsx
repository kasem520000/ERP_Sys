"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the contract
 * obligations board (the DATA-SLOT law: the CO-YYYY-NNNNNN obligation
 * numbers, the families, the closed due/recurrence shapes, the penalty
 * pair (the wire's numeric strings — never floats) render VERBATIM —
 * mono dir=ltr, never translated).
 *
 * THE RENEWAL-ALERT LAW: lastAlertAt renders as recorded (the honest
 * last-sweep evidence); the due-within filter rides the filtered refresh
 * (the compliance posture surface).
 *
 * THE LADDER: ACTIVE → FULFILLED | BREACHED | TERMINATED | EXPIRED —
 * the deliberate confirm dialogs.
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
import type { ContractObligationRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function ContractObligationsBoard({
  locale,
  initialObligations,
  obligationsError,
  canManage,
}: {
  locale: Locale;
  initialObligations: readonly ContractObligationRowView[];
  obligationsError: string | null;
  /** governance.contracts — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [obligations, setObligations] =
    useState<readonly ContractObligationRowView[]>(initialObligations);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(obligationsError);

  // The filters (the status + the due-within window).
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dueWithinDays, setDueWithinDays] = useState("");

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [contractFamily, setContractFamily] = useState<
    "SERVICE" | "PURCHASING" | "SUBCONTRACTOR"
  >("SERVICE");
  const [contractRef, setContractRef] = useState("");
  const [counterpartyRef, setCounterpartyRef] = useState("");
  const [duty, setDuty] = useState("");
  const [dueRuleText, setDueRuleText] = useState('{"kind":"ONE_OFF","due":"2027-01-01"}');
  const [penaltyExposure, setPenaltyExposure] = useState("");
  const [penaltyCurrency, setPenaltyCurrency] = useState("SAR");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [notes, setNotes] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The status ladder act.
  const [actRow, setActRow] = useState<ContractObligationRowView | null>(null);
  const [actStatus, setActStatus] = useState<string>("");
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const query = new URLSearchParams();
    if (statusFilter !== "ALL") {
      query.set("status", statusFilter);
    }
    if (dueWithinDays.trim() !== "") {
      query.set("dueWithinDays", dueWithinDays.trim());
    }
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    const result = await bffFetch<readonly ContractObligationRowView[]>(
      `governance/contracts${suffix}`,
    );
    if (result.ok) {
      setObligations(result.data);
      setNotice(null);
    } else {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function confirmCreate(): Promise<void> {
    if (
      contractRef.trim().length < 20 ||
      counterpartyRef.trim().length < 20 ||
      duty.trim().length < 1
    ) {
      setCreateError(d.obligationErrCreateInvalid);
      return;
    }
    let dueRule: Record<string, unknown> = {};
    try {
      dueRule = JSON.parse(dueRuleText) as Record<string, unknown>;
    } catch {
      setCreateError(d.obligationErrDueRuleJson);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<ContractObligationRowView>("governance/contracts", {
      method: "POST",
      body: {
        contractFamily,
        contractRef: contractRef.trim(),
        counterpartyRef: counterpartyRef.trim(),
        duty: duty.trim(),
        dueRule,
        ...(penaltyExposure.trim() === ""
          ? { penaltyExposure: null }
          : { penaltyExposure: penaltyExposure.trim() }),
        ...(penaltyCurrency.trim() === "" ? { penaltyCurrency: null } : { penaltyCurrency: penaltyCurrency.trim().toUpperCase() }),
        ...(evidenceRef.trim() === "" ? {} : { evidenceRef: evidenceRef.trim() }),
        ...(notes.trim() === "" ? {} : { notes: notes.trim() }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setObligations((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setContractRef("");
    setCounterpartyRef("");
    setDuty("");
    setPenaltyExposure("");
    setEvidenceRef("");
    setNotes("");
    toast({ tone: "success", title: d.obligationCreateToast });
    router.refresh();
  }

  async function confirmStatus(): Promise<void> {
    if (actRow === null || actStatus === "") return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<ContractObligationRowView>(
      `governance/contracts/${actRow.id}/status`,
      { method: "POST", body: { status: actStatus } },
    );
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setObligations((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.obligationStatusToast });
    setActRow(null);
    setActStatus("");
    router.refresh();
  }

  const columns = [
    {
      id: "obligationNo",
      header: { ar: d.obligationColNo, en: d.obligationColNo },
      accessor: (row: ContractObligationRowView) => row.obligationNo,
      mono: true,
      render: (row: ContractObligationRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.obligationNo}</span>
      ),
    },
    {
      id: "family",
      header: { ar: d.obligationColFamily, en: d.obligationColFamily },
      accessor: (row: ContractObligationRowView) => row.contractFamily,
      sortable: true,
      render: (row: ContractObligationRowView) => <Badge>{row.contractFamily}</Badge>,
    },
    {
      id: "duty",
      header: { ar: d.obligationColDuty, en: d.obligationColDuty },
      accessor: (row: ContractObligationRowView) => row.duty,
      sortable: true,
    },
    {
      id: "dueRule",
      header: { ar: d.obligationColDueRule, en: d.obligationColDueRule },
      accessor: (row: ContractObligationRowView) => JSON.stringify(row.dueRule),
      render: (row: ContractObligationRowView) => (
        <code dir="ltr" className="font-mono text-xs">
          {JSON.stringify(row.dueRule)}
        </code>
      ),
    },
    {
      id: "penalty",
      header: { ar: d.obligationColPenalty, en: d.obligationColPenalty },
      accessor: (row: ContractObligationRowView) => row.penaltyExposure ?? "",
      sortable: true,
      render: (row: ContractObligationRowView) =>
        row.penaltyExposure === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">
            {row.penaltyExposure} {row.penaltyCurrency}
          </span>
        ),
    },
    {
      id: "nextDueAt",
      header: { ar: d.obligationColNextDue, en: d.obligationColNextDue },
      accessor: (row: ContractObligationRowView) => row.nextDueAt ?? "",
      sortable: true,
      render: (row: ContractObligationRowView) =>
        row.nextDueAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          formatDateTime(row.nextDueAt, locale)
        ),
    },
    {
      id: "lastAlertAt",
      header: { ar: d.obligationColLastAlert, en: d.obligationColLastAlert },
      accessor: (row: ContractObligationRowView) => row.lastAlertAt ?? "",
      sortable: true,
      render: (row: ContractObligationRowView) =>
        row.lastAlertAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          formatDateTime(row.lastAlertAt, locale)
        ),
    },
    {
      id: "status",
      header: { ar: d.obligationColStatus, en: d.obligationColStatus },
      accessor: (row: ContractObligationRowView) => row.status,
      sortable: true,
      render: (row: ContractObligationRowView) => {
        const label =
          row.status === "ACTIVE"
            ? d.obligationStatusActive
            : row.status === "FULFILLED"
              ? d.obligationStatusFulfilled
              : row.status === "BREACHED"
                ? d.obligationStatusBreached
                : row.status === "TERMINATED"
                  ? d.obligationStatusTerminated
                  : d.obligationStatusExpired;
        return (
          <Badge tone={row.status === "ACTIVE" ? "primary" : "neutral"}>{label}</Badge>
        );
      },
    },
    {
      id: "evidenceRef",
      header: { ar: d.obligationColEvidence, en: d.obligationColEvidence },
      accessor: (row: ContractObligationRowView) => row.evidenceRef ?? "",
      render: (row: ContractObligationRowView) =>
        row.evidenceRef === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">{row.evidenceRef}</span>
        ),
    },
  ];

  const rowActions = [
    {
      id: "status",
      label: d.obligationActStatus,
      onSelect: (row: ContractObligationRowView) => {
        setActRow(row);
        setActStatus(row.status);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.obligationSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.obligationTitle}
        actions={
          <div className="flex items-end gap-2">
            <div className="w-44">
              <Select
                label={d.obligationFilterStatus}
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value ?? "ALL")}
                options={[
                  { value: "ALL", label: d.obligationFilterAll },
                  { value: "ACTIVE", label: "ACTIVE" },
                  { value: "FULFILLED", label: "FULFILLED" },
                  { value: "BREACHED", label: "BREACHED" },
                  { value: "TERMINATED", label: "TERMINATED" },
                  { value: "EXPIRED", label: "EXPIRED" },
                ]}
              />
            </div>
            <div className="w-32">
              <Input
                label={d.obligationFilterDueWithin}
                value={dueWithinDays}
                onValueChange={(value) => setDueWithinDays(value)}
                inputMode="numeric"
              />
            </div>
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              {d.obligationRefreshButton}
            </Button>
            {canManage ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                {d.obligationCreateButton}
              </Button>
            ) : undefined}
          </div>
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...obligations]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.obligationEmptyTitle,
              description: d.obligationEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog (the closed due/recurrence shape + the penalty
          pair). */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.obligationCreateTitle}
      >
        <div className="space-y-3">
          <div className="w-56">
            <Select
              label={d.obligationFieldFamily}
              value={contractFamily}
              onValueChange={(value) =>
                setContractFamily((value ?? "SERVICE") as typeof contractFamily)
              }
              options={[
                { value: "SERVICE", label: "SERVICE" },
                { value: "PURCHASING", label: "PURCHASING" },
                { value: "SUBCONTRACTOR", label: "SUBCONTRACTOR" },
              ]}
            />
          </div>
          <Input
            label={d.obligationFieldContractRef}
            value={contractRef}
            onValueChange={(value) => setContractRef(value)}
            bidiIsolate
          />
          <Input
            label={d.obligationFieldCounterpartyRef}
            value={counterpartyRef}
            onValueChange={(value) => setCounterpartyRef(value)}
            bidiIsolate
          />
          <Textarea
            label={d.obligationFieldDuty}
            value={duty}
            onValueChange={(value) => setDuty(value)}
            rows={2}
          />
          <div>
            <label htmlFor="obligation-due-rule" className="block text-sm font-medium">
              {d.obligationFieldDueRule}
            </label>
            <textarea
              id="obligation-due-rule"
              dir="ltr"
              rows={3}
              className="mt-1 w-full rounded-md border border-subtle bg-surface-card px-3 py-2 font-mono text-xs"
              value={dueRuleText}
              onChange={(event) => setDueRuleText(event.target.value)}
            />
            <p className="mt-1 text-xs text-gray-500">{d.obligationDueRuleHint}</p>
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <Input
                label={d.obligationFieldPenalty}
                value={penaltyExposure}
                onValueChange={(value) => setPenaltyExposure(value)}
                inputMode="decimal"
              />
            </div>
            <div className="w-28">
              <Input
                label={d.obligationFieldPenaltyCurrency}
                value={penaltyCurrency}
                onValueChange={(value) => setPenaltyCurrency(value)}
                mono
              />
            </div>
          </div>
          <Input
            label={d.obligationFieldEvidence}
            value={evidenceRef}
            onValueChange={(value) => setEvidenceRef(value)}
            bidiIsolate
          />
          <Textarea
            label={d.obligationFieldNotes}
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
              {d.obligationCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The status ladder act (the deliberate confirm). */}
      <Dialog
        open={actRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActRow(null);
            setActStatus("");
            setActError(null);
          }
        }}
        title={d.obligationStatusTitle}
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.obligationNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.obligationStatusBody}</p>
          <div className="w-56">
            <Select
              label={d.obligationFieldStatus}
              value={actStatus}
              onValueChange={(value) => setActStatus(value ?? "ACTIVE")}
              options={[
                { value: "ACTIVE", label: "ACTIVE" },
                { value: "FULFILLED", label: "FULFILLED" },
                { value: "BREACHED", label: "BREACHED" },
                { value: "TERMINATED", label: "TERMINATED" },
                { value: "EXPIRED", label: "EXPIRED" },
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
              {d.obligationStatusConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
