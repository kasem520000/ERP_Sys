# PHASE-059 W-159 (T-07) — THE JOBS CONSOLE — the evidence envelope

The platform-OPERATOR surface over pg-boss (the queue of record; **the engine itself
never modified** — the phase doc §2's fence): the queue board (the catalog + the
live per-state counts), the dead-letter inspection (the FAILED rows — the engine's
own failure record), and THE RETRY ACT — **pg-boss's own API surface, never a raw
UPDATE on boss tables; every act audited on the platform ledger.** The acceptance
#4's own proof: «the jobs console lists pg-boss queues with counts; a failed job
can be retried and a dead-lettered job inspected and requeued — all actions
audited.» Every log same-session at the wave's head (this session's clone:
`/home/z/ERP_Sys`).

## The delivered increments

- **THE READS** (`infrastructure/jobs-console.store.ts`) — D-07's own letter:
  «reads walk the boss schema's own tables»: the queue board in ONE query (the
  outer-join over `boss.queue` — a queue with zero live jobs shows all-zero
  counts, never a missing row) with the per-state histograms folded at the DB's
  own clock · the failed-lane list (oldest-first — the operator's triage order) ·
  the single-job read. **THE PAYLOAD DISCIPLINE:** the console surfaces the
  payload's CONTRACT axes only (`tenantId` + `correlationId` — the PHASE-002
  §2.6 headers every payload carries), never the payload body: the operator sees
  the failure evidence (state, attempts, timestamps, the engine's own `output`),
  not the tenant's business data. Raw SQL over the boss schema is the established
  read pattern (`isQueueLive`, the perf suites' state histograms, `jobs.db.spec`)
  — the schema is RLS-exempt by design (migration 0001; `check-rls.ts`'s
  documented exclusion: queue tables carry no tenant data in SQL).
- **THE ACT** (`application/jobs-console-service.ts`) — **pg-boss's own `retry()`
  only** (the plan that moves FAILED rows to `retry` and bumps the budget,
  `retry_limit + 1`; the typings under-declare the response as `Promise<void>`
  while the runtime returns `{ jobs, requested, affected }` — the service reads
  the engine's honest `affected` count through a locally-narrowed seam, never by
  re-implementing the plan): a state read FIRST (the typed 409 refusal on any
  non-FAILED row + the before evidence), the engine's own move SECOND, the
  platform-ledger audit row THIRD (written only after the engine confirms
  `affected === 1` — `platform.jobs.retried`, before/after states, the actor;
  the act and the ledger row are two commits by necessity: the engine's own
  driver owns the job write, the platform UoW owns the ledger — a ledger failure
  surfaces loudly, never a silent act). The honest race disclosure: a row that
  moved between the read and the plan (`affected === 0`) is the same typed 409,
  never a silent no-op.
- **THE TYPED ERROR FAMILY** (`domain/jobs-console-errors.ts`) — the unknown
  queue/job are the A7 honest not-founds (404); the retry state guard is the 409
  contract class (`JobRetryInvalidError` — only FAILED rows can be retried).
  Mapped in the error filter with the wave's dated block.
- **THE CONSOLE FAMILY** (`presentation/jobs.controller.ts`) —
  `@Controller("api/v1/platform")` + `@PlatformScope()` + the 0195-seeded
  `platform.jobs` key on every route (matrix §3.35; the 0060 law: platform_admin
  ONLY — a tenant user is 403 on every route, by design):
  `GET /api/v1/platform/jobs/queues` (the board) ·
  `GET /api/v1/platform/jobs/queues/:name/failed?limit=` (the inspection, cap 200)
  · `GET /api/v1/platform/jobs/queues/:name/jobs/:id` (the single-job read) ·
  `POST /api/v1/platform/jobs/queues/:name/jobs/:id/retry` (the audited act).
  **ROUTE_PERMISSIONS 1,577 → 1,581** (the four dated rows; zero new keys — the
  drift CLI 441 = 441). Reads carry no audit row (the SLO precedent — only state
  changes do); the one act does.
- **THE FEATURE GATE (D-07's `platform.ops_console`, the disclosed divergence):**
  the API plane is permission-gated (FeatureEntitlementsGuard returns true early
  on `@PlatformScope` routes — the platform plane's standing law); the ENTITLEMENT
  key bites at the WEB plane — the NAV_ITEMS row carries BOTH gates
  (`featureKey: "platform.ops_console"` + `permission: "platform.jobs"`,
  `packages/contracts/src/navigation.ts` — the first platform-plane row to carry
  a featureKey, per D-07's own letter, overriding the §3.10 platform-plane
  no-flag convention; the divergence is documented at both sites).
- **THE WEB CONSOLE** — `app/[locale]/platform/jobs/page.tsx` (the server
  component: the board read through the BFF, 401 → login redirect, 403 → the
  platformNoAccess notice) + `components/jobs-console-board.tsx` (the client
  board: the queue table with the live per-state counts + the dead-letter
  inspection on demand + the retry act with the honest local mirror — the row
  leaves the failed list, the board's counts re-fold, the engine's own
  after-state is the response) + the FALLBACK_CRUMBS row + **the 25-key i18n
  set** (`jobsConsole*` — the console boards + the failed-lane axes, AR/EN
  parity by both counts: **9,561 → 9,586 = 9,586**, `check:i18n-parity` green).
- **THE PROOFS** — `__db__/platform-ops/jobs-console.db.spec.ts` (5 arms against
  the REAL embedded PostgreSQL + the REAL pg-boss engine: J1 the board read —
  three queues driven to three HONEST states through the engine's own machinery
  (a completing worker ×2, a failing worker with the budget exhausted, a
  never-worked queue), the per-state counts asserted VERBATIM; J2 the
  dead-letter inspection — the engine's own `output`, the attempts, the payload's
  contract axes only; J3 the single-job inspection + the honest not-found; J4
  THE RETRY ACT — the state flip `failed → retry` with the budget bump through
  the engine's own plan + **the platform-ledger row** (tenant_id NULL,
  via_platform_admin, before `failed` / after `retry`, the actor); J5 the typed
  refusals — the 409 state guard on created AND already-retried rows, the 404
  not-founds, the unknown queue on both the list and the act. **THE DETERMINISM
  LAW:** the workers are `offWork`-ed before the retry arm — the retried row
  STAYS in `retry`, nothing races it back to failed) +
  `components/__tests__/jobs-console-board.test.tsx` (5 arms — the verbatim
  board render, the on-demand dead-letter load, the retry act's POST + the
  local count re-fold + the toast, the typed refusal rendered localized, the AR
  parity) + `components/__tests__/jobs-console-nav-rows.test.tsx` (3 arms — the
  declared row's exact gates, the order slot after platform.slo, both label
  sides).

## The honest catches (self-caught, fixed/disclosed in the same increment)

1. **THE TYPECHECK-OOM CATCH (the W-156/W-158 class, fourth occurrence —
   intermittent in this 3 GB-class sandbox):** the monorepo typecheck OOMs
   (exit 137 — SIGKILL; four kills across this session's runs, the api
   workspace the victim each time, the machine's free memory fluctuating on
   the shared host) — the raised-heap + fresh-run law lands green: the
   standalone api + web `tsc` passes green, and the FULL turbo pass is green
   at the captured log (`typecheck-w159.log`: 8/8). The lint pass needed the
   same raised-heap law.
2. **THE EXIT-CODE ARTIFACT (the W-156 catch #1's own class, reproduced +
   disclosed):** the isolate runner's `GREEN` label printed for the soak's
   FAILED first run (`pnpm test:db` exits 0 in this environment even on test
   failures — the W-156 probe-proven artifact). The evidence gate is the
   parsed `Tests N passed` line in each log, never the exit code; the raw
   progress log stands unedited, the verdict stated here: **the soak's first
   run FAILED (`Tests 1 failed (1)`)**, every other isolate GREEN on its
   parsed line.
3. **THE SOAK ENVIRONMENTAL CATCH (the W-156 catch #2's own class, two runs
   recorded):** the soak's first run failed the TRANSIENT queue-depth budget —
   sampled max=11 vs the +4-over-baseline headroom (baseline 1) — while every
   RUNAWAY signal stayed green (last-depth 0; dead-letter delta 0; heap flat
   at ~290 MB, first/last-third ratio 1.000; the spike fully drained within
   one 15 s sample). THE RE-RUN (recorded: `isolate-soak-rerun.log`) is GREEN —
   sampled max=3, `Tests 1 passed (1)` — the same two-runs-recorded shape as
   W-156 (its 8/10 vs this 11, the machine's own contention class; W-157
   max=3 · W-158 max=4 · this rerun max=3 all green on the same harness). The
   wave's surfaces are not involved — no queue the soak drives is touched
   (the wave adds four READ routes + the retry act over the engine's own API
   + a web board; zero new publishes, zero new job registrations, zero queue
   machinery changes). The hosted-tier soak re-run stays the recorded
   follow-up obligation (D-20's honesty rule — nothing claimed beyond what
   ran).
4. **THE JEST-DOM MATCHER CATCH:** the first draft of the board's component spec
   used `toBeInTheDocument()` — the web suite's standing convention is
   `.toBeTruthy()` (the jest-dom matcher types are not wired into the web
   tsconfig; the standing 103 files all use toBeTruthy). Fixed to the house
   convention; typecheck green after.
5. **THE COUNT-BADGE DUPLICATION CATCH:** the verbatim-render arm's first draft
   asserted `getByText("1")` — the fixture's created + failed axes BOTH render
   the badge "1" (and the muted zeros render twice) — `getAllByText` with the
   exact expected multiplicities is the deterministic assertion.
6. **THE QUEUE-CATALOG NULL CATCH:** the board arm's first draft asserted
   `retryLimit` not-null on a default-created queue — pg-boss's `boss.queue`
   stores only EXPLICIT overrides (a queue created with default options carries
   NULL retry_limit; the defaults live at the engine's send plane). The
   assertion fixed to the catalog's own verbatim truth (NULL), the catch
   disclosed here.
7. **THE READER-COPY LAW held (the W-146 lesson):** the NAV_ITEMS standing-count
   pins — three registry tests (`analytics-nav-rows`, `governance-nav-rows`,
   `payments-commerce-nav-rows`) pin 170 — all three traveled 170 → 171 in the
   same increment with the dated extension comments, the full web battery
   re-proven green after (105 files / 575 tests).

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| The wave's own DB suite (jobs-console.db.spec — the real engine + the real ledger) | **5/5 GREEN** | `regression-w159.log` |
| The wave's own web specs (the board ×5 + the nav rows ×3) | **8/8 GREEN** | `battery-web-w159.log` |
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first — the parsed `Tests N passed` lines the gate) | **18/19 GREEN (123 tests)** — soak **two runs recorded, the rerun GREEN** (catches #2/#3: run 1 the transient depth spike max=11 with every runaway signal green, `isolate-soak-rerun.log` GREEN max=3) · fcm 8 · email 5 · cmms 4 · quality 4 · trade 6 · workflow 9 · guarantees 5 · tax 4 · webhook 11 · store-import 12 · carrier 8 · bank-feed 5 · schedule-delivery 6 · alert-eval 6 · kpi 4 · retention 7 · ldap 13 · fraud 6 | `isolates-progress-w159.log` + the 19 isolate logs + `isolate-soak-rerun.log` |
| The COMBINED regression: the platform-ops folder (×6) + jobs.db.spec + identity-flows (the routes join the platform_admin checklist automatically) + migrations | **9 files / 71 tests GREEN** | `regression-w159.log` |
| The drift CLI | **441 = 441** (zero new keys; the four new routes ride the standing platform.jobs key) | (run inline) |
| docs:validate | **35/35** | (run inline) |
| id-ledger | **0 errors** (G 74 · INV 42 · BR 108 — unchanged) | (run inline) |
| i18n parity (the 25-key set) | **9,586 = 9,586, no empty values** | (run inline) |
| api unit battery | **1,359/1,359** (108 files — unchanged: the wave's proofs are the DB spec + the web specs) | `battery-w159.log` |
| web unit battery | **575/575** (105 files — 103 standing + the wave's 2) | `battery-web-w159.log` |
| typecheck (the FULL monorepo; the raised-heap law — catch #1) | **8/8** | `typecheck-w159.log` |
| lint (the FULL monorepo) | **8/8** | `lint-w159.log` |
| ROUTE_PERMISSIONS / SESSION_ROUTES / PUBLIC_ROUTES | **1,581 / 41 / 22** (+4 the wave's own) | (counted inline) |
| NAV_ITEMS | **171** (170 standing + the wave's row; all three count-pins traveled in the same increment) | (counted inline) |
