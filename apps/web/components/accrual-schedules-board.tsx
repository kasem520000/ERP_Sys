"use client";

/**
 * PHASE-068 (W-330 — T-12, D-12) — THE ALLOCATION-SCHEDULE WORKSPACE
 * (the plan's own shape: "the schedule workspace — the register + the
 * grid + the run act"): the W-320/W-321/W-322/W-323 engines' web seat
 * over the standing api family routes — THE REGISTER (the schedule
 * rows with their rule + amount + window + posting state) + THE PERIOD
 * GRID (the append-only slices with their per-period amounts + the
 * posted journal links) + THE PROGRESS FOLD (the released-vs-remaining
 * read — the balance reports' own feed) + THE PERIOD-RUN ACT (the
 * tenant + period sweep through the standing engine — each due slice
 * posts exactly once; the replay is the BR-117 typed rejection, the
 * concurrent double-fire the graceful skip). Every figure the
 * engine's own read VERBATIM — never a number re-derived.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  AllocationPeriodRunResult,
  AllocationProgress,
  AllocationScheduleLineRow,
  AllocationScheduleRow,
} from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<AllocationScheduleRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  ACTIVE: "bg-success-weak text-success-text",
  COMPLETED: "bg-info-weak text-info-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

/** THE REGISTER'S OWN STATUS LADDER localized (the row's own facts; the
 * boards never re-derive a state the API didn't send). */
function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: AllocationScheduleRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.acrStatusDraft;
    case "ACTIVE":
      return d.acrStatusActive;
    case "COMPLETED":
      return d.acrStatusCompleted;
    case "RETIRED":
      return d.acrStatusRetired;
  }
}

const PERIOD_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function AccrualSchedulesBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly AllocationScheduleRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [lines, setLines] = useState<readonly AllocationScheduleLineRow[] | null>(null);
  const [progress, setProgress] = useState<AllocationProgress | null>(null);
  const [gridError, setGridError] = useState<string | null>(null);
  const [runPeriod, setRunPeriod] = useState<string>("");
  const [runResult, setRunResult] = useState<AllocationPeriodRunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [runBusy, setRunBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly AllocationScheduleRow[]>(
      "accounting/allocation-schedules",
    );
    if (result.ok) {
      setRows(result.data);
      setError(null);
    } else {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** THE GRID + PROGRESS READ — the selection drives the engine's own
   * reads (the append-only slices + the released-vs-remaining fold). */
  const loadGrid = useCallback(
    async (id: string) => {
      if (id === "") {
        setLines(null);
        setProgress(null);
        setGridError(null);
        return;
      }
      const [read, fold] = await Promise.all([
        bffFetch<{ schedule: AllocationScheduleRow; lines: readonly AllocationScheduleLineRow[] }>(
          `accounting/allocation-schedules/${id}`,
        ),
        bffFetch<AllocationProgress>(`accounting/allocation-schedules/${id}/progress`),
      ]);
      if (read.ok) {
        setLines(read.data.lines);
        setGridError(null);
      } else {
        setLines(null);
        setGridError(localizedApiError(d, read.error, read.retryAfterSeconds));
      }
      if (fold.ok) {
        setProgress(fold.data);
      } else {
        setProgress(null);
      }
    },
    [d],
  );

  useEffect(() => {
    void loadGrid(selectedId);
  }, [loadGrid, selectedId]);

  /** THE PERIOD-RUN ACT — the tenant + period sweep (each due slice
   * posts exactly once through the standing engine; the replay the
   * typed BR-117 rejection — the typed refusal renders localized,
   * never a silent no-op). */
  const runPeriodAct = useCallback(async () => {
    const key = runPeriod.trim();
    if (!PERIOD_KEY_RE.test(key)) {
      setRunError(d.acrSchRunPeriodInvalid);
      return;
    }
    setRunBusy(true);
    setRunError(null);
    const acted = await bffFetch<AllocationPeriodRunResult>("accounting/allocation-runs", {
      method: "POST",
      body: { periodKey: key },
    });
    setRunBusy(false);
    if (acted.ok) {
      setRunResult(acted.data);
      void load();
      void loadGrid(selectedId);
    } else {
      setRunResult(null);
      setRunError(localizedApiError(d, acted.error, acted.retryAfterSeconds));
    }
  }, [d, load, loadGrid, runPeriod, selectedId]);

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrSchBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrSchBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrSchIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.acrColCode}</th>
                  <th className="px-2 py-1 text-start">{d.acrColName}</th>
                  <th className="px-2 py-1 text-start">{d.acrSchColKind}</th>
                  <th className="px-2 py-1 text-start">{d.acrSchColSource}</th>
                  <th className="px-2 py-1 text-start">{d.acrColRule}</th>
                  <th className="px-2 py-1 text-start">{d.acrColAmount}</th>
                  <th className="px-2 py-1 text-start">{d.acrSchColWindow}</th>
                  <th className="px-2 py-1 text-start">{d.acrColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.acrColPostedThrough}</th>
                  <th className="px-2 py-1 text-start">{d.acrColSelect}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="max-w-48 truncate px-2 py-1" dir="auto">
                      {locale === "ar" && row.nameAr !== null ? row.nameAr : row.name}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.scheduleKind}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.sourceDocType}:{row.sourceDocId.slice(0, 8)}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.rule}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.amount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.startDate} → {row.endDate}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                      >
                        {statusLabel(d, row.status)}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.postedThrough ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      <Button
                        variant="secondary"
                        onClick={() => setSelectedId(selectedId === row.id ? "" : row.id)}
                      >
                        {selectedId === row.id ? d.acrHideAct : d.acrViewAct}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedId === ""
        ? null
        : gridError !== null
          ? <ErrorNotice>{gridError}</ErrorNotice>
          : lines === null
            ? <p className="text-sm text-gray-600">{d.acrLoading}</p>
            : (
              <section
                className="rounded-lg border border-subtle bg-surface-card p-4"
                aria-label={d.acrSchGridTitle}
              >
                <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrSchGridTitle}</h2>
                <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrSchGridIntro}</p>
                {progress !== null ? (
                  <dl className="mb-3 grid max-w-md grid-cols-1 gap-1 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-600">{d.acrSchProgressPosted}</dt>
                      <dd dir="ltr" className="tabular-nums font-medium">
                        {progress.postedTotal}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-600">{d.acrSchProgressPending}</dt>
                      <dd dir="ltr" className="tabular-nums font-medium">
                        {progress.pendingTotal}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-600">{d.acrSchProgressPostedCount}</dt>
                      <dd dir="ltr" className="tabular-nums">
                        {progress.postedCount}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-600">{d.acrSchProgressPendingCount}</dt>
                      <dd dir="ltr" className="tabular-nums">
                        {progress.pendingCount}
                      </dd>
                    </div>
                  </dl>
                ) : null}
                {lines.length === 0 ? (
                  <InfoNotice>{d.acrEmpty}</InfoNotice>
                ) : (
                  <div className="max-h-64 overflow-y-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b border-subtle text-gray-700">
                          <th className="px-2 py-1 text-start">{d.acrColPeriod}</th>
                          <th className="px-2 py-1 text-start">{d.acrSchGridColWindow}</th>
                          <th className="px-2 py-1 text-start">{d.acrColAmount}</th>
                          <th className="px-2 py-1 text-start">{d.acrSchGridColLabel}</th>
                          <th className="px-2 py-1 text-start">{d.acrSchGridColStatus}</th>
                          <th className="px-2 py-1 text-start">{d.acrSchGridColJournal}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line) => (
                          <tr key={line.id} className="border-b border-subtle">
                            <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                              {line.periodKey}
                            </td>
                            <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                              {line.periodStart} → {line.periodEnd}
                            </td>
                            <td dir="ltr" className="px-2 py-1 tabular-nums">
                              {line.amount ?? "—"}
                            </td>
                            <td className="max-w-48 truncate px-2 py-1 text-xs" dir="auto">
                              {line.label ?? (locale === "ar" ? line.labelAr : line.label) ?? "—"}
                            </td>
                            <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                              {line.status}
                            </td>
                            <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                              {line.journalId === null ? "—" : "✓"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.acrSchGridImmutableNote}</p>
              </section>
            )}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrSchRunTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrSchRunTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrSchRunIntro}</p>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="acr-run-period"
            label={d.acrSchRunPeriodLabel}
            type="text"
            value={runPeriod}
            onValueChange={setRunPeriod}
            bidiIsolate
          />
          <div>
            <Button variant="primary" onClick={() => void runPeriodAct()} disabled={runBusy}>
              {d.acrSchRunAct}
            </Button>
          </div>
        </div>
        {runError !== null ? <div className="mt-2"><ErrorNotice>{runError}</ErrorNotice></div> : null}
        {runResult !== null ? (
          <div className="mt-3">
            <p className="mb-2 text-xs text-gray-600">{d.acrSchRunResultIntro}</p>
            <dl className="grid max-w-md grid-cols-1 gap-1 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrSchRunScanned}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {runResult.schedulesScanned}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrSchRunPosted}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {runResult.posted.length}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrSchRunSkipped}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {runResult.skippedDuplicate.length}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrSchRunZero}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {runResult.zeroSlices.length}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrSchRunErrors}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {runResult.errors.length}
                </dd>
              </div>
            </dl>
            {runResult.posted.length > 0 ? (
              <div className="mt-2 max-h-48 overflow-y-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-subtle text-gray-700">
                      <th className="px-2 py-1 text-start">{d.acrColCode}</th>
                      <th className="px-2 py-1 text-start">{d.acrColPeriod}</th>
                      <th className="px-2 py-1 text-start">{d.acrColAmount}</th>
                      <th className="px-2 py-1 text-start">{d.acrSchRunEntryNo}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runResult.posted.map((slice) => (
                      <tr key={slice.lineId} className="border-b border-subtle">
                        <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                          {slice.scheduleCode}
                        </td>
                        <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                          {slice.periodKey}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {slice.amount}
                        </td>
                        <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                          {slice.entryNo ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
