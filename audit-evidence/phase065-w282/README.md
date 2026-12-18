# PHASE-065 W-282 — THE FULL LOCAL GATES (T-15) — the evidence envelope

The wave's own harness + logs + the GATES-SUMMARY (the verdict record):

- `sweep-w282.sh` + `run-part.sh` + `parts.json` — the master DB sweep harness
  (the W-264 runner verbatim, adapted: the envelope paths to phase065-w282, the
  chain head rendered LIVE from the journal at 248 — never a hardcoded stale copy,
  the chain harness `chain-from-zero-w282.mjs` (port base 16075), and the ELEVEN new
  065 growth parts e16–e26 — 63 → **74 parts**; the verdict law hardened: every
  verdict from the PARSED vitest summary, never the exit code alone).
- `chain-from-zero-w282.mjs` + `chain-from-zero-1.log` / `-2.log` — the
  chain-from-zero proofs ×2 (CHAIN_248_APPLIED both; the 0239 grants block
  re-authored for the 065 shape — permissions_total=483, the SIX keys, the two
  flags on ALL THREE plans, the ELEVEN growth tables; check-rls 504).
- `progress-w282.log` + `sweep-w282.out` — the sweep's live ledger (the 20 isolates
  + the chain ×2 + the 54 chunked parts, first-run verdicts verbatim incl. the
  13 FAILED lines).
- `db-*.log` — every part's own run log, 100 files: the 74 green mains + the 13
  first-run RED archives + their 13 green `-fixed` re-runs (12 pin-site parts +
  the soak flake). `parts.json` holds the 74-part → 476-file coverage map (0
  missing, 0 extra — the colliders isolated per the chunk-isolation law).
- `battery-*.log` — the 8-package unit battery (api 2,079/171 · web 1,145/193 ·
  mobile 398/28 · desktop 274/16 · contracts 73/3 · ui 48/3 · domain-core 38/6 ·
  sync-core 36/5 = 4,091/425; the api RED first log preserved as
  `battery-api-RED.log`) + `ux-battery-w282.log` (the catch-5 re-proof 154/154) +
  `api-typecheck-w282.log`.
- `typecheck-8pkgs.log` + `lint-8pkgs.log` — the gates-head windows (forced,
  --concurrency=1, the preview stopped; Tasks: 8 successful, 8 total both).
- `cli-*.log` — the standing CLI family (all green): observability · deps ·
  desktop-shell · docs · drift · i18n · id-ledger · manifests · mobile-i18n ·
  mobile-shell · mobile-tokens · no-fabricated-rates · token-contrast ·
  ui-catalog · capabilities + `cli-depcruise-w282.log` (0 violations / 3,554
  modules / 26,235 dependencies; the RED first run preserved as
  `cli-depcruise-w282-RED.log`) + `cli-history-secrets-slices.log` (6 slices, 211
  commits, 0 raw hits) + `cli-history-secrets-finalize.log` (0 violations ·
  16,274 allowlisted) + `history-secrets.state.jsonl` (the slices' shared state).
- `boundary-negative-{test,i18n,ui}-w282.log` — the three boundary negatives
  (teeth proven: ESLint exits 1 · the parity checker fails its drifting fixture ·
  all four UI rules fail their fixtures).
- `gates.log` — the per-wave gates record (the parsed verdicts, the five catches,
  the disclosures).
- `GATES-SUMMARY.md` — the verdict record with the honest catch ledger (NINE
  disclosures, every catch repaired + re-proven in the same increment).

**How to re-verify from this envelope:** the sweep verdicts are self-contained —
`grep -l VERDICT=GREEN audit-evidence/phase065-w282/db-*.log | grep -v RED | grep
-v fixed | wc -l` → 74 mains (the 13 `-RED` archives carry VERDICT=RED; the 13
`-fixed` re-runs + the 74 mains carry the GREEN); `grep -h "Tests" db-*.log | grep
-v RED | grep -v fixed` re-sums to 6,614; the chain lines
`grep -h "CHAIN_248_APPLIED\|check-rls\|permissions_total" chain-from-zero-{1,2}.log`;
the battery summaries are the `Test Files`/`Tests` tail lines of `battery-*.log`;
the CLI verdict lines are quoted verbatim in `gates.log`.

The wave closes at its own commit, pushed at its own completion. NOT production
approval — تسليم لا قبول.
