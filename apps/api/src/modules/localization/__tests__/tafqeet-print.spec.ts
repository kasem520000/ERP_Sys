import { describe, expect, it } from "vitest";

import { TAFQEET_REVIEW_STATUS, TAFQEET_METHOD_VERSION } from "../domain/tafqeet-data";
import { tafqeetMoney } from "../domain/tafqeet";
import {
  TAFQEET_FEATURE_FLAG,
  chequeTafqeetLine,
  tafqeetPrintLine,
} from "../application/tafqeet-print";

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET PRINT SEAM — the
 * document-boundary floor every money print surface rides (the
 * invoice document family · the POS receipts · the payslips · the
 * report prints):
 *
 * - THE BARE WORDS FORM: the money surfaces render `words` (never the
 *   legal cheque framing — that is the sign-off-gated plane's own).
 * - THE FAIL-CLOSED DOCUMENT BOUNDARY (the W-234 handoff's own law:
 *   the narrator never rounds — the caller rounds or refuses): every
 *   typed refusal renders NO line (never a guessed wording, never a
 *   silently-rounded line beside a differently-printed figure).
 * - THE REVIEW RIDER: pendingReview is true while the W-234 sign-off
 *   record is PENDING (the honest notice that rides every print).
 * - THE CHEQUE SIGN-OFF GATE: the legal-adjacent «فقط … لا غير» form
 *   renders only per the record's flip — while PENDING, NO cheque
 *   narration at all.
 */
describe("PHASE-063 W-235 — the money-document narration (the bare words form)", () => {
  it("renders the platform's words with the pending rider (the seam never re-implements the grammar)", () => {
    const line = tafqeetPrintLine("1234.56", "SAR");
    expect(line).not.toBeNull();
    expect(line!.words).toBe(tafqeetMoney("1234.56", "SAR").words);
    expect(line!.words).toBe("ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً");
    // The BARE form — the legal cheque framing never rides the money
    // surfaces (it is the sign-off-gated plane's own form).
    expect(line!.words).not.toContain("فقط");
    expect(line!.words).not.toContain("لا غير");
    // The review rider mirrors the sign-off record (PENDING today).
    expect(line!.pendingReview).toBe(TAFQEET_REVIEW_STATUS !== "REVIEWED");
    expect(TAFQEET_METHOD_VERSION).toBe(1);
  });

  it("accepts the documents' own canonical strings (trailing zeros are not precision)", () => {
    // The payslip/receipt/report figures are the numeric(19,4) canonical
    // strings — the narrator's own canonicalization law applies.
    const fourDp = tafqeetPrintLine("10000.0000", "SAR");
    expect(fourDp).not.toBeNull();
    expect(fourDp!.words).toBe("عشرة آلاف ريال");
    expect(tafqeetPrintLine("9500.0000", "SAR")!.words).toBe("تسعة آلاف وخمسمائة ريال");
    // The 3-digit fils grids (KWD/BHD/OMR) narrate their own minor unit.
    expect(tafqeetPrintLine("1234.567", "KWD")!.words).toBe(
      tafqeetMoney("1234.567", "KWD").words,
    );
    expect(tafqeetPrintLine("1234.567", "KWD")!.words).toContain("فلس");
    // Zero narrates the disclosed form.
    expect(tafqeetPrintLine("0.0000", "SAR")!.words).toBe("صفر ريال");
  });
});

describe("PHASE-063 W-235 — the fail-closed document boundary (the typed refusals)", () => {
  it("renders NO line for an unmapped currency (never a guessed unit)", () => {
    // A tenant whose base currency is outside the shipped nine-code map
    // (the W-234 data) carries NO narration — the print never breaks.
    expect(tafqeetPrintLine("1234.56", "USD")).toBeNull();
    expect(tafqeetPrintLine("1234.56", "")).toBeNull();
  });

  it("renders NO line for the narrator's typed input refusals (never a rounded line)", () => {
    expect(tafqeetPrintLine("-50.00", "SAR")).toBeNull(); // NEGATIVE_AMOUNT_REFUSED
    expect(tafqeetPrintLine("1,234.56", "SAR")).toBeNull(); // MALFORMED (localized separators)
    expect(tafqeetPrintLine("1234.567", "SAR")).toBeNull(); // PRECISION_BEYOND_MINOR_UNIT (2-dp grid)
    expect(tafqeetPrintLine("9999999999999.00", "SAR")).toBeNull(); // BEYOND_SHIPPED_GRAMMAR_RANGE
    expect(tafqeetPrintLine("not-a-number", "SAR")).toBeNull();
  });
});

describe("PHASE-063 W-235 — THE CHEQUE SIGN-OFF GATE (the legal-adjacent plane)", () => {
  it("renders the legal «فقط … لا غير» form ONLY per the sign-off record's own state", () => {
    // The W-234 sign-off record (audit-evidence/phase063-plan/
    // w234-tafqeet-signoff.md §6) binds the cheque plane: "the
    // legal-adjacent cheque print plane renders the narration while
    // the record is PENDING only per the owner's explicit call". No
    // such call exists — so while TAFQEET_REVIEW_STATUS is PENDING the
    // cheque plane carries NO narration at all, and the gate flips
    // with the record's own same-commit flip (W-245). This test pins
    // BOTH arms honestly: whichever state the single-source constant
    // carries, the gate's law holds.
    if (TAFQEET_REVIEW_STATUS === "PENDING_NATIVE_ARABIC_REVIEW") {
      expect(chequeTafqeetLine("1234.56", "SAR")).toBeNull();
      expect(chequeTafqeetLine("0", "SAR")).toBeNull();
      expect(chequeTafqeetLine("175.25", "SAR")).toBeNull();
    } else {
      const line = chequeTafqeetLine("1234.56", "SAR");
      expect(line).not.toBeNull();
      expect(line!.words).toBe(tafqeetMoney("1234.56", "SAR").chequeWords);
      expect(line!.words).toContain("فقط");
      expect(line!.words).toContain("لا غير");
      expect(line!.pendingReview).toBe(false);
    }
  });

  it("keeps the cheque gate's refusals fail-closed on both arms", () => {
    // Whatever the record's state, the gate never invents a line for a
    // refused input (the same fail-closed document boundary).
    expect(chequeTafqeetLine("1234.56", "USD")).toBeNull();
    expect(chequeTafqeetLine("-1.00", "SAR")).toBeNull();
  });
});

describe("PHASE-063 W-235 — the flag constant (the closed catalog's own key)", () => {
  it("consumes localization.tafqeet — never a re-registration", () => {
    // D-04 + the W-234 handoff: the flag rides W-230's closed catalog
    // (the 0231 grants block seeded it on business+enterprise); this
    // seam only CONSUMES the key — the surfaces' tenant off-switch.
    expect(TAFQEET_FEATURE_FLAG).toBe("localization.tafqeet");
  });
});
