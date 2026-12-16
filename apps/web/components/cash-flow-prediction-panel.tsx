"use client";

/**
 * PHASE-064 (W-259 — T-11) THE CASH-FLOW PREDICTION PANEL — the
 * treasury forecasts board's ADVISORY adjacency: the three explicit
 * delay scenarios (optimistic P25 · median P50 · conservative P75 over
 * the tenant's own settlement history) with the EXPLICIT confidence
 * block, computed on demand through the ephemeral read. ADVISORY ONLY:
 * never a posting, never a commitment, never a forecast document — the
 * analyst's assembled working papers stay the board's own act (this
 * panel renders BENEATH them, clearly labeled).
 *
 * The floor: the page computes the plane (the ai.suggest family flag +
 * the session's treasury.forecasts.manage key); the api re-checks both
 * at every call either way.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { CashFlowPrediction, PredictionScenario } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedTreasuryError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

function moneyCell(value: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr">
      {value}
    </span>
  );
}

export function CashFlowPredictionPanel({
  locale,
}: {
  locale: Locale;
}): JSX.Element {
  const d = getDictionary(locale);
  const [asOf, setAsOf] = useState("");
  const [horizonEnd, setHorizonEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<CashFlowPrediction | null>(null);

  async function compute(): Promise<void> {
    if (asOf === "" || horizonEnd === "") {
      setError(d.aiCashFlowEmpty);
      return;
    }
    if (horizonEnd < asOf) {
      setError(d.aiCashFlowEmpty);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await bffFetch<CashFlowPrediction>(
      `ai/cash-flow/prediction?asOf=${asOf}&horizonEnd=${horizonEnd}`,
    );
    setBusy(false);
    if (!result.ok) {
      setError(localizedTreasuryError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setPrediction(result.data);
  }

  const scenarioLabel = (name: PredictionScenario["name"]): string =>
    name === "optimistic"
      ? d.aiCashFlowScenarioOptimistic
      : name === "median"
        ? d.aiCashFlowScenarioMedian
        : d.aiCashFlowScenarioConservative;

  return (
    <Card title={d.aiCashFlowTitle} description={d.aiCashFlowHint}>
      <div className="flex flex-col gap-3" data-testid="cash-flow-prediction">
        <p className="text-xs text-muted-foreground">{d.aiCashFlowAdvisoryNote}</p>
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label={d.aiCashFlowAsOfLabel}
            value={asOf}
            onValueChange={setAsOf}
            placeholder="2026-12-01"
            mono
          />
          <Input
            label={d.aiCashFlowHorizonLabel}
            value={horizonEnd}
            onValueChange={setHorizonEnd}
            placeholder="2026-12-31"
            mono
          />
          <Button loading={busy} onClick={() => void compute()}>
            {d.aiCashFlowComputeAction}
          </Button>
        </div>
        {error !== null && <ErrorNotice>{error}</ErrorNotice>}
        {prediction !== null && (
          <>
            {/* THE EXPLICIT CONFIDENCE BLOCK — the acceptance's own
                demand, rendered verbatim. */}
            <div className="rounded-md border border-subtle bg-gray-50 p-3" data-testid="cash-flow-confidence">
              <p className="text-sm font-medium">{d.aiCashFlowConfidenceTitle}</p>
              <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                AR {d.aiCashFlowDelayLabel}: p25 {prediction.confidence.arDelay.p25} · p50{" "}
                {prediction.confidence.arDelay.p50} · p75 {prediction.confidence.arDelay.p75} (
                {prediction.confidence.arSampleCount}) — AP {d.aiCashFlowDelayLabel}: p25{" "}
                {prediction.confidence.apDelay.p25} · p50 {prediction.confidence.apDelay.p50} · p75{" "}
                {prediction.confidence.apDelay.p75} ({prediction.confidence.apSampleCount})
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {prediction.confidence.arThin || prediction.confidence.apThin
                  ? d.aiCashFlowThinNote
                  : d.aiCashFlowMethodNote}
              </p>
            </div>
            {prediction.scenarios.map((scenario) => (
              <div key={scenario.name} className="mt-2">
                <p className="mb-1 text-sm font-medium">
                  {scenarioLabel(scenario.name)}
                  <span className="ms-2 font-mono text-xs text-muted-foreground" dir="ltr">
                    AR +{scenario.arDelayDays}d · AP +{scenario.apDelayDays}d
                  </span>
                </p>
                <DataTable
                  columns={[
                    {
                      id: "week",
                      header: activeLocaleHeader(d.aiCashFlowWeekLabel),
                      accessor: (row) => row.weekStart,
                      render: (row) => moneyCell(row.weekStart),
                    },
                    {
                      id: "inflow",
                      header: activeLocaleHeader(d.aiCashFlowInflowLabel),
                      accessor: (row) => row.inflowBase,
                      numeric: true,
                      render: (row) => moneyCell(row.inflowBase),
                    },
                    {
                      id: "outflow",
                      header: activeLocaleHeader(d.aiCashFlowOutflowLabel),
                      accessor: (row) => row.outflowBase,
                      numeric: true,
                      render: (row) => moneyCell(row.outflowBase),
                    },
                    {
                      id: "net",
                      header: activeLocaleHeader(d.aiCashFlowNetLabel),
                      accessor: (row) => row.netBase,
                      numeric: true,
                      render: (row) => moneyCell(row.netBase),
                    },
                  ]}
                  rows={[...scenario.weeks]}
                  rowKey={(row) => row.weekStart}
                  empty={{ title: d.aiCashFlowEmpty }}
                />
              </div>
            ))}
          </>
        )}
      </div>
    </Card>
  );
}
