"use client";

/**
 * PHASE-067 (W-313 — T-12, D-15) — THE BUSINESS COMBINATIONS BOARD (the
 * plan's own shape: "combinations board + worksheet view + posting
 * state"): the IFRS 3 acquisition register's READ-ONLY web seat over the
 * W-303/W-304 API surface — the register board (the IFRS 3 header with
 * the consideration breakdown + the contingent-consideration class) +
 * THE PPA WORKSHEET VIEW (the append-only lines with their citations +
 * the net-identifiable-assets fold + the consideration total + the
 * D-05 REQUIRES_VERIFICATION posture) + THE POSTING STATE (the row's
 * own status ladder + the engine journal + the 066 goodwill-register
 * landing link). The boards render the engines' figures VERBATIM —
 * never a number re-derived, never a write.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  IfrsCombinationRow,
  IfrsCombinationWorksheet,
} from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<IfrsCombinationRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  APPROVED: "bg-info-weak text-info-text",
  COMPLETED: "bg-success-weak text-success-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

/** THE POSTING STATE — the status ladder localized (the row's own
 * facts; the boards never re-derive a state the API didn't send). */
function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsCombinationRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsCombStatusDraft;
    case "APPROVED":
      return d.ifrsCombStatusApproved;
    case "COMPLETED":
      return d.ifrsCombStatusCompleted;
    case "RETIRED":
      return d.ifrsCombStatusRetired;
  }
}

/** The worksheet line's kind (an ORIGINAL is a fact; a REVERSAL row
 * negates the line it references — the D-03 correction model). */
function lineKindLabel(
  d: ReturnType<typeof getDictionary>,
  kind: "ORIGINAL" | "REVERSAL",
): string {
  return kind === "ORIGINAL" ? d.ifrsCombLineOriginal : d.ifrsCombLineReversal;
}

/** The line's axis (the identifiable asset/liability axis — 0260 §2's
 * closed vocabulary). */
function typeLabel(
  d: ReturnType<typeof getDictionary>,
  type: "ASSET" | "LIABILITY",
): string {
  return type === "ASSET" ? d.ifrsCombTypeAsset : d.ifrsCombTypeLiability;
}

export function IfrsCombinationsBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly IfrsCombinationRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [worksheet, setWorksheet] = useState<IfrsCombinationWorksheet | null>(null);
  const [worksheetError, setWorksheetError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsCombinationRow[]>("ifrs/combinations");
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

  /** THE WORKSHEET READ — the selection drives the W-303 read (the lines
   * with their citations + the fold — the W-304 posting engine's own
   * feed, never a re-derivation). */
  const loadWorksheet = useCallback(
    async (id: string) => {
      if (id === "") {
        setWorksheet(null);
        setWorksheetError(null);
        return;
      }
      const result = await bffFetch<IfrsCombinationWorksheet>(
        `ifrs/combinations/${id}/worksheet`,
      );
      if (result.ok) {
        setWorksheet(result.data);
        setWorksheetError(null);
      } else {
        setWorksheet(null);
        setWorksheetError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    },
    [d],
  );

  useEffect(() => {
    void loadWorksheet(selectedId);
  }, [loadWorksheet, selectedId]);

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsCombBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsCombBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsCombIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsCombColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColDate}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColConsideration}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColContingent}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColMethod}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColJournal}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColGoodwill}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColSelect}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.acquisitionDate}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.cashConsideration}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.contingentConsiderationFv}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.goodwillMethod ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                      >
                        {statusLabel(d, row.status)}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.journalId === null ? "—" : "✓"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.goodwillRecordId === null ? "—" : "✓"}
                    </td>
                    <td className="px-2 py-1">
                      <Button
                        variant="secondary"
                        onClick={() => setSelectedId(selectedId === row.id ? "" : row.id)}
                      >
                        {selectedId === row.id ? d.ifrsCombHideAct : d.ifrsCombViewAct}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedId === "" ? null : worksheetError !== null ? (
        <ErrorNotice>{worksheetError}</ErrorNotice>
      ) : worksheet === null ? (
        <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
      ) : (
        <section
          className="rounded-lg border border-subtle bg-surface-card p-4"
          aria-label={d.ifrsCombWorksheetTitle}
        >
          <h2 className="mb-2 text-md font-semibold text-gray-900">
            {d.ifrsCombWorksheetTitle} — <span dir="ltr" className="font-mono text-sm">{worksheet.combination.code}</span>
          </h2>
          <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsCombWorksheetIntro}</p>
          <dl className="mb-3 grid max-w-md grid-cols-1 gap-1 text-xs text-gray-600">
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombDetailDescription}</dt>
              <dd dir="auto" className="max-w-64 truncate text-gray-700">
                {worksheet.combination.description}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombDetailEvidence}</dt>
              <dd dir="auto" className="max-w-64 truncate text-gray-700">
                {worksheet.combination.sourceEvidence}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombDetailApprovedAt}</dt>
              <dd dir="ltr">{worksheet.combination.approvedAt ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombDetailNci}</dt>
              <dd dir="ltr" className="tabular-nums">
                {worksheet.combination.nciPercentageAtAcquisition ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombDetailContingentClass}</dt>
              <dd dir="ltr">{worksheet.combination.contingentClass ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombConsiderationCash}</dt>
              <dd dir="ltr" className="tabular-nums">
                {worksheet.combination.cashConsideration}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombConsiderationEquity}</dt>
              <dd dir="ltr" className="tabular-nums">
                {worksheet.combination.equityConsideration}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombConsiderationOther}</dt>
              <dd dir="ltr" className="tabular-nums">
                {worksheet.combination.otherConsideration}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{d.ifrsCombConsiderationContingent}</dt>
              <dd dir="ltr" className="tabular-nums">
                {worksheet.combination.contingentConsiderationFv}
              </dd>
            </div>
          </dl>
          {worksheet.lines.length === 0 ? (
            <InfoNotice>{d.ifrsCombWorksheetEmpty}</InfoNotice>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-gray-700">
                    <th className="px-2 py-1 text-start">{d.ifrsCombWksColKind}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsCombWksColType}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsCombWksColDescription}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsCombWksColCarrying}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsCombWksColFairValue}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsCombWksColEvidence}</th>
                  </tr>
                </thead>
                <tbody>
                  {worksheet.lines.map((line) => (
                    <tr key={line.id} className="border-b border-subtle">
                      <td className="px-2 py-1 text-xs text-gray-700">
                        {lineKindLabel(d, line.lineKind)}
                      </td>
                      <td className="px-2 py-1 text-xs text-gray-700">
                        {typeLabel(d, line.assetLiabilityType)}
                      </td>
                      <td className="max-w-56 truncate px-2 py-1 text-gray-600" dir="auto">
                        {line.description}
                      </td>
                      <td dir="ltr" className="px-2 py-1 tabular-nums">
                        {line.carryingAmount}
                      </td>
                      <td dir="ltr" className="px-2 py-1 tabular-nums">
                        {line.fairValue}
                      </td>
                      <td
                        className="max-w-56 truncate px-2 py-1 text-xs text-gray-600"
                        dir="auto"
                      >
                        {line.sourceEvidence}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <dl className="mt-3 grid max-w-md grid-cols-1 gap-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsCombTotalsAssets}</dt>
              <dd dir="ltr" className="tabular-nums font-medium">
                {worksheet.totals.assetsFv}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsCombTotalsLiabilities}</dt>
              <dd dir="ltr" className="tabular-nums">
                {worksheet.totals.liabilitiesFv}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsCombTotalsNet}</dt>
              <dd dir="ltr" className="tabular-nums font-medium">
                {worksheet.totals.netIdentifiableAssets}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsCombTotalsConsideration}</dt>
              <dd dir="ltr" className="tabular-nums font-medium">
                {worksheet.considerationTotal}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsCombTotalsLines}</dt>
              <dd dir="ltr" className="tabular-nums">
                {worksheet.totals.originalCount} / {worksheet.totals.reversedCount}
              </dd>
            </div>
          </dl>
          {worksheet.requiresVerification ? (
            <InfoNotice>{d.ifrsCombVerificationPending}</InfoNotice>
          ) : (
            <InfoNotice>{d.ifrsCombVerificationClear}</InfoNotice>
          )}
        </section>
      )}
    </div>
  );
}
