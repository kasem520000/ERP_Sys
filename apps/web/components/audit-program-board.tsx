"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the internal-audit
 * board (the DATA-SLOT law: the register rows render VERBATIM — the
 * IA-YYYY-NNNNNN record numbers, the CAPA refs, the periods; the
 * identifiers render mono dir=ltr, never translated).
 *
 * THE ONE-REGISTER LAW (D-14): the PROGRAM/ENGAGEMENT/FINDING kinds
 * share the one register (the kind column + the kind-aware status
 * ladders); the findings are evidence — the disposition rides the ladder
 * (OPEN → IN_PROGRESS → CLOSED), never a delete.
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
import type { AuditRecordRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function AuditProgramBoard({
  locale,
  initialRecords,
  recordsError,
  canManage,
}: {
  locale: Locale;
  initialRecords: readonly AuditRecordRowView[];
  recordsError: string | null;
  /** governance.audit — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [records, setRecords] = useState<readonly AuditRecordRowView[]>(initialRecords);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(recordsError);

  // The kind filter (the register's own query).
  const [kindFilter, setKindFilter] = useState("ALL");

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [kind, setKind] = useState<"PROGRAM" | "ENGAGEMENT" | "FINDING">("PROGRAM");
  const [parentId, setParentId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [severity, setSeverity] = useState<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | "">("");
  const [capaRef, setCapaRef] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The status ladder act (the kind-aware transition).
  const [actRow, setActRow] = useState<AuditRecordRowView | null>(null);
  const [actStatus, setActStatus] = useState<string>("");
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const suffix = kindFilter === "ALL" ? "" : `?kind=${kindFilter}`;
    const result = await bffFetch<readonly AuditRecordRowView[]>(`governance/audit${suffix}`);
    if (result.ok) {
      setRecords(result.data);
      setNotice(null);
    } else {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function confirmCreate(): Promise<void> {
    if (title.trim().length < 1) {
      setCreateError(d.errorsValidation);
      return;
    }
    if (periodStart.trim() !== "" && periodEnd.trim() === "") {
      setCreateError(d.auditProgramErrPeriodPair);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<AuditRecordRowView>("governance/audit", {
      method: "POST",
      body: {
        kind,
        ...(parentId.trim() === "" ? {} : { parentId: parentId.trim() }),
        title: title.trim(),
        ...(description.trim() === "" ? {} : { description: description.trim() }),
        ...(periodStart.trim() === ""
          ? {}
          : { periodStart: periodStart.trim(), periodEnd: periodEnd.trim() }),
        ...(severity === "" ? {} : { severity }),
        ...(capaRef.trim() === "" ? {} : { capaRef: capaRef.trim() }),
        ...(targetDate.trim() === "" ? {} : { targetDate: targetDate.trim() }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRecords((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setTitle("");
    setDescription("");
    setParentId("");
    setPeriodStart("");
    setPeriodEnd("");
    setSeverity("");
    setCapaRef("");
    setTargetDate("");
    toast({ tone: "success", title: d.auditProgramCreateToast });
    router.refresh();
  }

  async function confirmStatus(): Promise<void> {
    if (actRow === null || actStatus === "") return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<AuditRecordRowView>(`governance/audit/${actRow.id}/status`, {
      method: "POST",
      body: { status: actStatus },
    });
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRecords((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.auditProgramStatusToast });
    setActRow(null);
    setActStatus("");
    router.refresh();
  }

  const columns = [
    {
      id: "recordNo",
      header: { ar: d.auditProgramColNo, en: d.auditProgramColNo },
      accessor: (row: AuditRecordRowView) => row.recordNo,
      mono: true,
      render: (row: AuditRecordRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.recordNo}</span>
      ),
    },
    {
      id: "kind",
      header: { ar: d.auditProgramColKind, en: d.auditProgramColKind },
      accessor: (row: AuditRecordRowView) => row.kind,
      sortable: true,
      render: (row: AuditRecordRowView) => <Badge>{row.kind}</Badge>,
    },
    {
      id: "title",
      header: { ar: d.auditProgramColTitle, en: d.auditProgramColTitle },
      accessor: (row: AuditRecordRowView) => row.title,
      sortable: true,
    },
    {
      id: "severity",
      header: { ar: d.auditProgramColSeverity, en: d.auditProgramColSeverity },
      accessor: (row: AuditRecordRowView) => row.severity ?? "",
      sortable: true,
      render: (row: AuditRecordRowView) =>
        row.severity === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <Badge>{row.severity}</Badge>
        ),
    },
    {
      id: "status",
      header: { ar: d.auditProgramColStatus, en: d.auditProgramColStatus },
      accessor: (row: AuditRecordRowView) =>
        row.kind === "FINDING" ? (row.findingStatus ?? "") : (row.programStatus ?? ""),
      sortable: true,
      render: (row: AuditRecordRowView) => {
        const status =
          row.kind === "FINDING"
            ? row.findingStatus === "OPEN"
              ? d.auditProgramStatusOpen
              : row.findingStatus === "IN_PROGRESS"
                ? d.auditProgramStatusInProgress
                : row.findingStatus === "CLOSED"
                  ? d.auditProgramStatusClosed
                  : null
            : row.programStatus === "PLANNED"
              ? d.auditProgramStatusPlanned
              : row.programStatus === "ACTIVE"
                ? d.auditProgramStatusActive
                : row.programStatus === "COMPLETED"
                  ? d.auditProgramStatusCompleted
                  : row.programStatus === "CANCELLED"
                    ? d.auditProgramStatusCancelled
                    : null;
        return status === null ? <span className="text-gray-500">—</span> : <Badge>{status}</Badge>;
      },
    },
    {
      id: "capaRef",
      header: { ar: d.auditProgramColCapa, en: d.auditProgramColCapa },
      accessor: (row: AuditRecordRowView) => row.capaRef ?? "",
      render: (row: AuditRecordRowView) =>
        row.capaRef === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <code dir="ltr" className="font-mono text-xs">{row.capaRef}</code>
        ),
    },
    {
      id: "targetDate",
      header: { ar: d.auditProgramColTarget, en: d.auditProgramColTarget },
      accessor: (row: AuditRecordRowView) => row.targetDate ?? "",
      sortable: true,
      render: (row: AuditRecordRowView) =>
        row.targetDate === null ? <span className="text-gray-500">—</span> : row.targetDate,
    },
  ];

  const rowActions = [
    {
      id: "status",
      label: d.auditProgramActStatus,
      onSelect: (row: AuditRecordRowView) => {
        setActRow(row);
        setActStatus(
          row.kind === "FINDING" ? (row.findingStatus ?? "OPEN") : (row.programStatus ?? "PLANNED"),
        );
      },
    },
  ];

  const statusOptions =
    actRow === null || actRow.kind !== "FINDING"
      ? [
          { value: "PLANNED", label: d.auditProgramStatusPlanned },
          { value: "ACTIVE", label: d.auditProgramStatusActive },
          { value: "COMPLETED", label: d.auditProgramStatusCompleted },
          { value: "CANCELLED", label: d.auditProgramStatusCancelled },
        ]
      : [
          { value: "OPEN", label: d.auditProgramStatusOpen },
          { value: "IN_PROGRESS", label: d.auditProgramStatusInProgress },
          { value: "CLOSED", label: d.auditProgramStatusClosed },
        ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.auditProgramSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.auditProgramTitle}
        actions={
          <div className="flex items-end gap-2">
            <div className="w-44">
              <Select
                label={d.auditProgramFilterKind}
                value={kindFilter}
                onValueChange={(value) => setKindFilter(value ?? "ALL")}
                options={[
                  { value: "ALL", label: d.auditProgramFilterAll },
                  { value: "PROGRAM", label: "PROGRAM" },
                  { value: "ENGAGEMENT", label: "ENGAGEMENT" },
                  { value: "FINDING", label: "FINDING" },
                ]}
              />
            </div>
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              {d.auditProgramRefreshButton}
            </Button>
            {canManage ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                {d.auditProgramCreateButton}
              </Button>
            ) : undefined}
          </div>
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...records]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.auditProgramEmptyTitle,
              description: d.auditProgramEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog (the one register's kind-aware floors). */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.auditProgramCreateTitle}
      >
        <div className="space-y-3">
          <div className="w-56">
            <Select
              label={d.auditProgramFieldKind}
              value={kind}
              onValueChange={(value) => setKind((value ?? "PROGRAM") as typeof kind)}
              options={[
                { value: "PROGRAM", label: "PROGRAM" },
                { value: "ENGAGEMENT", label: "ENGAGEMENT" },
                { value: "FINDING", label: "FINDING" },
              ]}
            />
          </div>
          {kind !== "PROGRAM" ? (
            <Input
              label={d.auditProgramFieldParent}
              value={parentId}
              onValueChange={(value) => setParentId(value)}
              bidiIsolate
            />
          ) : null}
          <Input
            label={d.auditProgramFieldTitle}
            value={title}
            onValueChange={(value) => setTitle(value)}
          />
          <Textarea
            label={d.auditProgramFieldDescription}
            value={description}
            onValueChange={(value) => setDescription(value)}
            rows={3}
          />
          {kind === "PROGRAM" ? (
            <div className="flex gap-3">
              <div className="flex-1">
                <Input
                  label={d.auditProgramFieldPeriodStart}
                  value={periodStart}
                  onValueChange={(value) => setPeriodStart(value)}
                  bidiIsolate
                />
              </div>
              <div className="flex-1">
                <Input
                  label={d.auditProgramFieldPeriodEnd}
                  value={periodEnd}
                  onValueChange={(value) => setPeriodEnd(value)}
                  bidiIsolate
                />
              </div>
            </div>
          ) : null}
          {kind !== "PROGRAM" ? (
            <div className="w-56">
              <Select
                label={d.auditProgramFieldSeverity}
                value={severity}
                onValueChange={(value) => setSeverity((value ?? "") as typeof severity)}
                options={[
                  { value: "", label: "—" },
                  { value: "LOW", label: "LOW" },
                  { value: "MEDIUM", label: "MEDIUM" },
                  { value: "HIGH", label: "HIGH" },
                  { value: "CRITICAL", label: "CRITICAL" },
                ]}
              />
            </div>
          ) : null}
          {kind === "FINDING" ? (
            <div className="flex gap-3">
              <div className="flex-1">
                <Input
                  label={d.auditProgramFieldCapa}
                  value={capaRef}
                  onValueChange={(value) => setCapaRef(value)}
                  bidiIsolate
                />
              </div>
              <div className="flex-1">
                <Input
                  label={d.auditProgramFieldTarget}
                  value={targetDate}
                  onValueChange={(value) => setTargetDate(value)}
                  bidiIsolate
                />
              </div>
            </div>
          ) : null}
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.auditProgramCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The status ladder act (the kind-aware transition — the deliberate
          act). */}
      <Dialog
        open={actRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActRow(null);
            setActStatus("");
            setActError(null);
          }
        }}
        title={d.auditProgramStatusTitle}
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.recordNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.auditProgramStatusBody}</p>
          <div className="w-56">
            <Select
              label={d.auditProgramFieldStatus}
              value={actStatus}
              onValueChange={(value) => setActStatus(value ?? "")}
              options={statusOptions}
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
              {d.auditProgramStatusConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
