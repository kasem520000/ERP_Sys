/**
 * PHASE-063 (W-235 — T-05, DF-03): THE ON-SCREEN TAFQEET SEAM — the one
 * enrichment helper the in-app document detail surfaces call (the
 * invoice entity card's amount-in-words row · the journal detail's Σ
 * total row). THE HOUSE PATTERN (step 1's own letter): the api enriches
 * the payload server-side inside the EXISTING detail endpoints, the
 * client never computes — the screen face and the print face of the
 * same document render the SAME words through the SAME W-234 platform.
 *
 * THE FLAG GATE (the tenant off-switch): localization.tafqeet —
 * default-ON, closed-catalog registration from W-230, CONSUMED here,
 * never re-registered. An unflagged tenant (or a failed entitlements
 * read) renders NO line — the off-switch is the absent line, never an
 * error surface.
 *
 * THE FAIL-CLOSED DOCUMENT BOUNDARY (tafqeetPrintLine's own law, W-235
 * step 1): the narrator never rounds and never guesses — a typed
 * refusal (an unmapped currency · a malformed amount · a negative ·
 * beyond the shipped grammar · a real sub-minor digit) renders NO line
 * at all, and the detail view itself NEVER breaks (the absent line is
 * the honest floor).
 *
 * THE REVIEW RIDER (the W-234 sign-off record): every on-screen
 * narration carries pendingReview while the record is PENDING — the
 * surfaces render the honest notice beside the words; the rider dies
 * at the sign-off flip. The CHEQUE legal form (فقط … لا غير) is never
 * rendered on-screen through this seam — on-screen surfaces render the
 * BARE words form only (chequeTafqeetLine stays the print plane's own
 * gated seam).
 */
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import { TAFQEET_FEATURE_FLAG, tafqeetPrintLine, type TafqeetPrintLine } from "./tafqeet-print";

/** The on-screen detail payload's optional tafqeet member — the words +
 * the honest review rider (the same shape the print payloads carry, so
 * the screen face and the paper face of one document never diverge). */
export type TafqeetOnScreenLine = TafqeetPrintLine;

/** The on-screen amount-in-words line for a money document — undefined
 * whenever the honest floor applies (no active tenant · an unflagged
 * tenant · a failed entitlements read · a typed narrator refusal),
 * never a guessed or rounded narration, and never a broken view. */
export async function tafqeetOnScreenLine(
  tenantId: string | null,
  amount: string,
  currency: string,
): Promise<TafqeetOnScreenLine | undefined> {
  try {
    if (tenantId === null) {
      return undefined;
    }
    const entitled = (await tenantActiveEntitlements(tenantId)).some(
      (row) => row.featureKey === TAFQEET_FEATURE_FLAG,
    );
    if (!entitled) {
      return undefined;
    }
    const line = tafqeetPrintLine(amount, currency);
    return line === null ? undefined : line;
  } catch {
    // The fail-closed degrade: the narration never breaks the view.
    return undefined;
  }
}
