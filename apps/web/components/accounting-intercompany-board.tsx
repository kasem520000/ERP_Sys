"use client";

/**
 * PHASE-053 (W-63 — T-13, A-10/D-09/D-15, G-70) THE INTERCOMPANY
 * BOARD — the paired per-tenant vouchers (the create act posts the
 * issuer's IC AP + the counterparty's IC AR through the platform
 * plane — zero cross-tenant session writes) + THE COUNTERPARTY INBOX
 * (the trade links: each side sees its own row; propose → match (the
 * acting tenant's own tolerance DATA) → in-transit → received) + THE
 * CLEARANCE STATEMENT (كشف المقاصة — the per-pair AR/AP netting over
 * the posted legs + the elimination evidence feed).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the vouchers + the
 * links; every act rides the bffFetch client path with the
 * typed-refusal surfaces (the cross-tenant guards + the tolerance law
 * rendered through the localized mapper).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, Input, useToast, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ApiErrorBody,
  IcClearanceView,
  IcTradeLinkRow,
  IcVoucherRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedAccountingError } from "../lib/messages";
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

export function AccountingIntercompanyBoard({
  locale,
  initialVouchers,
  vouchersError,
  initialLinks,
  linksError,
  canAct,
}: {
  locale: Locale;
  initialVouchers: readonly IcVoucherRow[] | null;
  vouchersError: ApiErrorBody | null;
  initialLinks: readonly IcTradeLinkRow[] | null;
  linksError: ApiErrorBody | null;
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(vouchersError ?? linksError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [vouchers, setVouchers] = useState<readonly IcVoucherRow[] | null>(initialVouchers);
  const [links, setLinks] = useState<readonly IcTradeLinkRow[] | null>(initialLinks);

  // The create dialog's own state.
  const [createOpen, setCreateOpen] = useState(false);
  const [counterpartyId, setCounterpartyId] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [exchangeRate, setExchangeRate] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");

  // The propose dialog's own state.
  const [proposeOpen, setProposeOpen] = useState(false);
  const [soId, setSoId] = useState("");
  const [proposeCounterparty, setProposeCounterparty] = useState("");
  const [note, setNote] = useState("");

  // The clearance statement's own state.
  const [clearanceGroupId, setClearanceGroupId] = useState("");
  const [clearanceAsOf, setClearanceAsOf] = useState("");
  const [clearance, setClearance] = useState<IcClearanceView | null>(null);
  const [clearanceError, setClearanceError] = useState<ApiErrorBody | null>(null);

  async function refreshVouchers(): Promise<void> {
    const refreshed = await bffFetch<readonly IcVoucherRow[]>("accounting/intercompany/vouchers");
    if (refreshed.ok) {
      setVouchers(refreshed.data);
    }
  }

  async function refreshLinks(): Promise<void> {
    const refreshed = await bffFetch<readonly IcTradeLinkRow[]>("accounting/intercompany/trade/links");
    if (refreshed.ok) {
      setLinks(refreshed.data);
    }
  }

  async function createVoucher(): Promise<void> {
    if (counterpartyId === "" || entryDate === "" || amount.trim() === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const created = await bffFetch<IcVoucherRow>("accounting/intercompany/vouchers", {
      method: "POST",
      body: {
        counterpartyTenantId: counterpartyId,
        entryDate,
        ...(currencyCode.trim() === "" ? {} : { currencyCode: currencyCode.trim().toUpperCase() }),
        ...(exchangeRate.trim() === "" ? {} : { exchangeRate: exchangeRate.trim() }),
        amount: amount.trim(),
        ...(description.trim() === "" ? {} : { description: description.trim() }),
      },
    });
    setBusy(false);
    if (!created.ok) {
      setError(created.error);
      return;
    }
    await refreshVouchers();
    setCreateOpen(false);
    setAmount("");
    setDescription("");
    setNotice(d.accountingIcCreated);
    toast({ tone: "success", title: d.accountingIcCreated });
  }

  async function voucherAct(row: IcVoucherRow, action: string, body?: unknown): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const acted = await bffFetch<IcVoucherRow>(
      `accounting/intercompany/vouchers/${row.id}/${action}`,
      { method: "POST", body: body ?? {} },
    );
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    await refreshVouchers();
    setNotice(acted.data.status);
  }

  async function linkAct(correlationKey: string, action: string): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const acted = await bffFetch<IcTradeLinkRow>(
      `accounting/intercompany/trade/links/${correlationKey}/${action}`,
      { method: "POST", body: {} },
    );
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    await refreshLinks();
    setNotice(acted.data.status);
  }

  async function proposePair(): Promise<void> {
    if (soId === "" || proposeCounterparty === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const proposed = await bffFetch<unknown>("accounting/intercompany/trade/propose", {
      method: "POST",
      body: {
        soId,
        counterpartyTenantId: proposeCounterparty,
        ...(note.trim() === "" ? {} : { note: note.trim() }),
      },
    });
    setBusy(false);
    if (!proposed.ok) {
      setError(proposed.error);
      return;
    }
    await refreshLinks();
    setProposeOpen(false);
    setSoId("");
    setNote("");
    setNotice(d.accountingIcPropose);
  }

  async function loadClearance(): Promise<void> {
    if (clearanceGroupId === "" || clearanceAsOf === "") return;
    setBusy(true);
    setClearanceError(null);
    const statement = await bffFetch<IcClearanceView>(
      `accounting/intercompany/trade/clearance?groupId=${clearanceGroupId}&asOf=${clearanceAsOf}`,
    );
    setBusy(false);
    if (!statement.ok) {
      setClearanceError(statement.error);
      setClearance(null);
      return;
    }
    setClearance(statement.data);
  }

  const localizedError = error === null ? null : localizedAccountingError(d, error);
  const localizedClearanceError =
    clearanceError === null ? null : localizedAccountingError(d, clearanceError);

  const voucherColumns: DataTableColumn<IcVoucherRow>[] = [
    {
      id: "voucherNo",
      header: activeLocaleHeader(d.accountingIcVoucherNo),
      accessor: (row) => row.voucherNo,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.voucherNo}
        </span>
      ),
    },
    {
      id: "counterparty",
      header: activeLocaleHeader(d.accountingIcCounterparty),
      accessor: (row) => row.counterpartyTenantId,
      render: (row) => uuidCell(row.counterpartyTenantId),
    },
    {
      id: "correlationKey",
      header: activeLocaleHeader(d.accountingIcCorrelationKey),
      accessor: (row) => row.correlationKey,
      render: (row) => uuidCell(row.correlationKey),
    },
    {
      id: "entryDate",
      header: activeLocaleHeader(d.accountingIcEntryDate),
      accessor: (row) => row.entryDate,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {formatDateTime(row.entryDate, locale)}
        </span>
      ),
    },
    {
      id: "amount",
      header: activeLocaleHeader(d.accountingIcAmount),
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
      id: "amountBase",
      header: activeLocaleHeader(d.accountingIcAmountBase),
      accessor: (row) => row.amountBase,
      render: (row) => moneyCell(row.amountBase),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">
          {row.status}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (row) => row.status,
      render: (row) =>
        !canAct ? null : (
          <span className="flex gap-2">
            {row.status === "DRAFT" ? (
              <Button variant="secondary" onClick={() => void voucherAct(row, "submit")} disabled={busy}>
                {d.accountingSubmit}
              </Button>
            ) : row.status === "PENDING_APPROVAL" ? (
              <>
                <Button variant="secondary" onClick={() => void voucherAct(row, "approve")} disabled={busy}>
                  {d.accountingApprove}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    const reason = window.prompt(d.accountingReject);
                    if (reason !== null && reason.trim().length >= 3) {
                      void voucherAct(row, "reject", { reason: reason.trim() });
                    }
                  }}
                  disabled={busy}
                >
                  {d.accountingReject}
                </Button>
              </>
            ) : row.status === "APPROVED" ? (
              <Button onClick={() => void voucherAct(row, "post")} disabled={busy}>
                {d.accountingPost}
              </Button>
            ) : null}
            {row.status === "DRAFT" || row.status === "PENDING_APPROVAL" ? (
              <Button variant="secondary" onClick={() => void voucherAct(row, "cancel")} disabled={busy}>
                {d.accountingCancel}
              </Button>
            ) : null}
          </span>
        ),
    },
  ];

  const linkColumns: DataTableColumn<IcTradeLinkRow>[] = [
    {
      id: "correlationKey",
      header: activeLocaleHeader(d.accountingIcCorrelationKey),
      accessor: (row) => row.correlationKey,
      render: (row) => uuidCell(row.correlationKey),
    },
    {
      id: "side",
      header: activeLocaleHeader(d.accountingIcSide),
      accessor: (row) => row.side,
      render: (row) => (
        <span
          className={
            row.side === "SELLING"
              ? "rounded-sm border border-info-border bg-info-bg px-1.5 py-0.5 text-xs text-info-text"
              : "rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs text-warning-text"
          }
        >
          {row.side === "SELLING" ? d.accountingIcSideSelling : d.accountingIcSideBuying}
        </span>
      ),
    },
    {
      id: "counterparty",
      header: activeLocaleHeader(d.accountingIcCounterparty),
      accessor: (row) => row.counterpartyTenantId,
      render: (row) => uuidCell(row.counterpartyTenantId),
    },
    {
      id: "soRef",
      header: activeLocaleHeader(d.accountingIcSoRef),
      accessor: (row) => row.soId ?? "",
      render: (row) => (row.soId === null ? <span className="text-gray-400">—</span> : uuidCell(row.soId)),
    },
    {
      id: "poRef",
      header: activeLocaleHeader(d.accountingIcPoRef),
      accessor: (row) => row.poId ?? "",
      render: (row) => (row.poId === null ? <span className="text-gray-400">—</span> : uuidCell(row.poId)),
    },
    {
      id: "quantity",
      header: activeLocaleHeader(d.accountingIcQuantity),
      accessor: (row) => row.quantity,
      render: (row) => moneyCell(row.quantity),
    },
    {
      id: "price",
      header: activeLocaleHeader(d.accountingIcPrice),
      accessor: (row) => row.price,
      render: (row) => (
        <span>
          {moneyCell(row.price)}{" "}
          <span className="text-xs text-gray-500" dir="ltr">
            {row.currencyCode}
          </span>
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">
          {row.status}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (row) => row.status,
      render: (row) =>
        !canAct ? null : (
          <span className="flex gap-2">
            {row.status === "PROPOSED" ? (
              <>
                <Button variant="secondary" onClick={() => void linkAct(row.correlationKey, "match")} disabled={busy}>
                  {d.accountingIcMatch}
                </Button>
                <Button variant="secondary" onClick={() => void linkAct(row.correlationKey, "cancel")} disabled={busy}>
                  {d.accountingCancel}
                </Button>
              </>
            ) : row.status === "MATCHED" ? (
              <Button variant="secondary" onClick={() => void linkAct(row.correlationKey, "in-transit")} disabled={busy}>
                {d.accountingIcInTransit}
              </Button>
            ) : row.status === "IN_TRANSIT" ? (
              <Button variant="secondary" onClick={() => void linkAct(row.correlationKey, "received")} disabled={busy}>
                {d.accountingIcReceived}
              </Button>
            ) : null}
          </span>
        ),
    },
  ];

  const clearancePairColumns: DataTableColumn<IcClearanceView["pairs"][number]>[] = [
    {
      id: "correlationKey",
      header: activeLocaleHeader(d.accountingIcCorrelationKey),
      accessor: (row) => row.correlationKey,
      render: (row) => uuidCell(row.correlationKey),
    },
    {
      id: "issuer",
      header: activeLocaleHeader(d.accountingIcApBase),
      accessor: (row) => row.apBase,
      render: (row) => moneyCell(row.apBase),
    },
    {
      id: "counterparty",
      header: activeLocaleHeader(d.accountingIcArBase),
      accessor: (row) => row.arBase,
      render: (row) => moneyCell(row.arBase),
    },
    {
      id: "net",
      header: activeLocaleHeader(d.accountingIcNet),
      accessor: (row) => row.net,
      render: (row) => moneyCell(row.net),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <Card
        title={d.accountingIcVouchersHeading}
        actions={
          canAct ? (
            <Button onClick={() => setCreateOpen(true)} disabled={busy}>
              {d.accountingIcCreate}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={voucherColumns}
          rows={[...(vouchers ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.accountingIcEmpty }}
        />
      </Card>

      <Card
        title={d.accountingIcTradeHeading}
        actions={
          canAct ? (
            <Button variant="secondary" onClick={() => setProposeOpen(true)} disabled={busy}>
              {d.accountingIcPropose}
            </Button>
          ) : null
        }
      >
        <p className="mb-3 text-sm text-gray-600">{d.accountingIcMatchHint}</p>
        <DataTable
          columns={linkColumns}
          rows={[...(links ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.accountingIcEmpty }}
        />
      </Card>

      <Card title={d.accountingIcClearanceHeading}>
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label={d.accountingIcGroup}
            value={clearanceGroupId}
            onValueChange={setClearanceGroupId}
            placeholder="00000000-0000-0000-0000-000000000000"
            mono
          />
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingIcAsOf}</span>
            <input
              type="date"
              value={clearanceAsOf}
              onChange={(event) => setClearanceAsOf(event.target.value)}
              className="rounded-md border border-input bg-background px-3 py-2"
            />
          </label>
          <Button
            variant="secondary"
            onClick={() => void loadClearance()}
            disabled={busy || clearanceGroupId === "" || clearanceAsOf === ""}
          >
            {d.accountingIcLoadClearance}
          </Button>
        </div>
        {localizedClearanceError !== null ? (
          <div className="mt-3">
            <ErrorNotice>{localizedClearanceError}</ErrorNotice>
          </div>
        ) : null}
        {clearance !== null ? (
          <div className="mt-3 flex flex-col gap-3">
            <DataTable
              columns={clearancePairColumns}
              rows={[...clearance.pairs]}
              rowKey={(row) => row.correlationKey}
              empty={{ title: d.accountingIcEmpty }}
            />
            <p className="text-sm">
              {`${d.accountingIcTotals} — ${d.accountingIcArBase}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {clearance.totals.arBase}
              </span>
              {` · ${d.accountingIcApBase}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {clearance.totals.apBase}
              </span>
              {` · ${d.accountingIcNet}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {clearance.totals.net}
              </span>
            </p>
            {clearance.eliminationEvidence.length > 0 ? (
              <div className="rounded-md border border-subtle p-2 text-sm">
                <p className="font-medium">{d.accountingIcEvidence}:</p>
                <ul className="mt-1 list-disc space-y-1 ps-5">
                  {clearance.eliminationEvidence.map((evidence) => (
                    <li key={evidence.correlationKey} className="font-mono text-xs" dir="ltr">
                      {`${evidence.correlationKey.slice(0, 8)}… SO ${evidence.soId?.slice(0, 8) ?? "—"} ↔ PO ${evidence.poId?.slice(0, 8) ?? "—"} · ${evidence.quantity} × ${evidence.price} ${evidence.currencyCode} · ${evidence.status}`}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>

      {createOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setCreateOpen(false);
            }
          }}
          title={d.accountingIcCreate}
        >
          <div className="flex flex-col gap-3">
            <Input
              label={d.accountingIcCounterparty}
              value={counterpartyId}
              onValueChange={setCounterpartyId}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.accountingIcEntryDate}</span>
              <input
                type="date"
                value={entryDate}
                onChange={(event) => setEntryDate(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
              />
            </label>
            <Input
              label={d.accountingColCurrency}
              value={currencyCode}
              onValueChange={setCurrencyCode}
              placeholder="SAR"
              mono
            />
            <Input
              label={d.accountingIcRate}
              value={exchangeRate}
              onValueChange={setExchangeRate}
              placeholder="1"
              mono
            />
            <Input
              label={d.accountingIcAmount}
              value={amount}
              onValueChange={setAmount}
              mono
            />
            <Input label={d.accountingDescription} value={description} onValueChange={setDescription} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                onClick={() => void createVoucher()}
                disabled={busy || counterpartyId === "" || entryDate === "" || amount.trim() === ""}
              >
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {proposeOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setProposeOpen(false);
            }
          }}
          title={d.accountingIcPropose}
        >
          <div className="flex flex-col gap-3">
            <Input
              label={d.accountingIcSoId}
              value={soId}
              onValueChange={setSoId}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
            <Input
              label={d.accountingIcCounterparty}
              value={proposeCounterparty}
              onValueChange={setProposeCounterparty}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
            <Input label={d.accountingIcNote} value={note} onValueChange={setNote} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setProposeOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                onClick={() => void proposePair()}
                disabled={busy || soId === "" || proposeCounterparty === ""}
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
