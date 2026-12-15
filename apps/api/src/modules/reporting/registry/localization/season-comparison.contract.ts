import { z } from "zod";

import { Decimal } from "@erp/domain-core";

import { SEASON_KINDS, SEASON_STATUSES } from "../../../localization/domain/season-packs";
import type { AssertionResult } from "../../application/contract";
import { drillRoute } from "../../application/scope";
import {
  ISO_DATE,
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  drill,
  moneyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";
import type { SeasonComparisonRow } from "./season-comparison-queries";

/**
 * PHASE-063 (W-237 — T-07, CR-33/DF-02, dated 2026-12-15; REPORT_CATALOG's
 * PHASE-063 row): `localization.season-comparison` — the season-over-season
 * analytics surface over the season_packs history (the phase doc §6
 * criterion 6's own letter: "renders season-over-season for two seeded
 * seasons"): one row per pack with the register's own window/calendar
 * folds + the budget-template Σ + the demand-profile counts/averages,
 * each paired with the PREVIOUS pack of the SAME KIND by window start
 * (the LAG fold — Ramadan over Ramadan, never Ramadan over Hajj), every
 * figure folded inside the SQL (the DATA-SLOT law — zero parallel
 * computation; the register's own rows the W-236 service writes, read
 * verbatim).
 *
 * Permission `localization.seasons.manage` (the 0231-seeded family key —
 * the master plan §0b's own bind: "the three report rows' Perm cells ride
 * the family keys (the sales.rebates precedent): season-comparison →
 * localization.seasons.manage"; the §12 module-register reuse rule: the
 * same single key the twelve /localization/season-packs routes ride —
 * NO new key, the drift stays 472 = 472).
 *
 * THE HONEST FIRST SEASON: the first rendered pack of a kind carries the
 * honest dash on every comparison column (no fabricated baseline, never
 * a zero) — the LAG window's own NULL, rendered as "—".
 */

const SEASON_KIND_LABELS: Readonly<Record<string, { ar: string; en: string }>> = Object.freeze({
  ramadan: { ar: "رمضان", en: "Ramadan" },
  hajj: { ar: "الحج", en: "Hajj" },
  eid: { ar: "العيد", en: "Eid" },
  custom: { ar: "مخصص", en: "Custom" },
});

const SEASON_WINDOW_LAW = assertDecl(
  "season-window-law",
  "Every rendered row sits in the 0229 register's own vocabulary (kind ∈ ramadan/hajj/eid/custom · status ∈ draft/active/archived) and carries a real calendar window (window_end ≥ window_start, at least one day)",
  "صف خارج مفردات سجل المواسم (النوع أو الحالة) أو نافذة تقويمية غير حقيقية — التصدير محجوب",
  "A row outside the season register's vocabulary (kind or status) or with an unreal calendar window — export blocked",
);

function seasonWindowLawResult(rows: readonly SeasonComparisonRow[]): AssertionResult {
  const kinds: readonly string[] = SEASON_KINDS;
  const statuses: readonly string[] = SEASON_STATUSES;
  const offenders: string[] = [];
  for (const row of rows) {
    if (!kinds.includes(row.kind)) {
      offenders.push(`${row.name}:kind`);
    } else if (!statuses.includes(row.status)) {
      offenders.push(`${row.name}:status`);
    } else if (row.windowEnd < row.windowStart || row.windowDays < 1) {
      offenders.push(`${row.name}:window`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "season-window-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف قانون نافذة الموسم: ${offenders.join("، ")}`,
          `Rows violating the season window law: ${offenders.join(", ")}`,
        ),
  };
}

function kindGroupLabel(kind: string): { ar: string; en: string } {
  return SEASON_KIND_LABELS[kind] ?? { ar: kind, en: kind };
}

export const localizationSeasonComparisonContract = defineReport({
  id: "localization.season-comparison",
  version: 1,
  title: bilingual("مقارنة المواسم (موسم بموسم)", "Season Comparison (Season-over-Season)"),
  category: "analytics",
  description: bilingual(
    "سطح التحليل الموسم بموسم فوق سجل حزم المواسم: صف لكل حزمة بنافذتها التقويمية ومجموع قالب الموازنة الموسمية وطيات ملفات الطلب (العدد ومتوسط الرفع)، مقروناً بالموسم السابق من النوع نفسه (رمضان مع رمضان) بفوارق الأيام والموازنة والرفع والفاصل بين الموسمين — كل الأرقام مطوية داخل الاستعلام من السجل نفسه، والموسم الأول من كل نوع يحمل الشرطة الصادقة (لا خط أساس مُختلقًا)",
    "The season-over-season analytics surface over the season-packs register: one row per pack with its calendar window, the seasonal budget-template total, and the demand-profile folds (count + average uplift), paired with the previous pack of the SAME kind (Ramadan over Ramadan) on the days/budget/uplift deltas and the between-seasons gap — every figure folded inside the query from the register's own rows, the first season of a kind carrying the honest dash (no fabricated baseline)",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    locale: LOCALE,
  }),
  requiredPermission: "localization.seasons.manage",
  dataSources: [
    source(
      "localization",
      "SeasonComparisonQueriesService.seasonComparison (the season_packs register's own history with the budget-template Σ + the demand-profile folds + the same-kind LAG comparison — the DATA-SLOT law; zero parallel computation)",
      ["season_packs", "season_demand_profiles"],
      "سجل حزم المواسم وسجل ملفات الطلب الموسمية — قراءة السجل نفسه مع المقارنة من النوع نفسه داخل الاستعلام",
      "The season-packs register and the seasonal demand-profile register — the register's own read with the same-kind comparison folded inside the query",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["kind"],
    measures: [
      { id: "budgetTotal", kind: "sum", source: "budget_template lines" },
      { id: "profileCount", kind: "count", source: "season_demand_profiles" },
    ],
    sorting: [{ by: "windowStart", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [SEASON_WINDOW_LAW],
  drillTargets: [
    drill(
      "name",
      "/accounting/season-packs",
      "بطاقة الحزمة الموسمية",
      "The season pack card",
      "localization.seasons.manage",
    ),
  ],
  run: async (ctx, params) => {
    const { seasonComparisonQueries } = reportingServices();
    const rows = await seasonComparisonQueries.seasonComparison(
      params.dateFrom!,
      params.dateTo!,
    );
    const groupKeys = [...new Set(rows.map((row) => row.kind))];
    return {
      columns: [
        col("name", "الحزمة", "Pack"),
        col("nameAr", "الاسم العربي", "Arabic name"),
        col("kind", "النوع", "Kind", "status"),
        col("status", "الحالة", "Status", "status"),
        col("windowStart", "بداية النافذة", "Window start", "date"),
        col("windowEnd", "نهاية النافذة", "Window end", "date"),
        col("windowDays", "أيام النافذة", "Days", "qty"),
        moneyCol("budgetTotal", "إجمالي قالب الموازنة", "Budget template total"),
        col("profileCount", "ملفات الطلب", "Profiles", "qty"),
        col("avgUpliftPct", "متوسط الرفع ٪", "Avg uplift %", "text", true),
        col("prevName", "الموسم السابق (النوع نفسه)", "Previous season (same kind)"),
        col("gapDays", "الفاصل بين الموسمين (يوم)", "Gap (days)", "qty"),
        col("daysDelta", "فرق أيام النافذة", "Days Δ", "qty"),
        moneyCol("budgetDelta", "فرق الموازنة", "Budget Δ"),
        col("upliftDelta", "فرق الرفع ٪", "Uplift Δ %", "text", true),
      ],
      groups: groupKeys.map((kind) => ({
        key: kind,
        label: kindGroupLabel(kind),
      })),
      rows: rows.map((row) => {
        const drillLinks: { label: { ar: string; en: string }; route: string }[] = [];
        const route = drillRoute(
          ctx,
          `/${params.locale}/accounting/season-packs/${row.id}`,
          "localization.seasons.manage",
        );
        if (route !== null) {
          drillLinks.push({
            label: bilingual("بطاقة الحزمة الموسمية", "The season pack card"),
            route,
          });
        }
        return {
          key: row.id,
          groupKey: row.kind,
          drillLinks,
          values: {
            name: row.name,
            nameAr: row.nameAr ?? "—",
            kind: kindGroupLabel(row.kind)[params.locale === "en" ? "en" : "ar"],
            status: row.status,
            windowStart: row.windowStart,
            windowEnd: row.windowEnd,
            windowDays: row.windowDays,
            budgetTotal: row.budgetTotal,
            profileCount: row.profileCount,
            avgUpliftPct: row.avgUpliftPct ?? "—",
            prevName: row.prevName ?? "—",
            gapDays: row.gapDays ?? "—",
            daysDelta: row.daysDelta ?? "—",
            budgetDelta: row.budgetDelta ?? "—",
            upliftDelta: row.upliftDelta ?? "—",
          },
        };
      }),
      totals: [
        {
          id: "packs-rendered",
          label: bilingual("عدد المواسم المعروضة", "Seasons rendered"),
          amount: String(rows.length),
          kind: "sum",
        },
        {
          id: "budget-total",
          label: bilingual("إجمالي قوالب الموازنة", "Total budget templates"),
          // The Decimal fold — JS floats never touch a money fold (the
          // W-185 scale-honesty law).
          amount: rows
            .reduce((sum, row) => sum.plus(new Decimal(row.budgetTotal)), new Decimal(0))
            .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
            .toFixed(4),
          kind: "sum",
        },
        {
          id: "profiles-total",
          label: bilingual("إجمالي ملفات الطلب", "Total demand profiles"),
          amount: String(rows.reduce((sum, row) => sum + row.profileCount, 0)),
          kind: "sum",
        },
      ],
      assertionResults: [seasonWindowLawResult(rows)],
      notes: [
        bilingual(
          "المقارنة تقرن كل حزمة بالحزمة السابقة من النوع نفسه حسب بداية النافذة (رمضان مع رمضان) — الموسم الأول من كل نوع يحمل الشرطة الصادقة؛ لا مقارنة بين أنواع مختلفة أبداً",
          "The comparison pairs each pack with the previous pack of the SAME kind by window start (Ramadan over Ramadan) — a kind's first rendered season carries the honest dash; different kinds are never compared",
        ),
      ],
    };
  },
});
