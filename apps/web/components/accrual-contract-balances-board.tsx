"use client";

/**
 * PHASE-068 (W-330 — T-12, D-12) — THE CONTRACT BALANCES + THE RPO
 * BOARD (the plan's own shape: "the contract balances + the RPO"): the
 * W-328 derivation engine's web seat over the standing api family
 * routes — THE BALANCE REGISTER (the latest stamp per contract: the
 * recognized-vs-billed derivation with the IFRS-15 classification —
 * CONTRACT_ASSET when recognized > billed [L2-14] ·
 * CONTRACT_LIABILITY when billed > recognized [L2-17] — the
 * computation stamps are append-only, the register IS the audit) + THE
 * RPO DISCLOSURE (the transaction price allocated to unsatisfied
 * obligations with the expected timing — the pending grid's own due
 * dates; the weighted rules' named obligations one per row, the
 * ratably window's remaining ladder its own single obligation). The
 * board renders the engine's own folds VERBATIM and never writes.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  ContractBalanceBoardRow,
  RpoDisclosureReport,
  RpoObligationRow,
} from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const KIND_CLASSES: Record<ContractBalanceBoardRow["balanceKind"], string> = {
  CONTRACT_ASSET: "bg-info-weak text-info-text",
  CONTRACT_LIABILITY: "bg-danger-weak text-danger-text",
};

/** The IFRS-15 classification localized (the derivation's own pure
 * domain verdict — the board never re-classifies). */
function kindLabel(
  d: ReturnType<typeof getDictionary>,
  kind: ContractBalanceBoardRow["balanceKind"],
): string {
  return kind === "CONTRACT_ASSET" ? d.acrCbKindAsset : d.acrCbKindLiability;
}

/** The obligation's own shape (a named obligation vs the over-time
 * window's remaining ladder — the fold's own vocabulary). */
function shapeLabel(
  d: ReturnType<typeof getDictionary>,
  shape: RpoObligationRow["obligationShape"],
): string {
  return shape === "OBLIGATION" ? d.acrCbShapeObligation : d.acrCbShapeWindow;
}

export function AccrualContractBalancesBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [balances, setBalances] = useState<readonly ContractBalanceBoardRow[] | null>(null);
  const [balancesError, setBalancesError] = useState<string | null>(null);
  const [rpo, setRpo] = useState<RpoDisclosureReport | null>(null);
  const [rpoError, setRpoError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [balanceRead, rpoRead] = await Promise.all([
      bffFetch<readonly ContractBalanceBoardRow[]>("sales/contract-balances"),
      bffFetch<RpoDisclosureReport>("sales/rpo-disclosure"),
    ]);
    if (balanceRead.ok) {
      setBalances(balanceRead.data);
      setBalancesError(null);
    } else {
      setBalancesError(
        localizedApiError(d, balanceRead.error, balanceRead.retryAfterSeconds),
      );
    }
    if (rpoRead.ok) {
      setRpo(rpoRead.data);
      setRpoError(null);
    } else {
      setRpoError(localizedApiError(d, rpoRead.error, rpoRead.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4">
      {balancesError !== null ? <ErrorNotice>{balancesError}</ErrorNotice> : null}
      {rpoError !== null ? <ErrorNotice>{rpoError}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrCbBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrCbBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrCbBoardIntro}</p>
        {balances === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : balances.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.acrCbColCode}</th>
                  <th className="px-2 py-1 text-start">{d.acrCbColContract}</th>
                  <th className="px-2 py-1 text-start">{d.acrCbColKind}</th>
                  <th className="px-2 py-1 text-start">{d.acrCbColAsOf}</th>
                  <th className="px-2 py-1 text-start">{d.acrCbColRecognized}</th>
                  <th className="px-2 py-1 text-start">{d.acrCbColBilled}</th>
                  <th className="px-2 py-1 text-start">{d.acrCbColBalance}</th>
                  <th className="px-2 py-1 text-start">{d.acrColCurrency}</th>
                  <th className="px-2 py-1 text-start">{d.acrCbColComputedAt}</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="max-w-48 truncate px-2 py-1" dir="auto">
                      {row.contractNo ?? row.contractTitle}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${KIND_CLASSES[row.balanceKind]}`}
                      >
                        {kindLabel(d, row.balanceKind)}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.asOf}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.recognizedAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.billedAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums font-medium">
                      {row.balanceAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.currencyCode}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.computedAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.acrCbStampNote}</p>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.acrCbRpoTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.acrCbRpoTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.acrCbRpoIntro}</p>
        {rpo === null ? (
          <p className="text-sm text-gray-600">{d.acrLoading}</p>
        ) : rpo.contracts.length === 0 ? (
          <InfoNotice>{d.acrEmpty}</InfoNotice>
        ) : (
          <div className="flex flex-col gap-4">
            <dl className="grid max-w-md grid-cols-1 gap-1 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrCbRpoTotalsRpo}</dt>
                <dd dir="ltr" className="tabular-nums font-medium">
                  {rpo.totals.rpoTotal}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">{d.acrCbRpoTotalsContracts}</dt>
                <dd dir="ltr" className="tabular-nums">
                  {rpo.totals.contractsCount}
                </dd>
              </div>
            </dl>
            {rpo.contracts.map((contract) => (
              <div key={contract.contractId} className="rounded border border-subtle p-3">
                <h3 className="mb-1 text-sm font-semibold text-gray-900" dir="auto">
                  {contract.contractNo ?? contract.contractTitle}
                </h3>
                <p className="mb-2 text-xs text-gray-600">
                  {d.acrCbColBalance}:{" "}
                  <span dir="ltr" className="tabular-nums font-medium">
                    {contract.rpoTotal}
                  </span>{" "}
                  {contract.currencyCode}
                </p>
                {contract.obligations.length === 0 ? (
                  <InfoNotice>{d.acrEmpty}</InfoNotice>
                ) : (
                  <div className="max-h-56 overflow-y-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b border-subtle text-gray-700">
                          <th className="px-2 py-1 text-start">{d.acrCbRpoColSchedule}</th>
                          <th className="px-2 py-1 text-start">{d.acrCbRpoColObligation}</th>
                          <th className="px-2 py-1 text-start">{d.acrCbRpoColShape}</th>
                          <th className="px-2 py-1 text-start">{d.acrCbRpoColRemaining}</th>
                          <th className="px-2 py-1 text-start">{d.acrCbRpoColTiming}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {contract.obligations.map((obligation) => (
                          <tr key={obligation.scheduleId} className="border-b border-subtle">
                            <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                              {obligation.scheduleCode}
                            </td>
                            <td className="max-w-48 truncate px-2 py-1" dir="auto">
                              {locale === "ar" && obligation.labelAr !== null
                                ? obligation.labelAr
                                : obligation.label}
                            </td>
                            <td className="px-2 py-1 text-xs text-gray-700">
                              {shapeLabel(d, obligation.obligationShape)}
                            </td>
                            <td dir="ltr" className="px-2 py-1 tabular-nums font-medium">
                              {obligation.remainingAmount}
                            </td>
                            <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                              {obligation.expectedTiming
                                .map((slice) => slice.periodKey)
                                .join(" · ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 max-w-3xl text-xs text-gray-600">{d.acrCbRpoNote}</p>
      </section>
    </div>
  );
}
