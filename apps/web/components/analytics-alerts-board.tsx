"use client";

/**
 * PHASE-057 (W-127 — T-12, CR-27): the report-alerts board — the
 * threshold-conditions register's own face:
 *
 * - THE REGISTER (the DATA-SLOT law): the RA- rows render VERBATIM — the
 *   dataset/measure condition (the closed-catalog ids), the operator +
 *   the threshold (the wire numeric string — ADR-0009, never a float),
 *   the channels, the dedupe window, the honest last-fire evidence
 *   (lastFiredAt + lastValue);
 * - THE PAUSE/RESUME act — the honest PATCH active axis;
 * - THE EVALUATE act — the manual trigger through the SAME evaluateAlert
 *   the every-five-minutes sweep rides (the dataset's own aggregation →
 *   the breach test → the dedupe window → the inbox entry + the channel
 *   notifications); the outcome renders honestly (OK_NO_BREACH / FIRED /
 *   DEDUPED / the typed failure);
 * - THE DELETE act — the register's own honest delete.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Dialog, useToast, type DataTableSort } from "@erp/ui";

import { bffFetch } from "../lib/client-api";
import { formatDateTime } from "../lib/messages";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { AlertEvalOutcomeView, ReportAlertView } from "../lib/api-types";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

const OPERATOR_KEYS: Record<string, "analyticsAlertsOperatorGt" | "analyticsAlertsOperatorGte" | "analyticsAlertsOperatorLt" | "analyticsAlertsOperatorLte"> = {
  gt: "analyticsAlertsOperatorGt",
  gte: "analyticsAlertsOperatorGte",
  lt: "analyticsAlertsOperatorLt",
  lte: "analyticsAlertsOperatorLte",
};

const STATUS_KEYS: Record<string, "analyticsAlertsEvalOk" | "analyticsAlertsEvalFired" | "analyticsAlertsEvalDeduped"> = {
  OK_NO_BREACH: "analyticsAlertsEvalOk",
  FIRED: "analyticsAlertsEvalFired",
  DEDUPED: "analyticsAlertsEvalDeduped",
};

export function AnalyticsAlertsBoard({
  locale,
  alerts,
  canManage,
}: {
  locale: Locale;
  alerts: readonly ReportAlertView[];
  /** analytics.alerts — the manage acts' gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();

  const [rows, setRows] = useState<readonly ReportAlertView[]>(alerts);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [evalOutcome, setEvalOutcome] = useState<AlertEvalOutcomeView | null>(null);
  const [deleting, setDeleting] = useState<ReportAlertView | null>(null);

  async function toggleActive(row: ReportAlertView): Promise<void> {
    setBusyId(row.id);
    try {
      const result = await bffFetch<ReportAlertView>(`analytics/alerts/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !row.active }),
      });
      if (result.ok) {
        setRows((current) => current.map((r) => (r.id === row.id ? result.data : r)));
        toast({
          tone: "success",
          title: result.data.active ? d.analyticsAlertsResumed : d.analyticsAlertsPaused,
        });
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function evaluate(row: ReportAlertView): Promise<void> {
    setBusyId(row.id);
    try {
      const result = await bffFetch<AlertEvalOutcomeView>(`analytics/alerts/${row.id}/evaluate`, {
        method: "POST",
      });
      if (result.ok) {
        setEvalOutcome(result.data);
        // The honest fire record re-reads the register row (lastFiredAt +
        // lastValue ride the register — never recomputed here).
        const refreshed = await bffFetch<{ alerts: readonly ReportAlertView[] }>("analytics/alerts");
        if (refreshed.ok) {
          setRows(refreshed.data.alerts);
        }
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function removeAlert(): Promise<void> {
    if (deleting === null) return;
    setBusyId(deleting.id);
    try {
      const result = await bffFetch<void>(`analytics/alerts/${deleting.id}`, {
        method: "DELETE",
      });
      if (result.ok) {
        setRows((current) => current.filter((r) => r.id !== deleting.id));
        toast({ tone: "success", title: d.analyticsAlertsDeleted });
        setDeleting(null);
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  /** The honest outcome label (the typed failure classes render verbatim
   * — never a silent zero). */
  function evalOutcomeNode(status: string): JSX.Element {
    const key = STATUS_KEYS[status];
    if (key !== undefined) {
      return <p className="text-sm">{d[key]}</p>;
    }
    return <p className="text-sm" dir="ltr">{status}</p>;
  }

  const columns = [
    {
      id: "alertNo",
      header: { ar: d.analyticsAlertsColNo, en: d.analyticsAlertsColNo },
      accessor: (row: ReportAlertView) => row.alertNo,
      render: (row: ReportAlertView) => (
        <span dir="ltr" className="font-mono text-xs">{row.alertNo}</span>
      ),
    },
    {
      id: "name",
      header: { ar: d.analyticsAlertsColName, en: d.analyticsAlertsColName },
      accessor: (row: ReportAlertView) => row.name,
    },
    {
      id: "condition",
      header: { ar: d.analyticsAlertsColCondition, en: d.analyticsAlertsColCondition },
      accessor: (row: ReportAlertView) => `${row.datasetId}.${row.measureId}`,
      render: (row: ReportAlertView) => (
        <div className="flex flex-col">
          <span dir="ltr" className="font-mono text-xs">
            {row.datasetId}.{row.measureId}
          </span>
          <span className="text-xs">
            {d[OPERATOR_KEYS[row.operator] ?? "analyticsAlertsOperatorGt"]}{" "}
            <span dir="ltr" className="font-mono">{row.threshold}</span>
          </span>
        </div>
      ),
    },
    {
      id: "channels",
      header: { ar: d.analyticsAlertsColChannels, en: d.analyticsAlertsColChannels },
      accessor: (row: ReportAlertView) => row.channels.join(","),
      render: (row: ReportAlertView) => (
        <span dir="ltr" className="font-mono text-xs">{row.channels.join(" + ")}</span>
      ),
    },
    {
      id: "dedupe",
      header: { ar: d.analyticsAlertsColDedupe, en: d.analyticsAlertsColDedupe },
      accessor: (row: ReportAlertView) => String(row.dedupeWindowMinutes),
      render: (row: ReportAlertView) => (
        <span className="text-xs">
          {d.analyticsAlertsDedupeWindow} {row.dedupeWindowMinutes}
        </span>
      ),
    },
    {
      id: "active",
      header: { ar: d.analyticsAlertsColActive, en: d.analyticsAlertsColActive },
      accessor: (row: ReportAlertView) => String(row.active),
      render: (row: ReportAlertView) =>
        row.active ? (
          <Badge tone="primary">{d.analyticsAlertsActive}</Badge>
        ) : (
          <Badge>{d.analyticsAlertsPausedBadge}</Badge>
        ),
    },
    {
      id: "lastFired",
      header: { ar: d.analyticsAlertsColLastFired, en: d.analyticsAlertsColLastFired },
      accessor: (row: ReportAlertView) => row.lastFiredAt ?? "",
      sortable: true,
      render: (row: ReportAlertView) => (
        <div className="flex flex-col">
          {row.lastFiredAt === null ? (
            <span className="text-muted-foreground text-xs">—</span>
          ) : (
            <>
              <span className="text-xs">{formatDateTime(row.lastFiredAt, locale)}</span>
              {row.lastValue !== null && (
                <span dir="ltr" className="font-mono text-xs">{row.lastValue}</span>
              )}
            </>
          )}
        </div>
      ),
    },
    {
      id: "createdAt",
      header: { ar: d.analyticsAlertsColCreatedAt, en: d.analyticsAlertsColCreatedAt },
      accessor: (row: ReportAlertView) => row.createdAt,
      sortable: true,
      render: (row: ReportAlertView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = canManage
    ? [
        {
          id: "toggle",
          label: d.analyticsAlertsToggle,
          onSelect: (row: ReportAlertView) => void toggleActive(row),
        },
        {
          id: "evaluate",
          label: d.analyticsAlertsEvaluateAction,
          onSelect: (row: ReportAlertView) => void evaluate(row),
        },
        {
          id: "delete",
          label: d.analyticsAlertsDeleteAction,
          onSelect: (row: ReportAlertView) => setDeleting(row),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {notice !== null && <ErrorNotice>{notice}</ErrorNotice>}
      <Card title={d.analyticsAlertsTitle} description={d.analyticsAlertsSubtitle}>
        <DataTable
          columns={columns}
          rows={[...rows]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={rowActions}
          empty={{
            title: d.analyticsAlertsEmptyTitle,
            description: d.analyticsAlertsEmptyDescription,
          }}
        />
      </Card>

      {/* -- THE EVALUATE OUTCOME dialog (the honest result) ------------ */}
      <Dialog
        open={evalOutcome !== null}
        onOpenChange={(open) => {
          if (!open) setEvalOutcome(null);
        }}
        title={d.analyticsAlertsEvalTitle}
      >
        {evalOutcome !== null && (
          <div className="space-y-3">
            <p className="text-sm" dir="ltr">
              <span className="font-mono">{evalOutcome.alertNo}</span>
            </p>
            {evalOutcomeNode(evalOutcome.status)}
            <div className="flex justify-end gap-2">
              <Button onClick={() => setEvalOutcome(null)}>{d.commonConfirm}</Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* -- the delete confirm ----------------------------------------- */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={d.analyticsAlertsDeleteTitle}
      >
        <p className="text-sm">{d.analyticsAlertsDeleteBody}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            {d.commonCancel}
          </Button>
          <Button variant="danger" disabled={busyId !== null} onClick={() => void removeAlert()}>
            {d.analyticsAlertsDeleteConfirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
