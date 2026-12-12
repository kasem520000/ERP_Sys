"use client";

/**
 * PHASE-060 (W-185 — T-12, MASTER-PLAN D-13) — the sales-forecast console
 * at /sales/forecasts: the current forecast read rendered VERBATIM (the
 * weighted pipeline — INV-043's shared derivation — BESIDE the trailing
 * 3-closed-months history baseline, never merged) + the per-month
 * baseline cells (the trailing shape with the monthly run-rate) + the
 * per-period snapshot register (the 0202 append-only table) + the
 * snapshot act (the freeze dialog — one row per period; the duplicate
 * renders the honest typed notice, never a silent overwrite).
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  CurrentForecastWire,
  ForecastSnapshotWireRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

function formatMoney(value: string, currency: string, locale: Locale): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(n);
}

export function SalesForecastsConsole({
  locale,
  currency,
  initialCurrent,
  initialSnapshots,
}: {
  locale: Locale;
  currency: string;
  initialCurrent: CurrentForecastWire;
  initialSnapshots: readonly ForecastSnapshotWireRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [current, setCurrent] = useState<CurrentForecastWire>(initialCurrent);
  const [snapshots, setSnapshots] = useState<readonly ForecastSnapshotWireRow[]>(initialSnapshots);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The snapshot dialog (the freeze act — one row per period).
  const [snapOpen, setSnapOpen] = useState(false);
  const [snapYear, setSnapYear] = useState(String(new Date().getUTCFullYear()));
  const [snapMonth, setSnapMonth] = useState(String(new Date().getUTCMonth() + 1));
  const [snapNote, setSnapNote] = useState("");

  const monthsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cell of current.baselineMonths) {
      map.set(cell.month, cell.netTotal);
    }
    return map;
  }, [current.baselineMonths]);

  const monthlyRunRate = useMemo(() => {
    const total = current.baselineMonths.reduce((sum, cell) => sum + Number(cell.netTotal), 0);
    return total / 3;
  }, [current.baselineMonths]);

  async function refresh(): Promise<void> {
    const [currentRes, snapshotsRes] = await Promise.all([
      bffFetch<CurrentForecastWire>("sales/forecasts/current"),
      bffFetch<readonly ForecastSnapshotWireRow[]>("sales/forecasts?limit=100"),
    ]);
    if (currentRes.ok && snapshotsRes.ok) {
      setCurrent(currentRes.data);
      setSnapshots(snapshotsRes.data);
    } else if (!currentRes.ok) {
      setError(localizedApiError(d, currentRes.error));
    } else if (!snapshotsRes.ok) {
      setError(localizedApiError(d, snapshotsRes.error));
    }
  }

  async function submitSnapshot(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<ForecastSnapshotWireRow>("sales/forecasts/snapshot", {
      method: "POST",
      body: {
        periodYear: Number(snapYear),
        periodMonth: snapMonth === "" ? null : Number(snapMonth),
        note: snapNote === "" ? null : snapNote,
      },
    });
    setBusy(false);
    if (!res.ok) {
      // The one-row-per-period law's own honest notice (the register is
      // append-only — the operator reviews the recorded row).
      if (res.error.code === "FORECAST_PERIOD_ALREADY_SNAPSHOTTED") {
        setError(d.salesForecastDuplicateNotice);
      } else {
        setError(localizedApiError(d, res.error));
      }
      return;
    }
    setSnapOpen(false);
    setSnapNote("");
    setNotice(d.salesForecastSnapshottedNotice);
    await refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{d.salesForecastTitle}</h1>
        <div className="flex items-center gap-2">
          <Button
            disabled={busy}
            onClick={() => {
              void refresh();
            }}
          >
            {d.salesForecastRefresh}
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              setSnapOpen(true);
            }}
          >
            {d.salesForecastSnapshotButton}
          </Button>
        </div>
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      {/* THE CURRENT FORECAST — the two numbers side by side (D-13:
          shown BESIDE each other, never merged; the weighted value is
          INV-043's shared derivation rendered verbatim). */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-background p-4 shadow-e1">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{d.salesForecastWeightedLabel}</h2>
            <Badge>{d.salesForecastWeightedBadge}</Badge>
          </div>
          <p className="mt-2 text-2xl font-bold">
            {formatMoney(current.weighted, currency, locale)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {d.salesForecastOpenCountLabel}: {current.openOpportunityCount}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-background p-4 shadow-e1">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{d.salesForecastBaselineLabel}</h2>
            <Badge>{d.salesForecastBaselineBadge}</Badge>
          </div>
          <p className="mt-2 text-2xl font-bold">
            {formatMoney(current.baseline, currency, locale)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {d.salesForecastBaselineWindowLabel}: {current.baselineFrom} … {current.baselineTo}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {d.salesForecastMonthlyAvgLabel}: {formatMoney(monthlyRunRate.toFixed(2), currency, locale)}
          </p>
        </div>
      </div>

      {/* THE TRAILING SHAPE — the per-month baseline cells. */}
      <div className="rounded-xl border border-border bg-background p-4 shadow-e1">
        <h2 className="font-semibold">{d.salesForecastMonthsLabel}</h2>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((index) => {
            const month = current.baselineMonths[index]?.month ?? `—`;
            const netTotal = current.baselineMonths[index]?.netTotal ?? monthsById.get(month) ?? "0";
            return (
              <div key={month} className="rounded-lg border border-border p-3">
                <p className="text-sm text-muted-foreground">{month}</p>
                <p className="mt-1 font-semibold">{formatMoney(netTotal, currency, locale)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {d.salesForecastInvoicesLabel}: {current.baselineMonths[index]?.invoiceCount ?? 0}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* THE SNAPSHOT REGISTER — the append-only per-period freezes. */}
      <div className="overflow-x-auto rounded-xl border border-border bg-background shadow-e1">
        <table className="w-full min-w-160 text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="p-3 text-start font-semibold">{d.salesForecastPeriodLabel}</th>
              <th className="p-3 text-start font-semibold">{d.salesForecastWeightedCol}</th>
              <th className="p-3 text-start font-semibold">{d.salesForecastBaselineCol}</th>
              <th className="p-3 text-start font-semibold">{d.salesForecastOpenCol}</th>
              <th className="p-3 text-start font-semibold">{d.salesForecastAtLabel}</th>
              <th className="p-3 text-start font-semibold">{d.salesForecastNoteCol}</th>
            </tr>
          </thead>
          <tbody>
            {snapshots.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  {d.salesForecastEmpty}
                </td>
              </tr>
            ) : (
              snapshots.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-b-0">
                  <td className="p-3">
                    {row.periodMonth === null
                      ? row.periodYear
                      : `${row.periodYear}-${String(row.periodMonth).padStart(2, "0")}`}
                  </td>
                  <td className="p-3">{formatMoney(row.weightedValue, currency, locale)}</td>
                  <td className="p-3">{formatMoney(row.baselineValue, currency, locale)}</td>
                  <td className="p-3">{row.opportunityCount}</td>
                  <td className="p-3">{row.snapshotAt.slice(0, 16).replace("T", " ")}</td>
                  <td className="p-3">
                    {locale === "ar" ? (row.noteAr ?? row.note ?? "—") : (row.note ?? row.noteAr ?? "—")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={snapOpen} onOpenChange={setSnapOpen} title={d.salesForecastSnapshotTitle}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{d.salesForecastSnapshotHint}</p>
          <Input
            label={d.salesForecastYearLabel}
            value={snapYear}
            onValueChange={setSnapYear}
            inputMode="numeric"
          />
          <Select
            label={d.salesForecastMonthLabel}
            value={snapMonth}
            onValueChange={setSnapMonth}
            options={[
              { value: "", label: d.salesForecastYearly },
              ...Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: String(i + 1),
              })),
            ]}
          />
          <Input
            label={d.salesForecastNoteLabel}
            value={snapNote}
            onValueChange={setSnapNote}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setSnapOpen(false);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button
              disabled={busy || snapYear === ""}
              onClick={() => {
                void submitSnapshot();
              }}
            >
              {d.salesForecastSnapshotSubmit}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
