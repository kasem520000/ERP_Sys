"use client";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASONAL BUDGET MATERIALIZATION —
 * the pack card's budget tab (the materialization plane):
 *
 * 1. THE EXISTING-PLANES LAW: the pack's budget_template becomes a REAL
 *    DRAFT budget through the EXISTING budgeting services (a real
 *    BudgetVersionService.create + BudgetGridService.replaceGrid — the
 *    day-proportional spread over the fiscal periods overlapping the
 *    window, Decimal-exact at 4dp with the remainder on the LAST
 *    period). The tab renders the template's own lines (the readout —
 *    frozen at activation, the locked plan) + the materialize act.
 * 2. THE NO-LINES FLOOR: a pack without template lines refuses the
 *    act honestly (the api's own typed refusal — never a silently
 *    empty budget); the button stays disabled with the note.
 * 3. THE RESULT: the materialization's own answer renders verbatim
 *    (the budget code + the line count + the year total) + the door
 *    into the EXISTING budget workspace (the budget's own card —
 *    never a parallel budget surface here).
 * 4. THE PICKER FALLBACK: when the fiscal-years read was unavailable,
 *    the form degrades to the manual-id input (the print-studio
 *    manual run-id precedent).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { LinkButton } from "./link-button";
import { bffFetch } from "../lib/client-api";
import type {
  AccountRow,
  FiscalYearRow,
  SeasonBudgetMaterialized,
  SeasonPackView,
} from "../lib/api-types";
import { localizedName } from "../lib/messages";

export function SeasonPackBudget({
  locale,
  pack,
  accounts,
  fiscalYears,
  canManage,
}: {
  locale: Locale;
  pack: SeasonPackView;
  accounts: readonly AccountRow[];
  fiscalYears: readonly FiscalYearRow[];
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const [fiscalYearId, setFiscalYearId] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SeasonBudgetMaterialized | null>(null);

  const lines = pack.budgetTemplate.lines;
  const accountLabel = (accountId: string): string => {
    const account = accounts.find((candidate) => candidate.id === accountId);
    if (account === undefined) {
      return accountId;
    }
    return `${account.code} — ${localizedName(account.name, account.nameAr, locale)}`;
  };

  async function materialize(): Promise<void> {
    setBusy(true);
    setNotice(null);
    setError(null);
    setResult(null);
    const response = await bffFetch<SeasonBudgetMaterialized>(
      `localization/season-packs/${pack.id}/budget`,
      {
        method: "POST",
        body: {
          fiscalYearId,
          name: name === "" ? null : name,
          note: note === "" ? null : note,
        },
      },
    );
    setBusy(false);
    if (!response.ok) {
      // The typed refusals surface honestly: the no-lines floor, the
      // no-overlap SeasonBudgetWindowError, the existing planes' own
      // validation — each with its status, never a guessed budget.
      setError(`${d.seasonPacksActionFailed} (${response.status})`);
      return;
    }
    setResult(response.data);
    setNotice(d.seasonPacksBudgetMaterializedNotice);
  }

  return (
    <Card title={d.seasonPacksBudgetTitle} description={d.seasonPacksBudgetHint}>
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {lines.length === 0 ? (
        <InfoNotice>{d.seasonPacksBudgetNoLines}</InfoNotice>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-sm" data-testid="season-budget-template">
            <thead>
              <tr className="border-b border-subtle text-xs text-gray-500">
                <th className="py-2 pe-3 text-start">{d.seasonPacksTemplateAccountLabel}</th>
                <th className="py-2 pe-3 text-start">{d.seasonPacksTemplateAmountLabel}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={`${line.accountId}-${index}`} className="border-b border-subtle">
                  <td className="py-2 pe-3">{accountLabel(line.accountId)}</td>
                  <td className="py-2 pe-3 font-mono tabular-nums" dir="ltr">
                    {line.amount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canManage && lines.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-subtle pt-3">
          {fiscalYears.length > 0 ? (
            <div className="w-56">
              <Select
                id="season-budget-year"
                label={d.seasonPacksBudgetYearLabel}
                value={fiscalYearId}
                onValueChange={setFiscalYearId}
                options={fiscalYears.map((year) => ({
                  value: year.id,
                  label: `${year.name} (${year.startDate} … ${year.endDate})`,
                }))}
              />
            </div>
          ) : (
            <div className="w-56">
              <Input
                label={d.seasonPacksBudgetYearLabel}
                value={fiscalYearId}
                onValueChange={setFiscalYearId}
                hint={d.seasonPacksManualIdHint}
                mono
              />
            </div>
          )}
          <div className="w-56">
            <Input
              label={d.seasonPacksBudgetNameLabel}
              value={name}
              onValueChange={setName}
            />
          </div>
          <div className="w-56">
            <Input
              label={d.seasonPacksBudgetNoteLabel}
              value={note}
              onValueChange={setNote}
            />
          </div>
          <Button
            disabled={busy || fiscalYearId === ""}
            onClick={() => void materialize()}
          >
            {d.seasonPacksBudgetMaterializeAction}
          </Button>
        </div>
      ) : null}
      {result !== null ? (
        <div
          data-testid="season-budget-result"
          className="mt-3 flex flex-col gap-1 rounded-md border border-default bg-surface-card px-3 py-2"
        >
          <p className="text-sm text-gray-900">
            {d.seasonPacksBudgetResultCode}: <span className="font-mono">{result.code}</span>
          </p>
          <p className="text-sm text-gray-900">
            {d.seasonPacksBudgetResultLines}:{" "}
            <span className="font-mono tabular-nums" dir="ltr">
              {result.lineCount}
            </span>
          </p>
          <p className="text-sm text-gray-900">
            {d.seasonPacksBudgetResultTotal}:{" "}
            <span className="font-mono tabular-nums" dir="ltr">
              {result.yearTotal}
            </span>
          </p>
          <div>
            <LinkButton href={`/${locale}/budgeting/${result.budgetId}`} variant="secondary">
              {d.seasonPacksBudgetOpenAction}
            </LinkButton>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
