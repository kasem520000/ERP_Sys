"use client";

/**
 * PHASE-065 (W-274 — T-07, CR-35/D-14/D-15) — THE PLATFORM GROWTH
 * REVENUE BOARD (the operator's fleet instrument panel, rendered
 * through the reporting engine's own run envelopes — the finops console
 * precedent):
 *
 * - THE MONTH PICKER + the MRR/ARR/active-tenants cards (the fold row's
 *   own values, the API's canonical numeric strings);
 * - THE RECONCILIATION BADGE (D-15): the growth.mrr-tie assertion's
 *   PASS renders the reconciled badge; a FAIL renders the honest refusal
 *   state (never a silently-drifted figure);
 * - THE CHURN TABLE (month, active-at-start, churned, churn rate);
 * - THE COHORTS TABLE (cohort month, tenants, retained MRR — bounded
 *   max-h-96 overflow-y-auto, the house UI law).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { ErrorNotice, InfoNotice } from "./notices";

/** The engine's run envelope (the controller returns { runId, result }). */
interface RevenueOverviewRun {
  runId: string;
  result: {
    rows: ReadonlyArray<{ values: Record<string, string> }>;
    totals: ReadonlyArray<{ id: string; amount: string }>;
    assertionResults: ReadonlyArray<{ id: string; status: string; detail: string }>;
  };
}

interface ChurnRun {
  runId: string;
  result: {
    rows: ReadonlyArray<{ values: Record<string, string> }>;
    groups?: ReadonlyArray<{ id: string; rows?: ReadonlyArray<{ values: Record<string, string> }> }>;
  };
}

function currentMonthIso(): string {
  return new Date().toISOString().slice(0, 7);
}

export function PlatformGrowthBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [month, setMonth] = useState(currentMonthIso());
  const [overview, setOverview] = useState<RevenueOverviewRun | null>(null);
  const [churn, setChurn] = useState<ChurnRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    const from = `${month}-01`;
    const [ov, ch] = await Promise.all([
      bffFetch<RevenueOverviewRun>(
        `platform/growth/revenue/overview?month=${month}`,
      ),
      bffFetch<ChurnRun>(`platform/growth/revenue/churn?from=${from}&to=${from}`),
    ]);
    setBusy(false);
    if (ov.ok) {
      setOverview(ov.data);
    } else {
      setError(d.growthBoardError);
    }
    if (ch.ok) {
      setChurn(ch.data);
    } else if (!ov.ok) {
      setError(d.growthBoardError);
    }
  }, [month, d]);

  useEffect(() => {
    void load();
  }, [load]);

  const row = overview?.result.rows[0]?.values;
  const tie = overview?.result.assertionResults.find((a) => a.id === "growth.mrr-tie");
  const churnRows = churn?.result.rows ?? [];
  const cohortRows = churn?.result.groups?.find((g) => g.id === "cohorts")?.rows ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Input
            id="growth-month"
            label={d.growthBoardMonthLabel}
            type="text"
            value={month}
              onValueChange={(value) => setMonth(value)}
              placeholder="2026-12"
            />
        </div>
        <Button variant="primary" loading={busy} onClick={() => void load()}>
          {d.growthBoardRefresh}
        </Button>
      </div>

      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      {tie?.status === "FAIL" ? (
        <ErrorNotice>{d.growthBoardTieFailed}</ErrorNotice>
      ) : null}

      {row !== undefined ? (
        <section
          className="rounded-lg border border-subtle bg-surface-card p-4"
          aria-label={d.growthBoardOverviewTitle}
        >
          <h2 className="mb-3 text-md font-semibold text-gray-900">{d.growthBoardOverviewTitle}</h2>
          <div className="flex flex-wrap gap-6">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500">{d.growthBoardMrr}</span>
              <span dir="ltr" className="text-xl font-semibold tabular-nums text-gray-900">
                {row.mrr} {row.currency}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500">{d.growthBoardArr}</span>
              <span dir="ltr" className="text-xl font-semibold tabular-nums text-gray-900">
                {row.arr} {row.currency}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500">{d.growthBoardActiveTenants}</span>
              <span dir="ltr" className="text-xl font-semibold tabular-nums text-gray-900">
                {row.activeTenants}
              </span>
            </div>
          </div>
          <div className="mt-3">
            {tie?.status === "PASS" ? (
              <InfoNotice>{d.growthBoardTiePassed}</InfoNotice>
            ) : null}
          </div>
        </section>
      ) : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.growthBoardChurnTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.growthBoardChurnTitle}</h2>
        {churnRows.length === 0 ? (
          <p className="text-sm text-gray-600">{d.growthBoardChurnEmpty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.growthBoardColMonth}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColActiveStart}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColChurned}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColChurnRate}</th>
                </tr>
              </thead>
              <tbody>
                {churnRows.map((r, index) => (
                  <tr key={index} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1">{r.values.month}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.activeAtStart}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.churnedTenants}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.churnRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.growthBoardCohortsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.growthBoardCohortsTitle}</h2>
        {cohortRows.length === 0 ? (
          <p className="text-sm text-gray-600">{d.growthBoardChurnEmpty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.growthBoardColCohort}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColTenants}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColRetainedMrr}</th>
                </tr>
              </thead>
              <tbody>
                {cohortRows.map((r, index) => (
                  <tr key={index} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1">{r.values.cohortMonth}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.tenants}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.retainedMrr}</td>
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
