# PHASE-052 W-49 (THE REPORTS — GATE INCREMENT) evidence — 2026-11-28 (T-14, orchestrator; the gate record per the ratified عرف 049 option (a))

Every log below was generated THIS session (the gate session, 2026-11-28
20:38–21:20 UTC) against the W-49 step-1 head's tree (`9b06403` pushed
at its own completion 02:08:51Z by the delivery session, per the owner's
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»). The
delivery session was cut short inside its own gate preparation — its
four gate-prep refinements (mtime-stamped 02:09–02:19, below) were
recovered from its workspace, verified against this session's runs, and
ride THIS increment; the whole exit battery is this session's own fresh
execution. The wave is the APPROVED PLAN's §3 W-49 (the two report
contracts, registry 126 → 128, ALL PIN SITES TOGETHER — D-15) under the
owner's launch authorization (إذن إطلاق ONLY, NEVER production approval
— تسليم لا قبول; the reservations G-67 · INV-037 — NO BR this phase —
لا كتابة خارجها).

## §0a FIRST — the local-vs-remote verification (the wave's first act, re-proven at the gate)

- The remote verified first: `main @ 9b06403` (the W-49 step-1 head,
  pushed at its own completion) — HEAD = origin/main; the SIX annotated
  tag anchors walked intact: `phase/051` = `c5175ff` · `phase/050` =
  `01f61a7` · `phase/049` = `41c3701` · `phase/048` = `ba459ff` ·
  `phase/047` = `5b73bd1` · `phase/046` = `4ddb39f` (re-proven by this
  session's history-secrets run: 0 violations, 8,237 allowlisted fixture
  hits across the 12 documented allowlist paths — the window's shift:
  +58 over W-48's 8,179, the W-46…W-49 fixture content).
- **THE ENVIRONMENT RESET DISCLOSED (the TENTH — the honest continuation
  law):** the prior sessions' workspace
  (`ERP_Sys_clone`) was found PRUNED between sessions — a storage-sync
  truncation, never a code state (95 of 132 migrations present; the
  048/049/050/051 wave files missing while the W-43…W-49 workflow files
  stood current). This session therefore re-cloned `origin/main` at the
  verified head `9b06403` (full history — 344 commits, the tag anchors
  fetched), applied the delivery session's four gate-prep refinements,
  and re-provisioned the environment BEFORE any run: `pnpm install
  --frozen-lockfile` (pnpm 9.15.9, node v24.22.3) · the
  **chromium-1248 headless-shell pair re-downloaded** (the first unit
  run's honest red — below) · **the pnpm-shim law** (the DB harness's
  global-setup spawns `pnpm` DIRECTLY via spawnSync — a corepack-only
  PATH fails with an exit-null drizzle spawn; the `~/.local/bin` shim
  provisioned before the first isolate — a candidate platform note for
  every fresh environment).

## The wave's acts (one delivery commit + this gate increment — every step pushed at its own commit per the owner's standing order)

1. **STEP 1 — THE TWO REPORT CONTRACTS** (`9b06403`, T-14): the
   WorkflowReportQueriesService (`registry/workflow/workflow-queries.ts`
   — the 051 trade pattern verbatim: pendingApprovals at the TENANT
   register's breadth with the aging figures THE DB'S OWN CLOCK COMPUTES
   inside the SQL + the snapshot's own bilingual step names + the
   document briefs through the engine's own per-entity reads; slaAging —
   the escalation plane's own figures, the sweep's stamps read, never
   recomputed; the report is a read, never the alerting act) + the two
   contracts `workflow.pending-approvals` (§12 key workflow.inbox.act)
   and `workflow.sla-aging` (§12 key workflow.escalation.manage; the
   W-10 three step types ONLY; the aging buckets ≤24h · 24–48h · >48h)
   + the registration (ReportCategory/DataSourceModule `workflow` ·
   MODULE_DATA_PHASE window 51 → 52 · the registry index · the services
   locator · the wiring spec 126 → 128 · the reporting fixtures' known
   permissions · REPORT_CATALOG's two §9 rows + the phase-history row)
   + the DB spec (6 arms) — the DB roster 321 → 322 (the reports spec
   joins chunk-a 133 → 134; `parts.json` updated).
2. **THE GATE INCREMENT** (this commit): the delivery session's four
   gate-prep refinements (below — the honest completion of step 1's ALL
   PIN SITES TOGETHER law) + the exit battery (this envelope) + the
   ledger's W-49 dated note (**the reports exit discharged**) + the
   NEXT_ACTION/IMPLEMENTATION_STATUS dated headers.

## THE GATE-PREP REFINEMENTS (the delivery session's own 02:09–02:19 files, recovered and re-proven here)

1. **`reporting.module.ts`** — the module's §12 register gains the two
   workflow report keys (`workflow.inbox.act` ·
   `workflow.escalation.manage` — the same §12 module-register
   convention: the two contracts ride the module's own keys the
   /workflow routes ride; the 0130-seeded matrix §3.30 rows).
2. **`trade-reports.db.spec.ts`** — the 128 pin (126 → 128, dated
   2026-11-28 W-49 T-14).
3. **`consolidation-contracts.spec.ts`** — the same 128 pins + the two
   workflow keys in its KNOWN_PERMISSIONS fixture (dated).
4. **`workflow-reports.db.spec.ts` — THE LADDER-LAW REFINEMENT:** the
   pending-approvals register is TENANT-WIDE, so the ladder arm asserts
   the future TASK sibling's OWN absence
   (`rows.some(r => r.key === futureSiblingId) === false`) — never a
   total row length the shared tenant's prior worlds would move. The
   refined arm ran green inside the family battery below.

## THE SEVEN STANDING ISOLATES standalone FIRST (the pre-isolation mandate — the SEVENTH from W-45)

| Isolate | Files · Tests | Log |
|---|---|---|
| soak | 1 · 1 | `isolate-soak.log` |
| fcm | 1 · 8 | `isolate-fcm.log` |
| email | 1 · 5 | `isolate-email.log` |
| the cmms sweep | 1 · 4 | `isolate-sweep.log` |
| the quality calibration sweep | 1 · 4 | `isolate-quality-sweep.log` |
| the trade expiry sweep | 1 · 6 | `isolate-trade-sweep.log` |
| THE WORKFLOW ESCALATION SWEEP (the SEVENTH) | 1 · 9 | `isolate-workflow-sweep.log` |

## THE AFFECTED-FOLDER BATTERY (the mid-wave scope-label law — the full DB suite re-runs at W-43/W-51; this wave runs its folders)

| Part | Files · Tests | Log |
|---|---|---|
| the workflow family (schema · engine · delegation/escalation · the sweep · the bridge · the deeplink-tasks · **THE REPORTS SPEC — the family's seventh member**) — the new providers boot clean under the real AppModule | 7 · 103 | `db-affected-workflow-family.log` |
| the trade-reports DB spec (the 128 pin re-proven at the gate head) | 1 · 7 | `db-affected-trade-reports.log` |
| the affected unit specs standalone (reporting-unit 42 — the catalog↔registry reconciliation's own arm · consolidation-contracts 6 — the 128 pins · report-pack-wiring 5 — the wiring 126 → 128) | 3 · 53 | `unit-affected-reporting.log` |

The DB roster stands at **322** (the reports spec joined chunk-a at
step 1: 133 → 134; `parts.json` carried as reference; the full
envelope at the standing count is W-51's).

## THE STANDING BATTERY (every log this session, every stamp green, at the final code state)

| Check | Result | Log |
|---|---|---|
| typecheck | 8/8 (0 cached — the code changed, fresh runs) | `typecheck.log` |
| lint | 8/8 (0 cached) | `lint.log` |
| unit workspace | 8/8 — **2,290 tests standing (zero net delta: the wave re-pinned the registry-count arms in place; the reports spec's 6 arms ride the DB roster)** — api 1,181 · web 269 · mobile 393 · desktop 274 · ui 43 · contracts 56 · domain-core 38 · sync-core 36 | `unit-workspace.log` |
| depcruise | clean **2,336 · 17,438** (+4/+25 dated — the two contracts + the queries service + the DB spec; zero cycles) | `depcruise.log` |
| ROUTE_PERMISSIONS | **1,222 standing** + SESSION_ROUTES **32** (zero routes this wave — the reports ride the engine's own surfaces) | `route-permissions-recount.log` |
| permissions drift | 366 = 366 (zero new keys — the two contracts bind the 0130-seeded rows via the module's §12 register) | `permissions-drift.log` |
| i18n parity | **7,748 = 7,748 standing** (no delta — the reports wave touches no web keys) | `i18n-parity.log` |
| mobile tokens + i18n | 50/50 derivations · parity OK — **371 = 371 standing** | `mobile-tokens.log` · `mobile-i18n.log` |
| manifests | 13/13 | `manifests.log` |
| docs:validate | 33/33 (the ledger edits ride this increment) | `docs-validate.log` |
| id-ledger | 0 errors + the self-test ALL-PROBES OK (probe 7 stands at G-67/PHASE-052, claimant PHASE-053 — the flip is W-51's) | `id-ledger.log` · `id-ledger-self-test.log` |
| history-secrets | 0 violations · **8,237** allowlisted hits (the window's shift +58 — the W-46…W-49 fixture content; the SIX tag anchors walked, all untouched) | `history-secrets.log` |
| capabilities matrix | agree | `capabilities.log` |
| the shells | PASS / PASS | `desktop-shell.log` · `mobile-shell.log` |
| boundary-negative | PASS | `boundary-negative.log` |

## THE HONEST CATCHES (disclosed — the battery's own record)

1. **THE CHROMIUM-1248 RE-PROVISIONING** — the environment reset's own
   catch: the fresh clone's first unit-workspace run went RED on
   `zatca-qr-decode.spec.ts` (the headless shell absent — the
   environment, never the code; 1,178 passed | the suite failed to
   launch). The 1248 pair provisioned BEFORE the re-run; the re-run 8/8
   green with api 1,181 — the red log superseded by the green re-run in
   `unit-workspace.log` (the W-43 env-prep disclosure class, the same
   honest shape).
2. **THE SOAK ISOLATE'S FIRST WINDOW CUT** — the first soak attempt was
   cut mid-window by the session's own wrapper timeout (the ~4-minute
   steady window vs a 145s budget); the cut log honestly carried NO
   stamp (the summary-guard law held — a cut run never stamps a false
   0). Re-run with the full window: 1 · 1 green, `VITEST_EXIT=0`.
3. **THE Pnpm-SHIM LAW** — the DB harness's `spawnSync("pnpm")` fails
   with an exit-null drizzle spawn on corepack-only PATHs (no `pnpm`
   binary); the `~/.local/bin` shim provisioned before the first
   isolate. Disclosed as a platform note: every fresh environment needs
   the shim BEFORE the DB family runs.

## THE W-49 EXIT DISCHARGED: the report arms green

The catalog↔registry reconciliation green — reporting-unit's own arm
"**the 128 frozen contracts validate against the known-permission
catalog**" (the boot rule's registry ↔ seeded-catalog parity) + the
wiring spec's 126 → 128 + REPORT_CATALOG's two §9 rows — and the specs
green: the reports DB spec's 6 arms ALL GREEN over real embedded PG16
(the pending-approvals register with the engine-verbatim law + the
clock law + THE LADDER LAW (the refined sibling-absence arm) + the
overdue-only filter · the SLA-aging register with the
REPORT-NEVER-ALERTS law + the buckets · the deny paths (one per
contract) · the tenant-isolation floor · the registry's own two rows)
+ the trade-reports 128 pin + the consolidation 128 pins — **the
D-15 ALL PIN SITES TOGETHER law closed by this increment's four
refinements.**

The exact commit count declared: the wave = **2 commits** (step 1
`9b06403` + this gate increment).

NEXT: **W-50 THE PROOF PACK** (T-09 — the G-67 golden transcript with
the MANDATORY failure pack · the INV-037 immutability golden (the
RED/GREEN invariant pair) · the RLS attack matrix A1–A10 over the SIX
tables · the OA-06 EXPLAIN budgets (the instances' entity lookup + the
step instances' assignee lookup — the stable index-driven law); exit:
acceptance #4's golden + #8 green — #1…#9 ALL GREEN).

NOT production approval — تسليم لا قبول.
