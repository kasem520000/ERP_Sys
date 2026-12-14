"use client";

/**
 * PHASE-062 (W-217 — T-09, D-16): THE ACCOUNTANT POLISH PACK's two
 * closing-console panels — PRESENTATIONAL (the data-slot law: the page
 * server-fetches; every ACT rides the bffFetch client path — these
 * panels carry no act, only the fold's own rendering):
 *
 * - THE WHAT-IF SCRATCH SIMULATION (PP-07): the accountant enters a
 *   HYPOTHETICAL adjustment set (account + direction + amount); the
 *   panel computes the scratch P&L effect + the balanced check in exact
 *   4-dp decimal arithmetic — NEVER A POSTED ROW (no write path exists;
 *   the never-posted notice is the panel's own first sentence). The
 *   account pool rides the page's CoA read.
 * - THE BOOKS HEALTH PANEL (PP-10): the unposted / unreconciled /
 *   unclosed counts over the EXISTING reads (folded by the page; the
 *   unclosed count rides the console's own periods state) — a refused
 *   read contributes "—", never a fabricated zero.
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Button, useToast } from "@erp/ui";

import { whatIfSimulation, type AccountType } from "../lib/accountant-polish";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { AccountRow, FiscalPeriodRow } from "../lib/api-types";
import { Card } from "./card";

// -- PP-07: the what-if scratch simulation ----------------------------------------

interface ScratchLine {
  readonly accountId: string;
  readonly direction: "DEBIT" | "CREDIT";
  readonly amount: string;
}

const EMPTY_LINE: ScratchLine = { accountId: "", direction: "DEBIT", amount: "" };

export function WhatIfPanel({
  locale,
  accounts,
}: {
  locale: Locale;
  /** The page's CoA read (an empty pool renders the honest empty picker). */
  accounts: readonly AccountRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [lines, setLines] = useState<readonly ScratchLine[]>([{ ...EMPTY_LINE }]);
  const [outcomesOpen, setOutcomesOpen] = useState(false);

  const accountTypes = useMemo(() => {
    const map = new Map<string, AccountType>();
    for (const account of accounts) {
      map.set(account.id, account.type);
    }
    return map;
  }, [accounts]);

  const accountName = (accountId: string): string => {
    const account = accounts.find((row) => row.id === accountId);
    return account === undefined ? "—" : `${account.code} · ${locale === "ar" ? account.nameAr : account.name}`;
  };

  const simulation = useMemo(() => {
    const valid = lines.filter(
      (line): line is ScratchLine & { amount: string } =>
        line.accountId !== "" && line.amount !== "" && Number.isFinite(Number(line.amount)) && Number(line.amount) > 0,
    );
    return whatIfSimulation(
      accountTypes,
      valid.map((line) => ({ accountId: line.accountId, direction: line.direction, amount: Number(line.amount).toFixed(4) })),
    );
  }, [accountTypes, lines]);

  function setLine(index: number, patch: Partial<ScratchLine>): void {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function copyToClipboard(): void {
    const text = lines
      .filter((line) => line.accountId !== "" && line.amount !== "")
      .map((line) => `${accountName(line.accountId)}\t${line.direction}\t${line.amount}`)
      .join("\n");
    void navigator.clipboard?.writeText(`${d.polishWhatIfTitle}\n${text}`);
    toast({ tone: "info", title: d.polishWhatIfCopied });
  }

  return (
    <Card title={d.polishWhatIfTitle} ariaLabel={d.polishWhatIfTitle}>
      {/* PP-07's own law: NEVER a posted row — the first sentence. */}
      <p className="mb-3 text-xs text-muted-foreground">{d.polishWhatIfNeverPosted}</p>
      <div className="flex flex-col gap-2">
        {lines.map((line, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`whatif-account-${index}`}>
              {d.accountingAccount}
            </label>
            <select
              id={`whatif-account-${index}`}
              value={line.accountId}
              onChange={(event) => setLine(index, { accountId: event.target.value })}
              className="h-9 min-w-48 rounded-sm border border-subtle bg-surface-card px-2 text-sm text-gray-900"
            >
              <option value="">—</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.code} · {locale === "ar" ? account.nameAr : account.name}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor={`whatif-direction-${index}`}>
              {d.accountingColDirection}
            </label>
            <select
              id={`whatif-direction-${index}`}
              value={line.direction}
              onChange={(event) => setLine(index, { direction: event.target.value as "DEBIT" | "CREDIT" })}
              className="h-9 rounded-sm border border-subtle bg-surface-card px-2 text-sm text-gray-900"
            >
              <option value="DEBIT">{d.accountingColDebit}</option>
              <option value="CREDIT">{d.accountingColCredit}</option>
            </select>
            <label className="sr-only" htmlFor={`whatif-amount-${index}`}>
              {d.accountingColAmount}
            </label>
            <input
              id={`whatif-amount-${index}`}
              dir="ltr"
              className="h-9 w-32 rounded-sm border border-subtle bg-surface-card px-2 font-mono text-sm text-gray-900"
              value={line.amount}
              placeholder="0.00"
              onChange={(event) => setLine(index, { amount: event.target.value })}
            />
            {lines.length > 1 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
              >
                {d.commonCancel}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => setLines((current) => [...current, { ...EMPTY_LINE }])}>
          {d.polishWhatIfAddLine}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setOutcomesOpen(!outcomesOpen)}>
          {outcomesOpen ? d.polishWhatIfHideOutcome : d.polishWhatIfShowOutcome}
        </Button>
        <Button variant="ghost" size="sm" onClick={copyToClipboard}>
          {d.polishWhatIfCopy}
        </Button>
      </div>
      {outcomesOpen ? (
        <dl className="mt-3 grid gap-x-6 gap-y-1 rounded-sm border border-subtle bg-surface-card px-3 py-2 text-sm sm:grid-cols-2">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Σ {d.accountingColDebit}:</dt>
            <dd className="font-mono tabular-nums" dir="ltr">{simulation.totalDebit}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Σ {d.accountingColCredit}:</dt>
            <dd className="font-mono tabular-nums" dir="ltr">{simulation.totalCredit}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{d.polishWhatIfBalanced}:</dt>
            <dd>{simulation.balanced ? d.accountingBalanced : d.accountingUnbalanced}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{d.polishWhatIfNetIncome}:</dt>
            <dd className="font-mono tabular-nums" dir="ltr">{simulation.netIncomeEffect}</dd>
          </div>
        </dl>
      ) : null}
    </Card>
  );
}

// -- PP-10: the books health panel ------------------------------------------------

/** The page's folded health reads (null = the refused read — the honest "—"). */
export interface BooksHealthCounts {
  readonly unpostedDraft: number | null;
  readonly unpostedApproval: number | null;
  readonly unpostedApproved: number | null;
  readonly brokenRuns: number | null;
}

export function BooksHealthPanel({
  locale,
  periods,
  counts,
}: {
  locale: Locale;
  /** The console's own periods state (the selected year's rows) — the
   * unclosed count folds here, no duplicate read. */
  periods: readonly FiscalPeriodRow[];
  counts: BooksHealthCounts;
}): JSX.Element {
  const d = getDictionary(locale);

  const unclosed = periods.filter(
    (period) => period.status === "OPEN" || period.status === "SOFT_CLOSED",
  ).length;
  const unposted =
    counts.unpostedDraft === null && counts.unpostedApproval === null && counts.unpostedApproved === null
      ? null
      : (counts.unpostedDraft ?? 0) + (counts.unpostedApproval ?? 0) + (counts.unpostedApproved ?? 0);

  const health = [
    { label: d.polishHealthUnposted, value: unposted === null ? "—" : String(unposted) },
    { label: d.polishHealthUnreconciled, value: counts.brokenRuns === null ? "—" : String(counts.brokenRuns) },
    { label: d.polishHealthUnclosed, value: String(unclosed) },
  ];

  return (
    <Card title={d.polishHealthTitle} ariaLabel={d.polishHealthTitle}>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {health.map((row) => (
          <div key={row.label} className="flex flex-col gap-1 rounded-sm border border-subtle bg-surface-card px-3 py-2">
            <dt className="text-xs text-muted-foreground">{row.label}</dt>
            <dd className="font-mono text-lg tabular-nums" dir="ltr">{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">{d.polishHealthNote}</p>
    </Card>
  );
}
