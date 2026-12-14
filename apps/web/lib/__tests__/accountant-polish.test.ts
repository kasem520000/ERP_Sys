/**
 * PHASE-062 (W-217 — T-09, D-16): THE ACCOUNTANT POLISH PACK's pure
 * helpers (the form-hooks pattern):
 *
 * - THE NARRATIVE (PP-08): every token the doc's own field — the
 *   deterministic template renders both locales; no AI (the extension
 *   is PP-16 in PHASE-064, never here).
 * - THE OUTLIER BAND (PP-06): the |balance| compares against the user's
 *   own [min, max]; a disabled OR malformed band flags nothing.
 * - THE WHAT-IF MATH (PP-07): the exact 4-dp fold — the balanced check
 *   + the P&L effect (revenue credits up, expense debits down) — a
 *   scratch simulation over typed inputs, NEVER a posted row.
 * - THE RECENTLY-CHANGED FOLD (PP-18): only the ids whose latest
 *   at-stamp is strictly newer than the visitor's baseline.
 */
import { describe, expect, it } from "vitest";

import {
  isOutlier,
  journalNarrative,
  recentlyChangedIds,
  whatIfSimulation,
  type NarrativeDictionary,
} from "../accountant-polish";

const D: NarrativeDictionary = {
  narrativeDraft: "A draft",
  narrativePending: "Awaiting approval",
  narrativeApproved: "An approved",
  narrativePosted: "A posted",
  narrativeDated: "entry dated",
  narrativeIn: "in",
  narrativeLines: "lines",
  narrativeTotals: "totals",
  narrativeReference: "reference",
};

describe("PHASE-062 W-217 — the deterministic narrative (PP-08)", () => {
  it("RENDERS the doc's own fields (every token traceable, EN clause order)", () => {
    const text = journalNarrative(D, "en", {
      status: "PENDING_APPROVAL",
      entryDate: "2026-12-15",
      currencyCode: "SAR",
      exchangeRate: "1.0000",
      reference: "REF-77",
      lineCount: 3,
      totalDebit: "1500.00",
      totalCredit: "1500.00",
    });
    expect(text).toBe(
      "Awaiting approval, entry dated 2026-12-15, in SAR @ 1.0000 · lines: 3 · totals: 1500.00 / 1500.00 · reference: REF-77",
    );
  });

  it("RENDERS the AR clause order; a null rate and a null reference contribute nothing", () => {
    const text = journalNarrative(D, "ar", {
      status: "DRAFT",
      entryDate: "2026-12-15",
      currencyCode: "SAR",
      exchangeRate: null,
      reference: null,
      lineCount: 2,
      totalDebit: "100.00",
      totalCredit: "100.00",
    });
    expect(text).not.toContain("@");
    expect(text).not.toContain("reference");
    expect(text).toContain("2026-12-15");
    expect(text).toContain("SAR");
  });
});

describe("PHASE-062 W-217 — the outlier band (PP-06)", () => {
  const band = { enabled: true, min: "100.00", max: "10000.00" };

  it("FLAGS the balance OUTSIDE the band by |magnitude| (negatives fold)", () => {
    expect(isOutlier(band, "99.99")).toBe(true);
    expect(isOutlier(band, "-99.99")).toBe(true);
    expect(isOutlier(band, "10000.01")).toBe(true);
    expect(isOutlier(band, "100.00")).toBe(false);
    expect(isOutlier(band, "10000.00")).toBe(false);
    expect(isOutlier(band, "5000.00")).toBe(false);
    expect(isOutlier(band, "-5000.00")).toBe(false);
  });

  it("FLAGS nothing when the lens is disabled OR the band is malformed (never a crash)", () => {
    expect(isOutlier({ enabled: false, min: "1.00", max: "2.00" }, "999999.00")).toBe(false);
    expect(isOutlier({ enabled: true, min: "abc", max: "2.00" }, "1.00")).toBe(false);
    expect(isOutlier({ enabled: true, min: "1.00", max: "not-a-number" }, "1.00")).toBe(false);
  });
});

describe("PHASE-062 W-217 — the what-if scratch math (PP-07)", () => {
  const types = new Map<string, "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE">([
    ["cash", "ASSET"],
    ["sales", "REVENUE"],
    ["rent", "EXPENSE"],
  ]);

  it("FOLDS the balanced check + the P&L effect in exact 4-dp arithmetic (ADR-0009 — never floats)", () => {
    const outcome = whatIfSimulation(types, [
      { accountId: "sales", direction: "CREDIT", amount: "1000.10" },
      { accountId: "cash", direction: "DEBIT", amount: "1000.10" },
    ]);
    expect(outcome.balanced).toBe(true);
    expect(outcome.totalDebit).toBe("1000.1000");
    expect(outcome.totalCredit).toBe("1000.1000");
    // revenue credit − debit = +1000.10; no expense lines.
    expect(outcome.netIncomeEffect).toBe("1000.1000");
    expect(outcome.byType.REVENUE.credit).toBe("1000.1000");
    expect(outcome.byType.ASSET.debit).toBe("1000.1000");
  });

  it("EXPENSE debits LOWER net income (the P&L's own boundary); an unknown account folds to EXPENSE", () => {
    const outcome = whatIfSimulation(types, [
      { accountId: "sales", direction: "CREDIT", amount: "500.00" },
      { accountId: "rent", direction: "DEBIT", amount: "200.00" },
      { accountId: "cash", direction: "DEBIT", amount: "300.00" },
      { accountId: "cash", direction: "CREDIT", amount: "300.00" },
    ]);
    expect(outcome.netIncomeEffect).toBe("300.0000");
    const unknown = whatIfSimulation(types, [
      { accountId: "mystery", direction: "DEBIT", amount: "10.00" },
    ]);
    expect(unknown.byType.EXPENSE.debit).toBe("10.0000");
  });

  it("AN UNBALANCED scratch set surfaces the honest unbalanced verdict", () => {
    const outcome = whatIfSimulation(types, [
      { accountId: "cash", direction: "DEBIT", amount: "10.00" },
      { accountId: "sales", direction: "CREDIT", amount: "9.99" },
    ]);
    expect(outcome.balanced).toBe(false);
  });
});

describe("PHASE-062 W-217 — the recently-changed fold (PP-18)", () => {
  it("FOLDS only the ids whose LATEST at-stamp is strictly newer than the baseline", () => {
    const ids = recentlyChangedIds(
      [
        { entityId: "j1", at: "2026-12-15T10:00:00Z" },
        { entityId: "j1", at: "2026-12-15T12:00:00Z" },
        { entityId: "j2", at: "2026-12-14T09:00:00Z" },
        { entityId: "j3", at: "2026-12-15T11:00:00Z" },
      ],
      "2026-12-15T10:30:00Z",
    );
    expect(ids.has("j1")).toBe(true);
    expect(ids.has("j3")).toBe(true);
    expect(ids.has("j2")).toBe(false);
    expect(ids.size).toBe(2);
  });

  it("A null baseline (the first visit) flags nothing", () => {
    const ids = recentlyChangedIds([{ entityId: "j1", at: "2026-12-15T10:00:00Z" }], null);
    expect(ids.size).toBe(0);
  });
});
