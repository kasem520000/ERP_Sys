"use client";

/**
 * PHASE-068 (W-330 — T-12, D-12) — THE CUSTOMER STANDING-ORDERS BOARD
 * (the plan's own shape: "the standing orders"): the W-326 engine's web
 * seat over the standing api family routes — THE REGISTER (the
 * standing-order rows with their cycle + validity window + the
 * max-commitment cap + the released-to-date + the price-locked posture)
 * — the release discipline mirrors the blanket_orders law (the
 * over-release the typed rejection; the releases idempotent per period
 * key). The board renders the register's own rows VERBATIM and never
 * writes.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { StandingOrderRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<StandingOrderRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  ACTIVE: "bg-success-weak text-success-text",
  PAUSED: "bg-info-weak text-info-text",
  CLOSED: "bg-weak text-gray-700",
  RETIRED: "bg-danger-weak text-danger-text",
};

function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: StandingOrderRow["status"],
): string {
  switch (status) {
    case "DRAFT":
      return d.acrStatusDraft;
    case "ACTIVE":
      return d.acrStatusActive;
    case "PAUSED":
      return d.acrStatusPaused;
    case "CLOSED":
      return d.acrSoStatusClosed;
    case "RETIRED":
      return d.acrStatusRetired;
  }
}

export function AccrualStandingOrdersBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly StandingOrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly StandingOrderRow[]>("sales/standing-orders");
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
        aria-label={d.acrSoBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrSoBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrSoBoardIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.acrSoColStandingNo}</th>
                  <th className="px-2 py-1 text-start">{d.acrColName}</th>
                  <th className="px-2 py-1 text-start">{d.acrSoColCycle}</th>
                  <th className="px-2 py-1 text-start">{d.acrSchColWindow}</th>
                  <th className="px-2 py-1 text-start">{d.acrSoColNextRelease}</th>
                  <th className="px-2 py-1 text-start">{d.acrSoColLastRelease}</th>
                  <th className="px-2 py-1 text-start">{d.acrSoColMaxCommitment}</th>
                  <th className="px-2 py-1 text-start">{d.acrSoColReleased}</th>
                  <th className="px-2 py-1 text-start">{d.acrSoColPriceLocked}</th>
                  <th className="px-2 py-1 text-start">{d.acrColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.standingNo}
                    </td>
                    <td className="max-w-48 truncate px-2 py-1" dir="auto">
                      {locale === "ar" && row.titleAr !== null ? row.titleAr : row.title}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.cycle}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.validFrom} → {row.validTo}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.nextReleaseDate}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.lastReleasePeriodKey ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.maxCommitmentAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums font-medium">
                      {row.releasedAmount}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {row.priceLocked ? d.acrSoPriceLocked : d.acrSoPriceFloating}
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
        <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.acrSoCapNote}</p>
      </section>
    </div>
  );
}
