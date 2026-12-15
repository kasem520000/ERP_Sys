import { z } from "zod";

import { Decimal } from "@erp/domain-core";

import type { AssertionResult } from "../../application/contract";
import {
  ISO_DATE,
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  moneyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";
import type { YemenSalesTaxBaseRow } from "./yemen-queries";

/**
 * PHASE-063 (W-241 — T-11, CR-33/DF-05 + D-09, dated 2026-12-15;
 * REPORT_CATALOG's PHASE-063 row): `localization.yemen-sales-tax` —
 * the Yemen market pack's sales-tax WORKSHEET: the tenant's own posted
 * book folded by the account's own type (the REVENUE net sales base ·
 * the EXPENSE net purchases base, every figure inside the SQL — the
 * DATA-SLOT law), with the tax figures COMPUTED at the caller-supplied
 * rates.
 *
 * THE D-09 LAW (binding — the master plan's own letter): computation
 * shapes shipped, rates and thresholds marked REQUIRES_VERIFICATION
 * until confirmed against official sources — labels that make
 * unverified rates impossible to mistake for confirmed ones. Every
 * rate input is REQUIRED (no default, never a fabricated authority
 * rate), and every rate echo + every indicative tax figure in the
 * rendered output carries the REQUIRES_VERIFICATION label.
 *
 * Permission `localization.country-packs.manage` (the 0231-seeded
 * country-pack family key — the master plan §0b's own bind: "the Yemen
 * pair → localization.country-packs.manage"; the §12 module-register
 * reuse rule — the same single key the /localization/jofotara routes
 * ride; NO new key, the drift stays 472 = 472).
 */

/** The D-09 label every rate-bearing figure carries — the label that
 * makes an unverified rate impossible to mistake for a confirmed one. */
const RATE_VERIFICATION_LABEL = "REQUIRES_VERIFICATION";

/** A caller-supplied percentage as a decimal string (e.g. "5", "2.5").
 * REQUIRED on every rate input — never defaulted, never guessed. */
const RATE_PCT_PATTERN = /^\d+(\.\d{1,4})?$/;

const SALES_TAX_WORKSHEET_LAW = assertDecl(
  "sales-tax-worksheet-law",
  "Every rendered row sits in the worksheet's own vocabulary (side ∈ SALES/PURCHASES over the account's own type) with a real posted base (a non-negative 4dp decimal from at least one POSTED entry) inside a real window (from ≤ to)",
  "صف خارج مفردات ورقة ضريبة المبيعات أو وعاء غير حقيقي — التصدير محجوب",
  "A row outside the sales-tax worksheet's vocabulary or an unreal posted base — export blocked",
);

const SALES_TAX_RATE_VERIFICATION_LAW = assertDecl(
  "sales-tax-rate-verification-law",
  "Every rendered rate echo carries the REQUIRES_VERIFICATION label (D-09 — an unverified rate can never be mistaken for a confirmed one)",
  "صدى نسبة بلا وسم REQUIRES_VERIFICATION — التصدير محجوب",
  "A rate echo without the REQUIRES_VERIFICATION label — export blocked",
);

function salesTaxWorksheetLawResult(
  rows: readonly YemenSalesTaxBaseRow[],
  from: string,
  to: string,
): AssertionResult {
  const offenders: string[] = [];
  if (from > to) {
    offenders.push("window");
  }
  for (const row of rows) {
    const base = new Decimal(row.postedBase);
    if (row.side !== "SALES" && row.side !== "PURCHASES") {
      offenders.push(`${row.accountCode}:side`);
    } else if (base.isNegative() || !base.isFinite()) {
      offenders.push(`${row.accountCode}:base`);
    } else if (row.entryCount < 1) {
      offenders.push(`${row.accountCode}:entries`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "sales-tax-worksheet-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف قانون ورقة ضريبة المبيعات: ${offenders.join("، ")}`,
          `Rows violating the sales-tax worksheet law: ${offenders.join(", ")}`,
        ),
  };
}

function salesTaxRateVerificationLawResult(
  rateEchoes: readonly string[],
): AssertionResult {
  const offenders = rateEchoes
    .filter((echo) => !echo.includes(RATE_VERIFICATION_LABEL))
    .map((echo, index) => `echo:${index}:${echo}`);
  const ok = offenders.length === 0;
  return {
    id: "sales-tax-rate-verification-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          "صدى نسبة بلا وسم التحقق — قانون D-09",
          "A rate echo without the verification label — the D-09 law",
        ),
  };
}

/** The rate echo every rendered row + total carries: the caller's own
 * input VERBATIM with the D-09 label — never presented as confirmed. */
function rateEcho(ratePct: string): string {
  return `${ratePct}% ${RATE_VERIFICATION_LABEL}`;
}

/** The indicative tax at a caller-supplied rate over a base — the
 * Decimal fold at 4dp half-up (the W-185 scale-honesty law: a
 * JavaScript float never touches a money fold). */
function indicativeTax(base: string, ratePct: string): string {
  return new Decimal(base)
    .mul(new Decimal(ratePct))
    .div(100)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
}

export const localizationYemenSalesTaxContract = defineReport({
  id: "localization.yemen-sales-tax",
  version: 1,
  title: bilingual("ورقة ضريبة المبيعات اليمنية", "Yemen Sales-Tax Worksheet"),
  category: "tax",
  description: bilingual(
    "ورقة عمل ضريبة المبيعات للحزمة اليمنية: وعاء المبيعات والوساء من دفتر المستأجر نفسه (طيّات داخل الاستعلام على القيود المرحّلة حسب نوع الحساب)، والضريبة الاسترشادية تُحسب بالنسب التي يدخلها المستدعي — كل نسبة مُدخلة إلزامية بلا أي قيمة افتراضية، وكل نسبة وكل رقم ضريبي في العرض يحمل وسم REQUIRES_VERIFICATION حتى يُثبَت من المصادر الرسمية",
    "The Yemen market pack's sales-tax worksheet: the sales and purchases bases from the tenant's OWN posted book (per-account-type folds computed inside the SQL over POSTED entries), with the indicative tax computed at the CALLER-SUPPLIED rates — every rate input REQUIRED with no default, and every rate echo and every indicative tax figure in the output carrying the REQUIRES_VERIFICATION label until confirmed against official sources",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    salesRatePct: z
      .string()
      .regex(
        RATE_PCT_PATTERN,
        "the caller-confirmed sales-tax rate as a decimal-string percentage — REQUIRED, no default, echoed REQUIRES_VERIFICATION (D-09)",
      ),
    purchaseRatePct: z
      .string()
      .regex(
        RATE_PCT_PATTERN,
        "the caller-confirmed purchase-side rate as a decimal-string percentage — REQUIRED, no default, echoed REQUIRES_VERIFICATION (D-09)",
      ),
    locale: LOCALE,
  }),
  requiredPermission: "localization.country-packs.manage",
  dataSources: [
    source(
      "accounting",
      "YemenWorksheetQueriesService.salesTaxWorksheet (the tenant's own posted book folded per account type inside the SQL — the DATA-SLOT law; zero parallel computation)",
      ["journal_lines", "journal_entries", "accounts"],
      "دفتر المستأجر المرحّل — قراءة الوعاء حسب نوع الحساب داخل الاستعلام",
      "The tenant's posted book — the per-account-type base folds computed inside the query",
    ),
    source(
      "tenancy",
      "YemenWorksheetQueriesService.jurisdictionProvenance (the tenant's own registered country + base currency — the honest provenance label, never an authority rate)",
      ["tenants"],
      "سجل المستأجر — الدولة والعملة الأساس للتوثيق الصادق",
      "The tenant's own register — the country and base currency for the honest provenance",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["side"],
    measures: [
      { id: "postedBase", kind: "sum", source: "journal_lines base_amount folds" },
      { id: "entryCount", kind: "count", source: "journal_entries" },
    ],
    sorting: [{ by: "accountCode", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 0,
    invalidationEvents: ["journal.posted", "journal.reversed"],
  },
  assertions: [SALES_TAX_WORKSHEET_LAW, SALES_TAX_RATE_VERIFICATION_LAW],
  run: async (_ctx, params) => {
    const { yemenWorksheetQueries } = reportingServices();
    const rows = await yemenWorksheetQueries.salesTaxWorksheet(
      params.dateFrom!,
      params.dateTo!,
    );
    const provenance = await yemenWorksheetQueries.jurisdictionProvenance();

    const salesRate = params.salesRatePct!;
    const purchaseRate = params.purchaseRatePct!;

    // The Decimal folds — JS floats never touch a money fold.
    const salesBase = rows
      .filter((row) => row.side === "SALES")
      .reduce((sum, row) => sum.plus(new Decimal(row.postedBase)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const purchasesBase = rows
      .filter((row) => row.side === "PURCHASES")
      .reduce((sum, row) => sum.plus(new Decimal(row.postedBase)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const outputTax = indicativeTax(salesBase.toFixed(4), salesRate);
    const inputCredit = indicativeTax(purchasesBase.toFixed(4), purchaseRate);
    const netPayable = new Decimal(outputTax).minus(new Decimal(inputCredit)).toDecimalPlaces(4).toFixed(4);

    const salesEcho = rateEcho(salesRate);
    const purchaseEcho = rateEcho(purchaseRate);

    return {
      columns: [
        col("accountCode", "رمز الحساب", "Account code"),
        col("accountName", "الحساب", "Account"),
        col("side", "الوجه", "Side", "status"),
        moneyCol("postedBase", "الوعاء المرحّل", "Posted base"),
        col("entryCount", "عدد القيود", "Entries", "qty"),
        col("rateEcho", "النسبة المُدخلة", "Supplied rate", "text", true),
        moneyCol("indicativeTax", "الضريبة الاسترشادية", "Indicative tax"),
      ],
      groups: [
        { key: "sales", label: bilingual("وجه المبيعات (وعاء الإيرادات)", "Sales side (the revenue base)") },
        { key: "purchases", label: bilingual("وجه المشتريات (وعاء المصروفات)", "Purchases side (the expense base)") },
      ],
      rows: rows.map((row) => ({
        key: row.accountId,
        groupKey: row.side === "SALES" ? "sales" : "purchases",
        values: {
          accountCode: row.accountCode,
          accountName:
            params.locale === "en"
              ? row.accountName
              : (row.accountNameAr ?? row.accountName),
          side: row.side,
          postedBase: row.postedBase,
          entryCount: row.entryCount,
          rateEcho: row.side === "SALES" ? salesEcho : purchaseEcho,
          indicativeTax: indicativeTax(row.postedBase, row.side === "SALES" ? salesRate : purchaseRate),
        },
      })),
      totals: [
        {
          id: "sales-base",
          label: bilingual("وعاء المبيعات المرحّل", "Posted sales base"),
          amount: salesBase.toFixed(4),
          kind: "sum",
        },
        {
          id: "purchases-base",
          label: bilingual("وعاء المشتريات المرحّل", "Posted purchases base"),
          amount: purchasesBase.toFixed(4),
          kind: "sum",
        },
        {
          id: "indicative-output-tax",
          label: bilingual(
            "ضريبة المخرجات الاسترشادية (النسبة مُدخلة — REQUIRES_VERIFICATION)",
            "Indicative output tax (supplied rate — REQUIRES_VERIFICATION)",
          ),
          amount: outputTax,
          kind: "sum",
        },
        {
          id: "indicative-input-credit",
          label: bilingual(
            "ائتمان المشتريات الاسترشادي (النسبة مُدخلة — REQUIRES_VERIFICATION)",
            "Indicative purchase credit (supplied rate — REQUIRES_VERIFICATION)",
          ),
          amount: inputCredit,
          kind: "sum",
        },
        {
          id: "indicative-net-payable",
          label: bilingual(
            "الصافي الاسترشادي المستحق (النسب مُدخلة — REQUIRES_VERIFICATION)",
            "Indicative net payable (supplied rates — REQUIRES_VERIFICATION)",
          ),
          amount: netPayable,
          kind: "sum",
        },
      ],
      assertionResults: [
        salesTaxWorksheetLawResult(rows, params.dateFrom!, params.dateTo!),
        salesTaxRateVerificationLawResult([salesEcho, purchaseEcho]),
      ],
      notes: [
        bilingual(
          "قانون D-09: منصّة المحاسبة تحمل شكل الحساب فقط — كل نسبة مدخلة من المستدعي وموسومة REQUIRES_VERIFICATION حتى تُثبَت من المصادر الرسمية اليمنية؛ لا قيمة افتراضية ولا نسبة مُختلقة في أي مكان، والرقم الاسترشادي ليس إقراراً ضريبياً",
          "The D-09 law: the platform ships the computation shape only — every rate is caller-supplied and labeled REQUIRES_VERIFICATION until confirmed against the official Yemeni sources; no default and no fabricated rate anywhere, and the indicative figure is never a tax filing",
        ),
        bilingual(
          `التوثيق الصادق: المستأجر المسجّل ${provenance.countryCode ?? "—"} والعملة الأساس ${provenance.baseCurrency} — من سجل المستأجر نفسه، لا من أي جهة ضريبية`,
          `The honest provenance: the tenant's own registered jurisdiction ${provenance.countryCode ?? "—"} with base currency ${provenance.baseCurrency} — read from the tenant's own register, never asserted by a tax authority`,
        ),
      ],
    };
  },
});
