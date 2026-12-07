# PHASE-057 W-120 (T-05) — THE SCHEDULED DELIVERY — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its own
commit).

## The delivery — THE F-7 CLOSURE (the phase doc's acceptance #2, the audit's
flagship claims-without-code case closed with real code)

- **D-21 — the cron parser declared** (`apps/api/package.json`): `cron-parser`
  at the EXACT lockfile version **4.9.0** (the 056 decimal.js precedent — the
  module was resolved in the store as pg-boss's transitive; the direct
  declaration makes the schedule engine's own dependency explicit; the
  lockfile carries ONLY the importer entry — `pnpm install
  --frozen-lockfile` re-verified clean, zero drift).
- **The delivery templates** (`communication/application/template-catalog.ts`):
  the `analytics.schedule` pair — EMAIL × (ar/en) + WHATSAPP × (ar/en); the
  body carries THE SIGNED ARTIFACT URL + the summary (THE ATTACHMENT HONESTY:
  the 041 outbox is text/plain single-part — verified; the per-channel
  capability flags on the schedule record what each channel's body carried,
  and the fallback is RECORDED in the delivery log).
- **The artifact render** (`analytics/application/schedule-artifact.ts`): the
  builder result adapted onto the reporting module's OWN render envelope (a
  pure projection — the whitelisted columns' bilingual labels verbatim, the
  totals/assertions arrays EMPTY, never fabricated) → the EXISTING renderers:
  CSV (UTF-8 BOM), XLSX (exceljs), PDF (`@erp/ui/print` + Chromium — the
  plan's own letter, "CSV/XLSX via the existing renderers; PDF via the
  `@erp/ui/print` + Chromium pipeline").
- **The store** (`analytics/infrastructure/analytics.store.ts`): the schedules
  register CRUD + **THE CLAIM** (`FOR UPDATE SKIP LOCKED`, the due axis
  advanced AT the claim — a second worker never double-fires) + the honest
  own-transaction marks (`markScheduleRunIsolated`, `storeRunDeliveryIsolated`
  — the bank-feeds 0168 law: the evidence SURVIVES the caller's rollback).
- **The service** (`analytics/application/schedule-service.ts`): the SC-
  numbering (docType `report_schedule`) + the cron/timezone validation at the
  CRUD seams (a malformed expression is refused, never stored) + the re-arm
  on any expression/zone change + `fireSchedule` (run → render → store →
  signed URL → per-recipient × per-channel render-then-enqueue through the
  041 ports, sourceType `REPORT_SCHEDULE` — the caller resolves template +
  locale BEFORE the call; the outbox owns the retry ladder) + the sweep body
  (`runDueSchedules` — per-schedule isolation, the quarantine law for a
  poisoned cron row).
- **THE TAKE-OVER CATCH (self-caught RED by the spec, fixed in the same
  increment, disclosed here)**: the W-118 builder run insert was a plain
  INSERT; a scheduled delivery re-fires the SAME definition with the SAME
  frozen parameters on every tick and hit the `uq_report_runs_tenant_key_
  params` — repaired to the platform's OWN law (the 0020 `upsertRun`
  precedent, its comment verbatim): INSERT-OR-TAKE-OVER — a re-run REPLACES
  its own record (idempotent — artifacts never duplicate); the take-over
  re-links `schedule_id` and clears the prior fire's delivery record.
- **THE 0180 MIGRATION (the in-flight addition law's own dated slot)**:
  `0180_schedule_linkage_repair` — 0177's `fk_report_runs_schedule` carried
  `ON DELETE SET NULL` over the PAIR (schedule_id, tenant_id); the SET NULL
  action nulls EVERY member of the composite and `tenant_id` is NOT NULL —
  the action could NEVER fire (deleting a fired schedule raised 23502).
  Self-caught RED by the spec; repaired with the named-column form
  (PostgreSQL 15+, the platform floor): `ON DELETE SET NULL ("schedule_id")`
  — the linkage unlinks, the run ledger's honest rows survive. The chain
  179 → 180; the manifest + the journal + the migrations-spec pin extend in
  the SAME increment.
- **The sweep job** (`analytics/infrastructure/schedule-delivery-sweep.job.ts`):
  the pg-boss every-minute queue `analytics.report-schedule-sweep` (the 041
  outbox-sweep shape verbatim), per-ACTIVE-tenant `withTenant` scopes, the
  `analytics.self_service` entitlement gate, the degraded-boot registration.
- **The controller** (`analytics/presentation/schedule.controller.ts`): SIX
  session-plane routes on the 0179-seeded `analytics.schedules` key — the
  CRUD + the manual `fire` trigger (the SAME fire path the sweep rides —
  the demo-of-record's own seam). ROUTE_PERMISSIONS 1,444 → 1,450.
- **The module wiring** (`analytics.module.ts`): CommunicationModule
  (OutboxService + TemplateService) + FilesModule (FilesService) imported;
  ScheduleService provided; the sweep registered at init.
- **The DB spec** (`src/__db__/analytics/schedule-delivery.db.spec.ts` — the
  acceptance #2 demo-of-record, SIX specs): (a) the register (SC- numbering +
  the cron/timezone laws + the re-arm) · (b) **THE F-7 CLOSURE END-TO-END** —
  a due schedule fires through the sweep → the run row LINKED to its
  schedule with its artifact (sha256 + the stored object's own bytes + the
  ar-locale CSV with the BOM) → EMAIL AND WHATSAPP dispatched through the
  041 ports and DELIVERED (the SANDBOX end-to-end; the body carries the
  signed URL) → the per-recipient delivery evidence on the run row ·
  (c) **THE RETRY EVIDENCE** — a scripted retryable EMAIL failure requeues on
  the 1-minute backoff floor (attempts + last_error + next_attempt_at) and
  DELIVERS on the next sweep (attempts 2) · (d) **THE ISOLATION LAW** — a
  poisoned parameter snapshot fails its schedule alone with the readable
  error; the healthy schedule in the same batch still fires · (e) **THE
  CLAIM LAW** — the due axis advances AT the claim; a second sweep at the
  same instant double-fires nothing · (f) the PDF path through the print
  pipeline + the capability-flag honesty (emailBodyUrl=false → the body
  carries the platform note, never the signed URL).
- **The fixtures** (`src/__db__/analytics/fixtures.ts`): the recipient user
  (email + phone — BOTH channels) + the tenant's `analytics.self_service`
  entitlement (the sweep's own gate) + the `buildScheduleService` wiring
  over the same app-role services the module rides.
- **DR-035-01 CLOSED WITH CODE** (`docs/decisions/product/DR-035-01-scheduled-reports.md`):
  the record's status flipped from DEFERRED to CLOSED-WITH-CODE at W-120
  with the delivered-surface inventory — the same change (the D-06 law).

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the analytics DB specs (builder + kpi + the F-7 demo-of-record) | 3 files · 17/17 GREEN (the fresh embedded-PG boot applied the chain 1→180 clean) | `gates-w120.log` |
| the identity-flows suite (the route × role checklist over the SIX new routes) | 21/21 GREEN | `gates-w120.log` |
| the api unit battery (incl. the migrations manifest + journal + schema-state pins at 180) | 106 files · 1,341/1,341 GREEN | `gates-w120.log` |
| typecheck + lint @erp/api (forced) | GREEN + GREEN | `gates-w120.log` |
| docs:validate | 35/35 GREEN | the wave envelope (run 2026-12-07 20:47 UTC) |

## The honest catches this wave (self-caught, fixed in the same increment)

1. **The take-over law** — the plain-INSERT run row collided with the
   (tenant, report_key, params_hash) uq on a scheduled re-fire; repaired to
   the 0020 insert-or-take-over precedent.
2. **The 0180 FK repair** — 0177's composite SET-NULL action could never
   fire (tenant_id NOT NULL); the named-column form unlinks only the
   nullable member.
3. **The RLS force-due discipline** — the spec's superuser UPDATE of the due
   axis was silently RLS-filtered (no tenant GUC); the force-due rides the
   ambient app-role transaction (the outbox spec's own precedent).

NEXT (W-121, T-06): THE ALERTS — the eval sweep (cron */5) + the dedupe
windows + the inbox entries (category `analytics`) + the preferences-aware
channel dispatch — acceptance #3.

NOT production approval — تسليم لا قبول.
