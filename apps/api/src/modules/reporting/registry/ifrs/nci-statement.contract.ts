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

/**
 * PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20) ·
 * `ifrs.nci.statement` — the IFRS 10 non-controlling-interests
 * statement: the W-310 register's own walk (the ownership register's
 * own rows at the created_at axis — the 034 machinery's own
 * membership with the formalized NCI complement [DR-006: the single
 * ownership source], the honest NULLs rendering where the
 * formalization act has not run, never a fabricated split) BESIDE the
 * partial-goodwill consistency board (the W-304 pure fold's
 * recomputed goodwill reconciled against the 066 register's own gross
 * + the acquiree's formalized ownership — the read-only probe's own
 * verdicts, listed never fabricated) + the optional consolidated split
 * (the 034 machinery's own latest COMPLETED snapshot — the profit and
 * equity ownership split with the INV-026 extension's own
 * reconciliation, rendered when the caller anchors the group + the
 * fiscal period; the ADDITIVE presentation read, never a second
 * consolidation engine).
 *
 * THE COMPLEMENT LAW (the register's own formalization floor): every
 * rendered FORMALIZED ownership row's ownership percentage + NCI
 * percentage == 100 at 4dp (the DR-006 complement law re-proven over
 * the read; an unformalized row renders its honest NULL — never a
 * fabricated complement).
 *
 * THE VERDICT VOCABULARY (the probe's own closed ladders): the
 * goodwill verdict sits in the closed set
 * (CONSISTENT/INCONSISTENT/NO_GOODWILL_RECORD) + the ownership verdict
 * in the closed set (CONSISTENT/NOT_FORMALIZED/INCONSISTENT) — the
 * honest INCONSISTENT state renders (the write-side gate owns the
 * refusal; the disclosure lists the verdicts).
 *
 * THE SPLIT-TIE LAW (the INV-026 extension): when the split block
 * renders, its reconciliation statuses are PASS — the split never
 * drifts from the machinery's own consolidated fold (a FAIL is the
 * honest block, never a silent drift).
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

const NCI_OWNERSHIP_COMPLEMENT_LAW = assertDecl(
  "ifrs.nci-ownership-complement-law",
  "Every rendered FORMALIZED ownership row's ownership percentage plus its NCI percentage equals 100 at 4dp — the DR-006 complement law re-proven over the read (an unformalized row renders its honest NULL, never a fabricated complement)",
  "نسبة الملكية زائد حصة غير المسيطرين لا تساوي 100 — التصدير محجوب",
  "The ownership percentage plus the NCI percentage does not equal 100 — export blocked",
);

function nciOwnershipComplementResult(
  rows: readonly {
    readonly memberName: string | null;
    readonly ownershipPercent: string;
    readonly nciPercentage: string | null;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (row.nciPercentage === null) continue; // the honest NULL renders
    const left = new Decimal(row.ownershipPercent)
      .plus(new Decimal(row.nciPercentage))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    if (left !== "100.0000") {
      offenders.push(`${row.memberName ?? "-"}:${left}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.nci-ownership-complement-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `أسهم تخالف قانون التكامل: ${offenders.join("، ")}`,
          `Members violating the complement law: ${offenders.join(", ")}`,
        ),
  };
}

const NCI_VERDICT_VOCABULARY = assertDecl(
  "ifrs.nci-verdict-vocabulary",
  "Every rendered consistency verdict sits in the probe's own closed ladders (goodwill: CONSISTENT/INCONSISTENT/NO_GOODWILL_RECORD; ownership: CONSISTENT/NOT_FORMALIZED/INCONSISTENT) — the honest INCONSISTENT state renders (the write-side gate owns the refusal; the disclosure lists the verdicts)",
  "حكم اتساق خارج المفردات المغلقة — التصدير محجوب",
  "A consistency verdict outside the closed vocabulary — export blocked",
);

function nciVerdictVocabularyResult(
  rows: readonly {
    readonly goodwillVerdict: string;
    readonly ownershipVerdict: string;
  }[],
): AssertionResult {
  const GOODWILL_VERDICTS: readonly string[] = [
    "CONSISTENT",
    "INCONSISTENT",
    "NO_GOODWILL_RECORD",
  ];
  const OWNERSHIP_VERDICTS: readonly string[] = [
    "CONSISTENT",
    "NOT_FORMALIZED",
    "INCONSISTENT",
  ];
  const offenders: string[] = [];
  for (const row of rows) {
    if (
      !GOODWILL_VERDICTS.includes(row.goodwillVerdict) ||
      !OWNERSHIP_VERDICTS.includes(row.ownershipVerdict)
    ) {
      offenders.push(`${row.goodwillVerdict}/${row.ownershipVerdict}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.nci-verdict-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `أحكام تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Verdicts violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const NCI_SPLIT_INV026_TIE = assertDecl(
  "ifrs.nci-split-inv026-tie",
  "When the consolidated split renders, its INV-026 reconciliation statuses are PASS on both planes (profit + equity) — the ownership split never drifts from the machinery's own consolidated fold (a FAIL is the honest block, never a silent drift)",
  "تقسيم الأرباح والحقوق لا يطابق طية التوحيد (INV-026) — التصدير محجوب",
  "The profit/equity split does not tie to the consolidated fold (INV-026) — export blocked",
);

function nciSplitInv026Result(split: {
  reconciliation: { profitStatus: string; equityStatus: string };
} | null): AssertionResult {
  if (split === null) {
    // The honest absent arm (the caller anchored no group + period) —
    // the split renders nowhere, the tie is vacuously green.
    return {
      id: "ifrs.nci-split-inv026-tie",
      status: "PASS",
    };
  }
  const ok = split.reconciliation.profitStatus === "PASS" && split.reconciliation.equityStatus === "PASS";
  return {
    id: "ifrs.nci-split-inv026-tie",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `تقسيم لا يطابق طية التوحيد: الأرباح ${split.reconciliation.profitStatus} والحقوق ${split.reconciliation.equityStatus}`,
          `A split drifting from the consolidated fold: profit ${split.reconciliation.profitStatus}, equity ${split.reconciliation.equityStatus}`,
        ),
  };
}

export const ifrsNciStatementContract = defineReport({
  id: "ifrs.nci.statement",
  version: 1,
  title: bilingual(
    "قائمة حصص غير المسيطرين (IFRS 10)",
    "Non-Controlling Interests Statement (IFRS 10)",
  ),
  category: "ifrs",
  plane: "tenant",
  description: bilingual(
    "قائمة حصص غير المسيطرين لمعيار IFRS 10 خلال الفترة: مسير سجل الملكية نفسه (كل عضو في المجموعة بنسبة ملكيته من آلية 034 وحصة غير المسيطرين المُثبتة — العمود الفارغ الصادق قبل فعل الإثبات، لا تجزئة مؤلفة — مع مرجع الدليل وتاريخ الإثبات) إلى جانب لوحة اتساق الشهرة الجزئية (الشهرة المعاد حسابها من طية W-304 النقية مقابل إجمالي سجل 066 نفسه وحكم الملكية المثبتة) وقسم التوزيع الموحد الاختياري عند تحديد المجموعة والفترة (حصة الأصل من الأرباح والحقوق وحصة غير المسيطرين منها على لقطة آخر تشغيلة مكتملة مع تسوية INV-026)",
    "The IFRS 10 non-controlling-interests statement over the period: the ownership register's own walk (every group member with its ownership percentage from the 034 machinery + its formalized NCI share — the honest NULL before the formalization act, never a fabricated split — with the evidence citation + the formalized-at stamp) BESIDE the partial-goodwill consistency board (the goodwill recomputed from the W-304 pure fold against the 066 register's own gross + the formalized-ownership verdict) + the optional consolidated split when the group and the fiscal period are anchored (the parent's and the NCI's share of profit and equity over the latest COMPLETED run's snapshot with the INV-026 reconciliation)",
  ),
  parameters: z
    .object({
      dateFrom: ISO_DATE,
      dateTo: ISO_DATE,
      groupId: z.string().uuid().optional(),
      fiscalPeriodId: z.string().uuid().optional(),
      locale: LOCALE,
    })
    .refine((params) => params.dateTo >= params.dateFrom, {
      message: "dateTo must be on or after dateFrom (the inclusive period law)",
    }),
  requiredPermission: "ifrs.disclosures.read",
  dataSources: [
    source(
      "ifrs_nci",
      "IfrsOwnershipDisclosureQueriesService.nciStatement (the W-310 register's own walk: NciService.ownershipBoard's own rows at the created_at axis + NciService.goodwillConsistencyBoard's own read-only probe + the optional NciService.consolidatedSplit presentation fold over the 034 machinery's own latest COMPLETED snapshot — the DATA-SLOT law, zero parallel computation)",
      ["group_entities", "consolidation_runs", "business_combinations", "goodwill_records"],
      "سجل ملكية أعضاء المجموعة مع لوحة اتساق الشهرة وتوزيع الأرباح والحقوق",
      "The group-entities ownership register with the goodwill consistency board and the profit/equity split",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["groupName"],
    measures: [{ id: "ownershipPercent", kind: "balance", source: "group_entities" }],
    sorting: [{ by: "groupName", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [NCI_OWNERSHIP_COMPLEMENT_LAW, NCI_VERDICT_VOCABULARY, NCI_SPLIT_INV026_TIE],
  run: async (_ctx, params) => {
    const { ifrsOwnershipDisclosureQueries } = reportingServices();
    // The optional split anchors — the caller's group + fiscal period
    // (typed at the params seam; absent = the honest split-absent arm).
    const groupId = typeof params.groupId === "string" ? params.groupId : undefined;
    const fiscalPeriodId =
      typeof params.fiscalPeriodId === "string" ? params.fiscalPeriodId : undefined;
    const read = await ifrsOwnershipDisclosureQueries.nciStatement({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
      ...(groupId === undefined ? {} : { groupId }),
      ...(fiscalPeriodId === undefined ? {} : { fiscalPeriodId }),
    });

    const groups = [
      ...new Set(read.ownership.map((row) => row.groupName)),
    ].map((name) => ({ key: `ownership:${name}`, label: bilingual(name, name) }));

    const formalizedCount = read.ownership.filter((row) => row.nciPercentage !== null).length;
    const consistentCount = read.consistency.filter(
      (row) => row.goodwillVerdict === "CONSISTENT" && row.ownershipVerdict === "CONSISTENT",
    ).length;

    /** The statement's own totals block — the counts always render;
     * the split's own four figures join when the caller anchors the
     * group + the fiscal period (the optional arm's own shape). */
    const totals: {
      id: string;
      label: { ar: string; en: string };
      amount: string;
      kind: "sum" | "check";
    }[] = [
      {
        id: "members-count",
        label: bilingual("عدد أعضاء المجموعة المعروضين", "Group members rendered"),
        amount: String(read.ownership.length),
        kind: "sum",
      },
      {
        id: "formalized-count",
        label: bilingual("الملكيات المثبتة", "Formalized ownerships"),
        amount: String(formalizedCount),
        kind: "sum",
      },
      {
        id: "consistency-count",
        label: bilingual("استحواذات الاتساق المعروضة", "Consistency probes rendered"),
        amount: String(read.consistency.length),
        kind: "sum",
      },
      {
        id: "consistent-count",
        label: bilingual("استحواذات متسقة في المستويين", "Consistent on both planes"),
        amount: String(consistentCount),
        kind: "sum",
      },
    ];
    if (read.split !== null) {
      totals.push(
        {
          id: "split-nci-profit",
          label: bilingual("حصة غير المسيطرين من الأرباح الموحدة", "The NCI share of consolidated profit"),
          amount: read.split.split.totals.nciShareOfProfit,
          kind: "sum",
        },
        {
          id: "split-nci-equity",
          label: bilingual("حصة غير المسيطرين من حقوق الملكية الموحدة", "The NCI share of consolidated equity"),
          amount: read.split.split.totals.nciShareOfEquity,
          kind: "sum",
        },
        {
          id: "split-parent-profit",
          label: bilingual("حصة الأصل من الأرباح الموحدة", "The parent share of consolidated profit"),
          amount: read.split.split.totals.parentShareOfProfit,
          kind: "sum",
        },
        {
          id: "split-parent-equity",
          label: bilingual("حصة الأصل من حقوق الملكية الموحدة", "The parent share of consolidated equity"),
          amount: read.split.split.totals.parentShareOfEquity,
          kind: "sum",
        },
      );
    }

    return {
      columns: [
        col("groupName", "المجموعة", "Group"),
        col("memberName", "العضو", "Member"),
        col("ownershipPercent", "نسبة الملكية", "Ownership %", "text", true),
        col("nciPercentage", "حصة غير المسيطرين", "NCI %", "text", true),
        col("ownershipEvidence", "دليل الملكية", "Ownership evidence"),
        col("ownershipFormalizedAt", "تاريخ الإثبات", "Formalized at", "date"),
        col("includeFrom", "مدرج من", "Included from", "date"),
        col("status", "الحالة", "Status"),
        col("verdictPlane", "المستوى", "Plane"),
        col("armCode", "رمز الاستحواذ", "Combination code"),
        col("arm", "ذراع الشهرة", "Goodwill arm"),
        col("acquisitionDate", "تاريخ الاستحواذ", "Acquisition date", "date"),
        moneyCol("computedGoodwill", "الشهرة المعاد حسابها", "Recomputed goodwill"),
        moneyCol("registerGoodwill", "شهرة سجل 066", "Register goodwill"),
        col("goodwillVerdict", "حكم الشهرة", "Goodwill verdict"),
        col("ownershipVerdict", "حكم الملكية", "Ownership verdict"),
      ],
      groups: [
        ...groups,
        {
          key: "consistency",
          label: bilingual(
            "لوحة اتساق الشهرة الجزئية (المسبار للقراءة فقط)",
            "The partial-goodwill consistency board (the read-only probe)",
          ),
        },
      ],
      rows: [
        ...read.ownership.map((row) => ({
          key: row.id,
          groupKey: `ownership:${row.groupName}`,
          values: {
            groupName: row.groupName,
            memberName: row.memberName,
            ownershipPercent: row.ownershipPercent,
            nciPercentage: row.nciPercentage,
            ownershipEvidence: row.ownershipEvidence,
            ownershipFormalizedAt: row.ownershipFormalizedAt,
            includeFrom: row.includeFrom,
            status: row.status,
            verdictPlane: "ownership_register",
            armCode: null,
            arm: null,
            acquisitionDate: null,
            computedGoodwill: null,
            registerGoodwill: null,
            goodwillVerdict: null,
            ownershipVerdict: null,
          },
        })),
        ...read.consistency.map((row) => ({
          key: `consistency:${row.combinationId}`,
          groupKey: "consistency",
          values: {
            groupName: null,
            memberName: null,
            ownershipPercent: row.acquiree.ownershipPercent,
            nciPercentage: row.acquiree.nciPercentage,
            ownershipEvidence: null,
            ownershipFormalizedAt: null,
            includeFrom: null,
            status: null,
            verdictPlane: "goodwill_consistency",
            armCode: row.code,
            arm: row.arm,
            acquisitionDate: row.acquisitionDate,
            computedGoodwill: row.computedGoodwill,
            registerGoodwill: row.registerGoodwill,
            goodwillVerdict: row.goodwillVerdict,
            ownershipVerdict: row.ownershipVerdict,
          },
        })),
      ],
      totals,
      assertionResults: [
        nciOwnershipComplementResult(read.ownership),
        nciVerdictVocabularyResult(read.consistency),
        nciSplitInv026Result(read.split === null ? null : read.split.split),
      ],
      notes: [
        bilingual(
          "القيمة الفارغة لحصة غير المسيطرين هي الحالة الصادقة قبل فعل الإثبات — لا تجزئة مؤلفة أبداً؛ والإثبات يكتب الأعمدة الثلاثة فحسب (النسبة والدليل والتاريخ) ونسبة الملكية مصدرها آلية 034 وحدها (قانون DR-006)",
          "The NULL NCI share is the honest state before the formalization act — never a fabricated split; the act writes EXACTLY the three columns (the share, the evidence, the date) and the ownership percentage's single source is the 034 machinery (the DR-006 law)",
        ),
        bilingual(
          "قسم التوزيع الموحد يُعرض عند تحديد المجموعة والفترة المحاسبية معاً — لقطة آخر تشغيلة مكتملة من آلية 034 نفسها (قراءة العرض الإضافية، لا محرك توحيد ثانٍ)؛ وحكم INCONSISTENT الصادق يُعرض في لوحة الاتساق لأن بوابة الكتابة تملك الرفض (المسبار يسرد الأحكام)",
          "The consolidated split renders when BOTH the group and the fiscal period are anchored — the latest COMPLETED run's own snapshot from the 034 machinery (the ADDITIVE presentation read, never a second consolidation engine); the honest INCONSISTENT verdict renders on the consistency board because the write-side gate owns the refusal (the probe lists the verdicts)",
        ),
      ],
    };
  },
});
