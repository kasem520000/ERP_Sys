# PHASE-060 W-189 (T-16) — THE DOCS + THE FULL LOCAL GATES — the evidence envelope

The canon docs set + the NINETEEN standing isolates standalone-first + the
chain-from-zero ×2 at the 465-catalog head (the chain **0211** — the plan's
0206 letter self-adapted through the writer waves' additive migrations
0207–0211) + the full DB sweep with the FOUR new 060 chunks (d1 crm-core ·
d2 pricing · d3 fulfillment · d4 portal-credit — the master plan §4's own
letter) + the unit battery + every CLI + typecheck + lint (the heap-ceiling
shape disclosed per §0a). **All GREEN at the delivered head — after the
repair passes below, each disclosed at its claim site.**

## The docs (the wave's own delivery)

| The piece | The evidence |
|---|---|
| NAVIGATION_MODEL §1.18 | THE missing canon section: the CRM group insertion at position 3 (إدارة العملاء — user-plus, after المبيعات, the producer → consumer adjacency) + the SIXTEENTH pricing group (التسعير — scale, the LAST group) + the NINE rows' full table (route/featureKey/permission/archetype each) + the §1 group table renumbered (the binding NAV_GROUPS order — 16 rows) + the header Updated line + the §9 phasing row (NAV_ITEMS 179 → 188 · NAV_GROUPS 14 → 16 · the portal OUTSIDE the staff registry — R4) |
| SALES_AND_CRM §1 | The W-189 wave-ledger row (this envelope) |
| The G-75/G-76/INV-043 canon rows — **verified** (landed ATOMIC at W-179/W-184/W-185 per D-20) | id-ledger: **implemented G 76 · INV 43 · BR 108 — 0 errors** (the D-20 gate flip the plan §2 named) |
| The BR-003/BR-001 extensions — **verified** (landed at W-180/W-181/W-187) | BUSINESS_RULES rows carry their dated PHASE-060 notes; the id-ledger re-proves them |
| ENTITY_CATALOG — **verified** (landed W-174) | 448 → 465 (the +17); the chain-from-zero renders the live 465 at the check-rls CLI |
| AUTHORIZATION_MATRIX §3.36 — **verified** (landed W-174/W-184) | the drift CLI **454 = 454** (442 → 453 at W-174 + the one drop-ship key at W-184) |
| FEATURE_CATALOG — **verified** (landed W-174) | the two flags `crm.depth` + `sales.customer_portal` |
| The reports quartet (D-17) — the delivered shape recorded | registry 152 → **154** (sales.rebate-accruals W-179 + sales.pipeline-forecast W-185); the campaign-ROI + target-achievement families delivered as the consoles' own native panels (the W-177 ROI read + the W-178 dataset-law vs-actual — never registry rows); the completion report carries the reconciliation |

## The gates (the final accounting)

- **THE PRE-ISOLATION MANDATE — the NINETEEN standing isolates, each
  standalone on its own fresh embedded-PG16 boot, all GREEN at the final
  head** (soak · fcm · email · cmms-sweep · quality-sweep · trade-sweep ·
  workflow-sweep · guarantees-sweep · tax-sweep · webhook-sweep ·
  store-import · carrier-poll · bank-feed-fetch · schedule-delivery-sweep ·
  alert-eval-sweep · kpi-snapshot-sweep · retention-sweep · ldap-sync ·
  fraud-eval-sweep — `progress-w189.log`, one log per isolate).
- **THE CHAIN-FROM-ZERO PROOFS ×2 — CHAIN_211_APPLIED** (schema_version=211
  = journal 211, the governance tables 17/17 live, check-rls exit=0 rendering
  the live **465-catalog** count at both scratch heads —
  `chain-from-zero-{1,2}.log`).
- **THE FULL DB SWEEP — 47 parts · 436 file-entries (431 unique + the five
  by-design isolate re-entries) · 6,101/6,101 GREEN, 0 failed, 0 skipped**:
  the chunks (the smoke matrix **2,640** — the A1–A10 suite over the
  **465-catalog head**, W-170's 2,538 + the seventeen 060 tables' 102 arms ·
  a1…a18 · b1…b3 · c1…c2 · **the FOUR new 060 chunks: d1 28 (the crm-core
  family — pipeline + campaigns + forecasting + the EXPLAIN budgets) ·
  d2 21 (pricing — agreements + rules + channels) · d3 23 (fulfillment —
  targets/territories + scheduling + drop-ship + rebates) · d4 21
  (portal-credit — the isolation golden + the credit-scoring suite)**)
  + the isolates — **6,101** (W-170's 5,906 + the 060 delta 195).
- **THE UNIT BATTERY — 2,942/2,942 GREEN, 8/8 packages** (the api re-proven
  at the structural head — `unit-battery-w189.log` +
  `unit-api-reproof-w189.log`): api 1,471 (1,455 + 16) · web 627 (621 + 6) ·
  ui 43 · contracts 60 (56 + 4) · domain-core 38 · sync-core 36 · mobile 393
  · desktop 274.
- **typecheck 8/8 + lint 8/8** (turbo `--force --concurrency=1` — the
  sequential shape for THIS 2-CPU/3.9-GiB container; the api standalone
  first per the standing law — `api-typecheck-standalone-w189.log`) at the
  final structural head (`typecheck-w189.log` · `lint-w189.log`).
- **EVERY CLI GREEN**: docs:validate **35/35** · id-ledger **0 errors
  (implemented G 76 · INV 43 · BR 108)** · the drift CLI **454 = 454** ·
  i18n **10,208 = 10,208 by both counts** · mobile **371 = 371** ·
  check:deps **11 manifests 0 violations** · check:observability **GREEN**
  (no new instruments) · validate:manifests **13 valid** ·
  **history-secrets 0 violations (13,277 allowlisted fixtures across 13
  documented paths)** · no-fabricated-rates **OK (63 files · 16,140 lines)**
  · token-contrast **all §16 pairs pass the AA floor** ·
  capabilities-matrix · desktop-shell · mobile-shell · mobile-tokens ·
  ui-catalog (**export↔row parity green**) · **depcruise (3070 modules ·
  23,089 dependencies — no violations)** · the THREE boundary negative
  meta-tests (boundary · ui-rules · i18n-parity — each fails its violating
  fixture, the proof complete).

## The honesty record (the wave's catches — every one self-caught, fixed in the same increment, disclosed at the claim site)

1. **THE THREE-MODULE INDIRECT CYCLE (the deepest catch — the structural
   fix):** the W-186 portal edge (SalesModule → PlatformOpsModule, the
   dispute arm onto the support pipeline) closed an INDIRECT cycle —
   Sales → PlatformOps → Reporting → Sales — that W-186's own comment
   («platform_ops imports neither sales nor its dependants, so no cycle»)
   missed: platform_ops imported the FULL ReportingModule (for the quota
   console's engine), whose SalesModule import completes the loop. The
   full-AppModule boots — the soak/fcm/webhook isolates — crashed at
   UndefinedModuleException («ReportingModule imports[7] is undefined» —
   the SalesModule binding read mid-evaluation), a class invisible to the
   writer waves' own subset-boot specs (their boots never enter the cycle
   at the manifesting order). The first repair (forwardRef on all three
   edges) made every runtime boot GREEN — and then **the depcruise
   no-circular gate rejected it** («cyclic needs move responsibility
   down» — DEPENDENCY_RULES §2.1): the static graph still carried the
   loop. **THE STRUCTURAL FIX: ReportingCoreModule extracted** — the
   run/export ENGINE (RunService + ExportService + the REPORT_JOB_ENQUEUER
   factory + the REPORTING_* aliases) moved DOWN into a new core module
   (dependency-lean: audit + files + the infra job queue; the
   W-157 seam-precedent one level up), platform_ops re-pointed at the
   CORE (never the registry plane), every edge plain again — the loop no
   longer exists; all existing consumers keep resolving through the
   ReportingModule re-export (zero consumer change, proven by the
   re-runs). The 15 affected parts re-run GREEN at the structural head;
   depcruise **3070 modules, no violations**.
2. **THE BOOT-SET KNOWN-PERMISSION LAG (the W-170 catch 2 class):** the
   W-179/W-185 report contracts extended the reporting-unit SPEC's
   known-permission copy in the same increments — but NOT the module's
   boot-time KNOWN_PERMISSION_KEYS copy, so every full-registry boot
   crashed at the boot rule's ContractValidationError
   («'sales.rebate-accruals' requires unknown permission 'sales.rebates'»)
   while the writer waves' own specs stayed green. **Both keys added at the
   module's boot set with the dated note** (the reporting-unit spec's copy
   already carried them).
3. **THE PIN-SITE LAG (the W-170 catch 2 class, re-hit verbatim):** the
   060 count-extensions outgrew NINE stale assertions in NINE spec copies:
   the report-registry 152 → 154 missed SIX readers
   (`accounting/depth-reports` · `api_platform/proof-pack` ·
   `trade/trade-reports` · `cmms/cmms-reports` · `payments/proof-pack` ·
   `quality/quality-reviews-hazards` — the W-157 extension's own reader
   set, all re-caught by the full sweep), the dataset-catalog 12 → 13
   missed ONE (`analytics/builder` — W-185's sales_pipeline governed
   dataset), and the provisioning CoA/purpose counts 84 → 87 / 61 → 64
   (the 0207 rebate pair 2195/5255 + the 0210 transit marker 2196) missed
   TWO files (`tenancy-provisioning` ×6 assertions + `tenancy-http` ×2).
   **All fixed at the claim sites with the dated notes** (the W-81/W-170
   sweep precedent); every affected part re-run GREEN.
4. **THE TURBO PASSTHROUGH MISFIRE (the W-170 catch 1 tail, re-hit):** the
   first full typecheck invocation rode `pnpm typecheck -- --force
   --concurrency=1` — the `--`-guarded flags reached the packages' own
   `tsc` (TS5093/TS5023) and failed the run without ever type-checking.
   **Corrected to the turbo-native invocation** (`pnpm typecheck --force
   --concurrency=1`), the same correction the W-170 record itself carries;
   the misfire disclosed here, its GREEN re-proof in the final logs.
5. **THE STANDING HEAP/PREVIEW CLASS (the W-170/W-173 §0a law, carried):**
   the gates window ran with the sandbox preview Next.js server stopped
   (~1.27 GiB freed) + the `NODE_OPTIONS --max-old-space-size=2560`
   ceiling for the api tsc (the 2048 ceiling OOM-kills it on this
   2-CPU/3.9-GiB container class — the standing precedent's own knob);
   the preview server restored after the window. The Playwright
   chromium-headless-shell provisioned same-session (the standing
   container-purge law re-hit + repaired, `--with-deps`-free install).

NEXT: W-190 (the closure — the completion report + the triple flip + the
docs canon: CHANGELOG · CURRENT_STATE · NEXT_ACTION → PHASE-061) on this
head.
