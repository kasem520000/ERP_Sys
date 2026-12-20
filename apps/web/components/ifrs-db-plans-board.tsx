"use client";

/**
 * PHASE-067 (W-313 — T-12, D-15) — THE DEFINED-BENEFIT PLANS BOARD (the
 * plan's own shape: "DB plans"): the IAS 19 register's READ-ONLY web seat
 * over the W-307 API surface — the plan register (the benefit formula per
 * plan — the register computes it never advises) + THE NET-DB-LIABILITY
 * POSITION FOLD (the engine journals' OWN fold: the liability carrying +
 * the P&L-recognized service/interest components + the OCI-style
 * remeasurement reserve + the run/remeasure ladders' own heights). The
 * boards render the engines' figures VERBATIM — never a number
 * re-derived, never a write.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { IfrsDbPlanPosition, IfrsDbPlanRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The plan register's own ladder localized (ACTIVE → CLOSED → RETIRED —
 * the honest wind-down, an UPDATE never a delete). */
function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsDbPlanRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsDbStatusDraft;
    case "ACTIVE":
      return d.ifrsDbStatusActive;
    case "CLOSED":
      return d.ifrsDbStatusClosed;
    case "RETIRED":
      return d.ifrsDbStatusRetired;
  }
}

export function IfrsDbPlansBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [plans, setPlans] = useState<readonly IfrsDbPlanRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [position, setPosition] = useState<IfrsDbPlanPosition | null>(null);
  const [positionError, setPositionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsDbPlanRow[]>("ifrs/db-plans/plans");
    if (result.ok) {
      setPlans(result.data);
      setError(null);
    } else {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** THE POSITION READ — the selection drives the engine's own fold
   * (the journals' OWN figures; the read-only payroll EOS
   * reconciliation rides the writer waves' API, never this board). */
  const loadPosition = useCallback(
    async (id: string) => {
      if (id === "") {
        setPosition(null);
        setPositionError(null);
        return;
      }
      const result = await bffFetch<IfrsDbPlanPosition>(
        `ifrs/db-plans/plans/${id}/position`,
      );
      if (result.ok) {
        setPosition(result.data);
        setPositionError(null);
      } else {
        setPosition(null);
        setPositionError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    },
    [d],
  );

  useEffect(() => {
    void loadPosition(selectedId);
  }, [loadPosition, selectedId]);

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsDbPlansTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsDbPlansTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsDbPlansIntro}</p>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsDbEosFeedNote}</p>
        {plans === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : plans.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsDbColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsDbColName}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsDbColFormula}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColCurrency}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsDbColRuns}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsDbColSelect}</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="max-w-56 truncate px-2 py-1 text-gray-700" dir="auto">
                      {row.nameAr ?? row.name}
                    </td>
                    <td
                      className="max-w-56 truncate px-2 py-1 font-mono text-xs text-gray-600"
                      dir="ltr"
                    >
                      {row.benefitFormula}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.currencyCode}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.runCount}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {statusLabel(d, row.status)}
                    </td>
                    <td className="px-2 py-1">
                      <Button
                        variant="secondary"
                        onClick={() => setSelectedId(selectedId === row.id ? "" : row.id)}
                      >
                        {selectedId === row.id ? d.ifrsCombHideAct : d.ifrsDbPositionAct}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedId === "" ? null : positionError !== null ? (
        <ErrorNotice>{positionError}</ErrorNotice>
      ) : position === null ? (
        <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
      ) : (
        <section
          className="rounded-lg border border-subtle bg-surface-card p-4"
          aria-label={d.ifrsDbPositionTitle}
        >
          <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsDbPositionTitle}</h2>
          <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsDbPositionIntro}</p>
          <dl className="grid max-w-md grid-cols-1 gap-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsDbPositionLiability}</dt>
              <dd dir="ltr" className="tabular-nums font-medium">
                {position.liabilityCarrying}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsDbPositionService}</dt>
              <dd dir="ltr" className="tabular-nums">
                {position.serviceRecognized}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsDbPositionInterest}</dt>
              <dd dir="ltr" className="tabular-nums">
                {position.interestRecognized}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsDbPositionReserve}</dt>
              <dd dir="ltr" className="tabular-nums">
                {position.reserveCarrying}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsDbPositionRunCount}</dt>
              <dd dir="ltr" className="tabular-nums">
                {position.runCount}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">{d.ifrsDbPositionRemeasureCount}</dt>
              <dd dir="ltr" className="tabular-nums">
                {position.remeasureCount}
              </dd>
            </div>
          </dl>
          <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.ifrsDbPositionNote}</p>
        </section>
      )}
    </div>
  );
}
