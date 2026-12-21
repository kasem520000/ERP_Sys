"use client";

/**
 * PHASE-068 (W-330 — T-12, D-12) — THE DEFERRED & PREPAID BALANCES
 * BOARD (the plan's own shape: "the deferred/prepaid balances"): the
 * W-321/W-323 balance folds' web seat over the standing api family
 * routes — THE LIABILITY BALANCES (the deferred-revenue report: the
 * per-customer/contract groups with their linked schedules — the
 * deferred Σ scheduled − Σ released · the released-to-date · the
 * remaining grid — what releases when) + THE COVERAGE BALANCES (the
 * prepaid-expense report: the per-supplier groups with their coverage
 * windows — the amortized-to-date · the remaining grid). The tie
 * Σ released + Σ remaining = the schedule amount EXACTLY is the
 * engine's own completeness law re-proven at every read — the board
 * renders the fold VERBATIM, never a re-derived number.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  DeferredBalancesReport,
  DeferredScheduleBalance,
  PrepaidBalancesReport,
  PrepaidScheduleBalance,
} from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** One group's schedule-row face — the shared column set the deferred
 * and prepaid folds share (the released/amortized face differs by
 * family, carried as a parameter). */
function ScheduleRows({
  locale,
  d,
  schedules,
  releasedFace,
  releasedLabel,
  selectedId,
  onSelect,
  remainingTitle,
  remainingPeriodLabel,
  remainingAmountLabel,
}: {
  locale: Locale;
  d: ReturnType<typeof getDictionary>;
  schedules: readonly (DeferredScheduleBalance | PrepaidScheduleBalance)[];
  releasedFace: "released" | "amortized";
  releasedLabel: string;
  selectedId: string;
  onSelect: (id: string) => void;
  remainingTitle: string;
  remainingPeriodLabel: string;
  remainingAmountLabel: string;
}): JSX.Element {
  const selected = schedules.find((row) => row.scheduleId === selectedId) ?? null;
  return (
    <div className="flex flex-col gap-3">
      <div className="max-h-64 overflow-y-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-subtle text-gray-700">
              <th className="px-2 py-1 text-start">{d.acrColCode}</th>
              <th className="px-2 py-1 text-start">{d.acrBalColInvoice}</th>
              <th className="px-2 py-1 text-start">{d.acrColRule}</th>
              <th className="px-2 py-1 text-start">{d.acrColAmount}</th>
              <th className="px-2 py-1 text-start">{releasedLabel}</th>
              <th className="px-2 py-1 text-start">{d.acrBalColRemaining}</th>
              <th className="px-2 py-1 text-start">{d.acrSchColWindow}</th>
              <th className="px-2 py-1 text-start">{d.acrColPostedThrough}</th>
              <th className="px-2 py-1 text-start">{d.acrColSelect}</th>
            </tr>
          </thead>
          <tbody>
            {schedules.map((row) => (
              <tr key={row.scheduleId} className="border-b border-subtle">
                <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                  {row.code}
                </td>
                <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                  {row.invoiceNo ?? "—"}
                </td>
                <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                  {row.rule}
                </td>
                <td dir="ltr" className="px-2 py-1 tabular-nums">
                  {row.amount}
                </td>
                <td dir="ltr" className="px-2 py-1 tabular-nums">
                  {releasedFace === "released" ? row.releasedTotal : row.amortizedTotal}
                </td>
                <td dir="ltr" className="px-2 py-1 tabular-nums font-medium">
                  {row.remainingTotal}
                </td>
                <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                  {row.startDate} → {row.endDate}
                </td>
                <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                  {row.postedThrough ?? "—"}
                </td>
                <td className="px-2 py-1">
                  <Button
                    variant="secondary"
                    onClick={() => onSelect(selectedId === row.scheduleId ? "" : row.scheduleId)}
                  >
                    {selectedId === row.scheduleId ? d.acrHideAct : d.acrViewAct}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected === null ? null : (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-gray-900">{remainingTitle}</h3>
          {selected.remainingGrid.length === 0 ? (
            <InfoNotice>{d.acrEmpty}</InfoNotice>
          ) : (
            <div className="max-h-40 overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-gray-700">
                    <th className="px-2 py-1 text-start">{remainingPeriodLabel}</th>
                    <th className="px-2 py-1 text-start">{remainingAmountLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.remainingGrid.map((slice) => (
                    <tr key={slice.periodKey} className="border-b border-subtle">
                      <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                        {slice.periodKey}
                      </td>
                      <td dir="ltr" className="px-2 py-1 tabular-nums">
                        {slice.amount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <p className="max-w-3xl text-xs text-gray-600">{d.acrBalTieNote}</p>
      <p className="max-w-3xl text-xs text-gray-600">{d.acrBalStampNote}</p>
      <span className="hidden">{locale}</span>
    </div>
  );
}

export function AccrualBalancesBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [deferred, setDeferred] = useState<DeferredBalancesReport | null>(null);
  const [deferredError, setDeferredError] = useState<string | null>(null);
  const [prepaid, setPrepaid] = useState<PrepaidBalancesReport | null>(null);
  const [prepaidError, setPrepaidError] = useState<string | null>(null);
  const [selectedDeferred, setSelectedDeferred] = useState<string>("");
  const [selectedPrepaid, setSelectedPrepaid] = useState<string>("");

  const load = useCallback(async () => {
    const [deferredRead, prepaidRead] = await Promise.all([
      bffFetch<DeferredBalancesReport>("accounting/deferred-balances"),
      bffFetch<PrepaidBalancesReport>("accounting/prepaid-balances"),
    ]);
    if (deferredRead.ok) {
      setDeferred(deferredRead.data);
      setDeferredError(null);
    } else {
      setDeferredError(localizedApiError(d, deferredRead.error, deferredRead.retryAfterSeconds));
    }
    if (prepaidRead.ok) {
      setPrepaid(prepaidRead.data);
      setPrepaidError(null);
    } else {
      setPrepaidError(localizedApiError(d, prepaidRead.error, prepaidRead.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4">
      {deferredError !== null ? <ErrorNotice>{deferredError}</ErrorNotice> : null}
      {prepaidError !== null ? <ErrorNotice>{prepaidError}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrBalDeferredTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrBalDeferredTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrBalDeferredIntro}</p>
        {deferred === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : deferred.groups.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="flex flex-col gap-4">
            <dl className="grid max-w-md grid-cols-1 gap-1 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrBalTotalsDeferred}</dt>
                <dd dir="ltr" className="tabular-nums font-medium">
                  {deferred.totals.deferredTotal}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrBalTotalsReleased}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {deferred.totals.releasedTotal}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrBalTotalsRemaining}</dt>
                <dd dir="ltr" className="tabular-nums font-medium">
                  {deferred.totals.remainingTotal}
                </dd>
              </div>
            </dl>
            {deferred.groups.map((group) => (
              <div key={`${group.customerId}|${group.contractId ?? ""}`} className="rounded border border-subtle p-3">
                <h3 className="mb-1 text-sm font-semibold text-gray-900" dir="auto">
                  {locale === "ar" && group.customerNameAr !== null
                    ? group.customerNameAr
                    : (group.customerName ?? group.customerId)}
                  {group.contractId === null ? "" : ` — ${group.contractId.slice(0, 8)}`}
                </h3>
                <p className="mb-2 text-xs text-gray-600">
                  {d.acrBalColSchedules}: <span dir="ltr" className="tabular-nums">{group.scheduleCount}</span>
                </p>
                <ScheduleRows
                  locale={locale}
                  d={d}
                  schedules={group.schedules}
                  releasedFace="released"
                  releasedLabel={d.acrBalColReleased}
                  selectedId={selectedDeferred}
                  onSelect={setSelectedDeferred}
                  remainingTitle={d.acrBalRemainingGridTitle}
                  remainingPeriodLabel={d.acrColPeriod}
                  remainingAmountLabel={d.acrColAmount}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrBalPrepaidTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrBalPrepaidTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrBalPrepaidIntro}</p>
        {prepaid === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : prepaid.groups.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="flex flex-col gap-4">
            <dl className="grid max-w-md grid-cols-1 gap-1 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrBalTotalsPrepaid}</dt>
                <dd dir="ltr" className="tabular-nums font-medium">
                  {prepaid.totals.prepaidTotal}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrBalTotalsAmortized}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {prepaid.totals.amortizedTotal}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrBalTotalsRemaining}</dt>
                <dd dir="ltr" className="tabular-nums font-medium">
                  {prepaid.totals.remainingTotal}
                </dd>
              </div>
            </dl>
            {prepaid.groups.map((group) => (
              <div key={group.supplierId} className="rounded border border-subtle p-3">
                <h3 className="mb-1 text-sm font-semibold text-gray-900" dir="auto">
                  {locale === "ar" && group.supplierNameAr !== null
                    ? group.supplierNameAr
                    : (group.supplierName ?? group.supplierId)}
                </h3>
                <p className="mb-2 text-xs text-gray-600">
                  {d.acrBalColSchedules}: <span dir="ltr" className="tabular-nums">{group.scheduleCount}</span>
                </p>
                <ScheduleRows
                  locale={locale}
                  d={d}
                  schedules={group.schedules}
                  releasedFace="amortized"
                  releasedLabel={d.acrBalColAmortized}
                  selectedId={selectedPrepaid}
                  onSelect={setSelectedPrepaid}
                  remainingTitle={d.acrBalRemainingGridTitle}
                  remainingPeriodLabel={d.acrColPeriod}
                  remainingAmountLabel={d.acrColAmount}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
