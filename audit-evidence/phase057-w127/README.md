# PHASE-057 W-127 (T-12) — THE SAVED VIEWS + THE SCHEDULES/ALERTS BOARDS — evidence envelope

Delivered 2026-12-08 (the standing order honored — this step pushed at
its own completion).

## The delivery — the acceptance #6 demo-of-record (the phase doc §6:
"Saved views (report_views) work on at least three list surfaces and on
any builder report; views are per-user isolated (RLS test) and explicitly
shareable") + the wave ledger's own letter (report_views on 3+ surfaces +
the two boards + NAV_ITEMS 151 → 156 + ⌘K + FALLBACK_CRUMBS):

- **THE API SELF PLANE** — `view-service.ts` + `view.controller.ts` +
  the store's §W-127 (`insertView` · `listViews` — the per-user isolation
  read (own rows + explicitly shared rows ONLY) · `findViewById` ·
  `updateView` · `deleteView`): the routes ride **SESSION_ROUTES 31 → 35
  (POST/GET/PATCH/DELETE /api/v1/analytics/views)** — the notifications
  self-plane pattern (the matrix carries no permission key for self
  resources) with the controller-level feature gate on
  `analytics.self_service` (the workflow/tasks precedent); ROUTE_PERMISSIONS
  **1,473 unchanged** · PUBLIC_ROUTES 19 unchanged; the error filter's
  dated W-127 rows (ViewNotFoundError → 404 · ViewNotOwnedError → 403 ·
  ViewNameExistsError → 409);
- **THE PER-USER ISOLATION + THE OWNERSHIP GATE** (D-10): the list read
  carries the caller's OWN rows plus the surface's explicitly shared rows
  ONLY (the seam's own WHERE); the update/delete ownership gate renders
  an unknown view and another user's PRIVATE view as the IDENTICAL 404
  (an invisible row is a nonexistent row — no existence oracle), while
  another user's SHARED view is the typed 403 (visible, never modifiable);
  the tenant axis is the RLS policy's own (the identity-isolation suite's
  OWN_ROW + MISMATCHED_INSERT proofs re-run this session — 2,376/2,376);
- **THE CLOSED CATALOG AT THE BUILDER SEAM** (the W-124 dashboard law): a
  `builder:<definition id>` surface key must resolve on the definitions
  register (the builder's own typed not-found — a view never pins a dead
  report); a dotted list-surface key is shape-checked only (the 0176
  CHECK re-expressed at the zod seam — additive-only; the DB's own CHECK
  stays the backstop);
- **THE WEB SAVED VIEWS** — `components/saved-views-panel.tsx` on THREE
  list surfaces (`audit.review` on /audit · `platform.audit` on
  /platform/audit · `platform.devices` on /platform/devices — the three
  mature URL-filter surfaces; the panels write the URL ONLY, the filter
  forms + tables stay verbatim renders) + THE BUILDER-REPORT ARM (the
  register's per-definition views act: the named run-parameter sets over
  the structured filter shape, applied through the SAME run endpoint the
  dashboards' widgets ride, the honest untrusted-row narrowing at every
  cast); the shared filter rows are `analytics/views`' own register reads
  through the BFF;
- **THE SCHEDULES BOARD** — `/analytics/schedules` (the SC- register
  verbatim + the pause/resume on the honest PATCH active axis + the fire
  act through the SAME fireSchedule the sweep rides, with the
  per-recipient F-7 delivery-evidence dialog + the delete);
- **THE ALERTS BOARD** — `/analytics/alerts` (the RA- register verbatim —
  the closed-catalog condition + the wire numeric threshold (ADR-0009) +
  the dedupe window + the honest last-fire evidence; the pause/resume +
  the evaluate act through the SAME evaluateAlert the sweep rides + the
  delete);
- **THE SHARES REGISTER BOARD** — `/analytics/shares` (the W-126 boards
  wave's own deferred register: the RS- rows verbatim, the runtime
  EXPIRED reading honest, the revoke act the idempotent terminal, the
  token hash NEVER rendered);
- **THE NAV WAVE (D-19)** — the `analytics` NAV group (the 13th —
  NavGroupId + NAV_GROUP_IDS + NAV_GROUPS after reports) + **NAV_ITEMS
  151 → 156** (builder · dashboards · compare · schedules · alerts on
  the 0179-seeded keys + the `analytics.self_service` flag); ⌘K + the
  sidebar + the mobile tabs consume the registry automatically (OA-04 —
  verified programmatically at the standing counts);
- **THE FALLBACK_CRUMBS** — the three W-122/W-125 analytics entries
  retired (registry-driven now) + the shares register's crumbs-only
  entry (the five-row NAV law — `navAnalytics` dictionary key added);
- **THE I18N** — `analyticsSchedules*/analyticsAlerts*/analyticsShares*/
  analyticsViews*` + `navAnalytics` — 107 keys × AR/EN
  (8,795 → 8,902 = 8,902, parity by both counts);
- **THE DOCS REPAIR (D-0a, the W-115 §0a standing drift)** —
  `docs/handoff/NEXT_ACTION.md` re-pointed at the current truth (the
  PHASE-056 closure + the PHASE-057 wave ledger; it had pointed at the
  PHASE-054 closure since 2026-12-05) with the dated note, +
  `agent-ctx/NEXT_ACTION.md`'s W-127 block prepended;
- **THE TESTS** — the DB spec `views.db.spec.ts` (FIVE: the per-user
  isolation law verified against the DB's own row · the builder surface +
  the closed catalog + the frozen params' verbatim round-trip · the shape
  law at the seam · the ownership gate's identical-404/typed-403 pair ·
  the 4-column unique's honest duplicate refusal) + FIVE component suites
  (the schedules board · the alerts board · the shares register · the
  saved-views panel · the analytics nav rows).

## THE DISCLOSED BFF-204 REPAIR (self-caught, the W-122 repair class)

A null-body status (204) can NEVER carry a JSON body — the Fetch law —
but the passthrough BFF built `NextResponse.json(payload, { status: 204 })`
for EVERY upstream response, which THROWS ("Response constructor: Invalid
response status code 204"). Every upstream 204 (the analytics
reports/schedules/alerts/layout deletes + the share revoke —
W-118/W-120/W-121/W-124/W-126) crashed the route as a 500, and bffFetch
narrowed the empty body into the INTERNAL "empty upstream response"
error — the boards' delete/revoke acts never saw their honest success.
The acts were component-tested with mocked bffFetch, so the class never
surfaced. **The repair**: the BFF passes null-body statuses through with
an EMPTY body (the dated note at the route) + bffFetch short-circuits the
204 to ok (the dated note at the client seam) + the route's own spec
(`lib/__tests__/bff-204.test.ts` — the throwing constructor proof + the
real route handler's empty-204 passthrough + bffFetch's honest 204),
imported through the `@/*` alias now joined to the vitest resolver.

## The honest catches (disclosed, never silent)

- The alerts board's header comment wrote `*/5` — the `*/` closed the
  block comment early; caught by the first forced typecheck (TS1005
  class), fixed in the same increment;
- `store.deleteView` initially read `rows.rows.length > 0` off a bare
  `DELETE` (no rows ride a delete through the driver — the deleteSchedule
  `RETURNING id` precedent); caught RED by the ownership-gate spec's
  delete arm, fixed with `RETURNING id` in the same increment;
- `Math.trunc` in the builder board's limit narrowing — caught by the
  lint gate (the ADR-0009 floating-math ban), replaced with the
  `Number.parseInt` precedent in the same increment.

## The gates at the wave head

| Check | Result |
|---|---|
| the analytics DB specs (embedded PG 16, the chain 181 applied clean) | 8 files · 43/43 (the views spec's FIVE new) |
| the migration manifest (migrations.spec.ts) | 4/4 |
| identity-flows | 21/21 |
| identity-isolation (the report_views OWN_ROW/MISMATCHED_INSERT rows) | 2,376/2,376 |
| the api unit battery | 107 files · 1,347/1,347 |
| typecheck + lint @erp/api (forced) | 0 errors · 0 problems |
| the new component suites standalone | 5 files · 33/33 |
| the full web suite | 88 files · 490/490 (82 · 456 at W-126) |
| typecheck + lint @erp/web (forced) | 0 errors · 0 problems |
| the standing i18n parity | 8,902 = 8,902 (8,795 + 107 × AR/EN) |
| the permissions-drift matrix | 416 = 416 (no new keys) |
| docs:validate | 35/35 |
| ROUTE_PERMISSIONS · SESSION_ROUTES · PUBLIC_ROUTES | 1,473 unchanged · 31 → 35 · 19 (recounted programmatically) |
| NAV_ITEMS · NAV_GROUPS | 151 → 156 · 12 → 13 (recounted programmatically) |

## The scope's honest edges (disclosed, never silent)

- The D-19 letter named `/analytics/kpis` among the five NAV rows; the
  delivered reality is that the KPI surface rides INSIDE the dashboards
  board (W-124 — the tiles + the catalog), so the fifth row carries the
  comparison surface (W-125's shipped page) — no dead nav link; the
  pin-test row set reflects the delivered truth;
- The saved views' dotted list-surface keys are shape-checked (the 0176
  CHECK) — a closed list-surface catalog would hard-code web-route
  knowledge into the API; the surface's own gates own the reachability
  (the view only writes URLs);
- The schedules/alerts boards ship the REGISTER + the manage acts; the
  creation dialogs ride a future owner decision (the API's full CRUD is
  delivered since W-120/W-121 — the boards read + manage, never a
  parallel write path);
- The builder-board views dialog's apply renders the run result inside
  the dialog (the run ledger row rides the SAME endpoint the dashboards
  ride; the board's own preview card stays the picks' own face).

NEXT (W-128, T-13): THE REPORTS + THE DOCS — the +2 contracts D-15 with
ALL PIN SITES + REPORT_CATALOG 146 → 148 + DR-057-01/02 +
ANALYTICS_DATASETS.md + NAVIGATION_MODEL §1.16 + FEATURE_CATALOG + the
standing docs.

NOT production approval — تسليم لا قبول.
