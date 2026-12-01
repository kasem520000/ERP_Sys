"use client";

/**
 * PHASE-053 (W-63 — T-14, T-02/D-11) THE DAILY CASH-POSITION BOARD —
 * the per-account drill-down with the per-currency posted balances +
 * the pending in/out planes (the in-flight documents' expected base —
 * the pending money documents' base figures ride
 * COALESCE(exchange_rate, 1), never a NULL-poisoned sum) + the AR/AP
 * open-items face + the totals.
 *
 * THE DATA-SLOT SHAPE: the page server-fetches today's position; the
 * load act posts the exact asOf query; every figure renders the
 * position service's own arithmetic VERBATIM.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiErrorBody, CashPositionAccountView, CashPositionView } from "../lib/api-types";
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

export function TreasuryPositionBoard({
  locale,
  initialPosition,
  positionError,
}: {
  locale: Locale;
  initialPosition: CashPositionView | null;
  positionError: ApiErrorBody | null;
}): JSX.Element {
  const d = getDictionary(locale);
  const [error, setError] = useState<ApiErrorBody | null>(positionError);
  const [busy, setBusy] = useState(false);

  const [position, setPosition] = useState<CashPositionView | null>(initialPosition);
  const [asOf, setAsOf] = useState(initialPosition?.asOf.slice(0, 10) ?? "");
  const [accountDetail, setAccountDetail] = useState<CashPositionAccountView | null>(null);

  async function loadPosition(): Promise<void> {
    if (asOf === "") return;
    setBusy(true);
    setError(null);
    const view = await bffFetch<CashPositionView>(`treasury/cash-position?asOf=${asOf}`);
    setBusy(false);
    if (!view.ok) {
      setError(view.error);
      return;
    }
    setPosition(view.data);
  }

  const localizedError = error === null ? null : localizedTreasuryError(d, error);

  const accountColumns: DataTableColumn<CashPositionAccountView>[] = [
    {
      id: "name",
      header: activeLocaleHeader(d.treasuryAccountsTitle),
      accessor: (row) => row.name,
      render: (row) => <span>{locale === "ar" && row.nameAr !== null ? row.nameAr : row.name}</span>,
    },
    {
      id: "type",
      header: activeLocaleHeader(d.treasuryPositionType),
      accessor: (row) => row.type,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.type}
        </span>
      ),
    },
    {
      id: "postedBalance",
      header: activeLocaleHeader(d.treasuryPositionPosted),
      accessor: (row) => row.postedBalance,
      render: (row) => (
        <span>
          {moneyCell(row.postedBalance)}{" "}
          <span className="text-xs text-gray-500" dir="ltr">
            {row.currencyCode}
          </span>
        </span>
      ),
    },
    {
      id: "postedBase",
      header: activeLocaleHeader(d.treasuryPositionPostedBase),
      accessor: (row) => row.postedBase,
      render: (row) => moneyCell(row.postedBase),
    },
    {
      id: "pendingIn",
      header: activeLocaleHeader(d.treasuryPositionPendingIn),
      accessor: (row) => row.pendingIn?.baseDueByAsOf ?? "",
      render: (row) =>
        row.pendingIn === null ? (
          <span className="text-gray-400">—</span>
        ) : (
          moneyCell(row.pendingIn.baseDueByAsOf)
        ),
    },
    {
      id: "pendingOut",
      header: activeLocaleHeader(d.treasuryPositionPendingOut),
      accessor: (row) => row.pendingOut?.baseDueByAsOf ?? "",
      render: (row) =>
        row.pendingOut === null ? (
          <span className="text-gray-400">—</span>
        ) : (
          moneyCell(row.pendingOut.baseDueByAsOf)
        ),
    },
    {
      id: "expectedBase",
      header: activeLocaleHeader(d.treasuryPositionExpected),
      accessor: (row) => row.expectedBase,
      render: (row) => (
        <span className="font-medium font-mono tabular-nums" dir="ltr">
          {row.expectedBase}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (row) => row.id,
      render: (row) => (
        <Button variant="secondary" onClick={() => setAccountDetail(row)} disabled={busy}>
          {d.treasuryPositionDetail}
        </Button>
      ),
    },
  ];

  const openItemsColumns = (
    title: string,
  ): DataTableColumn<{ currencyCode: string; baseTotal: string; itemCount: number }>[] => [
    {
      id: "currency",
      header: activeLocaleHeader(title),
      accessor: (row) => row.currencyCode,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.currencyCode}
        </span>
      ),
    },
    {
      id: "baseTotal",
      header: activeLocaleHeader(d.treasuryPositionBaseTotal),
      accessor: (row) => row.baseTotal,
      render: (row) => moneyCell(row.baseTotal),
    },
    {
      id: "count",
      header: activeLocaleHeader(d.treasuryPositionCount),
      accessor: (row) => String(row.itemCount),
      render: (row) => (
        <span className="tabular-nums" dir="ltr">
          {row.itemCount}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}

      <Card title={d.treasuryPositionHeading}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingIcAsOf}</span>
            <input
              type="date"
              value={asOf}
              onChange={(event) => setAsOf(event.target.value)}
              className="rounded-md border border-input bg-background px-3 py-2"
            />
          </label>
          <Button onClick={() => void loadPosition()} disabled={busy || asOf === ""}>
            {d.accountingStatementsLoad}
          </Button>
        </div>
        {position !== null ? (
          <div className="mt-3 rounded-md border border-subtle p-3 text-sm">
            <p className="flex justify-between">
              <span>{d.treasuryPositionPostedBase}</span>
              {moneyCell(position.totals.postedBase)}
            </p>
            <p className="mt-1 flex justify-between">
              <span>{d.treasuryPositionPendingIn}</span>
              {moneyCell(position.totals.pendingInBase)}
            </p>
            <p className="mt-1 flex justify-between">
              <span>{d.treasuryPositionPendingOut}</span>
              {moneyCell(position.totals.pendingOutBase)}
            </p>
            <p className="mt-1 flex justify-between font-medium">
              <span>{d.treasuryPositionExpected}</span>
              {moneyCell(position.totals.expectedBase)}
            </p>
            <p className="mt-1 flex justify-between text-gray-600">
              <span>{`${d.treasuryPositionUpcoming} · IN`}</span>
              {moneyCell(position.totals.upcomingInBase)}
            </p>
            <p className="mt-1 flex justify-between text-gray-600">
              <span>{`${d.treasuryPositionUpcoming} · OUT`}</span>
              {moneyCell(position.totals.upcomingOutBase)}
            </p>
            <p className="mt-1 flex justify-between text-gray-600">
              <span>{d.treasuryPositionArOpen}</span>
              {moneyCell(position.totals.arOpenBase)}
            </p>
            <p className="mt-1 flex justify-between text-gray-600">
              <span>{d.treasuryPositionApOpen}</span>
              {moneyCell(position.totals.apOpenBase)}
            </p>
          </div>
        ) : null}
      </Card>

      {position !== null ? (
        <Card title={d.treasuryPositionAccounts}>
          <DataTable
            columns={accountColumns}
            rows={[...position.accounts]}
            rowKey={(row) => row.id}
            empty={{ title: d.treasuryPositionEmpty }}
          />
        </Card>
      ) : null}

      {position !== null ? (
        <Card title={d.treasuryPositionOpenItems}>
          <div className="flex flex-col gap-4">
            <DataTable
              columns={openItemsColumns(d.treasuryPositionArOpen)}
              rows={[...position.openItems.arOpen]}
              rowKey={(row) => row.currencyCode}
              empty={{ title: d.treasuryPositionEmpty }}
            />
            <DataTable
              columns={openItemsColumns(d.treasuryPositionApOpen)}
              rows={[...position.openItems.apOpen]}
              rowKey={(row) => row.currencyCode}
              empty={{ title: d.treasuryPositionEmpty }}
            />
          </div>
        </Card>
      ) : null}

      {accountDetail !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setAccountDetail(null);
            }
          }}
          title={`${d.treasuryPositionDetail} — ${
            locale === "ar" && accountDetail.nameAr !== null ? accountDetail.nameAr : accountDetail.name
          }`}
        >
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              {`${d.treasuryPositionPosted}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {accountDetail.postedBalance}
              </span>{" "}
              <span className="text-xs text-gray-500" dir="ltr">
                {accountDetail.currencyCode}
              </span>
              {` · ${d.treasuryPositionPostedBase}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {accountDetail.postedBase}
              </span>
            </p>
            <div className="rounded-md border border-subtle p-2">
              <p className="mb-1 text-sm font-medium">{d.treasuryPositionByCurrency}</p>
              {accountDetail.postedByCurrency.length === 0 ? (
                <p className="text-sm text-gray-500">{d.treasuryPositionEmpty}</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {accountDetail.postedByCurrency.map((row) => (
                    <li key={row.currencyCode} className="flex justify-between">
                      <span className="font-mono text-xs" dir="ltr">
                        {row.currencyCode}
                      </span>
                      <span className="font-mono tabular-nums" dir="ltr">
                        {`${row.balance} (${row.baseBalance})`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {accountDetail.pendingIn !== null ? (
              <p className="text-sm">
                {`${d.treasuryPositionPendingIn}: `}
                <span className="font-mono tabular-nums" dir="ltr">
                  {accountDetail.pendingIn.baseDueByAsOf}
                </span>
                {` (${accountDetail.pendingIn.countDueByAsOf}) · ${d.treasuryPositionUpcoming}: `}
                <span className="font-mono tabular-nums" dir="ltr">
                  {accountDetail.pendingIn.baseUpcoming}
                </span>
              </p>
            ) : null}
            {accountDetail.pendingOut !== null ? (
              <p className="text-sm">
                {`${d.treasuryPositionPendingOut}: `}
                <span className="font-mono tabular-nums" dir="ltr">
                  {accountDetail.pendingOut.baseDueByAsOf}
                </span>
                {` (${accountDetail.pendingOut.countDueByAsOf}) · ${d.treasuryPositionUpcoming}: `}
                <span className="font-mono tabular-nums" dir="ltr">
                  {accountDetail.pendingOut.baseUpcoming}
                </span>
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setAccountDetail(null)}>
                {d.commonCancel}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
