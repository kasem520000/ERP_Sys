"use client";

/**
 * PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10) — THE JOBS
 * CONSOLE board (the platform-OPERATOR surface over pg-boss — the queue
 * of record; the engine itself never modified): the queue list with the
 * live per-state counts (the server-rendered board read), the
 * dead-letter inspection per queue (the FAILED rows — loaded on
 * demand), and THE RETRY ACT (POST through the BFF to pg-boss's own
 * retry plan; every act audited on the platform ledger server-side).
 *
 * The act's local effect is the honest mirror: the engine returns the
 * row AS IT STANDS after its own move (`retry` + the bumped budget) —
 * the row leaves the failed list, the board's counts re-fold locally
 * (failed −1, retry +1), and a full refetch stays one click away (the
 * board's own refresh action).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, type DataTableSort } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, formatMessage, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Hand-written wire type (ADR-0003): GET /api/v1/platform/jobs/queues. */
export interface JobsQueueWire {
  name: string;
  retryLimit: number | null;
  retryDelay: number | null;
  retryBackoff: boolean | null;
  expireSeconds: number | null;
  retentionMinutes: number | null;
  deadLetter: string | null;
  createdOn: string;
  updatedOn: string;
  counts: {
    created: number;
    retry: number;
    active: number;
    completed: number;
    cancelled: number;
    failed: number;
  };
}

/** Hand-written wire type: GET /api/v1/platform/jobs/queues/:name/failed
 * (and the retry act's response — the row after the engine's move). */
export interface ConsoleJobWire {
  id: string;
  queue: string;
  state: string;
  priority: number;
  retryLimit: number;
  retryCount: number;
  retryDelay: number;
  retryBackoff: boolean;
  createdOn: string;
  startedOn: string | null;
  completedOn: string | null;
  startAfter: string;
  deadLetter: string | null;
  output: unknown;
  tenantId: string | null;
  correlationId: string | null;
}

/** The engine's failure record rendered as one honest line (never a
 * silent empty cell — `output` is whatever the engine wrote at the
 * failure; a plain string surfaces verbatim, an object/stringified
 * shape falls back to JSON). */
function reasonOf(output: unknown): string {
  if (output === null || output === undefined) return "—";
  if (typeof output === "string") return output;
  const message = (output as { message?: unknown }).message;
  if (typeof message === "string") return message;
  try {
    return JSON.stringify(output);
  } catch {
    return "—";
  }
}

export function JobsConsoleBoard({
  locale,
  queues,
}: {
  locale: Locale;
  queues: readonly JobsQueueWire[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [board, setBoard] = useState<readonly JobsQueueWire[]>(queues);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // The dead-letter inspection state: the selected queue + its FAILED rows.
  const [inspected, setInspected] = useState<string | null>(null);
  const [failedRows, setFailedRows] = useState<readonly ConsoleJobWire[]>([]);
  const [failedSort, setFailedSort] = useState<DataTableSort[]>([]);

  async function refreshBoard(): Promise<void> {
    setBusy("refresh");
    setError(null);
    const result = await bffFetch<readonly JobsQueueWire[]>("platform/jobs/queues");
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoard(result.data);
    setNotice(null);
  }

  async function openFailed(queue: string): Promise<void> {
    setBusy(`inspect:${queue}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<readonly ConsoleJobWire[]>(
      `platform/jobs/queues/${encodeURIComponent(queue)}/failed?limit=200`,
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setFailedRows(result.data);
    setInspected(queue);
  }

  async function retryJob(job: ConsoleJobWire): Promise<void> {
    setBusy(`retry:${job.id}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<ConsoleJobWire>(
      `platform/jobs/queues/${encodeURIComponent(job.queue)}/jobs/${job.id}/retry`,
      { method: "POST" },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    // The honest local mirror of the engine's own move: the row left
    // the failed lane for the retry lane (the response row is the
    // engine's own after-state), and the board's counts re-fold.
    setFailedRows((rows) => rows.filter((row) => row.id !== job.id));
    setBoard((rows) =>
      rows.map((row) =>
        row.name === job.queue
          ? {
              ...row,
              counts: {
                ...row.counts,
                failed: Math.max(0, row.counts.failed - 1),
                retry: row.counts.retry + 1,
              },
            }
          : row,
      ),
    );
    setNotice(formatMessage(d.jobsConsoleRetriedToast, { id: job.id.slice(0, 8) }));
  }

  const queueTable = (
    <Card
      title={d.jobsConsoleQueuesTitle}
      actions={
        <Button
          variant="secondary"
          loading={busy === "refresh"}
          onClick={() => void refreshBoard()}
        >
          {d.jobsConsoleRefresh}
        </Button>
      }
    >
      <DataTable
        columns={[
          {
            id: "name",
            header: activeLocaleHeader(d.jobsConsoleColQueue),
            accessor: (row) => row.name,
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.name}
              </span>
            ),
          },
          {
            id: "created",
            header: activeLocaleHeader(d.jobsConsoleColCreated),
            accessor: (row) => String(row.counts.created),
            sortable: true,
            render: (row) =>
              row.counts.created > 0 ? (
                <Badge tone="primary">{row.counts.created}</Badge>
              ) : (
                <span className="text-muted-foreground">0</span>
              ),
          },
          {
            id: "retry",
            header: activeLocaleHeader(d.jobsConsoleColRetry),
            accessor: (row) => String(row.counts.retry),
            sortable: true,
            render: (row) =>
              row.counts.retry > 0 ? (
                <Badge tone="primary">{row.counts.retry}</Badge>
              ) : (
                <span className="text-muted-foreground">0</span>
              ),
          },
          {
            id: "active",
            header: activeLocaleHeader(d.jobsConsoleColActive),
            accessor: (row) => String(row.counts.active),
            sortable: true,
            render: (row) =>
              row.counts.active > 0 ? (
                <Badge tone="primary">{row.counts.active}</Badge>
              ) : (
                <span className="text-muted-foreground">0</span>
              ),
          },
          {
            id: "completed",
            header: activeLocaleHeader(d.jobsConsoleColCompleted),
            accessor: (row) => String(row.counts.completed),
            sortable: true,
            render: (row) => (
              <span className={row.counts.completed > 0 ? "font-mono text-sm" : "text-muted-foreground"}>
                {row.counts.completed}
              </span>
            ),
          },
          {
            id: "cancelled",
            header: activeLocaleHeader(d.jobsConsoleColCancelled),
            accessor: (row) => String(row.counts.cancelled),
            sortable: true,
            render: (row) => (
              <span className={row.counts.cancelled > 0 ? "font-mono text-sm" : "text-muted-foreground"}>
                {row.counts.cancelled}
              </span>
            ),
          },
          {
            id: "failed",
            header: activeLocaleHeader(d.jobsConsoleColFailed),
            accessor: (row) => String(row.counts.failed),
            sortable: true,
            render: (row) =>
              row.counts.failed > 0 ? (
                <span className="font-mono text-sm font-semibold text-red-700">
                  {row.counts.failed}
                </span>
              ) : (
                <span className="text-muted-foreground">0</span>
              ),
          },
          {
            id: "deadLetter",
            header: activeLocaleHeader(d.jobsConsoleColDeadLetter),
            accessor: (row) => row.deadLetter ?? "—",
            render: (row) =>
              row.deadLetter === null ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <span className="font-mono text-xs" dir="ltr">
                  {row.deadLetter}
                </span>
              ),
          },
        ]}
        rows={[...board]}
        rowKey={(row) => row.name}
        sort={sort}
        onSortChange={setSort}
        rowActions={[
          {
            id: "inspect",
            label: d.jobsConsoleInspectFailed,
            onSelect: (row: JobsQueueWire) => {
              void openFailed(row.name);
            },
          },
        ]}
        empty={{ title: d.jobsConsoleNoQueues }}
      />
    </Card>
  );

  const failedTable = inspected === null ? null : (
    <Card
      title={d.jobsConsoleFailedTitle}
      description={inspected}
      actions={
        <Button variant="secondary" onClick={() => setInspected(null)}>
          {d.jobsConsoleBackToQueues}
        </Button>
      }
    >
      <DataTable
        columns={[
          {
            id: "jobId",
            header: activeLocaleHeader(d.jobsConsoleColJobId),
            accessor: (row) => row.id,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.id.slice(0, 8)}
              </span>
            ),
          },
          {
            id: "tenant",
            header: activeLocaleHeader(d.jobsConsoleColTenant),
            accessor: (row) => row.tenantId ?? "—",
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.tenantId === null ? "—" : row.tenantId.slice(0, 8)}
              </span>
            ),
          },
          {
            id: "attempts",
            header: activeLocaleHeader(d.jobsConsoleColAttempts),
            accessor: (row) => String(row.retryCount),
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.retryCount}/{row.retryLimit}
              </span>
            ),
          },
          {
            id: "failedAt",
            header: activeLocaleHeader(d.jobsConsoleColFailedAt),
            accessor: (row) => row.completedOn ?? row.createdOn,
            sortable: true,
            render: (row) => (
              <span dir="ltr">
                {formatDateTime(row.completedOn ?? row.createdOn, locale)}
              </span>
            ),
          },
          {
            id: "reason",
            header: activeLocaleHeader(d.jobsConsoleColReason),
            accessor: (row) => reasonOf(row.output),
            render: (row) => (
              <span className="block max-w-sm truncate text-xs" title={reasonOf(row.output)}>
                {reasonOf(row.output)}
              </span>
            ),
          },
        ]}
        rows={[...failedRows]}
        rowKey={(row) => row.id}
        sort={failedSort}
        onSortChange={setFailedSort}
        rowActions={[
          {
            id: "retry",
            label: d.jobsConsoleRetryAction,
            onSelect: (row: ConsoleJobWire) => {
              void retryJob(row);
            },
          },
        ]}
        empty={{ title: d.jobsConsoleNoFailed }}
      />
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}
      {busy !== null && busy.startsWith("inspect:") && (
        <p className="text-sm text-muted-foreground">{d.jobsConsoleLoadingFailed}</p>
      )}
      {queueTable}
      {failedTable}
    </div>
  );
}
