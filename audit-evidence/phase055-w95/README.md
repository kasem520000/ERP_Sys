# PHASE-055 W-95 — THE FULL LOCAL GATES (T-14) — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs. §0a first: the
remote verified — `main @ 47afbc6` = the W-94 head (local = remote; the working
tree carried only this wave's isolation fix + this envelope at commit time).
The pnpm shim standing (9.15.9 inside the project, matching `packageManager`).

## THE PRE-ISOLATION MANDATE (honored — the TEN standalone FIRST)

The NINE standing isolates + **THE TENTH** (the candidate from W-88 — the
webhook delivery retry sweep, its arms in the webhook engine spec), each
standalone on its own fresh embedded-PG boot before any heavy envelope:

| Isolate | Result | Log |
|---|---|---|
| soak | GREEN | `db-isolate-soak.log` |
| fcm | GREEN | `db-isolate-fcm.log` |
| email | GREEN | `db-isolate-email.log` |
| cmms sweep | GREEN | `db-isolate-cmms-sweep.log` |
| quality calibration sweep | GREEN | `db-isolate-quality-sweep.log` |
| trade expiry sweep | GREEN | `db-isolate-trade-sweep.log` |
| workflow escalation sweep | GREEN | `db-isolate-workflow-sweep.log` |
| treasury guarantees sweep | GREEN | `db-isolate-guarantees-sweep.log` |
| tax obligation-reminder sweep | GREEN | `db-isolate-tax-sweep.log` |
| **THE TENTH — the webhook delivery retry sweep** | **GREEN** | `db-isolate-webhook-sweep.log` |

## THE HONEST CATCH — the identity-isolation lag (the 054 W-81 class, again — caught, fixed in the same increment)

The full sweep's FIRST chunk-smoke run was RED: the generated attack suite
crashed at `OWN_ROW[table]!` — the W-82 registry widening (+5 tables) updated
`tables.registry.ts` but NOT the PHASE-003 full attack suite's
OWN_ROW/seedFixtures/MISMATCHED_INSERT triple (exactly the 054 closure's
identity-isolation-lag class: the scope-label law leaves cross-suite pin
copies unexercised since their waves; the full sweep exists to catch exactly
this, and it did). **The fix (the 5500000N id block, the 053/054
precedent's own shape):** the five platform tables' OWN_ROW pairs
(alphabetized: the `api_*` three at the head, the `webhook_*` two before
`work_centers`) + the seedFixtures INSERTs (the composite FK refs pointing at
each tenant's own key/endpoint fixtures so the FKs resolve inside each
tenant's substrate; the key_hash 64-hex literals; the sealed-secret triple
base64url-shaped, never a plain secret; the delivery row PENDING with
attempts 0 per the retry shape floor) + the five A3 MISMATCHED_INSERT attack
shapes (FK refs at the FOREIGN tenant's -02 rows so the RLS WITH CHECK is
the constraint that fires). The re-run: **chunk-smoke GREEN — 3 files ·
2,305/2,305** (the A1–A10 family over all 405 catalog tables), the RED log
superseded by the GREEN log at the same path (the re-run law; the honest
sequence disclosed here).

## THE FULL DB SWEEP (every part on its own fresh embedded-PG boot = the full 164-chain from zero)

**369 files · 5,295/5,295 GREEN** — the chunking plan `parts.json` (the 054
W-81 boundaries verbatim + the TENTH isolate + the new `chunk-api-platform`
family part · 8 files), every part's file count verified against the plan:

| Part | Files | Part | Files |
|---|---|---|---|
| chunk-smoke (re-run GREEN) | 3 · 2,305 | chunk-a1…a9 | 159 · 1,210 |
| chunk-b1…b9 | 184 · 1,638 | chunk-perf | 5 · 23 |
| **chunk-api-platform** (the new family part) | **8 · 62** | THE TEN ISOLATES | 10 · 57 |

## The wave's battery (every log this folder, this session's own runs)

| Check | Result | Log |
|---|---|---|
| **THE 164-CHAIN FROM ZERO TWICE** | `schema_version=164 · journal=164` → `[check-rls] OK — 405 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs) | `chain-w95-1.log` + `chain-w95-2.log` |
| **THE FULL UNIT BATTERY (8/8)** | **230 files · 2,487/2,487 GREEN** (api 99·1,250 · web 72·397 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT, zero unit delta) | `unit-battery-w95.log` |
| typecheck (turbo `--force`, 0 cached) | **8/8 clean** | `typecheck-w95.log` |
| lint (turbo `--force`, 0 cached) | **8/8 clean** | `lint-w95.log` |
| depcruise | **clean — 2,559 modules · 19,397 dependencies** | `depcruise-w95.log` |
| i18n AR/EN parity + mobile | **8,436 = 8,436 · mobile 371 = 371 (100%)** | `i18n-parity-w95.log` + `mobile-i18n-w95.log` |
| tokens + contrast + manifests | **OK · all §16 pairs AA · 13/13 valid** | `mobile-tokens-w95.log` + `token-contrast-w95.log` + `manifests-w95.log` |
| docs:validate | **35/35** (the W-94 extended intake) | `docs-validate-w95.log` |
| id-ledger + the self-test | **0 errors (implemented G 72 · INV 40 · BR 108) · ALL-PROBES OK** | `id-ledger-w95.log` |
| permissions drift | **402 = 402** | `permissions-drift-w95.log` |
| capabilities | **agree** | `capabilities-w95.log` |
| the shells + the boundary + both negative proofs | **PASS · PASS · GREEN · GREEN** | `desktop-shell-w95.log` + `mobile-shell-w95.log` + `boundary-negative-w95.log` + `boundary-negative-ui-w95.log` + `boundary-negative-i18n-w95.log` |
| history-secrets | **0 violations** (the NINE tag anchors walked) | `history-secrets-w95.log` |
| the no-fabricated-rates check | **OK — 63 files · 16,140 lines · zero numeric rate literals** | `no-fabricated-rates-w95.log` |
| **THE CONSTANTS RECOUNT** (the tsx recount) | **ROUTE_PERMISSIONS 1,402 · SESSION_ROUTES 31 · PUBLIC_ROUTES 16 · PUBLIC_ROUTE_TABLE 1,323 · NAV_ITEMS 147** — unchanged | `recount-w95.log` + `route-permissions-recount.ts` |

## THE CONSTANTS (the wave's close)

the chain **164** · the catalog **405** · the drift **402 = 402** · the report
registry **143** (the window **55**) · ROUTE_PERMISSIONS **1,402** ·
PUBLIC_ROUTE_TABLE **1,323** · NAV_ITEMS **147** · i18n **8,436 = 8,436** ·
implemented **G 72 · INV 40 · BR 108** (the W-94 atomic flip standing).

NEXT: W-96 — the closure (the completion report
`reports/PHASE-055-COMPLETION.md` with the cumulative wave ledger + the ten
criteria CLOSED + the open-items log transferred explicitly + **THE TRIPLE
FLIP** (the IMPLEMENTATION_STATUS row → COMPLETE · the phase doc header →
COMPLETE · NEXT_ACTION → PHASE-056 with its prerequisites) + the ID_LEDGER
flip verification (the probe (7) UNMOVED — the ELEVENTH move belongs to
PHASE-056's G-73 landing; the G/BR axes unchanged — verified against the
tool, never assumed) + the archive `ERP_PLATFORM_PHASE055.zip` (OA-07 — FLAT,
the commit-hash first, additive-only, every member byte-verified, excluding
every standing zip — أرشفة الأرشيف ممنوعة, the TWENTY-ONE standing zips
verified untouched) + the tag `phase/055`). NOT production approval —
تسليم لا قبول.
