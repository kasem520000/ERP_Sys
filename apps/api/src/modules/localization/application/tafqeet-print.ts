/**
 * PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET PRINT SEAM — the one
 * enrichment helper every money print surface calls (the invoice
 * document family · the POS receipts · the payslips · the report
 * prints). THE HOUSE PATTERN: the api enriches the payload
 * server-side inside the EXISTING print endpoints (ADR-0011's
 * same-document law — the web preview, the Chromium PDF, and the
 * ESC/POS raw path all consume the SAME payload, so NO web mirror is
 * needed for the narration); the templates never compute.
 *
 * THE DOCUMENT-BOUNDARY LAW (the W-234 handoff's own letter): the
 * narrator NEVER rounds — the CALLER rounds or refuses at the
 * document boundary. This seam REFUSES: a typed refusal (an unmapped
 * currency, a malformed amount string, a negative amount, a
 * magnitude beyond the shipped grammar, a real sub-minor precision
 * digit) renders NO narration line at all — never a guessed
 * wording, never a silently-rounded line beside a differently
 * printed figure (rounding the narration while the paper prints the
 * raw figure would fabricate a mismatch on a legal document — the
 * honest absent line is the fail-closed floor, and the print itself
 * never breaks).
 *
 * THE REVIEW RIDER (the W-234 sign-off record —
 * audit-evidence/phase063-plan/w234-tafqeet-signoff.md): every
 * narration renders with the pending notice while the record is
 * PENDING (the honest disclosure that the wording is the
 * machine-proven — TS ≡ the independent Python derivation — but
 * unreviewed narration); the notice dies at the sign-off flip, in
 * the same commit that flips TAFQEET_REVIEW_STATUS.
 *
 * THE CHEQUE SIGN-OFF GATE (the record §6's own words: "the
 * legal-adjacent cheque print plane renders the narration while the
 * record is PENDING only per the owner's explicit call" — no such
 * call exists): the cheque's legal «فقط … لا غير» form renders ONLY
 * once the record flips to REVIEWED. While PENDING the cheque plane
 * carries NO narration line at all (never a silent legal line).
 */
import { TAFQEET_REVIEW_STATUS, type TafqeetCurrencyCode } from "../domain/tafqeet-data";
import { tafqeetMoney } from "../domain/tafqeet";
import { TafqeetCurrencyUnknownError, TafqeetInputInvalidError } from "../domain/localization-errors";

/** The localization.tafqeet feature flag — default-ON for Arabic
 * document prints with the TENANT off-switch (D-04 + the phase doc
 * §4's own letter), registered on the closed catalog at W-230 (the
 * plan grant rides the plan's feature_keys; revoking the tenant's
 * entitlement row is the off-switch). CONSUMED at the print seams —
 * never re-registered here. */
export const TAFQEET_FEATURE_FLAG = "localization.tafqeet";

/** The narration line a money print payload carries (the
 * @erp/ui/print PrintTafqeet member's api-side shape — the words +
 * the honest review rider). */
export interface TafqeetPrintLine {
  readonly words: string;
  readonly pendingReview: boolean;
}

function asNarratableCurrency(currency: string): TafqeetCurrencyCode {
  // The runtime floor is the service's own typed refusal — an
  // unmapped code throws TafqeetCurrencyUnknownError (the supported
  // map rides the error); the cast only satisfies the compile-time
  // union the data module owns.
  return currency as TafqeetCurrencyCode;
}

function narrateOrRefuse(
  amount: string,
  currency: string,
  pick: (result: ReturnType<typeof tafqeetMoney>) => string,
): TafqeetPrintLine | null {
  try {
    const result = tafqeetMoney(amount, asNarratableCurrency(currency));
    return {
      words: pick(result),
      pendingReview: TAFQEET_REVIEW_STATUS !== "REVIEWED",
    };
  } catch (error) {
    if (error instanceof TafqeetCurrencyUnknownError || error instanceof TafqeetInputInvalidError) {
      // The fail-closed document boundary: the absent line, never a
      // guessed or rounded narration, and never a broken print.
      return null;
    }
    throw error;
  }
}

/** THE MONEY-DOCUMENT NARRATION — the bare words form
 * («ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً») every
 * non-cheque money surface renders (invoices · statements ·
 * payslips · receipts · reports). The legal cheque framing is
 * `chequeTafqeetLine`'s own gated form, never this one. */
export function tafqeetPrintLine(amount: string, currency: string): TafqeetPrintLine | null {
  return narrateOrRefuse(amount, currency, (result) => result.words);
}

/** THE CHEQUE NARRATION — the legal-adjacent «فقط … لا غير» form,
 * GATED ON THE SIGN-OFF RECORD: null while TAFQEET_REVIEW_STATUS is
 * PENDING (the W-234 record §6's own binding — the owner's explicit
 * call, never a silent legal line); once the record flips to REVIEWED
 * the cheque print plane renders the legal framing with no pending
 * rider. The block itself is registered in the designer's cheque
 * palette (the tenant designs its placement) — this gate is what the
 * render seam consults. */
export function chequeTafqeetLine(amount: string, currency: string): TafqeetPrintLine | null {
  if (TAFQEET_REVIEW_STATUS !== "REVIEWED") {
    return null;
  }
  return narrateOrRefuse(amount, currency, (result) => result.chequeWords);
}
