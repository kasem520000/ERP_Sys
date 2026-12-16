"use client";

/**
 * PHASE-064 (W-263 — T-15) THE AI AUDIT BOARD — the owner's audit view
 * over the family's append-only trio (the W-250 controller's audit arm):
 * the month-to-date spend summary (GET /api/v1/ai/audit/summary) + the
 * interactions ledger (GET /ai/audit/interactions?limit=50 — every model
 * call's actor, feature, provider/model, tokens, disposition + the
 * outcome blob, INV-045 clause (3)) + the cost ledger (GET
 * /ai/audit/costs?period= — the per-call cost accounting on the
 * period_start axis, clause (4)).
 *
 * THE DISCIPLINE NOTES:
 * - THE HONEST RENDER: every figure renders verbatim from the api (the
 *   spend and the per-row costs are the canonical decimal strings —
 *   zero client-side float math, ADR-0009; the tokens are integers).
 * - THE LONG-LEDGER LAW: both ledgers ride max-h-96 overflow-y-auto
 *   (the standing house style for the long registers).
 * - THE OUTCOME'S COMPACT RENDER: each interaction's outcome renders as
 *   the compact key/value summary with the full JSON collapsible in a
 *   <details> — honest and simple, never a fabricated typed render.
 * - THE PERIOD FILTER: the cost ledger re-reads through the same seam
 *   client-side (the period select: all periods or one accounting
 *   period); a failed re-read surfaces localized, never a silent empty.
 */
import { useCallback, useRef, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Select } from "@erp/ui";

import { getDictionary, type Dictionary, type Locale } from "../i18n/dictionaries";
import type { AiAuditCostRow, AiAuditInteractionRow, AiAuditSummary } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

/** One audit-ledger row: the created time · the feature · the provider +
 * model · the disposition · the tokens (in/out) · the outcome's compact
 * render (the full JSON collapsible). */
function InteractionRow({ d, row }: { d: Dictionary; row: AiAuditInteractionRow }): JSX.Element {
  const tokens = `${row.prompt_tokens ?? 0}/${row.completion_tokens ?? 0}`;
  const outcomeKeys = Object.keys(row.outcome);
  return (
    <div
      data-testid="audit-interaction-row"
      className="rounded-md border border-subtle bg-surface px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="primary">{row.disposition}</Badge>
        <span className="text-xs text-gray-500" dir="ltr">{row.created_at.slice(0, 10)}</span>
        <span className="text-xs font-medium text-gray-700" dir="ltr">{row.feature}</span>
        <span className="ms-auto text-xs text-gray-500">
          {d.aiAuditRowTokensLabel}:{" "}
          <span dir="ltr" className="font-mono tabular-nums">{tokens}</span>
        </span>
      </div>
      <p className="mt-1 text-xs text-gray-600" dir="ltr">
        <span className="text-gray-500">{d.aiAuditRowProviderLabel}:{" "}</span>
        <span className="font-mono">{row.provider_id}</span>
        {" · "}
        <span className="text-gray-500">{d.aiAuditRowModelLabel}:{" "}</span>
        <span className="font-mono">{row.model}</span>
      </p>
      <details
        data-testid="audit-outcome"
        className="mt-2 rounded-md border border-subtle bg-surface px-3 py-2"
      >
        <summary className="cursor-pointer text-xs text-gray-600">{d.aiAuditRowOutcomeLabel}</summary>
        {outcomeKeys.length > 0 ? (
          <ul className="mt-2 flex flex-col gap-1 text-xs text-gray-700" dir="ltr">
            {outcomeKeys.map((key) => (
              <li key={key} className="flex gap-2">
                <span className="font-mono text-gray-500">{key}:</span>
                <span className="font-mono">
                  {typeof row.outcome[key] === "string"
                    ? (row.outcome[key] as string)
                    : JSON.stringify(row.outcome[key])}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-2 text-xs text-gray-500">{d.aiAuditOutcomeRawTitle}</p>
        <pre
          dir="ltr"
          className="mt-1 max-h-40 overflow-auto rounded-md bg-surface-sunken p-2 text-xs leading-4 text-gray-700"
        >
          {JSON.stringify(row.outcome, null, 2)}
        </pre>
      </details>
    </div>
  );
}

/** One cost-ledger row: the feature · the provider + model · the tokens
 * (in/out) · the cost (the api's canonical decimal string verbatim) +
 * the currency · the accounting period. */
function CostRow({ d, row }: { d: Dictionary; row: AiAuditCostRow }): JSX.Element {
  return (
    <div
      data-testid="audit-cost-row"
      className="flex flex-wrap items-center gap-2 rounded-md border border-subtle bg-surface px-3 py-2"
    >
      <span className="text-xs font-medium text-gray-700" dir="ltr">{row.feature}</span>
      <span className="text-xs text-gray-500" dir="ltr">
        <span className="font-mono">{row.provider_id}</span>
        {" · "}
        <span className="font-mono">{row.model}</span>
      </span>
      <span className="text-xs text-gray-500" dir="ltr">
        {d.aiAuditRowTokensLabel}:{" "}
        <span className="font-mono tabular-nums">{`${row.input_tokens}/${row.output_tokens}`}</span>
      </span>
      <span className="ms-auto text-xs text-gray-700" dir="ltr">
        {d.aiAuditCostRowCostLabel}:{" "}
        <span className="font-mono tabular-nums font-semibold">{row.cost_amount}</span>{" "}
        <span className="font-mono">{row.currency_code}</span>
        {" · "}
        {d.aiAuditCostRowPeriodLabel}: <span className="font-mono">{row.period_start}</span>
      </span>
    </div>
  );
}

export function AiAuditBoard({
  locale,
  summary,
  summaryError,
  interactions,
  interactionsError,
  costs,
  costsError: initialCostsError,
}: {
  locale: Locale;
  summary: AiAuditSummary | null;
  summaryError: string | null;
  interactions: readonly AiAuditInteractionRow[];
  interactionsError: string | null;
  costs: readonly AiAuditCostRow[];
  costsError: string | null;
}): JSX.Element {
  const d = getDictionary(locale);
  const [costRows, setCostRows] = useState<readonly AiAuditCostRow[]>(costs);
  const [costsError, setCostsError] = useState<string | null>(initialCostsError);
  const [period, setPeriod] = useState("");
  const [loadingCosts, setLoadingCosts] = useState(false);
  const runRef = useRef(0);

  // The period select's own vocabulary: all + the distinct accounting
  // periods the fetched rows carry ∪ the current period (honest — the
  // select never offers a period the tenant has no ledger for).
  const periodOptions = [""];
  for (const value of [
    ...new Set([...costs.map((row) => row.period_start), summary?.periodStart ?? ""]),
  ]) {
    if (value !== "") {
      periodOptions.push(value);
    }
  }

  const loadCosts = useCallback(
    async (nextPeriod: string): Promise<void> => {
      const run = runRef.current + 1;
      runRef.current = run;
      setLoadingCosts(true);
      setCostsError(null);
      const query = nextPeriod === "" ? "" : `?period=${encodeURIComponent(nextPeriod)}`;
      const result = await bffFetch<{ rows: AiAuditCostRow[] }>(`ai/audit/costs${query}`);
      if (run !== runRef.current) {
        return; // a newer filter superseded this read
      }
      setLoadingCosts(false);
      if (!result.ok) {
        setCostRows([]);
        setCostsError(localizedApiError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setCostRows(result.data.rows);
    },
    [d],
  );

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.aiAuditTitle}>
        <p className="text-sm text-gray-600">{d.aiAuditSubtitle}</p>
      </Card>

      <Card title={d.aiAuditSummaryTitle}>
        {summary !== null ? (
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <p className="text-xs text-gray-500">{d.aiAuditSummarySpentLabel}</p>
              <p dir="ltr" className="font-mono text-lg font-semibold tabular-nums text-gray-900">
                {summary.spent}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">{d.aiAuditSummaryPeriodLabel}</p>
              {/* data-testid: the period string ALSO renders inside each
                  cost row's own <span> (the ledger's period_start axis) —
                  the scoped id keeps the test's query unambiguous without
                  weakening the render (the W-263 test catch's own repair). */}
              <p dir="ltr" data-testid="audit-summary-period" className="font-mono text-sm text-gray-700">{summary.periodStart}</p>
            </div>
          </div>
        ) : (
          <div role="alert">
            <ErrorNotice>{summaryError ?? d.aiAuditErrForbidden}</ErrorNotice>
          </div>
        )}
      </Card>

      <Card title={d.aiAuditInteractionsTitle}>
        {interactionsError !== null ? (
          <div role="alert">
            <ErrorNotice>{interactionsError}</ErrorNotice>
          </div>
        ) : interactions.length === 0 ? (
          <p data-testid="audit-interactions-empty" className="text-sm text-gray-500">
            {d.aiAuditInteractionsEmpty}
          </p>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="flex max-h-96 flex-col gap-2 overflow-y-auto"
          >
            {interactions.map((row) => (
              <InteractionRow key={row.id} d={d} row={row} />
            ))}
          </div>
        )}
      </Card>

      <Card
        title={d.aiAuditCostsTitle}
        actions={
          <div className="flex items-end gap-2">
            <div className="w-48">
              <Select
                label={d.aiAuditPeriodFilterLabel}
                value={period}
                onValueChange={(value) => {
                  setPeriod(value);
                  void loadCosts(value);
                }}
                options={periodOptions.map((value) => ({
                  value,
                  label: value === "" ? d.aiAuditPeriodAll : value,
                }))}
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={loadingCosts}
              onClick={() => void loadCosts(period)}
            >
              {d.aiSuggestionsRefreshAction}
            </Button>
          </div>
        }
      >
        {loadingCosts ? (
          <p data-testid="audit-costs-loading" className="text-sm text-gray-600">
            {d.aiAuditLoading}
          </p>
        ) : costsError !== null ? (
          <div role="alert">
            <ErrorNotice>{costsError}</ErrorNotice>
          </div>
        ) : costRows.length === 0 ? (
          <p data-testid="audit-costs-empty" className="text-sm text-gray-500">
            {d.aiAuditCostsEmpty}
          </p>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="flex max-h-96 flex-col gap-2 overflow-y-auto"
          >
            {costRows.map((row) => (
              <CostRow key={row.id} d={d} row={row} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
