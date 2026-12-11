# k6 Scenario Catalog — the Hosted-Tier Load-Test Scripts

> **Status:** STABLE · **Owner:** Quality Engineering & Performance · **Updated:** 2026-12-11
> (PHASE-059 W-169 — T-17 load-test closure, D-20). The binding plan is
> [PERFORMANCE_TEST_PLAN.md](../docs/testing/PERFORMANCE_TEST_PLAN.md) (§1 budgets, §2 scenario
> catalog, §3 load model, §6 hardware profiles, §7 report template, §8 failure ladder). The
> standing script precedent is [tests/performance/sync-fleet.js](../tests/performance/sync-fleet.js)
> (PHASE-020) — every script in this directory follows its exact shape: header blocks
> (WHAT IT IS / HONESTY NOTE / k6 COMPATIBILITY / CONFIGURATION / STAGED PROCEDURE), ES5.1-only
> Goja-compatible JavaScript, `/* global __ENV, __VU, __ITER, open, console */`, Trend/Rate metrics,
> `export var options = { scenarios, thresholds }`, and the honest degradation law (§e below).

## §a What this catalog is

The PHASE-059 T-17/D-20 deliverable: **the §2 scenario shapes implemented against the documented
API surface, shipped as the hosted-tier procedure.** Each `k6/*.js` script below is one §2 row —
one executable staging procedure with its budgets wired as k6 thresholds and its evidence named per
the §1 budget rows. This directory contains no test *results*; results live in the per-run §7
reports (see §f).

The catalog is complete against PERFORMANCE_TEST_PLAN §2 — all eight rows:

| # | Scenario (§2 row, verbatim) | Script | §1 budget targets (§2 row) | When it runs (§2 row) | Executor shape |
|---|------------------------------|--------|----------------------------|------------------------|----------------|
| 1 | **Smoke — core API**: 5 VUs / 1 min: health, login, list, one posting per module shipped so far | [`k6/smoke-core.js`](smoke-core.js) | T-01/T-02 at trivial scale; zero 5xx | Every phase ≥ PHASE-007 (part of CI; ≤ 20 min budget, [TEST_STRATEGY §6](../docs/testing/TEST_STRATEGY.md)) | constant-vus 5 VUs / 1 m (health + login + journal-entries list + sessions/current; the posting arm is row 2) |
| 2 | **Smoke — posting**: 20 VUs posting invoices + receipts against a seeded mid tenant for 5 min | [`k6/smoke-posting.js`](smoke-posting.js) | T-02 p95 < 300 ms; no lock waits | every push after PHASE-007 (post-merge, staging) | constant-vus 20 VUs / 5 m, 1 s pacing — POST `/api/v1/sales/sales-invoices` |
| 3 | **MVP candidate load**: simulated day for the design-partner cohort: 20 tenants, business-hours profile (8h compressed to 30 min), document mix 60/25/15 (§3) | [`k6/mvp-candidate.js`](mvp-candidate.js) | T-01/T-02/T-04-interactive/T-07 | pre-MVP (PHASE-014) on staging | ramping-vus 10 → 20 (double peak) → 10 → 0, ~30 m; per-VU tenant slot `__VU % 20`, mix by iteration counter |
| 4 | **Soak**: 12 h steady mid-load + nightly job noise (reconciliation, exports) on staging | [`k6/soak.js`](soak.js) | no memory drift; no queue runaway; error budget intact | staging, pre-MVP and pre-GA | constant-arrival-rate 20 it/s / 12 h (env-shrinkable) — the mixed read plane; nightly pg-boss jobs stay enabled (runbook watches externally) |
| 5 | **Full load — GA (PHASE-025)**: 10× projected traffic with the tenant mix §3, business-hours profile + a 30-minute peak multiplier | [`k6/full-load-ga.js`](full-load-ga.js) | all §1 targets under 10× (T-01/T-02/T-07 asserted in-script) | PHASE-025 gate | ramping-arrival-rate × 3 §3 lanes (large slot 0 / mid 1–50 / small 51–550, share-derived), 5 m ramp → 30 m hold → 10 m to 1.5× peak → 15 m hold → 5 m down (~65 m, env-compressible) |
| 6 | **Spike**: 5× jump in 2 min (month-end posting storm) | [`k6/spike.js`](spike.js) | graceful degradation: 429s before collapse; recovery < 5 min | with full load at PHASE-025 | ramping-arrival-rate startRate = base → 5× in 2 m → hold → back to base, plus a recovery-probe scenario (constant-arrival-rate at base, starts after the storm, 3 m) |
| 7 | **Sync fleet**: 500 devices (simulated) pulling/pushing with fault-free profile + 5% revoked | [`tests/performance/sync-fleet.js`](../tests/performance/sync-fleet.js) — **the standing PHASE-020 entry, indexed here; it is NOT copied into k6/** | T-05; rejection path cheap (R-06 rule) | PHASE-020/022 gates | constant-vus pull (60%) / push (35%) + constant-arrival revoked slice (5%), 500 devices |
| 8 | **Report hammer**: one large tenant requests the heaviest reports concurrently up to its quota | [`k6/report-hammer.js`](report-hammer.js) | quota enforcement works; other tenants unaffected (noisy-neighbor, [MULTI_TENANCY §5](../docs/architecture/MULTI_TENANCY.md)) | PHASE-013 and PHASE-025 | constant-vus 8 hammer VUs (`financial.trial-balance` runs over the seeded full-year window, job-poll ≤ 10 × 2 s) + 1 witness VU (a second tenant's T-01 list, concurrent) |

## §b The honest-shape note (what runs where)

- **The sandbox evidence base is the in-repo vitest harnesses** —
  `apps/api/src/__db__/performance/`: `ga-full-load.db.spec.ts`, `soak-shaped.db.spec.ts`,
  `ga-spike.db.spec.ts`, `report-hammer.db.spec.ts`, `mvp-candidate.local.spec.ts` (+ the GA
  fixtures `ga-fixtures.ts`). Those specs are the recorded local-harness-tier evidence; the
  production-class runs are the infra-gated obligations (PERFORMANCE_TEST_PLAN §6/§8 — passing on
  weaker hardware does not close a gate).
- **The k6 scripts in this directory are the HOSTED STAGING TIER scripts.** They are
  syntax-validated with `node --check` (Node ≥ 22.7 auto-detects the ESM import syntax — the same
  validation the standing `sync-fleet.js` precedent uses) and are **executed on the hosted staging
  environment per the staged procedure** (§c). No k6 binary runs in the authoring sandbox; no
  performance numbers are claimed from this directory — every claimed number must cite a §7 run
  report with its environment row (§f).
- The API surface the scripts target is the shipped one: `GET /health/live`, `GET /health/ready`,
  `POST /api/v1/identity/sessions` → `{data:{token}}` riding the `x-session-token` header,
  `GET /api/v1/identity/sessions/current`, `GET /api/v1/accounting/journal-entries?limit=50`,
  `POST /api/v1/sales/sales-invoices` (201 Created), `GET /api/v1/sales/sales-invoices`,
  `GET /api/v1/purchasing/{supplier-invoices,purchase-orders}?limit=50`,
  `GET /api/v1/treasury/{expenses,cash-transfers}?limit=50`, `GET /api/v1/reporting/reports`,
  `POST /api/v1/reporting/report-runs` (inline envelope or a `{runId}` job; poll
  `report-runs/:id` then `report-runs/:id/result`), and the `GET /api/v1/sync/*` plane (row 7).
  Errors are the `{error:{code,message,...}}` envelope; the tenant rate limiter answers 429 with
  `X-RateLimit-Limit` / `X-RateLimit-Remaining` / `Retry-After` + the typed `TENANT_RATE_LIMITED`
  envelope. Every `POST /api/v1/*` write carries a unique `Idempotency-Key` header (IDEMPOTENCY
  §1.1 — session-creating login is exempt).

## §c The shared staged procedure (how to actually run any script)

1. **Bring the API up** at `BASE_URL`: migrations through current, an OPEN accounting period
   covering the run's posting date, `tenants.status` ACTIVE, RLS on.
2. **Provision tenants + owners**: the tenancy-provisioning flow / `scripts/db-dev-credentials.ts`
   — a tenant row, an owner user with a real password hash, an owner role cloned from the global
   template, and the single ACTIVE membership (the `provisionGATenantWithOwner` shape). Login binds
   the tenant, so the owner's session draws that tenant's R-04 budget.
3. **Seed master data** per tenant: `seedMasterDataBasics` (items, uoms, tax codes, partners) + the
   CoA template + the fiscal year/period + (for posting lanes) an ACTIVE cash account, on-hand stock
   for the fixture item, and `sales.cash_autopost` on; for the §3 scenarios, the deterministic
   volume generator (the T1 tier — 1 large ≈ 100k docs + 50 mid ≈ 10k + 500 small ≈ 1k, the 60/25/15
   mix, realistic bloat).
4. **Create sessions**: every script logs in itself over HTTP
   (`POST /api/v1/identity/sessions` `{email,password}` → `x-session-token`) once per VU and caches
   the token; a 401 invalidates the cache and the next iteration re-logins. No session token is ever
   committed.
5. **Export the `K6_*` env vars** from the staging helper for the posting tenant (credential
   **slot 0** — the staged convention: the `K6_*` posting fixture envs describe slot 0's tenant):
   `K6_BRANCH_ID`, `K6_CUSTOMER_ID`, `K6_ITEM_ID`, `K6_TAX_CODE_ID`, `K6_CASH_ACCOUNT_ID` (the CASH
   kind's G-02 leg), `K6_INVOICE_KIND`, `K6_INVOICE_DATE` (inside the OPEN period),
   `K6_CURRENCY` (= the tenant base for CASH), `K6_UNIT_PRICE`, `K6_QTY`.
6. **Run each script with `k6 run -e …`** from the repo root, e.g.:

   ```sh
   k6 run -e BASE_URL=https://staging.example.internal:3000 \
          -e CREDENTIALS_FILE=.k6/k6-credentials.json \
          k6/smoke-core.js
   ```

   Each script's header carries its own STAGED PROCEDURE section with the scenario-specific steps
   (fixture exports, lane rates, the §3 derivation for row 5, the R-04 ceiling check for row 6).

**Credentials hygiene:** the credentials file lives under `.k6/` (e.g.
`.k6/k6-credentials.json`) and is **never committed** — `.k6/` is a `.gitignore`
entry from this same W-169 increment (the no-secrets law; the entry carries its own
dated comment there). No secrets are hardcoded in any script; everything rides env
vars or the credentials file.

## §d The shared env-var table

| Env var | Used by | Shape / default |
|---------|---------|-----------------|
| `BASE_URL` | all scripts | the API origin; default `http://localhost:3000` (trailing slashes stripped) |
| `CREDENTIALS_FILE` | all scripts | a JSON **array** of tenant-owner slots: `[{ "email": "<owner email>", "password": "<owner password>" }, …]`, read with k6's `open()` in the init context and parsed in `setup()`. Slot order is the scenario's tenant map: slot 0 = the large/posting/hammer/soak tenant; mvp rows 0–19; full-load mid 1–50, small 51–550 (modulo reuse when fewer slots exist — disclosed in the setup log); report-hammer slot 0 = hammer tenant, slot 1 = witness tenant |
| `LOGIN_EMAIL` / `LOGIN_PASSWORD` | single-tenant scripts (rows 1, 2, 4, 6) | the alternative single-credential pair — forms slot 0 when `CREDENTIALS_FILE` is absent/unreadable/empty |
| `SMOKE_VUS` (5), `SMOKE_DURATION` (`1m`) | row 1 | the §2 smoke shape (CI keeps it inside the ≤ 20 min budget) |
| `POSTING_VUS` (20), `POSTING_DURATION` (`5m`) | row 2 | the §2 posting smoke shape |
| `MVP_TENANTS` (20), `MVP_REPORT_KEY` (`sales.daily-revenue`), `REPORT_DATE_FROM` (`2026-01-01`), `REPORT_DATE_TO` (`2026-12-31`), `LOCALE` (`en`) | row 3 | the cohort size, the T-04-interactive sample, and its window/locale |
| `SOAK_RATE` (20 it/s), `SOAK_DURATION` (`12h`), `SOAK_VUS` (30), `SOAK_MAX_VUS` (120), `SOAK_SLOT` (0) | row 4 | the steady mid-load + the soak tenant's slot (shrink `SOAK_DURATION` for smoke-shaped rehearsals) |
| `FULLLOAD_BASE_RATE` (100 — **staging placeholder**; the production-class run passes the §3-derived rate), `FULLLOAD_PEAK_MULT` (`1.5`), `FULLLOAD_{LARGE,MID,SMALL}_USERS` (50/375/750 — the §3 share derivation), `FULLLOAD_{RAMP,HOLD,PEAK_RAMP,PEAK_HOLD,DOWN}` (`5m/30m/10m/15m/5m`), `{LARGE,MID,SMALL}_VUS` (10/40/80) | row 5 | the 10× lane rates, the peak multiplier, and the §3 profile |
| `SPIKE_BASE_RATE` (10 it/s), `SPIKE_STEADY` (`3m`), `SPIKE_RAMP` (`2m`), `SPIKE_HOLD` (`5m`), `SPIKE_DOWN` (`2m`), `RECOVERY_START` (`12m` — keep in lockstep with the stage durations), `RECOVERY_DURATION` (`3m`), `SPIKE_VUS` (20), `SPIKE_MAX_VUS` (200), `SPIKE_SLOT` (0) | row 6 | the storm's rate profile + the recovery probe |
| `REPORT_VUS` (8), `DURATION` (`5m`), `REPORT_KEY` (`financial.trial-balance`), `REPORT_DATE_FROM` (`2026-01-01`), `REPORT_DATE_TO` (`2026-12-31`), `LOCALE` (`en`), `REPORT_P95_MS` (10000 — the T-04 statement-tier budget), `REPORT_POLL_MAX` (10), `HAMMER_SLOT` (0), `WITNESS_SLOT` (1) | row 8 | the hammer + witness shapes |
| `K6_BRANCH_ID`, `K6_CUSTOMER_ID`, `K6_ITEM_ID`, `K6_TAX_CODE_ID`, `K6_CASH_ACCOUNT_ID`, `K6_INVOICE_KIND` (`CASH`), `K6_INVOICE_DATE`, `K6_CURRENCY` (`SAR`), `K6_UNIT_PRICE` (`100.000000`), `K6_QTY` (`1`) | rows 2, 3, 5, 6 | **slot 0's posting fixture envs** (the seeded master data + open period; absent → no posting lane, reads only — disclosed at setup) |

## §e The degradation law (honest evidence when credentials are absent)

Without a readable, non-empty credentials file (or the posting fixture envs for a posting lane),
**every script degrades to the anonymous plane**: public health checks (`GET /health/live` → 200
`{status:"ok", service:"erp-api"}`; `GET /health/ready` → 200/503) plus one bare
authenticated-surface request asserting the **uniform 401** — the server is alive and leaks no
existence oracle — tagged `expected: "true"` (the `sync-fleet.js` pattern). The degradation is
disclosed once per run in the setup log, never silently. In every script, 401 and 429 are
expected-response statuses (`http.setResponseCallback(http.expectedStatuses(200, 201, 401, 429))`),
so `http_req_failed` counts only 5xx/business-4xx among the expected plane. Conditional thresholds
(posting lanes without fixture envs, the spike recovery probe without credentials, the
report-hammer witness without a second tenant) are **omitted at init time** — a degraded run must
not fail on metrics it cannot sample, and it must not claim the evidence it cannot produce
("server-up" only; the gate needs the provisioned run).

## §f Result reporting (PERFORMANCE_TEST_PLAN §6/§7)

Every run produces a §7-template report row: **date, commit SHA, hardware profile (§6 — the 10×
gate must pass on the production-class profile), data volumes (tenant mix + seeded scale), k6
version, and the raw result artifacts** (per-timeline CSV) — reproducibility over anecdote. The row
carries each asserted target with p50/p95/p99 and its PASS/FAIL verdict, the observed degradations
(429 counts, queue depth, timeout rejects), the plan-verification appendix (top-10 EXPLAIN with the
RLS predicate present), and for row 5 the written 10× derivation (§3 — never a round number from
thin air). Misses route through the §8 options ladder; a FAIL requires root cause, a documented
option, and a passing re-run. Post-run, publish to the same metric pipeline as production (§5) so
load panels and SLO panels stay comparable.
