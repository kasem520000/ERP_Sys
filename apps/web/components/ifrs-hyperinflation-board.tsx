"use client";

/**
 * PHASE-067 (W-313 — T-12, D-15) — THE HYPERINFLATION BOARD (the plan's
 * own shape: "hyperinflation indices/runs"): the IAS 29 family's
 * READ-ONLY web seat over the W-309 API surface — the index-series
 * designation register (the observations map + the cited official
 * designation evidence + the cited official-statistics source — the
 * D-08/D-05 laws; a series is born un-designated, the designation itself
 * the activation act) + the append-only restatement run-history ledger
 * (the frozen index snapshot + the persisted restated figures + the
 * net-monetary gain/loss posting through the engine). The runs ledger is
 * entity-scoped by the API's own design — the entity id is the
 * ownership register's group-entity row (the W-310 board's own axis).
 * The boards render the engines' figures VERBATIM — never a number
 * re-derived, never a write.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { IfrsHyperinflationRunRow, IfrsIndexSeriesRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The index register's ladder localized (a series is born un-designated —
 * the designation itself is the activation act, IAS 29's own
 * precondition reached only through the verified-designation gate). */
function indexStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsIndexSeriesRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsHypStatusDraft;
    case "ACTIVE":
      return d.ifrsHypStatusActive;
    case "RETIRED":
      return d.ifrsHypStatusRetired;
  }
}

/** The run ledger's ladder localized (the append-only history — a run row
 * is a fact, re-runs are NEW rows). */
function runStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsHyperinflationRunRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsHypStatusDraft;
    case "COMPLETED":
      return d.ifrsHypStatusCompleted;
    case "REFUSED":
      return d.ifrsHypStatusRefused;
  }
}

const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** The observations map's own honest reading: the latest period + its
 * index value (the register's own raw map, parsed never re-derived —
 * the keys are the periods in their own canonical order). */
function latestObservation(
  observations: Record<string, string>,
): { period: string; value: string } | null {
  const periods = Object.keys(observations).sort();
  if (periods.length === 0) return null;
  const period = periods[periods.length - 1]!;
  return { period, value: observations[period] ?? "" };
}

export function IfrsHyperinflationBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [indices, setIndices] = useState<readonly IfrsIndexSeriesRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entityId, setEntityId] = useState("");
  const [runs, setRuns] = useState<readonly IfrsHyperinflationRunRow[] | null>(null);
  const [runsError, setRunsError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsIndexSeriesRow[]>("ifrs/hyperinflation/indices");
    if (result.ok) {
      setIndices(result.data);
      setError(null);
    } else {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** THE RUN-HISTORY READ — the entity's own append-only ledger (a run
   * row is a fact, re-runs are NEW rows; the board never writes). */
  const loadRuns = useCallback(
    async (id: string) => {
      if (!UUID_RE.test(id.trim())) {
        setRuns(null);
        setRunsError(d.ifrsHypEntityInvalid);
        return;
      }
      const result = await bffFetch<readonly IfrsHyperinflationRunRow[]>(
        `ifrs/hyperinflation/entities/${id.trim()}/runs`,
      );
      if (result.ok) {
        setRuns(result.data);
        setRunsError(null);
      } else {
        setRuns(null);
        setRunsError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    },
    [d],
  );

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsHypIndicesTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsHypIndicesTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsHypIndicesIntro}</p>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsHypDesignationNote}</p>
        {indices === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : indices.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColName}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColCurrency}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHypColBasis}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHypColDesignation}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHypColLatest}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {indices.map((row) => {
                  const latest = latestObservation(row.observations);
                  return (
                    <tr key={row.id} className="border-b border-subtle">
                      <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                        {row.code}
                      </td>
                      <td className="max-w-56 truncate px-2 py-1 text-gray-700" dir="auto">
                        {row.nameAr ?? row.name}
                      </td>
                      <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                        {row.currencyCode}
                      </td>
                      <td
                        className="max-w-40 truncate px-2 py-1 font-mono text-xs text-gray-600"
                        dir="ltr"
                      >
                        {row.basis}
                      </td>
                      <td
                        className="max-w-56 truncate px-2 py-1 text-xs text-gray-600"
                        dir="auto"
                      >
                        {row.designationEvidence}
                      </td>
                      <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                        {latest === null ? "—" : `${latest.period} · ${latest.value}`}
                      </td>
                      <td className="px-2 py-1 text-xs text-gray-700">
                        {indexStatusLabel(d, row.status)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsHypRunsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsHypRunsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsHypRunsIntro}</p>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-hyp-entity"
            label={d.ifrsHypEntityLabel}
            type="text"
            value={entityId}
            onValueChange={setEntityId}
            bidiIsolate
          />
          <Button variant="primary" onClick={() => void loadRuns(entityId)}>
            {d.ifrsHypLoadAct}
          </Button>
        </div>
        {runsError !== null ? <ErrorNotice>{runsError}</ErrorNotice> : null}
        {runs === null ? null : runs.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="mt-3 max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsActColAsOf}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColCurrency}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHypColExposure}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHypColGainLoss}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColJournal}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.asOf}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.currencyCode}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.netMonetaryExposure}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.netMonetaryGainLoss}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.journalId === null ? "—" : "✓"}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {runStatusLabel(d, row.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
