import { z } from "zod";

import { bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-056 (W-111 — D-16, dated 2026-12-07; REPORT_CATALOG's PHASE-056
 * row): `billing.payment-links` — the link register's own read at the
 * tenant's breadth: the lifecycle axes (linkNo · provider · amount +
 * currency · the ladder ISSUED/PAID/EXPIRED/CANCELLED/REFUNDED ·
 * paidAt · the cumulative refunded amount) + the provider-events count
 * and the posted-receipt count joined from the ingestion ledger's own
 * rows (G-73's tie surfaces as the ledger's own counts — the DATA-SLOT
 * law, zero parallel computation).
 *
 * Permission `billing.payment_links.manage` (matrix §3.32 — the 0169
 * seeded key; the §12 module-register reuse rule: the same key the
 * W-100 session-plane register read + the W-110 board ride).
 */

export const billingPaymentLinksContract = defineReport({
  id: "billing.payment-links",
  version: 1,
  title: bilingual("روابط الدفع", "Payment links"),
  category: "billing",
  description: bilingual(
    "سجل روابط الدفع على المنشأة: محاور دورة الحياة (الرقم · المزوّد · المبلغ والعملة · الحالة · تاريخ الدفع · المبلغ المسترد التراكمي) وعددا أحداث المزوّد والإيصالات المرحّلة مضمومين من صفوف سجل الاستيعاب نفسها — قراءة الدفاتر بلا أي إعادة حساب",
    "The tenant's payment-link register: the lifecycle axes (No · provider · amount + currency · status · paid at · the cumulative refunded amount) plus the provider-event and posted-receipt counts joined from the ingestion ledger's own rows — the ledger's own read, zero parallel computation",
  ),
  parameters: z.object({
    status: z.enum(["ISSUED", "PAID", "EXPIRED", "CANCELLED", "REFUNDED"]).optional(),
    locale: z.enum(["ar", "en"]),
  }),
  requiredPermission: "billing.payment_links.manage",
  dataSources: [
    source(
      "payments_integrations",
      "PaymentsIntegrationsReportQueriesService.paymentLinks (the link register's own read at the tenant's breadth — the ledger counts joined inside the SQL, never a recomputed figure)",
      ["payment_links", "payment_provider_events"],
      "قراءة سجل الروابط نفسه وضمّ عدادات سجل الأحداث داخل الاستعلام",
      "The link register's own read with the event-ledger counts joined inside the SQL",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [
      { id: "eventCount", kind: "sum" },
      { id: "receiptCount", kind: "sum" },
    ],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [],
  drillTargets: [
    drill(
      "linkId",
      "/billing/payment-links",
      "لوحة روابط الدفع",
      "The payment-links board",
      "billing.payment_links.manage",
    ),
  ],
  run: async (_ctx, params) => {
    const { paymentsIntegrationsQueries } = reportingServices();
    const all = await paymentsIntegrationsQueries.paymentLinks();
    // The status filter narrows (the W-93 webhook-deliveries precedent —
    // the register's own ladder the filter axis, never a recomputation).
    const rows =
      params.status === undefined ? all : all.filter((row) => row.status === params.status);
    return {
      columns: [
        col("linkNo", "الرقم", "No"),
        col("providerId", "المزوّد", "Provider"),
        col("amount", "المبلغ", "Amount", "money"),
        col("status", "الحالة", "Status", "status"),
        col("eventCount", "أحداث المزوّد", "Provider events", "qty"),
        col("receiptCount", "الإيصالات المرحّلة", "Posted receipts", "qty"),
        col("refundedAmount", "المبلغ المسترد", "Refunded", "money"),
        col("paidAt", "تاريخ الدفع", "Paid at", "date"),
        col("createdAt", "أُنشئ في", "Created at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.linkId,
        values: {
          linkNo: row.linkNo,
          providerId: row.providerId,
          amount: `${row.amount} ${row.currencyCode}`,
          status: row.status,
          eventCount: String(row.eventCount),
          receiptCount: String(row.receiptCount),
          refundedAmount: row.refundedAmount,
          paidAt: row.paidAt === null ? "—" : row.paidAt.slice(0, 19).replace("T", " "),
          createdAt: row.createdAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "links",
          kind: "sum",
          label: bilingual(`روابط: ${rows.length}`, `links: ${rows.length}`),
          amount: String(rows.length),
        },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "عددا الأحداث والإيصالات يُحسبان داخل الاستعلام من صفوف سجل الاستيعاب نفسها (قانون خانة البيانات)؛ رابط G-73 يظهر كعدادات السجلّ نفسها، لا كرقمٍ مُعاد حسابه",
          "The event and receipt counts are computed inside the SQL from the ingestion ledger's own rows (the DATA-SLOT law); G-73's tie surfaces as the ledger's own counts, never a recomputed figure",
        ),
      ],
    };
  },
});
