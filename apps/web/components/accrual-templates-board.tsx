"use client";

/**
 * PHASE-068 (W-330 — T-12, D-12) — THE ACCRUAL TEMPLATES + THE
 * CLOSE-CHECKLIST SECTION (the plan's own shape: "the accrual templates
 * + the close-checklist section of T-06"): the W-324 auto-reversal
 * engine's web seat over the standing api family routes — THE ACCRUAL
 * REGISTER (the AT_CLOSE template walk with the pair state: the accrual
 * journal link + the reversal journal link) + THE CLOSE-CHECKLIST
 * SECTION (§2.9's «what released, what remains, what reverses
 * tomorrow»: the pending templates · the generated accruals [DRAFT ·
 * awaiting approval · posted] · the reversals scheduled for tomorrow's
 * period + the overdue catch-up board). The pair posts exactly once
 * each (BR-119) — the board renders the engine's own folds VERBATIM and
 * never writes.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { AccrualChecklistSection, AccrualTemplateRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

function kindLabel(
  d: ReturnType<typeof getDictionary>,
  kind: AccrualTemplateRow["accrualKind"],
): string {
  switch (kind) {
    case "EXPENSE_ACCRUAL":
      return d.acrTmplKindExpense;
    case "REVENUE_ACCRUAL":
      return d.acrTmplKindRevenue;
    case "OTHER":
      return d.acrTmplKindOther;
    case null:
      return "—";
  }
}

function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: AccrualTemplateRow["status"],
): string {
  return status === "ACTIVE" ? d.acrStatusActive : d.acrTmplStatusPaused;
}

const PERIOD_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function AccrualTemplatesBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly AccrualTemplateRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodKey, setPeriodKey] = useState<string>("");
  const [section, setSection] = useState<AccrualChecklistSection | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly AccrualTemplateRow[]>("accounting/accruals");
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

  /** THE CLOSE-CHECKLIST READ — the period's own section fold (what
   * released, what remains, what reverses tomorrow). */
  const loadSection = useCallback(async () => {
    const key = periodKey.trim();
    if (!PERIOD_KEY_RE.test(key)) {
      setSection(null);
      setSectionError(d.acrTmplChecklistPeriodInvalid);
      return;
    }
    const result = await bffFetch<AccrualChecklistSection>(
      `accounting/accruals/close-checklist?periodKey=${encodeURIComponent(key)}`,
    );
    if (result.ok) {
      setSection(result.data);
      setSectionError(null);
    } else {
      setSection(null);
      setSectionError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }, [d, periodKey]);

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrTmplBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrTmplBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrTmplBoardIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.acrTmplColName}</th>
                  <th className="px-2 py-1 text-start">{d.acrTmplColKind}</th>
                  <th className="px-2 py-1 text-start">{d.acrSchColWindow}</th>
                  <th className="px-2 py-1 text-start">{d.acrTmplColNextRun}</th>
                  <th className="px-2 py-1 text-start">{d.acrTmplColLastRun}</th>
                  <th className="px-2 py-1 text-start">{d.acrColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.acrTmplColAccrualJournal}</th>
                  <th className="px-2 py-1 text-start">{d.acrTmplColReversalJournal}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td className="max-w-56 truncate px-2 py-1" dir="auto">
                      {row.name}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {kindLabel(d, row.accrualKind)}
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
                    <td className="px-2 py-1">
                      <span className="inline-flex rounded-full bg-weak px-2 py-0.5 text-xs font-medium text-gray-700">
                        {statusLabel(d, row.status)}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.accrualJournalId === null ? "—" : "✓"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.reversalJournalId === null ? "—" : "✓"}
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
        aria-label={d.acrTmplChecklistTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrTmplChecklistTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrTmplChecklistIntro}</p>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="acr-checklist-period"
            label={d.acrTmplChecklistPeriodLabel}
            type="text"
            value={periodKey}
            onValueChange={setPeriodKey}
            bidiIsolate
          />
          <div>
            <Button variant="primary" onClick={() => void loadSection()}>
              {d.acrTmplChecklistLoadAct}
            </Button>
          </div>
        </div>
        {sectionError !== null ? <div className="mt-2"><ErrorNotice>{sectionError}</ErrorNotice></div> : null}
        {section !== null ? (
          <div className="mt-3 flex flex-col gap-4">
            <dl className="grid max-w-md grid-cols-1 gap-1 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrTmplTotalsTemplates}</dt>
                <dd dir="ltr" className="tabular-nums">{section.totals.templates}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrTmplTotalsPending}</dt>
                <dd dir="ltr" className="tabular-nums">{section.totals.pending}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrTmplTotalsGenerated}</dt>
                <dd dir="ltr" className="tabular-nums">{section.totals.generated}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrTmplTotalsAwaiting}</dt>
                <dd dir="ltr" className="tabular-nums">{section.totals.awaitingApproval}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrTmplTotalsPosted}</dt>
                <dd dir="ltr" className="tabular-nums">{section.totals.posted}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrTmplTotalsTomorrow}</dt>
                <dd dir="ltr" className="tabular-nums">{section.totals.reversalsTomorrow}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrTmplTotalsOverdue}</dt>
                <dd dir="ltr" className="tabular-nums">{section.totals.reversalsOverdue}</dd>
              </div>
            </dl>

            <div>
              <h3 className="mb-1 text-sm font-semibold text-gray-900">{d.acrTmplPendingTitle}</h3>
              {section.pendingTemplates.length === 0 ? (
                <InfoNotice>{d.acrEmpty}</InfoNotice>
              ) : (
                <div className="max-h-40 overflow-y-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-subtle text-gray-700">
                        <th className="px-2 py-1 text-start">{d.acrTmplColName}</th>
                        <th className="px-2 py-1 text-start">{d.acrTmplColKind}</th>
                        <th className="px-2 py-1 text-start">{d.acrTmplColNextRun}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {section.pendingTemplates.map((row) => (
                        <tr key={row.templateId} className="border-b border-subtle">
                          <td className="max-w-56 truncate px-2 py-1" dir="auto">{row.name}</td>
                          <td className="px-2 py-1 text-xs text-gray-700">{row.accrualKind ?? "—"}</td>
                          <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">{row.nextRunDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-1 text-sm font-semibold text-gray-900">{d.acrTmplGeneratedTitle}</h3>
              {section.generated.length === 0 ? (
                <InfoNotice>{d.acrEmpty}</InfoNotice>
              ) : (
                <div className="max-h-48 overflow-y-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-subtle text-gray-700">
                        <th className="px-2 py-1 text-start">{d.acrTmplColName}</th>
                        <th className="px-2 py-1 text-start">{d.acrTmplGeneratedColEntryDate}</th>
                        <th className="px-2 py-1 text-start">{d.acrTmplGeneratedColDraftStatus}</th>
                        <th className="px-2 py-1 text-start">{d.acrColAmount}</th>
                        <th className="px-2 py-1 text-start">{d.acrTmplGeneratedColReversalFor}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {section.generated.map((row) => (
                        <tr key={row.draftId} className="border-b border-subtle">
                          <td className="max-w-48 truncate px-2 py-1" dir="auto">{row.name}</td>
                          <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">{row.entryDate}</td>
                          <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                            {row.draftStatus}
                          </td>
                          <td dir="ltr" className="px-2 py-1 tabular-nums">{row.amount ?? "—"}</td>
                          <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                            {row.reversalScheduledFor}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-1 text-sm font-semibold text-gray-900">{d.acrTmplReversalsTitle}</h3>
              {section.reversalsTomorrow.length === 0 && section.reversalsOverdue.length === 0 ? (
                <InfoNotice>{d.acrEmpty}</InfoNotice>
              ) : (
                <div className="max-h-48 overflow-y-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-subtle text-gray-700">
                        <th className="px-2 py-1 text-start">{d.acrTmplColName}</th>
                        <th className="px-2 py-1 text-start">{d.acrTmplReversalsColPeriod}</th>
                        <th className="px-2 py-1 text-start">{d.acrTmplReversalsColDate}</th>
                        <th className="px-2 py-1 text-start">{d.acrColAmount}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {section.reversalsOverdue.map((row) => (
                        <tr key={`overdue-${row.draftId}`} className="border-b border-subtle bg-danger-weak">
                          <td className="max-w-48 truncate px-2 py-1" dir="auto">
                            {row.name} — {d.acrTmplOverdueBadge}
                          </td>
                          <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                            {row.accrualPeriodKey}
                          </td>
                          <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">{row.reversalDate}</td>
                          <td dir="ltr" className="px-2 py-1 tabular-nums">{row.amount ?? "—"}</td>
                        </tr>
                      ))}
                      {section.reversalsTomorrow.map((row) => (
                        <tr key={`tomorrow-${row.draftId}`} className="border-b border-subtle">
                          <td className="max-w-48 truncate px-2 py-1" dir="auto">{row.name}</td>
                          <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                            {row.accrualPeriodKey}
                          </td>
                          <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">{row.reversalDate}</td>
                          <td dir="ltr" className="px-2 py-1 tabular-nums">{row.amount ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-2 max-w-3xl text-xs text-gray-600">{d.acrTmplPairNote}</p>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
