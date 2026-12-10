# PHASE-059 W-162 (T-10) — THE PUBLIC STATUS PAGE — the evidence envelope

The public trust surface + the incident ops console over the 0193 registers (D-10's letter,
the phase doc §4/T-10: «Public status page + incidents feed + uptime components; SLA
publication» — the acceptance #5's public arm: «Public /status shows component uptime and
an incidents feed (manual entry or 055 event feed when present)… SLA publication is live»).
Two planes, one register pair: **THE PUBLIC PAGE** (`/{locale}/status`, the marketing group —
the pricing-page pattern verbatim: public, bilingual, NO session) reads ONLY the published
rows through the **0198 pre-session SECURITY DEFINER projections** (the 0193 contract's own
landing: «the PUBLIC pages read through SECURITY DEFINER projections — the pre-session
public-resolution functions land as their own dated in-flight slot WITH the service wave,
never here» — the 0181/0188/0189 precedent class); **THE OPS CONSOLE**
(`/{locale}/platform/status`) carries D-10's «manual entry» — the components register + the
incidents feed's lifecycle ladder + the append-with-stamp timeline, every act audited on the
platform ledger. The §3 soft-edge degradation is disclosed ON the page itself (the operators'
console is the source today; the 055 event/webhook feed joins when present). Every log
same-session at the wave's head.

## The delivered increments

- **MIGRATION 0198** (`0198_status_public_resolution.sql` — the wave's own dated slot, the
  in-flight precedent): the TWO pre-session projections — `erp.public_status_components()`
  + `erp.public_status_incidents(p_limit)` — SECURITY DEFINER, STABLE, definer-owned,
  granted to erp_app only; **the show_publicly floor AT the function** (a dark component or
  an internal incident NEVER renders), the active-first feed shape (the unresolved ladder
  first, newest started; then the resolved history, newest resolved), the caller-capped
  window (the service re-floors at 30). The chain **197 → 198**; catalog **447** (ZERO
  table delta — functions only); the Drizzle mirror unchanged; the journal + the manifest
  pin + the migration spec tail-pin traveled in the same increment.
- **THE STATUS SERVICE** (`application/status-service.ts`): the public read (the 0198
  projections — the public lane has NO write path anywhere) + the console's acts — the
  component create (the key shape + uniqueness + the SLA window typed first), the component
  update (the publication lever), the incident manual entry (the ladder's first rung + the
  opening timeline stamp + the `nextPartnerCode`-class incident number INC-YYYY-NNNNNN
  under the platform-scope advisory lock), the forward-only ladder transition
  (RESOLVED terminal — a resolved incident re-opens as a NEW row, the feed never rewrites
  history; the 0193 CHECK floor RESOLVED ⇒ resolved_at ≥ started_at is the DB's last word,
  the service's stamped now its first), the append-with-stamp timeline entry (a past entry
  is never edited).
- **THE STATUS STORE** (`infrastructure/status.store.ts`): the two read lanes (the public
  0198 projections on the base connection, NO GUC; the operator boards in the PLATFORM
  scope) + the writes (INSERT/UPDATE on both registers, platform scope only) + the
  **five platform audit actions** (`platform.status.component_created` ·
  `platform.status.component_updated` · `platform.status.incident_created` ·
  `platform.status.incident_transitioned` · `platform.status.incident_update_appended`).
- **THE TYPED ERROR FAMILY** (`domain/status-errors.ts` — the jobs-console pattern): the
  component/incident not-founds (A7 parity), the key/SLA shape guards, the ladder guard
  (the vocabulary + the same-rung + the from-RESOLVED refusals — typed 409s, never a
  silent no-op).
- **THE PUBLIC CONTROLLER** (`presentation/status-public.controller.ts`):
  `GET /api/v1/public/status` — rate-limited (60/min, the public-plans precedent);
  **PUBLIC_ROUTES 22 → 23** (the registry-declared surface, never an implicit exemption).
- **THE OPS CONSOLE CONTROLLER** (`presentation/status.controller.ts`): the seven-route
  session-plane family on the 0195-seeded `platform.status` key + `@PlatformScope()` (the
  0060 law: platform_admin ONLY) — the two boards + the five acts; reads carry no audit row
  (the SLO precedent), every act does. **ROUTE_PERMISSIONS 1,582 → 1,589** (one dated
  block; zero new keys).
- **THE PUBLIC PAGE** (`app/[locale]/(marketing)/status/page.tsx` + `components/status-page-board.tsx`):
  the honest banner rollup (all-operational / degraded / outage — DERIVED from the
  components' own statuses, never a hand-set string) + the components table (the SLA target
  vs the measured 90-day record — the honest note under the table: the measured value is a
  record, never a promise) + the active incidents feed (severity + ladder + the updates
  timeline per incident) + the recently resolved history + the §3 manual-entry disclosure.
- **THE OPS CONSOLE BOARD** (`app/[locale]/platform/status/page.tsx` +
  `components/status-console-board.tsx`): the components card (the uptime/SLA axes, the
  published badges, the active counts, the inline status-set act, the create dialog) + the
  incidents card (the next-rung ladder button — the ONE legal move per row, the expandable
  append-with-stamp timeline, the create dialog) + the FALLBACK_CRUMBS row; every act
  re-reads the register (the server's row is the truth).
- **THE NAV ROW** (`packages/contracts/src/navigation.ts`): the platform.status row (the
  W-159 precedent's dual gates: featureKey `platform.ops_console` + permission
  `platform.status`; order 101 after the sandboxes row) + **the `activity` icon** added to
  the @erp/ui icon registry. **NAV_ITEMS 172 → 173** — all three standing count pins
  (analytics · governance · payments-commerce) traveled in the same increment with the
  dated extension comments (the reader-copy law).
- **THE I18N SET**: **the 73-key set** — the public page (`statusPage*` — 21 keys) + the
  ops console (`statusConsole*` — 40 keys) + the 0193 vocabularies (`statusVocab*` /
  `incidentVocab*` / `severityVocab*` — 12 keys, the label maps in messages.ts) — AR/EN
  parity by both counts: **9,601 → 9,674 = 9,674**, no empty values.

## The proofs

- `__db__/platform-ops/status-page.db.spec.ts` — **5 arms against the REAL embedded
  PostgreSQL + the REAL 0193 registers + the REAL 0198 projections**: E1 the visibility
  floor (a published + a dark component, a public + a dark incident, all through the REAL
  service acts — the public page renders the published rows ONLY); E2 the isolation law
  (erp_app with NO GUC reads 0 rows directly on both registers — P-T1's plane re-proven at
  this wave's own rows — while the projections carry the published rows and NEVER the dark
  keys); E3 the five acts with their five platform-ledger rows (the RESOLVED transition
  carrying resolved_at ≥ started_at through the DB's own CHECK floor); E4 the typed ladder
  guards (the unknown rung, the same-rung move, the from-RESOLVED terminal refusal, the
  duplicate key, the malformed key, the unknown component/incident — A7 parity); E5 the
  public page follows the acts (the resolved incident leaves the active split, the
  component's DEGRADED status renders at the public plane).
- The combined regression (the platform-ops folder ×8 + jobs.db.spec + identity-flows +
  migrations + offboarding-purge): **12 files / 88 tests GREEN** (W-161's 11/83 + this
  wave's 1/5).
- `components/__tests__/status-page-board.test.tsx` (4 arms — the operational banner + the
  SLA publication verbatim, the banner's honest rollup ranking, the incidents feed + the
  timeline + the resolved history, the AR parity) +
  `components/__tests__/status-console-board.test.tsx` (5 arms — the boards verbatim, the
  ladder act PATCH + the local re-fold, the append act through the updates route, the typed
  refusal localized, the AR parity) + `components/__tests__/status-console-nav-rows.test.tsx`
  (3 arms — the declared row's dual gates, the order slot, both label sides).

## The honest catches (self-caught, fixed/disclosed in the same increment)

1. **THE MATH.FLOOR LINT CATCH:** the spec's unique-key generator used `Math.floor` — the
   ADR-0009 decimal law forbids it; fixed to `randomInt` (the sandbox spec's own import
   class).
2. **THE PHYSICAL-DIRECTION LINT CATCH:** the public board test's literal
   "No active incidents right now" tripped the `erp-ui/no-physical-direction` rule (the
   word "right" in a .tsx literal); the assertion re-shape to `getByText(/^No active
   incidents/)` keeps the same floor without the false positive (the dictionary's own
   string is exempt — its 5 standing "right now" siblings prove the rule's scope).
3. **THE 3GB-CONTENTION CATCH (the session's own scheduling error, disclosed):** the soak
   isolate's first run was OOM-killed (exit 137) by a CONCURRENT full-monorepo typecheck —
   both are heavy, the box has 3GB; re-run standalone GREEN on the same head (the progress
   log carries the disclosure), and the typecheck/lint runs moved to `--concurrency=1`.
4. **THE ICON-REGISTRY CATCH:** the nav row's `activity` icon was not in the @erp/ui icon
   map — added with the import (the registry-driven sidebar renders through that map).
5. **THE ERANGE CATCH:** the console page's two-fetch error union would not narrow through
   the ternary — restructured to the explicit if/else-if chain (each branch narrows its own
   result).
6. **THE SELECT-A11Y CATCH:** the inline per-row status select initially carried
   `aria-label` — the component's API is `id` (the trigger's own label association); fixed
   to the generated id.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| The wave's own DB suite (status-page.db.spec — the real 0193 registers + the real 0198 projections + the real audit ledger) | **5/5 GREEN** | `regression-w162.log` |
| The combined regression (the platform-ops folder ×8 + jobs.db.spec + identity-flows + migrations + offboarding-purge) | **12 files / 88 tests GREEN** | `regression-w162.log` |
| The wave's own web specs (the public board ×4 + the console board ×5 + the nav rows ×3) | **12/12 GREEN** | `battery-web-w162.log` |
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first — the parsed `Tests N passed` lines the gate; the soak's first attempt OOM-disclosed + re-run GREEN) | **19/19 GREEN** (124 tests) | `isolates-progress-w162.log` + the isolate logs |
| The api unit battery | **1,386/1,386** (110 files — unchanged count; the migrations spec's tail-pin updated in place) | `battery-w162.log` |
| The web unit battery | **594/594** (110 files — 107 standing + the wave's 3) | `battery-web-w162.log` |
| The drift CLI | **441 = 441** (zero new keys; the console rides the 0195-seeded platform.status key) | (run inline) |
| docs:validate | **35/35** | (run inline) |
| id-ledger | **0 errors** (G 74 · INV 42 · BR 108 — unchanged) | (run inline) |
| i18n parity (the 73-key set) | **9,674 = 9,674, no empty values** | (run inline) |
| typecheck (the FULL monorepo, --concurrency=1) | **8/8** | `typecheck-w162.log` |
| lint (the FULL monorepo, --concurrency=1) | **8/8** | `lint-w162.log` |
| ROUTE_PERMISSIONS / SESSION_ROUTES / PUBLIC_ROUTES | **1,589 / 41 / 23** (+7 the console family · +1 the public read) | (counted inline) |
| NAV_ITEMS | **173** (172 standing + the wave's row; all three count-pins traveled) | (counted inline) |
| The migration chain | **197 → 198** (the journal + the manifest pin + the tail-pin + the migration spec all traveled) | (run inline) |

— **NOT production approval — تسليم لا قبول.** NEXT (W-163, T-11): THE SUPPORT PORTAL + KB
— public `/support` ticket submission + threading, the agent workspace (`platform.support`),
the public bilingual knowledge base (`/kb` + `platform.kb`).
