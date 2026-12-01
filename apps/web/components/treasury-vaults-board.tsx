"use client";

/**
 * PHASE-053 (W-63 — T-14, T-07/T-08/D-12) THE VAULT REGISTERS — the
 * safes with the custody assignment + the multi-currency cash boxes:
 * the balances per currency per box (the decimal discipline preserved
 * — the store's own SUM walk rendered VERBATIM) + the vault
 * transactions' own ledger + THE TRANSACTION ACT (direction · the
 * cash account · the counter GL account · the amount at its own
 * rate — the posting rides the standing machinery) + THE CLOSE ACT.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, Input, useToast, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ApiErrorBody,
  CashAccountRow,
  VaultBalanceRow,
  VaultRow,
  VaultTransactionRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedTreasuryError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

function moneyCell(value: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr">
      {value}
    </span>
  );
}

function uuidCell(value: string): JSX.Element {
  return (
    <span className="font-mono text-xs text-gray-600" dir="ltr" title={value}>
      {value.slice(0, 8)}…
    </span>
  );
}

export function TreasuryVaultsBoard({
  locale,
  initialVaults,
  vaultsError,
  initialCashAccounts,
  canAct,
}: {
  locale: Locale;
  initialVaults: readonly VaultRow[] | null;
  vaultsError: ApiErrorBody | null;
  initialCashAccounts: readonly CashAccountRow[] | null;
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(vaultsError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [vaults, setVaults] = useState<readonly VaultRow[] | null>(initialVaults);

  // The create dialog's own state.
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [location, setLocation] = useState("");
  const [custodianId, setCustodianId] = useState("");
  const [note, setNote] = useState("");

  // The detail dialog's own state (the balances + the transactions).
  const [detailVault, setDetailVault] = useState<VaultRow | null>(null);
  const [balances, setBalances] = useState<readonly VaultBalanceRow[]>([]);
  const [transactions, setTransactions] = useState<readonly VaultTransactionRow[]>([]);

  // The transaction dialog's own state.
  const [txTarget, setTxTarget] = useState<VaultRow | null>(null);
  const [txDirection, setTxDirection] = useState<"IN" | "OUT">("IN");
  const [txCashAccountId, setTxCashAccountId] = useState("");
  const [txCounterAccountId, setTxCounterAccountId] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txCurrency, setTxCurrency] = useState("");
  const [txRate, setTxRate] = useState("");
  const [txValueDate, setTxValueDate] = useState("");
  const [txMemo, setTxMemo] = useState("");

  async function refreshVaults(): Promise<void> {
    const refreshed = await bffFetch<readonly VaultRow[]>("treasury/vaults");
    if (refreshed.ok) {
      setVaults(refreshed.data);
    }
  }

  async function createVault(): Promise<void> {
    if (code.trim() === "" || name.trim() === "" || nameAr.trim() === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const created = await bffFetch<VaultRow>("treasury/vaults", {
      method: "POST",
      body: {
        code: code.trim(),
        name: name.trim(),
        nameAr: nameAr.trim(),
        ...(location.trim() === "" ? {} : { location: location.trim() }),
        ...(custodianId.trim() === "" ? {} : { custodianEmployeeId: custodianId.trim() }),
        ...(note.trim() === "" ? {} : { note: note.trim() }),
      },
    });
    setBusy(false);
    if (!created.ok) {
      setError(created.error);
      return;
    }
    await refreshVaults();
    setCreateOpen(false);
    setCode("");
    setName("");
    setNameAr("");
    setLocation("");
    setCustodianId("");
    setNote("");
    setNotice(d.treasuryVaultCreated);
    toast({ tone: "success", title: d.treasuryVaultCreated });
  }

  async function openDetail(row: VaultRow): Promise<void> {
    setBusy(true);
    setError(null);
    const [balanceView, txView] = await Promise.all([
      bffFetch<readonly VaultBalanceRow[]>(`treasury/vaults/${row.id}/balances`),
      bffFetch<readonly VaultTransactionRow[]>(`treasury/vaults/${row.id}/transactions`),
    ]);
    setBusy(false);
    if (!balanceView.ok) {
      setError(balanceView.error);
      return;
    }
    if (!txView.ok) {
      setError(txView.error);
      return;
    }
    setDetailVault(row);
    setBalances(balanceView.data);
    setTransactions(txView.data);
  }

  async function addTransaction(): Promise<void> {
    if (
      txTarget === null ||
      txCashAccountId === "" ||
      txCounterAccountId === "" ||
      txAmount.trim() === "" ||
      txValueDate === ""
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const added = await bffFetch<VaultTransactionRow>(`treasury/vaults/${txTarget.id}/transactions`, {
      method: "POST",
      body: {
        direction: txDirection,
        cashAccountId: txCashAccountId,
        counterAccountId: txCounterAccountId,
        amount: txAmount.trim(),
        ...(txCurrency.trim() === "" ? {} : { currencyCode: txCurrency.trim().toUpperCase() }),
        exchangeRate: txRate.trim() === "" ? "1" : txRate.trim(),
        valueDate: txValueDate,
        ...(txMemo.trim() === "" ? {} : { memo: txMemo.trim() }),
      },
    });
    setBusy(false);
    if (!added.ok) {
      setError(added.error);
      return;
    }
    setTxTarget(null);
    setTxAmount("");
    setTxMemo("");
    setNotice(d.treasuryVaultTxAdded);
    if (detailVault !== null && detailVault.id === txTarget.id) {
      await openDetail(txTarget);
    }
  }

  async function closeVault(row: VaultRow): Promise<void> {
    if (!window.confirm(d.treasuryVaultCloseConfirm)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const closed = await bffFetch<VaultRow>(`treasury/vaults/${row.id}/close`, {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!closed.ok) {
      setError(closed.error);
      return;
    }
    await refreshVaults();
    setNotice(d.treasuryVaultClosed);
  }

  const localizedError = error === null ? null : localizedTreasuryError(d, error);

  const vaultColumns: DataTableColumn<VaultRow>[] = [
    {
      id: "code",
      header: activeLocaleHeader(d.accountingDimensionsCode),
      accessor: (row) => row.code,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.code}
        </span>
      ),
    },
    {
      id: "name",
      header: activeLocaleHeader(d.accountingDimensionsName),
      accessor: (row) => row.name,
      render: (row) => <span>{locale === "ar" ? row.nameAr : row.name}</span>,
    },
    {
      id: "location",
      header: activeLocaleHeader(d.treasuryVaultLocation),
      accessor: (row) => row.location ?? "",
      render: (row) =>
        row.location === null ? <span className="text-gray-400">—</span> : <span>{row.location}</span>,
    },
    {
      id: "custodian",
      header: activeLocaleHeader(d.treasuryVaultCustodian),
      accessor: (row) => row.custodianEmployeeId ?? "",
      render: (row) =>
        row.custodianEmployeeId === null ? (
          <span className="text-gray-400">—</span>
        ) : (
          uuidCell(row.custodianEmployeeId)
        ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => (
        <span
          className={
            row.status === "ACTIVE"
              ? "rounded-sm border border-success-border bg-success-bg px-1.5 py-0.5 text-xs text-success-text"
              : "rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600"
          }
        >
          {row.status}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex gap-2">
          <Button variant="secondary" onClick={() => void openDetail(row)} disabled={busy}>
            {d.treasuryVaultDetail}
          </Button>
          {!canAct || row.status !== "ACTIVE" ? null : (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setTxTarget(row);
                  setTxValueDate("");
                }}
                disabled={busy}
              >
                {d.treasuryVaultAddTx}
              </Button>
              <Button variant="secondary" onClick={() => void closeVault(row)} disabled={busy}>
                {d.treasuryVaultClose}
              </Button>
            </>
          )}
        </span>
      ),
    },
  ];

  const balanceColumns: DataTableColumn<VaultBalanceRow>[] = [
    {
      id: "currency",
      header: activeLocaleHeader(d.accountingColCurrency),
      accessor: (row) => row.currencyCode,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.currencyCode}
        </span>
      ),
    },
    {
      id: "amount",
      header: activeLocaleHeader(d.treasuryVaultAmount),
      accessor: (row) => row.amount,
      render: (row) => moneyCell(row.amount),
    },
    {
      id: "baseAmount",
      header: activeLocaleHeader(d.accountingIcAmountBase),
      accessor: (row) => row.baseAmount,
      render: (row) => moneyCell(row.baseAmount),
    },
    {
      id: "count",
      header: activeLocaleHeader(d.treasuryPositionCount),
      accessor: (row) => String(row.movementCount),
      render: (row) => (
        <span className="tabular-nums" dir="ltr">
          {row.movementCount}
        </span>
      ),
    },
  ];

  const txColumns: DataTableColumn<VaultTransactionRow>[] = [
    {
      id: "valueDate",
      header: activeLocaleHeader(d.treasuryVaultValueDate),
      accessor: (row) => row.valueDate,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {formatDateTime(row.valueDate, locale)}
        </span>
      ),
    },
    {
      id: "direction",
      header: activeLocaleHeader(d.treasuryForecastDirection),
      accessor: (row) => row.direction,
      render: (row) => (
        <span className={row.direction === "IN" ? "text-success-text" : "text-danger-text"}>
          {row.direction}
        </span>
      ),
    },
    {
      id: "amount",
      header: activeLocaleHeader(d.treasuryVaultAmount),
      accessor: (row) => row.amount,
      render: (row) => (
        <span>
          {moneyCell(row.amount)}{" "}
          <span className="text-xs text-gray-500" dir="ltr">
            {row.currencyCode}
          </span>
        </span>
      ),
    },
    {
      id: "baseAmount",
      header: activeLocaleHeader(d.accountingIcAmountBase),
      accessor: (row) => row.baseAmount,
      render: (row) => moneyCell(row.baseAmount),
    },
    {
      id: "source",
      header: activeLocaleHeader(d.accountingNettingSource),
      accessor: (row) => row.sourceType,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {`${row.sourceType}:${row.sourceId.slice(0, 8)}…`}
        </span>
      ),
    },
    {
      id: "memo",
      header: activeLocaleHeader(d.accountingDescription),
      accessor: (row) => row.memo ?? "",
      render: (row) =>
        row.memo === null ? (
          <span className="text-gray-400">—</span>
        ) : (
          <span>{locale === "ar" && row.memoAr !== null ? row.memoAr : row.memo}</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <Card
        title={d.treasuryVaultHeading}
        actions={
          canAct ? (
            <Button onClick={() => setCreateOpen(true)} disabled={busy}>
              {d.treasuryVaultCreate}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={vaultColumns}
          rows={[...(vaults ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.treasuryVaultEmpty }}
        />
      </Card>

      {createOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setCreateOpen(false);
            }
          }}
          title={d.treasuryVaultCreate}
        >
          <div className="flex flex-col gap-3">
            <Input label={d.accountingDimensionsCode} value={code} onValueChange={setCode} mono />
            <Input label={d.accountingDimensionsName} value={name} onValueChange={setName} />
            <Input label={d.accountingDimensionsNameAr} value={nameAr} onValueChange={setNameAr} />
            <Input label={d.treasuryVaultLocation} value={location} onValueChange={setLocation} />
            <Input
              label={d.treasuryVaultCustodian}
              value={custodianId}
              onValueChange={setCustodianId}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
            <Input label={d.accountingDescription} value={note} onValueChange={setNote} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                onClick={() => void createVault()}
                disabled={busy || code.trim() === "" || name.trim() === "" || nameAr.trim() === ""}
              >
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {detailVault !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setDetailVault(null);
            }
          }}
          title={`${d.treasuryVaultDetail} — ${locale === "ar" ? detailVault.nameAr : detailVault.name}`}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            <p className="text-sm font-medium">{d.treasuryVaultBalances}</p>
            <DataTable
              columns={balanceColumns}
              rows={[...balances]}
              rowKey={(row) => row.currencyCode}
              empty={{ title: d.treasuryVaultEmpty }}
            />
            <p className="text-sm font-medium">{d.treasuryVaultTransactions}</p>
            <DataTable
              columns={txColumns}
              rows={[...transactions]}
              rowKey={(row) => row.id}
              empty={{ title: d.treasuryVaultEmpty }}
            />
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setDetailVault(null)}>
                {d.commonCancel}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {txTarget !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setTxTarget(null);
            }
          }}
          title={`${d.treasuryVaultAddTx} — ${locale === "ar" ? txTarget.nameAr : txTarget.name}`}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryForecastDirection}</span>
              <select
                value={txDirection}
                onChange={(event) => setTxDirection(event.target.value as "IN" | "OUT")}
                className="rounded-md border border-input bg-background px-3 py-2"
              >
                <option value="IN">{d.treasuryForecastInflow}</option>
                <option value="OUT">{d.treasuryForecastOutflow}</option>
              </select>
            </label>
            {initialCashAccounts !== null && initialCashAccounts.length > 0 ? (
              <label className="flex flex-col gap-1 text-sm">
                <span>{d.treasuryAccountsTitle}</span>
                <select
                  value={txCashAccountId}
                  onChange={(event) => setTxCashAccountId(event.target.value)}
                  className="min-w-56 rounded-md border border-input bg-background px-3 py-2"
                >
                  <option value="">—</option>
                  {initialCashAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {`${account.name} (${account.currencyCode})`}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <Input
                label={d.treasuryAccountsTitle}
                value={txCashAccountId}
                onValueChange={setTxCashAccountId}
                placeholder="00000000-0000-0000-0000-000000000000"
                mono
              />
            )}
            <Input
              label={d.treasuryVaultCounterAccount}
              value={txCounterAccountId}
              onValueChange={setTxCounterAccountId}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
            <Input label={d.treasuryVaultAmount} value={txAmount} onValueChange={setTxAmount} mono />
            <Input
              label={d.accountingColCurrency}
              value={txCurrency}
              onValueChange={setTxCurrency}
              placeholder="SAR"
              mono
            />
            <Input
              label={d.accountingIcRate}
              value={txRate}
              onValueChange={setTxRate}
              hint={d.treasuryForecastRateHint}
              mono
            />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryVaultValueDate}</span>
              <input
                type="date"
                value={txValueDate}
                onChange={(event) => setTxValueDate(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
              />
            </label>
            <Input label={d.accountingDescription} value={txMemo} onValueChange={setTxMemo} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setTxTarget(null)}>
                {d.commonCancel}
              </Button>
              <Button
                onClick={() => void addTransaction()}
                disabled={
                  busy ||
                  txCashAccountId === "" ||
                  txCounterAccountId === "" ||
                  txAmount.trim() === "" ||
                  txValueDate === ""
                }
              >
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
