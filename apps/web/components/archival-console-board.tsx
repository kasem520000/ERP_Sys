"use client";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, dated 2026-12-11) — THE
 * ARCHIVAL CONSOLE board (the platform-OPERATOR surface over the 0194
 * cold-storage policy register): the tenant's job register page (the
 * server-rendered board read), THE POLICY CREATE (the entity class
 * from the documented export catalog + the retention years; the
 * cutoff derived at the DB's own clock), the cancel act (a QUEUED row
 * only — the server refuses typed on any other state), THE ARTIFACT
 * DOWNLOAD (COMPLETED rows only — the restore path's first leg), and
 * THE RESTORE-NOTE ACT (recorded against a byte-verified artifact
 * only — the server reads the sealed bundle back and asserts the
 * SHA-256 before the note lands).
 *
 * THE ARCHIVAL LAW carried visibly: the cold archive is an ADDITIONAL
 * copy — NO act here deletes anything (the INV-042 discipline; the
 * live rows stay untouched; the retention substrate's own classes
 * stay the retention job's).
 *
 * Permission-gated on platform.archival (the 0060 law: platform_admin
 * only); the nav row carries the platform.ops_console feature key (the
 * W-159 precedent's documented divergence). Every act audited on the
 * platform ledger server-side (`platform.archival.*`).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Input, type DataTableSort } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { jobLadderStatusLabel, localizedApiError, statusTone } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Hand-written wire type (ADR-0003): GET /api/v1/platform/archival/jobs/:tenantId. */
export interface ArchivalJobWire {
  id: string;
  tenantId: string;
  jobNo: string;
  entityClass: string;
  retentionYears: number;
  cutoffDate: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  rowsArchived: number | null;
  artifactUri: string | null;
  checksumSha256: string | null;
  restoreNote: string | null;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
  createdBy: string | null;
}

/**
 * THE DOCUMENTED EXPORT CATALOG's class keys (DATA_EXPORT_SCHEMA.md §2 —
 * the twenty-one manifest-v1 classes). A LOCAL CONVENIENCE LIST ONLY:
 * the server's create act is the VALIDATOR (a typed refusal names the
 * catalog — the web list never the law). The doc's own contract; a
 * manifest bump updates this list with its doc row.
 */
const ARCHIVAL_CLASS_OPTIONS = [
  "uoms",
  "credit_terms",
  "price_lists",
  "tax_codes",
  "tenant_settings",
  "branches",
  "uom_conversions",
  "item_categories",
  "items",
  "barcodes",
  "price_list_items",
  "partners",
  "partner_contacts",
  "partner_addresses",
  "fiscal_years",
  "fiscal_periods",
  "cost_centers",
  "accounts",
  "journal_entries",
  "journal_lines",
  "partner_subledger_entries",
] as const;

export function ArchivalConsoleBoard({
  locale,
  tenantId,
  tenantName,
  jobs,
}: {
  locale: Locale;
  tenantId: string;
  tenantName: string;
  jobs: readonly ArchivalJobWire[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [board, setBoard] = useState<readonly ArchivalJobWire[]>(jobs);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // The create act's local state.
  const [entityClass, setEntityClass] = useState<string>(ARCHIVAL_CLASS_OPTIONS[0]);
  const [retentionYears, setRetentionYears] = useState("7");

  // The restore-note act's local state (the picked COMPLETED row).
  const [restoreTarget, setRestoreTarget] = useState<ArchivalJobWire | null>(null);
  const [restoreNote, setRestoreNote] = useState("");

  async function refreshBoard(): Promise<void> {
    setBusy("refresh");
    setError(null);
    const result = await bffFetch<{ rows: ArchivalJobWire[] }>(
      `platform/archival/jobs/${encodeURIComponent(tenantId)}`,
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoard(result.data.rows);
  }

  async function createJob(): Promise<void> {
    setBusy("create");
    setError(null);
    setNotice(null);
    const years = Number(retentionYears);
    const result = await bffFetch<ArchivalJobWire>("platform/archival/jobs", {
      method: "POST",
      body: { tenantId, entityClass, retentionYears: years },
    });
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setNotice(`${d.archivalConsoleCreatedToast} — ${result.data.jobNo}`);
    await refreshBoard();
  }

  async function cancelJob(job: ArchivalJobWire): Promise<void> {
    setBusy(`cancel:${job.id}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<ArchivalJobWire>(
      `platform/archival/jobs/${encodeURIComponent(tenantId)}/${encodeURIComponent(job.id)}/cancel`,
      { method: "POST" },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoard((rows) => rows.map((row) => (row.id === job.id ? result.data : row)));
    setNotice(`${d.archivalConsoleCancelledToast} — ${job.jobNo}`);
  }

  async function downloadJob(job: ArchivalJobWire): Promise<void> {
    setBusy(`download:${job.id}`);
    setError(null);
    const result = await bffFetch<{ url: string }>(
      `platform/archival/jobs/${encodeURIComponent(tenantId)}/${encodeURIComponent(job.id)}/download`,
      { method: "POST" },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    window.open(result.data.url, "_blank", "noopener");
  }

  async function recordRestore(job: ArchivalJobWire, note: string): Promise<void> {
    setBusy(`restore:${job.id}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<ArchivalJobWire>(
      `platform/archival/jobs/${encodeURIComponent(tenantId)}/${encodeURIComponent(job.id)}/restore-note`,
      { method: "POST", body: { note } },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoard((rows) => rows.map((row) => (row.id === job.id ? result.data : row)));
    setRestoreTarget(null);
    setRestoreNote("");
    setNotice(`${d.archivalConsoleRestoreToast} — ${job.jobNo}`);
  }

  const createCard = (
    <Card title={`${d.archivalConsoleCreateTitle} — ${tenantName}`}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48">
          <label htmlFor="archival-class" className="text-sm font-medium">
            {d.archivalConsoleClassLabel}
          </label>
          <select
            id="archival-class"
            className="mt-1 w-full rounded-md border border-subtle bg-surface-card px-3 py-2 text-sm text-gray-900"
            value={entityClass}
            onChange={(event) => setEntityClass(event.target.value)}
          >
            {ARCHIVAL_CLASS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <div className="w-28">
          <Input
            id="archival-years"
            label={d.archivalConsoleYearsLabel}
            value={retentionYears}
            onValueChange={setRetentionYears}
          />
        </div>
        <Button variant="primary" loading={busy === "create"} onClick={() => void createJob()}>
          {d.archivalConsoleCreateAction}
        </Button>
      </div>
    </Card>
  );

  const table = (
    <Card
      title={d.archivalConsoleBoardTitle}
      actions={
        <Button
          variant="secondary"
          loading={busy === "refresh"}
          onClick={() => void refreshBoard()}
        >
          {d.archivalConsoleRefresh}
        </Button>
      }
    >
      <DataTable
        columns={[
          {
            id: "jobNo",
            header: activeLocaleHeader(d.archivalConsoleColJobNo),
            accessor: (row) => row.jobNo,
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.jobNo}
              </span>
            ),
          },
          {
            id: "entityClass",
            header: activeLocaleHeader(d.archivalConsoleColClass),
            accessor: (row) => row.entityClass,
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.entityClass}
              </span>
            ),
          },
          {
            id: "years",
            header: activeLocaleHeader(d.archivalConsoleColYears),
            accessor: (row) => String(row.retentionYears),
            sortable: true,
          },
          {
            id: "cutoff",
            header: activeLocaleHeader(d.archivalConsoleColCutoff),
            accessor: (row) => row.cutoffDate,
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.cutoffDate}
              </span>
            ),
          },
          {
            id: "status",
            header: activeLocaleHeader(d.archivalConsoleColStatus),
            accessor: (row) => row.status,
            sortable: true,
            render: (row) => (
              <Badge tone={statusTone(row.status)}>{jobLadderStatusLabel(d, row.status)}</Badge>
            ),
          },
          {
            id: "rows",
            header: activeLocaleHeader(d.archivalConsoleColRows),
            accessor: (row) => String(row.rowsArchived ?? "—"),
            sortable: true,
          },
          {
            id: "acts",
            header: activeLocaleHeader(d.archivalConsoleColActs),
            accessor: (row) => row.id,
            sortable: false,
            render: (row) => (
              <span className="flex flex-wrap items-center gap-1">
                {row.status === "QUEUED" ? (
                  <Button
                    variant="secondary"
                    loading={busy === `cancel:${row.id}`}
                    onClick={() => void cancelJob(row)}
                  >
                    {d.archivalConsoleCancelAction}
                  </Button>
                ) : null}
                {row.status === "COMPLETED" ? (
                  <>
                    <Button
                      variant="secondary"
                      loading={busy === `download:${row.id}`}
                      onClick={() => void downloadJob(row)}
                    >
                      {d.archivalConsoleDownloadAction}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setRestoreTarget(row);
                        setRestoreNote("");
                      }}
                    >
                      {d.archivalConsoleRestoreAction}
                    </Button>
                  </>
                ) : null}
                {row.status === "FAILED" && row.error !== null ? (
                  <span className="max-w-64 truncate font-mono text-xs text-danger-text" dir="ltr">
                    {row.error}
                  </span>
                ) : null}
              </span>
            ),
          },
        ]}
        rows={[...board]}
        rowKey={(row) => row.id}
        sort={sort}
        onSortChange={setSort}
        empty={{ title: d.archivalConsoleEmpty }}
      />
      {restoreTarget !== null ? (
        <div className="mt-4 flex flex-col gap-3 rounded-md border border-default bg-surface-sunken p-4">
          <h3 className="text-md font-semibold">
            {d.archivalConsoleRestoreTitle} —{" "}
            <span dir="ltr" className="font-mono text-xs">
              {restoreTarget.jobNo}
            </span>
          </h3>
          <p className="text-xs text-muted-foreground">{d.archivalConsoleRestoreHint}</p>
          <div className="min-w-60 flex-1">
            <Input
              id="archival-restore-note"
              label={d.archivalConsoleRestoreNoteLabel}
              value={restoreNote}
              onValueChange={setRestoreNote}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              loading={busy === `restore:${restoreTarget.id}`}
              onClick={() => void recordRestore(restoreTarget, restoreNote)}
            >
              {d.archivalConsoleRestoreConfirm}
            </Button>
            <Button variant="secondary" onClick={() => setRestoreTarget(null)}>
              {d.statusConsoleCloseForm}
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      {createCard}
      {table}
      <p className="max-w-3xl text-xs text-muted-foreground" lang={locale}>
        {d.archivalConsoleFootnote}
      </p>
    </div>
  );
}
