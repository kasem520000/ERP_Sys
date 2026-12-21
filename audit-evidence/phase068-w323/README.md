# PHASE-068 W-323 — PREPAID EXPENSES (T-05, CR-44)

The fifth 068 writer wave (over the W-319 0267 registers + the W-320
allocation-schedule engine + the W-321 deferral-routing precedent, at
the parent head `46cf6cf6`): the supplier-invoice prepaid flag routing
the invoiced amount to the prepaid-asset at posting, the
PREPAID_EXPENSE schedule linkage + the amortization slices' release
plane, and the coverage balance report data. This envelope holds the
wave's own gates log (`gates-w323.log` — every number from a live
same-session run at the delivered tree).

## The delivered flow (bound to the W-319 schema columns + the master plan — disclosed)

**AUTHORING (at supplier-invoice CREATE)** — the prepaid authoring
rides the natural existing surface (the W-321 precedent's exact
supplier-side mirror): the invoice-line fields on
`POST /api/v1/purchasing/supplier-invoices`
(`lines[].isPrepaid` + `lines[].prepaid: { rule, startDate, endDate,
prepaidAccountId, lines? }` — no new authoring route). The W-319
schema (migration 0267 §4) carries only `is_prepaid` +
`prepaid_schedule_id` on the line — **the schedule IS the terms'
persistence** (the schema carries no terms columns; one register row per
prepaid line): for each flagged line the create act authors its linked
schedule through the STANDING `AllocationScheduleService.create` (kind
PREPAID_EXPENSE · amount = THE LINE'S NET · rule + coverage window from
the line's terms · source link `SUPPLIER_INVOICE_LINE` → the
pre-generated uuidv7 line id · **THE POSTING ACCOUNT PAIR** = the
line's OWN expense account [exactly where the non-prepaid posting
would have debited — the release's DR side] → the terms'
prepaid-asset account [the W-322 caller-binds-the-position shape: the
house chart carries no PREPAID purpose, so the authoring binds the
position account explicitly — never a guessed fallback near money]) and
stamps the 0267 §4 pair in the SAME write — ONE ambient transaction
(the invoice [pre-generated id] + its lines + the schedule land together
or not at all). THE FLOORS (all typed, fail-closed, zero residue): the
flag without terms refuses · a prepaid line is an ACCOUNT line without
a GRN link (a stock line rides the inventory revalue + the GRNI-clear
journal — a different shape entirely; a prepaid expense is a
coverage-type account line: insurance, rent, a service period paid in
advance) · the terms without the prepaid-asset account refuse · a
tenant without the `accounting.accrual_engine` entitlement never
authors a prepaid (FeatureNotEntitledError at the service boundary) ·
a foreign-currency prepaid line refuses (the base-currency law — the
amortization slices post at the tenant's base; never a stranded
unamortizable asset).

**ROUTING (at supplier-invoice POST, D-04 held)** — the flagged line's
net amount leaves the settlement journal's expense/inventory legs
ENTIRELY (`if (line.isPrepaid) continue;` in the revalue fold — the
BR-033 tax-stamp integrity still binds it; the AP credit + the VAT
legs are unchanged) and lands in ONE aggregate DEBIT leg per
prepaid-asset account (the J-PRE shape: settlement-plain, the revalue
fold's own per-account aggregation — two flagged lines binding the same
asset account fold into ONE leg; the account rides each line's LINKED
SCHEDULE's credit side, the register's own routing, never a second
account column) — the invoice's OWN `supplier_invoice:post` entry
through the STANDING PostingService (never a forked path, never a
direct journal INSERT; the seam computes and links, it never posts).
The G-08 balance holds by construction: the AP credit covers
totalGross; the revalue + prepaid + VAT debits partition it.

**THE AMORTIZATION PLANE (at supplier-invoice POST, same UoW)** — the
prepaid asset has landed in the journal; the linked PREPAID_EXPENSE
schedules activate (DRAFT → ACTIVE — the period-run's scan plane; a
DRAFT invoice carries no asset, so its schedule never amortizes early).
The typed refusals are the honest floors: at post, a prepaid line
without its stamped link refuses (0267 §4's own shape law) and a
terminal (RETIRED/COMPLETED) linked schedule refuses the whole post
typed (an unamortizable asset never lands) — each rolls the journal
back with it; an already-ACTIVE schedule is the idempotent belt. The
amortization slices themselves (per period **DR the expense account /
CR the prepaid-asset account**, BR-117 exactly-once) remain the W-320
PeriodRunService's own act — **RE-USED, never re-implemented**; the
W-323 verification arm proves the release shape through the standing
engine (the accounts resolved off the register the authoring act bound).

**THE COVERAGE BALANCES READ** (accounting/application/
prepaid-balances-service.ts + infrastructure/prepaid-balances.store.ts
+ presentation/allocation.controller.ts + accounting.module.ts):
`GET /api/v1/accounting/prepaid-balances` — **THE PER-SUPPLIER
COVERAGE BALANCE FOLD** (the prepaid balance Σ scheduled − Σ amortized
· the amortized-to-date · the remaining grid — what amortizes when,
each schedule row carrying its own coverage window; the §6.4
acceptance's own «the coverage balance report tying to the schedule
grid» + the W-330 web board's + the W-331
`accounting.deferred-prepaid-balances` report contract's own data
plane) over the POSTED prepaid supplier-invoice lines' linked
PREPAID_EXPENSE schedules (the flat scan rides `prepaid_schedule_id` +
`si.status = 'POSTED'` over migration 0267 §4's own partial index —
the W-321 deferred twin's probe mirrored; read-only raw SQL through the
ambient tenant wall, the fx-revaluation.store precedent) ·
`?supplierId=` the scan filter · `?limit=` the groups cap. **THE TIE**
— Σ amortized + Σ remaining = the schedule amount EXACTLY, re-proven
per schedule at the read (the W-320 completeness law; an anomaly is the
typed ScheduleGridIncompleteError integrity refusal, never a fabricated
balance report). Money Decimal-exact throughout (ADR-0009).

**ROUTE_PERMISSIONS 1,986 → 1,987** (+1 — the ONE new route above on
accounting.allocation.read + the family flag accounting.accrual_engine;
the dated note at the row [2026-12-21]). SESSION_ROUTES 74 +
PUBLIC_ROUTES 39 UNCHANGED (no public accrual surface). The standing
pin sites re-anchored in the SAME increment: the TWENTY-ONE re-anchored
files (the sixteen ifrs family specs + jofotara + the W-320
allocation-schedule.spec + the W-321 deferred-revenue.spec +
deferral-routing.spec + the W-322 revenue-recognition.spec) — ALL to
1_987 with the dated note prepended; THIS wave's own two specs carry
the twenty-second + twenty-third pins.

## The gates (parsed verdicts — `gates-w323.log`, every number the live CLI output)

- THE NEW SPECS: 2 files, **25 tests GREEN** (prepaid-routing.spec.ts
  19 — the posting shape [the flagged line's net on the prepaid-asset
  DEBIT leg, the revalue fold skipped, the G-08 partition] + the
  linkage [the 0267 §4 pair stamped at create, DRAFT→ACTIVE at post] +
  the floors [the flag without terms · the entitlement gate · the
  foreign-currency refusal · the ITEM/GRN-line floors · the
  unlinked/terminal refusals at post · the unwired-seam construction
  refusal] + the release shape through the standing engine + the
  per-account leg fold · prepaid-expense.spec.ts 6 — the fold [the
  per-supplier grouping, the amortized-to-date, the remaining grid] +
  THE TIE + the typed integrity refusal).
- THE COLOCATED FAMILIES GREEN: purchasing + sales 6 files 79 tests +
  accounting 11 files 150 tests (nothing broken).
- THE RE-ANCHORED PINS GREEN at 1,987: the ifrs family + jofotara
  18 files / 469 tests.
- typecheck EXIT=0 zero errors (tsc --noEmit, the heap-2560 memory law);
  lint zero problems on the twelve touched files (the apps/api cwd,
  the W-302/W-321 precedent).
- The fast CLIs: drift 512 = 512 · id-ledger 0 errors 0 warnings
  (implemented G 87 · INV 45 · BR 116 UNCHANGED — the G-90
  prepaid-amortization-slice claim binds at W-329, D-08) · docs 35/35
  · i18n 12,267 = 12,267 (no web keys this wave — the board rides
  W-330).
- THE FULL UNIT BATTERY (the extra diligence sweep): 193/194 files ·
  2,630 tests GREEN — the ONE failure the pre-existing environmental
  playwright pin drift (zatca-qr-decode, proven at the clean HEAD by
  the W-321 wave's own stash re-run; untouched by W-323).

## The honesty record (the catches — disclosed + repaired + re-proven in the same increment)

- [a] typecheck's first run caught two shapes (the spec's unused mock
  binding; the cross-loop terms narrowing) — repaired, EXIT=0.
- [b] the accounting spec's first seed did not tie (12,000 over a
  3-slice grid) — **the fold's own completeness law refused it typed**,
  which is itself the design working; the fixture re-seeded to the
  honest 3,000-over-Jan–Mar window, the second run green.
- [c] the ROOT eslint surface fires ~20 PRE-EXISTING boundary errors on
  the touched purchasing files (proven at the clean parent HEAD by a
  git-stash re-run — the same errors, zero W-323 lines); the gates'
  lint shape is the apps/api cwd invocation — zero problems.
- No catches in the engine math: the release-shape arm, the posting
  integration, the linkage, and the coverage fold's ties all passed on
  their first runs.

NOT production approval — تسليم لا قبول.
