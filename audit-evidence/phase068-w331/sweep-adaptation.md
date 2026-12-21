# PHASE-068 W-331 — THE SWEEP ADAPTATION (the disclosed diff vs the W-315 sweep)

The W-331 full DB sweep rides the W-315 harness verbatim with the disclosed
adaptations below. The source: `audit-evidence/phase067-w315/run-part.sh` +
`parts.json` (93 parts) + `sweep-w315.sh` (the master driver) +
`chain-from-zero-w315.mjs`. The W-331 versions live in THIS envelope
(`audit-evidence/phase068-w331/`): `run-part.sh` + `parts.json` (109 parts) +
`sweep-w331.sh` + `chain-from-zero-w331.mjs`.

## 1. The parts list (93 → 109 keys)

### 1a. Every 067 part RETAINED with its live spec paths — 93 keys, ZERO diffs

All 93 W-315 keys are carried over byte-identical (the same name → the same
file list). Verified at this tree: every file of every retained part exists
(a python walk of parts.json against the tree — zero missing), and the union
covers 495 of the 501 live `src/__db__/**/*.spec.ts` files (the six
uncovered are exactly the 068-authored DB specs — the e-parts below).

### 1b. THE TEN 068 standing-set parts (Phase 0 — one per writer suite, the
W-315 "Phase 0 standing set" pattern)

The 067 Phase 0 ran its 38 standing DB suites INLINE in the driver with
`pnpm test:db`. The 068 writer waves' own batteries are (mostly) UNIT specs
under `src/modules/**/__tests__/` — files the DB config's include filter
(`src/__db__/**`) would silently skip ("No test files found" — a structural
dead end, never a verdict). Per the W-331 dispatch's own letter ("the
standing-set standalone parts … one part per 068 writer suite") these ride
parts.json as parts and Phase 0 runs them through the lane-aware run-part.sh
(the one structural runner extension, §3 below). One part per writer wave
W-320…W-329, each carrying the wave's own battery as its gates log ran it
(the unit spec(s) + the DB twin where the wave authored one — the DB twins
ALSO run as their own e-parts inside the chunk sweep, the 067 standing-then-
chunk double-run law verbatim):

| Part | Wave | Files (provenance: the wave's own gates log) |
|------|------|----------------------------------------------|
| `w320-allocation-schedule` | W-320 | `src/modules/accounting/__tests__/allocation-schedule.spec.ts` (the 31-test allocation engine battery) |
| `w321-deferred-revenue` | W-321 | `src/modules/accounting/__tests__/deferred-revenue.spec.ts` + `src/modules/sales/__tests__/deferral-routing.spec.ts` (the wave's two-battery shape: the accounting balances battery + the sales routing battery) |
| `w322-revenue-recognition` | W-322 | `src/modules/accounting/__tests__/revenue-recognition.spec.ts` |
| `w323-prepaid-expense` | W-323 | `src/modules/accounting/__tests__/prepaid-expense.spec.ts` + `src/modules/purchasing/__tests__/prepaid-routing.spec.ts` |
| `w324-accrual-auto-reversal` | W-324 | `src/modules/accounting/__tests__/accrual-auto-reversal.spec.ts` + `src/__db__/accounting/accrual-auto-reversal.db.spec.ts` (unit + the embedded-PG pair battery) |
| `w325-recurring-invoices` | W-325 | `src/modules/sales/__tests__/recurring-invoices.spec.ts` + `src/__db__/sales/recurring-invoices.db.spec.ts` |
| `w326-standing-orders` | W-326 | `src/modules/sales/__tests__/standing-orders.spec.ts` + `src/__db__/sales/standing-orders.db.spec.ts` |
| `w327-subscription-depth` | W-327 | `src/modules/crm/__tests__/subscription-depth.spec.ts` (unit only — the rating floor/escalation/renewal battery; the wave's DB-side proof was the standing-orders.db harness-health counter-proof + the chain harness, and the subscription DB surface rides the full-AppModule trio's DB specs) |
| `w328-contract-balances` | W-328 | `src/modules/crm/__tests__/contract-balances.spec.ts` + `src/__db__/crm/contract-balances.db.spec.ts` |
| `w329-accrual-goldens` | W-329 | `src/__db__/accounting/accrual-goldens.db.spec.ts` + `src/__db__/isolation/accrual-family-rls.db.spec.ts` (the goldens writer's own two DB specs — DB-lane only) |

### 1c. THE SIX 068 e-PARTS (e46–e51 — one per 068-authored DB spec file,
continuing the 067 e-sequence, ordered by wave chronology the e36–e45 way)

Enumerated from `git log --diff-filter=A --name-only f9002eef..9613ca12 --
'apps/api/src/__db__/'` (the six files) + the W-319…W-330 evidence envelopes'
spec lists (the same six — every other 068 DB-facing change was an EXTENSION
of a standing spec: the W-319 A1–A10 +256 extension rides
`src/__db__/isolation/identity-isolation.db.spec.ts` [chunk-smoke, standing],
the W-324 close-checklist REVIEW item rides
`src/__db__/accounting/closing-checklist.db.spec.ts` [chunk-a1, standing],
the W-327/W-330 report-contract re-pins ride the standing reporting-family
specs, and the full-AppModule trio `crm/contracts` + `crm/billing` +
`crm/deferral` is standing in chunk-a4 — no new e-part for any of them):

| Part | Wave | File | The standing count at its wave's gates |
|------|------|------|----------------------------------------|
| `e46-accrual-auto-reversal` | W-324 | `src/__db__/accounting/accrual-auto-reversal.db.spec.ts` | 3/3 |
| `e47-recurring-invoices` | W-325 | `src/__db__/sales/recurring-invoices.db.spec.ts` | 3/3 (the idempotency law at the real floor) |
| `e48-standing-orders` | W-326 | `src/__db__/sales/standing-orders.db.spec.ts` | 3/3 (the release discipline + exactly-once at the real floor) |
| `e49-contract-balances` | W-328 | `src/__db__/crm/contract-balances.db.spec.ts` | 4/4 |
| `e50-accrual-goldens` | W-329 | `src/__db__/accounting/accrual-goldens.db.spec.ts` | 8/8 (the five goldens' DB pins over real PostgreSQL 16) |
| `e51-accrual-family-rls` | W-329 | `src/__db__/isolation/accrual-family-rls.db.spec.ts` | 7/7 (the cross-tenant arms for the SEVEN 068 tables — JOURNAL_RULES note 34's closing law) |

**The coverage closes at 501/501**: 495 (the retained 067 union) + 6 = every
live `src/__db__` spec file exactly once in the chunk sweep, plus the TEN
standing batteries standalone-first.

**Total parts.json keys: 109** = 93 retained (18 a-chunks + 3 b + 2 c + 4 d +
chunk-smoke + e1–e45 + the 20 isolates) + 10 standing (w320–w329) + 6 e-parts
(e46–e51). Phase 3's chunk list: 99 parts (chunk-smoke + 27 a/b/c/d chunks +
e1–e51 + e1-pos-retail/e2-ux-foundation inside the e-run).

## 2. The chain head — 271, rendered LIVE

`sweep-w331.sh` derives `CHAIN_N` from
`apps/api/migrations/meta/_journal.json` at sweep start (the W-315 discipline
— never a hardcoded stale-number copy). At this tree the journal holds **271
entries** (the W-319 four-slot tail 0267…0270 + the W-327 0271 escalation
slot). THE CHAIN PART: `chunk-smoke` carries `src/__db__/migrations.db.spec.ts`
(the migrations re-apply + the `MIGRATIONS`-manifest parity assertion — the
manifest tail pinned at `0271_subscription_escalation`, verified live at this
tree) alongside the A1–A10 generated tenancy suite (the W-319 extension
covering the SEVEN 068 tables — the re-proof incl. every new table) +
`platform-isolation.db.spec.ts`. No re-anchoring was needed: the 0271 slot's
pin landed at W-327 with the writer.

## 3. run-part.sh — the ONE structural extension (the lane-aware invocation)

Everything verbatim from the W-315 runner: the `EVID` path (→
`audit-evidence/phase068-w331` — the only change the 067 adaptation itself
made), the W-170 verdict law (the parsed summary NEVER the exit code alone),
the failure tokens (Test Files/Tests failed · Unhandled Error), the skip
floor. THE ONE EXTENSION (required by this sweep's own part list, §1b): the
runner splits the part's files by lane — files under `src/__db__/` run
`pnpm test:db` (the 99 DB-lane parts take this path VERBATIM, log
`db-$PART.log` exactly as 067), files outside run `pnpm test` (the unit
config). A part carrying BOTH lanes (w324/w325/w326/w328) runs the two
invocations sequentially into ONE log with `[lane: db]`/`[lane: unit]`
markers (log `unit-$PART.log` — never a "db-" name on a unit battery); the
verdict parses the COMBINED log (every summary line must be green). One
added floor: "No test files found" in a log is RED (summary=3) — the
include-filter trap can never silently pass.

## 4. sweep-w331.sh — the driver diff summary (vs sweep-w315.sh)

- The envelope/progress paths: `phase067-w315`/`progress-w315.log` →
  `phase068-w331`/`progress-w331.log`.
- The chain head 266 → 271 (rendered LIVE, §2); the start line's catalog head
  528 → 535.
- The chain harness: `chain-from-zero-w315.mjs` → `chain-from-zero-w331.mjs`
  (port base 16095 → **16125** — the collision-avoidance ladder's next rung:
  W-203 16015 · W-205 16025 · W-226 16035 · W-230 16045 · W-244 16055 ·
  W-264 16065 · W-282 16075 · W-298 16085 · W-302/W-315 16095 · W-319 16105 ·
  W-327 16115 · **W-331 16125**, runs 1/2 → 16126/16127).
- PHASE 0 re-authored (§1b): the 067 Phase 0's inline `pnpm test:db` loop
  over its 38 standing DB suites → the TEN 068 writer-suite PARTS through
  run-part.sh (the 068 writer waves' batteries are unit specs the inline DB
  invocation cannot run; the W-315 Phase 0's own standing-*.log naming is kept
  as `unit-wNNN-*.log`/`db-wNNN-*.log` by the lane-aware runner).
- PHASE 1 (the pre-isolation mandate): the TWENTY standing isolates,
  unchanged verbatim.
- PHASE 2 (the chain-from-zero ×2): the harness swap + the live 271 head
  (the verification block is the W-327 head's own 271-head proof re-pinned —
  W-328…W-331 authored ZERO migration slots).
- PHASE 3 (the chunked sweep): the 067 part list retained + the SIX 068
  e-parts appended (e46–e51) — 93 → 99 chunk-list parts.
- Everything else verbatim: the strict sequential structure (the
  shared-state-file law — never two DB runs concurrently), the verdict law
  (every verdict from run-part.sh's parsed summary), the failed-parts
  collection, the closing note that the unit/CLI battery + typecheck + lint
  are the wave's parts 4–6 (NOT this script's scope).

## 5. chain-from-zero-w331.mjs — the harness diff

The W-327 harness (`audit-evidence/phase068-w327/chain-from-zero-w327.mjs` —
the live 271 head's own proof) re-based: the port base 16115 → **16125**, the
data-dir tag `erp-w327-chain-` → `erp-w331-chain-`, the header (the
adaptation note + the ladder). The verification block VERBATIM: applied ===
journalCount === schema_version === **271** · the 0271 escalation columns 7/7
+ the FIVE CHECKs + the partial index · the 0270 grants block
(permissions_total=**512** · nine_keys=9 · owner=9 · accountant=9 · sales=4 ·
viewer=2 · platform_admin=0) · the THREE family flags (starter=[] ·
business=3 · enterprise=3 — `accounting.accrual_engine` +
`sales.recurring_billing` + `sales.subscriptions_depth`) · the SEVEN 068
family tables 7/7 · the ENTITY_CATALOG live-derived expected count (**535**)
· check-rls exit 0 with the same `535 catalog tables` line · SCRATCH_STOPPED.

## 6. THE SMOKE (run at this stage — the infrastructure proven, NOT the sweep)

All three runner paths proven, every verdict from the parsed summary:

- `bash run-part.sh w320-allocation-schedule` (the first standalone part — a
  small writer suite, unit lane): `unit-w320-allocation-schedule.log` —
  Test Files 1 passed (1) · Tests **31 passed (31)** ·
  `EXIT=0 VERDICT=GREEN(exit=0 summary=0)`.
- `bash run-part.sh e50-accrual-goldens` (the DB lane, the 067-verbatim
  path — the embedded PG16 boot): `db-e50-accrual-goldens.log` — Test Files
  1 passed (1) · Tests **8 passed (8)** · `EXIT=0 VERDICT=GREEN(exit=0
  summary=0)`.
- `bash run-part.sh w324-accrual-auto-reversal` (the mixed lane — both
  invocations, one log): `unit-w324-accrual-auto-reversal.log` —
  `[lane: db]` Tests 3 passed (3) + `[lane: unit]` Tests **18 passed (18)** ·
  `EXIT=0 VERDICT=GREEN(exit=0 summary=0)`.

The full sweep is NOT run here — the next agents run the parts in batches
(the W-331 stage-2 sequence), per the wave's own instruction.
