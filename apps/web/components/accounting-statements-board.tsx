"use client";

/**
 * PHASE-053 (W-63 — T-13 + THE BOOK PICKER, A-06/A-07/PP-05/R-02/D-14,
 * the ruling (د)) THE FINANCIAL-STATEMENTS BOARD — THE SEGMENT REPORT
 * PICKER (the ACTIVE dimensions with their registered values; the
 * consolidated default; the EMPLOYEE slot binds the employees-registry
 * uuid input) + THE BOOK PICKER (IFRS the default — the NULL tag IS
 * the IFRS pillar, no tenant act needed; ZAKAT = the base + the
 * tenant-authored reconciling entries) over THE SEGMENT P&L · THE
 * INDIRECT CASH-FLOW (tied to the segment's own cash Δ — INV-019) ·
 * THE ONE-CLICK PERIOD COMPARE (current + prior + the variance).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the pickers; the load
 * act posts the exact query (the figures the engine returns, rendered
 * VERBATIM — zero client-side recomputation; the sections and totals
 * are the statement machinery's own words).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, useToast, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  AccountingBookRow,
  ApiErrorBody,
  CashFlowLineView,
  IncomeStatementLineView,
  PeriodComparisonView,
  SegmentCashFlowView,
  SegmentIncomeStatementView,
  SegmentPickerDefinition,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedAccountingError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

type StatementView = "pnl" | "cash-flow" | "compare";

interface VarianceLine {
  accountId: string;
  code: string;
  name: string;
  nameAr: string;
  current: string;
  prior: string;
  delta: string;
}

function moneyCell(value: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr">
      {value}
    </span>
  );
}

function currentMonthBounds(): { start: string; end: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const pad = (n: number): string => String(n).padStart(2, "0");
  return {
    start: `${year}-${pad(month + 1)}-01`,
    end: `${year}-${pad(month + 1)}-${pad(new Date(year, month + 1, 0).getDate())}`,
  };
}

export function AccountingStatementsBoard({
  locale,
  initialDefinitions,
  definitionsError,
  initialBooks,
  booksError,
}: {
  locale: Locale;
  initialDefinitions: readonly SegmentPickerDefinition[] | null;
  definitionsError: ApiErrorBody | null;
  initialBooks: readonly AccountingBookRow[] | null;
  booksError: ApiErrorBody | null;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(definitionsError ?? booksError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const month = currentMonthBounds();

  // THE SEGMENT PICKER's own state (dimension + value; both empty = the
  // consolidated book — the picker's own "all" choice).
  const [dimensionCode, setDimensionCode] = useState("");
  const [valueId, setValueId] = useState("");
  // THE BOOK PICKER's own state ("" = IFRS — the default base; the
  // ruling (د): the NULL tag IS the IFRS pillar).
  const [book, setBook] = useState("");
  const [fromDate, setFromDate] = useState(month.start);
  const [toDate, setToDate] = useState(month.end);
  const [priorFrom, setPriorFrom] = useState("");
  const [priorTo, setPriorTo] = useState("");

  const [view, setView] = useState<StatementView>("pnl");
  const [pnl, setPnl] = useState<SegmentIncomeStatementView | null>(null);
  const [cashFlow, setCashFlow] = useState<SegmentCashFlowView | null>(null);
  const [compare, setCompare] = useState<PeriodComparisonView | null>(null);

  const selectedDefinition = (initialDefinitions ?? []).find(
    (definition) => definition.code === dimensionCode,
  );
  const isEmployeeSlot = selectedDefinition?.valueSource === "EMPLOYEES_REGISTRY";

  function segmentQuery(): string {
    const params = new URLSearchParams();
    params.set("from", fromDate);
    params.set("to", toDate);
    if (dimensionCode !== "" && valueId !== "") {
      params.set("dimensionCode", dimensionCode);
      params.set("valueId", valueId);
    }
    if (book !== "") {
      params.set("book", book);
    }
    return params.toString();
  }

  async function loadStatement(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    let result: { ok: true; data: unknown } | { ok: false; error: ApiErrorBody };
    if (view === "pnl") {
      const fetched = await bffFetch<SegmentIncomeStatementView>(
        `accounting/statements/segment-pnl?${segmentQuery()}`,
      );
      result = fetched.ok ? { ok: true, data: fetched.data } : { ok: false, error: fetched.error };
    } else if (view === "cash-flow") {
      const fetched = await bffFetch<SegmentCashFlowView>(
        `accounting/statements/cash-flow?${segmentQuery()}`,
      );
      result = fetched.ok ? { ok: true, data: fetched.data } : { ok: false, error: fetched.error };
    } else {
      if (priorFrom === "" || priorTo === "") {
        setBusy(false);
        setError({ code: "STATEMENT_WINDOW", message: d.accountingStatementsPriorFrom });
        return;
      }
      const params = new URLSearchParams(segmentQuery());
      params.set("priorFrom", priorFrom);
      params.set("priorTo", priorTo);
      const fetched = await bffFetch<PeriodComparisonView>(
        `accounting/statements/compare?${params.toString()}`,
      );
      result = fetched.ok ? { ok: true, data: fetched.data } : { ok: false, error: fetched.error };
    }
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (view === "pnl") {
      setPnl(result.data as SegmentIncomeStatementView);
    } else if (view === "cash-flow") {
      setCashFlow(result.data as SegmentCashFlowView);
    } else {
      setCompare(result.data as PeriodComparisonView);
    }
    toast({ tone: "success", title: d.accountingStatementsLoad });
  }

  const localizedError = error === null ? null : localizedAccountingError(d, error);

  const pnlColumns: DataTableColumn<IncomeStatementLineView>[] = [
    {
      id: "code",
      header: activeLocaleHeader(d.accountingDimensionsCode),
      accessor: (line) => line.code,
      render: (line) => (
        <span className="font-mono text-xs" dir="ltr">
          {line.code}
        </span>
      ),
    },
    {
      id: "name",
      header: activeLocaleHeader(d.accountingDimensionsName),
      accessor: (line) => line.name,
      render: (line) => <span>{locale === "ar" ? line.nameAr : line.name}</span>,
    },
    {
      id: "presented",
      header: activeLocaleHeader(d.accountingStatementsCurrent),
      accessor: (line) => line.presented,
      render: (line) => moneyCell(line.presented),
    },
    {
      id: "ytd",
      header: activeLocaleHeader(d.accountingStatementsYtd),
      accessor: (line) => line.ytd,
      render: (line) => moneyCell(line.ytd),
    },
  ];

  const cashFlowColumns: DataTableColumn<CashFlowLineView>[] = [
    {
      id: "code",
      header: activeLocaleHeader(d.accountingDimensionsCode),
      accessor: (line) => line.code,
      render: (line) => (
        <span className="font-mono text-xs" dir="ltr">
          {line.code}
        </span>
      ),
    },
    {
      id: "name",
      header: activeLocaleHeader(d.accountingDimensionsName),
      accessor: (line) => line.name,
      render: (line) => <span>{locale === "ar" ? line.nameAr : line.name}</span>,
    },
    {
      id: "delta",
      header: activeLocaleHeader(d.accountingStatementsDelta),
      accessor: (line) => line.delta,
      render: (line) => moneyCell(line.delta),
    },
  ];

  const compareColumns: DataTableColumn<VarianceLine>[] = [
    {
      id: "code",
      header: activeLocaleHeader(d.accountingDimensionsCode),
      accessor: (line) => line.code,
      render: (line) => (
        <span className="font-mono text-xs" dir="ltr">
          {line.code}
        </span>
      ),
    },
    {
      id: "name",
      header: activeLocaleHeader(d.accountingDimensionsName),
      accessor: (line) => line.name,
      render: (line) => <span>{locale === "ar" ? line.nameAr : line.name}</span>,
    },
    {
      id: "current",
      header: activeLocaleHeader(d.accountingStatementsCurrent),
      accessor: (line) => line.current,
      render: (line) => moneyCell(line.current),
    },
    {
      id: "prior",
      header: activeLocaleHeader(d.accountingStatementsPrior),
      accessor: (line) => line.prior,
      render: (line) => moneyCell(line.prior),
    },
    {
      id: "delta",
      header: activeLocaleHeader(d.accountingStatementsDelta),
      accessor: (line) => line.delta,
      render: (line) => moneyCell(line.delta),
    },
  ];

  function pnlSection(
    title: string,
    lines: readonly IncomeStatementLineView[],
    total: string,
  ): JSX.Element {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{title}</p>
        <DataTable
          columns={pnlColumns}
          rows={[...lines]}
          rowKey={(line) => line.accountId}
          empty={{ title: d.accountingStatementsEmpty }}
        />
        <p className="text-end text-sm">
          <span className="font-medium">{`${d.accountingStatementsTotals}: `}</span>
          {moneyCell(total)}
        </p>
      </div>
    );
  }

  function cashFlowSection(title: string, lines: readonly CashFlowLineView[], total: string): JSX.Element {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{title}</p>
        <DataTable
          columns={cashFlowColumns}
          rows={[...lines]}
          rowKey={(line) => line.accountId}
          empty={{ title: d.accountingStatementsEmpty }}
        />
        <p className="text-end text-sm">
          <span className="font-medium">{`${d.accountingStatementsTotals}: `}</span>
          {moneyCell(total)}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <Card title={d.accountingStatementsHeading}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingStatementsSegment}</span>
            <select
              value={dimensionCode}
              onChange={(event) => {
                setDimensionCode(event.target.value);
                setValueId("");
              }}
              disabled={initialDefinitions === null || initialDefinitions.length === 0}
              className="min-w-56 rounded-md border border-input bg-background px-3 py-2"
            >
              <option value="">{d.accountingStatementsSegmentAll}</option>
              {(initialDefinitions ?? []).map((definition) => (
                <option key={definition.id} value={definition.code}>
                  {locale === "ar" ? definition.nameAr : definition.name}
                </option>
              ))}
            </select>
          </label>
          {dimensionCode !== "" ? (
            isEmployeeSlot ? (
              <label className="flex flex-col gap-1 text-sm">
                <span>{d.accountingStatementsSegmentValue}</span>
                <input
                  value={valueId}
                  onChange={(event) => setValueId(event.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  dir="ltr"
                  className="min-w-56 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
                />
                <span className="text-xs text-gray-500">{d.accountingStatementsEmployeeHint}</span>
              </label>
            ) : (
              <label className="flex flex-col gap-1 text-sm">
                <span>{d.accountingStatementsSegmentValue}</span>
                <select
                  value={valueId}
                  onChange={(event) => setValueId(event.target.value)}
                  className="min-w-56 rounded-md border border-input bg-background px-3 py-2"
                >
                  <option value="">—</option>
                  {(selectedDefinition?.values ?? []).map((value) => (
                    <option key={value.code} value={value.code}>
                      {locale === "ar" ? value.nameAr ?? value.name : value.name}
                    </option>
                  ))}
                </select>
              </label>
            )
          ) : null}
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingStatementsBook}</span>
            <select
              value={book}
              onChange={(event) => setBook(event.target.value)}
              disabled={initialBooks === null || initialBooks.length === 0}
              className="rounded-md border border-input bg-background px-3 py-2"
            >
              {(initialBooks ?? []).map((row) => (
                <option key={row.id} value={row.code}>
                  {`${locale === "ar" ? row.nameAr : row.name}${row.isDefault ? " ·" : ""}`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingStatementsFrom}</span>
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              className="rounded-md border border-input bg-background px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingStatementsTo}</span>
            <input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
              className="rounded-md border border-input bg-background px-3 py-2"
            />
          </label>
          {view === "compare" ? (
            <>
              <label className="flex flex-col gap-1 text-sm">
                <span>{d.accountingStatementsPriorFrom}</span>
                <input
                  type="date"
                  value={priorFrom}
                  onChange={(event) => setPriorFrom(event.target.value)}
                  className="rounded-md border border-input bg-background px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span>{d.accountingStatementsPriorTo}</span>
                <input
                  type="date"
                  value={priorTo}
                  onChange={(event) => setPriorTo(event.target.value)}
                  className="rounded-md border border-input bg-background px-3 py-2"
                />
              </label>
            </>
          ) : null}
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingStatementsViewPnl}</span>
            <select
              value={view}
              onChange={(event) => setView(event.target.value as StatementView)}
              className="rounded-md border border-input bg-background px-3 py-2"
            >
              <option value="pnl">{d.accountingStatementsViewPnl}</option>
              <option value="cash-flow">{d.accountingStatementsViewCashFlow}</option>
              <option value="compare">{d.accountingStatementsViewCompare}</option>
            </select>
          </label>
          <Button onClick={() => void loadStatement()} disabled={busy}>
            {d.accountingStatementsLoad}
          </Button>
        </div>
      </Card>

      {view === "pnl" && pnl !== null ? (
        <Card title={d.accountingStatementsViewPnl}>
          <div className="flex flex-col gap-4">
            {pnlSection(d.accountingStatementsRevenue, pnl.revenue, pnl.totals.grossRevenue)}
            {pnlSection(d.accountingStatementsCogs, pnl.cogs, pnl.totals.cogsTotal)}
            {pnlSection(d.accountingStatementsExpenses, pnl.expenses, pnl.totals.expenseTotal)}
            <div className="rounded-md border border-subtle p-3 text-sm">
              <p className="flex justify-between">
                <span>{d.accountingStatementsNetRevenue}</span>
                {moneyCell(pnl.totals.netRevenue)}
              </p>
              <p className="mt-1 flex justify-between">
                <span>{d.accountingStatementsGrossProfit}</span>
                {moneyCell(pnl.totals.grossProfit)}
              </p>
              <p className="mt-1 flex justify-between font-medium">
                <span>{d.accountingStatementsNetIncome}</span>
                {moneyCell(pnl.totals.netIncome)}
              </p>
              <p className="mt-1 flex justify-between text-gray-600">
                <span>{`${d.accountingStatementsNetIncome} · ${d.accountingStatementsYtd}`}</span>
                {moneyCell(pnl.totals.ytdNetIncome)}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {view === "cash-flow" && cashFlow !== null ? (
        <Card title={d.accountingStatementsViewCashFlow}>
          <div className="flex flex-col gap-4">
            <p className="flex justify-between text-sm">
              <span>{d.accountingStatementsNetIncome}</span>
              {moneyCell(cashFlow.netIncome)}
            </p>
            {cashFlowSection(d.accountingStatementsOperating, cashFlow.operatingAdjustments, cashFlow.totals.operating)}
            {cashFlowSection(d.accountingStatementsInvesting, cashFlow.investingAdjustments, cashFlow.totals.investing)}
            {cashFlowSection(d.accountingStatementsFinancing, cashFlow.financingAdjustments, cashFlow.totals.financing)}
            {cashFlowSection(d.accountingStatementsOther, cashFlow.otherAdjustments, cashFlow.totals.other)}
            <div className="rounded-md border border-subtle p-3 text-sm">
              <p className="flex justify-between">
                <span>{d.accountingStatementsComputedChange}</span>
                {moneyCell(cashFlow.totals.computedChange)}
              </p>
              <p className="mt-1 flex justify-between">
                <span>{d.accountingStatementsActualCashDelta}</span>
                {moneyCell(cashFlow.totals.actualCashDelta)}
              </p>
              <p className="mt-1 flex justify-between font-medium">
                <span>{`${d.accountingStatementsDifference} (INV-019)`}</span>
                {moneyCell(cashFlow.totals.difference)}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {view === "compare" && compare !== null ? (
        <Card title={d.accountingStatementsViewCompare}>
          <div className="flex flex-col gap-4">
            <DataTable
              columns={compareColumns}
              rows={[...compare.variance.revenue]}
              rowKey={(line) => line.accountId}
              empty={{ title: d.accountingStatementsEmpty }}
            />
            <DataTable
              columns={compareColumns}
              rows={[...compare.variance.cogs]}
              rowKey={(line) => line.accountId}
              empty={{ title: d.accountingStatementsEmpty }}
            />
            <DataTable
              columns={compareColumns}
              rows={[...compare.variance.expenses]}
              rowKey={(line) => line.accountId}
              empty={{ title: d.accountingStatementsEmpty }}
            />
            <div className="rounded-md border border-subtle p-3 text-sm">
              {(
                [
                  [d.accountingStatementsRevenue, compare.variance.totals.grossRevenue],
                  [d.accountingStatementsNetRevenue, compare.variance.totals.netRevenue],
                  [d.accountingStatementsCogs, compare.variance.totals.cogsTotal],
                  [d.accountingStatementsGrossProfit, compare.variance.totals.grossProfit],
                  [d.accountingStatementsExpenseTotal, compare.variance.totals.expenseTotal],
                  [d.accountingStatementsNetIncome, compare.variance.totals.netIncome],
                ] as const
              ).map(([label, variance]) => (
                <p key={label} className="mt-1 flex justify-between">
                  <span>{label}</span>
                  <span dir="ltr">
                    <span className="font-mono tabular-nums">{variance.current}</span>
                    {" / "}
                    <span className="font-mono tabular-nums">{variance.prior}</span>
                    {" → "}
                    <span className="font-mono tabular-nums font-medium">{variance.delta}</span>
                  </span>
                </p>
              ))}
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
