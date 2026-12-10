"use client";

/**
 * PHASE-059 (W-161 — T-09, CR-29/PL-08, dated 2026-12-10) — THE SANDBOX
 * LIFECYCLE CONSOLE board (the platform-OPERATOR surface over the 0060
 * SANDBOX plane): every sandbox tenant with its live state (the
 * server-rendered board read), the expiry axes, and the sweep's own
 * evidence badges — `expired` + `demoDataPurged` (the demo-data-purge
 * record on the platform audit ledger; the honest state machine: an
 * expired sandbox can be suspended-but-not-purged when the
 * migration-scope credential is unset — the destructive path never
 * runs on the app pool, and the board says exactly that, never a
 * silently refreshed row).
 *
 * READS ONLY: the expiry seam is the pg-boss scheduled lane
 * (infrastructure/sandbox-expiry.job.ts — the 0112 isolate class),
 * never a console button; the 040 provisioning plane stands untouched
 * (no extend act is bound; the console observes, the sweep acts).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, type DataTableSort } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError, localizedStatus, statusTone } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Hand-written wire type (ADR-0003): GET /api/v1/platform/sandboxes. */
export interface SandboxRowWire {
  tenantId: string;
  name: string;
  status: string;
  expiresAt: string;
  maxUsers: number | null;
  ownerEmail: string | null;
  templateKey: string | null;
  createdAt: string;
  expired: boolean;
  demoDataPurged: boolean;
}

export function SandboxesConsoleBoard({
  locale,
  sandboxes,
}: {
  locale: Locale;
  sandboxes: readonly SandboxRowWire[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [board, setBoard] = useState<readonly SandboxRowWire[]>(sandboxes);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refreshBoard(): Promise<void> {
    setBusy(true);
    setError(null);
    const result = await bffFetch<readonly SandboxRowWire[]>("platform/sandboxes");
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoard(result.data);
  }

  const headNotice = error !== null ? <ErrorNotice>{error}</ErrorNotice> : null;

  const table = (
    <Card
      title={d.sandboxesConsoleBoardTitle}
      actions={
        <Button variant="secondary" loading={busy} onClick={() => void refreshBoard()}>
          {d.sandboxesConsoleRefresh}
        </Button>
      }
    >
      <DataTable
        columns={[
          {
            id: "name",
            header: activeLocaleHeader(d.sandboxesConsoleColName),
            accessor: (row) => row.name,
            sortable: true,
            render: (row) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{row.name}</span>
                <span className="truncate text-xs text-muted-foreground" dir="ltr">
                  {row.ownerEmail ?? "—"}
                </span>
              </span>
            ),
          },
          {
            id: "status",
            header: activeLocaleHeader(d.sandboxesConsoleColStatus),
            accessor: (row) => row.status,
            sortable: true,
            render: (row) => (
              <Badge tone={statusTone(row.status)}>{localizedStatus(d, row.status)}</Badge>
            ),
          },
          {
            id: "expiry",
            header: activeLocaleHeader(d.sandboxesConsoleColExpiry),
            accessor: (row) => row.expiresAt,
            sortable: true,
            render: (row) => (
              <span dir="ltr" className={row.expired ? "text-danger-text" : undefined}>
                {formatDateTime(row.expiresAt, locale)}
              </span>
            ),
          },
          {
            id: "maxUsers",
            header: activeLocaleHeader(d.sandboxesConsoleColMaxUsers),
            accessor: (row) => String(row.maxUsers ?? "—"),
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.maxUsers ?? "—"}
              </span>
            ),
          },
          {
            id: "template",
            header: activeLocaleHeader(d.sandboxesConsoleColTemplate),
            accessor: (row) => row.templateKey ?? "—",
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.templateKey ?? "—"}
              </span>
            ),
          },
          {
            id: "state",
            header: activeLocaleHeader(d.sandboxesConsoleColState),
            accessor: (row) => (row.expired ? "expired" : "live") + (row.demoDataPurged ? "+purged" : ""),
            render: (row) => (
              <span className="flex flex-wrap items-center gap-1">
                {row.expired ? (
                  <Badge tone="neutral">{d.sandboxesConsoleExpiredBadge}</Badge>
                ) : null}
                {row.demoDataPurged ? (
                  <Badge tone="primary">{d.sandboxesConsolePurgedBadge}</Badge>
                ) : null}
                {!row.expired && !row.demoDataPurged ? (
                  <span className="text-xs text-muted-foreground">{d.sandboxesConsoleLiveRow}</span>
                ) : null}
              </span>
            ),
          },
        ]}
        rows={[...board]}
        rowKey={(row) => row.tenantId}
        sort={sort}
        onSortChange={setSort}
        empty={{ title: d.sandboxesConsoleEmpty }}
      />
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {headNotice}
      {table}
      <p className="max-w-3xl text-xs text-muted-foreground" lang={locale}>
        {d.sandboxesConsoleFootnote}
      </p>
    </div>
  );
}
