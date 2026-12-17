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
 *
 * PHASE-065 (W-275 — T-08, CR-35/D-14/D-13) — THE ADOPTION EXTENSION
 * (the platform-plane pair's second wave, rendered through the same
 * engine envelopes):
 *
 * - THE FEATURE-ADOPTION TABLE (module, event key, events, active
 *   tenants, dominant plan) — the month picker binds the query's day
 *   window (the picked month's first/last day; the API folds the
 *   half-open window on the 0244 definer fold — the absent plan or
 *   module renders the honest dash, never a fabricated dim), bounded
 *   max-h-96 overflow-y-auto;
 * - THE CUSTOMER-HEALTH BOARD (tenant, band chip, score, risk flags)
 *   — the W-273 advisory register's own rows through the engine (the
 *   honest 200-row bound disclosed at the contract; ADVISORY ONLY:
 *   never an entitlement, never a billing input, never a suspension
 *   trigger), the band chips mirroring the partner portal's own chip
 *   classes, bounded max-h-96 overflow-y-auto.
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

/** The adoption + health envelopes (the same { runId, result } shape). */
interface AdoptionRun {
  runId: string;
  result: {
    rows: ReadonlyArray<{ values: Record<string, string> }>;
    totals: ReadonlyArray<{ id: string; amount: string }>;
  };
}

interface HealthBoardRun {
  runId: string;
  result: {
    rows: ReadonlyArray<{ values: Record<string, string> }>;
  };
}

function currentMonthIso(): string {
  return new Date().toISOString().slice(0, 7);
}

/** The picked month's day window (the first/last ISO day — integer-ms
 * UTC arithmetic: the last day = the next month's first day minus one
 * day, exact integers, never a float). */
function monthWindow(month: string): { from: string; to: string } {
  const [year, monthIndex] = month.split("-").map(Number);
  return {
    from: `${month}-01`,
    to: new Date(Date.UTC(year!, monthIndex!, 0)).toISOString().slice(0, 10),
  };
}

/** The health band chip's tone class (the closed band vocabulary — the
 * partner portal's own chip classes verbatim). */
function healthBandClass(band: string | undefined): string {
  switch (band) {
    case "HEALTHY":
      return "bg-success-weak text-success-text";
    case "WATCH":
      return "bg-warning-weak text-warning-text";
    case "AT_RISK":
      return "bg-danger-weak text-danger-text";
    default:
      return "bg-surface-sunken text-gray-600";
  }
}

function healthBandLabel(
  d: ReturnType<typeof getDictionary>,
  band: string | undefined,
): string {
  switch (band) {
    case "HEALTHY":
      return d.growthBoardBandHealthy;
    case "WATCH":
      return d.growthBoardBandWatch;
    case "AT_RISK":
      return d.growthBoardBandAtRisk;
    default:
      return band ?? "—";
  }
}

export function PlatformGrowthBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [month, setMonth] = useState(currentMonthIso());
  const [overview, setOverview] = useState<RevenueOverviewRun | null>(null);
  const [churn, setChurn] = useState<ChurnRun | null>(null);
  const [adoption, setAdoption] = useState<AdoptionRun | null>(null);
  const [health, setHealth] = useState<HealthBoardRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    const from = `${month}-01`;
    const dayWindow = monthWindow(month);
    const [ov, ch, ad] = await Promise.all([
      bffFetch<RevenueOverviewRun>(
        `platform/growth/revenue/overview?month=${month}`,
      ),
      bffFetch<ChurnRun>(`platform/growth/revenue/churn?from=${from}&to=${from}`),
      bffFetch<AdoptionRun>(
        `platform/growth/adoption?from=${dayWindow.from}&to=${dayWindow.to}`,
      ),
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
    if (ad.ok) {
      setAdoption(ad.data);
    } else if (!ov.ok) {
      setError(d.growthBoardError);
    }
  }, [month, d]);

  /** The health board is month-independent — one read on mount (the
   * W-273 advisory register's own rows, bounded at the honest 200). */
  const loadHealth = useCallback(async () => {
    const hb = await bffFetch<HealthBoardRun>("platform/growth/health-board");
    if (hb.ok) {
      setHealth(hb.data);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const row = overview?.result.rows[0]?.values;
  const tie = overview?.result.assertionResults.find((a) => a.id === "growth.mrr-tie");
  const churnRows = churn?.result.rows ?? [];
  const cohortRows = churn?.result.groups?.find((g) => g.id === "cohorts")?.rows ?? [];
  const adoptionRows = adoption?.result.rows ?? [];
  const healthRows = health?.result.rows ?? [];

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

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.growthBoardAdoptionTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.growthBoardAdoptionTitle}</h2>
        {adoptionRows.length === 0 ? (
          <p className="text-sm text-gray-600">{d.growthBoardAdoptionEmpty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.growthBoardColModule}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColEventKey}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColEvents}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardActiveTenants}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColPlan}</th>
                </tr>
              </thead>
              <tbody>
                {adoptionRows.map((r, index) => (
                  <tr key={index} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1">{r.values.module}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.eventKey}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.events}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.activeTenants}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.planKey}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.growthBoardHealthTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.growthBoardHealthTitle}</h2>
        {healthRows.length === 0 ? (
          <p className="text-sm text-gray-600">{d.growthBoardHealthEmpty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.growthBoardColTenant}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColBand}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColScore}</th>
                  <th className="px-2 py-1 text-start">{d.growthBoardColFlags}</th>
                </tr>
              </thead>
              <tbody>
                {healthRows.map((r, index) => (
                  <tr key={index} className="border-b border-subtle">
                    <td className="px-2 py-1">{r.values.tenantName}</td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${healthBandClass(r.values.band)}`}
                      >
                        {healthBandLabel(d, r.values.band)}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">{r.values.score}</td>
                    <td dir="ltr" className="px-2 py-1">{r.values.riskFlags}</td>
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
