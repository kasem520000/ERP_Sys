import { z } from "zod";

import { LOCALE, assertDecl, bilingual, col, defineReport, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-060 (W-179 — T-06 · REPORT_CATALOG §3 addition): the
 * `sales.rebate-accruals` contract — the volume-rebate accrual register
 * per agreement × period (the append-only version the close read, the
 * partner, the qualifying amount, the tier rate in force, the accrual,
 * the settlement links) with **the G-75 tie as its block-on-fail
 * assertion**: Σ the OPEN (ACCRUED) rows' amounts equals the
 * REBATE_ACCRUAL purpose-mapped GL balance EXACTLY — the golden the
 * period close posts (JOURNAL_RULES G-75) verified at every read; a
 * drifted register blocks its own export (the REPORT_RECONCILIATION
 * law).
 */

const YEAR = z.coerce.number().int().min(2000).max(2100);

export const salesRebateAccrualsContract = defineReport({
  id: "sales.rebate-accruals",
  version: 1,
  title: bilingual("سجل استحقاقات خصومات الحجم", "Rebate Accruals Register"),
  category: "sales",
  description: bilingual(
    "استحقاقات خصومات الحجم لكل اتفاقية وفترة: حجم التأهيل والشريحة السارية والمستحق وروابط التسوية — الإجمالي المفتوح يطابق رصيد مخصص الخصم في دفتر الأستاذ (G-75)",
    "The volume-rebate accrual register per agreement × period: the qualifying volume, the tier rate in force, the accrual, and the settlement links — the open total tied to the rebate-liability GL balance (G-75)",
  ),
  parameters: z.object({
    /** The close-period window (the register's own axis — year columns). */
    yearFrom: YEAR,
    yearTo: YEAR,
    agreementNo: z.string().regex(/^[\w/-]{1,64}$/).nullish(),
    locale: LOCALE,
  }),
  requiredPermission: "sales.rebates",
  dataSources: [
    source(
      "sales",
      "rebateQueries.accrualRegister",
      ["rebate_agreements", "rebate_accruals", "partners"],
      "سجل الاستحقاقات مع اتفاقيات الخصم والشركاء",
      "The accrual register joined with the append-only agreement versions and the partners",
    ),
    source(
      "accounting",
      "journal (the G-75 liability tie)",
      ["journal_entries", "journal_lines", "account_purposes"],
      "قيود مخصص الخصم للمطابقة",
      "The rebate-liability journals for the G-75 tie-out",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "both",
  aggregation: {
    groupBy: ["agreementNo"],
    measures: [{ id: "accrualAmount", kind: "sum" }],
    sorting: [{ by: "periodYear", dir: "asc" }, { by: "periodMonth", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 60,
    invalidationEvents: ["journal.posted"],
  },
  assertions: [
    assertDecl(
      "rebate-accruals-g75-tie",
      "Σ the OPEN (ACCRUED) rows' accrual amounts equals the REBATE_ACCRUAL purpose-mapped GL balance EXACTLY (golden G-75 — the liability matches the register at each period close)",
      "مجموع بنود الاستحقاق المفتوحة يساوي رصيد مخصص خصومات الحجم في دفتر الأستاذ تمامًا (القاعدة الذهبية G-75)",
      "The open accrual total does not tie to the rebate-liability GL balance — the register drifted from its journals",
      "G-75",
    ),
  ],
  run: async (_ctx, params) => {
    const { rebateQueries } = reportingServices();
    // The zod schema above already validated the shapes before run() sees
    // them (the ReportParams index-signature class — the kit's own law).
    const yearFrom = params.yearFrom as number;
    const yearTo = params.yearTo as number;
    const agreementNo = (params.agreementNo as string | null | undefined) ?? undefined;
    const rows = await rebateQueries.accrualRegister({
      yearFrom,
      yearTo,
      agreementNo,
    });
    const tie = await rebateQueries.g75Tie({
      yearFrom,
      yearTo,
    });
    const tied = tie.openTotal === tie.liabilityBalance;
    return {
      columns: [
        col("agreementNo", "الاتفاقية", "Agreement"),
        col("rowVersion", "الإصدار", "Version"),
        col("partner", "الشريك", "Partner"),
        col("periodYear", "السنة", "Year", "date"),
        col("periodMonth", "الشهر", "Month", "date"),
        moneyCol("qualifyingAmount", "حجم التأهيل", "Qualifying amount"),
        col("tierRate", "الشريحة %", "Tier rate %", "text", true),
        moneyCol("accrualAmount", "المستحق", "Accrual"),
        col("status", "الحالة", "Status"),
        col("settledCreditNoteId", "إشعار التسوية", "Settlement note"),
        col("settledAt", "تاريخ التسوية", "Settled at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.accrualId,
        group: row.agreementNo,
        values: {
          agreementNo: row.agreementNo,
          rowVersion: row.rowVersion,
          partner: row.partner,
          periodYear: row.periodYear,
          periodMonth: row.periodMonth,
          qualifyingAmount: row.qualifyingAmount,
          tierRate: row.tierRate,
          accrualAmount: row.accrualAmount,
          status: row.status,
          settledCreditNoteId: row.settledCreditNoteId ?? "—",
          settledAt: row.settledAt ?? "—",
        },
      })),
      totals: [
        {
          id: "rebate-open-total",
          label: bilingual("المفتوح", "Open total"),
          amount: tie.openTotal,
          kind: "sum",
        },
        {
          id: "rebate-settled-total",
          label: bilingual("المُسوّى", "Settled total"),
          amount: tie.settledTotal,
          kind: "sum",
        },
        {
          id: "rebate-g75-balance",
          label: bilingual("رصيد مخصص الخصم (GL)", "Rebate liability (GL)"),
          amount: tie.liabilityBalance,
          kind: "check",
        },
      ],
      assertionResults: [
        {
          id: "rebate-accruals-g75-tie",
          status: tied ? ("PASS" as const) : ("FAIL" as const),
          detail: bilingual(
            tied
              ? `المفتوح ${tie.openTotal} = رصيد دفتر الأستاذ ${tie.liabilityBalance}`
              : `المفتوح ${tie.openTotal} ≠ رصيد دفتر الأستاذ ${tie.liabilityBalance}`,
            tied
              ? `open ${tie.openTotal} = GL balance ${tie.liabilityBalance}`
              : `open ${tie.openTotal} ≠ GL balance ${tie.liabilityBalance}`,
          ),
        },
      ],
    };
  },
});
