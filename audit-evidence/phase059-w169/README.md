# PHASE-059 W-169 (T-17) — THE LOAD-TEST CLOSURE — the evidence envelope

The k6 scenario catalog shipped + the five standing in-repo harnesses re-run at the
delivered head + the closure record §10 appended to PERFORMANCE_TEST_PLAN.md (the
phase doc §5/T-17; **D-20's honest shape** — "the k6 script catalog ships (k6/ — the
§2 scenario shapes against the documented API surface); the IN-REPO harnesses run at
their standing shapes as the evidence base … the closure record states plainly: the
sandbox evidence covers the shaped runs at the harness scale … nothing claimed beyond
what ran"). **The audit's PL-18 finding closes on evidence, not adjectives.**

## The delivered increments

- **THE k6 SCENARIO CATALOG** (`k6/` NEW — all eight PERFORMANCE_TEST_PLAN §2 rows
  against the documented API surface):
  - `k6/smoke-core.js` (§2 row 1 — 5 VUs/1 min: health live+ready, login, the T-01
    document list, the light per-module reads) · `k6/smoke-posting.js` (row 2 — 20
    VUs/5 min posting against a seeded mid tenant, T-02 p95 < 300) ·
    `k6/mvp-candidate.js` (row 3 — 20 tenant slots, the business-hours profile
    compressed ~30 m, the 60/25/15 mix) · `k6/soak.js` (row 4 — the 12 h
    constant-arrival steady mid-load, env-shrinkable) · `k6/full-load-ga.js` (row 5 —
    the 10× lanes over the §3 tenant mix, the 1.5× peak profile) · `k6/spike.js`
    (row 6 — the 5×-in-2-min storm + THE RECOVERY-PROBE SCENARIO, a first-class lane
    inside the < 5 min budget) · `k6/report-hammer.js` (row 8 — the hammer + the
    concurrent witness lane, the noisy-neighbor evidence).
  - Row 7 stays the standing PHASE-020 entry `tests/performance/sync-fleet.js` —
    **indexed in the catalog, never copied** (the standing-zips-untouched spirit).
  - `k6/README.md` — the catalog: §a what it is · §b the honest-shape note (the
    in-repo harnesses = the local evidence base; the k6 scripts = the HOSTED STAGING
    tier procedure) · §c the shared staged procedure (provision → seed → sessions →
    export K6_* → run) · §d the env-var table · §e **the degradation law** (no
    credentials file → the anonymous plane asserting the uniform 401, tagged
    expected — never a fabricated result; conditional thresholds omitted at init so a
    degraded run neither fails on un-sampleable metrics nor claims the evidence it
    cannot produce) · §f the §6/§7 result-reporting discipline.
  - Every script: Goja ES5.1 (the sync-fleet precedent's exact shape — var/function
    only), the §1 budgets wired as k6 thresholds, the staged procedure in its
    header, `http.setResponseCallback(http.expectedStatuses(200, 201, 401, 429))` so
    401/429 never inflate `http_req_failed`.
- **THE `.k6/` CREDENTIALS IGNORE ENTRY** (`.gitignore`, dated comment): the staged
  per-run tenant-owner slot file the scripts read via k6's init-context `open()` —
  never committed (the no-secrets law; the subagent's recorded follow-up EXECUTED in
  this same increment — the wave that introduces the credentials convention carries
  its ignore entry).
- **THE CLOSURE RECORD §10** (`docs/testing/PERFORMANCE_TEST_PLAN.md` — the
  master-plan docs-set row): §10.1 what shipped (the catalog) · §10.2 **what ran**
  (the five-harness evidence table with the measured numbers) · §10.3 **what is
  deliberately NOT claimed** (the ≈12% sandbox cohort, the 200 s compressed soak,
  the loopback spike, the harness-scale hammer — "passing on weaker hardware than
  §6 production-class does not close the GA gate", §8's own recurring rule) · §10.4
  **the standing hosted-tier obligation** (the hosted full-load with its written 10×
  derivation + the true-12 h soak — budgets named, the §8 O-1…O-5 remediation ladder
  bound, tracked in the completion reports until the hosted evidence lands).

## The proofs (all run in THIS sandbox — the honest record)

- **THE FIVE STANDING HARNESSES, EACH STANDALONE** on the embedded PostgreSQL 16 +
  the REAL migration chain 0200 whole, at the delivered head — **all GREEN**
  (one log per run below):
  - `perf-full-load-w169.log` — **ga-full-load 13/13**: T-01 list p95=15 ms @100k
    rows (budget 500) · T-02 posting p95=24 ms (300) · T-04 interactive p95=3 ms
    cached / first-pass tb=345 ms (2000) · T-04 statement tier p95=1732 ms @100k
    (10000) · T-05 sync round-trip p95=145 ms (3000) · T-06 login ar=190 ms /
    en=171 ms (1500) · **T-08 throughput 105.4 posts/s** (≥20) · pool 45.0%
    max-in-use (<70%) · slow-query watch interactive plane 0/62 · EXPLAIN top-10
    all index-driven with the RLS predicate present.
  - `perf-soak-w169.log` — **soak-shaped 1/1** (the compressed 12 h profile): heap
    drift ratio **0.994** (last-third 291.8 MB vs first-third 293.4 MB — no upward
    drift, the forced-GC retained-heap method) · queue depth stable (max 4, last 0,
    no dead-letter growth) · error budget intact (5xx=0/450 reads, 746 ops over the
    200 s window) · the two real nightly sweeps (feed-health + inbox retention)
    fired mid-window as the job noise.
  - `perf-spike-w169.log` — **ga-spike 1/1**: burst 1001 vs the 1000/10 s ceiling —
    the 429 contract held (`TENANT_RATE_LIMITED` + `X-RateLimit-*` + `Retry-After:
    6 s`) · A/B isolation (tenant B 200 while A saturated) · recovery via the window
    expiry well inside < 5 min · **zero 5xx, zero transport errors** (429s before
    collapse).
  - `perf-report-hammer-w169.log` — **report-hammer 1/1**: 3 waves × 4 concurrent TB
    computes @100k all SUCCEEDED (max wave wall 8967 ms) · noisy-neighbor isolation:
    the small tenant's interactive report p95=81 ms (2000) + document list p95=30 ms
    (500) WHILE the hammer ran.
  - `perf-mvp-candidate-w169.log` — **mvp-candidate 5/5**: T-01 p95=16 ms · T-02
    p95=17 ms · T-04 compute p95=16 ms / cached 3 ms · T-06 ar=195 ms / en=171 ms ·
    T-07 5xx=0/62.
  - **THE DISCLOSED PROCESS CATCH** (self-caught, the standalone-first discipline
    enforced): the first spike + report-hammer launches were fired CONCURRENTLY on
    this 2-CPU container — a shape that would have distorted both p95 measurements;
    the report-hammer was killed before any assertion ran and re-launched
    SEQUENTIALLY after the spike closed (the isolates' own law: one harness, one
    machine, its own boot — the W-149 run-part discipline carried by construction).
- **THE k6 SYNTAX + LINT VALIDATION** (`k6-syntax-validate-w169.log`): `node
  --check` PASS ×7 (the new scripts) + the standing precedent ×1; the repo's shared
  eslint over `k6/` + `tests/performance/sync-fleet.js` — **0 problems**. THE
  DISCLOSED LINT CATCH (self-caught, fixed in the same increment): the first draft
  carried 12 no-unused-vars errors (the `/* global __VU, __ITER */` pragma on the
  two scripts that use neither; two catch-bindings never read) — the pragma narrowed
  per script, the catch disclosures wired (the degradation now logs its reason, the
  §e law sharpened).
- **docs:validate 35/35 GREEN** (`docs-validate-w169.log`) — the §10-extended plan +
  the k6/README.md links re-validated.
- **NO OTHER SURFACE TOUCHED** (the fence law): no migrations, no permissions, no
  i18n keys, no NAV_ITEMS, no ROUTE_PERMISSIONS, no instruments (the W-166 exporter
  fence honored), no id-ledger ids claimed (the wave's reservation law held) — the
  drift CLIs' standing counts stand at the W-168 state (442 = 442 · 9,865 = 9,865)
  by construction, nothing this wave writes touches them.

## NOT production approval — تسليم لا قبول

NEXT (W-170, T-18): THE FULL LOCAL GATES — the NINETEEN standing isolates
standalone-first + the chain-from-zero ×2 at the 0200 head + the full DB sweep with
the two new 059 chunks + the unit battery + every CLI + typecheck + lint — the
envelope `audit-evidence/phase059-w170/`.
