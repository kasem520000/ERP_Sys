# PHASE-061 W-205 (T-15) — THE DB GATES SUMMARY

**Scope:** the DB-side full local gates (the W-189 discipline, adapted verbatim): the
pre-isolation mandate FIRST (the TWENTY standalone isolates — the NINETEEN standing +
`isolate-pos-explain`, the OA-06 EXPLAIN budgets' own isolation law), the
chain-from-zero proofs ×2 (the chain 0219), then the full chunked DB sweep
(smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + **e1-pos-retail** — the NINE new pos
retail spec files). The unit/CLI battery, typecheck, and lint stand in their own
sessions — NOT this envelope.

**The verdict law honored throughout:** vitest 3.2.7 under `vitest.db.config.ts` can
exit 0 even on failures (the W-170 pathology, reproduced again in this very sweep —
both RED runs below carried `EXIT=0`); every verdict here comes from the PARSED
VITEST SUMMARY lines (zero failed, zero skipped), never the exit code alone.
Each part ran in its own process with its own embedded PG16, strictly sequentially
(the shared state file; never two DB runs concurrently).

## THE ENVELOPE INFRA (adapted from the 060 envelope)

- `parts.json` — the 060 structure EXACTLY (same part ids, same file lists, verified
  byte-identical per part against `phase060-w189/parts.json`), plus the two additions:
  `isolate-pos-explain` (1 file) and `e1-pos-retail` (9 files). **Parts 49 ·
  file-entries 446** vs the 060 baseline **47/436** (+1 part +1 file, +1 part +9 files).
  Every listed file verified to exist on disk; `pos/golden.spec.ts` keeps its 060
  membership (chunk-a11).
- `run-part.sh` — the 060 hardened v2 runner with ROOT fixed to
  `/home/z/my-project/ERP_Sys_work` (the 060 copy hardcodes `/home/z/ERP_Sys_fresh`),
  `export PATH="$HOME/.local/bin:$PATH"` present; the verdict parses the summary lines
  (failure tokens, "Unhandled Error", and the skip floor all fail a part).
- `sweep-w205.sh` — the 060 three-phase shape (Phase 1 isolates → Phase 2 chain ×2 →
  Phase 3 chunk sweep), same ROOT fix, parts.json-consumed; ends after Phase 3.
- `chain-from-zero-w205.mjs` (+ the standing root copy
  `../phase061-w205-chain-from-zero.mjs`, identical) — the W-203 harness with its
  checks verbatim (the scratch embedded PG, drizzle-kit migrate,
  applied === journalCount === schema_version, the 0219 retail-manifest verification,
  check-rls); only the port base (16025/16026 vs the W-203 16015/16016) and the
  run-tag strings differ.

## PHASE 1 — THE TWENTY ISOLATES STANDALONE (10:25:10 → 10:32:30, ~7m20s)

| part | files | tests |
|---|---|---|
| isolate-soak | 1 | 1 passed (1) |
| isolate-fcm | 1 | 8 passed (8) |
| isolate-email | 1 | 5 passed (5) |
| isolate-cmms-sweep | 1 | 4 passed (4) |
| isolate-quality-sweep | 1 | 4 passed (4) |
| isolate-trade-sweep | 1 | 6 passed (6) |
| isolate-workflow-sweep | 1 | 9 passed (9) |
| isolate-guarantees-sweep | 1 | 5 passed (5) |
| isolate-tax-sweep | 1 | 4 passed (4) |
| isolate-webhook-sweep | 1 | 11 passed (11) |
| isolate-store-import | 1 | 12 passed (12) |
| isolate-carrier-poll | 1 | 8 passed (8) |
| isolate-bank-feed-fetch | 1 | 5 passed (5) |
| isolate-schedule-delivery-sweep | 1 | 6 passed (6) |
| isolate-alert-eval-sweep | 1 | 6 passed (6) |
| isolate-kpi-snapshot-sweep | 1 | 4 passed (4) |
| isolate-retention-sweep | 1 | 7 passed (7) |
| isolate-ldap-sync | 1 | 13 passed (13) |
| isolate-fraud-eval-sweep | 1 | 6 passed (6) |
| **isolate-pos-explain** (the TWENTIETH — new) | 1 | **8 passed (8)** — the P1–P8 hot-path budgets, every one index-driven |

**20/20 GREEN — 132 tests, 0 failed, 0 skipped.**

## PHASE 2 — THE CHAIN FROM ZERO ×2 (10:32:30 → 10:32:43)

Both runs identical (`chain-from-zero-1.log`, `chain-from-zero-2.log`):

```
[chain-run-N] CHAIN_219_APPLIED — schema_version=219 · journal=219
[chain-run-N] 0219 enablement: retail_keys=12 · pos_retail_suite_count=1 · other_templates=0
[chain-run-N] retail required_feature_keys :: [..., "pos.terminals", "pos.sales",
               "pos.offline_queue", "pos.receipts", "treasury.cashier_shifts", "pos.retail_suite"]
[chain-run-N] [check-rls] exit=0 :: > tsx scripts/check-rls.ts | [check-rls] OK — 472 catalog tables
[chain-run-N] SCRATCH_STOPPED exit=0
```

Applied 219 === journal 219 === schema_version 219; the guarded 0219 jsonb_set append
verified live (`pos.retail_suite` exactly once in industry.retail, zero other
templates); check-rls **OK 472** on the scratch instance; scratch PG stopped cleanly.

## PHASE 3 — THE FULL CHUNKED DB SWEEP (10:32:43 → 10:46:45, ~14m02s; + the two re-runs)

| part | files | tests |
|---|---|---|
| chunk-smoke | 3 | 2,682 passed (2,682) |
| chunk-a1 | 20 | 188 passed (188) |
| chunk-a2 | 20 | 146 passed (146) — **after the fix, re-run GREEN** (first run RED: 5 failed) |
| chunk-a3 | 20 | 178 passed (178) |
| chunk-a4 | 20 | 143 passed (143) |
| chunk-a5 | 20 | 156 passed (156) |
| chunk-a6 | 20 | 190 passed (190) |
| chunk-a7 | 20 | 115 passed (115) |
| chunk-a8 | 20 | 105 passed (105) |
| chunk-a9 | 20 | 140 passed (140) |
| chunk-a10 | 20 | 171 passed (171) |
| chunk-a11 | 20 | 167 passed (167) — **after the re-run GREEN** (first run RED: 1 failed) |
| chunk-a12 | 20 | 178 passed (178) |
| chunk-a13 | 20 | 204 passed (204) |
| chunk-a14 | 20 | 157 passed (157) |
| chunk-a15 | 20 | 172 passed (172) |
| chunk-a16 | 20 | 140 passed (140) |
| chunk-a17 | 20 | 158 passed (158) |
| chunk-a18 | 20 | 213 passed (213) |
| chunk-b1 | 9 | 111 passed (111) |
| chunk-b2 | 10 | 63 passed (63) |
| chunk-b3 | 6 | 64 passed (64) |
| chunk-c1 | 12 | 70 passed (70) |
| chunk-c2 | 4 | 15 passed (15) |
| chunk-d1 | 4 | 28 passed (28) |
| chunk-d2 | 3 | 21 passed (21) |
| chunk-d3 | 4 | 23 passed (23) |
| chunk-d4 | 2 | 21 passed (21) |
| **e1-pos-retail** (new) | 9 | **60 passed (60)** — gift-cards · gift-card-liability · e-receipts · pos-ext-api · hardware-profiles · scale-parse · offline-policy · loyalty-core · loyalty-sweep-tiers |

**The smoke part (the 472 head + the A1–A10 generated attack suite):** identity-
isolation **2,663** + platform-isolation **12** + migrations **7** = **2,682**. The
isolation suite proper (identity + platform) = **2,675/2,675 — the W-193 standing
count, matched exactly** (the W-193 README's "2,675" was the combined isolation
suite; the identity file alone went 2,621 at W-189 → 2,663 at W-193 when the seven
new pos tables' A-arms landed — +42 — and stands unchanged at W-205).

## THE TOTALS

- **Parts run: 49** (20 isolates + 29 sweep) — **49/49 GREEN, 0 failed, 0 skipped.**
- **File-entries: 446** (the parsed "Test Files" sums to exactly 446 — every part
  green, no file missed, no double-entry).
- **TOTAL tests: 6,211 GREEN / 0 failed / 0 skipped.**
  Accounting: 6,101 (the W-189 baseline) **+ 42** (the W-193 identity-isolation
  A-arms for the seven pos tables, standing since W-193 and swept here for the first
  full-sweep since — the task's ≈6,169 estimate counted only the 68 new pos tests
  and not this already-standing +42) **+ 60** (e1-pos-retail) **+ 8**
  (isolate-pos-explain) = **6,211**.
- **Durations:** Phase 1 ~7m20s · Phase 2 ~13s (each chain run ~6s wall: scratch PG
  boot + 219 migrations + check-rls + stop) · Phase 3 ~14m02s · **whole sweep
  10:25:10 → 10:46:45 = 21m35s** · the two re-runs +~2m40s (a2 35.5s, a11 98.7s).

## THE HONEST CATCHES (each caught by this sweep's own discipline, both re-proven)

1. **chunk-a2 RED at first run (2 files · 5 tests, `db-chunk-a2-RED.log`, EXIT=0 —
   the pathology on display again)** — two independent, both NOT this wave's change:
   - *`api_platform/api-key-lifecycle.db.spec.ts` — the pin-site lag (the W-157/W-170
     class, this site's own prior precedent):* the W-193 `0215_pos_grants` seed
     legitimately landed the FIVE pos.* keys (454 → 459, zero-drift proven at W-193
     by the drift CLI), but this spec's pinned reader copy still said 454 — the file
     sat outside every DB run since the 060 sweep (the W-194…W-204 waves ran
     targeted families only, never chunk-a2). **Fix:** the pin extended to **459**
     at the claim site with the dated note (the file's own four-wave note history
     continued).
   - *`billing/readonly-sweep.db.spec.ts` — the R-04 TENANT_LIMITER crossing:* the
     registry's state-changing tenant-plane probes grew 988 → 999+ since the W-189
     sweep (the W-196/W-199/W-202 route families), and this sweep's own sequential
     single-tenant probe stream crossed the limiter's 1000-per-10s default
     mid-suite — the later tests' session requests 429'd (TENANT_RATE_LIMITED)
     instead of exercising the read-only grace plane. **Fix:** the limiter's own
     documented TEST-ONLY per-key reset seam
     (`TENANT_LIMITER.reset("tenant:${TENANT_RO}")` — rate-limiter.ts "@internal
     TEST-ONLY"), the fixture tenant's budget refreshed every 200 probes; the sweep
     proves the READ-ONLY INTERCEPTOR, never the burst limiter.
   **Re-run GREEN: 20 files · 146/146** (`db-chunk-a2.log`).
2. **chunk-a11 RED at first run (1 file · 1 test, `db-chunk-a11-RED.log`)** —
   `performance/ga-full-load.db.spec.ts` §4 queue health: "the drain was not
   SUSTAINED at the window's close: last two samples [9, 8] vs the opening ceiling
   7" — a machine-load timing flake in the performance-tier queue-drain window
   assertion (no change to that file; not this wave's change — the wave touches
   docs + the pos retail specs only). **Re-run GREEN: 20 files · 167/167**
   (`db-chunk-a11.log`).

## THE ENVELOPE CONTENTS

`parts.json` · `run-part.sh` · `sweep-w205.sh` · `chain-from-zero-w205.mjs` ·
`chain-from-zero-1.log` · `chain-from-zero-2.log` · `progress-w205.log` ·
`sweep-nohup-w205.log` · `db-isolate-*.log` ×20 · `db-chunk-smoke.log` ·
`db-chunk-a1…a18.log` · `db-chunk-b1…b3.log` · `db-chunk-c1…c2.log` ·
`db-chunk-d1…d4.log` · `db-e1-pos-retail.log` · `db-chunk-a2-RED.log` ·
`db-chunk-a11-RED.log` · `GATES-SUMMARY.md` (this file). The standing root copy
`../phase061-w205-chain-from-zero.mjs` rides alongside (identical to the envelope
copy). NOT committed (per the task order — a later agent lands the README and the
commit).
