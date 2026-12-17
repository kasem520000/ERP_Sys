"use client";

/**
 * PHASE-065 (W-269 — T-02, CR-35) — THE REFERRAL CARD: the tenant's own
 * growth surface on the billing home (the page pre-fetches
 * GET /tenancy/referral through the BFF; a 403/feature-off fetch renders
 * NO card at all — the page's own gate, never a half-rendered shell).
 *
 * - the tenant's ACTIVE referral code(s) with the copy act (the toast
 *   feedback — never a silent copy);
 * - the reward-credit balance (the SUM fold over the append-only ledger —
 *   grants positive, applications negative; rendered as money, never a
 *   JS float — the API's canonical numeric string);
 * - the recent history list (LIMIT 50, max-h with the overflow scroll);
 * - the auto-application note (the credit applies to subscription
 *   invoices through the existing billing engine — the price tables are
 *   never mutated, D-07's own letter).
 */
import { useToast } from "@erp/ui";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { formatDateTime } from "../lib/messages";
import type { ReferralSummaryData } from "../lib/api-types";
import { Card } from "./card";

export function ReferralCard({
  locale,
  summary,
}: {
  locale: Locale;
  summary: ReferralSummaryData;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();

  function copyCode(code: string): void {
    void navigator.clipboard?.writeText(code);
    toast({ tone: "info", title: d.referralCopied });
  }

  return (
    <section aria-labelledby="referral-card-heading" className="mt-6 flex flex-col gap-3">
      <h2 id="referral-card-heading" className="text-md font-semibold text-gray-900">
        {d.referralCardTitle}
      </h2>
      <Card title={d.referralCardTitle} ariaLabel={d.referralCardTitle}>
        <p className="mb-3 max-w-xl text-xs text-muted-foreground">{d.referralBalanceNote}</p>
        {summary.codes.length === 0 ? (
          <p className="text-sm text-gray-600">{d.referralNoCode}</p>
        ) : (
          <ul className="mb-4 flex flex-col gap-2">
            {summary.codes.map((code) => (
              <li
                key={code.id}
                className="flex flex-wrap items-center gap-3 rounded-sm border border-subtle bg-surface-card px-3 py-2"
              >
                <span className="text-xs text-gray-500">{d.referralCodeLabel}</span>
                <span dir="ltr" className="font-mono text-md font-semibold tracking-widest text-gray-900">
                  {code.code}
                </span>
                <button
                  type="button"
                  onClick={() => copyCode(code.code)}
                  className="h-8 rounded-sm border border-subtle bg-surface-card px-2 text-xs text-gray-700 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
                >
                  {d.referralCopy}
                </button>
                <span dir="ltr" className="ms-auto text-xs tabular-nums text-gray-500">
                  {code.redemptionCount}
                  {code.maxRedemptions === null ? "" : ` / ${code.maxRedemptions}`}{" "}
                  {d.referralRedemptionsLabel}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mb-4 flex flex-wrap items-baseline gap-2">
          <span className="text-sm font-medium text-gray-800">{d.referralBalanceLabel}</span>
          <span dir="ltr" className="text-lg font-semibold tabular-nums text-success-text">
            {summary.balance} {summary.history[0]?.currencyCode ?? "USD"}
          </span>
        </div>
        <h3 className="mb-2 text-sm font-semibold text-gray-800">{d.referralHistoryTitle}</h3>
        {summary.history.length === 0 ? (
          <p className="text-sm text-gray-600">{d.referralHistoryEmpty}</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pe-1">
            {summary.history.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-1.5 text-sm last:border-b-0"
              >
                <span className={row.amount.startsWith("-") ? "text-danger-text" : "text-success-text"}>
                  {row.sourceType === "REFERRAL_GRANT"
                    ? d.referralGrantLabel
                    : d.referralApplicationLabel}
                </span>
                <span dir="ltr" className="font-mono tabular-nums text-gray-900">
                  {row.amount} {row.currencyCode}
                </span>
                <span className="text-xs text-gray-500">{formatDateTime(row.createdAt, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
