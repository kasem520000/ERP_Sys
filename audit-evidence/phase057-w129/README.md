# PHASE-057 W-129 (T-14) — THE FULL LOCAL GATES — evidence envelope

Delivered 2026-12-08 (the standing order honored — this step pushed at its
own completion). The wave's own logs, this session's own runs. §0a first:
the remote verified — `main @ 2648947` = the W-128 head (local = remote;
the working tree carried only this wave's catches + this envelope at
commit time).

**THE FRESH-ENVIRONMENT RECOVERY (the 056 §0a / W-115 §0a class, disclosed
in full, THIRD occurrence):** the sandbox environment was purged between
sessions again — the previous clone gone, `/workspace` unwritable under the
`z` user, node_modules gone, the playwright browser cache gone, the pnpm
shim gone. The recovery, executed before this wave's first line: the fresh
clone to `/home/z/ERP_Sys_work` on the owner's credentials → `corepack
enable --install-directory ~/.local/bin` (the pnpm shim at
`~/.local/bin`, the standing recall's own path) + `corepack prepare
pnpm@9.15.9 --activate` (the packageManager pin honored) → `pnpm install
--frozen-lockfile` (clean, 22.4s, zero lockfile drift) → `npx playwright
install chromium` (the fresh container lacked the chromium binary — the
W-115 environmental class). Every DB-suite invocation this session ran with
`~/.local/bin` on PATH (the drizzle-kit spawn's own law).

## THE PRE-ISOLATION MANDATE (honored — the isolates standalone FIRST)

The THIRTEEN standing isolates + **THE THREE PHASE-057 CANDIDATES** (the
scheduled-delivery sweep · the alert-evaluation sweep · the KPI-snapshot
sweep — this phase's own specs, standing for the W-130 closure's promotion
review), each standalone on its own fresh embedded-PG boot (the 181-chain
applied clean on every boot) before any heavy envelope:

| Isolate | Result | Log |
|---|---|---|
| soak | GREEN | `db-isolate-soak.log` |
| fcm | GREEN | `db-isolate-fcm.log` |
| email | GREEN | `db-isolate-email.log` |
| cmms sweep | GREEN | `db-isolate-cmms-sweep.log` |
| quality calibration sweep | GREEN | `db-isolate-quality-sweep.log` |
| trade expiry sweep | GREEN | `db-isolate-trade-sweep.log` |
| workflow escalation sweep | GREEN | `db-isolate-workflow-sweep.log` |
| treasury guarantees sweep | GREEN | `db-isolate-guarantees-sweep.log` |
| tax obligation-reminder sweep | GREEN | `db-isolate-tax-sweep.log` |
| webhook delivery retry sweep | GREEN | `db-isolate-webhook-sweep.log` |
| store-order import sweep | GREEN | `db-isolate-store-import.log` |
| carrier tracking poll sweep | GREEN | `db-isolate-carrier-poll.log` |
| bank-feed fetch sweep | GREEN | `db-isolate-bank-feed-fetch.log` |
| **the report-schedule delivery sweep (the 057 candidate — THE F-7 PROOF)** | GREEN | `db-isolate-schedule-delivery-sweep.log` |
| **the alert evaluation sweep (the 057 candidate)** | GREEN | `db-isolate-alert-eval-sweep.log` |
| **the KPI snapshot sweep (the 057 candidate)** | GREEN | `db-isolate-kpi-snapshot-sweep.log` |

**THE F-7 PROOF OF RECORD (acceptance #2's demo-of-record, standalone this
wave):** `db-isolate-schedule-delivery-sweep.log` — 6/6 GREEN, the (b) arm
the end-to-end closure: a due schedule fires through the sweep → the run
row LINKED to its schedule with its artifact (sha256 + the stored object's
own bytes + the ar-locale CSV with the BOM) → EMAIL AND WHATSAPP dispatched
through the 041 ports and DELIVERED → the per-recipient delivery evidence
on the run row; the (c) arm the retry evidence (requeue on the 1-minute
backoff floor, DELIVERED on the next sweep).

## THE TWO HONEST CATCHES (the sweep's own — caught, fixed in the same increment)

1. **THE API-KEY-LIFECYCLE MATRIX PIN** (the W-113 catch's own class,
   exactly): the chunk-a2 run was RED — the spec pins the seeded
   permissions matrix at **410** (the PHASE-056-era count, flipped at
   W-113) while the matrix is **416** (the 0179 grants block's six
   `analytics.*` keys at W-117); the scope-label law left the spec
   unexercised in a full-sweep context since its wave. Fixed in the same
   increment (the pin 410 → 416 with the dated note); the chunk re-run
   GREEN at the same path.
2. **THE SHARED-TENANT FISCAL-YEAR COLLISION (THE HEADLINE CATCH — a
   latent cross-fixture interaction the 057 chunk boundaries surfaced for
   the first time)**: the chunk-a12 run was RED —
   `projects-wbs.db.spec`'s `setupProjectsFixture` refused with
   `FiscalYearOverlapError: FY2026 overlaps an existing year's REGULAR
   periods`. THE ROOT CAUSE: `quality/fixtures.ts` (the quality posting
   world, `TENANT_QUALITY = 5a5a5a5a-…`) and `projects/fixtures.ts`
   (`TENANT_PJW = 5a5a5a5a-…`) ride **THE SAME tenant id** by design (the
   shared-tenant substrate convention), and each creates its OWN fiscal
   year over the SAME 2026 window under a DIFFERENT name (`FY2026-QL` vs
   `FY2026`) — the name-keyed idempotent lookup missed the window-twin
   and the overlap guard refused. The specs always coexisted because NO
   prior chunking ever put the two worlds in one process; the 9 new
   analytics spec files shifted the alphabetical boundaries and the two
   worlds landed in chunk-a12 together (vitest's own execution order ran
   the quality posting world first). THE FIX: window-aware reuse in BOTH
   fixtures (the same law, symmetric — never a one-sided patch): an
   existing year covering 2026 serves the posting substrate (the specs
   pin only the window's OPEN REGULAR periods, never the year's NAME —
   verified: `periodIds` is exported but no spec consumes it; the quality
   world's posting dates resolve by window, not name). Both directions
   re-proven GREEN standalone (projects+quality one process 26/26 ·
   projects+quality+quality-goldens 35/35) + the chunk re-run GREEN at
   the same path.

**THE ONE HONEST FLAKE — REPAIRED AT THE ROOT (disclosed; one better than
the W-113 re-prove-only precedent)**: the chunk-b1 run was RED on
`workflow-deeplink-tasks.db.spec` (e) THE TAMPER REFUSAL — the arm swaps
the token's last two characters, and base64url signatures collide there
1/16 of the time: the swap becomes a no-op, the "tampered" token verifies
as the ORIGINAL, and the arm fails (the standalone re-run drew a different
token and was GREEN — 17/17). THE ROOT-CAUSE REPAIR (fixed in the same
increment, never a re-prove-only): the tamper is now a GUARANTEED mutation
(the final character becomes a character it definitively is not) — the
forged-signature intent unchanged, the no-op path impossible. The chunk
re-run GREEN at the same path.

## THE FULL DB SWEEP (every part on its own fresh embedded-PG boot = the full 181-chain from zero)

**36 parts · 388 files · 5,525/5,525 GREEN** — the chunking plan
`parts.json` (the W-95/W-113 boundaries re-derived for the 057 file
count: chunk-smoke + 19 alphabetical 20-file chunks (a1…a18 + b1) + the
16 isolates (the THIRTEEN standing + the three 057 candidates)), every
part's file count verified against the plan, every log its own boot:

| Part | Files | Tests | Part | Files | Tests |
|---|---|---|---|---|---|
| chunk-smoke | 3 | 2,395 | chunk-a10 | 20 | 171 |
| chunk-a1 | 20 | 188 | chunk-a11 | 20 | 167 |
| chunk-a2 | 20 | 146 | chunk-a12 | 20 | 178 |
| chunk-a3 | 20 | 178 | chunk-a13 | 20 | 204 |
| chunk-a4 | 20 | 143 | chunk-a14 | 20 | 157 |
| chunk-a5 | 20 | 156 | chunk-a15 | 20 | 172 |
| chunk-a6 | 20 | 190 | chunk-a16 | 20 | 140 |
| chunk-a7 | 20 | 115 | chunk-a17 | 20 | 158 |
| chunk-a8 | 20 | 105 | chunk-a18 | 20 | 213 |
| chunk-a9 | 20 | 140 | chunk-b1 | 9 | 111 |
| the 16 isolates | 16 | 98 | **TOTALS** | **388** | **5,525** |

**THE RLS MATRIX A1–A10 × 8 (the D-18 proof re-proven at the gates):**
`chunk-smoke`'s identity-isolation generated attack suite iterates the
TENANT_TABLES_REGISTRY at **395 tables** (387 + the EIGHT analytics tables
at W-117: report_definitions · report_views · report_shares ·
dashboard_layouts · report_schedules · report_alerts · kpi_definitions ·
kpi_snapshots) — 2,395 tests GREEN including every analytics table's A1
(no-GUC reads fail closed) through A10 (union/CTE shapes confined) + the
platform-isolation mirror + the migrations state spec.

## The wave's battery (every log this folder, this session's own runs)

| Check | Result | Log |
|---|---|---|
| **THE 181-CHAIN FROM ZERO TWICE** | `CHAIN_181_APPLIED — schema_version=181 · journal=181` → `catalog tables=417 · analytics 8/8` → `[check-rls] OK — 420 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs; the runner `chain-from-zero-w129.mjs` kept in the envelope) | `chain-from-zero-1.log` + `chain-from-zero-2.log` |
| **THE FULL UNIT BATTERY (8/8)** | **254 files · 2,677/2,677 GREEN** (api 107·1,347 · web 88·490 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the 057 delta from W-113's 241·2,591: api +2·+24 · web +11·+62, the five boards + the pivot/comparison/views components) | `unit-battery-w129.log` |
| typecheck (turbo `--force`, 0 cached) | **8/8 clean** | `typecheck-w129.log` |
| lint (turbo `--force`, 0 cached) | **8/8 clean** | `lint-w129.log` |
| the api package re-proven after the wave's catches | typecheck + lint both clean at the FINAL head | `typecheck-api-final-w129.log` + `lint-api-final-w129.log` |
| depcruise | **clean — 2,699 modules · 20,490 dependencies** | `depcruise-w129.log` |
| i18n AR/EN parity + mobile | **8,902 = 8,902 · mobile 371 = 371 (100%)** | `i18n-parity-w129.log` |
| tokens + contrast + manifests | **OK · all §16 pairs AA · 13/13 valid** | `tokens-contrast-w129.log` + `manifests-w129.log` |
| docs:validate | **35/35** | `docs-validate-w129.log` |
| id-ledger + the self-test | **0 errors (implemented G 74 · INV 41 · BR 108) · ALL 14 PROBES OK** | `id-ledger-w129.log` |
| permissions drift | **416 = 416** (the 0179 six landed) | `permissions-drift-w129.log` |
| capabilities + the shells | **agree · desktop PASS · mobile PASS** | `capabilities-w129.log` |
| the boundary + the negative proofs | **PASS · all four UI rules · the i18n drift fixture** | `boundary-w129.log` |
| history-secrets | **0 violations · 12,219 allowlisted fixture hits** | `history-secrets-w129.log` |
| the no-fabricated-rates check | **OK — 63 files · 16,140 lines · zero numeric rate literals** | `no-fabricated-rates-w129.log` |
| **THE CONSTANTS RECOUNT** (the tsx recount) | **ROUTE_PERMISSIONS 1,473 · SESSION_ROUTES 35 · PUBLIC_ROUTES 19 · PUBLIC_ROUTE_TABLE 1,394 · NAV_ITEMS 156** (all five exactly the W-128 §3.33/D-19 letters' records — the runtime recount agrees) | `recount-w129.log` + `route-permissions-recount.ts` |

## THE CONSTANTS (the wave's close)

**the chain 181** (0176–0181 — the six 057 slots, including the two
in-flight additions 0180/0181 per the journal's append-only law) · the
catalog **420** (check-rls' own count) · the drift **416 = 416** · the
report registry **148** (the window 57) · ROUTE_PERMISSIONS **1,473** ·
PUBLIC_ROUTE_TABLE **1,394** · NAV_ITEMS **156** · i18n **8,902 = 8,902** ·
the battery **254 · 2,677** · the standing DB suite **388 files · 5,428 →
5,525**. NEXT (W-130, the closure step 1): the completion report
`reports/PHASE-057-COMPLETION.md` (the cumulative wave ledger with every
commit + the ten criteria CLOSED + the open-items log transferred) + THE
TRIPLE FLIP (the IMPLEMENTATION_STATUS row → COMPLETE · the phase doc
header → COMPLETE · NEXT_ACTION → PHASE-058, including the
`docs/handoff/NEXT_ACTION.md` re-point promised at D-0a) + the ID_LEDGER
verification (no reservations this phase — reporting surfaces only). NOT
production approval — تسليم لا قبول.
