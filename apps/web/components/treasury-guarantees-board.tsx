"use client";

/**
 * PHASE-053 (W-63 — T-14, T-10/D-12) THE BANK-GUARANTEES REGISTER —
 * issue/expiry/margin tracking with the expiry alerts (the treasury
 * notifications category's own sweep — the EIGHTH standing isolate)
 * and the release/cancel acts. The expiry chips render the register's
 * own dates VERBATIM; the sweep act rides the standing job's own
 * service path.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, Input, useToast, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiErrorBody, GuaranteeRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedTreasuryError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

type GuaranteeKind = "BID" | "PERFORMANCE" | "ADVANCE_PAYMENT" | "CUSTOMS" | "WARRANTY" | "OTHER";

function moneyCell(value: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr">
      {value}
    </span>
  );
}

/** The expiry-proximity chip law: EXPIRING_SOON within 30 days, EXPIRED
 * past the date (the register's own dates — the chip's own class, the
 * alerting itself is the sweep's job, never recomputed here). */
function expiryTone(row: GuaranteeRow): "success" | "warning" | "danger" {
  if (row.status !== "ACTIVE") return "success";
  const now = Date.now();
  const expiry = Date.parse(row.expiryDate);
  if (Number.isNaN(expiry)) return "success";
  if (expiry < now) return "danger";
  if (expiry - now <= 30 * 24 * 60 * 60 * 1000) return "warning";
  return "success";
}

export function TreasuryGuaranteesBoard({
  locale,
  initialGuarantees,
  guaranteesError,
  canAct,
}: {
  locale: Locale;
  initialGuarantees: readonly GuaranteeRow[] | null;
  guaranteesError: ApiErrorBody | null;
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(guaranteesError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [guarantees, setGuarantees] = useState<readonly GuaranteeRow[] | null>(initialGuarantees);

  // The issue dialog's own state.
  const [issueOpen, setIssueOpen] = useState(false);
  const [guaranteeNo, setGuaranteeNo] = useState("");
  const [kind, setKind] = useState<GuaranteeKind>("BID");
  const [beneficiary, setBeneficiary] = useState("");
  const [issuerBank, setIssuerBank] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [exchangeRate, setExchangeRate] = useState("");
  const [amount, setAmount] = useState("");
  const [marginAmount, setMarginAmount] = useState("");
  const [note, setNote] = useState("");

  async function refresh(): Promise<void> {
    const refreshed = await bffFetch<readonly GuaranteeRow[]>("treasury/guarantees");
    if (refreshed.ok) {
      setGuarantees(refreshed.data);
    }
  }

  async function issue(): Promise<void> {
    if (
      guaranteeNo.trim() === "" ||
      beneficiary.trim() === "" ||
      issuerBank.trim() === "" ||
      issueDate === "" ||
      expiryDate === "" ||
      amount.trim() === ""
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const created = await bffFetch<GuaranteeRow>("treasury/guarantees", {
      method: "POST",
      body: {
        guaranteeNo: guaranteeNo.trim(),
        kind,
        beneficiary: beneficiary.trim(),
        issuerBank: issuerBank.trim(),
        issueDate,
        expiryDate,
        ...(currencyCode.trim() === "" ? {} : { currencyCode: currencyCode.trim().toUpperCase() }),
        ...(exchangeRate.trim() === "" ? {} : { exchangeRate: exchangeRate.trim() }),
        amount: amount.trim(),
        ...(marginAmount.trim() === "" ? {} : { marginAmount: marginAmount.trim() }),
        ...(note.trim() === "" ? {} : { note: note.trim() }),
      },
    });
    setBusy(false);
    if (!created.ok) {
      setError(created.error);
      return;
    }
    await refresh();
    setIssueOpen(false);
    setGuaranteeNo("");
    setBeneficiary("");
    setIssuerBank("");
    setAmount("");
    setMarginAmount("");
    setNote("");
    setNotice(d.treasuryGuaranteeIssued);
    toast({ tone: "success", title: d.treasuryGuaranteeIssued });
  }

  async function act(row: GuaranteeRow, action: "release" | "cancel"): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const acted = await bffFetch<GuaranteeRow>(`treasury/guarantees/${row.id}/${action}`, {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    await refresh();
    setNotice(acted.data.status);
  }

  async function runSweep(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const swept = await bffFetch<unknown>("treasury/guarantees/sweep", { method: "POST", body: {} });
    setBusy(false);
    if (!swept.ok) {
      setError(swept.error);
      return;
    }
    setNotice(d.treasuryGuaranteeSwept);
    toast({ tone: "success", title: d.treasuryGuaranteeSwept });
  }

  const localizedError = error === null ? null : localizedTreasuryError(d, error);

  const columns: DataTableColumn<GuaranteeRow>[] = [
    {
      id: "guaranteeNo",
      header: activeLocaleHeader(d.treasuryGuaranteeNo),
      accessor: (row) => row.guaranteeNo,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.guaranteeNo}
        </span>
      ),
    },
    {
      id: "kind",
      header: activeLocaleHeader(d.accountingDimensionsKind),
      accessor: (row) => row.kind,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.kind}
        </span>
      ),
    },
    {
      id: "beneficiary",
      header: activeLocaleHeader(d.treasuryGuaranteeBeneficiary),
      accessor: (row) => row.beneficiary,
      render: (row) => <span>{row.beneficiary}</span>,
    },
    {
      id: "issuerBank",
      header: activeLocaleHeader(d.treasuryGuaranteeBank),
      accessor: (row) => row.issuerBank,
      render: (row) => <span>{row.issuerBank}</span>,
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
      id: "margin",
      header: activeLocaleHeader(d.treasuryGuaranteeMargin),
      accessor: (row) => row.marginAmount,
      render: (row) => moneyCell(row.marginAmount),
    },
    {
      id: "expiry",
      header: activeLocaleHeader(d.treasuryGuaranteeExpiry),
      accessor: (row) => row.expiryDate,
      render: (row) => {
        const tone = expiryTone(row);
        return (
          <span
            className={
              tone === "danger"
                ? "rounded-sm border border-danger-border bg-danger-bg px-1.5 py-0.5 text-xs text-danger-text"
                : tone === "warning"
                  ? "rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs text-warning-text"
                  : ""
            }
          >
            <span dir="ltr" className="text-xs">
              {formatDateTime(row.expiryDate, locale)}
            </span>
          </span>
        );
      },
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
        !canAct || row.status !== "ACTIVE" ? null : (
          <span className="flex gap-2">
            <Button variant="secondary" onClick={() => void act(row, "release")} disabled={busy}>
              {d.treasuryGuaranteeRelease}
            </Button>
            <Button variant="secondary" onClick={() => void act(row, "cancel")} disabled={busy}>
              {d.accountingCancel}
            </Button>
          </span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <Card
        title={d.treasuryGuaranteeHeading}
        actions={
          canAct ? (
            <span className="flex gap-2">
              <Button variant="secondary" onClick={() => void runSweep()} disabled={busy}>
                {d.treasuryGuaranteeSweep}
              </Button>
              <Button onClick={() => setIssueOpen(true)} disabled={busy}>
                {d.treasuryGuaranteeIssue}
              </Button>
            </span>
          ) : null
        }
      >
        <DataTable
          columns={columns}
          rows={[...(guarantees ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.treasuryGuaranteeEmpty }}
        />
      </Card>

      {issueOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setIssueOpen(false);
            }
          }}
          title={d.treasuryGuaranteeIssue}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            <Input label={d.treasuryGuaranteeNo} value={guaranteeNo} onValueChange={setGuaranteeNo} mono />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.accountingDimensionsKind}</span>
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value as GuaranteeKind)}
                className="rounded-md border border-input bg-background px-3 py-2"
              >
                <option value="BID">BID</option>
                <option value="PERFORMANCE">PERFORMANCE</option>
                <option value="ADVANCE_PAYMENT">ADVANCE_PAYMENT</option>
                <option value="CUSTOMS">CUSTOMS</option>
                <option value="WARRANTY">WARRANTY</option>
                <option value="OTHER">OTHER</option>
              </select>
            </label>
            <Input label={d.treasuryGuaranteeBeneficiary} value={beneficiary} onValueChange={setBeneficiary} />
            <Input label={d.treasuryGuaranteeBank} value={issuerBank} onValueChange={setIssuerBank} />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryGuaranteeIssueDate}</span>
              <input
                type="date"
                value={issueDate}
                onChange={(event) => setIssueDate(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.treasuryGuaranteeExpiry}</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(event) => setExpiryDate(event.target.value)}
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
              hint={d.treasuryForecastRateHint}
              mono
            />
            <Input label={d.accountingIcAmount} value={amount} onValueChange={setAmount} mono />
            <Input label={d.treasuryGuaranteeMargin} value={marginAmount} onValueChange={setMarginAmount} mono />
            <Input label={d.accountingDescription} value={note} onValueChange={setNote} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setIssueOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button onClick={() => void issue()} disabled={busy || amount.trim() === ""}>
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
