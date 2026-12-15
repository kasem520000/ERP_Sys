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
import type { YemenZakatBalanceRow } from "./yemen-queries";

/**
 * PHASE-063 (W-241 — T-11, CR-33/DF-05 + D-09, dated 2026-12-15;
 * REPORT_CATALOG's PHASE-063 row): `localization.yemen-zakat-al-mal`
 * — the Yemen market pack's Zakat al-Mal WORKSHEET: the tenant's own
 * balance fold through the as-of date (one row per ASSET/LIABILITY
 * account at the DB's own 4dp round — the DATA-SLOT law), the zakat
 * base = the assets Σ − the liabilities Σ, and the zakat due computed
 * at the CALLER-SUPPLIED rate against the CALLER-SUPPLIED nisab.
 *
 * THE D-09 LAW (binding — the master plan's own letter): computation
 * shapes shipped, rates and thresholds marked REQUIRES_VERIFICATION
 * until confirmed against official sources — labels that make
 * unverified rates impossible to mistake for confirmed ones. Every
 * rate input and the nisab threshold are REQUIRED (no default, never
 * a fabricated authority figure), and every rate/threshold echo +
 * every computed zakat figure in the rendered output carries the
 * REQUIRES_VERIFICATION label.
 *
 * THE BELOW-NISAB ARM (the honest zero): a base below the
 * caller-supplied nisab renders the honest 0.0000 — never a blank,
 * never a fabricated minimum, never a pro-rated figure.
 *
 * THE SHARIA BOUNDARY (the W-239 D-06/DF-10 precedent verbatim): the
 * platform ships ACCOUNTING STRUCTURES, NOT RELIGIOUS RULINGS — the
 * zakatable-asset determination (which asset classes count, which
 * liabilities deduct, the hawl convention) is the owner's own
 * Sharia-board ruling to confirm against the official sources; this
 * worksheet ships the computation shape over the tenant's own book
 * and labels every unconfirmed input REQUIRES_VERIFICATION.
 *
 * Permission `localization.country-packs.manage` (the 0231-seeded
 * country-pack family key — the master plan §0b's own bind: "the
 * Yemen pair → localization.country-packs.manage"; the §12
 * module-register reuse rule — the same single key the
 * /localization/jofotara routes ride; NO new key, the drift stays
 * 472 = 472).
 */

/** The D-09 label every rate/threshold-bearing figure carries — the
 * label that makes an unverified input impossible to mistake for a
 * confirmed one. */
const RATE_VERIFICATION_LABEL = "REQUIRES_VERIFICATION";

/** A caller-supplied percentage as a decimal string (e.g. "2.5").
 * REQUIRED on the rate input — never defaulted, never guessed. */
const RATE_PCT_PATTERN = /^\d+(\.\d{1,4})?$/;

/** A caller-supplied amount as a non-negative decimal string at the
 * money scale (e.g. "85000", "1234.5678"). REQUIRED on the nisab
 * threshold — never defaulted, never guessed. */
const AMOUNT_PATTERN = /^\d+(\.\d{1,4})?$/;

const ZAKAT_BALANCE_LAW = assertDecl(
  "zakat-balance-law",
  "Every rendered row sits in the worksheet's own vocabulary (side ∈ ASSET/LIABILITY over the account's own type) with a real balance (a finite 4dp decimal from POSTED entries through the as-of date)",
  "صف خارج مفردات ورقة الزكاة أو رصيد غير حقيقي — التصدير محجوب",
  "A row outside the zakat worksheet's vocabulary or an unreal balance — export blocked",
);

const ZAKAT_NISAB_LAW = assertDecl(
  "zakat-nisab-law",
  "The rendered zakat due ties the nisab law exactly: a base below the caller-supplied nisab renders 0.0000 (the honest zero, never a pro-rated figure); a base at or above the nisab renders base × the caller-supplied rate at 4dp half-up",
  "الزكاة المعروضة لا تطابق قانون النصاب — التصدير محجوب",
  "The rendered zakat does not tie the nisab law — export blocked",
);

const ZAKAT_RATE_VERIFICATION_LAW = assertDecl(
  "zakat-rate-verification-law",
  "Every rendered rate and threshold echo carries the REQUIRES_VERIFICATION label (D-09 — an unverified rate or nisab can never be mistaken for a confirmed one)",
  "صدى نسبة أو نصاب بلا وسم REQUIRES_VERIFICATION — التصدير محجوب",
  "A rate or nisab echo without the REQUIRES_VERIFICATION label — export blocked",
);

function zakatBalanceLawResult(rows: readonly YemenZakatBalanceRow[]): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const balance = new Decimal(row.balance);
    if (row.side !== "ASSET" && row.side !== "LIABILITY") {
      offenders.push(`${row.accountCode}:side`);
    } else if (!balance.isFinite()) {
      offenders.push(`${row.accountCode}:balance`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "zakat-balance-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف قانون أرصدة الزكاة: ${offenders.join("، ")}`,
          `Rows violating the zakat balance law: ${offenders.join(", ")}`,
        ),
  };
}

/** THE NISAB LAW RE-DERIVATION (the bsCurrentYearOnce re-derivation
 * class): the expected figure is re-derived independently from the
 * base + the caller's inputs and compared EXACTLY (tolerance 0) —
 * the below-nisab arm's expected value is the literal 0.0000. */
function zakatNisabLawResult(
  base: string,
  nisab: string,
  ratePct: string,
  renderedZakat: string,
): AssertionResult {
  const belowNisab = new Decimal(base).lessThan(new Decimal(nisab));
  const expected = belowNisab
    ? new Decimal(0)
    : new Decimal(base)
        .mul(new Decimal(ratePct))
        .div(100)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const ok = expected.toFixed(4) === renderedZakat;
  return {
    id: "zakat-nisab-law",
    status: ok ? "PASS" : "FAIL",
    compared: { left: renderedZakat, right: expected.toFixed(4) },
    detail: ok
      ? undefined
      : bilingual(
          "الزكاة المعروضة لا تطابق قانون النصاب المُعاد اشتقاقه",
          "The rendered zakat does not tie the re-derived nisab law",
        ),
  };
}

function zakatRateVerificationLawResult(
  echoes: readonly string[],
): AssertionResult {
  const offenders = echoes
    .filter((echo) => !echo.includes(RATE_VERIFICATION_LABEL))
    .map((echo, index) => `echo:${index}:${echo}`);
  const ok = offenders.length === 0;
  return {
    id: "zakat-rate-verification-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          "صدى نسبة أو نصاب بلا وسم التحقق — قانون D-09",
          "A rate or nisab echo without the verification label — the D-09 law",
        ),
  };
}

/** The rate echo the rendered output carries: the caller's own input
 * VERBATIM with the D-09 label — never presented as confirmed. */
function rateEcho(ratePct: string): string {
  return `${ratePct}% ${RATE_VERIFICATION_LABEL}`;
}

/** The nisab echo the rendered output carries: the caller's own
 * threshold VERBATIM with the D-09 label. */
function nisabEcho(nisab: string): string {
  return `${nisab} ${RATE_VERIFICATION_LABEL}`;
}

export const localizationYemenZakatAlMalContract = defineReport({
  id: "localization.yemen-zakat-al-mal",
  version: 1,
  title: bilingual("ورقة زكاة المال اليمنية", "Yemen Zakat al-Mal Worksheet"),
  category: "tax",
  description: bilingual(
    "ورقة عمل زكاة المال للحزمة اليمنية: أرصدة المستأجر نفسه حتى تاريخه (طيّة لكل حساب أصول/التزامات داخل الاستعلام على القيود المرحّلة)، ووعاء الزكاة = الأصول − الالتزامات، والزكاة تُحسب بالنسبة والنصاب الذين يدخلهما المستدعي — كل مُدخل إلزامي بلا أي قيمة افتراضية، وكل نسبة ونصاب وكل رقم زكاة في العرض يحمل وسم REQUIRES_VERIFICATION حتى يُثبَت من المصادر الرسمية، والوعاء دون النصاب يعرض 0.0000 الصادقة",
    "The Yemen market pack's Zakat al-Mal worksheet: the tenant's OWN balance fold through the as-of date (one row per ASSET/LIABILITY account computed inside the SQL over POSTED entries), the zakat base = the assets Σ − the liabilities Σ, and the zakat due computed at the CALLER-SUPPLIED rate against the CALLER-SUPPLIED nisab — every input REQUIRED with no default, every rate/threshold echo and every computed figure carrying the REQUIRES_VERIFICATION label until confirmed against official sources, and a base below the nisab rendering the honest 0.0000",
  ),
  parameters: z.object({
    asOf: ISO_DATE,
    zakatRatePct: z
      .string()
      .regex(
        RATE_PCT_PATTERN,
        "the caller-confirmed zakat rate as a decimal-string percentage — REQUIRED, no default, echoed REQUIRES_VERIFICATION (D-09)",
      ),
    nisabAmount: z
      .string()
      .regex(
        AMOUNT_PATTERN,
        "the caller-confirmed nisab threshold in the tenant's base currency — REQUIRED, no default, echoed REQUIRES_VERIFICATION (D-09)",
      ),
    locale: LOCALE,
  }),
  requiredPermission: "localization.country-packs.manage",
  dataSources: [
    source(
      "accounting",
      "YemenWorksheetQueriesService.zakatAlMalWorksheet (the tenant's own balance fold through the as-of date per ASSET/LIABILITY account inside the SQL — the DATA-SLOT law; zero parallel computation)",
      ["journal_lines", "journal_entries", "accounts"],
      "دفتر المستأجر المرحّل — قراءة الأرصدة حتى التاريخ داخل الاستعلام",
      "The tenant's posted book — the as-of balance folds computed inside the query",
    ),
    source(
      "tenancy",
      "YemenWorksheetQueriesService.jurisdictionProvenance (the tenant's own registered country + base currency — the honest provenance label, never an authority rate)",
      ["tenants"],
      "سجل المستأجر — الدولة والعملة الأساس للتوثيق الصادق",
      "The tenant's own register — the country and base currency for the honest provenance",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "required" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["side"],
    measures: [{ id: "balance", kind: "balance", source: "journal_lines base_amount folds through the as-of date" }],
    sorting: [{ by: "accountCode", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "as-of",
    cacheTtlSeconds: 0,
    invalidationEvents: ["journal.posted", "journal.reversed"],
  },
  assertions: [ZAKAT_BALANCE_LAW, ZAKAT_NISAB_LAW, ZAKAT_RATE_VERIFICATION_LAW],
  run: async (_ctx, params) => {
    const { yemenWorksheetQueries } = reportingServices();
    const rows = await yemenWorksheetQueries.zakatAlMalWorksheet(params.asOf!);
    const provenance = await yemenWorksheetQueries.jurisdictionProvenance();

    const rate = params.zakatRatePct!;
    const nisab = params.nisabAmount!;

    // The Decimal folds — JS floats never touch a money fold.
    const assetsTotal = rows
      .filter((row) => row.side === "ASSET")
      .reduce((sum, row) => sum.plus(new Decimal(row.balance)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const liabilitiesTotal = rows
      .filter((row) => row.side === "LIABILITY")
      .reduce((sum, row) => sum.plus(new Decimal(row.balance)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const zakatBase = assetsTotal.minus(liabilitiesTotal).toDecimalPlaces(4);

    // THE NISAB COMPARISON (the caller-supplied threshold — the base
    // fold never fabricates a minimum): below the nisab the honest
    // 0.0000, never a blank and never a pro-rated figure.
    const belowNisab = zakatBase.lessThan(new Decimal(nisab));
    const zakatDue = belowNisab
      ? new Decimal(0).toFixed(4)
      : zakatBase
          .mul(new Decimal(rate))
          .div(100)
          .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
          .toFixed(4);

    const rateEchoValue = rateEcho(rate);
    const nisabEchoValue = nisabEcho(nisab);

    return {
      columns: [
        col("accountCode", "رمز الحساب", "Account code"),
        col("accountName", "الحساب", "Account"),
        col("side", "الوجه", "Side", "status"),
        moneyCol("balance", "الرصيد حتى التاريخ", "Balance through the as-of date"),
      ],
      groups: [
        { key: "asset", label: bilingual("أصول الوعاء", "The base's asset side") },
        { key: "liability", label: bilingual("التزامات الخصم", "The deductible liabilities side") },
      ],
      rows: rows.map((row) => ({
        key: row.accountId,
        groupKey: row.side === "ASSET" ? "asset" : "liability",
        values: {
          accountCode: row.accountCode,
          accountName:
            params.locale === "en"
              ? row.accountName
              : (row.accountNameAr ?? row.accountName),
          side: row.side,
          balance: row.balance,
        },
      })),
      totals: [
        {
          id: "zakatable-assets",
          label: bilingual("مجموع الأصول", "Assets total"),
          amount: assetsTotal.toFixed(4),
          kind: "sum",
        },
        {
          id: "deductible-liabilities",
          label: bilingual("مجموع الالتزامات الخصم", "Deductible liabilities total"),
          amount: liabilitiesTotal.toFixed(4),
          kind: "sum",
        },
        {
          id: "zakat-base",
          label: bilingual(
            "وعاء الزكاة (الأصول − الالتزامات)",
            "Zakat base (assets − liabilities)",
          ),
          amount: zakatBase.toFixed(4),
          kind: "sum",
        },
        {
          id: "nisab-echo",
          label: bilingual(
            "النصاب المُدخل — REQUIRES_VERIFICATION",
            "Supplied nisab — REQUIRES_VERIFICATION",
          ),
          amount: nisabEchoValue,
          kind: "check",
        },
        {
          id: "zakat-rate-echo",
          label: bilingual(
            "نسبة الزكاة المُدخلة — REQUIRES_VERIFICATION",
            "Supplied zakat rate — REQUIRES_VERIFICATION",
          ),
          amount: rateEchoValue,
          kind: "check",
        },
        {
          id: "zakat-due",
          label: bilingual(
            "الزكاة المستحقة (النسبة والنصاب مُدخلان — REQUIRES_VERIFICATION)",
            "Zakat due (supplied rate + nisab — REQUIRES_VERIFICATION)",
          ),
          amount: zakatDue,
          kind: "sum",
        },
      ],
      assertionResults: [
        zakatBalanceLawResult(rows),
        zakatNisabLawResult(zakatBase.toFixed(4), nisab, rate, zakatDue),
        zakatRateVerificationLawResult([rateEchoValue, nisabEchoValue]),
      ],
      notes: [
        bilingual(
          "قانون D-09: منصّة المحاسبة تحمل شكل الحساب فقط — النسبة والنصاب مدخلان من المستدعي وموسومان REQUIRES_VERIFICATION حتى يُثبتا من المصادر الرسمية؛ لا قيمة افتراضية ولا رقم مُختلق في أي مكان، والرقم المعروض ليس إقراراً ضريبياً ولا فتوى",
          "The D-09 law: the platform ships the computation shape only — the rate and the nisab are caller-supplied and labeled REQUIRES_VERIFICATION until confirmed against the official sources; no default and no fabricated figure anywhere, and the rendered figure is never a tax filing and never a religious ruling",
        ),
        bilingual(
          "الحد الشرعي: المنصة تحمل هياكل محاسبية لا أحكاماً دينية — تحديد الأصول الزكوية وطريقة الحول والخصومات قرار مجلس الشريعة لدى المالك يؤكّده من مصادره الرسمية؛ هذه الورقة تحسب على دفتر المستأجر نفسه",
          "The Sharia boundary: the platform ships accounting structures, not religious rulings — the zakatable-asset determination, the hawl convention, and the deductions are the owner's own Sharia-board ruling to confirm against official sources; this worksheet computes over the tenant's own book",
        ),
        bilingual(
          `الوعاء دون النصاب يعرض 0.0000 الصادقة — لا حد أدنى مُختلق ولا رقم نسبي؛ والتوثيق الصادق: المستأجر المسجّل ${provenance.countryCode ?? "—"} والعملة الأساس ${provenance.baseCurrency} من سجل المستأجر نفسه`,
          `A base below the supplied nisab renders the honest 0.0000 — never a fabricated minimum, never a pro-rated figure; the honest provenance: the tenant's own registered jurisdiction ${provenance.countryCode ?? "—"} with base currency ${provenance.baseCurrency}, read from the tenant's own register`,
        ),
      ],
    };
  },
});
