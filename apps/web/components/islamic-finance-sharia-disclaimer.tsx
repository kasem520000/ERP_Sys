/**
 * PHASE-063 (W-239 — T-09, DF-10, D-06): THE SHARIA-BOARD DISCLAIMER
 * — the honest-scope statement the phase doc's own law puts on EVERY
 * islamic-finance surface and document: the platform ships ACCOUNTING
 * STRUCTURES, NOT RELIGIOUS RULINGS. The disclaimer is a FACTUAL
 * PRODUCT STATEMENT — never a fatwa, never a Sharia ruling, never a
 * fabricated religious content (the no-fabricated-content house law):
 * it says exactly what the software is (accounting structures for
 * murabaha/tawarruq: cost + fixed markup, zero interest by
 * construction, G-79) and what it is NOT (a Sharia ruling or
 * certification) and what the owner must do (consult a qualified
 * Sharia board / scholars before adopting any structure).
 *
 * Pure presentational (the Card/notices precedent — safe in server
 * pages and client components alike): every surface of the family
 * renders this ONE shared component (the board, the contract card, the
 * documented-structures readout) so the wording stays identical
 * everywhere it appears — one text, one source, both locales.
 */
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";

export function IslamicFinanceDisclaimer({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  return (
    <aside
      data-testid="islamic-finance-sharia-disclaimer"
      role="note"
      className="rounded-md border border-warning-border bg-warning-bg px-3 py-2"
    >
      <p className="text-sm font-semibold text-warning-text">{d.islamicFinanceDisclaimerTitle}</p>
      <p className="mt-1 text-sm text-warning-text">{d.islamicFinanceDisclaimer}</p>
    </aside>
  );
}
