"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the retention board
 * (the DATA-SLOT law: the policy rows + the sweep counts render VERBATIM
 * — the policy numbers, the entity classes, the periods; the identifiers
 * render mono dir=ltr, never translated).
 *
 * THE INV-042 LAW: the ANONYMIZE action is the LEDGER-PRESERVING erasure
 * (journal-bearing records stay posted and balanced; only the PII
 * anonymizes); the legal hold is SUPREME (a held policy is untouched by
 * the sweep). The dry-run preview renders the sweep's own honest counts
 * — zero client-side recomputation.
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
import type { RetentionPolicyRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function RetentionBoard({
  locale,
  initialPolicies,
  policiesError,
  canManage,
}: {
  locale: Locale;
  initialPolicies: readonly RetentionPolicyRowView[];
  policiesError: string | null;
  /** governance.retention — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [policies, setPolicies] = useState<readonly RetentionPolicyRowView[]>(initialPolicies);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(policiesError);
  void setNotice;

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [entityClass, setEntityClass] = useState<"partner_contact" | "employee">(
    "partner_contact",
  );
  const [periodMonths, setPeriodMonths] = useState("");
  const [action, setAction] = useState<"ANONYMIZE" | "PURGE">("ANONYMIZE");
  const [notes, setNotes] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The dry-run preview (the sweep's own honest counts).
  const [previewRow, setPreviewRow] = useState<RetentionPoliciesPreviewState | null>(null);

  // The acts.
  const [actRow, setActRow] = useState<RetentionPolicyRowView | null>(null);
  const [actKind, setActKind] = useState<"suspend" | "resume" | "run" | null>(null);
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  // The legal-hold pair (the reason recorded).
  const [holdRow, setHoldRow] = useState<RetentionPolicyRowView | null>(null);
  const [holdKind, setHoldKind] = useState<"hold" | "holdClear" | null>(null);
  const [holdReason, setHoldReason] = useState("");
  const [holdBusy, setHoldBusy] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);

  interface RetentionPoliciesPreviewState {
    policy: RetentionPolicyRowView;
    counts: Record<string, unknown>;
  }

  async function runDry(row: RetentionPolicyRowView): Promise<void> {
    const result = await bffFetch<RetentionPoliciesPreviewState>(
      `governance/retention/${row.id}/dry-run`,
      { method: "POST", body: {} },
    );
    if (!result.ok) {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setPreviewRow(result.data);
    setPolicies((rows) => rows.map((r) => (r.id === row.id ? result.data.policy : r)));
  }

  async function confirmCreate(): Promise<void> {
    const months = Number(periodMonths);
    if (!Number.isInteger(months) || months < 1 || months > 1200) {
      setCreateError(d.retentionErrPeriodInvalid);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<RetentionPolicyRowView>("governance/retention", {
      method: "POST",
      body: {
        entityClass,
        periodMonths: months,
        action,
        ...(notes.trim() === "" ? {} : { notes: notes.trim() }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setPolicies((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setPeriodMonths("");
    setNotes("");
    toast({ tone: "success", title: d.retentionCreateToast });
    router.refresh();
  }

  async function runAct(): Promise<void> {
    if (actRow === null || actKind === null) return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<{ policy: RetentionPolicyRowView }>(
      `governance/retention/${actRow.id}/${actKind}`,
      { method: "POST", body: {} },
    );
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setPolicies((rows) => rows.map((row) => (row.id === result.data.policy.id ? result.data.policy : row)));
    toast({
      tone: "success",
      title:
        actKind === "suspend"
          ? d.retentionSuspendToast
          : actKind === "resume"
            ? d.retentionResumeToast
            : d.retentionRunToast,
    });
    setActRow(null);
    setActKind(null);
    router.refresh();
  }

  async function confirmHold(): Promise<void> {
    if (holdRow === null || holdKind === null) return;
    if (holdKind === "hold" && holdReason.trim().length < 1) {
      setHoldError(d.retentionErrReasonRequired);
      return;
    }
    setHoldBusy(true);
    setHoldError(null);
    const suffix = holdKind === "hold" ? "legal-hold" : "legal-hold/clear";
    const result = await bffFetch<RetentionPolicyRowView>(
      `governance/retention/${holdRow.id}/${suffix}`,
      { method: "POST", body: holdKind === "hold" ? { reason: holdReason.trim() } : {} },
    );
    setHoldBusy(false);
    if (!result.ok) {
      setHoldError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setPolicies((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({
      tone: "success",
      title: holdKind === "hold" ? d.retentionHoldToast : d.retentionHoldClearToast,
    });
    setHoldRow(null);
    setHoldKind(null);
    setHoldReason("");
    router.refresh();
  }

  const columns = [
    {
      id: "policyNo",
      header: { ar: d.retentionColNo, en: d.retentionColNo },
      accessor: (row: RetentionPolicyRowView) => row.policyNo,
      mono: true,
      render: (row: RetentionPolicyRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.policyNo}</span>
      ),
    },
    {
      id: "entityClass",
      header: { ar: d.retentionColEntity, en: d.retentionColEntity },
      accessor: (row: RetentionPolicyRowView) => row.entityClass,
      sortable: true,
      render: (row: RetentionPolicyRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.entityClass}</code>
      ),
    },
    {
      id: "periodMonths",
      header: { ar: d.retentionColPeriod, en: d.retentionColPeriod },
      accessor: (row: RetentionPolicyRowView) => String(row.periodMonths),
      sortable: true,
      render: (row: RetentionPolicyRowView) => (
        <span>
          {row.periodMonths} {d.retentionMonthsUnit}
        </span>
      ),
    },
    {
      id: "action",
      header: { ar: d.retentionColAction, en: d.retentionColAction },
      accessor: (row: RetentionPolicyRowView) => row.action,
      render: (row: RetentionPolicyRowView) => <Badge>{row.action}</Badge>,
    },
    {
      id: "state",
      header: { ar: d.retentionColState, en: d.retentionColState },
      accessor: (row: RetentionPolicyRowView) => (row.active ? "ACTIVE" : "SUSPENDED"),
      sortable: true,
      render: (row: RetentionPolicyRowView) => (
        <div className="flex flex-col gap-1">
          {row.active ? (
            <Badge tone="primary">{d.retentionStateActive}</Badge>
          ) : (
            <Badge>{d.retentionStateSuspended}</Badge>
          )}
          {row.legalHold ? <Badge>{d.retentionLegalHoldBadge}</Badge> : null}
        </div>
      ),
    },
    {
      id: "lastRun",
      header: { ar: d.retentionColLastRun, en: d.retentionColLastRun },
      accessor: (row: RetentionPolicyRowView) => row.lastRunAt ?? "",
      sortable: true,
      render: (row: RetentionPolicyRowView) =>
        row.lastRunAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          formatDateTime(row.lastRunAt, locale)
        ),
    },
    {
      id: "lastDryRun",
      header: { ar: d.retentionColLastDryRun, en: d.retentionColLastDryRun },
      accessor: (row: RetentionPolicyRowView) => row.lastDryRunAt ?? "",
      sortable: true,
      render: (row: RetentionPolicyRowView) =>
        row.lastDryRunAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          formatDateTime(row.lastDryRunAt, locale)
        ),
    },
  ];

  const rowActions = [
    {
      id: "dryRun",
      label: d.retentionActDryRun,
      onSelect: (row: RetentionPolicyRowView) => {
        void runDry(row);
      },
    },
    {
      id: "run",
      label: d.retentionActRun,
      onSelect: (row: RetentionPolicyRowView) => {
        setActRow(row);
        setActKind("run");
      },
    },
    {
      id: "suspend",
      label: d.retentionActSuspend,
      onSelect: (row: RetentionPolicyRowView) => {
        setActRow(row);
        setActKind("suspend");
      },
    },
    {
      id: "resume",
      label: d.retentionActResume,
      onSelect: (row: RetentionPolicyRowView) => {
        setActRow(row);
        setActKind("resume");
      },
    },
    {
      id: "hold",
      label: d.retentionActHold,
      onSelect: (row: RetentionPolicyRowView) => {
        setHoldRow(row);
        setHoldKind("hold");
      },
    },
    {
      id: "holdClear",
      label: d.retentionActHoldClear,
      onSelect: (row: RetentionPolicyRowView) => {
        setHoldRow(row);
        setHoldKind("holdClear");
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.retentionSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.retentionTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.retentionCreateButton}
            </Button>
          ) : undefined
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...policies]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.retentionEmptyTitle,
              description: d.retentionEmptyDescription,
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
        title={d.retentionCreateTitle}
      >
        <div className="space-y-3">
          <div className="w-56">
            <Select
              label={d.retentionFieldEntity}
              value={entityClass}
              onValueChange={(value) =>
                setEntityClass((value ?? "partner_contact") as typeof entityClass)
              }
              options={[
                { value: "partner_contact", label: "partner_contact" },
                { value: "employee", label: "employee" },
              ]}
            />
          </div>
          <Input
            label={d.retentionFieldPeriod}
            value={periodMonths}
            onValueChange={(value) => setPeriodMonths(value)}
            inputMode="numeric"
          />
          <p className="text-xs text-gray-500">{d.retentionPeriodHint}</p>
          <div className="w-56">
            <Select
              label={d.retentionFieldAction}
              value={action}
              onValueChange={(value) => setAction((value ?? "ANONYMIZE") as typeof action)}
              options={[
                { value: "ANONYMIZE", label: d.retentionActionAnonymize },
                { value: "PURGE", label: d.retentionActionPurge },
              ]}
            />
          </div>
          <p className="text-xs text-gray-500">{d.retentionInv042Hint}</p>
          <Textarea
            label={d.retentionFieldNotes}
            value={notes}
            onValueChange={(value) => setNotes(value)}
            rows={3}
          />
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.retentionCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The dry-run preview — the sweep's own honest counts VERBATIM. */}
      <Dialog
        open={previewRow !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewRow(null);
        }}
        title={d.retentionPreviewTitle}
        description={
          previewRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{previewRow.policy.policyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.retentionPreviewBody}</p>
          <pre
            dir="ltr"
            className="max-h-64 overflow-auto rounded-md border border-subtle bg-surface-card p-3 font-mono text-xs text-gray-900"
          >
            {previewRow === null ? "" : JSON.stringify(previewRow.counts, null, 2)}
          </pre>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setPreviewRow(null)}>
              {d.retentionPreviewClose}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The run/suspend/resume confirms. */}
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
          actKind === "run"
            ? d.retentionRunTitle
            : actKind === "suspend"
              ? d.retentionSuspendTitle
              : d.retentionResumeTitle
        }
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.policyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {actKind === "run"
              ? d.retentionRunBody
              : actKind === "suspend"
                ? d.retentionSuspendBody
                : d.retentionResumeBody}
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
              {d.retentionActConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The legal-hold pair (the reason recorded). */}
      <Dialog
        open={holdRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setHoldRow(null);
            setHoldKind(null);
            setHoldError(null);
          }
        }}
        title={holdKind === "hold" ? d.retentionHoldTitle : d.retentionHoldClearTitle}
        description={
          holdRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{holdRow.policyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {holdKind === "hold" ? d.retentionHoldBody : d.retentionHoldClearBody}
          </p>
          {holdKind === "hold" ? (
            <Textarea
              label={d.retentionFieldReason}
              value={holdReason}
              onValueChange={(value) => setHoldReason(value)}
              rows={3}
            />
          ) : null}
          {holdError !== null ? <ErrorNotice>{holdError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setHoldRow(null);
                setHoldKind(null);
                setHoldError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmHold()} loading={holdBusy}>
              {d.retentionHoldConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
