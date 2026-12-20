"use client";

/**
 * PHASE-067 (W-313 — T-12, D-15) — THE SHARE-BASED-PAYMENTS BOARD (the
 * plan's own shape: "SBP plans/grants"): the IFRS 2 register's READ-ONLY
 * web seat over the W-306 API surface — the plans board (the
 * equity-settled/cash-settled plans with the vesting terms + the grant
 * counts, the in-flight count the retire act's own floor) + the grants
 * board (the grant-date fair value from sourced model inputs — never a
 * fabricated price — + the vesting window + the engine's own
 * posted-slice progress fold). The boards render the engines' figures
 * VERBATIM — never a number re-derived, never a write.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { IfrsSbpGrantRow, IfrsSbpPlanRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The plans' status ladder localized (the honest ladder — the boards
 * render the API's own state, never a re-derived one). */
function planStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsSbpPlanRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsSbpStatusDraft;
    case "ACTIVE":
      return d.ifrsSbpStatusActive;
    case "RETIRED":
      return d.ifrsSbpStatusRetired;
  }
}

/** The grants' status ladder localized (VESTED/FORFEITED are the
 * ladder's own terminals — the forfeiture reversal is the engine's own
 * act, this board only reads it). */
function grantStatusLabel(
  d: ReturnType<typeof getDictionary>,
  status: IfrsSbpGrantRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.ifrsSbpStatusDraft;
    case "ACTIVE":
      return d.ifrsSbpStatusActive;
    case "VESTED":
      return d.ifrsSbpStatusVested;
    case "FORFEITED":
      return d.ifrsSbpStatusForfeited;
    case "RETIRED":
      return d.ifrsSbpStatusRetired;
  }
}

/** The settlement class (the journal discipline's own decider on every
 * surface — equity-settled never remeasured, cash-settled remeasured
 * through the engine). */
function settlementLabel(
  d: ReturnType<typeof getDictionary>,
  settlement: "EQUITY_SETTLED" | "CASH_SETTLED",
): string {
  return settlement === "EQUITY_SETTLED"
    ? d.ifrsSbpSettlementEquity
    : d.ifrsSbpSettlementCash;
}

export function IfrsSbpBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [plans, setPlans] = useState<readonly IfrsSbpPlanRow[] | null>(null);
  const [grants, setGrants] = useState<readonly IfrsSbpGrantRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const plansResult = await bffFetch<readonly IfrsSbpPlanRow[]>("ifrs/sbp/plans");
    const grantsResult = await bffFetch<readonly IfrsSbpGrantRow[]>("ifrs/sbp/grants");
    if (!plansResult.ok) {
      setError(localizedApiError(d, plansResult.error, plansResult.retryAfterSeconds));
    } else if (!grantsResult.ok) {
      setError(localizedApiError(d, grantsResult.error, grantsResult.retryAfterSeconds));
    } else {
      setPlans(plansResult.data);
      setGrants(grantsResult.data);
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
        aria-label={d.ifrsSbpPlansTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsSbpPlansTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsSbpPlansIntro}</p>
        {plans === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : plans.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColName}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColSettlement}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColVestingMonths}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColConditions}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColGrantCount}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColInFlight}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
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
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {settlementLabel(d, row.settlementType)}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.vestingMonths}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.vestingConditions.length}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.grantCount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.inFlightCount}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {planStatusLabel(d, row.status)}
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
        aria-label={d.ifrsSbpGrantsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsSbpGrantsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsSbpGrantsIntro}</p>
        {grants === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : grants.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColPlan}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColSettlement}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColGrantDate}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColUnits}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColFairValue}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColModelInputs}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColVestingWindow}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColProgress}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColConditionsMet}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {grants.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.planCode}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {settlementLabel(d, row.settlementType)}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.grantDate}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.units}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.fairValuePerUnit}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.modelInputs.length}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.vestingStartDate === null || row.vestingEndDate === null
                        ? "—"
                        : `${row.vestingStartDate} → ${row.vestingEndDate}`}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.postedSlices}/{row.scheduleRows}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.conditionsMet.length}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {grantStatusLabel(d, row.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.ifrsSbpModelInputsNote}</p>
      </section>
    </div>
  );
}
