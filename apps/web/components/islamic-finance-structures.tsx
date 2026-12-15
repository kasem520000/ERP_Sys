/**
 * PHASE-063 (W-239 — T-09, DF-10): THE DOCUMENTED STRUCTURES READOUT —
 * the plan's own "documented-structures pages (cost account · markup
 * receivable · installment schedule)" rendered as the contract card's
 * own structures section: the product's THREE pairwise-distinct
 * designated accounts (G-79's own shape), the ONE recognition
 * journal's posted shape (the standing engine's own legs — DR the
 * markup-receivable at cost + fixed markup · CR the designated cost ·
 * CR the Islamic-finance-profit, the fixed markup recognized ONCE and
 * NEVER re-valued with time), and the installment schedule's own law
 * (monthly anniversaries, the 4dp exact split with the remainder on
 * the last, the murabaha identity per installment).
 *
 * THE HONEST-SCOPE LAW (the phase doc §7's own mitigation): the
 * readout documents the ACCOUNTING STRUCTURES the platform ships —
 * never a religious ruling — and carries the family's Sharia-board
 * disclaimer beside them (the platform ships structures, not
 * rulings). Pure presentational (the DefList precedent — safe in
 * server pages and client components alike).
 */
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { DefList, type DefItem } from "./def-list";
import { IslamicFinanceDisclaimer } from "./islamic-finance-sharia-disclaimer";
import type { AccountRow, IslamicFinanceProductView } from "../lib/api-types";
import { islamicFinanceStructureLabel } from "../lib/islamic-finance-labels";

function accountNameOf(
  accounts: readonly AccountRow[],
  id: string,
): { code: string; name: string } | undefined {
  const account = accounts.find((candidate) => candidate.id === id);
  return account === undefined
    ? undefined
    : { code: account.code, name: account.name };
}

export function IslamicFinanceStructures({
  locale,
  product,
  accounts,
  costAmount,
  markupAmount,
}: {
  locale: Locale;
  product: IslamicFinanceProductView;
  /** The chart-of-accounts register (the sanctioned read-only probe —
   * the resolved designated-account names; an absent read degrades to
   * the raw ref, never a fabricated name). */
  accounts: readonly AccountRow[];
  costAmount: string;
  markupAmount: string;
}): JSX.Element {
  const d = getDictionary(locale);

  function designatedTerm(id: string): string {
    const resolved = accountNameOf(accounts, id);
    return resolved === undefined ? id : `${resolved.code} — ${resolved.name}`;
  }

  const structures: DefItem[] = [
    {
      term: d.islamicFinanceCostAccountLabel,
      children: (
        <span className="font-mono text-xs" dir="ltr">
          {designatedTerm(product.costAccountId)}
        </span>
      ),
    },
    {
      term: d.islamicFinanceReceivableAccountLabel,
      children: (
        <span className="font-mono text-xs" dir="ltr">
          {designatedTerm(product.markupReceivableAccountId)}
        </span>
      ),
    },
    {
      term: d.islamicFinanceProfitAccountLabel,
      children: (
        <span className="font-mono text-xs" dir="ltr">
          {designatedTerm(product.profitAccountId)}
        </span>
      ),
    },
  ];

  const recognition: DefItem[] = [
    {
      term: d.islamicFinanceRecognitionDr,
      children: (
        <span className="font-mono tabular-nums" dir="ltr">
          {costAmount} + {markupAmount}
        </span>
      ),
    },
    {
      term: d.islamicFinanceRecognitionCrCost,
      children: (
        <span className="font-mono tabular-nums" dir="ltr">
          {costAmount}
        </span>
      ),
    },
    {
      term: d.islamicFinanceRecognitionCrProfit,
      children: (
        <span className="font-mono tabular-nums" dir="ltr">
          {markupAmount}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3" data-testid="islamic-finance-structures">
      <Card title={d.islamicFinanceStructuresTitle} description={d.islamicFinanceStructuresHint}>
        <DefList items={structures} />
      </Card>
      <Card title={d.islamicFinanceRecognitionTitle}>
        <p className="text-xs text-gray-600">{d.islamicFinanceRecognitionOnceNote}</p>
        <div className="mt-2">
          <DefList items={recognition} />
        </div>
      </Card>
      <Card title={d.islamicFinanceScheduleLawTitle}>
        <p className="text-xs text-gray-600">{d.islamicFinanceScheduleLawNote}</p>
        <p className="mt-2 text-xs text-gray-600">{d.islamicFinanceNoInterestNote}</p>
        <p className="mt-2 text-xs text-gray-500">
          {islamicFinanceStructureLabel(d, product.structure)} · {product.code}
        </p>
      </Card>
      <IslamicFinanceDisclaimer locale={locale} />
    </div>
  );
}
