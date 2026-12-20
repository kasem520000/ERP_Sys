"use client";

/**
 * PHASE-067 (W-313 — T-12, D-15) — THE ACTUARIAL ASSUMPTIONS BOARD (the
 * plan's own shape: "actuarial board"): the W-308 register's READ-ONLY
 * web seat over the API surface — the version-walk board (every version
 * with its cited source — the D-05 law: every rate sourced, never a
 * guessed rate) + the append-only run-history ledger (the computed
 * service cost / net interest / remeasurement trio + the engine journal
 * link + the frozen assumptions snapshot). The plan axis is the
 * db-plans register read (the actuarial console is plan-scoped by the
 * API's own design; the 0265 seed grants both keys to the same
 * OWNER+ACCOUNTANT class). The boards render the engines' figures
 * VERBATIM — never a number re-derived, never a write.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  IfrsActuarialAssumptionRow,
  IfrsActuarialRunRow,
  IfrsDbPlanRow,
} from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The assumption register's ladder localized (the one-active supersede
 * law — the superseded versions stay visible, never deleted). */
function assumptionStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsActuarialAssumptionRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsActStatusDraft;
    case "ACTIVE":
      return d.ifrsActStatusActive;
    case "RETIRED":
      return d.ifrsActStatusRetired;
  }
}

/** The run ledger's ladder localized (COMPLETED ⇔ the engine journal
 * present — the append-only history's own belt). */
function runStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsActuarialRunRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsActStatusDraft;
    case "COMPLETED":
      return d.ifrsActStatusCompleted;
    case "REFUSED":
      return d.ifrsActStatusRefused;
  }
}

export function IfrsActuarialBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [plans, setPlans] = useState<readonly IfrsDbPlanRow[] | null>(null);
  const [planId, setPlanId] = useState<string>("");
  const [assumptions, setAssumptions] = useState<readonly IfrsActuarialAssumptionRow[] | null>(
    null,
  );
  const [runs, setRuns] = useState<readonly IfrsActuarialRunRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** The plan axis — the db-plans register read (the actuarial console's
   * own plan register; the selection drives both boards). */
  const loadPlans = useCallback(async () => {
    const result = await bffFetch<readonly IfrsDbPlanRow[]>("ifrs/db-plans/plans");
    if (result.ok) {
      setPlans(result.data);
      setError(null);
    } else {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const loadBoards = useCallback(
    async (id: string) => {
      if (id === "") {
        setAssumptions(null);
        setRuns(null);
        return;
      }
      const assumptionsResult = await bffFetch<readonly IfrsActuarialAssumptionRow[]>(
        `ifrs/actuarial/plans/${id}/assumptions`,
      );
      const runsResult = await bffFetch<readonly IfrsActuarialRunRow[]>(
        `ifrs/actuarial/plans/${id}/runs`,
      );
      if (!assumptionsResult.ok) {
        setError(localizedApiError(d, assumptionsResult.error, assumptionsResult.retryAfterSeconds));
      } else if (!runsResult.ok) {
        setError(localizedApiError(d, runsResult.error, runsResult.retryAfterSeconds));
      } else {
        setAssumptions(assumptionsResult.data);
        setRuns(runsResult.data);
        setError(null);
      }
    },
    [d],
  );

  useEffect(() => {
    void loadBoards(planId);
  }, [loadBoards, planId]);

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      {plans === null ? (
        <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
      ) : (
        <div className="max-w-md">
          <Select
            id="ifrs-actuarial-plan"
            label={d.ifrsActPlanLabel}
            options={[
              { value: "", label: d.ifrsActSelectHint },
              ...plans.map((plan) => ({
                value: plan.id,
                label: plan.code,
              })),
            ]}
            value={planId}
            onValueChange={setPlanId}
          />
        </div>
      )}

      {planId === "" ? null : (
        <>
          <section
            className="rounded-lg border border-subtle bg-surface-card p-4"
            aria-label={d.ifrsActAssumptionsTitle}
          >
            <h2 className="mb-2 text-md font-semibold text-gray-900">
              {d.ifrsActAssumptionsTitle}
            </h2>
            <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsActAssumptionsIntro}</p>
            <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsActOneActiveNote}</p>
            {assumptions === null ? (
              <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
            ) : assumptions.length === 0 ? (
              <InfoNotice>{d.ifrsEmpty}</InfoNotice>
            ) : (
              <div className="max-h-64 overflow-y-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-subtle text-gray-700">
                      <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColEffective}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColDiscount}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColSalary}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColMortality}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColTurnover}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsOwColEvidence}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assumptions.map((row) => (
                      <tr key={row.id} className="border-b border-subtle">
                        <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                          {row.code}
                        </td>
                        <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                          {row.effectiveFrom}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.discountRate}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.salaryGrowthRate}
                        </td>
                        <td
                          className="max-w-40 truncate px-2 py-1 font-mono text-xs text-gray-600"
                          dir="ltr"
                        >
                          {row.mortalityTable}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.turnoverRate}
                        </td>
                        <td
                          className="max-w-56 truncate px-2 py-1 text-xs text-gray-600"
                          dir="auto"
                        >
                          {row.sourceEvidence}
                        </td>
                        <td className="px-2 py-1 text-xs text-gray-700">
                          {assumptionStatusLabel(d, row.status)}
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
            aria-label={d.ifrsActRunsTitle}
          >
            <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsActRunsTitle}</h2>
            <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsActRunsIntro}</p>
            <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsActSensitivityNote}</p>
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
                      <th className="px-2 py-1 text-start">{d.ifrsActColAsOf}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColServiceCost}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColNetInterest}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsActColRemeasurement}</th>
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
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.serviceCost}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.netInterest}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.remeasurement}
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
        </>
      )}
    </div>
  );
}
