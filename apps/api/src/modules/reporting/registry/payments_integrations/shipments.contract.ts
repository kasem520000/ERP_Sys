import { z } from "zod";

import { bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-056 (W-111 — D-16, dated 2026-12-07; REPORT_CATALOG's PHASE-056
 * row): `integrations.shipments` — the carrier register's own read at
 * the tenant's breadth: the rate axes VERBATIM (the carrier's own
 * response figures — never a fabricated tariff) + the status ladder +
 * the tracking number + the milestone count from the append-only
 * ledger's own rows.
 *
 * Permission `integrations.carriers.manage` (matrix §3.32 — the 0169
 * seeded key; the §12 module-register reuse rule).
 */

export const integrationsShipmentsContract = defineReport({
  id: "integrations.shipments",
  version: 1,
  title: bilingual("شحنات الناقلين", "Carrier shipments"),
  category: "integrations",
  description: bilingual(
    "سجل شحنات الناقلين على المنشأة: محاور التسعير كما وردت من الناقل (المبلغ · العملة · الخدمة · الوزن) وسلّم الحالة ورقم التتبع وعدد المراحل من سجل المراحل المُلحِق نفسه — قراءة السجلّ بلا أي إعادة حساب",
    "The tenant's carrier-shipment register: the rate axes as the carrier returned them (amount · currency · service · weight), the status ladder, the tracking number, and the milestone count from the append-only ledger's own rows — the register's own read, zero parallel computation",
  ),
  parameters: z.object({
    status: z
      .enum(["QUOTED", "LABEL_CREATED", "IN_TRANSIT", "DELIVERED", "FAILED"])
      .optional(),
    locale: z.enum(["ar", "en"]),
  }),
  requiredPermission: "integrations.carriers.manage",
  dataSources: [
    source(
      "payments_integrations",
      "PaymentsIntegrationsReportQueriesService.shipments (the carrier register's own read — the milestone counts joined inside the SQL from the append-only ledger's own rows)",
      ["carrier_shipments", "carrier_shipment_events"],
      "قراءة سجل الشحنات نفسه وضمّ عدادات المراحل داخل الاستعلام",
      "The carrier register's own read with the milestone counts joined inside the SQL",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "milestoneCount", kind: "sum" }],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [],
  drillTargets: [
    drill(
      "shipmentId",
      "/integrations/carriers",
      "لوحة الناقلين",
      "The carriers board",
      "integrations.carriers.manage",
    ),
  ],
  run: async (_ctx, params) => {
    const { paymentsIntegrationsQueries } = reportingServices();
    const all = await paymentsIntegrationsQueries.shipments();
    // The status filter narrows (the W-93 webhook-deliveries precedent —
    // the register's own ladder the filter axis).
    const rows =
      params.status === undefined ? all : all.filter((row) => row.status === params.status);
    return {
      columns: [
        col("shipmentNo", "الرقم", "No"),
        col("carrier", "الناقل", "Carrier"),
        col("serviceName", "الخدمة", "Service"),
        col("rateAmount", "السعر", "Rate", "money"),
        col("weightGrams", "الوزن (غ)", "Weight (g)", "qty"),
        col("status", "الحالة", "Status", "status"),
        col("trackingNumber", "رقم التتبع", "Tracking"),
        col("milestoneCount", "المراحل", "Milestones", "qty"),
        col("createdAt", "أُنشئ في", "Created at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.shipmentId,
        values: {
          shipmentNo: row.shipmentNo,
          carrier: row.carrier,
          serviceName: row.serviceName,
          rateAmount: `${row.rateAmount} ${row.rateCurrency}`,
          weightGrams: String(row.weightGrams),
          status: row.status,
          trackingNumber: row.trackingNumber === null ? "—" : row.trackingNumber,
          milestoneCount: String(row.milestoneCount),
          createdAt: row.createdAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "shipments",
          kind: "sum",
          label: bilingual(`شحنات: ${rows.length}`, `shipments: ${rows.length}`),
          amount: String(rows.length),
        },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "السعر كما ورد من واجهة الناقل نفسها (لا تسعير مُفبرك)؛ عدد المراحل يُحسب داخل الاستعلام من صفوف سجل المراحل المُلحِق",
          "The rate is the carrier API's own response figure (never a fabricated tariff); the milestone count is computed inside the SQL from the append-only ledger's own rows",
        ),
      ],
    };
  },
});
