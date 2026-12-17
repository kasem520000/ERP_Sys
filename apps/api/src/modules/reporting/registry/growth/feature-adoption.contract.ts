import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import {
  ISO_DATE,
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  qtyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";
import type { GrowthAdoptionRow } from "./growth-adoption-queries";

/**
 * PHASE-065 (W-275 — T-08, D-14, dated 2026-12-18; REPORT_CATALOG's
 * PHASE-065 row): `growth.feature-adoption` — the platform-OPERATOR's
 * product-usage adoption board over the WHOLE fleet's telemetry
 * register: the 0244 definer fold (erp.growth_feature_adoption_fold
 * over usage_events — per (module, event_key): the event count + the
 * distinct active tenants + the dominant plan_key dim at occurrence;
 * every figure the SQL's own — the DATA-SLOT law, zero parallel
 * computation).
 *
 * THE WINDOW LAW: from/to are ISO dates with from ≤ to (the zod
 * refine refuses an inverted window at the run seam — the typed param
 * refusal, never a silently empty board); the fold reads the
 * HALF-OPEN [from, to+1) UTC window over occurred_at (the to-day
 * covered in full — the reading disclosed at the function's own
 * COMMENT; the ai activity-queries' own `(dateTo + 1)` class).
 *
 * THE HONEST-ABSENT CLASS (disclosed at the function's own COMMENT,
 * carried here): a NULL module dim renders as its OWN row group (a
 * row without a module dim still counts — never silently dropped);
 * a group with NO non-NULL plan dim renders the honest absent (the
 * W-272 disclosure: the live emit arms omit planKey — the column is
 * nullable by design); the absent renders as the board's dash,
 * never a fabricated dim.
 *
 * THE DOMINANT PLAN DIM (the 0241 dominant-currency class): the
 * most-frequent NON-NULL plan_key within the group, ties broken by
 * the lowest code for a stable pick.
 *
 * THE PLANE (D-14 — the platform-plane pair's second wave):
 * plane: "platform" — the run path executes in the operator's
 * session (the @PlatformScope console route drives the engine with
 * the operator's own permission set + the platformDriven exemption —
 * the platform.quota-usage precedent's class; the fold reads the
 * fleet through the platform-scope definer projection; the run row
 * lands in the platform tenant's register, the D-18 class). The
 * board renders on the platform console — NEVER the tenant
 * analytics area.
 *
 * Permission `growth.analytics.view` (the 0239-seeded key, matrix
 * §3.41: platform_admin template ONLY — a tenant user is 403 on
 * every route here, by design; NO new key — the drift 483 unchanged).
 */

/** The 0237 usage_events CHECK's own closed event vocabulary — the
 * register's own domain, re-proven over the returned rows at render
 * time (a register the schema law already guards; the report law
 * proves the read composes it verbatim — the ai disposition class). */
const TELEMETRY_EVENT_VOCABULARY: readonly string[] = [
  "module.activity",
  "report.run",
  "entity.created",
  "feature.adopted",
];

const GROWTH_ADOPTION_VOCABULARY = assertDecl(
  "growth.adoption-vocabulary",
  "Every rendered adoption row's event key sits in the 0237 closed vocabulary (module.activity/report.run/entity.created/feature.adopted) with non-negative event + active-tenant counts — the register's own CHECK domain re-proven over the read",
  "صف تبنٍّ خارج مفردات أحداث الاستخدام المغلقة (0237) أو بمجاميع سالبة — التصدير محجوب",
  "An adoption row outside the 0237 closed event vocabulary, or a negative count — export blocked",
);

function growthAdoptionVocabularyResult(
  rows: readonly GrowthAdoptionRow[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (!TELEMETRY_EVENT_VOCABULARY.includes(row.eventKey)) {
      offenders.push(`${row.module ?? "—"}:${row.eventKey}`);
    } else if (row.events < 0 || row.activeTenants < 0) {
      offenders.push(`${row.module ?? "—"}:${row.eventKey}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "growth.adoption-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف قانون شكل التبنّي (مفاتيح خارج المفردات المغلقة أو مجاميع سالبة): ${offenders.join("، ")}`,
          `Rows violating the adoption shape law (keys outside the closed vocabulary or negative counts): ${offenders.join(", ")}`,
        ),
  };
}

export const growthFeatureAdoptionContract = defineReport({
  id: "growth.feature-adoption",
  version: 1,
  title: bilingual("لوحة تبنّي الميزات", "Feature Adoption"),
  category: "growth",
  plane: "platform",
  description: bilingual(
    "لوحة مشغل المنصة لتبنّي المنتج على أسطول المستأجرين كاملاً: طيُّ أحداث الاستخدام لكل (وحدة، مفتاح حدث) داخل النافذة — عدد الأحداث وعدد المستأجرين النشطين المميزين والخطة المهيمنة عند الحدوث (الأكثر تكراراً، والتعادل لأدنى رمز — قراءة موثقة داخل الدالة) — من سجل القياس المغلق المفردات (0237): أعمدة أبعاد فقط، لا عمود حمولة إطلاقاً؛ الوحدة الفارغة صفٌّ مستقل والغائب يُعرض صادقاً لا يُختلق، والنافذة نصف مفتوحة تغطي يوم النهاية كاملاً",
    "The platform operator's product-adoption board over the whole fleet: the usage-events fold per (module, event key) within the window — the event count, the distinct active tenants, and the dominant plan at occurrence (the most frequent, ties to the lowest code — the reading disclosed inside the function) — from the closed-vocabulary telemetry register (0237): dimension columns only, no payload column at all; a NULL module renders as its own row group and the absent renders honestly, never fabricated; the half-open window covers the to-day in full",
  ),
  parameters: z
    .object({
      from: ISO_DATE,
      to: ISO_DATE,
      locale: LOCALE,
    })
    .refine((params) => params.to >= params.from, {
      message: "to must be on or after from (the inclusive window law)",
    }),
  requiredPermission: "growth.analytics.view",
  dataSources: [
    source(
      "growth",
      "GrowthAdoptionQueriesService.featureAdoptionRead (the 0244 definer fold — erp.growth_feature_adoption_fold over usage_events, the platform-scope UoW read; every figure the definer SQL's own — the DATA-SLOT law; zero parallel computation)",
      ["usage_events"],
      "طي تبنّي الميزات على سجل أحداث الاستخدام عبر دالة المنصة المحكومة",
      "The feature-adoption fold over the usage-events register through the platform-guarded definer function",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["module", "eventKey"],
    measures: [
      { id: "events", kind: "count", source: "usage_events.id" },
      { id: "activeTenants", kind: "count", source: "usage_events.tenant_id" },
    ],
    sorting: [{ by: "module", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [GROWTH_ADOPTION_VOCABULARY],
  run: async (_ctx, params) => {
    const { growthAdoptionQueries } = reportingServices();
    const rows = await growthAdoptionQueries.featureAdoptionRead(
      params.from!,
      params.to!,
    );
    return {
      columns: [
        col("module", "الوحدة", "Module"),
        col("eventKey", "مفتاح الحدث", "Event key"),
        qtyCol("events", "الأحداث", "Events"),
        qtyCol("activeTenants", "المستأجرون النشطون", "Active tenants"),
        col("planKey", "الخطة المهيمنة", "Dominant plan"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: `${row.module ?? "—"}:${row.eventKey}`,
        values: {
          module: row.module ?? "—",
          eventKey: row.eventKey,
          events: row.events,
          activeTenants: row.activeTenants,
          planKey: row.planKey ?? "—",
        },
      })),
      totals: [
        {
          id: "window-events-total",
          label: bilingual(
            `إجمالي الأحداث في النافذة (${params.from} — ${params.to})`,
            `Total events in the window (${params.from} — ${params.to})`,
          ),
          amount: String(rows.reduce((sum, row) => sum + row.events, 0)),
          kind: "sum",
        },
        {
          id: "adoption-pairs-total",
          label: bilingual(
            "أزواج الوحدة والمفتاح النشطة",
            "Active (module, event key) pairs",
          ),
          amount: String(rows.length),
          kind: "sum",
        },
      ],
      assertionResults: [growthAdoptionVocabularyResult(rows)],
      notes: [
        bilingual(
          "النافذة نصف مفتوحة [من، إلى+١) على وقت الحدث بتوقيت UTC — يوم النهاية مغطى كاملاً والحدث الواقع على الحد نفسه مستبعد؛ مفردات أحداث الاستخدام مغلقة بقياس 0237 (أعمدة أبعاد فقط — لا حمولة، لا محتوى مستخدم، بنيةً)؛ الخطة المهيمنة هي غير الفارغة الأكثر تكراراً عند الحدوث والتعادل لأدنى رمز، ولا خطة غير فارغة تُعرض غياباً صادقاً (ذراعا البث الحيّان لا يحملان الخطة — إفصاح W-272)؛ الوحدة الفارغة صفٌّ مستقل — لا صف يُسقط صامتاً",
          "The window is half-open [from, to+1) over occurred_at at UTC — the to-day covered in full, an event at exactly the bound excluded; the usage-event vocabulary is closed by the 0237 CHECK (dimension columns only — no payload, no user content, structurally); the dominant plan is the most-frequent non-null plan_key at occurrence with ties to the lowest code, and a group with no non-null plan renders the honest absent (both live emit arms omit the plan key — the W-272 disclosure); a NULL module renders as its own row group — never a silently dropped row",
        ),
      ],
    };
  },
});
