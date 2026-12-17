import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import {
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  source,
} from "../kit";
import { reportingServices } from "../services";
import type { CustomerHealthBoardRow } from "../../../growth/infrastructure/growth.store";

/**
 * PHASE-065 (W-275 — T-08, D-14/D-13, dated 2026-12-18;
 * REPORT_CATALOG's PHASE-065 row): `growth.customer-health` — the
 * platform-OPERATOR's customer-success board over the 0237 advisory
 * register: the W-273 health board's OWN read (HealthScoringService.
 * board — customer_health_scores through the growth store's
 * listCustomerHealthScores, the platform-scope read; ONE path, zero
 * parallel computation — the register's own rows are the contract's
 * rows, byte for byte): the tenant name, the band, the score, the
 * three documented axes (login cadence + module breadth + support
 * signals — D-13), the risk flags, the computed stamp — newest
 * computed first.
 *
 * THE BOUNDED REGISTER LAW (the ai activity-report's own class,
 * disclosed): the rows render at the W-273 board's own honest LIMIT
 * 200 cap (the register carries ONE row per tenant by the uq-tenant
 * bind, so the bound caps the rendered fleet at the newest 200
 * computed rows — the operator's board, never an unbounded export);
 * the rendered-count total is the honest rendered count.
 *
 * THE ADVISORY LAW (D-13, stated at the service's own header, carried
 * here): the health score is NEVER an entitlement input, NEVER a
 * billing input, NEVER a suspension trigger — a customer-success
 * lens, nothing else. No act here touches any register but
 * customer_health_scores; this contract is a READ.
 *
 * THE PLANE (D-14 — the platform-plane pair's second wave):
 * plane: "platform" — the run path executes in the operator's
 * session (the @PlatformScope console route drives the engine with
 * the operator's own permission set + the platformDriven exemption —
 * the platform.quota-usage precedent's class; the board read rides
 * the platform-scope GUC; the run row lands in the platform
 * tenant's register, the D-18 class). The board renders on the
 * platform console — NEVER the tenant analytics area.
 *
 * Permission `growth.analytics.view` (the 0239-seeded key, matrix
 * §3.41: platform_admin template ONLY — a tenant user is 403 on
 * every route here, by design; NO new key — the drift 483 unchanged,
 * the one-key pair precedent).
 *
 * THE PARAM LAW: the limit is OPTIONAL (1..200, the default 200 —
 * the W-273 board's own bound; the service clamps the caller's cap
 * to the same honest bound — belt + braces); an out-of-range limit is
 * the typed param refusal (the zod floor), never a silently clamped
 * board.
 */

/** The 0237 band ladder — the register's own CHECK domain (HEALTHY ·
 * WATCH · AT_RISK), re-proven over the returned rows at render time. */
const HEALTH_BANDS: readonly string[] = ["HEALTHY", "WATCH", "AT_RISK"];

/** The W-273 risk-flags closed vocabulary (HEALTH_RISK_FLAGS — the
 * 0237 text[] CHECK's own set, derived from the axes, never free
 * text), re-proven over the returned rows at render time. */
const HEALTH_RISK_FLAG_KEYS: readonly string[] = [
  "no_recent_logins",
  "narrow_module_use",
  "open_support_tickets",
];

const GROWTH_HEALTH_BAND_LAW = assertDecl(
  "growth.health-band-law",
  "Every rendered health row's band sits in the 0237 ladder (HEALTHY/WATCH/AT_RISK), its risk flags inside the W-273 closed vocabulary, and its score within the register's own 0..100 floor — the advisory register's own shape law re-proven over the read",
  "صف صحة بنطاق خارج سلّم 0237 أو بمؤشرات خارج المفردات المغلقة أو بدرجة خارج النطاق — التصدير محجوب",
  "A health row with a band outside the 0237 ladder, flags outside the closed vocabulary, or a score out of range — export blocked",
);

function growthHealthBandLawResult(
  rows: readonly CustomerHealthBoardRow[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const score = Number(row.score);
    const flagsOk = row.riskFlags.every((flag) =>
      HEALTH_RISK_FLAG_KEYS.includes(flag),
    );
    if (!HEALTH_BANDS.includes(row.band) || !flagsOk || !(score >= 0 && score <= 100)) {
      offenders.push(row.tenantId);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "growth.health-band-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف قانون شكل الصحة: ${offenders.join("، ")}`,
          `Rows violating the health shape law: ${offenders.join(", ")}`,
        ),
  };
}

export const growthCustomerHealthContract = defineReport({
  id: "growth.customer-health",
  version: 1,
  title: bilingual("لوحة صحة العملاء", "Customer Health Board"),
  category: "growth",
  plane: "platform",
  description: bilingual(
    "لوحة مشغل المنصة لصحة العملاء: سجل 0237 الاستشاري (صف لكل مستأجر — المحاور الثلاثة الموثقة: إيقاع الدخول واتساع الوحدات وإشارات الدعم) بقراءة لوحة W-273 نفسها حرفياً — الاسم والنطاق والدرجة والمحاور ومؤشرات الخطر المغلقة وتاريخ الحساب، الأحدث أولاً، بحد العرض الصادق ٢٠٠ صف؛ استشاري فقط: لا صلاحية ولا مدخل فوترة ولا سبب تعليق — أبداً",
    "The platform operator's customer-health board: the 0237 advisory register (one row per tenant — the three documented axes: login cadence, module breadth, and support signals) read through the W-273 board's own path verbatim — the tenant name, the band, the score, the axes, the closed risk-flag vocabulary, and the computed stamp, newest first, at the honest 200-row render bound; ADVISORY ONLY: never an entitlement, never a billing input, never a suspension trigger",
  ),
  parameters: z.object({
    limit: z.number().int().min(1).max(200).default(200),
    locale: LOCALE,
  }),
  requiredPermission: "growth.analytics.view",
  dataSources: [
    source(
      "growth",
      "GrowthAdoptionQueriesService.customerHealthBoardRead (the W-273 health board read — HealthScoringService.board over customer_health_scores through the growth store's listCustomerHealthScores, the platform-scope read; the register's own rows verbatim, zero parallel computation; the bounded register law's LIMIT 200 disclosed)",
      ["customer_health_scores"],
      "قراءة لوحة صحة العملاء من السجل الاستشاري عبر مسار W-273 نفسه",
      "The customer-health board read over the advisory register through the W-273 board's own path",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["band"],
    measures: [{ id: "score", kind: "sum", source: "customer_health_scores.score" }],
    sorting: [{ by: "computedAt", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [GROWTH_HEALTH_BAND_LAW],
  run: async (_ctx, params) => {
    const { growthAdoptionQueries } = reportingServices();
    const rows = await growthAdoptionQueries.customerHealthBoardRead(
      params.limit ?? 200,
    );
    return {
      columns: [
        col("tenantName", "المستأجر", "Tenant"),
        col("band", "النطاق", "Band", "status"),
        col("score", "الدرجة", "Score", "text", true),
        col("loginCadenceScore", "إيقاع الدخول", "Login cadence", "text", true),
        col("breadthScore", "اتساع الوحدات", "Module breadth", "text", true),
        col("supportScore", "إشارات الدعم", "Support signals", "text", true),
        col("riskFlags", "مؤشرات الخطر", "Risk flags"),
        col("computedAt", "تاريخ الحساب", "Computed at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.tenantId,
        values: {
          tenantName: row.tenantName ?? "—",
          band: row.band,
          score: row.score,
          loginCadenceScore: row.loginCadenceScore,
          breadthScore: row.breadthScore,
          supportScore: row.supportScore,
          riskFlags: row.riskFlags.length > 0 ? row.riskFlags.join(", ") : "—",
          computedAt: row.computedAt,
        },
      })),
      totals: [
        {
          id: "health-rows-rendered",
          label: bilingual(
            "الصفوف المعروضة (بحد العرض الصادق ٢٠٠)",
            "Rows rendered (at the honest 200-row bound)",
          ),
          amount: String(rows.length),
          kind: "sum",
        },
      ],
      assertionResults: [growthHealthBandLawResult(rows)],
      notes: [
        bilingual(
          "القانون الاستشاري (D-13): الدرجة عدسة نجاح عملاء — لا صلاحية ولا مدخل فوترة ولا سبب تعليق، أبداً؛ السجل صفٌّ واحد لكل مستأجر (قيد التفرد) والعرض بحد ٢٠٠ صف الأحدث حساباً — الحد الأقصى لعرض لوحة W-273 الصادق، والمفردات مغلقة: النطاقات سلّم 0237 (سليم/متابعة/معرّض للخطر) ومؤشرات الخطر المجموعة المغلقة المشتقة من المحاور",
          "The advisory law (D-13): the score is a customer-success lens — never an entitlement input, never a billing input, never a suspension trigger; the register carries one row per tenant (the unique bind) and the board renders at the newest-200 honest bound — the W-273 board's own LIMIT, disclosed; the vocabularies are closed: the bands ride the 0237 ladder (HEALTHY/WATCH/AT_RISK) and the risk flags the closed set derived from the axes",
        ),
      ],
    };
  },
});
