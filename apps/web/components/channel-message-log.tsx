"use client";

/**
 * PHASE-062 (W-220 — T-12; UX-09 — the user-visible integration logs):
 * THE CHANNEL MESSAGE LOG — the 041 outbound ledger's own read-only
 * window inside the settings/communications hub: every send is a row
 * (status, provider, attempts, the retry schedule, the last error),
 * surfacing channel health without leaving the app. The ANALYST path
 * stays the reporting module's delivery-log report (the registry
 * contract — the same ledger, a different window, never a duplicate).
 *
 * READ-ONLY BY CONSTRUCTION: no write affordance renders (the ledger's
 * own law — no app-role DELETE; the retries ride the worker sweep).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { ErrorNotice } from "./notices";
import { LastUpdatedStamp, useLastUpdated } from "./last-updated-stamp";
import { activeLocaleHeader } from "./table-header";

export interface ChannelMessageRow {
  readonly id: string;
  readonly channel: string;
  readonly status: string;
  readonly recipient: string;
  readonly module: string;
  readonly templateKey: string;
  readonly locale: string;
  readonly subject: string | null;
  readonly provider: string | null;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly nextAttemptAt: string | null;
  readonly lastError: string | null;
  readonly sentAt: string | null;
  readonly deliveredAt: string | null;
  readonly createdAt: string;
}

export type MessageStatusFilter = "" | "QUEUED" | "SENT" | "DELIVERED" | "FAILED";

function statusTone(status: string): "neutral" | "primary" {
  // The Badge component's own two-tone vocabulary (the status text
  // carries the FAILED distinction — the last-error column colors it).
  return status === "DELIVERED" ? "primary" : "neutral";
}

export function ChannelMessageLog({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly ChannelMessageRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<MessageStatusFilter>("");
  const lastUpdated = useLastUpdated();

  const load = useCallback(
    async (filter: MessageStatusFilter): Promise<void> => {
      const search = new URLSearchParams({ limit: "100" });
      if (filter !== "") {
        search.set("status", filter);
      }
      const result = await bffFetch<readonly ChannelMessageRow[]>(
        `communication/messages?${search.toString()}`,
      );
      if (!result.ok) {
        setError(localizedApiError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setError(null);
      lastUpdated.stamp();
      setRows(result.data);
    },
    [d, lastUpdated.stamp],
  );

  useEffect(() => {
    void load(statusFilter);
  }, [statusFilter, load]);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-gray-600">{d.commLogsHint}</p>
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      <div className="flex flex-wrap items-center gap-2">
        {(["", "QUEUED", "SENT", "DELIVERED", "FAILED"] as const).map((value) => (
          <Button
            key={value || "all"}
            size="sm"
            variant={statusFilter === value ? "primary" : "secondary"}
            onClick={() => {
              setStatusFilter(value);
            }}
          >
            {value === ""
              ? d.commLogsFilterAll
              : value === "QUEUED"
                ? d.commLogsStatusQueued
                : value === "SENT"
                  ? d.commLogsStatusSent
                  : value === "DELIVERED"
                    ? d.commLogsStatusDelivered
                    : d.commLogsStatusFailed}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={() => void load(statusFilter)}>
          {d.notificationsRefresh}
        </Button>
        <LastUpdatedStamp at={lastUpdated.at} label={d.lastUpdatedLabel} locale={locale} />
      </div>
      <DataTable
        columns={[
          {
            id: "createdAt",
            header: activeLocaleHeader(d.commLogsColAt),
            accessor: (row) => row.createdAt,
            render: (row) => (
              <span dir="ltr" className="font-mono text-xs">
                {formatDateTime(row.createdAt, locale)}
              </span>
            ),
          },
          {
            id: "channel",
            header: activeLocaleHeader(d.commLogsColChannel),
            accessor: (row) => row.channel,
          },
          {
            id: "status",
            header: activeLocaleHeader(d.commLogsColStatus),
            accessor: (row) => row.status,
            render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge>,
          },
          {
            id: "recipient",
            header: activeLocaleHeader(d.commLogsColRecipient),
            accessor: (row) => row.recipient,
            render: (row) => (
              <span dir="ltr" className="font-mono text-xs">
                {row.recipient}
              </span>
            ),
          },
          {
            id: "module",
            header: activeLocaleHeader(d.commLogsColModule),
            accessor: (row) => row.module,
          },
          {
            id: "attempts",
            header: activeLocaleHeader(d.commLogsColAttempts),
            accessor: (row) => String(row.attempts),
            numeric: true,
            render: (row) => `${row.attempts}/${row.maxAttempts}`,
          },
          {
            id: "sentAt",
            header: activeLocaleHeader(d.commLogsColSentAt),
            accessor: (row) => row.sentAt ?? "",
            render: (row) =>
              row.sentAt === null ? (
                <span className="text-gray-500">—</span>
              ) : (
                <span dir="ltr" className="font-mono text-xs">
                  {formatDateTime(row.sentAt, locale)}
                </span>
              ),
          },
          {
            id: "lastError",
            header: activeLocaleHeader(d.commLogsColLastError),
            accessor: (row) => row.lastError ?? "",
            render: (row) =>
              row.lastError === null ? (
                <span className="text-gray-500">—</span>
              ) : (
                <span title={row.lastError} className="text-xs text-danger-700">
                  {row.lastError.slice(0, 48)}
                  {row.lastError.length > 48 ? "…" : ""}
                </span>
              ),
          },
        ]}
        rows={[...(rows ?? [])]}
        rowKey={(row) => row.id}
        loading={rows === null}
        empty={{ title: d.commLogsEmpty }}
      />
    </div>
  );
}
