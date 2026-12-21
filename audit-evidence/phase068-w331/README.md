# PHASE-068 · W-331 (T-13 — THE FULL LOCAL GATES) — the evidence envelope

**Sessions:** 2026-12-21 (Tasks 16a/16b stage-1 → 17–23 stage-2 → 24 the
envelope + the commit). **Standing head:** the stage-1 commit `9613ca12`
(environmental repairs — the commit this envelope's stage 2 rides); the full
wave commits on top of it. **The head's constants:** the chain **271** · the
catalog **535** · the drift **512**.

The 067 precedent (W-315, T-13 the same slot) carried its gates record in its
COMMIT SUBJECT — its envelope has no README; this README mirrors that
subject's structure + the 068 wave-README conventions, with every number below
re-parsed from this envelope's own logs at authoring time.

## The wave's mission

The master plan's W-331 row (T-13): **the full local gates of PHASE-068 at the
chain-271 / 535-catalog head** — the environmental repairs the fresh container
demanded → the 068 docs canon → the 109-part sequential full DB sweep (every
live `src/__db__` spec exactly once + the TEN 068 writer-suite batteries
standalone-first + the chain-from-zero ×2) → the 8-package unit battery →
typecheck → lint → every CLI + the three boundary negatives → the preview
restart → this envelope + the commit. Everything GREEN, every catch repaired +
re-proven in the same increment, the honest record below.

## Stage 1 — the environmental repairs (committed at `9613ca12`)

Two blockers stood between the fresh container and ANY gate:

- **[A] THE CHROMIUM_HEADLESS_SHELL-1248 PROVISIONING** — the zatca-qr-decode
  battery's `browserType.launch` failed (`Executable doesn't exist at
  ~/.cache/ms-playwright/chromium_headless_shell-1248`) — the W-315 [f]
  container-purge class (the fresh container's cache carries only the 1200
  pin). Provisioned via `pnpm exec playwright install chromium-headless-shell`;
  the spec's `chromium.launch({headless:true})` found its pinned browser → the
  battery 3/3 GREEN (`env-repairs.log` [A]).
- **[B] THE DI-METADATA TRANSFORM FIX (the pipeline root cause)** — vitest
  3.2.7 → vite 7.3.7's esbuild pipeline **NEVER passes emitDecoratorMetadata**
  (`transformWithEsbuild` whitelists `experimentalDecorators` but not
  `emitDecoratorMetadata`, and vitest's own config layer rebuilds the esbuild
  option keeping only `target`) — `design:paramtypes` was ABSENT for every
  decorated class under every vitest run, so every full-AppModule DB spec
  crashed at NestFactory DI (`UndefinedDependencyException` on
  SupplierInvoiceService). Masked in the unit suite because no unit spec boots
  the full AppModule (manual constructions + explicit `@Inject` — the W-226
  law). THE FIX: `apps/api/vitest.decorator-metadata.ts` — a shared vite
  plugin using TypeScript's own `transpileModule` with the tsconfig's exact
  decorator semantics, ZERO new deps — mounted with `esbuild:false` (the one
  option vitest preserves verbatim) across `vitest.config.ts` +
  `vitest.db.config.ts` + `vitest.db-min.config.ts`. A pipeline-level repair,
  no per-spec workaround. THE TIMING DISCLOSURE (the esbuild:false trade-off):
  ≈+1.8s on the 65-test transform-dominated unit run (measured A/B 4.21s →
  6.0s, ≈1.4× micro-scale), no >2× degradation anywhere; the DB runs are
  dominated by the embedded-PG + AppModule boot — the W-327 gate-[8]
  disclosure's fix obligation discharged (`env-repairs.log` [B.8]).

**THE THREE LATENT BUGS THE FIX UNMASKED** (all PRE-EXISTING at HEAD c0316d17,
equally present in the production dist — the metadata-less era had masked
them; all repaired in the same increment per the module's own precedents):

1. **TaxCalendarService's plain inbox** — `InboxService` DI param was NEVER
   resolvable (TaxModule imports accounting/audit/files ONLY,
   DEPENDENCY_RULES §2). The inbox now CONSTRUCTED
   (`private readonly inbox = new InboxService()` — the
   submissions/registry-service sibling precedent; InboxService stateless).
2. **CardsService's `import type` ExpenseService** — a type-only import is
   ERASED at emit, putting `undefined` INTO `design:paramtypes` even under
   tsc. Now a value import.
3. **The W-330 reporting boot-set lag** (the W-189 class, FOURTH occurrence) —
   the three 068 report contracts' keys (`accounting.allocation.read` +
   `sales.recurring.manage` + `sales.contract-balances.read`, all live matrix
   keys ×12/×11/×4 routes) added to the boot-validation
   `KNOWN_PERMISSION_KEYS`. At W-330 every full-AppModule boot died at the DI
   crash before this init hook could fire — the lag was invisible at its own
   gates.

THE PROOFS (`env-repairs.log` [B.4]–[B.9]): the three previously-crashing
full-AppModule specs GREEN through the repaired pipeline — crm/contracts 20 +
crm/billing 12 + crm/deferral 7 = **39/39** — + the no-regression proofs:
RLS 7/7 · accrual goldens 8/8 · the unit families 31/17/17 (65/65) · the
repaired families re-proven tax-calendar 4/4 + cards 6/6 + reporting 42/42 +
pack-wiring 5/5 · eslint clean on every touched file.

## Stage 2a — the docs canon (7 files, `docs:validate` 35/35 at every step)

| File | The edit |
|------|----------|
| `docs/database/DATA_DICTIONARY.md` | **§23 "Schedule & recurrence vocabulary (PHASE-068)" AUTHORED** (the §22 format: the 15-row vocabulary table — allocation_schedules/lines · recurring_invoice_runs · standing_orders · subscription_usage_events · contract_balances · the recurring_journals 4-col extension · the invoice-line deferral flags · the 0271 escalation columns) |
| `docs/accounting/ACCOUNTING_ENGINE_SPECIFICATION.md` | **§14 "Accrual & recurring-commerce postings (PHASE-068)" AUTHORED** (the §13 format: the 5-row family table G-89 deferred · G-90 prepaid · G-91 the pair · G-92 recognition · G-93 the derivation stamps + the closing discipline) |
| `docs/accounting/PERIOD_CLOSING.md` | **§2b "The accrual auto-reversal section (W-324 — BR-119/G-91)" AUTHORED** (the SIXTH process review + what released/what remains/what reverses tomorrow) |
| `docs/database/ENTITY_CATALOG.md` | REPAIRED: the 0271 service-contract escalation additive-columns paragraph (the W-327 disclosure note that had ridden only the migration head) + the section header 270 → the dated 271 bracket (the count stays 535) |
| `docs/offline/OFFLINE_CAPABILITIES_MATRIX.md` | **row #49 AUTHORED** (the CR-36 g N/A-recorded row, the 067 row #48 precedent) |
| `docs/planning/RELEASE_STRATEGY.md` | **the 068 rider AUTHORED** (the 067 W-315 header-rider precedent: PHASE-068 at the 271-chain/535-catalog head + the W-332/W-333 closure disposition) |
| `docs/accounting/JOURNAL_RULES.md` | **the G-91 canon wording REPAIRED** (stage 2b: `accrual_period_key` + `reversal_scheduled_for` are RUNTIME-COMPUTED values, never stored columns — the provenance verified against 0267_allocation_engine.sql L259-265 + accrual-service.ts before the edit) |

Verify-only (already done at their own waves): `FEATURE_CATALOG.md` (the 068
pack at W-319) + `SUBSCRIPTION_AND_ENTITLEMENTS.md` (W-319). The full survey
record: `stage2a-docs.log` + `stage2b.log`.

## Stage 2 — the sweep adaptation (the disclosed diff vs the W-315 harness)

`sweep-adaptation.md` carries the full disclosed diff. Summary: the W-315
harness (`run-part.sh` + `parts.json` + `sweep-w315.sh` +
`chain-from-zero-w315.mjs`) re-based into this envelope with — **the 109-part
structure**: all 93 W-315 keys RETAINED byte-identical (verified live: every
file exists; the union covers 495/501 live `src/__db__` specs) + **the TEN 068
standing parts** (w320–w329, one per writer wave W-320…W-329, each carrying
the wave's own battery: the unit spec(s) + the DB twin where one exists — the
DB twins double-run as their own e-parts, the 067 standing-then-chunk law) +
**the SIX 068 e-parts e46–e51** (one per 068-authored DB spec file — the git
enumeration `f9002eef..9613ca12` returns exactly the six) — the coverage
closes at **501/501 live `src/__db__` spec files exactly-once**. THE ONE
STRUCTURAL RUNNER EXTENSION: the lane-aware invocation (files under
`src/__db__/` → `pnpm test:db`, files outside → `pnpm test`; mixed parts = two
sequential invocations into ONE log with `[lane: db]`/`[lane: unit]` markers;
a new "No test files found" = RED floor). The driver: the chain head rendered
LIVE from `_journal.json` (**271** at this tree), the port base **16125** (the
collision-avoidance ladder's next rung: … W-319 16105 · W-327 16115 · W-331
16125), the strict sequential shared-state-file law verbatim. The chain
harness re-based from the W-327 head's own proof (the verification block
verbatim: 271 · the 0271 escalation columns 7/7 + 5 CHECKs + the partial index
· the 0270 grants 512/9/9/9/4/2/0 · the THREE family flags starter=[] /
business=3 / enterprise=3 · the SEVEN 068 tables 7/7 · the live-derived 535
· check-rls OK).

## The sweep results — THE DB LANE 111/111 EFFECTIVE

Driver PID 8328, 13:47:39 → 14:27:51 UTC (~40 min, strictly sequential), then
the four post-sweep re-proves 14:39–14:43 (`progress-w331.log` +
`lag-repairs.log` + `soak-reprove.log`). **Every count below is the part log's
own parsed summary "Tests N passed (N)" + "VERDICT=GREEN(exit=0 summary=0)"**
(the W-170 verdict law — never the exit code alone):

| Phase | Parts | Tests | Composition |
|-------|------|-------|-------------|
| **0 — the TEN 068 standing writer-suite batteries** | 10/10 GREEN | **213** | w320 allocation 31 · w321 deferred-revenue 22 · w322 recognition 21 · w323 prepaid 25 · w324 auto-reversal 21 (db 3 + unit 18) · w325 recurring-invoices 20 (3+17) · w326 standing-orders 23 (3+20) · w327 subscription-depth 14 · w328 contract-balances 21 (4+17) · w329 goldens/RLS 15 (8+7) |
| **1 — the TWENTY standing isolates** | 20/20 GREEN | **132** | soak 1 (the re-prove) · fcm 8 · email 5 · cmms 4 · quality 4 · trade 6 · workflow 9 · guarantees 5 · tax 4 · webhook 11 · store-import 12 · carrier-poll 8 · bank-feed-fetch 5 · schedule-delivery 6 · alert-eval 6 · kpi-snapshot 4 · retention 7 · ldap-sync 13 · fraud-eval 6 · pos-explain 8 |
| **2 — the chain-from-zero ×2** | 2/2 GREEN | (proofs) | **CHAIN_271_APPLIED** twice — schema_version=271 · journal=271 · the full verification block both runs (port 16125/16126, SCRATCH_STOPPED clean) |
| **3 — the chunked sweep (the 79 Phase-3 parts)** | 79/79 GREEN | **6,916** | chunk-smoke **3,018** (the A1–A10 generated tenancy suite + the migrations re-apply at the 271 head) · the 27 a/b/c/d chunks **3,338** (a1–a18 2,922 · b1–b3 238 · c1–c2 85 · d1–d4 93) · the e-parts e1–e51 **560** (the SIX 068 e46–e51 = 28: 3+3+3+4+8+7) |
| **THE DB SWEEP GRAND TOTAL** | **111/111 effective** | **7,261 GREEN** | 213 + 132 + 6,916 — every count the parsed summary; the four REDs below all re-proven GREEN |

**THE FOUR REDs → THE REPAIRS → THE CLOSURE** (107 sweep-GREEN + the four
re-proves = the effective 111/111; the lag-repair log's own final verdict):

1. `chunk-a2` — `api-key-lifecycle.db.spec.ts:266` the permissions count
   **503 → 512** (the 0270 nine-key seed lag) → re-proven **146/146**.
2. `chunk-a6` — `identity-flows.db.spec.ts` THREE sites: the catalog 503 →
   512 · the viewer walk 52 → **54** · the :986 read-key rule FLIPPED (viewer
   DOES hold both 068 read keys, the 066 ifrs precedent) → re-proven
   **190/190**.
3. `e1-pos-retail` — `gift-card-liability.db.spec.ts:476` the close-checklist
   **15 → 16** (the W-324 T-06 monthly-accrual auto-reversal REVIEW item, the
   new SIXTEENTH) → re-proven **60/60**.
4. `isolate-soak` — the W-298 flake class, **NOT a catch**: the triple
   8 → 10 → **4** at the one t=61s sample after the t=60s nightly-job noise
   (lastDepth=0 · dead-letter 0 · 5xx=0 · heap flat in every attempt — the
   W-298 discharge signature 10 → 7 → 3 verbatim) — DISCHARGED GREEN 1/1, no
   spec change.

The five PRE-RUN survey fixes (`ux-foundation` 512 · `localization-foundation`
512 · `ai-foundation` 512 · `growth-foundation` the full chain re-pin 266 →
271 + 512 · all verified holding live: e2/e3/e9/e16 GREEN at their parts).

## The unit battery — 8/8, 4,772 tests / 460 files

Attempt 2 (the PATH-hardened relaunch — attempt 1's honest false start is
CATCH [7] below), PID 7195, 14:45:53 → 14:52:44 UTC (6m51s), sequential
per-package (the W-315 standing law — the parallel turbo run crashes the
worker IPC on the 2-CPU container class). `battery.log`:

| Package | Files | Tests | rc | Duration |
|---------|-------|-------|----|----------|
| api | 199 | 2,719 | 0 | 136.24s |
| web | 200 | 1,186 | 0 | 223.30s |
| mobile | 28 | 398 | 0 | 30.02s |
| desktop | 16 | 274 | 0 | 5.94s |
| contracts | 3 | 73 | 0 | 1.31s |
| ui | 3 | 48 | 0 | 2.89s |
| domain-core | 6 | 38 | 0 | 1.45s |
| sync-core | 5 | 36 | 0 | 2.22s |
| **TOTAL** | **460** | **4,772** | **8/8** | — (~460/~4,700 expected — ON TARGET) |

## Typecheck — 8/8 (the heap-4096 shape, disclosed)

`tc-lint.log` + `tc-api-4096.log`: **api GREEN at the house heap-4096 shape**
— the instructed heap-2560 leg ABORTED rc=134 (V8's own heap-limit SIGABRT at
tsc RSS 2.64Gi; NOT the OS OOM-killer), the 2560 ceiling insufficient for the
api tsc at this HEAD; re-proven **rc=0 in 45s at 4096** (15:00:38→15:01:23,
preview stopped — the standing heap law: gates-w330.log L469 + env-repairs.log
L236, the same class disclosed at W-329/W-330). **web RED at the sweep's first
8/8** — 2 × TS2339 at `accrual-balances-board.tsx:93`, the W-330 latent catch
(CATCH [5] below) — repaired in-increment and re-proven green at heap-2560.
The other six packages green under heap-2560. **TYPECHECK 8/8 GREEN at the
final tree.**

## Lint — 8/8

`eslint .` per package: api · web · mobile · desktop · contracts · ui ·
domain-core · sync-core — **all rc=0, ZERO problems** (`tc-lint.log` + the
repaired-file re-proofs at `clis.log` [1c]/[1d]).

## The CLI ledger — 20/20 GREEN

`clis.log` (every verdict parsed from the tool's own summary; every raw
capture in the sibling `cli-*.log` files):

| # | CLI | The verdict |
|---|-----|-------------|
| 1 | `docs:validate` | **35/35 checks passed** |
| 2 | `check:id-ledger` + the self-test | **0 errors, 0 warnings** — G 92 · INV 45 · BR 120 · 11 phases 0 ids · 68 phase docs (95 claims / 2,517 refs); probes 9·9b·9c·9d ALL OK |
| 3 | `check:permissions-drift` | **512 = 512** (the 0270 catalog head) |
| 4 | `check:i18n-parity` | **12,446 = 12,446**, 100% parity, no empty values |
| 5 | `check:mobile-i18n` | **371 = 371**, 100% parity |
| 6 | `check:rls` (the scratch-proof shape, port 16135) | **OK — 535 catalog tables** (the full chain 271 applied live; the same number the chain-from-zero ×2 proved) |
| 7 | `lint:depcruise` | **0 violations** at 3,771 modules / 28,126 deps |
| 8 | `check:history-secrets` (6 slices + finalize) | **0 violations** · 17,671 allowlisted fixture hits across 13 paths · 213/714 commits, coverage asserted EXACT |
| 9 | `boundary:negative-test` | the apps-web→apps-api fixture REJECTED — **enforcement active** |
| 10 | `boundary:negative-ui-test` | **all four rules fail their fixtures** — proof complete |
| 11 | `boundary:negative-i18n-test` | **the drifting fixture fails** — proof complete |
| 12 | the ROUTE_PERMISSIONS pin (jofotara) | 17/17 — `expect(ROUTE_PERMISSIONS).toHaveLength(2_024)` PROVEN GREEN |
| 13 | `check:deps` | 11 manifests · 0 prod violations · 0 dev warnings |
| 14 | `check:observability` | 19 alerts / 11 dashboards / 37 metrics conformant |
| 15 | `check:desktop-shell` | PASS (structurally valid) |
| 16 | `check:mobile-shell` | PASS (structurally valid) |
| 17 | `check:mobile-tokens` | **130/130 + 50/50** derivations |
| 18 | `check:token-contrast` | **all §16 pairs pass the AA floor** |
| 19 | `check:no-fabricated-rates` | 63 files / 16,150 lines · **zero numeric rate literals** |
| 20 | `validate:manifests` + `check:capabilities-matrix` + `check:ui-catalog` | 13/13 manifests · rows 25 PASS/3 DEFERRED/21 n-a · **39 component exports ↔ 62 catalog rows green** |

The two task-prescribed numbers that moved since W-315 (drift 503 → 512,
i18n 12,267 → 12,446) are the 068 family's own documented growth, both at
their task-expected values. ONE process deviation (the history-secrets
600s-cap slice-4 interruption) recorded at [8] with its exact-boundary
recovery + the finalize's own coverage assertion.

## THE CATCH LEDGER — the seven, each repaired + re-proven in the same increment

1. **THE CHROMIUM CLASS** — `chromium_headless_shell-1248` absent on the
   fresh container (the W-315 [f] purge class). Repair: provisioned via
   `playwright install chromium-headless-shell`. Re-proof: the zatca-qr-decode
   battery 3/3 GREEN.
2. **THE DI ROOT FIX + THE THREE UNMASKED LATENT BUGS** — the
   emitDecoratorMetadata absence (vite 7.3.7 never passes it; vitest's config
   layer discards user esbuild options) → the shared transpileModule plugin +
   `esbuild:false` across the three configs → the fix's own verification
   surfaced TaxCalendarService's unresolvable inbox + CardsService's
   elided-import token + the W-330 reporting boot-set lag. Repairs: the inbox
   CONSTRUCTED (the registry-service precedent) · the value import · the
   three boot-set keys. Re-proofs: the three full-AppModule specs 39/39 + the
   repaired families 4/6/42/5 + the no-regression set (RLS 7/7 · goldens 8/8 ·
   units 65/65) + eslint clean.
3. **THE PIN-LAG SITES** — the SEVEN spec files re-pinned with dated notes
   (the 067 W-315 [b]/[c] class): `api-key-lifecycle` 503→512 ·
   `identity-flows` ×3 (512 · viewer 52→54 · the read-key flip) ·
   `ux-foundation` 512 · `localization-foundation` 512 · `ai-foundation` 512 ·
   `growth-foundation` the full chain re-pin 266→271 + 512 — **PLUS the
   gift-card-liability close-checklist 15→16** (the W-324 item, caught live
   mid-sweep by the monitor). Re-proofs: chunk-a2 **146/146** · chunk-a6
   **190/190** · e1-pos-retail **60/60** · the four pre-run readers GREEN at
   their parts.
4. **THE SOAK FLAKE DISCHARGED** — the triple 8 → 10 → 4 at the one t=61s
   sample (the W-298 precedent 10 → 7 → 3 verbatim; lastDepth=0 + dead-letter
   0 + 5xx=0 + flat heap in every attempt = no runaway, no leak). No spec
   change; the attempt-3 solo re-prove GREEN 1/1 — CLOSED as a flake, NOT a
   W-331 catch.
5. **THE WEB TS2339** — the W-330 wave's own typecheck gap (c0316d17's
   heavy-gate [9a] ran the api typecheck only; the web typecheck was never
   invoked at its own wave) — THIS sweep's first 8/8 typecheck since caught
   it: 2 × TS2339 at `accrual-balances-board.tsx:93` (the union-face read of
   `releasedTotal`/`amortizedTotal`). Repair: the behavior-preserving
   `in`-narrowing (verified identical output at both call sites) + the
   now-dead `releasedFace` prop removed (the TS6133 probe first — the minimal
   swap alone would trade 2 × TS2339 for 1 × TS6133). Re-proofs: the web
   typecheck EXIT=0 at heap-2560 · the accrual nav-rows spec 7/7 · the
   repaired file + the full web lint zero problems.
6. **THE HEAP-2560 STALE-LAW DEVIATION** — the instructed heap-2560 api leg
   aborted rc=134 (V8 heap-limit SIGABRT); the house law at this HEAD is
   heap-4096 (the W-330 gates' own disclosure + env-repairs.log L236). The
   deviation disclosed + the re-proof at 4096 rc=0 in 45s; the non-api
   packages sufficient at 2560.
7. **THE BATTERY FALSE-START** — attempt 1 (PID 7129) died in ~1s, every
   package rc=127 `pnpm: command not found`: the nohup'd `bash -c` child did
   NOT inherit the parent session's exported PATH (~/.local/bin holds pnpm on
   this box). ZERO tests ran; nothing measured; NOT a test verdict. Repair:
   the relaunch with the PATH export moved INSIDE the nohup'd script.
   Re-proof: attempt 2 — the full 8/8 · 4,772/460 battery above.

## The preview restoration (the wave's closing act)

The preview (localhost:3000) had been DOWN since ~04:10 UTC (the earlier
restart crashed — `bun install` had never completed on the fresh container,
so the dev.sh procedure died). Restored per the recorded procedure
(bun install → `bun run db:push` → `bun run dev` on :3000) with a
self-healing supervisor (`.zscripts/preview-supervisor.sh`) standing guard:
**the health check `curl http://localhost:3000` → 200**. The full record in
`clis.log`'s tail ([N] THE PREVIEW RESTARTED).

## The final standing constants at the 068 gates head

| Constant | Value |
|----------|-------|
| the migration chain (journal + schema_version, ×2 from zero) | **271** |
| the entity catalog (live-derived + check-rls) | **535** |
| the permissions drift (matrix = seed) | **512 = 512** |
| ROUTE_PERMISSIONS | **2,024** (SESSION 74 · PUBLIC 39) |
| NAV_ITEMS / NAV_GROUPS (the W-330 D-12 re-anchor) | **233 / 21** |
| i18n parity (ar = en) · mobile | **12,446** · **371** |
| the unit battery | **4,772 tests / 460 files, 8/8** |
| the ID_LEDGER | **G 92 · INV 45 · BR 120** (0 errors, 0 warnings) |
| **THE DB SWEEP GRAND TOTAL** | **7,261 GREEN** (213 + 132 + 6,916, 111/111 effective) |

## Files

The envelope's ~155 files: the stage-1 record (`env-repairs.log` +
`scan-plain-di-params.js`) · the sweep infra (`sweep-adaptation.md` +
`run-part.sh` + `parts.json` + `sweep-w331.sh` + `chain-from-zero-w331.mjs`)
· the sweep ledger (`progress-w331.log` + `sweep-run.log` + the 10
`unit-w*/db-w*` standing logs + the 20 `db-isolate-*` logs + the 2
`chain-from-zero-*` logs + the 28 `db-chunk-*` logs + the 51 `db-e*` logs +
the RED backup `db-isolate-soak.sweep-red.log`) · the lag/flake records
(`lag-repairs.log` + `soak-reprove.log`) · the battery (`battery.log`) · the
gates (`tc-lint.log` + `tc-api-4096.log` + the three `boundary-negative-*`
logs) · the CLI ledger (`clis.log` + the 22 `cli-*.log` captures +
`history-secrets.state.jsonl` + `scratch-rls-w331.mjs`) · the docs-canon
records (`stage2a-docs.log` + `stage2b.log`).

## Honesty record

Four sweep parts arrived RED (three lag classes + one flake) — all repaired
at the claim sites with dated notes or discharged per the W-298 protocol, all
re-proven GREEN through the parsed-verdict law, zero outstanding DB-lane
catches. The unit battery's first launch was a PATH false-start (ledger [7])
— zero tests ran, honestly recorded, never a verdict. The typecheck heap
shape deviates from the instructed 2560 (ledger [6]) — disclosed with the
full trail, re-proven at the house 4096. The soak RED is CLOSED as a flake,
NOT counted as a W-331 catch. The board component repaired at [5] carries no
dedicated unit spec (its W-330 proof-plane is the nav-registry pin + the
typecheck + the e2e probes — nothing was authored in the repair window; no
scope creep). The history-secrets slice-4 interruption + exact-boundary
recovery recorded at [8]. The preview restoration needed the supervisor
guard (the container deletes `node_modules` between agent tool calls — the
supervisor's reinstall+restart loop is the standing mitigation, its log at
`.zscripts/preview-supervisor.log`). NOT production approval —
تسليم لا قبول.
