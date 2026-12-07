# PHASE-057 W-122 (T-07) — THE BUILDER BOARD — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its
own commit).

## The delivery — the web plane begins (D-19's first board)

- **The page** `apps/web/app/[locale]/analytics/builder/page.tsx`: the
  session-gated server page — the datasets catalog + the saved-reports
  register + the session (the `analytics.report_builder` gate for the
  manage acts); the 401 redirect + the 403 ErrorState + the retry affordance
  (the payment-links-board conventions verbatim).
- **The board** `apps/web/components/analytics-builder-board.tsx`: the
  governed-dataset picker + THE STRUCTURED PICKS (dimensions/measures
  checkboxes + the filter rows — filter/operator/value, never a SQL text
  field — THE RAW-SQL BAN AT THE UI, the acceptance #1 law's own face) +
  the chart-type ladder (table/bar/line/pie/pivot/kpi) + the row limit +
  THE LIVE PREVIEW (POST `analytics/query` — the same whitelist + OA-06
  budget the server owns; the result rows render VERBATIM with the honest
  duration/cost/row-count line — the DATA-SLOT law) + the saved register
  (the RD- rows verbatim, mono identifiers dir=ltr) + the create dialog +
  the delete confirm.
- **The api-types** (`apps/web/lib/api-types.ts`):
  `AnalyticsDatasetView` + `AnalyticsQueryResultView` +
  `ReportDefinitionView` (the wire envelopes the W-118 controller owns).
- **The i18n** (`apps/web/i18n/dictionaries.ts`): the
  `analyticsBuilder*` block — 51 keys × AR/EN, parity by both counts (the
  typed Record + the runtime assertDictionaryParity, the standing
  discipline).
- **The FALLBACK_CRUMBS entry** (`analytics/builder` — the reports group):
  the PHASE-020 sync-screens precedent (crumbs only; the sidebar stays
  registry-driven — the analytics NAV group + NAV_ITEMS 151 → 156 land at
  W-127 with the remaining boards).
- **The component tests**
  (`apps/web/components/__tests__/analytics-builder-board.test.tsx`, FIVE
  specs — the payment-links-board pattern): the register renders VERBATIM
  (the RD- rows, mono identifiers) · THE RAW-SQL BAN AT THE UI (the
  preview POST body carries the structured picks only — the dataset + the
  picked ids; the rows render verbatim) · THE CREATE ACT (the exact picks
  body; the row joins the register) · THE TYPED REFUSAL (the
  unknown-dimension floor's localized wording) · THE AR PARITY
  (Arabic-first rendering).

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the builder board's component tests | 5/5 GREEN | `gates-w122.log` |
| the full web suite (i18n parity + every standing component test) | 78 files · 433/433 GREEN | `gates-w122.log` |
| typecheck + lint @erp/web (forced) | GREEN + GREEN | `gates-w122.log` |

NEXT (W-123, T-08): THE PIVOT PACK — the cross-tab renderer + the free
drill-down (the dataset's declared join-graph hierarchy) + the
drill-through to the source documents.

NOT production approval — تسليم لا قبول.
