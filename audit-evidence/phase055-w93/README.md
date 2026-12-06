# PHASE-055 — W-93 THE REPORTS + THE PROOF PACK — the wave's evidence envelope

**Delivered 2026-12-06** (D-16; the standing order honored — this step pushed
at its own completion, on the W-92 recipes head `d548625`).

§0a first: the remote verified — `main @ d548625` = the W-92 head (local =
remote `0 0`; the working tree clean; the NINE tag anchors intact, all
walked by this envelope's history-secrets run). The pnpm shim standing
(9.15.9 inside the project, matching `packageManager`).

## THE DELIVERY (D-16 — the two report contracts + the proof pack)

- **THE TWO REPORT CONTRACTS** (registry 141 → 143, ALL PIN SITES
  TOGETHER — the catalog rows + the queries service + the locator entry +
  the `api_platform` data-source module + the window widening + the pins +
  the DB spec in the same increment):
  - **`platform.api-usage`** (`registry/api_platform/api-usage.contract.ts`
    · `api.usage.view`): the W-85 counters' ledger windows at the keys'
    breadth — per key its register axes (keyNo · name · tier · status ·
    lastUsed) + the trailing minute/hour window sums computed INSIDE the
    SQL over the same rows the limiter bumps (the DATA-SLOT law — zero
    parallel computation; no rate limit rendered as a recomputed number —
    the limits are settings-plane product data).
  - **`platform.webhook-deliveries`**
    (`registry/api_platform/webhook-deliveries.contract.ts` ·
    `api.deliveries.view`): the W-88 delivery ledger's own outcome
    register at the endpoints' breadth — the per-endpoint seq · the event
    axes · the status ladder (EXHAUSTED never FAILED — the W-88 naming
    law) · the attempts · the HTTP status · the retry aging at the DB's
    own clock inside the query (the clock law); the status filter narrows.
  - **THE QUERIES SERVICE** (`api-platform-queries.ts` — the registry
    query-service convention, the 052 workflow pattern verbatim:
    stateless reader over the ambient tenant transaction, zero injected
    dependencies, zero parallel computation).
  - **THE WIRING**: the registry +2 (the count comment) · the locator
    (`apiPlatformQueries`) · the `DataSourceModule` union +
    `api_platform` · the runtime's `SOURCE_MODULES` + the
    `MODULE_DATA_PHASE` registration (api_platform: 55) + **the window
    widening 52 → 55, declared** (REGISTERED_PHASE_WINDOW) · the reporting
    module's known-permission catalog +2 (api.usage.view ·
    api.deliveries.view) · the fixtures + the consolidation spec's own
    catalogs +2 (the same keys) · REPORT_CATALOG's two rows + the §13
    readiness row + the dated header.
  - **THE PINS 141 → 143** (ALL PIN SITES TOGETHER — every site flipped
    in the same increment, each with the dated note): report-pack-wiring ·
    reporting-unit · golden · industry-018 · industry-019 ·
    consolidation-contracts · depth-reports · cmms-reports ·
    quality-reviews-hazards · trade-reports.
- **THE PROOF PACK** (`__db__/api_platform/proof-pack.db.spec` — 12 arms):
  - **THE RLS MATRIX A1–A10 over the FIVE new tables** (api_keys ·
    api_ip_allowlists · api_usage_counters · webhook_endpoints ·
    webhook_deliveries): the victim world seeded through the REAL services
    (the key through `ApiKeyService` — the show-once raw; the endpoint +
    the delivery through the W-88 engine's own seams; the allowlist +
    the counter rows in the limiter's own shape), the attacker the
    DEDICATED BOUNDARY TENANT (empty by construction), every probe
    through the app-role path: A1 no-GUC reads fail closed · A2 the
    attacker's GUC never exposes the victim's rows (the paired witness ≥ 1
    per table) · A3 forged-tenant INSERTs refuse 42501/23503 with zero
    residue (the census law) · A4 staged UPDATE hijacks touch 0 rows
    byte-identically · A5 DELETEs denied (no DELETE grant by design) ·
    A7 id-probes leak no existence · **A8 THE COMPOSITE-FK LAW** (the
    pg_constraint walk — the FOUR child FKs (allowlist→keys ·
    counters→keys · deliveries→endpoints · the rotation pair
    api_keys→api_keys) every one carrying the tenant axis) · A9+A10 the
    FK-chain joins + UNION ALL + a recursive CTE stay confined.
  - **THE INV-040 ATTACK PACK**: the raw-key-never-persisted scan (every
    text column of every one of the victim's five-table rows — the
    show-once raw appears NOWHERE at rest) + the integration round trip
    (the show-once raw resolves through the exact-hash projection) + the
    sealed-triple + hash shape floor (the ONLY stored credential forms).
  - **THE CROSS-PHASE GATE PACK** — the family re-run in this envelope
    (below): the eight prior specs' proofs re-run together at the final
    head (the scope enforcement + the rate-limit + the
    HMAC/retry/auto-disable + the CDC replay + the recipes + the parity).
- **THE TWO HONEST CATCHES fixed in the same increment, disclosed**: (1)
  the first contract draft shipped `scopeRules: { dateRange: "forbidden" }`
  — the contract's own type carries "required" | "optional" only; fixed to
  the communication-log shape (`dateRange: "optional"`,
  `branches: "fixed-all"`). (2) the first `api_platform` registration
  landed in the runtime's CATEGORIES list instead of SOURCE_MODULES (the
  validator's own refusal named it); moved in the same session.

## THE WIRING (the constants)

ZERO migration delta (the chain **164** stands — W-92's 0164; the catalog
**405** unchanged, the check-rls substrate identical to W-92's fresh-boot
proof) · the drift **402 = 402** unchanged (zero permission delta — the
contracts ride the EXISTING §12 module-register keys) · ROUTE_PERMISSIONS
**1,402** + SESSION_ROUTES 31 + PUBLIC_ROUTES 16 + PUBLIC_ROUTE_TABLE
**1,323** unchanged (zero route delta; the family's openapi-parity spec
green) · NAV_ITEMS **147** unchanged · **the report registry 141 → 143**
(the window 52 → 55, declared) · i18n 8,436 = 8,436 unchanged (zero delta).

## THE BATTERY (every log in this envelope, this session's own runs)

- §0a: the remote verified (`d548625` = `origin/main`, `0 0`, tree clean;
  the NINE anchors walked by the history-secrets run).
- **THE FAMILY (the cross-phase gate pack)** — 9 files · **73 GREEN**
  (`api-platform-family-w93.log`: lifecycle 6 + public-auth 7 + rate-limits
  6 + openapi-parity 4 + webhook-engine 11 + cdc-streams 6 + bi-feeds 8 +
  ipaas-recipes 13 + **proof-pack 12 — the new spec**; a fresh embedded-PG
  boot = the full 164-chain from zero).
- **THE PROOF PACK ISOLATED** (the pre-isolation mandate): **12/12 GREEN**
  (a fresh chain-from-zero boot).
- **THE FLIPPED REPORT PINS** — 8 files · **70 GREEN**
  (`report-pins-w93.log`: golden + industry-018/019 + depth-reports +
  cmms-reports + quality-reviews-hazards + trade-reports + the hr-reports
  reporting-regression rider).
- **typecheck 8/8 clean — the FORCED re-run, 0 cached**
  (`typecheck-w93.log`) · **lint 8/8 clean — the forced re-run**
  (`lint-w93.log`).
- **unit**: api **99 · 1,250** standalone (`unit-api-w93.log`) + web
  **72 · 397** standalone (`unit-web-w93.log`) — the standing counts, zero
  unit delta (the proof pack is a DB spec; the flipped pins are the
  standing specs' own rows).
- **i18n AR/EN parity 8,436 = 8,436** + mobile **371 = 371** (zero delta —
  the report labels are the registry's own bilingual surfaces, never the
  web dictionary).
- **depcruise clean — 2,559 modules · 19,397 dependencies**
  (`depcruise-w93.log`; +4 modules / +27 deps from W-92's 2,555 — the
  queries service + the two contracts + the proof pack).
- **docs:validate 34/34** (`docs-validate-w93.log`) · **id-ledger 0
  errors** (implemented G 72 · INV 39 · BR 108 — no flip; the INV-040
  flip is the closure W-96's own act) · **drift 402 = 402** · capabilities
  agree · **tokens 50/50 + contrast AA** · **manifests 13/13** ·
  **shells PASS/PASS** · **boundary + both negative proofs** ·
  **history-secrets 0 violations** (the NINE tag anchors walked).

## THE CONSTANTS (the wave's close)

the chain **164** · the catalog **405** · the drift **402 = 402** · the
report registry **143** (the window **55**) · ROUTE_PERMISSIONS 1,402 ·
PUBLIC_ROUTE_TABLE 1,323 · NAV_ITEMS 147 · i18n 8,436 = 8,436. NEXT: W-94 —
the docs (the canon set: OPENAPI_STRATEGY as delivered · API_VERSIONING ·
AUTHENTICATION · ERROR_MODEL · the INV-040 canon row in
ACCOUNTING_INVARIANTS — the ID_LEDGER's reserved wording, لا كتابة خارجها ·
ENTITY_CATALOG + REPORT_CATALOG + FEATURE_CATALOG + NAVIGATION_MODEL + the
COMPLETENESS_REGISTER's CR-25 row). NOT production approval — تسليم لا
قبول.
