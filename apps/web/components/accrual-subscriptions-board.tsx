"use client";

/**
 * PHASE-068 (W-330 — T-12, D-12) — THE SUBSCRIPTIONS & USAGE BOARD (the
 * plan's own shape: "the usage/subscription board"): the W-327
 * subscription-depth engine's web seat over the standing api family
 * routes — THE METERED-USAGE REGISTER (the ingested events with their
 * contract + metered fee item + occurred-at timestamp + the
 * quantity/unit pair — NO price ever rides the event) + THE HONEST
 * UNRATED QUEUE (the per-event queue reason: awaiting the billing run
 * · an unpriced plan line · no plan line · the plan line already
 * invoiced · the contract not billing — never a guessed rate,
 * D-07/BR-120). The board renders the register's own rows VERBATIM and
 * never writes.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { UsageEventBoardRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The queue's own taxonomy localized (the honest reason vocabulary —
 * an unrated event queues, never a guessed rate). */
function queueReasonLabel(
  d: ReturnType<typeof getDictionary>,
  code: UsageEventBoardRow["queueReason"] extends infer T | null
    ? T extends { code: infer C }
      ? C
      : never
    : never,
): string {
  switch (code) {
    case "AWAITING_BILLING_RUN":
      return d.acrUseQueueAwaiting;
    case "UNPRICED_PLAN_LINE":
      return d.acrUseQueueUnpriced;
    case "NO_PLAN_LINE":
      return d.acrUseQueueNoPlan;
    case "PLAN_LINE_INVOICED":
      return d.acrUseQueueInvoiced;
    case "CONTRACT_NOT_BILLING":
      return d.acrUseQueueNotBilling;
  }
}

export function AccrualSubscriptionsBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly UsageEventBoardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly UsageEventBoardRow[]>("sales/usage-events");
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

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrUseBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrUseBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrUseBoardIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.acrUseColOccurredAt}</th>
                  <th className="px-2 py-1 text-start">{d.acrUseColContract}</th>
                  <th className="px-2 py-1 text-start">{d.acrUseColFeeItem}</th>
                  <th className="px-2 py-1 text-start">{d.acrUseColQty}</th>
                  <th className="px-2 py-1 text-start">{d.acrUseColUnit}</th>
                  <th className="px-2 py-1 text-start">{d.acrUseColRatedStatus}</th>
                  <th className="px-2 py-1 text-start">{d.acrUseColRatedAt}</th>
                  <th className="px-2 py-1 text-start">{d.acrUseColQueueReason}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ event, queueReason }) => (
                  <tr key={event.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {event.occurredAt}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {event.contractId.slice(0, 8)}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {event.feeItemId.slice(0, 8)}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {event.quantity}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {event.unit}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          event.ratedStatus === "RATED"
                            ? "bg-success-weak text-success-text"
                            : "bg-weak text-gray-700"
                        }`}
                      >
                        {event.ratedStatus === "RATED" ? d.acrUseRated : d.acrUseUnrated}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {event.ratedAt ?? "—"}
                    </td>
                    <td className="max-w-56 truncate px-2 py-1 text-xs text-gray-700">
                      {queueReason === null ? "—" : queueReasonLabel(d, queueReason.code)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.acrUseFloorNote}</p>
      </section>
    </div>
  );
}
