import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  ELECTRONICS_TEMPLATE_MANIFEST,
  GROCERY_MANIFEST,
  HEALTHCARE_TEMPLATE_MANIFEST,
  RETAIL_MANIFEST,
  WHOLESALE_TEMPLATE_MANIFEST,
} from "@erp/contracts";

import { REPORT_CONTRACTS } from "../registry";

/**
 * PHASE-030 T10 — the report-pack wiring gate (industries/reports/README
 * v2.0 mapping; register §J stays closed for 030/031):
 *
 * every report pin the new templates ship resolves against the LIVE
 * report-contract registry — wholesale (notes.maturity-calendar,
 * notes.aging, ar.aging, inventory.valuation), electronics
 * (retail.imei_register, pos.sales_by_terminal, pos.sales_by_hour,
 * inventory.valuation), and healthcare (notes.aging,
 * notes.maturity-calendar, ar.aging, inventory.expiry_list — the doc
 * spelling partners.ar_aging reconciled to the LIVE ar.aging key at the
 * manifest source per the 0025/0027/0041 convention; the other three pins
 * resolve verbatim). Resolution is exact-key, never fuzzy.
 *
 * The engine applies pins as-is (no apply-time registry check exists —
 * the PHASE-015 posture), which makes THIS spec the wiring gate: a
 * non-resolving pin in a 030/031 manifest fails here, loudly.
 *
 * Honest pre-existing note, recorded not hidden: the PHASE-015 retail +
 * grocery manifests pin `inventory.stock_valuation` — a doc spelling the
 * live registry never carried (the live key is inventory.valuation). That
 * pre-030 gap is asserted below as the KNOWN_PRE030_UNRESOLVED_PINS
 * snapshot (it predates this phase; retrofitting those two manifests is a
 * reviewed registry-hygiene change, never a silent 030/031 edit — INV-022
 * discipline: templates are versioned documents, edited only with their
 * owning phase).
 */

describe("report-pack wiring (industries/reports/README v2.0 mapping; register §J closed)", () => {
  const liveKeys = new Set(REPORT_CONTRACTS.map((contract) => contract.id));

  it("the live registry carries the 148 contracts (76 base + the 028/029 budgeting/payroll rows from the restored lineage + the 034 consolidation rows + the 035 tax.e-invoicing-log activation row + the 038 sourcing rows + the 039 returns/collections rows + the 041 communications delivery-log row + the 042 manufacturing-execution rows + the 044 WMS intelligence rows + the 043 planning rows + the 045 hr rows + the 046 payroll compliance rows + the 047 talent rows + the 048 projects rows + the 049 CMMS rows + the 050 quality rows + the 051 trade rows + the 052 workflow rows + the 055 api-platform rows + the 056 payments/integrations rows + the 057 analytics rows; no other new report keys since PHASE-031)", () => {
    expect(REPORT_CONTRACTS).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-275 — T-08, dated 2026-12-18): 162 → 164 (+2 growth: growth.feature-adoption + growth.customer-health — the platform-plane pair's second wave [the same D-14 plane marker, the same growth.analytics.view key]; the growth data-source module STANDS at the window 65 — the 0244 adoption fold + the W-273 health board read; ALL PIN SITES TOGETHER at the wave — this reader's copy extended in the SAME increment, the W-134 mirror class) // PHASE-065 (W-274 — T-07, dated 2026-12-18): 160 → 162 (+2 growth: growth.revenue-overview + growth.churn-cohorts — the FIRST platform-plane contracts [the D-14 plane marker on the contract shape]; the growth data-source module registers, the window 63 → 65; ALL PIN SITES TOGETHER at the wave — this reader's copy extended in the SAME increment, the W-134 mirror class) // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-185 — T-12, dated 2026-12-12): 153 → 154 (+1 sales pipeline-forecast: sales.pipeline-forecast — the 060 quartet's SECOND contract, ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — the 060 quartet's FIRST contract, ALL PIN SITES TOGETHER at the wave); // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history); // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80, T-16, dated 2026-12-05): 136 → 141 (+5 tax-compliance: provision-summary, withholding-statement, calendar-obligations, multi-year-statement, transfer-pricing-extract); // PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-051 (W-40, T-15, dated 2026-11-26): 122 → 126 (+4 trade: lc-register, customs-declaration-register, shipment-status, duty-drawback-status); PHASE-050 (W-30, T-17, dated 2026-11-23): 118 → 122 (+4 quality: ncr-register, capa-status, calibration-due, complaints-summary); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register); PHASE-048 (W-14, T-17, dated 2026-11-22): 110 → 114 (+4 projects) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
  });

  it("every wholesale report pin resolves in the live registry", () => {
    const pins = WHOLESALE_TEMPLATE_MANIFEST.report_defaults;
    expect(pins.map((pin) => pin.report_key)).toEqual([
      "notes.maturity-calendar",
      "notes.aging",
      "ar.aging",
      "inventory.valuation",
    ]);
    const unresolved = pins.filter((pin) => !liveKeys.has(pin.report_key));
    expect(unresolved.map((pin) => pin.report_key).join(", ")).toBe("");
    // The two dashboard pins are the trading day's surfaces.
    expect(pins.find((pin) => pin.report_key === "notes.maturity-calendar")).toMatchObject({
      pinned: true,
      dashboard: true,
    });
    expect(pins.find((pin) => pin.report_key === "ar.aging")).toMatchObject({
      pinned: true,
      dashboard: true,
    });
  });

  it("every electronics report pin resolves in the live registry", () => {
    const pins = ELECTRONICS_TEMPLATE_MANIFEST.report_defaults;
    expect(pins.map((pin) => pin.report_key)).toEqual([
      "retail.imei_register",
      "pos.sales_by_terminal",
      "pos.sales_by_hour",
      "inventory.valuation",
    ]);
    const unresolved = pins.filter((pin) => !liveKeys.has(pin.report_key));
    expect(unresolved.map((pin) => pin.report_key).join(", ")).toBe("");
    // The two dashboard pins are the counter's surfaces.
    expect(pins.find((pin) => pin.report_key === "retail.imei_register")).toMatchObject({
      pinned: true,
      dashboard: true,
    });
    expect(pins.find((pin) => pin.report_key === "pos.sales_by_terminal")).toMatchObject({
      pinned: true,
      dashboard: true,
    });
  });

  it("every healthcare report pin resolves in the live registry (PHASE-031 — the dunning/report pack wiring)", () => {
    const pins = HEALTHCARE_TEMPLATE_MANIFEST.report_defaults;
    expect(pins.map((pin) => pin.report_key)).toEqual([
      "notes.aging",
      "notes.maturity-calendar",
      "ar.aging", // the §J reconciliation (partners.ar_aging → live registry key)
      "inventory.expiry_list", // the PHASE-015 industry contract — resolves verbatim
    ]);
    const unresolved = pins.filter((pin) => !liveKeys.has(pin.report_key));
    expect(unresolved.map((pin) => pin.report_key).join(", ")).toBe("");
    // The two dashboard pins are the billing desk's surfaces (claim aging +
    // the PDC maturity calendar); expiry control + AR aging stay pinned
    // non-dashboard (الرقابة على الصلاحية / المطالبات حسب الشركة).
    expect(pins.find((pin) => pin.report_key === "notes.aging")).toMatchObject({
      pinned: true,
      dashboard: true,
    });
    expect(pins.find((pin) => pin.report_key === "notes.maturity-calendar")).toMatchObject({
      pinned: true,
      dashboard: true,
    });
    // The PHASE-031 report-parameter extension rides the EXISTING
    // contracts — group_by_claim is a parameter on notes.aging /
    // notes.maturity-calendar / partner.statement, never a new key (the
    // schema carries the optional boolean; the register §J stays closed).
    const paramShape = (id: string) =>
      (REPORT_CONTRACTS.find((contract) => contract.id === id)!.parameters as unknown as z.ZodObject<z.ZodRawShape>)
        .shape;
    expect(paramShape("notes.aging").groupByClaim).toBeDefined();
    expect(paramShape("notes.maturity-calendar").groupByClaim).toBeDefined();
    expect(paramShape("partner.statement").groupByClaim).toBeDefined();
  });

  it("the pre-030 unresolving pins stay exactly the KNOWN_PRE030_UNRESOLVED_PINS snapshot (retail + grocery doc spellings)", () => {
    const known: readonly { manifest: string; pin: string }[] = Object.freeze([
      { manifest: "industry.retail", pin: "inventory.stock_valuation" },
      { manifest: "industry.grocery", pin: "inventory.stock_valuation" },
    ]);
    const observed: { manifest: string; pin: string }[] = [];
    for (const manifest of [RETAIL_MANIFEST, GROCERY_MANIFEST]) {
      for (const pin of manifest.report_defaults) {
        if (!liveKeys.has(pin.report_key)) {
          observed.push({ manifest: manifest.id, pin: pin.report_key });
        }
      }
    }
    expect(observed.sort((a, b) => a.manifest.localeCompare(b.manifest))).toEqual(
      [...known].sort((a, b) => a.manifest.localeCompare(b.manifest)),
    );
  });
});
