# PHASE-059 W-157 (T-05) — THE QUOTA ENGINE — the evidence envelope

The four canon axes' counters + the three enforcement seams + the warning ladder + the
usage sweep + the quota console family + the `platform.quota-usage` contract — **PL-13
closes on the recorded machinery (the seams + the sweep + the typed refusals), the
acceptance #3's counters proven accurate against seeded activity — never a configuration
claim.** Every log same-session at the wave's head (this session's clone:
`/home/z/ERP_Sys`, the pre-fix battery run preserved in the session transcript).

## The delivered increments

- **THE QUOTA STORE (`infrastructure/quota.store.ts`)** — the ONLY writer of
  `tenant_quotas` (0194's own register, W-153's slot — no new migration this wave): the
  lazy row provision (0194's defaults), the atomic single-statement monthly bumps with
  the window reset riding the SAME bumping UoW (a stale window resets BEFORE the bump —
  never a second UoW, never a lost increment), the sweep's absolute storage/documents
  set, the operator's config act (the limits + the enablement + the policy + the
  threshold — the counters NEVER touched), and the per-operation platform bridge
  (`withTenantOnTx` — the §3.10 precedent, never a blanket GUC).
- **THE THREE SEAMS (`application/quota-seams.ts` — dependency-lean, one file)** —
  D-05's own letter: (1) `enforceApiCallQuota` at the W-85 limiter seam (every resolved
  public-API call bumps `api_calls_monthly_used` — the refused calls bump too, the
  counter survives the refusal by the throw-after-the-commit law); (2)
  `enforceReportRunQuota` at RunService.run (the tenant-session run REQUESTS bump +
  enforce; **THE OPERATOR EXEMPTION: `platformDriven` runs never bump, never block** —
  the platform console's own evidence exports are the operator plane, not tenant
  usage; disclosed in the wave's message); (3) `enforceDocumentUploadQuota` at the
  files upload-issuance path (the storage + document-count floors BEFORE the presign,
  against the last-swept truth — the sweep keeps the counters true against the files
  substrate). A BLOCK-policy ceiling refuses typed `quota_exceeded` (429 at the filter
  with the window-reset Retry-After on the monthly axes, the honest
  upgrade-or-clean-up 0 on the lifetime axes); a WARN-policy overage PASSES — the
  counter is the record, never the enforcer.
- **THE WARNING LADDER (D-05: 80/90%)** — after every bump/sweep the band evaluates at
  the row's own `warning_threshold_pct` (0194's default 80) + the fixed critical 90:
  ONE deduped `platform`-category notification per axis per band per window (the dedupe
  key `quota-{axis}-{band}-{windowStart}` — the uq_notifications law; the 0196 category's
  second writer, no union change), warning at the row's band, critical at 90; a healthy
  pass is silent; the storage/documents axes evaluate at the sweep (their only
  evaluation point — they carry no bump events).
- **THE USAGE SWEEP (`application/quota-service.ts` + `infrastructure/quota-sweep.job.ts`)** —
  `platform.quota-sweep`, daily 04:45 UTC (the maintenance cluster's window), per
  ACTIVE tenant: ensure the row, recompute the storage/documents axes from the files
  substrate's own truth (`FilesService.prefixStats` — the prefix listing's byte total +
  object count, the sealed artifacts included: the honest reconciliation), the stale
  monthly window reset at the DB's own clock, the four-axis warning ladder, the sweep
  stamp — one tenant UoW; the retention-sweep's isolation law verbatim (one tenant's
  failure never kills the batch); the degraded-boot registration (createQueue → work →
  schedule, the pg-boss engine NEVER modified); the console's run-now rides the SAME
  implementation (the F-7 law).
- **THE QUOTA CONSOLE FAMILY (`presentation/quota.controller.ts`)** — ROUTE_PERMISSIONS
  **1,572 → 1,577** on the 0195-seeded `platform.quotas` key (matrix §3.35; the 0060
  law: platform_admin ONLY): the tenant's quota detail (the row + the utilization
  bands), the operator's audited config update, the sweep run-now, THE EVIDENCE EXPORT
  (`platform.quota-usage` through the reporting engine — the operator's own session
  permission set + the platformDriven exemption) + ONE backup-register route
  (`/api/v1/platform/backups/:tenantId/export` — `platform.backups`;
  `platform.backup-history`, the same operator plane).
- **THE TWO W-157 CONTRACTS (D-21 — ALL PIN SITES TOGETHER, the W-148 pattern)** —
  registry **150 → 152**: `platform.quota-usage` (the four canon axes' limit/used pairs
  with the utilization bands folded inside the SQL at the DB's own `round(...,1)`, a
  zero limit the honest NULL band; the `quota-band-law` block-on-fail) +
  `platform.backup-history` (the register's own rows — the source AND the drill rows,
  the drift record + the SQL-extracted restore/verify timings + the error verbatim; the
  `drift-verdict-law` block-on-fail). The pin sites: the catalog rows
  (REPORT_CATALOG.md) + the queries service (`registry/platform_ops/`) + the locator
  (`platform_ops` data-source module, the window **58 → 59** declared) + the services
  wiring + the module keys + the reader-copy pins swept (consolidation · reporting-unit ·
  report-pack-wiring · golden · industry-018/019 · depth-reports · api-key-lifecycle ·
  proof-pack · quality-reviews · trade-reports — every `toHaveLength`/`toBe` pin moved
  150 → 152 in the same increment, the W-146 law).
- **THE TYPED ERROR FAMILY (`domain/quota-errors.ts`)** — the four canon axes'
  `QuotaExceededError` (429 + the Retry-After semantics at the filter) + the console's
  `QuotaConfigInvalidError` (422) + `QuotaRowNotFoundError` (404, the A7 honest
  not-found — an absent row never renders a fabricated default).
- **THE FILES SUBSTRATE READ (`files.service.ts` + `s3-files.store.ts`)** —
  `listPrefixStats` (the paginated listing with the sizes summed server-side, integer
  arithmetic only) + the `prefixStats` A11-guarded tenant read (the prefix check
  mirrors every other tenant-owned read).

## The honest catches (self-caught, fixed/disclosed in the same increment)

1. **THE FIRST BATTERY RUN CAUGHT TWO READER-COPY LAGS (the battery's own proof
   working):** 3 failures in 2 files, both fixed in this increment, the battery re-proven
   whole — (a) `consolidation-contracts.spec.ts`'s own KNOWN_PERMISSIONS catalog copy
   did not carry the two `platform.*` keys (the W-146 reader-copy law class: every
   reader copy travels with the writer — the registry count pin had been moved 150 →
   152 but the catalog copy lagged; fixed at the claim site with the dated note); (b)
   `files.service.spec.ts` — the PHASE-002 PURE UNIT spec (the FakeStore plane, no DB)
   gained a hidden DB dependency through the new upload seam
   (`enforceDocumentUploadQuota` opens a real tenant UoW — ECONNREFUSED at the unit
   plane); fixed by neutralizing the seam in the unit spec (vi.mock with the dated
   law: the seam's own proof lives in the wave's DB spec Q3 against the real register —
   never a hidden DB dependency in a unit spec, never the files logic unprovable
   because another module's floor needs a database).
2. **THE W-157 AUTHORING-SESSION CATCHES (disclosed in the code at the claim sites):**
   the first draft ran the warning ladder OUTSIDE the tenant scope and tenantTx()
   refused, silently swallowed (fixed: the ladder records INSIDE the bumping UoW);
   the first draft's fixture updated the quota row through the superuser connection
   WHILE the provisioning UoW was still open (the row invisible cross-connection, the
   config never landed; fixed: the provisions commit FIRST, the superuser shape
   lands after).
3. **THE SOAK RE-PROVEN GREEN IN THIS ENVIRONMENT:** the W-156 soak catch (the
   transient queue-depth budget, 2 runs failed on this machine class) — THIS session's
   soak isolate PASSED (sampled within the widened headroom, every runaway signal
   green), recorded in `isolate-soak.log`; the standing obligation's hosted-tier soak
   remains D-20's own envelope item.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| The wave's own suite (quota-engine.db.spec — the acceptance #3's evidence: Q1 the BLOCK ceiling + the refused call's durable bump · Q2 the WARN overage pass + the deduped 80/90 ladder · Q3 the storage/documents presign refusals · Q4 the substrate reconciliation + the stale-window reset · Q5 the report-run seam + the operator exemption · Q6 the console family + the audited config act · Q7 the two contracts through the real RunService) | **7/7 GREEN** | `regression-w157.log` |
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first — the W-156 exit-code lesson honored: the parsed `Tests N passed` line is the gate, never the exit code) | **19/19 GREEN (124 tests)** — soak 1 · fcm 8 · email 5 · cmms-sweep 4 · quality-sweep 4 · trade-sweep 6 · workflow-sweep 9 · guarantees-sweep 5 · tax-sweep 4 · webhook-sweep 11 · store-import 12 · carrier-poll 8 · bank-feed-fetch 5 · schedule-delivery-sweep 6 · alert-eval-sweep 6 · kpi-snapshot-sweep 4 · retention-sweep 7 · ldap-sync 13 · fraud-eval-sweep 6 (the soak GREEN this environment — catch #3) | `isolates-progress-w157.log` + the 19 isolate logs |
| The COMBINED regression: the platform-ops folder (×5) + the isolation twins + migrations.db.spec + identity-flows + jobs.db.spec | **10 files / 2,591 tests GREEN** (W-156's 9/2,583 + W-156b's auto-drill sixth arm + the wave's own 7) | `regression-w157.log` |
| The drift CLI | **441 = 441** (zero new keys — the §12 module-register reuse; the grant count stays 20) | (run inline) |
| docs:validate | **35/35** | (run inline) |
| id-ledger | **0 errors** (implemented G 74 · INV 42 · BR 108 — the 060 reservations never touched) | (run inline) |
| api unit battery | **1,347/1,347** (107 files — after the two catch-#1 fixes; the first run's 3 failures preserved in the session transcript) | `battery-w157.log` |
| typecheck (the FULL monorepo) | **8/8** (the api workspace re-executed fresh at the fixed head; the 7 replays built this session) | `typecheck-w157.log` |
| lint (the FULL monorepo) | **8/8** (same) | `lint-w157.log` |
| ROUTE_PERMISSIONS / SESSION_ROUTES / PUBLIC_ROUTES | **1,577 / 41 / 22** (the five new quota-console + backup-export routes; counted at the array — `permission: "` = 1,577 exactly) | (counted inline) |
