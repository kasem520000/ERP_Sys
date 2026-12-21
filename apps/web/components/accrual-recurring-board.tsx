"use client";

/**
 * PHASE-068 (W-330 — T-12, D-12) — THE RECURRING TEMPLATES + THE RUNS
 * BOARD (the plan's own shape: "the recurring templates & the runs
 * board"): the W-325 generic recurring-invoice machinery's web seat
 * over the standing api family routes — THE TEMPLATE REGISTER (the
 * generic sales-invoice templates — customer, cycle, validity, next
 * run, the status ladder) + THE RUNS LEDGER (the append-only
 * generation history with the outcome vocabulary [GENERATED · SKIPPED
 * · FAILED · LOCKED] + the invoice links + the typed errors). The
 * generation is idempotent per period key (the contract_invoices
 * pattern generalized; the concurrent double-fire the graceful skip) —
 * the board renders the registers' own rows VERBATIM and never writes.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { RecurringRunRow, RecurringTemplateRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<RecurringTemplateRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  ACTIVE: "bg-success-weak text-success-text",
  PAUSED: "bg-info-weak text-info-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: RecurringTemplateRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.acrStatusDraft;
    case "ACTIVE":
      return d.acrStatusActive;
    case "PAUSED":
      return d.acrStatusPaused;
    case "RETIRED":
      return d.acrStatusRetired;
  }
}

const OUTCOME_CLASSES: Record<RecurringRunRow["outcome"], string> = {
  GENERATED: "bg-success-weak text-success-text",
  SKIPPED: "bg-weak text-gray-700",
  FAILED: "bg-danger-weak text-danger-text",
  LOCKED: "bg-info-weak text-info-text",
};

/** The runs ledger's own outcome vocabulary (the 0268 CHECK ladder —
 * the board never invents an outcome). */
function outcomeLabel(
  d: ReturnType<typeof getDictionary>,
  outcome: RecurringRunRow["outcome"],
): string {
  switch (outcome) {
    case "GENERATED":
      return d.acrRecOutcomeGenerated;
    case "SKIPPED":
      return d.acrRecOutcomeSkipped;
    case "FAILED":
      return d.acrRecOutcomeFailed;
    case "LOCKED":
      return d.acrRecOutcomeLocked;
  }
}

export function AccrualRecurringBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [templates, setTemplates] = useState<readonly RecurringTemplateRow[] | null>(null);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [runs, setRuns] = useState<readonly RecurringRunRow[] | null>(null);
  const [runsError, setRunsError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [templateRead, runRead] = await Promise.all([
      bffFetch<readonly RecurringTemplateRow[]>("sales/recurring-invoices"),
      bffFetch<readonly RecurringRunRow[]>("sales/recurring-invoice-runs"),
    ]);
    if (templateRead.ok) {
      setTemplates(templateRead.data);
      setTemplatesError(null);
    } else {
      setTemplatesError(
        localizedApiError(d, templateRead.error, templateRead.retryAfterSeconds),
      );
    }
    if (runRead.ok) {
      setRuns(runRead.data);
      setRunsError(null);
    } else {
      setRunsError(localizedApiError(d, runRead.error, runRead.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** The template brief for one run row (the register's own join — the
   * board reads the maps, never a second query). */
  const templateBrief = useCallback(
    (templateId: string): RecurringTemplateRow | undefined =>
      templates?.find((row) => row.id === templateId),
    [templates],
  );

  return (
    <div className="flex flex-col gap-4">
      {templatesError !== null ? <ErrorNotice>{templatesError}</ErrorNotice> : null}
      {runsError !== null ? <ErrorNotice>{runsError}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrRecTemplatesTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrRecTemplatesTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrRecTemplatesIntro}</p>
        {templates === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : templates.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.acrColCode}</th>
                  <th className="px-2 py-1 text-start">{d.acrColName}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecColCustomer}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecColCycle}</th>
                  <th className="px-2 py-1 text-start">{d.acrSchColWindow}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecColNextRun}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecColLastRun}</th>
                  <th className="px-2 py-1 text-start">{d.acrColCurrency}</th>
                  <th className="px-2 py-1 text-start">{d.acrColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="max-w-48 truncate px-2 py-1" dir="auto">
                      {locale === "ar" && row.nameAr !== null ? row.nameAr : row.name}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.customerId.slice(0, 8)}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.cycle}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.startDate} → {row.endDate ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.nextRunDate}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.lastRunAt ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.currencyCode}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                      >
                        {statusLabel(d, row.status)}
                      </span>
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
        aria-label={d.acrRecRunsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrRecRunsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrRecRunsIntro}</p>
        {runs === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : runs.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.acrColPeriod}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecRunColTemplate}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecRunColOutcome}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecRunColInvoice}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecRunColRanAt}</th>
                  <th className="px-2 py-1 text-start">{d.acrRecRunColError}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => {
                  const brief = templateBrief(run.templateId);
                  return (
                    <tr key={run.id} className="border-b border-subtle">
                      <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                        {run.periodKey}
                      </td>
                      <td className="max-w-48 truncate px-2 py-1" dir="auto">
                        {brief === undefined ? run.templateId.slice(0, 8) : brief.code}
                      </td>
                      <td className="px-2 py-1">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${OUTCOME_CLASSES[run.outcome]}`}
                        >
                          {outcomeLabel(d, run.outcome)}
                        </span>
                      </td>
                      <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                        {run.invoiceId === null ? "—" : "✓"}
                      </td>
                      <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                        {run.ranAt}
                      </td>
                      <td
                        className="max-w-56 truncate px-2 py-1 text-xs text-gray-600"
                        dir="auto"
                      >
                        {run.error ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.acrRecIdempotencyNote}</p>
      </section>
    </div>
  );
}
