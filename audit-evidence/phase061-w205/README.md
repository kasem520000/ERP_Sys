# PHASE-061 W-205 (T-15) — THE DOCS + THE FULL LOCAL GATES
# — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`7e6f84e3` — the W-204 head). The docs + full-local-gates wave of
the plan's §2 ledger row (T-15, the final content wave): the canon
docs — POS_RETAIL.md's FIVE FULL SECTIONS (the
binding-at-the-delivery law fulfilled) + the five sibling canon files
(NAVIGATION_MODEL §1.19 · FEATURE_CATALOG · BUSINESS_RULES BR-039 ·
JOURNAL_RULES · AUTHORIZATION_MATRIX §3.37) — plus THE FULL LOCAL
GATES at the 472-catalog head (the chain 219): the W-189 full-sweep
discipline re-run whole for the first time since the 060 wave (the
TWENTY isolates standalone-first + the chain from zero ×2 + the
49-part chunked sweep with the new e1-pos-retail chunk and the
TWENTIETH isolate) + the whole unit battery + typecheck + lint +
depcruise + every CLI — with the two honestly-fixed DB specs riding
the same increment (both catches self-caught by the sweep's own
discipline, the RED logs preserved below). The DB side's own raw
summary: `GATES-SUMMARY.md`.

## The delivery

- **POS_RETAIL.md (docs/product/ — the FIVE FULL SECTIONS, the
  binding-at-the-delivery law fulfilled)**:
  - **§3 the loyalty program design (W-194/W-195 — G-77)** — the 0212
    registers (programs · accounts · the append-only ledger), the
    whole-point earn rules (PER_AMOUNT `floor(totalNet/earnUnitAmount)
    ×points` · PER_ITEM `Σ floor(line qty)×points` — the zero-derivation
    no-op never a refusal; the earn rides the sale's UoW), the tier
    ladder (re-read at every earn), the FIFO expiry + the sweeps (the
    pg-boss `pos.loyalty-expiry-sweep` 03:05 UTC over the
    entitled-tenant worksets, the register-flip idempotence), the G-77
    equation + the GL shadow at the documented rate policy (the
    liability tied to Σ outstanding points × the program rate).
  - **§4 the gift-card liability accounting (W-196/W-197 — INV-044 +
    G-78)** — the 0213 registers, the deferred-revenue shape (the
    issue/top-up journals: DR the funding asset · CR
    GIFT_CARD_LIABILITY), the four-way settlement split (the G-02
    split widened: cash → till · card → CARD_RECEIVABLE · GIFT_CARD →
    the purpose-mapped GIFT_CARD_LIABILITY debit · LOYALTY → the
    loyalty liability), the breakage (the expiry; a ZERO-BALANCE card
    flips its status ALONE — no ledger row), the G-78 close tie (the
    GL balance = Σ the ACTIVE cards' registered balance), the INV-044
    three floors (the online typed refusal · the offline bounded
    REDEEM + the REVERSAL companion · the replay zero-second-effects).
  - **§5 the hardware setup (W-200/W-202 — D-08/D-09/D-10/D-11)** —
    the profiles (`pos_hardware_profiles`, the 0214 register) + the
    partial-unique soft-active law (the 0218 partial index
    `WHERE is_active = true, NULLS NOT DISTINCT` — one ACTIVE row per
    station slot, inactive rows frozen history), the web-local
    ESC/POS builders (the capability detection + the raw-bytes
    specimen), the bridge fallback (`print.printRaw` — the
    capability-gated degrade to the standing `window.print` floor),
    the drawer kick (`ESC p m t1 t2`) + the customer display, the
    test actions (the typed ack stamped back to the register row) +
    the `/pos/hardware` console, the label path + the 062 handoff (the
    hardware path here, the TEMPLATE design stays 062).
  - **§6 the scale prefix rules (W-201 — D-12)** — the EAN-13 anatomy
    (prefix(2) + item code(5|6) + embedded value(5|4) + the check
    digit), the two embeddings + the divisor law, **THE HONEST
    PRICE-EMBEDDED CONVENTION** (disclosed: the 13 digits carry an
    APPROXIMATION of the price, never the authoritative sale price —
    the barcodes table probe is the truth, the embedded value the
    convenience), the typed refusals (the scale-precedence scan consults
    the rules first, the unknown prefix refused typed) + the
    `pos.scale_prefix_rules` settings row.
  - **§7 the external POS API contract (W-199 — D-07)** — the tokens
    (`pos_api_tokens`, the 055 api_keys precedent: the show-once raw
    reveal + the hash never leaving the server), the order push
    (POST `/api/v1/pos/external/orders`), the idempotency
    (INV-013's own law on the token plane), the typed errors, the
    feature floor (`pos.retail_suite` enforced server-side — the
    token plane cannot ride the anonymous guard).
- **NAVIGATION_MODEL.md §1.19 (docs/ui/)** — the pos registry
  additions: the THREE rows (`pos.loyalty` order 10 ·
  `pos.gift_cards` order 20 · `pos.hardware` order 30, every row gated
  on the 0215-seeded `pos.retail_suite` flag + its own permission key)
  + the group-table renumber to the binding 17 (the POS & Retail group
  at the binding position 4, the producer→consumer adjacency; the
  groups below it renumber accordingly) + the header Updated line
  (NAV_ITEMS 188 → 191 · NAV_GROUPS 16 → 17) + the §9 phasing row (the
  family LIVE W-193…W-203; the cashier screens stay on the retail
  template's L9 groups — never a NAV_ITEMS row, audit §21).
- **FEATURE_CATALOG.md (docs/product/)** — the PHASE-061 pack:
  `pos.retail_suite` (business + enterprise; STARTER the declared
  neutral zero) with the closed catalog's dependency edges
  (`pos.retail_suite` → [pos.sales, partners.directory]) + the 0219
  manifest note (the dated W-203 retail-template enablement — the F1
  law: the plan grants, never the manifest, decide the entitlement).
- **BUSINESS_RULES.md (docs/product/)** — BR-039's dated extension:
  the earn rules + the sweeps + the token-plane floor (the external
  order push refuses typed when the tenant lacks the flag) — the
  wording extends the existing id, NEVER a new BR.
- **JOURNAL_RULES.md (docs/accounting/)** — the header Updated line:
  golden G-77 (migration 0212, W-194) · G-78 (migration 0213, W-197).
- **AUTHORIZATION_MATRIX.md (docs/security/)** — §3.37's route-bind
  ledger note: the writer waves' binds recorded (ROUTE_PERMISSIONS
  1,693 → 1,719 — W-194 the loyalty NINE · W-195 the partner summary
  read · W-196 the gift-card SIX · W-199 the token-admin FOUR · W-201
  the scale parse on the standing sale key · W-202 the hardware
  FOUR · W-203 the liability read; every bind on the 0215-seeded keys
  or the standing sale-family key, NO new permission key since
  W-193).
- **the two honestly-fixed DB specs** (the catches' own fixes — both
  caught by this sweep's own discipline, both fixed in the SAME
  increment, the RED logs + the green re-runs in this envelope):
  `apps/api/src/__db__/api_platform/api-key-lifecycle.db.spec.ts`
  (the pin-site lag) + `apps/api/src/__db__/billing/readonly-sweep.db.spec.ts`
  (the limiter crossing) — the full record in the honest catches
  below.

## The gates this session (every log in this envelope)

- **THE TWENTY ISOLATES STANDALONE — 20/20 · 132 tests GREEN, 0
  failed 0 skipped** (`db-isolate-*.log` ×20, each part its own
  process with its own embedded PG16, strictly sequential — the shared
  state file, never two DB runs concurrently): the NINETEEN standing
  isolates (soak 1 · fcm 8 · email 5 · cmms 4 · quality 4 · trade 6 ·
  workflow 9 · guarantees 5 · tax 4 · webhook 11 · store-import 12 ·
  carrier-poll 8 · bank-feed-fetch 5 · schedule-delivery 6 ·
  alert-eval 6 · kpi-snapshot 4 · retention 7 · ldap-sync 13 ·
  fraud-eval 6 = 124) + **isolate-pos-explain the TWENTIETH**
  (`db-isolate-pos-explain.log`, 8 passed — the P1–P8 hot-path
  budgets, every one index-driven) — **the OA-06 EXPLAIN budgets'
  own isolation law**: the budgets prove standalone, never in a
  combined-run shape.
- **THE CHAIN FROM ZERO ×2** (`chain-from-zero-w205.mjs` — the W-203
  harness verbatim, only the port base + run-tag strings differ; the
  standing root copy `../phase061-w205-chain-from-zero.mjs` rides
  alongside, identical — + `chain-from-zero-1.log` /
  `chain-from-zero-2.log`, both runs identical): **CHAIN_219_APPLIED**
  — applied 219 = journal 219 = schema_version 219 · the 0219
  enablement verified LIVE both runs (**retail_keys=12 ·
  pos_retail_suite_count=1** · other_templates=0) · **check-rls OK
  472** both runs · the scratch PG stopped cleanly.
- **THE FULL DB SWEEP — 49 parts · 446 file-entries · 6,211/6,211
  GREEN, 0 failed, 0 skipped** (the first full sweep since the 060
  wave; `parts.json` — the 060 structure exactly + the two additions —
  + `run-part.sh` + `sweep-w205.sh` + `progress-w205.log` +
  `sweep-nohup-w205.log` + `db-chunk-*.log` + `db-e1-pos-retail.log` +
  the a2/a11 RED logs): the smoke matrix **2,682** (identity-isolation
  2,663 + platform-isolation 12 + migrations 7) — **the isolation
  suite proper 2,675/2,675 at the 472 head, the W-193 standing count
  matched exactly** (the identity file's +42 A-arms for the seven pos
  tables, standing since W-193, swept here for the first time since);
  the chunk sweep **a1…a18 · b1–b3 · c1–c2 · d1–d4** (the W-189/W-193
  file lists, byte-identical per part against the 060 baseline) +
  **e1-pos-retail** — the new chunk, 9 files (gift-cards ·
  gift-card-liability · e-receipts · pos-ext-api · hardware-profiles ·
  scale-parse · offline-policy · loyalty-core · loyalty-sweep-tiers)
  **· 60/60** — + the twentieth isolate 8/8. The totals accounting:
  the W-189 baseline 6,101 + the standing +42 + 60 + 8 = **6,211**;
  every verdict from the PARSED VITEST SUMMARY lines (zero failed,
  zero skipped), never the exit code alone — vitest 3.2.7's own
  exit-0-on-failure pathology (the W-170 law) reproduced in both RED
  runs below, caught by the parser every time.
- **THE UNIT BATTERY — 299 files · 3,035 GREEN**
  (`unit-*-w205.log` ×8): api **119 · 1,493** · web **120 · 694** ·
  ui **3 · 43** · contracts **3 · 64** · domain-core **6 · 38** ·
  sync-core **5 · 36** · mobile **27 · 393** · desktop **16 · 274**.
- **typecheck 8/8 + lint 8/8** (`typecheck-w205.log` +
  `lint-w205.log` — the turbo-native `--force --concurrency=1`
  invocation over all eight workspaces, the standing heap ceiling
  2560).
- **depcruise 3,117 modules · 23,495 dependencies — ZERO violations**
  (`depcruise-w205.log`; the +1 dependency over W-204's 23,494 is the
  readonly-sweep fix's own lawful import edge, disclosed below) +
  **EVERY CLI GREEN** (each its own log): docs:validate **35/35**
  (`docs-validate-w205.log`) · the id-ledger **0 errors** — implemented
  **G 78 · INV 44 · BR 108**, the 061 reservations discharged
  لا كتابة خارجها (`id-ledger-w205.log`) · the drift **459 = 459**
  (`drift-w205.log`) · i18n **10,378 = 10,378** + the mobile parity
  **371 = 371** (`i18n-w205.log` + `mobile-i18n-w205.log`) ·
  mobile-tokens **130/130** (+ the derivations 50/50)
  (`mobile-tokens-w205.log`) · token-contrast — all §16 pairs pass
  the AA floor (`token-contrast-w205.log`) · ui-catalog parity — 39
  component exports ↔ 62 catalog rows (`ui-catalog-w205.log`) · the
  capabilities matrix **agrees** (`capabilities-w205.log`) ·
  history-secrets **0 violations · 13,608 allowlisted fixtures**
  (`history-secrets-w205.log`) · observability — 19 alerts / 11
  dashboards / 37 metrics conformant / retention documented /
  redaction fail-closed (`observability-w205.log`) · deps **11
  manifests · 0 prod violations** (`deps-check-w205.log`) ·
  desktop-shell + mobile-shell PASS
  (`desktop-shell-w205.log` + `mobile-shell-w205.log`) · manifests
  **13/13** (`manifests-w205.log`) · no-fabricated-rates OK
  (`no-fabricated-rates-w205.log`) · the THREE boundary negative
  meta-tests (`boundary-negative-boundary-w205.log` — ESLint exits 1
  on the violating fixture · `boundary-negative-i18n-w205.log` — the
  parity checker fails its drifting fixture ·
  `boundary-negative-ui-w205.log` — all four UI rules fail their
  fixtures).

## The honest catches (every catch self-caught, fixed same-increment,
## the RED logs preserved)

1. **THE API-KEY-LIFECYCLE PIN-SITE LAG** (the a2 chunk's RED —
   `db-chunk-a2-RED.log`, 2 files · 5 tests, EXIT=0 — the pathology
   on display again): the W-193 `0215_pos_grants` seed legitimately
   landed the FIVE pos.* keys (the permission catalog 454 → 459,
   zero-drift proven at W-193 by the drift CLI), but the spec's
   pinned reader copy still said 454 — the file sat outside every DB
   run since the 060 sweep (the W-194…W-204 waves ran targeted
   families only, never chunk-a2). **Fixed at the claim site** — the
   pin extended to 459 with the dated note (the file's own four-wave
   note history continued) — the W-157/W-170 pin-site-lag class,
   this site's own prior precedent.
2. **THE READONLY-SWEEP RATE-LIMITER CROSSING** (the same a2 chunk):
   the registry's state-changing tenant-plane probes grew 988 → 999+
   since the W-189 sweep (the W-196/W-199/W-202 route families), and
   this sweep's own sequential single-tenant probe stream crossed the
   R-04 TENANT_LIMITER's 1000-per-10s default mid-suite — the later
   tests' session requests 429'd (TENANT_RATE_LIMITED) instead of
   exercising the read-only grace plane. **Fixed through the limiter's
   own documented TEST-ONLY per-key reset seam**
   (`TENANT_LIMITER.reset("tenant:${TENANT_RO}")` — rate-limiter.ts
   "@internal TEST-ONLY", the W-199 pos-ext-api precedent), the
   fixture tenant's budget refreshed every 200 probes — the sweep
   proves the READ-ONLY INTERCEPTOR, never the burst limiter. **The
   +1 depcruise dependency (23,494 → 23,495) is this fix's own
   lawful import edge, disclosed.** Both a2 fixes re-proven together:
   **20 files · 146/146** (`db-chunk-a2.log`).
3. **THE GA-FULL-LOAD QUEUE-DRAIN WINDOW FLAKE** (the a11 chunk —
   `db-chunk-a11-RED.log`, 1 file · 1 test):
   `performance/ga-full-load.db.spec.ts` §4's queue-drain window
   assertion — "the drain was not SUSTAINED at the window's close:
   last two samples [9, 8] vs the opening ceiling 7" — a machine-load
   timing flake, **zero code change** (the wave touches docs + the pos
   retail specs only). **Re-run green: 20 files · 167/167**
   (`db-chunk-a11.log`); the a2 chunk re-proven 146/146 in the same
   session.

NOT production approval — تسليم لا قبول.

NEXT (W-206 — the closure): the completion report + the triple flip
(the phase doc header + IMPLEMENTATION_STATUS + NEXT_ACTION →
PHASE-062) + the docs canon (CHANGELOG · CURRENT_STATE).
