"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the SoD matrix
 * board (the DATA-SLOT law: the SD-YYYY-NNNNNN rule numbers, the role
 * keys, the exception entries render VERBATIM — the identifiers render
 * mono dir=ltr, never translated).
 *
 * THE SELF-APPROVAL LAW: the conflict rules go beyond SELF_APPROVAL_
 * BLOCKED — the configurable role-pair matrix; the exception path
 * records the approver/reason/expiry (the time-boxed exception, never a
 * rule edit).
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
  Textarea,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { SodRuleRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function SodBoard({
  locale,
  initialRules,
  rulesError,
  canManage,
}: {
  locale: Locale;
  initialRules: readonly SodRuleRowView[];
  rulesError: string | null;
  /** governance.sod — the matrix family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [rules, setRules] = useState<readonly SodRuleRowView[]>(initialRules);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(rulesError);
  void setNotice;

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [roleA, setRoleA] = useState("");
  const [roleB, setRoleB] = useState("");
  const [severity, setSeverity] = useState<"BLOCKING" | "WARNING">("BLOCKING");
  const [description, setDescription] = useState("");
  const [compensatingControl, setCompensatingControl] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The exception grant dialog (the approver/reason/expiry record).
  const [exceptionRow, setExceptionRow] = useState<SodRuleRowView | null>(null);
  const [approverId, setApproverId] = useState("");
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [exceptionBusy, setExceptionBusy] = useState(false);
  const [exceptionError, setExceptionError] = useState<string | null>(null);

  // The exceptions viewer (the rule's own recorded entries).
  const [viewRow, setViewRow] = useState<SodRuleRowView | null>(null);

  async function confirmCreate(): Promise<void> {
    if (name.trim().length < 1 || roleA.trim().length < 2 || roleB.trim().length < 2) {
      setCreateError(d.errorsValidation);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<SodRuleRowView>("governance/sod/rules", {
      method: "POST",
      body: {
        name: name.trim(),
        roleA: roleA.trim(),
        roleB: roleB.trim(),
        severity,
        ...(description.trim() === "" ? {} : { description: description.trim() }),
        ...(compensatingControl.trim() === ""
          ? {}
          : { compensatingControl: compensatingControl.trim() }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRules((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setName("");
    setRoleA("");
    setRoleB("");
    setDescription("");
    setCompensatingControl("");
    toast({ tone: "success", title: d.sodCreateToast });
    router.refresh();
  }

  async function confirmException(): Promise<void> {
    if (exceptionRow === null) return;
    if (approverId.trim().length < 20 || reason.trim().length < 1 || expiresAt.trim().length < 10) {
      setExceptionError(d.sodErrExceptionInvalid);
      return;
    }
    setExceptionBusy(true);
    setExceptionError(null);
    const result = await bffFetch<SodRuleRowView>(
      `governance/sod/rules/${exceptionRow.id}/exceptions`,
      {
        method: "POST",
        body: {
          approverId: approverId.trim(),
          reason: reason.trim(),
          expiresAt: expiresAt.trim(),
        },
      },
    );
    setExceptionBusy(false);
    if (!result.ok) {
      setExceptionError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRules((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.sodExceptionToast });
    setExceptionRow(null);
    setApproverId("");
    setReason("");
    setExpiresAt("");
    router.refresh();
  }

  const columns = [
    {
      id: "ruleNo",
      header: { ar: d.sodColNo, en: d.sodColNo },
      accessor: (row: SodRuleRowView) => row.ruleNo,
      mono: true,
      render: (row: SodRuleRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.ruleNo}</span>
      ),
    },
    {
      id: "name",
      header: { ar: d.sodColName, en: d.sodColName },
      accessor: (row: SodRuleRowView) => row.name,
      sortable: true,
    },
    {
      id: "rolePair",
      header: { ar: d.sodColRoles, en: d.sodColRoles },
      accessor: (row: SodRuleRowView) => `${row.roleA}/${row.roleB}`,
      render: (row: SodRuleRowView) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.roleA} × {row.roleB}
        </span>
      ),
    },
    {
      id: "severity",
      header: { ar: d.sodColSeverity, en: d.sodColSeverity },
      accessor: (row: SodRuleRowView) => row.severity,
      sortable: true,
      render: (row: SodRuleRowView) => (
        <Badge tone={row.severity === "BLOCKING" ? "primary" : "neutral"}>{row.severity}</Badge>
      ),
    },
    {
      id: "exceptions",
      header: { ar: d.sodColExceptions, en: d.sodColExceptions },
      accessor: (row: SodRuleRowView) => String(row.exceptions.length),
      sortable: true,
      render: (row: SodRuleRowView) =>
        row.exceptions.length === 0 ? (
          <span className="text-gray-500">—</span>
        ) : (
          <Badge>{row.exceptions.length}</Badge>
        ),
    },
    {
      id: "active",
      header: { ar: d.sodColActive, en: d.sodColActive },
      accessor: (row: SodRuleRowView) => (row.active ? "1" : ""),
      sortable: true,
      render: (row: SodRuleRowView) =>
        row.active ? <Badge tone="primary">{d.sodActive}</Badge> : <Badge>{d.sodInactive}</Badge>,
    },
  ];

  const rowActions = [
    {
      id: "viewExceptions",
      label: d.sodActViewExceptions,
      onSelect: (row: SodRuleRowView) => {
        setViewRow(row);
      },
    },
    {
      id: "exception",
      label: d.sodActException,
      onSelect: (row: SodRuleRowView) => {
        setExceptionRow(row);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.sodSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.sodTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.sodCreateButton}
            </Button>
          ) : undefined
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...rules]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.sodEmptyTitle,
              description: d.sodEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog (the configurable role-pair matrix). */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.sodCreateTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.sodFieldName}
            value={name}
            onValueChange={(value) => setName(value)}
          />
          <div className="flex gap-3">
            <div className="flex-1">
              <Input
                label={d.sodFieldRoleA}
                value={roleA}
                onValueChange={(value) => setRoleA(value)}
                mono
              />
            </div>
            <div className="flex-1">
              <Input
                label={d.sodFieldRoleB}
                value={roleB}
                onValueChange={(value) => setRoleB(value)}
                mono
              />
            </div>
          </div>
          <p className="text-xs text-gray-500">{d.sodRoleKeysHint}</p>
          <div className="w-44">
            <label className="block text-sm font-medium">{d.sodFieldSeverity}</label>
            <select
              className="mt-1 w-44 rounded-md border border-subtle bg-surface-card px-3 py-2 text-sm"
              value={severity}
              onChange={(event) => setSeverity(event.target.value as typeof severity)}
            >
              <option value="BLOCKING">BLOCKING</option>
              <option value="WARNING">WARNING</option>
            </select>
          </div>
          <Textarea
            label={d.sodFieldDescription}
            value={description}
            onValueChange={(value) => setDescription(value)}
            rows={3}
          />
          <Textarea
            label={d.sodFieldCompensating}
            value={compensatingControl}
            onValueChange={(value) => setCompensatingControl(value)}
            rows={2}
          />
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.sodCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The exceptions viewer — the rule's own recorded entries VERBATIM. */}
      <Dialog
        open={viewRow !== null}
        onOpenChange={(open) => {
          if (!open) setViewRow(null);
        }}
        title={d.sodExceptionsTitle}
        description={
          viewRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{viewRow.ruleNo}</span>
          )
        }
      >
        <div className="space-y-3">
          {viewRow !== null && viewRow.exceptions.length === 0 ? (
            <p className="text-sm text-gray-600">{d.sodNoExceptions}</p>
          ) : null}
          {viewRow?.exceptions.map((entry, index) => (
            <div
              key={`${entry.approverId}-${index}`}
              className="rounded-md border border-subtle bg-surface-card p-3"
            >
              <div className="flex flex-col gap-1">
                <code dir="ltr" className="font-mono text-xs">
                  {entry.approverId.slice(0, 8)}
                </code>
                <span className="text-sm text-gray-700">{entry.reason}</span>
                <span className="text-xs text-gray-500">
                  {d.sodExceptionExpires} {entry.expiresAt}
                </span>
              </div>
            </div>
          ))}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setViewRow(null)}>
              {d.sodExceptionsClose}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The exception grant dialog (the approver/reason/expiry record). */}
      <Dialog
        open={exceptionRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setExceptionRow(null);
            setExceptionError(null);
          }
        }}
        title={d.sodExceptionTitle}
        description={
          exceptionRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{exceptionRow.ruleNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.sodExceptionBody}</p>
          <Input
            label={d.sodFieldApprover}
            value={approverId}
            onValueChange={(value) => setApproverId(value)}
            bidiIsolate
          />
          <Textarea
            label={d.sodFieldReason}
            value={reason}
            onValueChange={(value) => setReason(value)}
            rows={3}
          />
          <Input
            label={d.sodFieldExpires}
            value={expiresAt}
            onValueChange={(value) => setExpiresAt(value)}
            bidiIsolate
          />
          <p className="text-xs text-gray-500">{d.sodExpiresHint}</p>
          {exceptionError !== null ? <ErrorNotice>{exceptionError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setExceptionRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmException()} loading={exceptionBusy}>
              {d.sodExceptionConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
