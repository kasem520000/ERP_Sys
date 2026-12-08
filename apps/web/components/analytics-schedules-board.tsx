"use client";

/**
 * PHASE-057 (W-127 — T-12, CR-27): the scheduled-delivery board — the
 * cron register's own face (THE F-7 CLOSURE's demo-of-record surface):
 *
 * - THE REGISTER (the DATA-SLOT law): the SC- rows render VERBATIM — the
 *   cron axis (mono), the delivery channels, the format/locale, the
 *   honest last-run evidence (lastStatus/lastError), the next-run arm;
 * - THE PAUSE/RESUME act — the honest PATCH active axis (no dedicated
 *   route: the register's own boolean, re-armed through the SAME update
 *   seam the W-120 register rides);
 * - THE FIRE act — the manual trigger through the SAME fireSchedule the
 *   sweep rides (run → artifact → the 041 dispatch); the result dialog
 *   renders the per-recipient delivery evidence (the F-7 ledger's own
 *   rows);
 * - THE DELETE act — the register's own honest delete.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Dialog, useToast, type DataTableSort } from "@erp/ui";

import { bffFetch } from "../lib/client-api";
import { formatDateTime } from "../lib/messages";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ReportScheduleView,
  ScheduleFireResultView,
} from "../lib/api-types";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function AnalyticsSchedulesBoard({
  locale,
  schedules,
  definitionNames,
  canManage,
}: {
  locale: Locale;
  schedules: readonly ReportScheduleView[];
  /** The definition-name map (best-effort — the mono id renders when the
   * caller lacks the builder register's read). */
  definitionNames: Record<string, string>;
  /** analytics.schedules — the manage acts' gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();

  const [rows, setRows] = useState<readonly ReportScheduleView[]>(schedules);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fireResult, setFireResult] = useState<ScheduleFireResultView | null>(null);
  const [deleting, setDeleting] = useState<ReportScheduleView | null>(null);

  function definitionLabel(row: ReportScheduleView): JSX.Element {
    const name = definitionNames[row.definitionId];
    return name !== undefined ? (
      <span>{name}</span>
    ) : (
      <span dir="ltr" className="font-mono text-xs">{row.definitionId}</span>
    );
  }

  async function toggleActive(row: ReportScheduleView): Promise<void> {
    setBusyId(row.id);
    try {
      const result = await bffFetch<ReportScheduleView>(`analytics/schedules/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !row.active }),
      });
      if (result.ok) {
        setRows((current) => current.map((r) => (r.id === row.id ? result.data : r)));
        toast({
          tone: "success",
          title: result.data.active ? d.analyticsSchedulesResumed : d.analyticsSchedulesPaused,
        });
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function fire(row: ReportScheduleView): Promise<void> {
    setBusyId(row.id);
    try {
      const result = await bffFetch<ScheduleFireResultView>(
        `analytics/schedules/${row.id}/fire`,
        { method: "POST" },
      );
      if (result.ok) {
        setFireResult(result.data);
        toast({ tone: "success", title: d.analyticsSchedulesFired });
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function removeSchedule(): Promise<void> {
    if (deleting === null) return;
    setBusyId(deleting.id);
    try {
      const result = await bffFetch<void>(`analytics/schedules/${deleting.id}`, {
        method: "DELETE",
      });
      if (result.ok) {
        setRows((current) => current.filter((r) => r.id !== deleting.id));
        toast({ tone: "success", title: d.analyticsSchedulesDeleted });
        setDeleting(null);
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  function statusLabel(row: ReportScheduleView): JSX.Element {
    if (row.lastStatus === "OK") {
      return <Badge tone="primary">{d.analyticsSchedulesLastOk}</Badge>;
    }
    if (row.lastStatus === "FAILED") {
      return <Badge>{d.analyticsSchedulesLastFailed}</Badge>;
    }
    if (row.lastStatus === "SKIPPED") {
      return <Badge>{d.analyticsSchedulesLastSkipped}</Badge>;
    }
    return <span className="text-muted-foreground text-xs">—</span>;
  }

  const columns = [
    {
      id: "scheduleNo",
      header: { ar: d.analyticsSchedulesColNo, en: d.analyticsSchedulesColNo },
      accessor: (row: ReportScheduleView) => row.scheduleNo,
      render: (row: ReportScheduleView) => (
        <span dir="ltr" className="font-mono text-xs">{row.scheduleNo}</span>
      ),
    },
    {
      id: "name",
      header: { ar: d.analyticsSchedulesColName, en: d.analyticsSchedulesColName },
      accessor: (row: ReportScheduleView) => row.name,
    },
    {
      id: "definition",
      header: { ar: d.analyticsSchedulesColDefinition, en: d.analyticsSchedulesColDefinition },
      accessor: (row: ReportScheduleView) => definitionNames[row.definitionId] ?? row.definitionId,
      render: definitionLabel,
    },
    {
      id: "cron",
      header: { ar: d.analyticsSchedulesColCron, en: d.analyticsSchedulesColCron },
      accessor: (row: ReportScheduleView) => `${row.cronExpr} ${row.timezone}`,
      render: (row: ReportScheduleView) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.cronExpr} · {row.timezone}
        </span>
      ),
    },
    {
      id: "channels",
      header: { ar: d.analyticsSchedulesColChannels, en: d.analyticsSchedulesColChannels },
      accessor: (row: ReportScheduleView) => row.channels.join(","),
      render: (row: ReportScheduleView) => (
        <span dir="ltr" className="font-mono text-xs">{row.channels.join(" + ")}</span>
      ),
    },
    {
      id: "format",
      header: { ar: d.analyticsSchedulesColFormat, en: d.analyticsSchedulesColFormat },
      accessor: (row: ReportScheduleView) => `${row.format}/${row.locale}`,
      render: (row: ReportScheduleView) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.format} · {row.locale}
        </span>
      ),
    },
    {
      id: "active",
      header: { ar: d.analyticsSchedulesColActive, en: d.analyticsSchedulesColActive },
      accessor: (row: ReportScheduleView) => String(row.active),
      render: (row: ReportScheduleView) =>
        row.active ? (
          <Badge tone="primary">{d.analyticsSchedulesActive}</Badge>
        ) : (
          <Badge>{d.analyticsSchedulesPausedBadge}</Badge>
        ),
    },
    {
      id: "lastRun",
      header: { ar: d.analyticsSchedulesColLastRun, en: d.analyticsSchedulesColLastRun },
      accessor: (row: ReportScheduleView) => row.lastRunAt ?? "",
      sortable: true,
      render: (row: ReportScheduleView) => (
        <div className="flex flex-col gap-1">
          {row.lastRunAt === null ? (
            <span className="text-muted-foreground text-xs">—</span>
          ) : (
            <>
              <span className="text-xs">{formatDateTime(row.lastRunAt, locale)}</span>
              {statusLabel(row)}
              {row.lastError !== null && (
                <span className="text-danger-text text-xs" dir="ltr">{row.lastError}</span>
              )}
            </>
          )}
        </div>
      ),
    },
    {
      id: "nextRunAt",
      header: { ar: d.analyticsSchedulesColNextRun, en: d.analyticsSchedulesColNextRun },
      accessor: (row: ReportScheduleView) => row.nextRunAt,
      sortable: true,
      render: (row: ReportScheduleView) => (
        <span className="text-xs">{formatDateTime(row.nextRunAt, locale)}</span>
      ),
    },
  ];

  const rowActions = canManage
    ? [
        {
          id: "toggle",
          label: d.analyticsSchedulesToggle,
          onSelect: (row: ReportScheduleView) => void toggleActive(row),
        },
        {
          id: "fire",
          label: d.analyticsSchedulesFireAction,
          onSelect: (row: ReportScheduleView) => void fire(row),
        },
        {
          id: "delete",
          label: d.analyticsSchedulesDeleteAction,
          onSelect: (row: ReportScheduleView) => setDeleting(row),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {notice !== null && <ErrorNotice>{notice}</ErrorNotice>}
      <Card
        title={d.analyticsSchedulesTitle}
        description={d.analyticsSchedulesSubtitle}
      >
        <DataTable
          columns={columns}
          rows={[...rows]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={rowActions}
          empty={{
            title: d.analyticsSchedulesEmptyTitle,
            description: d.analyticsSchedulesEmptyDescription,
          }}
        />
      </Card>

      {/* -- THE FIRE RESULT dialog (the F-7 delivery evidence) --------- */}
      <Dialog
        open={fireResult !== null}
        onOpenChange={(open) => {
          if (!open) setFireResult(null);
        }}
        title={d.analyticsSchedulesFireTitle}
      >
        {fireResult !== null && (
          <div className="space-y-3">
            <p className="text-sm">
              {fireResult.status === "SUCCEEDED"
                ? d.analyticsSchedulesFireOk
                : d.analyticsSchedulesFireFailed}
            </p>
            <p className="text-muted-foreground text-xs" dir="ltr">
              run: <span className="font-mono">{fireResult.runId}</span>
            </p>
            {fireResult.delivery !== null && (
              <>
                <p className="text-sm font-medium">{d.analyticsSchedulesDeliveryTitle}</p>
                <ul className="space-y-2">
                  {fireResult.delivery.recipients.map((entry, index) => (
                    <li
                      key={`${entry.userId}-${entry.channel}-${index}`}
                      className="rounded-md border border-subtle px-3 py-2"
                    >
                      <p className="flex flex-wrap items-center gap-2 text-xs">
                        <span dir="ltr" className="font-mono">{entry.channel}</span>
                        <Badge>{entry.status}</Badge>
                        {entry.bodyUrl !== null && (
                          <a
                            href={entry.bodyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                          >
                            {d.analyticsSchedulesDeliveryBody}
                          </a>
                        )}
                      </p>
                      {entry.error !== null && (
                        <p className="text-danger-text mt-1 text-xs" dir="ltr">{entry.error}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button onClick={() => setFireResult(null)}>{d.commonConfirm}</Button>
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
        title={d.analyticsSchedulesDeleteTitle}
      >
        <p className="text-sm">{d.analyticsSchedulesDeleteBody}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            {d.commonCancel}
          </Button>
          <Button variant="danger" disabled={busyId !== null} onClick={() => void removeSchedule()}>
            {d.analyticsSchedulesDeleteConfirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
