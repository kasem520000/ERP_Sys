import { z } from "zod";

import { Decimal } from "@erp/domain-core";

import { bilingual, col, defineReport, drill, LOCALE, moneyCol, source } from "../kit";
import { listWhtCertificates, listWhtRules } from "./queries";

/**
 * PHASE-054 (W-80 — T-16, dated 2026-12-05; REPORT_CATALOG's PHASE-054
 * row): `tax.withholding-statement` — the WHT rules register + the
 * certificates register VERBATIM (the W-70 engine's own rows: the rules
 * with their most-specific-wins shapes · the certificates as G-72's
 * evidence face — one per deduction, the deducted amounts as the
 * engine's own canonical strings) with the statement total Σ deducted
 * over the window — G-72's payable-liability evidence face (the balance
 * itself lives in the GL at posting, never recomputed here).
 *
 * Permission `tax.withholding.manage` (the 0152-seeded §3.7 key — the
 * §12 module-register reuse rule: the same key the WHT routes ride).
 */
export const taxWithholdingStatementContract = defineReport({
  id: "tax.withholding-statement",
  version: 1,
  title: bilingual("كشف ضريبة الاستقطاع", "Withholding Tax Statement"),
  category: "tax",
  description: bilingual(
    "قواعد الاستقطاع وشهاداتها كما كتبها السجل: أدق قاعدة تفوز — قاعدة الشريك تغلب العامة — والشهادات وجه الإثبات لميزان G-72: واحدة لكل خصم ومجموعها هو الدليل على المطلوب (الرصيد نفسه يعيش في دفتر الأستاذ عند الترحيل، لا يُعاد احتسابه هنا أبداً)",
    "The withholding rules and their certificates as the register wrote them: the most specific rule wins — a partner rule beats the general one — and the certificates are G-72's evidence face: one per deduction, their sum the payable's evidence (the balance itself lives in the GL at posting, never recomputed here)",
  ),
  parameters: z.object({
    partnerId: z.string().uuid().optional(),
    locale: LOCALE,
  }),
  requiredPermission: "tax.withholding.manage",
  dataSources: [
    source(
      "tax",
      "listRules + listCertificates (the W-70 registers' own reads — the stores' rows, verbatim)",
      ["withholding_tax_rules", "withholding_certificates"],
      "قراءة سجلّي قواعد الاستقطاع وشهاداته",
      "The WHT rules + certificates registers' own reads",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "optional", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "amountDeducted", kind: "sum" }],
    sorting: [{ by: "certificateNo", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 300,
    invalidationEvents: ["invoice.posted", "wht.certificate-issued"],
  },
  assertions: [],
  drillTargets: [
    drill("ruleId", "/tax/withholding", "ضريبة الاستقطاع", "Withholding tax", "tax.withholding.manage"),
  ],
  run: async (_ctx, params) => {
    const [rules, certificates] = await Promise.all([
      listWhtRules(),
      listWhtCertificates({
        ...(params.partnerId !== undefined ? { partnerId: params.partnerId } : {}),
      }),
    ]);
    const ruleById = new Map(rules.map((rule) => [rule.id, rule]));
    return {
      columns: [
        col("certificateNo", "رقم الشهادة", "Certificate no."),
        col("partnerId", "الشريك", "Partner"),
        col("ruleNo", "القاعدة", "Rule"),
        col("source", "المصدر", "Source"),
        col("certificateDate", "التاريخ", "Date", "date"),
        moneyCol("amountDeducted", "المبلغ المستقطع", "Amount deducted"),
        col("journalEntryId", "قيد اليومية", "Journal entry"),
        col("status", "الحالة", "Status", "status"),
      ],
      groups: [],
      rows: certificates.map((row) => ({
        key: row.id,
        values: {
          certificateNo: row.certificateNo,
          partnerId: row.partnerId,
          ruleNo: ruleById.get(row.ruleId)?.ruleNo ?? row.ruleId,
          source: `${row.sourceType}:${row.sourceId}`,
          certificateDate: row.certificateDate,
          amountDeducted: row.amountDeducted,
          journalEntryId: row.journalEntryId === null ? "—" : row.journalEntryId,
          status: row.status,
        },
      })),
      totals: [
        {
          id: "amountDeducted",
          kind: "sum",
          label: bilingual("مجموع المستقطع (دليل G-72)", "Σ deducted (G-72's evidence)"),
          amount: certificates
            .reduce((acc, row) => acc.plus(new Decimal(row.amountDeducted)), new Decimal(0))
            .toFixed(4),
        },
        {
          id: "certificates",
          kind: "sum",
          label: bilingual("شهادات", "certificates"),
          amount: String(certificates.length),
        },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "مجموع المستقطع هو وجه الإثبات للمطلوب — الميزان نفسه (G-72) يعيش في دفتر الأستاذ عند الترحيل ولا يُعاد احتسابه في التقرير",
          "The Σ-deducted figure is the payable's evidence face — the balance itself (G-72) lives in the GL at posting and is never recomputed in the report",
        ),
      ],
    };
  },
});
