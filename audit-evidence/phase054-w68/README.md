# PHASE-054 — W-68 THE CIT PROVISION ENGINE — the wave's evidence envelope

**Delivered 2026-12-03** (T-03, the CIT provision engine; the standing order
honored — this step pushed at its own completion, on the W-67 head `7b2e999`).

§0a first: the remote verified — `origin/main @ 7b2e999` = the W-67 head
(the EIGHT tag anchors intact `phase/046`=`88568da`→`4ddb39f` · `phase/047` ·
`phase/048` · `phase/049` · `phase/050` · `phase/051` · `phase/052` ·
`phase/053`=`5a241a7`→`7e42301`); the working tree clean at HEAD. **THE
SIXTEENTH ENVIRONMENT RESET RECOVERED (the known class, disclosed):** the
restored tree carried the W-67 content but 2,268 tracked files were missing
(zero untracked, zero modified — the storage-sync truncation class, the
fifteenth reset's own record). The recovery: `git init` + `git remote add
origin` + `git fetch origin main --tags` (delta download only) + `git reset
--hard origin/main` — HEAD = the remote HEAD = `7b2e999`, the tree clean,
the 2,268 files restored verbatim from the remote. **The re-provision (the
documented class, three honest catches disclosed below):** the pnpm shim at
`~/.local/bin/pnpm` → corepack 9.15.9 · the frozen-lockfile install from the
surviving warm store (`--store-dir /tmp/my-project/.pnpm-store`, resumed
across the sandbox's 600s invocation ceiling in SIX foreground runs — the
reaping law honored) · the chromium-1248 pair provisioned BEFORE the first
battery (the W-18 lesson, re-encountered at every reset).

## The wave's delivery (T-03 — the CIT provision engine, D-05/D-06)

| Layer | The delivery |
|---|---|
| THE MIGRATION SLOT `0153_tax_provision_purposes` (the master plan §2 D-01 in-flight addition law's own dated slot — the 0043 §V payroll precedent) | THE TWO CoA TEMPLATE MARKER ROWS: `TAX_PROVISION_LIABILITY` (2155, LIABILITY, parent 2100 — the free slot beside 2150 Accrued commissions) + `TAX_PROVISION_EXPENSE` (5970, EXPENSE, parent 5200 — the free slot beside 5910 Asset disposal losses) so every provisioned tenant resolves the G-71 accrual pair from day one; existing tenants map via `account_purposes` (fail-closed `PURPOSE_NOT_MAPPED`). ZERO table delta (the catalog stays 400, the RLS registry stays 396, the A-suite unchanged); ZERO rates (D-05 — the rate is tenant data on the run row) |
| `domain/tax-provision-math.ts` | THE PURE FOLD: the base (the GL's REVENUE accounts' net credit as the positive contributions + the EXPENSE accounts' net debit as the negative ones + the tenant-entered DEDUCTION/ADJUSTMENT lines verbatim, each its signed contribution; zero contributions honestly omitted) + the provision (`roundHalfUp(base × rate/100)` at exactly 4dp — the money rounds ONCE; RATE-BLIND by design — D-05: the verification state is the SERVICE's gate, never the math's business) + the G-71 balanced pair builder |
| `domain/tax-errors.ts` (the W-68 family) | `TAX_PROVISION_RUN_NOT_FOUND` (A7) · `TAX_PROVISION_STATE_INVALID` (the ladder's every hop) · **`RATE_UNVERIFIED` (THE D-05 HEADLINE — names the jurisdiction + its verification state + the unmet protocol items)** · `TAX_PROVISION_BASE_NEGATIVE` (the 0147 DB floor's own service twin) · `TAX_PROVISION_NOTHING_TO_POST` (the honest omission — a zero provision posts no journal) · `TAX_PROVISION_ADJUSTMENT_INVALID` (the worksheet adjustments' shape floor) |
| `infrastructure/tax-provision.store.ts` | THE ONLY writer of the 0147 tables: the runs (insert DRAFT with `REQUIRES_VERIFICATION` the shipped default · the DRAFT-only profile amend · the DRAFT-only compute stamp · the verification-protocol act's own VERIFIED write · the CAS posted stamp) + the lines (`insertRunLines` — INSERT-only: **THE ONE-SHOT WORKSHEET LAW**, the 0147 no-DELETE evidence discipline's own consequence) |
| `application/tax-provision-service.ts` | THE ENGINE: create (the seeded-jurisdiction floor + the one-live-run floor typed ahead of the partial unique + the rate profile as tenant data with its source citation) · compute (the GL-derived base over **the journal store's OWN trial-balance read** for the period's window + the worksheet adjustments + the one-shot DRAFT-only law) · **recordVerification (THE COMPLIANCE-MATRIX README §4 VERIFICATION PROTOCOL's own product surface — the archived official-source evidence, never a seed)** · post (**THE G-71 POSTING** — the RATE_UNVERIFIED refusal floor + the fail-closed purpose pair + the balanced accrual pair through the REAL posting engine at the source key `tax_provision:{run}:post` + the posted stamps in ONE transaction) |
| `presentation/tax.controller.ts` + `route-permissions.ts` | THE SIX ROUTES (list/read on `tax.provisions.view` · create/compute/verify/post on `tax.provisions.run` — the 0152-seeded keys, both sides together); **ROUTE_PERMISSIONS 1,333 → 1,339 (+6)**, zero new keys (the drift stays 394) |
| `__db__/tax/tax-provision.db.spec.ts` | THE WAVE'S SEVEN ARMS — the acceptance #2 pair: **the verified-profile G-71 GOLDEN** (the in-test protocol flip → ΣDR = ΣCR exactly 130.0000/130.0000 at the 0153 marker rows' own accounts) + **the unverified-jurisdiction RATE-HONESTY RED ARM** (the typed `RATE_UNVERIFIED` naming `SA` + `REQUIRES_VERIFICATION`, ZERO residue at the source key) + the worksheet GREEN arm (the exact GL-derived base 650.0000 + the ordered evidence lines) + the one-live-run floor + the one-shot worksheet law (the append-only evidence discipline) + the posted immutability + the unseeded-jurisdiction refusal |

## The wave's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** (7 cached + the api fresh after the rework; the first full-fresh 8/8 run 0-cached 1m21s also this session) | `typecheck.log` |
| lint | **clean 8/8** | `lint.log` |
| docs:validate | **34/34** | `docs-validate.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** (the G-71 reservation standing until the W-81 flip) + the self-test ALL-PROBES OK | `id-ledger.log` + `id-ledger-selftest.log` |
| permissions drift (CLI) | **394 = 394 — OK** (zero new keys — the 0152-seeded provisions keys carry the routes) | `permissions-drift.log` |
| ROUTE_PERMISSIONS recount (tsx) | **1,333 → 1,339 (+6) · SESSION_ROUTES 31 unchanged** | `route-permissions-recount.log` |
| THE FULL UNIT BATTERY (8/8 workspaces) | **2,412/2,412 GREEN** — api 99·1,250 · web 58·322 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 (the arithmetic EXACT, the standing count preserved) | `unit-battery.log` |
| THE TAX FAMILY (the DB envelope) | **17 files · 136/136 GREEN** (the 16 standing + the provisions' 7) | `db-tax-folder.log` |
| identity-flows (the route × role checklist) | **21/21 GREEN** (the six new rules checked against the seeded grants: the owner holds both keys, the viewer holds NONE — the 0152 floor) | `db-identity.log` |
| migrations (the chain + check-rls) | **7/7 GREEN** (check-rls OK — 400 catalog tables) | `db-migrations.log` |
| **THE 153-CHAIN FROM ZERO TWICE** | `schema_version=153 · journal=153` → `[check-rls] OK — 400 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs; the script's printed CHAIN_144 label is the W-60-era artifact — the LIVE counts beside it are the truth, the F1 literal-truth law) | `chain-from-zero-1.log` + `chain-from-zero-2.log` |

## The wave's own honest catches (all disclosed, all fixed in the same increment)

1. **THE ONE-SHOT WORKSHEET LAW (the 42501 catch):** the first compute
   implementation replaced the worksheet lines (`DELETE` + re-INSERT, the
   FX revaluation re-run precedent's shape) — the run's first DB test
   caught `42501 permission denied: tax_provision_lines` **BY DESIGN**: the
   0147 grants carry the evidence discipline "no DELETE on any of the
   three" (the append-only ordered evidence). The honest rework: the
   compute is a **DRAFT-only one-shot act** (the ordered evidence lands
   exactly once; the amend path is the DRAFT window — the typed
   `TAX_PROVISION_STATE_INVALID` refusal names the law), the lines store
   writes INSERT-only. Both faces re-proven green (the one-shot arm + the
   golden).
2. **THE ROUTE COUNT (the F1 literal-truth law, self-caught):** the
   route-permissions increment was first written "+7 / 1,340" in the
   comments — the tsx recount read **six** routes (1,339); every claim
   site corrected before the push (the 0153 header, migrations.ts,
   route-permissions.ts).
3. **THE ENVIRONMENT PROVISIONS (the sixteenth reset's own class,
   disclosed):** (أ) the `--ignore-scripts` install left
   `better-sqlite3`'s native bindings unbuilt — the first full unit run
   caught the desktop/mobile arms failing on the missing
   `better_sqlite3.node`; the provision: the package's own
   `prebuild-install` run in place, the FULL battery re-run green
   2,412/2,412. (ب) the embedded-postgres `initdb` needs
   `libicuuc.so.60` (the system carries 76 only; the package ships
   `.60.2` without the soname symlink) — the provision: the
   `~/.local/lib/embedded-pg-compat` soname symlinks + `LD_LIBRARY_PATH`
   on every DB-family invocation (the pnpm-shim law's own class — every
   fresh environment re-provisions). (ج) the typecheck's default heap
   OOMs under the sandbox's 4GB ceiling — the provision:
   `NODE_OPTIONS=--max-old-space-size=1700` (the api's tsc fresh 4m08s,
   the full battery 8/8 green).

## The constants at the wave's exit

**the chain 152 → 153 (the G-71 purpose-pair slot — zero table delta) ·
the catalog 400 unchanged · the RLS registry 396 unchanged · the drift
394 unchanged (zero new keys) · ROUTE_PERMISSIONS 1,333 → 1,339 (+6) ·
SESSION_ROUTES 31 unchanged · the unit battery 2,412 standing · the DB
tax family 16 → 17 files (the provisions spec) · implemented G 70 · INV
38 · BR 108 (the G-71 reservation standing until the W-81 flip).**

NEXT: **W-69 — the Zakat worksheet + the declarations + excise/stamp
(T-04 + T-06: the KSA base computation through the dual-book ZAKAT
register, the declaration document family with the filing workflow
prepare → verify → file → archive through the WorkflowGateway, the
INV-039 immutability floors both proven, the excise positions + the
stamp duty registers feeding their declarations).** NOT production
approval — تسليم لا قبول.
