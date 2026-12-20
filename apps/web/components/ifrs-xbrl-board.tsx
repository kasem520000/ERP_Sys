"use client";

/**
 * PHASE-067 (W-313 — T-12, D-15) — THE XBRL STRUCTURED-REPORTING BOARD
 * (the plan's own shape: "XBRL mappings/validation/export"): the W-311
 * layer's READ-ONLY web seat over the API surface — the taxonomy mapping
 * register (the statement line → taxonomy concept with the bilingual
 * presentation labels) + the tagged-fact validation run ledger (the
 * append-only runs with their unmapped/failing counts — COMPLETED ⇔
 * zero unmapped + zero failing) + THE EXPORT GATE POSTURE (D-09/BR-116:
 * the export through the export wizard refuses past ANY unmapped or
 * failing fact — the board renders the posture, never a second export
 * surface). The boards render the engines' figures VERBATIM — never a
 * number re-derived, never a write.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { IfrsXbrlMappingRow, IfrsXbrlRunRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The mapping register's ladder localized (the tagging run consumes
 * only ACTIVE mappings — the activation is its own guarded act). */
function mappingStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsXbrlMappingRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsXbrlStatusDraft;
    case "ACTIVE":
      return d.ifrsXbrlStatusActive;
    case "RETIRED":
      return d.ifrsXbrlStatusRetired;
  }
}

/** The run ledger's ladder localized (COMPLETED ⇔ zero unmapped + zero
 * failing — the export gate's own shape, D-09/BR-116). */
function runStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsXbrlRunRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsXbrlStatusDraft;
    case "COMPLETED":
      return d.ifrsXbrlStatusCompleted;
    case "REFUSED":
      return d.ifrsXbrlStatusRefused;
  }
}

export function IfrsXbrlBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [mappings, setMappings] = useState<readonly IfrsXbrlMappingRow[] | null>(null);
  const [runs, setRuns] = useState<readonly IfrsXbrlRunRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const mappingsResult = await bffFetch<readonly IfrsXbrlMappingRow[]>("ifrs/xbrl/mappings");
    const runsResult = await bffFetch<readonly IfrsXbrlRunRow[]>("ifrs/xbrl/tagging-runs");
    if (!mappingsResult.ok) {
      setError(localizedApiError(d, mappingsResult.error, mappingsResult.retryAfterSeconds));
    } else if (!runsResult.ok) {
      setError(localizedApiError(d, runsResult.error, runsResult.retryAfterSeconds));
    } else {
      setMappings(mappingsResult.data);
      setRuns(runsResult.data);
      setError(null);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsXbrlMappingsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsXbrlMappingsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsXbrlMappingsIntro}</p>
        {mappings === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : mappings.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColStatement}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColLine}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColTaxonomy}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColConcept}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColLabel}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {mappings.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.statementKey}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.lineKey}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.taxonomy}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.concept}
                    </td>
                    <td className="max-w-40 truncate px-2 py-1 text-gray-700" dir="auto">
                      {row.labelAr ?? row.label ?? "—"}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {mappingStatusLabel(d, row.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsXbrlRunsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsXbrlRunsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsXbrlRunsIntro}</p>
        {runs === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : runs.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColPeriod}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColStatement}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColUnmapped}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColFailed}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsXbrlColExportPosture}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.periodId}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.statementKey}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.unmappedCount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.failedCount}
                    </td>
                    <td className="px-2 py-1 text-xs">
                      {row.unmappedCount === 0 && row.failedCount === 0 ? (
                        <span className="rounded-full bg-success-weak px-2 py-0.5 font-medium text-success-text">
                          {d.ifrsXbrlExportReady}
                        </span>
                      ) : (
                        <span className="rounded-full bg-danger-weak px-2 py-0.5 font-medium text-danger-text">
                          {d.ifrsXbrlExportBlocked}
                        </span>
                      )}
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
        <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.ifrsXbrlExportIntro}</p>
        <p className="mt-2 max-w-3xl text-xs text-gray-600">{d.ifrsXbrlExportWizardNote}</p>
      </section>
    </div>
  );
}
