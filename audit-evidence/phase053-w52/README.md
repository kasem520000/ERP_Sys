# PHASE-053 W-52 — THE FOUNDATION (T-01 + T-02) — the gate record

The owner's approval dispatch §1a (2026-11-30) recorded; the implementation waves OPEN. This is
the SIXTY-FIFTH consecutive same-session wave. The standing push-each-step order honored: this
wave delivered in three pushed steps (the §1a recording `07fab5a` → the migration increment
`6278b7d` → this delivery).

## §0a — the local = remote verification (this wave's FIRST act)

- The remote verified FIRST: `origin/main @ f9c6fae` = the W-0 plan-wave head; the SEVEN tag
  anchors intact (`phase/046` = `88568da`→`4ddb39f` · `phase/047` = `90fd428`→`5b73bd1` ·
  `phase/048` = `d46fa87`→`ba459ff` · `phase/049` = `1fd74e9`→`41c3701` · `phase/050` =
  `76dda77`→`01f61a7` · `phase/051` = `38b444e`→`c5175ff` · `phase/052` = `568814d`→`9f6681c`).
- THE TWELFTH ENVIRONMENT RESET (disclosed): every `.git` wiped again + the sandbox restore
  dropped **1,858 tracked files** (the evidence logs and scripts of prior waves). The recovery:
  `git init` + `git remote add origin` + `git fetch origin main --tags` + the staged-tree delta
  comparison (ZERO local additions, 1,858 remote-only files, ZERO modifications) +
  `git reset --hard origin/main` — the tree ZERO-DIFF at `f9c6fae`, ZERO local-only content
  lost, re-proven before the §1a edit.
- Env-prep: node v24.22.3 + pnpm 9.15.9 (npm i -g, the pinned version) + the workspace install
  (27.4s) + **the chromium 1248 pair provisioned** (the sandbox cache carried only the 1200
  pair; both pairs now present — the same dated disclosure as the W-0 wave).

## The wave's acts

1. **THE MIGRATIONS 0132–0142** — the ELEVEN foundation slots (D-01's honest count): the
   analytic dimensions + THE journal_lines four-hot-slot extension + the accounts
   required_dimensions INV-038 surface (0132) · the cost-center closure (0133) · the FX
   revaluation engine — G-68's register (0134) · the partner netting — G-69's register with the
   zero-sum floor AT POSTED (0135) · the intercompany vouchers + the per-tenant legs — G-70's
   register + **THE 0127 TRIGGER-REGISTRY WIDENING 4 → 7** (the ruling (ج)'s dated amendment,
   DR-053-01 — BOTH floors) (0136) · the treasury registers — guarantees/vaults/custody (0137)
   · the cash-flow forecasts (0138) · the banking columns + the split allocments (0139) · the
   employee-spend family (0140) · the dual-book layer — the ruling (د)'s ADJUSTING-ONLY floor —
   + the IC trade links (0141) · **THE DATA-ONLY GRANTS BLOCK** — the ruling (ب): the FOURTEEN
   keys 366 → 380 + the TWELVE flags on business+enterprise at the declared neutral zero (0142).
2. **THE MIRRORS**: Drizzle schema.ts (+22 tables + the three column families) ·
   meta/_journal.json (142 entries) · migrations.ts + the spec's dated notes · tables.registry
   +22 (three deleteGranted: the closure + the two forecast tables) · ENTITY_CATALOG 360 → 382 ·
   AUTHORIZATION_MATRIX §3.1/§3.4 + the drift seed lists (both sides in the same increment).
3. **THE TS WIDENING COHERENT**: WORKFLOW_TRIGGER_ENTITIES 4 → 7 +
   submitTransitionStatusFor (the three members PENDING_APPROVAL) + readDocumentFacts' three own
   reads + DOC_LABELS + docDetailPath + the delegation module map + the controller message +
   the spec pins.
4. **THE PURE FOLDS (the unit-first law)**: the six folds — dimension-completeness (INV-038's
   evaluator with the BY-PATH refusals + the XOR law) · cost-center-closure (the transitive
   maintenance + the rollup + THE SNAPSHOT-EQUIVALENCE property) · fx-revaluation-math (G-68's
   balancing + the auto-reversal pair + the hedge netting) · netting-math (G-69's zero-sum +
   the pairing law + the partial carry + the document-rate conversion) · intercompany-pairing
   (G-70's mirrored/sign-inverted derivation + the pairing check) · forecast-assembly (the
   three feeds' merge + the bucket arithmetic + the horizon law) — **56 unit tests**.
5. **THE SCHEMA SPECS**: `__db__/accounting/depth-schema.db.spec.ts` (43 arms) +
   `__db__/treasury/depth-registers-schema.db.spec.ts` (29 arms — including THE 0142 GRANTS
   CENSUS: the fourteen keys, the owner/accountant/viewer template grants, the twelve flags,
   STARTER none) — every law refused BY NAME, every rejection arm in its own world.
6. **THE A-SUITE EXTENSION**: the generated isolation suite's fixtures + OWN_ROW +
   MISMATCHED_INSERT for the twenty-two tables (+132 arms; the smoke part 2,035 → 2,167).
7. **THE CLOSED CATALOG REGISTRATION**: FEATURE_DEPS + the twelve flags with the
   business+enterprise-internal dependency edges + FEATURE_CATALOG.md's PHASE-053 section (the
   §5 same-PR law).

## THE HONEST CATCHES (each corrected at the original site BEFORE the green claim)

1. **0141's in-table partial uniques** — PostgreSQL accepts partial uniques ONLY as post-table
   indexes; the constraint form is a syntax error. Corrected; the chain re-proven from zero.
2. **0132's XOR NULL-hole** — a bare IN-list inside a CHECK reads UNKNOWN on a NULL hot_slot
   and PASSES (the classic floor); the explicit IS NOT NULL arm closes it. Plus the
   employee-slot CHECK's jsonb_array_length raising 22023 on a non-array — the typeof guard
   keeps the law a floor, not a crash.
3. **0141's platform seed silently RLS-blocked** — the seed's SELECT FROM tenants under SET
   ROLE erp_migrate returned 0 rows (FORCE RLS, no policy). Rebuilt THROUGH THE MIGRATION-PLANE
   GATE (the 0093/0094 pattern: temporary self-dropped policies, the final set unchanged).
4. **0140's {1,500} regex bounds** — PostgreSQL repetition counts cap at 255 (the 2201B law);
   the bounds ride length() + the no-newline class.
5. **The mileage axis NULLs-are-distinct loophole** — a plain composite UNIQUE admits unlimited
   NULL-kind rows; the partial-unique pair closes it (the Drizzle 0.45.4 parity law: no
   nullsNotDistinct builder — the platform's pre-PG15 idiom).
6. **accounting.ic-trade's hyphen** — the entitlements key-shape floor (0122's CHECK) admits
   underscore segments only; the hyphen 23514-ed the onboarding provisioning path at the first
   full-envelope run. Renamed `accounting.ic_trade` at every site (the F1 dated correction at
   the plan's D-04, the migration, the census, the catalog docs).
7. **The closed-catalog registration itself** — the twelve flags landed on the plans before
   FEATURE_DEPS knew them: the BR-040 closure reported every unknown key as missing itself and
   blocked the template-apply path. Registered with the §5 same-PR law (the doc + the edges).
8. **The stale count pins** — identity-flows' 366 → 380 and the viewer template's 49 → 51 (the
   two pure-read keys), both with the dated arithmetic notes.
9. **The dev-server memory cycle (the environment, disclosed)** — the sandbox's standing
   Next.js preview server held ~1.7GB of the 4GB cgroup; the api typecheck was OOM-killed. The
   server was cycled (stopped for the battery, restarted after) — the ERP repo's battery needs
   the headroom; the preview app is untouched by this phase's tree.

## The gate record (every log in this folder, this session's own runs)

- **typecheck 8/8** (rc=0) · **lint 8/8** (rc=0, after the uuid-jitter fix) · **depcruise
  clean** (2,353 modules · 17,510 dependencies — the +14 modules are this wave's own files).
- **unit 8/8 — 2,346** (the standing 2,290 + the 56 fold tests EXACT).
- **THE FULL DB ENVELOPE — 327 spec files · 4,847 tests · 0 failed · 0 skipped** (the standing
  325·4,642 + the two depth specs (72) + the A-suite's +132 arms + the recount drift; the
  eleven parts: smoke 3·2,167 + perf-rest 5·23 + chunk-a 137·1,220 + b-rest 86·625 + c 90·783
  — the arithmetic EXACT, every part inside the amended 570s ceiling; the SEVEN standing
  isolates standalone FIRST: soak 1·1 · fcm 1·8 · email 1·5 · the cmms sweep 1·4 · the quality
  sweep 1·4 · the trade sweep 1·6 · the workflow escalation sweep 1·9).
- **THE 142-CHAIN FROM ZERO TWICE** (both runs: CHAIN_142_APPLIED → [check-rls] OK — **382
  catalog tables** → SCRATCH_STOPPED, exit 0; both logs kept).
- **permissions drift 380 = 380** (zero-drift from the first increment) · **ROUTE_PERMISSIONS
  1,222 standing** (the tsx recount; keys-seed-first) · **docs:validate 34/34** · **i18n
  parity 100% ar/en + mobile 100%** · **manifests 13/13** · **id-ledger 0 errors + the
  self-test all-probes-OK** (implemented G 67 · INV 37 · BR 108; probe 7 stands at
  G-68/PHASE-053, claimant PHASE-054) · **history-secrets 0 violations** (the RESUMABLE-SLICES
  mode: 5 × 40 + the finalize; 8,502 allowlisted; the SEVEN anchors walked) ·
  **boundary-negative PASS** · **capabilities PASS** · **token-contrast PASS** ·
  **ui-catalog PASS** · **web-security PASS** · **desktop-shell PASS** · **mobile-shell PASS**
  · **mobile-tokens PASS**.

## The wave's fingerprint (declared by design, verified by the runs)

The chain **131 → 142** · ENTITY_CATALOG **360 → 382** (+22) · the permissions drift
**366 → 380** (+14, zero-drift) · ROUTE_PERMISSIONS **1,222 unchanged** · the DB roster
**325 → 327** spec files · the A-suite **+132 arms** · the 0127 trigger registry **4 → 7**
(0136, DR-053-01) · the notifications union **20 standing** (the `treasury` category lands
WITH its writer at W-60 — the additive slot law) · the report registry **128 standing** (W-64).
