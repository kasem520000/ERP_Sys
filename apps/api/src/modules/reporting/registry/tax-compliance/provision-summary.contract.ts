import { z } from "zod";

import { Decimal } from "@erp/domain-core";

import { bilingual, col, defineReport, drill, LOCALE, moneyCol, source } from "../kit";
import { listProvisionRuns } from "./queries";

/**
 * PHASE-054 (W-80 — T-16, dated 2026-12-05; REPORT_CATALOG's PHASE-054
 * row): `tax.provision-summary` — the CIT provision runs register
 * VERBATIM (the W-68 engine's own rows: the jurisdiction profile · the
 * rate with its source citation — D-05's tenant-data shape, never a
 * shipped fact · the verification ladder — REQUIRES_VERIFICATION
 * honored in the report face · the computed base + the provision
 * amount as the engine's own canonical strings · the G-71 journal
 * link on the POSTED rows).
 *
 * Permission `tax.provisions.view` (the 0152-seeded §3.7 key — the §12
 * module-register reuse rule: the same key the provisions routes ride).
 */
export const taxProvisionSummaryContract = defineReport({
  id: "tax.provision-summary",
  version: 1,
  title: bilingual("ملخص الاحتياطي الضريبي", "Tax Provision Summary"),
  category: "tax",
  description: bilingual(
    "دورات احتياطي ضريبة أرباح الشركات كما كتبها السجل: الولاية والنسبة مع مصدرها الموثق وسلّم التحقق والوعاء المحتسب والمبلغ — النسبة بيانات مستأجر مع مصدر مقتبس، لا نسبة مُختلقة أبداً، والترحيل يحتاج ملفاً مُتحقَّقاً (قانون صدق النسبة D-05)",
    "The CIT provision runs as the register wrote them: jurisdiction, the rate with its source citation, the verification ladder, the computed base and the amount — the rate is tenant data with a cited source, never fabricated, and the posting needs a verified profile (the D-05 rate-honesty floor)",
  ),
  parameters: z.object({
    jurisdiction: z.string().length(2).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "tax.provisions.view",
  dataSources: [
    source(
      "tax",
      "listRuns (the W-68 register's own read — the store's rows, verbatim)",
      ["tax_provision_runs", "tax_provision_lines"],
      "قراءة سجل دورات الاحتياطي نفسها",
      "The provision runs register's own read",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "optional", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "provisionAmount", kind: "sum" }],
    sorting: [{ by: "runNo", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 300,
    invalidationEvents: ["provision.posted", "provision.computed"],
  },
  assertions: [],
  drillTargets: [
    drill("runId", "/tax/provisions", "الاحتياطي الضريبي", "Tax provisions", "tax.provisions.view"),
  ],
  run: async (_ctx, params) => {
    const rows = await listProvisionRuns({
      ...(params.jurisdiction !== undefined
        ? { jurisdiction: params.jurisdiction.toUpperCase() }
        : {}),
    });
    return {
      columns: [
        col("runNo", "رقم الدورة", "Run no."),
        col("jurisdiction", "الولاية", "Jurisdiction"),
        col("rate", "النسبة", "Rate"),
        col("rateSource", "مصدر النسبة", "Rate source"),
        col("verificationStatus", "التحقق", "Verification", "status"),
        moneyCol("computedBase", "الوعاء المحتسب", "Computed base"),
        moneyCol("provisionAmount", "مبلغ الاحتياطي", "Provision amount"),
        col("status", "الحالة", "Status", "status"),
        col("journalEntryId", "قيد G-71", "G-71 journal"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.id,
        values: {
          runNo: row.runNo,
          jurisdiction: row.jurisdiction,
          rate: row.rate,
          rateSource: row.rateSource,
          verificationStatus: row.verificationStatus,
          computedBase: row.computedBase,
          provisionAmount: row.provisionAmount,
          status: row.status,
          journalEntryId: row.journalEntryId === null ? "—" : row.journalEntryId,
        },
      })),
      totals: [
        {
          id: "provisionAmount",
          kind: "sum",
          label: bilingual("مجموع الاحتياطي", "provision total"),
          amount: rows
            .reduce((acc, row) => acc.plus(new Decimal(row.provisionAmount)), new Decimal(0))
            .toFixed(4),
        },
        { id: "runs", kind: "sum", label: bilingual("دورات", "runs"), amount: String(rows.length) },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "النسبة بيانات مستأجر مع مصدر موثق — لا ترحيل بنسبة غير مُتحقَّقة (وضع ورقة العمل هو الحالة الصادقة للولايات غير الموثقة)",
          "The rate is tenant data with its cited source — nothing posts unverified (worksheet mode is the honest state for unverified jurisdictions)",
        ),
      ],
    };
  },
});
