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
  qtyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20) ·
 * `ifrs.combination-note` — the IFRS 3 business-combination note: the
 * W-303/W-304/W-305 registers' own walk (the header register's own
 * rows at the acquisition-date axis — every combination's code, the
 * parties' briefs joined from the 034 machinery's own register, the
 * consideration breakdown [cash · equity · other · the contingent
 * fair value] + the consideration total) with each combination's own
 * PPA fold (the W-304 posting engine's own feed VERBATIM — the
 * net-identifiable-assets SUMs over the LIVE ORIGINAL lines, the
 * reversal correction model's own fold) + the contingent
 * consideration's current carrying (the acquisition-date fair value
 * + Σ the posted remeasurement movements — the IFRS 3.32 class
 * riding) + the D-07 goodwill landing (the 066 register's own gross;
   * null = the bargain-purchase arm, which never creates one) + the
 * acquisition-time consolidation entry's own journal entry no.
 *
 * THE PPA FOLD LAW (the W-304 engine's own algebra): the rendered
 * net identifiable assets == assets FV − liabilities FV at 4dp — the
 * SQL fold's own algebra re-proven over the rendered rows at render
 * time (never a mutated column, never a second fold).
 *
 * THE VOCABULARY LAW (0260 §1's own CHECKs): every rendered
 * combination's status sits in the closed ladder
 * (DRAFT/APPROVED/COMPLETED/RETIRED); every contingent class in the
 * closed set (EQUITY/LIABILITY); every goodwill method in the closed
 * set (PARTIAL/FULL) — the register's own CHECK domains re-proven
 * over the read.
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

const COMBINATION_STATUSES: readonly string[] = ["DRAFT", "APPROVED", "COMPLETED", "RETIRED"];
const CONTINGENT_CLASSES: readonly string[] = ["EQUITY", "LIABILITY"];
const GOODWILL_METHODS: readonly string[] = ["PARTIAL", "FULL"];

const COMBINATION_VOCABULARY = assertDecl(
  "ifrs.combination-vocabulary",
  "Every rendered combination obeys the 0260 closed ladders (status DRAFT/APPROVED/COMPLETED/RETIRED; the contingent class EQUITY/LIABILITY; the goodwill method PARTIAL/FULL) — the register's own CHECK domains re-proven over the read",
  "استحواذ خارج المفردات المغلقة للحالة أو صنف البديل المحتمل أو طريقة الشهرة (0260) — التصدير محجوب",
  "A combination outside the 0260 closed status/contingent-class/goodwill-method vocabulary — export blocked",
);

function combinationVocabularyResult(
  rows: readonly {
    readonly status: string;
    readonly contingentClass: string | null;
    readonly goodwillMethod: string | null;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const classOk =
      row.contingentClass === null || CONTINGENT_CLASSES.includes(row.contingentClass);
    const methodOk =
      row.goodwillMethod === null || GOODWILL_METHODS.includes(row.goodwillMethod);
    if (!COMBINATION_STATUSES.includes(row.status) || !classOk || !methodOk) {
      offenders.push(
        `${row.status}/${row.contingentClass ?? "-"}/${row.goodwillMethod ?? "-"}`,
      );
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.combination-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `استحواذات تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Combinations violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const PPA_FOLD_LAW = assertDecl(
  "ifrs.ppa-fold-law",
  "Every rendered combination's net identifiable assets equal its assets FV minus its liabilities FV at 4dp — the W-304 SQL fold's own algebra re-proven over the rendered rows (never a mutated column, never a second fold)",
  "طية الأصول الصافية القابلة للتحديد لا تطابق جبر الطية (الأصول ناقص الخصوم) — التصدير محجوب",
  "The net-identifiable-assets figure does not equal assets FV minus liabilities FV — export blocked",
);

function ppaFoldLawResult(
  rows: readonly {
    readonly code: string;
    readonly assetsFv: string;
    readonly liabilitiesFv: string;
    readonly netIdentifiableAssets: string;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const left = new Decimal(row.netIdentifiableAssets)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const right = new Decimal(row.assetsFv)
      .minus(new Decimal(row.liabilitiesFv))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    if (left !== right) {
      offenders.push(`${row.code}:${left}!=${right}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.ppa-fold-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `طيات لا تطابق الجبر: ${offenders.join("، ")}`,
          `Folds violating the algebra: ${offenders.join(", ")}`,
        ),
  };
}

export const ifrsCombinationNoteContract = defineReport({
  id: "ifrs.combination-note",
  version: 1,
  title: bilingual("قيد الاستحواذ (IFRS 3)", "Business-Combination Note (IFRS 3)"),
  category: "ifrs",
  plane: "tenant",
  description: bilingual(
    "قيد استحواذات الأعمال لمعيار IFRS 3 خلال الفترة: مسير سجل الترويسة نفسه عند محور تاريخ الاستحواذ (كل استحواذ برمزه ونبذتي الطرفين من سجل المجموعات نفسه وتوزيع البدل نقدي وأسهم وغيره والبدل المحتمل بقيمته العادلة ومجموع البدل) مع طية التوزيع لكل استحواذ (مجموع الأصول بالقيمة العادلة ناقص الخصوم = الأصول القابلة للتحديد الصافية على نفس طية محرك الترحيل، مع عدّ الأسطر الحية ووضع التحقق) والقيمة الدفترية الحالية للبديل المحتمل بصنفه (القيمة العادلة + القياسات اللاحقة المرحلة — صنف الحصص لا يعاد قياسه أبداً) ووجهة الشهرة في سجل 066 (الإجمالي نفسه؛ خالٍ = معاملة الشراء المزايدة) ورقم قيد التوحيد عند الترحيل",
    "The IFRS 3 business-combination note over the period: the header register's own walk at the acquisition-date axis (every combination with its code, both parties' briefs from the groups register's own rows, the consideration breakdown [cash · equity · other · the contingent fair value] + the total) with each combination's own allocation fold (assets FV − liabilities = net identifiable assets, the posting engine's own fold, with the live-line count + the verification posture), the contingent consideration's current carrying with its instrument class (the fair value + the posted remeasurements — the equity class NEVER remeasured), the goodwill landing in the 066 register (the register's own gross; null = the bargain-purchase arm), and the posted consolidation entry's own journal entry no",
  ),
  parameters: z
    .object({
      dateFrom: ISO_DATE,
      dateTo: ISO_DATE,
      locale: LOCALE,
    })
    .refine((params) => params.dateTo >= params.dateFrom, {
      message: "dateTo must be on or after dateFrom (the inclusive period law)",
    }),
  requiredPermission: "ifrs.disclosures.read",
  dataSources: [
    source(
      "ifrs_combinations",
      "IfrsOwnershipDisclosureQueriesService.combinationNote (the W-303/W-304/W-305 registers' own walk: business_combinations headers at the acquisition-date axis + CombinationService.worksheet's own PPA fold + ContingentConsiderationService.listContingentConsiderations + the 066 goodwill register's own gross + the consolidation entry's own journal entry no — the DATA-SLOT law, zero parallel computation)",
      [
        "business_combinations",
        "ppa_allocations",
        "goodwill_records",
        "journal_entries",
        "group_entities",
      ],
      "سجل استحواذات الأعمال مع طية التوزيع والبديل المحتمل ووجهة الشهرة",
      "The business-combination register with the PPA fold, the contingent consideration, and the goodwill landing",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["status"],
    measures: [{ id: "consideration", kind: "sum", source: "business_combinations" }],
    sorting: [{ by: "acquisitionDate", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [COMBINATION_VOCABULARY, PPA_FOLD_LAW],
  run: async (_ctx, params) => {
    const { ifrsOwnershipDisclosureQueries } = reportingServices();
    const read = await ifrsOwnershipDisclosureQueries.combinationNote({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });

    const considerationFold = read.combinations
      .reduce((sum, row) => sum.plus(new Decimal(row.considerationTotal)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const goodwillFold = read.combinations
      .filter((row) => row.goodwillRegisterGross !== null)
      .reduce(
        (sum, row) => sum.plus(new Decimal(row.goodwillRegisterGross!)),
        new Decimal(0),
      )
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);

    return {
      columns: [
        col("code", "رمز الاستحواذ", "Combination code"),
        col("acquisitionDate", "تاريخ الاستحواذ", "Acquisition date", "date"),
        col("status", "الحالة", "Status"),
        col("acquirerName", "المستحوذ", "Acquirer"),
        col("acquireeName", "المستحوذ عليه", "Acquiree"),
        col("currencyCode", "العملة", "Currency"),
        moneyCol("cashConsideration", "البدل النقدي", "Cash consideration"),
        moneyCol("equityConsideration", "بدل الأسهم", "Equity consideration"),
        moneyCol("otherConsideration", "بدل آخر", "Other consideration"),
        moneyCol("contingentConsiderationFv", "البديل المحتمل (القيمة العادلة)", "Contingent (FV)"),
        moneyCol("considerationTotal", "مجموع البدل", "Consideration total"),
        moneyCol("assetsFv", "أصول بالقيمة العادلة", "Assets at FV"),
        moneyCol("liabilitiesFv", "خصوم بالقيمة العادلة", "Liabilities at FV"),
        moneyCol("netIdentifiableAssets", "الأصول الصافية القابلة للتحديد", "Net identifiable assets"),
        qtyCol("liveLineCount", "أسطر التوزيع الحية", "Live allocation lines"),
        moneyCol("contingentCarrying", "القيمة الدفترية للبديل المحتمل", "Contingent carrying"),
        col("contingentClass", "صنف البديل المحتمل", "Contingent class"),
        qtyCol("contingentRemeasurementRuns", "قياسات البديل اللاحقة", "Contingent remeasurements"),
        moneyCol("goodwillRegisterGross", "الشهرة في سجل 066", "Goodwill (066 register)"),
        col("goodwillMethod", "طريقة الشهرة", "Goodwill method"),
        col("nciPercentageAtAcquisition", "حصة غير المسيطرين عند الاستحواذ", "NCI at acquisition"),
        col("consolidationEntryNo", "رقم قيد التوحيد", "Consolidation entry no"),
      ],
      groups: COMBINATION_STATUSES.map((status) => ({
        key: status,
        label: bilingual(status, status),
      })),
      rows: read.combinations.map((row) => ({
        key: row.id,
        groupKey: row.status,
        values: {
          code: row.code,
          acquisitionDate: row.acquisitionDate,
          status: row.status,
          acquirerName: row.acquirerName,
          acquireeName: row.acquireeName,
          currencyCode: row.currencyCode,
          cashConsideration: row.cashConsideration,
          equityConsideration: row.equityConsideration,
          otherConsideration: row.otherConsideration,
          contingentConsiderationFv: row.contingentConsiderationFv,
          considerationTotal: row.considerationTotal,
          assetsFv: row.assetsFv,
          liabilitiesFv: row.liabilitiesFv,
          netIdentifiableAssets: row.netIdentifiableAssets,
          liveLineCount: row.liveLineCount,
          contingentCarrying: row.contingentCarrying,
          contingentClass: row.contingentClass,
          contingentRemeasurementRuns: row.contingentRemeasurementRuns,
          goodwillRegisterGross: row.goodwillRegisterGross,
          goodwillMethod: row.goodwillMethod,
          nciPercentageAtAcquisition: row.nciPercentageAtAcquisition,
          consolidationEntryNo: row.consolidationEntryNo,
        },
      })),
      totals: [
        {
          id: "combinations-count",
          label: bilingual("عدد الاستحواذات المعروضة", "Combinations rendered"),
          amount: String(read.combinations.length),
          kind: "sum",
        },
        {
          id: "consideration-grand-total",
          label: bilingual("مجموع البدل الإجمالي", "Consideration grand total"),
          amount: considerationFold,
          kind: "sum",
        },
        {
          id: "goodwill-grand-total",
          label: bilingual("مجموع الشهرة المرحلة (سجل 066)", "Goodwill landed (066 register)"),
          amount: goodwillFold,
          kind: "sum",
        },
      ],
      assertionResults: [
        combinationVocabularyResult(read.combinations),
        ppaFoldLawResult(read.combinations),
      ],
      notes: [
        bilingual(
          "طية الأصول الصافية القابلة للتحديد هي طية محرك الترحيل نفسها (مجموع أسطر الأصل الأصلية الحية)؛ والشهرة المعروضة إجمالي سجل 066 نفسه عند وجهة الترحيل (خالٍ في معاملة الشراء المزايدة — لا شهرة تُنشأ أصلاً)؛ وصنف الحصص من البديل المحتمل لا يعاد قياسه أبداً (IFRS 3.32)",
          "The net-identifiable-assets fold is the posting engine's own fold (the SUMs over the live ORIGINAL lines); the rendered goodwill is the 066 register's own gross at its landing (absent on the bargain-purchase arm — no record is ever created); the equity-classified contingent consideration is NEVER remeasured (IFRS 3.32)",
        ),
        bilingual(
          "مسير السجل الخام يُعرض بحد ٥٠٠ صف (قانون السجل المحدود) — أسطر ما بعد التوزيع التي لم يغطها الاعتماد تُعلّم REQUIRES_VERIFICATION في حقل الحالة",
          "The raw register walk renders at the disclosed 500-row cap (the bounded register law) — allocation lines appended after the approval act render the REQUIRES_VERIFICATION posture in the status field",
        ),
      ],
    };
  },
});
