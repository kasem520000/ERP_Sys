# PHASE-057 W-121 (T-06) — THE ALERTS — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its
own commit).

## The delivery — the acceptance #3 demo-of-record (D-07)

- **The 041 vocabulary widens (the same-increment law)**: `analytics` joins
  `PREFERENCE_MODULES` (the code-side matrix vocabulary — the DB-side
  categories already carried it from 0177 §5, the cmms-schema standing
  proof's enumeration; the 0099 hr precedent) and `REPORT_ALERT` joins the
  dispatcher's `sourceType` union (the outbox vocabulary already admitted it).
- **The channel-declaration law (self-caught RED by the spec, fixed in the
  same increment)**: the first pass let the dispatcher fire EVERY matrix-on
  channel — an alert declaring `IN_APP` only would still send EMAIL (the
  code default). Repaired with the ADDITIVE `onlyChannels` filter on
  `dispatchUserNotification` (the 041 surface, optional, absent → the
  standing behavior): a channel fires only when BOTH the alert declares it
  AND the recipient's consent matrix enables it.
- **The alert templates** (`communication/application/template-catalog.ts`):
  the `analytics.alert` pair — EMAIL × (ar/en) + WHATSAPP × (ar/en); the
  body carries THE BREACH READING (the measured value × the threshold × the
  operator's localized phrase) + the honest as-of stamp.
- **The store** (`analytics/infrastructure/analytics.store.ts`): the alerts
  register CRUD + the honest fire record (`markReportAlertFiredIsolated` —
  last_fired_at + last_value written ON FIRE ONLY, never a fabricated
  heartbeat, in its own transaction surviving the caller's rollback).
- **The service** (`analytics/application/alert-service.ts`): the RA-
  numbering (docType `report_alert`) + THE CLOSED-CATALOG LAW (unknown
  dataset/measure/filter refused typed at the CRUD seams — the W-116
  assembly law carried) + `evaluateAlert` (the dataset's OWN aggregation
  through the executor — the DATA-SLOT law; the breach test through
  `@erp/domain-core` Decimal — ADR-0009, never binary floats; THE DEDUPE
  LAW — a breach inside the window NEVER re-fires; THE FIRE — ONE inbox
  entry via `InboxService.record` (category `analytics`, the 0177 widening;
  the dedupe key also closes the dispatcher's IN_APP arm through the
  `ON CONFLICT (tenant_id, dedupe_key) DO NOTHING` — exactly one row per
  fire) + the per-user channel notifications through the preference-aware
  dispatcher (sourceType `REPORT_ALERT`, the alert's channel set ∩ the
  recipient's matrix)) + the sweep body (`evaluateAllAlerts` — per-alert
  isolation, one failure never kills the batch).
- **The eval sweep job**
  (`analytics/infrastructure/report-alert-eval-sweep.job.ts`): the pg-boss
  every-5-minutes queue `analytics.report-alert-eval-sweep` (the
  scorecard-sweep shape), per-ACTIVE-tenant `withTenant` scopes, the
  `analytics.self_service` entitlement gate, the degraded-boot registration.
- **The controller** (`analytics/presentation/alert.controller.ts`): SIX
  session-plane routes on the 0179-seeded `analytics.alerts` key — the CRUD
  + the manual evaluation trigger (the same eval path the sweep rides).
  ROUTE_PERMISSIONS 1,450 → 1,456.
- **The module wiring** (`analytics.module.ts`): NotificationsModule joins
  (InboxService) + AlertService provided on PreferencesService + the sweep
  registered at init.
- **The DB spec** (`src/__db__/analytics/alerts.db.spec.ts` — the
  acceptance #3 demo-of-record, SIX specs): (a) the register (the RA-
  numbering + the closed-catalog laws) · (b) **THE BREACH FIRES** — the
  inbox entry (the `analytics` category) + the EMAIL AND WHATSAPP channel
  notifications (the WhatsApp leg gated by the recipient's OWN matrix cell
  enabled in the spec — the code default is off, the preference-aware law)
  + the honest fire record (last_fired_at + the measured 250.0000) + the
  SANDBOX end-to-end delivery of both channel rows · (c) **THE DEDUPE
  LAW** — the same breach inside the window DEDUPED (no second inbox row,
  no heartbeat write); outside the window (the service's own `now` axis)
  it fires again · (d) **NO BREACH, NO FIRE** — last_fired_at stays null ·
  (e) **THE ISOLATION LAW** — a poisoned alert (the required-filter
  refusal at run time) reports EVAL_FAILED alone; the healthy alert in the
  same batch still fires · (f) the operator ladder mirror.
- **The fixtures** (`src/__db__/analytics/fixtures.ts`): the recipient's
  ACTIVE membership in the dedicated tenant (the dispatcher's own join —
  the 041 preference matrix resolves per-tenant) + `buildAlertService`
  over the same app-role services the module rides.

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the analytics DB specs (builder + kpi + schedules + the alerts demo-of-record) | 4 files · 23/23 GREEN | `gates-w121.log` |
| the identity-flows suite (the route × role checklist over the SIX new routes) | 21/21 GREEN | `gates-w121.log` |
| the api unit battery | 106 files · 1,341/1,341 GREEN | `gates-w121.log` |
| typecheck + lint @erp/api (forced) | GREEN + GREEN | `gates-w121.log` |
| docs:validate | 35/35 GREEN | the wave envelope (run 2026-12-07 21:02 UTC) |

## The honest catches this wave (self-caught, fixed in the same increment)

1. **The channel-declaration law** — the dispatcher's matrix-default arms
   fired channels the alert never declared; the additive `onlyChannels`
   filter restores the alert's own declaration ∩ the recipient's consent.
2. **The doc-comment trap** — the `*/5` cadence inside a block comment
   terminated it (typecheck RED, fixed by rephrasing).
3. **The ADR-0009 lint catch** — `Math.floor` on the epoch-minute arithmetic
   replaced with exact integer arithmetic (`(ms - ms % 60_000) / 60_000`).
4. **The CHECK-aware spec** — pushing `last_fired_at` backwards violates
   `ck_report_alerts_fired_shape` (last_fired_at >= created_at); the
   window-elapse proof rides the service's own `now` axis instead.

NEXT (W-122, T-07): THE BUILDER BOARD — `/analytics/builder` (picker,
filters, groupings, chart type, live preview; i18n) — the web plane begins.

NOT production approval — تسليم لا قبول.
