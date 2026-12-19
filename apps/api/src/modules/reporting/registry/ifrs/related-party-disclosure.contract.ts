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
 * PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) ·
 * `ifrs.related-party-disclosure` — the IAS 24 related-party
 * disclosure: the W-287 derivation's own per-counterparty shape (the
 * module's RelatedPartyService.disclosure read VERBATIM — the relation
 * graph + the 054 TP extract's per-partner-year transaction folds over
 * the partner-stamped CONTROL lines + the standing partner_balances
 * read model), rendered as the tenant's disclosure report — one row per
 * (counterparty, fiscal year) with the relation briefs, plus the
 * non-partner relations (employee/KMP + group-entity) on the
 * relationship graph's own disclosure plane (no transaction fold: the
 * TP extract's counterparty axis is the partner).
 *
 * THE SCOPING LAW (the derivation's own): a partner with stamped
 * lines but NO active relation appears NOWHERE; a partner with an
 * ACTIVE relation but no stamped lines renders with the honest empty
 * years fold — the RELATIONSHIP itself is disclosed. A DRAFT
 * relation's partner appears nowhere (unapproved facts are not facts).
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key, the
 * one-key ai.audit.view precedent).
 *
 * THE PERIOD LAW: dateFrom ≤ dateTo, inclusive on both edges (the
 * zod refine refuses an inverted window at the run seam — the typed
 * param refusal, never a silently empty board).
 */

/** The 0249 closed party-type vocabulary
 * (ck_related_party_relations_party_type_values). */
const RP_PARTY_TYPES: readonly string[] = ["PARTNER", "EMPLOYEE", "GROUP_ENTITY"];
/** The 0249 closed relation-type vocabulary
 * (ck_related_party_relations_related_type_values). */
const RP_RELATION_TYPES: readonly string[] = ["OWNERSHIP", "CONTROL", "KMP", "FAMILY"];

const RP_RELATION_VOCABULARY = assertDecl(
  "ifrs.rp-relation-vocabulary",
  "Every rendered relation's party type sits in the 0249 closed set (PARTNER/EMPLOYEE/GROUP_ENTITY) and its relation type in the closed set (OWNERSHIP/CONTROL/KMP/FAMILY) — the register's own CHECK domains re-proven over the read",
  "علاقة خارج المفردات المغلقة لأنواع الأطراف أو نوع العلاقة (0249) — التصدير محجوب",
  "A relation outside the 0249 closed party/relation-type vocabulary — export blocked",
);

function rpRelationVocabularyResult(
  counterparties: readonly {
    readonly relations: readonly { readonly partyType: string; readonly relatedType: string }[];
  }[],
  nonPartnerRelations: readonly { readonly partyType: string; readonly relatedType: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const counterparty of counterparties) {
    for (const relation of counterparty.relations) {
      if (!RP_PARTY_TYPES.includes(relation.partyType) || !RP_RELATION_TYPES.includes(relation.relatedType)) {
        offenders.push(`${relation.partyType}:${relation.relatedType}`);
      }
    }
  }
  for (const relation of nonPartnerRelations) {
    if (!RP_PARTY_TYPES.includes(relation.partyType) || !RP_RELATION_TYPES.includes(relation.relatedType)) {
      offenders.push(`${relation.partyType}:${relation.relatedType}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.rp-relation-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `علاقات تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Relations violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

export const ifrsRelatedPartyDisclosureContract = defineReport({
  id: "ifrs.related-party-disclosure",
  version: 1,
  title: bilingual("إفصاح الأطراف ذات العلاقة", "Related-Party Disclosure"),
  category: "ifrs",
  description: bilingual(
    "إفصاح معيار IAS 24 للأطراف ذات العلاقة خلال الفترة: لكل طرف مقابل ذي علاقة، بيانات العلاقة (النوع ونسبة الملكية والدليل) وإجماليات المعاملات لكل سنة مالية (طية مستخرج أسعار التحويل 054 نفسه على بنود التحكم المختومة بالطرف) والرصيد القائم من نموذج قراءة الشركاء — علاقات الموظفين وكيانات المجموعة على مستوى الإفصاح الخاص بالمخطط نفسه؛ الطرف ذو القيود بلا علاقة سارية لا يظهر إطلاقاً، والعلاقة غير المعتمدة ليست حقيقة",
    "The IAS 24 related-party disclosure over the period: per related counterparty, the relation briefs (the type + the ownership share + the cited evidence) and the per-fiscal-year transaction totals (the 054 TP extract's own fold over the partner-stamped CONTROL lines) + the standing balance from the partners read model — the employee/KMP + group-entity relations on the graph's own disclosure plane; a partner with stamped lines but no ACTIVE relation appears nowhere, and a DRAFT relation is not a fact",
  ),
  parameters: z
    .object({
      dateFrom: ISO_DATE,
      dateTo: ISO_DATE,
      book: z.enum(["IFRS", "ZAKAT"]).optional(),
      dimensionCode: z.string().optional(),
      valueId: z.string().optional(),
      locale: LOCALE,
    })
    .refine((params) => params.dateTo >= params.dateFrom, {
      message: "dateTo must be on or after dateFrom (the inclusive period law)",
    }),
  requiredPermission: "ifrs.disclosures.read",
  dataSources: [
    source(
      "ifrs_related_party",
      "RelatedPartyService.disclosure (the W-287 derivation — the IAS 24 per-counterparty shape: the typed relation graph + the 054 TP extract's per-partner-year folds over the partner-stamped CONTROL lines + the standing partner_balances read model; the module's own read, zero parallel computation)",
      ["related_party_relations", "journal_lines", "fiscal_years", "partner_balances"],
      "مخطط علاقات الأطراف ذات العلاقة وطيات مستخرج أسعار التحويل لكل طرف وسنة ورصيد الشريك القائم",
      "The related-party relation graph + the TP extract's per-counterparty-year folds + the standing partner balance",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["partnerId"],
    measures: [
      { id: "debitTotal", kind: "sum", source: "journal_lines" },
      { id: "creditTotal", kind: "sum", source: "journal_lines" },
    ],
    sorting: [{ by: "partnerCode", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [RP_RELATION_VOCABULARY],
  run: async (_ctx, params) => {
    const { ifrsDisclosureQueries } = reportingServices();
    const disclosure = await ifrsDisclosureQueries.relatedPartyDisclosure({
      fromDate: params.dateFrom!,
      toDate: params.dateTo!,
      ...(params.book === undefined ? {} : { book: params.book }),
      ...(params.dimensionCode === undefined ? {} : { dimensionCode: params.dimensionCode }),
      ...(params.valueId === undefined ? {} : { valueId: params.valueId }),
    });

    // The counterparty rows — one per (counterparty, fiscal year); a
    // counterparty with an ACTIVE relation but no stamped lines
    // renders ONE row with the honest null year (the relationship
    // itself is disclosed, never a fabricated year).
    interface CounterpartyRow {
      readonly key: string;
      readonly groupKey: string;
      readonly values: {
        readonly partnerCode: string | null;
        readonly partnerName: string | null;
        readonly relationTypes: string;
        readonly sharePct: string | null;
        readonly yearName: string | null;
        readonly lineCount: number | null;
        readonly debitTotal: string | null;
        readonly creditTotal: string | null;
        readonly balance: string | null;
      };
    }
    const counterpartyRows: CounterpartyRow[] = disclosure.counterparties.flatMap(
      (counterparty) => {
        const relationBrief = counterparty.relations
          .map((relation) => relation.relatedType)
          .join("+");
        const relationShares = counterparty.relations
          .filter((relation) => relation.sharePct !== null)
          .map((relation) => relation.sharePct)
          .join(", ");
        const yearRows: CounterpartyRow[] = counterparty.years.map((year) => ({
          key: `${counterparty.partnerId}:${year.yearName}`,
          groupKey: counterparty.partnerId,
          values: {
            partnerCode: counterparty.partnerCode,
            partnerName: counterparty.partnerName,
            relationTypes: relationBrief,
            sharePct: relationShares === "" ? null : relationShares,
            yearName: year.yearName,
            lineCount: year.lineCount,
            debitTotal: year.debitTotal,
            creditTotal: year.creditTotal,
            balance: counterparty.balance,
          },
        }));
        if (yearRows.length > 0) {
          return yearRows;
        }
        return [
          {
            key: `${counterparty.partnerId}:none`,
            groupKey: counterparty.partnerId,
            values: {
              partnerCode: counterparty.partnerCode,
              partnerName: counterparty.partnerName,
              relationTypes: relationBrief,
              sharePct: relationShares === "" ? null : relationShares,
              yearName: null,
              lineCount: 0,
              debitTotal: "0.0000",
              creditTotal: "0.0000",
              balance: counterparty.balance,
            },
          },
        ];
      },
    );

    // The non-partner relations — the relationship graph's own
    // disclosure plane (no transaction fold).
    const nonPartnerRows: CounterpartyRow[] = disclosure.nonPartnerRelations.map(
      (relation) => ({
        key: `non-partner:${relation.code}`,
        groupKey: "non-partner",
        values: {
          partnerCode: relation.partyType,
          partnerName: null,
          relationTypes: relation.relatedType,
          sharePct: relation.sharePct,
          yearName: null,
          lineCount: null,
          debitTotal: null,
          creditTotal: null,
          balance: null,
        },
      }),
    );

    // The Decimal folds — JS floats never touch a money fold (the
    // W-185 scale-honesty law).
    const debitFold = counterpartyRows
      .reduce(
        (sum, row) => sum.plus(new Decimal(row.values.debitTotal ?? "0")),
        new Decimal(0),
      )
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const creditFold = counterpartyRows
      .reduce(
        (sum, row) => sum.plus(new Decimal(row.values.creditTotal ?? "0")),
        new Decimal(0),
      )
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);

    return {
      columns: [
        col("partnerCode", "رمز الطرف المقابل", "Counterparty code"),
        col("partnerName", "اسم الطرف المقابل", "Counterparty name"),
        col("relationTypes", "أنواع العلاقة", "Relation types"),
        col("sharePct", "نسبة الملكية", "Ownership share"),
        col("yearName", "السنة المالية", "Fiscal year"),
        qtyCol("lineCount", "عدد القيود", "Line count"),
        moneyCol("debitTotal", "إجمالي المدين", "Debit total"),
        moneyCol("creditTotal", "إجمالي الدائن", "Credit total"),
        moneyCol("balance", "الرصيد القائم", "Standing balance"),
      ],
      groups: [
        ...disclosure.counterparties.map((counterparty) => ({
          key: counterparty.partnerId,
          label: bilingual(
            counterparty.partnerName ?? counterparty.partnerId,
            counterparty.partnerName ?? counterparty.partnerId,
          ),
        })),
        {
          key: "non-partner",
          label: bilingual(
            "علاقات غير الشركاء (الموظفون وكيانات المجموعة)",
            "Non-partner relations (employees + group entities)",
          ),
        },
      ],
      rows: [...counterpartyRows, ...nonPartnerRows],
      totals: [
        {
          id: "counterparties-total",
          label: bilingual("عدد الأطراف ذات العلاقة المفصح عنها", "Related counterparties disclosed"),
          amount: String(disclosure.counterparties.length),
          kind: "sum",
        },
        {
          id: "non-partner-total",
          label: bilingual("علاقات الموظفين وكيانات المجموعة", "Non-partner relations disclosed"),
          amount: String(disclosure.nonPartnerRelations.length),
          kind: "sum",
        },
        {
          id: "debit-grand-total",
          label: bilingual("مجموع المدين المفصح عنه", "Disclosed debit grand total"),
          amount: debitFold,
          kind: "sum",
        },
        {
          id: "credit-grand-total",
          label: bilingual("مجموع الدائن المفصح عنه", "Disclosed credit grand total"),
          amount: creditFold,
          kind: "sum",
        },
      ],
      assertionResults: [
        rpRelationVocabularyResult(disclosure.counterparties, disclosure.nonPartnerRelations),
      ],
      notes: [
        bilingual(
          "طرف مقابل ذو علاقة سارية بلا قيود مختومة يُعرض بصف واحد وبسنة معدومة صادقة — العلاقة نفسها هي المفصح عنها؛ وطرف له قيود مختومة بلا علاقة سارية لا يظهر إطلاقاً (قانون النطاق الخاص بالاشتقاق نفسه)",
          "A related counterparty with no stamped lines renders as one row with the honest empty year — the relationship itself is disclosed; a partner with stamped lines but no ACTIVE relation appears nowhere (the derivation's own scoping law)",
        ),
        bilingual(
          "علاقات الموظفين وكيانات المجموعة تُعرض على مستوى الإفصاح الخاص بمخطط العلاقات نفسه بلا طية معاملات — محور الطرف المقابل في مستخرج أسعار التحويل هو الشريك فقط",
          "The employee + group-entity relations render on the relation graph's own disclosure plane with no transaction fold — the TP extract's counterparty axis is the partner",
        ),
      ],
    };
  },
});
