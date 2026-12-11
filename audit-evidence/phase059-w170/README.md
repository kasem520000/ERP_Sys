# PHASE-059 W-170 (T-18) — THE FULL LOCAL GATES — the evidence envelope

The NINETEEN standing isolates standalone-first + the chain-from-zero ×2 at the 0200
head + the full DB sweep with the TWO new 059 chunks (c1 platform tenant-scoped · c2
platform trust platform-scoped) + the unit battery + every CLI + typecheck + lint (the
phase doc §6 acceptance #9; the master plan §4's verification spine). **All GREEN at
the delivered head — after the repair passes below, each disclosed at its claim site.**

## The gates (the final accounting)

- **THE PRE-ISOLATION MANDATE — the NINETEEN standing isolates, each standalone on
  its own fresh embedded-PG16 boot, all GREEN** (124 tests): soak · fcm · email ·
  cmms-sweep · quality-sweep · trade-sweep · workflow-sweep · guarantees-sweep ·
  tax-sweep · webhook-sweep · store-import · carrier-poll · bank-feed-fetch ·
  schedule-delivery-sweep · alert-eval-sweep · kpi-snapshot-sweep · retention-sweep ·
  ldap-sync · fraud-eval-sweep (`progress-w170.log`, one log per isolate).
- **THE CHAIN-FROM-ZERO PROOFS ×2 — CHAIN_200_APPLIED** (schema_version=200 =
  journal 200, the governance tables 17/17 live, check-rls exit=0 at both scratch
  heads — `chain-from-zero-{1,2}.log`).
- **THE FULL DB SWEEP — 24 parts · 418 files · 5,906/5,906 GREEN, 0 failed, 0
  skipped**: the chunks **5,782** (the smoke matrix **2,538** — the A1–A10 suite over
  the 448-catalog head, W-149's 2,497 + the six 059 tenant tables' 41 arms — plus
  a1…a18 · b1…b3 · **the TWO new 059 chunks: c1 70 (the platform tenant-scoped
  family + the DR drill + the EXPLAIN arms + the secrets rotation + the cache
  parity) · c2 15 (the platform trust family + the support-review RLS canary)**) +
  the isolates **124** = **5,906** (W-149's 5,779 + the 059 delta 127).
- **THE UNIT BATTERY — 2,916/2,916 GREEN, 8/8 packages** (`unit-battery-w170.log`):
  api 115 files · 1,455 · web 117 · 621 · ui 3 · 43 · contracts 2 · 56 · domain-core
  6 · 38 · sync-core 5 · 36 · mobile 27 · 393 · desktop 16 · 274.
- **typecheck 8/8 + lint 8/8** (turbo `--force --concurrency=1` — the honest
  sequential shape for THIS 2-CPU/4-GiB container; the parallel run OOM-kills the
  api's tsc at exit 137 — the standing class's mechanism named) +
  **the post-repair re-proofs** (`typecheck-w170.log` · `lint-w170.log` ·
  `typecheck-lint-reproof-w170.log`).
- **EVERY CLI GREEN**: docs:validate 35/35 · id-ledger 0 errors (G 74 · INV 42 ·
  BR 108 unchanged — the reservation law held) · the drift CLI 442 = 442 · i18n
  9,865 = 9,865 by both counts · mobile 371 = 371 · check:deps 11 manifests 0
  violations · check:observability GREEN at the extended head (no new instruments —
  the W-166 exporter fence honored) · validate:manifests 13 · **history-secrets 0
  violations (the REPAIRED re-proof — see catch 6: 12,941 allowlisted fixtures
  across 13 documented paths)** · no-fabricated-rates OK · token-contrast ·
  capabilities-matrix · desktop-shell · mobile-shell · mobile-tokens · ui-catalog ·
  depcruise · the THREE boundary negative meta-tests (boundary · ui-rules ·
  i18n-parity — each fails its violating fixture, the proof complete).

## The honesty record (the wave's catches — every one self-caught, fixed in the same increment, disclosed at the claim site)

1. **THE W-168 TYPECHECK LEFTOVER (the standing environmental catch RESOLVED at
   this wave):** the api workspace's full `tsc --noEmit` became runnable on THIS
   container class by stopping the sandbox preview Next.js server for the gates
   window (~952 MB freed) + the `NODE_OPTIONS` heap ceiling — and the first full run
   surfaced ONE W-168 leftover: the new middleware spec's `deps()` helper typed
   `allowlist: readonly string[] | undefined` — a dead arm NO test ever passes (the
   degraded case rides `degradedDeps()`, which THROWS), breaking the
   `readAllowlist: typeof readTenantAllowlistIps` contract. **Fixed with the dated
   comment** (`tenant-ip-allowlist.spec.ts`), the api standalone GREEN, then the
   full 8/8 sequential (the parallel OOM disclosed). The turbo `--force -- --force`
   passthrough misfire (the flag reached tsc) also disclosed — corrected to the
   turbo-native invocation.
2. **THE PIN-SITE LAG (the W-149 union-lag class, verbatim):** the 059
   count-extensions outgrew SIX stale assertions in FIVE 055/057-era spec copies —
   the W-157 report-registry extension (150 → 152) missed FOUR reader copies
   (`analytics/reports.db.spec` · `payments/proof-pack.db.spec` ·
   `governance/reports.db.spec` ×2 arms · `cmms/cmms-reports.db.spec`) and the
   W-168 permissions extension (441 → 442) missed TWO (`identity-flows.db.spec` ·
   `api_platform/api-key-lifecycle.db.spec` — the W-157 catch's own site
   re-caught). **All fixed at the claim sites with the dated notes** (the W-81
   sweep precedent); the five affected chunks re-run GREEN.
3. **THE W-168 MISSED ISOLATION TRIPLE (the deepest catch):** the 0200
   `tenant_ip_allowlists` registry row landed at W-168 with a "same increment"
   comment — but the seed INSERT, the OWN_ROW pair, and the MISMATCHED_INSERT arm
   never shipped with it, so the A1–A10 generated suite **crashed at collect**
   (`OWN_ROW[table]!` undefined) and the smoke chunk collapsed from ~2,497 tests
   to **19** — invisible at W-168 because the exit-code pathology (catch 4) marked
   the run GREEN. **Completed at W-170 with the dated notes** (the 056 W-97/057
   W-117/058 W-133 lesson the W-168 comment itself cites — honored one wave late);
   the smoke re-run: **2,538 GREEN — the full A1–A10 matrix at the 448-catalog
   head**, the six new tables' arms live.
4. **THE EXIT-CODE PATHOLOGY (the infra hardening):** vitest 3.2.7 under
   `vitest.db.config.ts` **exits 0 despite failed tests on THIS container class**
   (Node 24.23.0 + the embedded-PG global teardown — reproduced twice with test
   failures and once with a failed globalSetup; the minimal globalSetup+forks
   config without the PG teardown exits 1 correctly). The W-149 discipline trusted
   the exit code; **the W-170 runner hardens the verdict**: the parsed-summary
   floor (any `failed` token in Test Files/Tests, any skip, any Unhandled Error →
   RED) + the exit code (`run-part.sh` v2, disclosed in its header). The
   disclosure this forces: the W-153…W-168 waves' standalone "GREEN" claims on
   this container class ride a weaker evidence class than W-149's — the hardened
   runner is the standing floor from here.
5. **THE STANDING chromium_headless_shell catch (the W-166/167/168 §0a class)
   re-hit + repaired:** the fresh container missed the browser binary — the
   shares-exports render arm FAILED and `reporting/render.spec` conditionally
   skipped its 2 arms (a14/a17); `playwright install chromium-headless-shell`
   repaired it; the affected parts re-run GREEN (a2 146 · a14 157 · a17 158).
6. **THE HISTORY-SECRETS CATCH (this wave's own run):** the W-165 helm-trial
   README's install block carried `MIGRATE_DATABASE_URL` as an inlined URL with
   the `'...'` dev placeholder — a PLACEHOLDER, never a credential, but the
   credentialed-URL SHAPE the pattern set flags in documentation (5 commit-tree
   hits: W-165…W-169). **Fixed at the claim site** (the README rewritten to the
   `--from-env-file` form — secrets never inlined in docs) + **the dated allowlist
   entry** for the five immutable pre-W-170 trees (the additive-only law — never a
   history rewrite); the re-proof: **0 violations · 12,941 allowlisted · 13
   documented paths** (`history-secrets-repaired-w170.log`).
7. **THE T-04 ENVIRONMENTAL LOAD FLAKE (the W-149 class, verbatim):** the
   ga-full-load standard-statement p95 hit 39,959 ms under the 20-file chunk's
   accumulated pressure (p50 1,164 — one outlier blew the p95); **the standalone
   re-proof 13/13 with p95=1,570 ms** (W-149's own figure: 1,650 ms) and the
   whole a11 chunk re-run GREEN 167/167 — zero product change, the budget
   unchanged.
8. **THE ORCHESTRATOR-INTERFERENCE DISCLOSURE (the orchestrator's own honest
   catch):** the a11/a12 first-pass corruption (whole-chunk all-skipped runs) was
   caused by THE ORCHESTRATOR's manual probe runs colliding with the sweep's
   shared embedded-PG dataDir mid-flight — never test failures; both parts re-run
   clean GREEN (a11 167 · a12 178) under the hardened runner, and the probe
   discipline (never during a sweep) is recorded here as the operating rule.

## The envelope's files

`progress-w170.log` (the sweep's own progress) · `parts.json` (the 418-file
coverage map — W-149's chunk set verbatim + the TWO new 059 chunks c1/c2 + the 19
isolate parts; the coverage audit: 418/418, no gaps, no stale entries) ·
`run-part.sh` (the hardened v2 runner — the parsed-summary verdict) ·
`rerun-anomalies.sh` (the repair-pass script) · `sweep-w170.sh` (the master) ·
`chain-from-zero-w170.mjs` + `-{1,2}.log` · `db-*.log` (one per part) ·
`unit-battery-w170.log` · `typecheck-w170.log` · `lint-w170.log` ·
`api-typecheck-standalone-w170.log` · `typecheck-lint-reproof-w170.log` ·
`cli-01…cli-04*.log` + `history-secrets-repaired-w170.log` (every CLI) ·
`perf-full-load-reproof-w170.log` (the T-04 standalone re-proof). The
docs:validate 35/35 green rides `cli-01-docs-idledger-drift-i18n-w170.log` (the CLI
batch log — the run's own record).

## NOT production approval — تسليم لا قبول

NEXT (W-171, closure): THE COMPLETION REPORT + THE TRIPLE FLIP (the phase doc
header + the IMPLEMENTATION_STATUS row incl. its header line + the report — all
three together, CR-48 b) + the Stage-14 gate assessment (CR-38) — the envelope
`audit-evidence/phase059-w171/`.
