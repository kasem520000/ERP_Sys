"use client";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11) — THE FINOPS
 * CONSOLE board (the platform-OPERATOR surface over the 0194 ingestion
 * register): the allocation board for the picked period (the
 * server-rendered first read; the per-tenant/module views — the
 * shared pool split by the documented four-axis-mean formula,
 * docs/operations/FINOPS.md §3), the evidence page (the register rows
 * in the operator's chosen scope), and THE INGESTION ACT (the
 * documented CSV shape — validation-first, idempotent on the natural
 * key; the server refuses typed BEFORE any row lands on a bad line,
 * and the honest counts come back: lines · inserted · skipped).
 *
 * Permission-gated on platform.finops (the 0060 law: platform_admin
 * only); the nav row carries the platform.ops_console feature key (the
 * W-159 precedent's documented divergence). Every act audited on the
 * platform ledger server-side (`platform.finops.*`).
 */
import { useState, type ReactNode } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Input, type DataTableSort } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Hand-written wire type (ADR-0003): GET /api/v1/platform/finops/allocation. */
export interface FinopsAllocationWire {
  period: string;
  formula: "four-axis-mean";
  sharedPool: { currency: string; cost: string; lines: number }[];
  fleetSize: number;
  rows: {
    tenantId: string;
    name: string;
    weight: string;
    currencies: { currency: string; direct: string; allocated: string; total: string }[];
    modules: { module: string; cost: string }[];
  }[];
}

/** Hand-written wire type: POST /api/v1/platform/finops/ingest. */
export interface FinopsIngestResultWire {
  lines: number;
  inserted: number;
  skipped: number;
  periods: string[];
}

/** Hand-written wire type: GET /api/v1/platform/finops/records. */
export interface FinopsRecordWire {
  id: string;
  tenantId: string | null;
  billingPeriod: string;
  service: string;
  module: string | null;
  costAmount: string;
  currency: string;
  source: string;
  ingestedAt: string;
}

const PERIOD_INPUT_SHAPE = /^\d{4}-(0[1-9]|1[0-2])$/;

function currencyCells(
  d: ReturnType<typeof getDictionary>,
  row: FinopsAllocationWire["rows"][number],
): JSX.Element {
  return (
    <span className="flex flex-col gap-0.5" dir="ltr">
      {row.currencies.length === 0 ? (
        <span className="text-xs text-muted-foreground">—</span>
      ) : (
        row.currencies.map((entry) => (
          <span key={entry.currency} className="font-mono text-xs">
            {entry.total} {entry.currency}
            <span className="text-muted-foreground">
              {" "}({d.finopsConsoleDirect} {entry.direct} · {d.finopsConsoleAllocated} {entry.allocated})
            </span>
          </span>
        ))
      )}
    </span>
  );
}

export function FinopsConsoleBoard({
  locale,
  allocation,
  period: initialPeriod,
}: {
  locale: Locale;
  allocation: FinopsAllocationWire;
  period: string;
}): JSX.Element {
  const d = getDictionary(locale);
  const [board, setBoard] = useState<FinopsAllocationWire>(allocation);
  const [period, setPeriod] = useState(initialPeriod);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // The ingestion act's local state (the operator's own export batch).
  const [source, setSource] = useState("");
  const [csv, setCsv] = useState("");

  // The evidence page's local state (the chosen scope's rows).
  const [records, setRecords] = useState<readonly FinopsRecordWire[] | null>(null);

  async function loadBoard(nextPeriod: string): Promise<void> {
    if (!PERIOD_INPUT_SHAPE.test(nextPeriod)) {
      setError(d.finopsConsolePeriodShape);
      return;
    }
    setBusy(`board:${nextPeriod}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<FinopsAllocationWire>(
      `platform/finops/allocation?period=${encodeURIComponent(nextPeriod)}`,
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoard(result.data);
  }

  async function ingest(): Promise<void> {
    setBusy("ingest");
    setError(null);
    setNotice(null);
    const result = await bffFetch<FinopsIngestResultWire>("platform/finops/ingest", {
      method: "POST",
      body: { source, csv },
    });
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    const outcome = result.data;
    setNotice(
      `${d.finopsConsoleIngestedToast} — ${outcome.lines} / ${d.finopsConsoleIngestedInserted} ${outcome.inserted} / ${d.finopsConsoleIngestedSkipped} ${outcome.skipped}`,
    );
    setSource("");
    setCsv("");
    // The fresh period's board read follows the ingest (the counts the
    // operator just landed, rendered honestly).
    const next = outcome.periods[outcome.periods.length - 1] ?? period;
    setPeriod(next);
    await loadBoard(next);
  }

  async function loadRecords(tenantId: string | null): Promise<void> {
    const scope = tenantId === null ? "" : `&tenantId=${encodeURIComponent(tenantId)}`;
    setBusy(`records:${tenantId ?? "shared"}`);
    setError(null);
    const result = await bffFetch<{ rows: FinopsRecordWire[] }>(
      `platform/finops/records?period=${encodeURIComponent(period)}${scope}&limit=100`,
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRecords(result.data.rows);
  }

  const poolNotice =
    board.sharedPool.length === 0 ? (
      <InfoLine>{d.finopsConsoleNoPool}</InfoLine>
    ) : (
      <div className="flex flex-wrap items-center gap-3">
        {board.sharedPool.map((pool) => (
          <Badge key={pool.currency} tone="neutral">
            <span dir="ltr">
              {pool.cost} {pool.currency} · {pool.lines} {d.finopsConsolePoolLines}
            </span>
          </Badge>
        ))}
      </div>
    );

  const table = (
    <Card
      title={`${d.finopsConsoleBoardTitle} — ${board.period}`}
      actions={
        <span className="flex items-center gap-2">
          <span className="w-28">
            <Input
              id="finops-period"
              label={d.finopsConsolePeriodLabel}
              value={period}
              onValueChange={setPeriod}
            />
          </span>
          <Button
            variant="secondary"
            loading={busy === `board:${period}`}
            onClick={() => void loadBoard(period)}
          >
            {d.finopsConsoleRefresh}
          </Button>
        </span>
      }
    >
      <div className="mb-3 flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">
          {d.finopsConsoleFormula} · {d.finopsConsoleFleet} {board.fleetSize}
        </span>
        {poolNotice}
      </div>
      <DataTable
        columns={[
          {
            id: "tenant",
            header: activeLocaleHeader(d.finopsConsoleColTenant),
            accessor: (row) => row.name,
            sortable: true,
            render: (row) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{row.name}</span>
                <span className="truncate text-xs text-muted-foreground" dir="ltr">
                  {row.tenantId}
                </span>
              </span>
            ),
          },
          {
            id: "weight",
            header: activeLocaleHeader(d.finopsConsoleColWeight),
            accessor: (row) => row.weight,
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.weight}
              </span>
            ),
          },
          {
            id: "costs",
            header: activeLocaleHeader(d.finopsConsoleColCosts),
            accessor: (row) =>
              row.currencies.map((entry) => `${entry.total} ${entry.currency}`).join(" | "),
            sortable: false,
            render: (row) => currencyCells(d, row),
          },
          {
            id: "modules",
            header: activeLocaleHeader(d.finopsConsoleColModules),
            accessor: (row) => row.modules.map((entry) => entry.module).join(" "),
            sortable: false,
            render: (row) => (
              <span className="flex flex-col gap-0.5" dir="ltr">
                {row.modules.length === 0 ? (
                  <span className="text-xs text-muted-foreground">—</span>
                ) : (
                  row.modules.map((entry) => (
                    <span key={entry.module} className="font-mono text-xs">
                      {entry.module}: {entry.cost}
                    </span>
                  ))
                )}
              </span>
            ),
          },
          {
            id: "acts",
            header: activeLocaleHeader(d.finopsConsoleColEvidence),
            accessor: (row) => row.tenantId,
            sortable: false,
            render: (row) => (
              <Button
                variant="secondary"
                loading={busy === `records:${row.tenantId}`}
                onClick={() => void loadRecords(row.tenantId)}
              >
                {d.finopsConsoleEvidenceAction}
              </Button>
            ),
          },
        ]}
        rows={[...board.rows]}
        rowKey={(row) => row.tenantId}
        sort={sort}
        onSortChange={setSort}
        empty={{ title: d.finopsConsoleEmpty }}
      />
    </Card>
  );

  const ingestCard = (
    <Card title={d.finopsConsoleIngestTitle}>
      <div className="flex flex-col gap-3">
        <div className="max-w-72">
          <Input
            id="finops-source"
            label={d.finopsConsoleSourceLabel}
            value={source}
            onValueChange={setSource}
          />
        </div>
        <div>
          <label htmlFor="finops-csv" className="text-sm font-medium">
            {d.finopsConsoleCsvLabel}
          </label>
          <textarea
            id="finops-csv"
            dir="ltr"
            rows={6}
            className="mt-1 w-full rounded-md border border-subtle bg-surface-card px-3 py-2 font-mono text-xs text-gray-900"
            value={csv}
            onChange={(event) => setCsv(event.target.value)}
            placeholder={"billing_period,service,module,tenant_id,cost_amount,currency"}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            loading={busy === "ingest"}
            onClick={() => void ingest()}
          >
            {d.finopsConsoleIngestAction}
          </Button>
          <Button
            variant="secondary"
            loading={busy === "records:shared"}
            onClick={() => void loadRecords(null)}
          >
            {d.finopsConsoleSharedRecordsAction}
          </Button>
        </div>
      </div>
    </Card>
  );

  const recordsCard =
    records === null ? null : (
      <Card title={`${d.finopsConsoleRecordsTitle} — ${period}`}>
        <ol className="flex max-h-72 flex-col gap-2 overflow-y-auto">
          {records.length === 0 ? (
            <li className="text-sm text-muted-foreground">{d.finopsConsoleNoRecords}</li>
          ) : (
            records.map((row) => (
              <li
                key={row.id}
                className="rounded-md border border-subtle bg-surface-card p-2 text-sm"
              >
                <span className="block font-mono text-xs text-gray-500" dir="ltr">
                  {row.billingPeriod} · {row.service} · {row.module ?? "—"} ·{" "}
                  {row.costAmount} {row.currency} · {row.source}
                </span>
                <span className="block text-xs text-muted-foreground" dir="ltr">
                  {row.tenantId ?? d.finopsConsoleSharedLine}
                </span>
              </li>
            ))
          )}
        </ol>
      </Card>
    );

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      {ingestCard}
      {table}
      {recordsCard}
      <p className="max-w-3xl text-xs text-muted-foreground" lang={locale}>
        {d.finopsConsoleFootnote}
      </p>
    </div>
  );
}

function InfoLine({ children }: { children: ReactNode }): JSX.Element {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}
