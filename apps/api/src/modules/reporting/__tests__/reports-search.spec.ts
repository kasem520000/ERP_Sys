/**
 * PHASE-062 (W-219 — T-11, D-10): the ⌘K palette's REPORT arm — the
 * registry search's own floors (the OA-04 re-run's P3 arm, proven pure):
 * the permission-scoped result set (the entitlement vanishing — a row the
 * caller cannot run NEVER surfaces in their palette), the bilingual
 * title + id match, and the limit.
 */
import { describe, expect, it } from "vitest";

import type { ReportContract } from "../application/contract";
import { searchRegistrySnapshot } from "../registry";

function contractOf(id: string, requiredPermission: string, ar: string, en: string): ReportContract {
  return {
    id,
    title: { ar, en },
    description: { ar, en },
    category: "SALES",
    requiredPermission,
    version: 1,
    executionClass: "INLINE",
    exportFormats: ["csv"],
    freshness: { semantics: "as-of" },
  } as unknown as ReportContract;
}

const CONTRACTS: readonly ReportContract[] = [
  contractOf("sales.invoice-register", "sales.invoices.view", "سجل الفواتير", "Invoice register"),
  contractOf("sales.daily-summary", "sales.invoices.view", "ملخص اليوم", "Daily summary"),
  contractOf("accounting.trial-balance", "accounting.journals.view", "ميزان المراجعة", "Trial balance"),
  contractOf("accounting.vat-return", "accounting.journals.view", "إقرار الضريبة", "VAT return"),
];

describe("PHASE-062 W-219 — the ⌘K REPORT arm (the entitlement vanishing, OA-04 P3)", () => {
  it("FILTERS the result set by the searching user's OWN grants (a row the caller cannot run never surfaces)", () => {
    const salesOnly = new Set(["sales.invoices.view"]);
    const rows = searchRegistrySnapshot(CONTRACTS, "", salesOnly);
    expect(rows.map((row) => row.id)).toEqual([
      "sales.invoice-register",
      "sales.daily-summary",
    ]);
    const accountant = new Set(["accounting.journals.view"]);
    const accountingRows = searchRegistrySnapshot(CONTRACTS, "", accountant);
    expect(accountingRows.map((row) => row.id)).toEqual([
      "accounting.trial-balance",
      "accounting.vat-return",
    ]);
    // A user with NEITHER key sees NOTHING (the arm degrades silently).
    expect(searchRegistrySnapshot(CONTRACTS, "", new Set())).toEqual([]);
  });

  it("MATCHES the bilingual titles + the registry id (AR/EN both)", () => {
    const all = new Set(["sales.invoices.view", "accounting.journals.view"]);
    expect(searchRegistrySnapshot(CONTRACTS, "الفواتير", all).map((row) => row.id)).toEqual([
      "sales.invoice-register",
    ]);
    expect(searchRegistrySnapshot(CONTRACTS, "trial", all).map((row) => row.id)).toEqual([
      "accounting.trial-balance",
    ]);
    expect(searchRegistrySnapshot(CONTRACTS, "vat-return", all).map((row) => row.id)).toEqual([
      "accounting.vat-return",
    ]);
  });

  it("CAPS the results at the limit (the palette's own budget)", () => {
    const all = new Set(["sales.invoices.view"]);
    expect(searchRegistrySnapshot(CONTRACTS, "", all, 1)).toHaveLength(1);
  });

  it("KEEPS the snapshot row shape (the workspace's own contract)", () => {
    const rows = searchRegistrySnapshot(CONTRACTS, "", new Set(["sales.invoices.view"]));
    expect(rows[0]).toMatchObject({
      id: "sales.invoice-register",
      requiredPermission: "sales.invoices.view",
      category: "SALES",
    });
  });
});
