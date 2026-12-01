"use client";

/**
 * PHASE-053 (W-63 — T-14, A-08/D-11) THE CASH-FLOW FORECAST BOARD —
 * the DRAFT working documents assembled from the three feeds (AR/AP
 * aging through the platform's own open-items reads · the recurring
 * schedule at its own cadence · the ACTIVE budgets' cash lines) with
 * the MANUAL adjustments, THE FREEZE (FINAL one-way — the variance
 * read's frozen snapshot) and THE VARIANCE (the FINAL snapshot vs the
 * cash_movements actuals, per bucket + the cumulative walk).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the documents; every
 * act rides the bffFetch client path with the typed-refusal surfaces;
 * the buckets and the variance rows render the fold's own arithmetic
 * VERBATIM — zero client-side recomputation.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, Input, useToast, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ApiErrorBody,
  ForecastDetailView,
  ForecastRow,
  ForecastVarianceView,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedTreasuryError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

function moneyCell(value: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr">
      {value}
    </span>
  );
}

export function TreasuryForecastsBoard({
  locale,
  initialDocuments,
  documentsError,
  canAct,
}: {
  locale: Locale;
  initialDocuments: readonly ForecastRow[] | null;
  documentsError: ApiErrorBody | null;
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(documentsError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [documents, setDocuments] = useState<readonly ForecastRow[] | null>(initialDocuments);

  // The assemble dialog's own state.
  const [assembleOpen, setAssembleOpen] = useState(false);
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [asOf, setAsOf] = useState("");
  const [horizonEnd, setHorizonEnd] = useState("");
  const [note, setNote] = useState("");

  // The detail + the variance dialogs' own state.
  const [detail, setDetail] = useState<ForecastDetailView | null>(null);
  const [variance, setVariance] = useState<ForecastVarianceView | null>(null);

  // The manual-line dialog's own state.
  const [manualTarget, setManualTarget] = useState<ForecastRow | null>(null);
  const [manualDate, setManualDate] = useState("");
  const [manualDirection, setManualDirection] = useState<"INFLOW" | "OUTFLOW">("INFLOW");
  const [manualAmount, setManualAmount] = useState("");
  const [manualRate, setManualRate] = useState("1");

  async function refreshDocuments(): Promise<void> {
    const refreshed = await bffFetch<readonly ForecastRow[]>("treasury/forecasts");
    if (refreshed.ok) {
      setDocuments(refreshed.data);
    }
  }

  async function assemble(): Promise<void> {
    if (name.trim() === "" || asOf === "" || horizonEnd === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const created = await bffFetch<ForecastRow>("treasury/forecasts", {
      method: "POST",
      body: {
        name: name.trim(),
        ...(nameAr.trim() === "" ? {} : { nameAr: nameAr.trim() }),
        asOf,
        horizonEnd,
        ...(note.trim() === "" ? {} : { note: note.trim() }),
      },
    });
    setBusy(false);
    if (!created.ok) {
      setError(created.error);
      return;
    }
    await refreshDocuments();
    setAssembleOpen(false);
    setName("");
    setNameAr("");
    setNote("");
    setNotice(d.treasuryForecastAssembled);
    toast({ tone: "success", title: d.treasuryForecastAssembled });
  }

  async function openDetail(row: ForecastRow): Promise<void> {
    setBusy(true);
    setError(null);
    const view = await bffFetch<ForecastDetailView>(`treasury/forecasts/${row.id}`);
    setBusy(false);
    if (!view.ok) {
      setError(view.error);
      return;
    }
    setDetail(view.data);
  }

  async function openVariance(row: ForecastRow): Promise<void> {
    setBusy(true);
    setError(null);
    const view = await bffFetch<ForecastVarianceView>(`treasury/forecasts/${row.id}/variance`);
    setBusy(false);
    if (!view.ok) {
      setError(view.error);
      return;
    }
    setVariance(view.data);
  }

  async function addManualLine(): Promise<void> {
    if (manualTarget === null || manualDate === "" || manualAmount.trim() === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const added = await bffFetch<unknown>(`treasury/forecasts/${manualTarget.id}/manual-lines`, {
      method: "POST",
      body: {
        bucketDate: manualDate,
        direction: manualDirection,
        amount: manualAmount.trim(),
        exchangeRate: manualRate.trim() === "" ? "1" : manualRate.trim(),
      },
    });
    setBusy(false);
    if (!added.ok) {
      setError(added.error);
      return;
    }
    setManualTarget(null);
    setManualAmount("");
    setNotice(d.treasuryForecastManualAdded);
    if (detail !== null && detail.document.id === manualTarget.id) {
      await openDetail(manualTarget);
    }
  }

  async function finalize(row: ForecastRow): Promise<void> {
    if (!window.confirm(d.treasuryForecastFinalizeConfirm)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const frozen = await bffFetch<ForecastRow>(`treasury/forecasts/${row.id}/finalize`, {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!frozen.ok) {
      setError(frozen.error);
      return;
    }
    await refreshDocuments();
    setNotice(d.treasuryForecastFinalized);
    toast({ tone: "success", title: d.treasuryForecastFinalized });
  }

  async function remove(row: ForecastRow): Promise<void> {
    if (!window.confirm(d.treasuryForecastRemoveConfirm)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const removed = await bffFetch<{ removed: boolean }>(`treasury/forecasts/${row.id}`, {
      method: "DELETE",
    });
    setBusy(false);
    if (!removed.ok) {
      setError(removed.error);
      return;
    }
    await refreshDocuments();
    setNotice(d.treasuryForecastRemoved);
  }

  const localizedError = error === null ? null : localizedTreasuryError(d, error);

  const documentColumns: DataTableColumn<ForecastRow>[] = [
    {
      id: "name",
      header: activeLocaleHeader(d.treasuryForecastName),
      accessor: (row) => row.name,
      render: (row) => <span>{locale === "ar" && row.nameAr !== null ? row.nameAr : row.name}</span>,
    },
    {
      id: "asOf",
      header: activeLocaleHeader(d.treasuryForecastAsOf),
      accessor: (row) => row.asOf,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {formatDateTime(row.asOf, locale)}
        </span>
      ),
    },
    {
      id: "horizonEnd",
      header: activeLocaleHeader(d.treasuryForecastHorizon),
      accessor: (row) => row.horizonEnd,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {formatDateTime(row.horizonEnd, locale)}
        </span>
      ),
    },
    {
      id: "baseCurrency",
      header: activeLocaleHeader(d.accountingColCurrency),
      accessor: (row) => row.baseCurrency,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.baseCurrency}
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => (
        <span
          className={
            row.status === "FINAL"
              ? "rounded-sm border border-success-border bg-success-bg px-1.5 py-0.5 text-xs text-success-text"
              : "rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600"
          }
        >
          {row.status}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex gap-2">
          <Button variant="secondary" onClick={() => void openDetail(row)} disabled={busy}>
            {d.treasuryForecastDetail}
          </Button>
          {row.status === "FINAL" ? (
            <Button variant="secondary" onClick={() => void openVariance(row)} disabled={busy}>
              {d.treasuryForecastVariance}
            </Button>
          ) : null}
          {!canAct ? null : row.status === "DRAFT" ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setManualTarget(row);
                  setManualDate("");
                  setManualAmount("");
                }}
                disabled={busy}
              >
                {d.treasuryForecastAddManual}
              </Button>
              <Button onClick={() => void finalize(row)} disabled={busy}>
                {d.treasuryForecastFinalize}
              </Button>
              <Button variant="secondary" onClick={() => void remove(row)} disabled={busy}>
                {d.accountingCancel}
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];

  const bucketColumns: DataTableColumn<ForecastDetailView["buckets"][number]>[] = [
    {
      id: "bucketDate",
      header: activeLocaleHeader(d.treasuryForecastBucket),
      accessor: (row) => row.bucketDate,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {row.bucketDate}
        </span>
      ),
    },
    {
      id: "inflow",
      header: activeLocaleHeader(d.treasuryForecastInflow),
      accessor: (row) => row.inflowBase,
      render: (row) => moneyCell(row.inflowBase),
    },
    {
      id: "outflow",
      header: activeLocaleHeader(d.treasuryForecastOutflow),
      accessor: (row) => row.outflowBase,
      render: (row) => moneyCell(row.outflowBase),
    },
    {
      id: "net",
      header: activeLocaleHeader(d.accountingIcNet),
      accessor: (row) => row.netBase,
      render: (row) => moneyCell(row.netBase),
    },
    {
      id: "cumulative",
      header: activeLocaleHeader(d.treasuryForecastCumulative),
      accessor: (row) => row.cumulativeBase,
      render: (row) => moneyCell(row.cumulativeBase),
    },
  ];

  const lineColumns: DataTableColumn<ForecastDetailView["lines"][number]>[] = [
    {
      id: "bucketDate",
      header: activeLocaleHeader(d.treasuryForecastBucket),
      accessor: (row) => row.bucketDate,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {row.bucketDate}
        </span>
      ),
    },
    {
      id: "sourceKind",
      header: activeLocaleHeader(d.treasuryForecastSource),
      accessor: (row) => row.sourceKind,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.sourceKind}
        </span>
      ),
    },
    {
      id: "direction",
      header: activeLocaleHeader(d.treasuryForecastDirection),
      accessor: (row) => row.direction,
      render: (row) => (
        <span className={row.direction === "INFLOW" ? "text-success-text" : "text-danger-text"}>
          {row.direction}
        </span>
      ),
    },
    {
      id: "amount",
      header: activeLocaleHeader(d.accountingIcAmount),
      accessor: (row) => row.amount,
      render: (row) => (
        <span>
          {moneyCell(row.amount)}{" "}
          <span className="text-xs text-gray-500" dir="ltr">
            {row.currencyCode}
          </span>
        </span>
      ),
    },
    {
      id: "baseAmount",
      header: activeLocaleHeader(d.accountingIcAmountBase),
      accessor: (row) => row.baseAmount,
      render: (row) => moneyCell(row.baseAmount),
    },
  ];

  const varianceColumns: DataTableColumn<ForecastVarianceView["rows"][number]>[] = [
    {
      id: "bucketDate",
      header: activeLocaleHeader(d.treasuryForecastBucket),
      accessor: (row) => row.bucketDate,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {row.bucketDate}
        </span>
      ),
    },
    {
      id: "forecastNet",
      header: activeLocaleHeader(d.treasuryForecastNet),
      accessor: (row) => row.forecastNetBase,
      render: (row) => moneyCell(row.forecastNetBase),
    },
    {
      id: "actualNet",
      header: activeLocaleHeader(d.treasuryForecastActual),
      accessor: (row) => row.actualNetBase,
      render: (row) => moneyCell(row.actualNetBase),
    },
    {
      id: "variance",
      header: activeLocaleHeader(d.accountingStatementsDelta),
      accessor: (row) => row.varianceBase,
      render: (row) => moneyCell(row.varianceBase),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <Card
        title={d.treasuryForecastHeading}
        actions={
          canAct ? (
            <Button onClick={() => setAssembleOpen(true)} disabled={busy}>
              {d.treasuryForecastAssemble}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={documentColumns}
          rows={[...(documents ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.treasuryForecastEmpty }}
        />
      </Card>

      {assembleOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setAssembleOpen(false);
            }
          }}
          title={d.treasuryForecastAssemble}
        >
          <div className="flex flex-col gap-3">
            <Input label={d.treasuryForecastName} value={name} onValueChange={setName} />
            <Input label={d.accountingDimensionsNameAr} value={nameAr} onValueChange={setNameAr} />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryForecastAsOf}</span>
              <input
                type="date"
                value={asOf}
                onChange={(event) => setAsOf(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryForecastHorizon}</span>
              <input
                type="date"
                value={horizonEnd}
                onChange={(event) => setHorizonEnd(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
              />
            </label>
            <Input label={d.accountingDescription} value={note} onValueChange={setNote} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAssembleOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                onClick={() => void assemble()}
                disabled={busy || name.trim() === "" || asOf === "" || horizonEnd === ""}
              >
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {manualTarget !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setManualTarget(null);
            }
          }}
          title={`${d.treasuryForecastAddManual} — ${manualTarget.name}`}
        >
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryForecastBucket}</span>
              <input
                type="date"
                value={manualDate}
                onChange={(event) => setManualDate(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryForecastDirection}</span>
              <select
                value={manualDirection}
                onChange={(event) => setManualDirection(event.target.value as "INFLOW" | "OUTFLOW")}
                className="rounded-md border border-input bg-background px-3 py-2"
              >
                <option value="INFLOW">{d.treasuryForecastInflow}</option>
                <option value="OUTFLOW">{d.treasuryForecastOutflow}</option>
              </select>
            </label>
            <Input label={d.accountingIcAmount} value={manualAmount} onValueChange={setManualAmount} mono />
            <Input
              label={d.accountingIcRate}
              value={manualRate}
              onValueChange={setManualRate}
              hint={d.treasuryForecastRateHint}
              mono
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setManualTarget(null)}>
                {d.commonCancel}
              </Button>
              <Button
                onClick={() => void addManualLine()}
                disabled={busy || manualDate === "" || manualAmount.trim() === ""}
              >
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {detail !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setDetail(null);
            }
          }}
          title={`${d.treasuryForecastDetail} — ${detail.document.name}`}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs">
                {detail.document.status}
              </span>
              <span className="font-mono text-xs" dir="ltr">
                {`${detail.document.asOf} → ${detail.document.horizonEnd} · ${detail.document.baseCurrency}`}
              </span>
            </p>
            <p className="text-sm">
              {`${d.treasuryForecastOpening}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {detail.openingBase}
              </span>
              {` · ${d.treasuryForecastDiscarded}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {detail.discarded}
              </span>
            </p>
            <p className="text-sm font-medium">{d.treasuryForecastBuckets}</p>
            <DataTable
              columns={bucketColumns}
              rows={[...detail.buckets]}
              rowKey={(row) => row.bucketDate}
              empty={{ title: d.treasuryForecastEmpty }}
            />
            <p className="text-sm font-medium">{d.treasuryForecastLines}</p>
            <DataTable
              columns={lineColumns}
              rows={[...detail.lines]}
              rowKey={(row) => row.id}
              empty={{ title: d.treasuryForecastEmpty }}
            />
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setDetail(null)}>
                {d.commonCancel}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {variance !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setVariance(null);
            }
          }}
          title={`${d.treasuryForecastVariance} — ${variance.document.name}`}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            <DataTable
              columns={varianceColumns}
              rows={[...variance.rows]}
              rowKey={(row) => row.bucketDate}
              empty={{ title: d.treasuryForecastEmpty }}
            />
            <div className="rounded-md border border-subtle p-3 text-sm">
              <p className="flex justify-between">
                <span>{d.treasuryForecastNet}</span>
                {moneyCell(variance.totals.forecastNetBase)}
              </p>
              <p className="mt-1 flex justify-between">
                <span>{d.treasuryForecastActual}</span>
                {moneyCell(variance.totals.actualNetBase)}
              </p>
              <p className="mt-1 flex justify-between font-medium">
                <span>{d.accountingStatementsDelta}</span>
                {moneyCell(variance.totals.varianceBase)}
              </p>
              <p className="mt-1 flex justify-between text-gray-600">
                <span>{d.treasuryForecastCumulative}</span>
                {moneyCell(variance.totals.actualCumulativeBase)}
              </p>
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setVariance(null)}>
                {d.commonCancel}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
