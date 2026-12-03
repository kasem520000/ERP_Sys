# PHASE-054 — W-71 THE TAX CALENDAR + THE OBLIGATIONS TRACKER — the wave's evidence envelope

**Delivered 2026-12-03** (T-07, the acceptance #5 calendar arms — G-08 closed; the standing
order honored — this step pushed at its own completion, on the W-70 head `1e6da33`).

§0a: the remote verified at the wave's open (origin/main = the W-70 head — this session's
own push). The environment carried over from the W-70 session (the pnpm shim · the
warm-store install · the chromium-1248 pair — all disclosed at `phase054-w70/README.md`).

## The wave's delivery (T-07, D-09/D-17 — X-11/G-08)

| Layer | The delivery |
|---|---|
| THE MIGRATION SLOT `0155_tax_notifications_category` (the declared additive slot — the 0118/0123/0131/0143/0154 same-increment precedent) | BOTH CHECKs widened (notifications + notification_prefs): the union 21 → 22 members — `tax` joins WITH this wave's calendar reminder writer (the category widening NEVER ships without its writer); ZERO table delta (the catalog stays 400); the journal + the `migrations.ts` mirror + the spec's last-tag pin 0154 → 0155 in the same increment |
| `inbox-service.ts` (the TS vocabulary) | `NotificationCategory` gains `tax` (the 22nd member — the writer's actual vocabulary, the dated note) |
| `tax-calendar.store.ts` | THE ONLY WRITER of `tax_calendar` + `tax_obligations` (0149): the definition register + the obligation events + THE SWEEP'S OWN READ (the DB-CLOCK law: the band arithmetic derived from CURRENT_DATE INSIDE the SQL, the JOIN's own qualified columns — the ambiguity catch below) |
| `tax-calendar-service.ts` | THE DEFINITION REGISTER (the shape floors typed ahead of the 0149 CHECKs: the jurisdiction char2 · the tax family · the obligation kind · the bilingual titles · the due day 1..28 · the months anchor 0..12 · the reminder lead 1..120 · THE ONE-LIVE FLOOR per (jurisdiction, family, kind)) + THE MATERIALIZATION (idempotent per definition+period — the 0149 uq's own twin; the due date derives from the definition's rule + the period's OWN calendar; the period label derives from the period's own dates) + THE COMPLETION LADDER (G-08: PENDING → COMPLETED with the stamps + the optional filed-declaration link validated typed — a renewal completes without a filing; the terminal rows immutable) + CANCELLED + **THE REMINDER LADDER SWEEP** (the W-60 guarantees pattern: the DISJOINT 30/7/1 bands + THE LEAD GATE — the definition's own reminder lead suppresses the too-early reminders + the deduped inbox records under the `tax` category with the dedupe axes `tax:{obligation}:{band}` — the structural uq_notifications_dedupe law; the seal after the whole pass) |
| The routes (+7) | `GET/POST /tax/calendar/definitions` + `POST .../:id/deactivate` + `GET /tax/calendar/obligations` + `POST .../materialize` + `POST .../:id/complete` + `POST .../:id/cancel` on the 0152-seeded `tax.calendar.view/manage` keys — **ROUTE_PERMISSIONS 1,360 → 1,367 (+7)**, zero new keys — the drift stays 394 |
| `tax-calendar.db.spec.ts` (4 arms) | THE DEFINITION REGISTER (the one-live floor + the due-day shape refusal) + THE MATERIALIZATION (the due-date derivation: the November period + 1 month @ day 20 → 2026-12-20; the period label from the period's own dates; the idempotent replay — never a second row) + **THE REMINDER SWEEP** (the date-robust computed expectations — the W-60 precedent's own law: the spec CANNOT know the wall date; the `tax` category rows verified at the DB itself + the lead gate's own arm + the structural dedupe — the second pass notifies NOTHING) + THE COMPLETION LADDER (the unknown-declaration link refusal + the terminal immutability — both refusals typed + PENDING → CANCELLED + the sweep never fires for a terminal row) |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** | `typecheck.log` |
| lint | **clean 8/8** | `lint-w71.log` |
| docs:validate | **34/34** | `docs-w71.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-w71.log` |
| permissions drift | **394 = 394 — OK** (zero new keys) | `drift-w71.log` |
| ROUTE_PERMISSIONS recount | **1,360 → 1,367 (+7) · SESSION_ROUTES 31 unchanged** | `recount-w71.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,412/2,412 GREEN** (the standing count preserved; the migrations spec's last-tag pin 0154 → 0155 green) | `unit-w71.log` |
| THE DB AFFECTED FOLDERS | **tax + cmms: 32 files · 264/264 GREEN** (the tax family 20 files incl. the new 4 + the cmms family 12 — the categories arm widened 21 → 22 with the dated note) | `db-w71-folders.log` |
| **THE 155-CHAIN FROM ZERO TWICE** | `schema_version=155 · journal=155` → `SCRATCH_STOPPED exit=0` (BOTH runs; [check-rls] OK — 400 catalog tables) | `chain-w71-1.log` + `chain-w71-2.log` |

## The wave's own honest catches (all fixed in the same increment)

1. **The due-month anchor (self-caught):** the first materialization expected 2026-12-20
   from a +0-months anchor on a November-ending period — WRONG: +0 keeps the SAME month
   (2026-11-20, a due date BEFORE the period closes — nonsensical); fixed to the realistic
   +1-month anchor (the month AFTER the period end), all five fixtures re-derived.
2. **The annual period (self-caught):** the first annual arm queried a "FY2026" period —
   the fiscal_periods machinery is MONTHLY by construction (OPENING + 12 REGULAR +
   CLOSING; no annual row); fixed to the year's last REGULAR month (December) with the
   monthly label — the periodLabelOf multi-month branch stays the documented defensive
   derivation.
3. **The JOIN ambiguity (self-caught):** the sweep's read JOINed tax_obligations with
   tax_calendar over the shared unqualified `id` column — ambiguous; fixed with the
   read's own qualified column list.
4. **The ADR-0009 floor (self-caught):** the spec's day-difference used Math.round —
   the lint's no-restricted-properties floor caught it; fixed to the exact whole-midnight
   division (no rounding anywhere).

## The constants at the wave's exit

**the chain 154 → 155 (the category slot — zero table delta) · the catalog 400 unchanged ·
the RLS registry 396 unchanged · the drift 394 unchanged · ROUTE_PERMISSIONS 1,360 →
1,367 (+7) · SESSION_ROUTES 31 · the unit battery 2,412 standing · the DB tax family 19 →
20 files (the calendar spec) + the cmms family 12 · implemented G 70 · INV 38 · BR 108
(G-72's reservation standing until the W-81 flip).**

NEXT: **W-72 — the multi-year statements + the TP extracts (T-08: the multi-year tax
position statements + the transfer-pricing disclosure extracts over the 053 dimension
filters — acceptance #5's statement arms).** NOT production approval — تسليم لا قبول.
