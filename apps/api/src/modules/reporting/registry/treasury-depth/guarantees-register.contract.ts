import { z } from "zod";

import { bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { listGuarantees } from "./depth-queries";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `treasury.guarantees-register` — the bank guarantees register
 * VERBATIM (issue/expiry/margin — the register's own rows; the
 * alerting itself is the sweep's job, never the report's).
 *
 * Permission `treasury.guarantees.manage` (matrix §3.30 — the §12
 * module-register reuse rule).
 */

export const treasuryGuaranteesRegisterContract = defineReport({
  id: "treasury.guarantees-register",
  version: 1,
  title: bilingual("سجل الضمانات البنكية", "Bank Guarantees Register"),
  category: "treasury",
  description: bilingual(
    "سجل الضمانات البنكية كما كتبه السجل: النوع والمستفيد والبنك المُصدر وتواريخ الإصدار والانتهاء والمبلغ وهامش التغطية والحالة — التنبيه على الانتهاء مهمة المسح الدوري لا التقرير",
    "The bank guarantees register as the register wrote it: kind, beneficiary, issuing bank, issue/expiry dates, amount, margin and status — the expiry alerting is the sweep's job, never the report's",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE.optional(),
    dateTo: ISO_DATE.optional(),
    kind: z.string().min(1).max(30).optional(),
    status: z.string().min(1).max(30).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "treasury.guarantees.manage",
  dataSources: [
    source(
      "treasury",
      "listGuarantees (the W-60 register's own read — the store's own rows, verbatim)",
      ["bank_guarantees"],
      "قراءة سجل الضمانات نفسها",
      "The guarantees register's own read",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "optional", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "rows", kind: "count" }],
    sorting: [{ by: "expiryDate", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 300, invalidationEvents: ["guarantees.swept"] },
  assertions: [],
  drillTargets: [
    drill("id", "/treasury/guarantees", "الضمانات البنكية", "Bank guarantees", "treasury.guarantees.manage"),
  ],
  run: async (_ctx, params) => {
    const rows = await listGuarantees({
      ...(params.kind !== undefined ? { kind: params.kind } : {}),
      ...(params.status !== undefined ? { status: params.status } : {}),
    });
    return {
      columns: [
        col("guaranteeNo", "الرقم", "No."),
        col("kind", "النوع", "Kind", "status"),
        col("beneficiary", "المستفيد", "Beneficiary"),
        col("issuerBank", "البنك", "Bank"),
        col("issueDate", "الإصدار", "Issued", "date"),
        col("expiryDate", "الانتهاء", "Expiry", "date"),
        moneyCol("amount", "المبلغ", "Amount"),
        moneyCol("marginAmount", "الهامش", "Margin"),
        col("status", "الحالة", "Status", "status"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.id,
        values: {
          guaranteeNo: row.guaranteeNo,
          kind: row.kind,
          beneficiary: row.beneficiary,
          issuerBank: row.issuerBank,
          issueDate: row.issueDate.slice(0, 10),
          expiryDate: row.expiryDate.slice(0, 10),
          amount: row.amount,
          marginAmount: row.marginAmount,
          status: row.status,
        },
      })),
      totals: [
        { id: "rows", kind: "sum", label: bilingual("ضمانات", "guarantees"), amount: String(rows.length) },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "المهل القريبة يفحصها المسح الدوري (الفئة الثامنة الراكبة) ويكتب تنبيهات فئة الخزينة — التقرير قراءة فقط",
          "The near-expiry windows are probed by the standing sweep (the EIGHTH isolate) which writes the treasury-category alerts — the report is a read only",
        ),
      ],
    };
  },
});
