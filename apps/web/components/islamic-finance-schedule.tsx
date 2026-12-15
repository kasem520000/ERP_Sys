"use client";

/**
 * PHASE-063 (W-239 — T-09, DF-10): THE INSTALLMENT SCHEDULE GRID — the
 * contract card's deferred schedule (the plan's own name for the
 * surface family): the api's OWN derived rows rendered with the
 * DUAL-DATE discipline on every schedule date (the due dates + the
 * settle act's paid_on — the per-user calendar preference, the fiscal
 * machinery stays Gregorian), the murabaha identity per installment
 * rendered verbatim (total = cost + markup — the 0230 CHECK), and the
 * SETTLE act per row.
 *
 * 1. THE SETTLE GATING (rendered): the settle act renders ONLY on an
 *    ACTIVE contract for a session carrying the SoD poster key
 *    localization.islamic-finance.post, and ONLY on an unsettled row
 *    (scheduled/due) — the api's own typed refusals (the
 *    already-settled re-settle converges, the cancelled refuses
 *    typed) stay the enforcement; a paid row renders its paid_on
 *    stamp (never a button), a cancelled/waived row renders nothing.
 * 2. THE SETTLE LAW (rendered): the settle act posts NO journal — the
 *    fixed markup was recognized ONCE at the posting act and is
 *    NEVER re-valued with time; the register flip (paid + paid_on) is
 *    the whole act, and the LAST settle flips the contract completed
 *    (the confirm says exactly that).
 * 3. THE Σ IDENTITY (the schedule law's own voice at the display
 *    floor): the footer's sums ride the EXACT BigInt 4dp fold
 *    (sumMoney4 — never a binary float): Σ totals = cost + markup to
 *    the cent, the remainder on the last installment included.
 * 4. THE HONEST REFRESH: every successful settle re-reads the
 *    schedule through the caller's own callback (the row's state is
 *    the api's own, never a local guess).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { DualDate } from "./dual-date";
import { ErrorNotice, InfoNotice } from "./notices";
import { bffFetch } from "../lib/client-api";
import type {
  IslamicFinanceContractStatus,
  IslamicFinanceInstallmentView,
} from "../lib/api-types";
import {
  islamicFinanceInstallmentStatusClass,
  islamicFinanceInstallmentStatusLabel,
  sumMoney4,
} from "../lib/islamic-finance-labels";
import type { CalendarPreference } from "../lib/hijri-calendar";

export function IslamicFinanceSchedule({
  locale,
  calendar,
  contractId,
  contractStatus,
  initialInstallments,
  canPost,
  onSettled,
}: {
  locale: Locale;
  calendar: CalendarPreference;
  contractId: string;
  contractStatus: IslamicFinanceContractStatus;
  initialInstallments: readonly IslamicFinanceInstallmentView[];
  /** The SoD poster key's own affordance floor (the settle act). */
  canPost: boolean;
  onSettled?: () => void | Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly IslamicFinanceInstallmentView[]>(initialInstallments);
  const [busySeq, setBusySeq] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function settle(seqNo: number): Promise<void> {
    if (!window.confirm(d.islamicFinanceSettleConfirm)) {
      return;
    }
    setBusySeq(seqNo);
    setError(null);
    setNotice(null);
    const result = await bffFetch<IslamicFinanceInstallmentView>(
      `localization/islamic-finance/contracts/${contractId}/installments/${seqNo}/settle`,
      { method: "POST", body: {} },
    );
    setBusySeq(null);
    if (result.ok) {
      setNotice(d.islamicFinanceSettledNotice);
      // The honest refresh — the whole schedule (the LAST settle
      // flips the contract completed; the caller re-reads its own
      // register too).
      const refreshed = await bffFetch<readonly IslamicFinanceInstallmentView[]>(
        `localization/islamic-finance/contracts/${contractId}/installments`,
      );
      if (refreshed.ok) {
        setRows(refreshed.data);
      }
      await onSettled?.();
      return;
    }
    // A refused settle (the typed state/invalid shapes — the api's own
    // floors) surfaces with its status: the row never guesses a state
    // the api refused.
    setError(`${d.islamicFinanceActionFailed} (${result.status})`);
  }

  const totals = {
    cost: sumMoney4(rows.map((row) => row.costAmount)),
    markup: sumMoney4(rows.map((row) => row.markupAmount)),
    total: sumMoney4(rows.map((row) => row.totalAmount)),
  };

  return (
    <Card title={d.islamicFinanceScheduleTitle} description={d.islamicFinanceScheduleHint}>
      {notice !== null ? <InfoNotice>{notice}</InfoNotice> : null}
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {rows.length === 0 ? (
        <p data-testid="islamic-finance-schedule-empty" className="mt-3 text-sm text-gray-500">
          {d.islamicFinanceScheduleEmpty}
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-160 text-sm" data-testid="islamic-finance-schedule-grid">
            <thead>
              <tr className="border-b border-subtle text-start text-xs text-gray-500">
                <th className="py-2 pe-3 text-start">{d.islamicFinanceColSeq}</th>
                <th className="py-2 pe-3 text-start">{d.islamicFinanceColDueDate}</th>
                <th className="py-2 pe-3 text-start">{d.islamicFinanceColCost}</th>
                <th className="py-2 pe-3 text-start">{d.islamicFinanceColMarkup}</th>
                <th className="py-2 pe-3 text-start">{d.islamicFinanceColTotal}</th>
                <th className="py-2 pe-3 text-start">{d.islamicFinanceColStatus}</th>
                <th className="py-2 pe-3 text-start">{d.islamicFinanceColPaidOn}</th>
                {canPost ? <th className="py-2 pe-3" aria-hidden="true" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  data-testid={`islamic-finance-installment-row-${row.seqNo}`}
                  className="border-b border-subtle"
                >
                  <td className="py-2 pe-3 tabular-nums" dir="ltr">
                    {row.seqNo}
                  </td>
                  <td className="py-2 pe-3">
                    <DualDate iso={row.dueDate} calendar={calendar} locale={locale} />
                  </td>
                  <td className="py-2 pe-3 tabular-nums" dir="ltr">
                    {row.costAmount}
                  </td>
                  <td className="py-2 pe-3 tabular-nums" dir="ltr">
                    {row.markupAmount}
                  </td>
                  <td className="py-2 pe-3 tabular-nums" dir="ltr">
                    {row.totalAmount}
                  </td>
                  <td className="py-2 pe-3">
                    <span className={islamicFinanceInstallmentStatusClass(row.status)}>
                      {islamicFinanceInstallmentStatusLabel(d, row.status)}
                    </span>
                  </td>
                  <td className="py-2 pe-3">
                    {row.paidOn !== null ? (
                      <DualDate iso={row.paidOn} calendar={calendar} locale={locale} />
                    ) : (
                      "—"
                    )}
                  </td>
                  {canPost ? (
                    <td className="py-2 pe-3">
                      {contractStatus === "active" &&
                      (row.status === "scheduled" || row.status === "due") ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busySeq === row.seqNo}
                          data-testid={`islamic-finance-settle-${row.seqNo}`}
                          onClick={() => void settle(row.seqNo)}
                        >
                          {d.islamicFinanceSettleAction}
                        </Button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr
                data-testid="islamic-finance-schedule-sum"
                className="border-t border-subtle text-sm font-medium"
              >
                <td className="py-2 pe-3" colSpan={2}>
                  {d.islamicFinanceScheduleTotalRow}
                </td>
                <td className="py-2 pe-3 tabular-nums" dir="ltr">
                  {totals.cost}
                </td>
                <td className="py-2 pe-3 tabular-nums" dir="ltr">
                  {totals.markup}
                </td>
                <td className="py-2 pe-3 tabular-nums" dir="ltr">
                  {totals.total}
                </td>
                <td className="py-2 pe-3" colSpan={canPost ? 3 : 2}>
                  <span className="text-xs font-normal text-gray-600">
                    {d.islamicFinanceScheduleIdentityNote}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}
