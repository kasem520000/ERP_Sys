# PHASE-059 W-168 (T-16) — THE EDGE SECURITY — the evidence envelope

The security-header completion + the WAF/DDoS runbooks + the per-tenant session-plane IP
allowlist (the phase doc §5/T-16; D-19's letter). **Deploy workflows untouched; the W-166
exporter fence honored (this wave adds NO new instruments); the W-167 FinOps/archival
plane stands.**

## The delivered increments

- **THE SECURITY-HEADER COMPLETION** (D-19's letter 1 — the web middleware audit against
  the current header best practice, every decision RECORDED in
  `docs/operations/EDGE_SECURITY.md` §1 — the decision matrix):
  - **HSTS PRELOAD-READY** (`max-age=63072000; includeSubDomains; preload`) on every
    origin — the API middleware, the web document plane, AND the BFF JSON plane (which
    served the short-form set since PHASE-024; the parity with the API origin is the
    honest completion). The submission to the preload list is the hosted edge's
    deployment act (the runbook §2's checklist); self-hosted operators never submit.
  - **THE CROSS-ORIGIN TRIO**: COOP `same-origin` on every origin; CORP `same-origin` on
    every origin; **COEP `require-corp` on the API + BFF JSON planes only** — the
    web-DOCUMENT COEP decision RECORDED (deliberately NOT shipped: `require-corp` would
    force CORP/crossorigin onto every document-plane subresource — the desktop webview
    bridge + the presigned file-preview embeds ride that tree; zero isolation gain the
    nonce CSP + COOP don't already carry; the revisit recorded at the hosted-edge
    posture review).
  - The API-origin set pinned exactly by the extended spec
    (`apps/api/src/infra/http/security-headers.spec.ts` — the preload value, the trio,
    the nine-header exact-set arm).
- **THE PER-TENANT SESSION-PLANE IP ALLOWLIST** (D-19's letter 3 — the 055
  `api_ip_allowlists` exact-match precedent EXTENDED to the tenant session plane):
  - **Migration 0200** (`0200_tenant_ip_allowlists.sql` — the chain 199 → 200; catalog
    447 → 448; the permissions drift 441 → 442): the register with the exact-literal
    CHECK (the direct-DB-tamper floor), the (tenant_id, ip_address) natural unique (the
    middleware's hot-read index), the RLS family verbatim (ENABLE + FORCE +
    `apply_tenant_policy` + the purge-path guards), the grants (S/I/U/D — the PUT
    replacement law's delete-then-insert, the 0156 §5 discipline), and the ONE permission
    key `tenancy.ip_allowlist.manage` seeded + granted to the OWNER template only (the
    0158 integration-admin class: the allowlist is **the lockout plane**, hence its own
    key, never folded into `tenancy.settings.manage`).
  - **THE MANAGEMENT FAMILY** (`GET/PUT /api/v1/tenancy/ip-allowlist` — ROUTE_PERMISSIONS
    1,605 → 1,607): the whole-list PUT replacement in ONE tenant UoW, the before/after
    pair audited (`tenancy.ip_allowlist_replaced`); the zod input floor (the 055
    `allowlistSchema` precedent verbatim: `z.ipv4()`/`z.ipv6()` — CIDR refuses typed,
    never a silent parse; the 100-entry editor cap).
  - **THE GATE** (`apps/api/src/infra/http/tenant-ip-allowlist.middleware.ts` — D-19's
    "enforced at the API boundary"): registered between SessionMiddleware and the tenant
    rate limiter; its OWN token-hash indexed lookup (order-independent, the limiter's
    law); the register read under the TENANT GUC in its own short UoW (RLS honored —
    `readTenantAllowlistIps`); **the empty register = allow-all**; the off-list source
    refuses the typed `TENANT_IP_NOT_ALLOWED` envelope (the clear 403) **BEFORE any
    tenant budget draws** (a refused source is not a caller — the 055 law carried,
    asserted by the absent `X-RateLimit-*` headers on the refusal); **the degraded-read
    law DISCLOSED** (a register-read failure degrades to allow-all — the tenant
    limiter's fail-open class; the register is the tenant's OWN opted-in restriction,
    never a silent 403 storm).
  - **THE CONSOLE SURFACE** (`/{locale}/settings/ip-allowlist` — the NEW
    `tenant-ip-board.tsx`: the current register rendered verbatim, the
    one-exact-IP-per-line editor, the lockout warning footnote + the recovery note); the
    NAV_ITEMS row `settings.ip_allowlist` (order 136, deliberately NO featureKey — the
    register stays empty until the owner opts in); the FALLBACK_CRUMBS row; **17 NEW
    I18N KEYS AR/EN** (9,848 → 9,865 both counts — the drift CLI equality held); the
    `localizedTenancyIpError` map (the lockout verdict carries the recovery wording).
- **THE WAF/DDOS RUNBOOKS + THE CONFIGURATION GUIDES** (D-19's letter 2):
  - `docs/operations/EDGE_SECURITY.md` NEW — the header decision matrix (§1), the
    allowlist plane (§2), **the reverse-proxy posture for the compose edge** (§3 — the
    request floors, the trust-boundary `X-Forwarded-For` law, the HSTS submission act,
    the layering law), the proof sites (§4).
  - `docs/operations/WAF_DDOS_RUNBOOK.md` NEW — the defense-in-depth layers L0–L4 (§1),
    the HSTS preload submission checklist (§2), **the lockout recovery path** (§3 — the
    three-step ladder: an allowed-address session edit → the key/session plane
    separation disclosed → the supervised erp_migrate truncate as the last resort;
    NEVER an unlock route — the register stays the TENANT's plane), the standing review
    cycle (§4).
  - `docs/security/SECURITY_TEST_PLAN.md` §8 extended (the asserted set + the proof-site
    pointers).

## The proofs (all run in THIS sandbox — the honest record)

- **The wave's DB spec standalone-first: `tenant-ip-allowlist.db.spec` 6/6 GREEN**
  (`tenant-ip-allowlist-db-w168.log` — the embedded PostgreSQL 16 + the REAL migration
  chain 0200 whole): **E1** the management family (the empty register renders `[]`;
  the PUT lands exact literals; the before/after audit pair) · **E2** the zod floor
  (CIDR refuses typed 422; the malformed literal refuses; the >100 cap refuses; THE
  REGISTER UNCHANGED after every refusal — the no-half-write law; the gate-first arm:
  an off-list source 403s BEFORE the zod floor ever runs) · **E3** THE GATE OVER THE
  WIRE (the on-list source passes; the off-list source refuses typed
  `TENANT_IP_NOT_ALLOWED`; **the no-budget law asserted** — no `X-RateLimit-*` headers
  on the 403; **the completed security headers ride the 403 short-circuit too**; the
  public-route skip; the anonymous 401; the second tenant's session plane untouched) ·
  **E4** the PUT replacement (the whole list replaces atomically — no residue; the
  empty submission is the audited allow-all reset; **THE LOCKOUT LAW demonstrated by
  construction** — the reset rides the NOW-allowed source) · **E5** the RLS + grants
  floors (tenant B's GUC never reads A's rows; the CIDR-shape CHECK rejects the
  direct-DB tamper; the (tenant, ip) unique; the erp_readonly grant reads) · **E6** the
  OA-06 EXPLAIN budget (the loaded-fleet shape — see below).
- **THE EXPLAIN EVIDENCE RECORDED** (`ops-tenant-ip-explain-w168.log`): the hot path in
  the loaded-fleet world (100 tenants × 50 rows, ANALYZE'd) rides
  **`ix_tenant_ip_allowlists_tenant` at 9.16 measured cost** — the 1,500 budget holds
  with two orders of magnitude of headroom. **THE DISCLOSED CATCH** (self-caught, fixed
  in the same increment — the 050 world-building precedent's class): the first probe
  draft seeded one tenant with ALL 5,000 rows — a whole-table predicate world where the
  planner CORRECTLY chose the seq scan (128.5 measured — still under budget); the spec's
  E6 arm now seeds the fleet shape and asserts the index + the budget.
- **THE UNIT BATTERY 1,455/1,455 GREEN — 115 files** (`battery-w168.log`; W-167's 1,442
  + the wave's new `tenant-ip-allowlist.spec` 12 arms + the extended
  `security-headers.spec` 1 arm = 1,455). The new middleware spec's 12 arms pin: the
  skip cases (public/anonymous/revoked), **the empty-register allow-all law**, the
  exact-match pass + the typed 403, **the never-CIDR arm** (a source inside a listed
  range's network but not EXACTLY listed refuses), the IPv6 exact pair, the
  x-forwarded-for convention, the degraded-read fail-open law, the per-tenant deps
  resolution.
- **THE MIGRATIONS SPEC EXTENDED IN THE SAME INCREMENT** (the pin-site law): the
  manifest's last-tag pin 0199 → 0200 (`migrations.spec.ts`).
- **THE WEB BATTERY 621/621 GREEN — 117 files** (`battery-web-w168.log`); **the THREE
  NAV_ITEMS count sites extended 178 → 179 in the same increment** (the pin-site law —
  `payments-commerce-nav-rows` + `analytics-nav-rows` + `governance-nav-rows`).
- **THE DRIFT CLI 442 = 442** (`cli-drift-docs-w168.log` — matrix 442 = seed 442; the
  +1 key zero-drift from the first increment, both sides together: the 0200 seed + the
  matrix §3.9 row + the CLI's copy + the spec's own copy ALL in this increment — the
  0152/W-134 lesson carried by construction).
- **i18n 9,865 = 9,865 both counts** (17 new keys AR/EN; the static type floor + the
  runtime assert — `cli-drift-docs-w168.log`).
- **mobile 371 = 371** + **docs:validate 35/35** + **id-ledger 0 errors (G 74 · INV 42 ·
  BR 108 unchanged — the wave's reservation law held: no golden/invariant/BR ids
  claimed)** + **check:deps 11 manifests 0 violations** + **check:observability GREEN
  AT THE EXTENDED HEAD (19 alerts / 11 dashboards / 37 conformant — the wave adds NO
  new instruments, the W-166 exporter fence honored)** — `cli-deps-observability-w168.log`.
- **THE REGISTRY COUNTS** (`cli-deps-observability-w168.log`): ROUTE_PERMISSIONS
  **1,605 → 1,607** (+2: the ip-allowlist GET/PUT) · SESSION_ROUTES **42** ·
  PUBLIC_ROUTES **30** · NAV_ITEMS **178 → 179**.
- **lint GREEN** on every changed file (the api's changed files ×2 batches, the web's
  changed files, the contracts `navigation.ts`, the dictionaries file — all exit 0).
- **typecheck**: the contracts package GREEN (0 errors) + the web workspace GREEN (0
  errors). **THE ENVIRONMENTAL CATCH DISCLOSED (the standing W-166/W-167 class, re-hit
  honestly)**: the api workspace's full `tsc --noEmit` exceeds THIS container's memory
  ceiling (4 GB / 2 CPUs) — the same disclosed class W-167 recorded ("re-proven
  standalone at its own heap" was W-167's resolution on a machine that had the
  headroom; this sandbox does not). The honest record here: the api's compile health is
  evidenced by the FULL unit battery (1,455 GREEN — vitest's per-file transform compiles
  every spec + every imported module including the new middleware/service/store/spec
  files) + the DB spec's full-Nest boot (the AppModule compiles and serves the wire)
  + the lint passes; the workspace-wide `tsc` re-proof rides the next wave's standing
  gate (W-169/W-170's full local gates) on an environment with the memory headroom.
- **THE STANDING ENVIRONMENTAL CATCH re-hit + repaired (the W-166/W-167 §0a class)**:
  the fresh container missed the `chromium_headless_shell` binary — the first battery
  run failed the `zatca-qr-decode` suite at the browser launch; `playwright install
  chromium-headless-shell` repaired it and the suite re-proved GREEN (3/3) in the final
  whole-battery run.

## NOT production approval — تسليم لا قبول

NEXT (W-169, T-17): THE LOAD-TEST CLOSURE — the full-load run + the 12-hour soak per
the standing PERFORMANCE_TEST_PLAN obligation, with recorded evidence + remediation
tracking (the honest shape bound at D-20).
