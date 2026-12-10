# PHASE-059 W-161 (T-09) — THE SANDBOX EXPIRY — the evidence envelope

The auto-expiry cleanup over the 0060 SANDBOX plane (D-09's letter, the phase doc §4.8:
«isolated sandbox tenant provisioning seeded by the PHASE-040 demo loader, with expiry
and auto-expiry cleanup») — **the 040 provisioning surface stands untouched** (no
provisioning service/controller change, no extend act: a new expiry lane + a console
read, new files only). The acceptance spine's sandbox arm closes on this spec's own
proof: **the sweep's three acts per expired sandbox** — (1) THE SUSPEND through the ONE
lifecycle service (the full rule-6 semantics: the transition guard, the session kill,
the dual audit trail, the event fan-out — **never a second suspend path**), with NO
actor (the system path — actor_id NULL, the retention sweep's own law); (2) THE NOTICE
on the platform tenant's own notification center under the `'platform'` category
(migration 0196's writer family — the platform staff are the audience: the sandbox's
own center dies with its data in act 3); (3) THE CLEANUP — the demo-seed data deleted
through **THE EXTRACTED OFFBOARDING SUBSTRATE** (`deleteTenantOwnedData`: the
migration-scope connection, the GUC-scoped batched delete, the PII anonymization, the
session severance, the storage wipe, the zero-rows verification — everything EXCEPT the
offboarding flow's own record: the OFFBOARDED mark + the purged_tenants certificate
with its REAL-user performed_by belong to the two-person flow, never the sweep; the
sweep's record is the platform audit ledger). The suspension IS the idempotency seal
(the candidate predicate reads ACTIVE only — a processed sandbox never re-picks);
without MIGRATE_DATABASE_URL the cleanup degrades honestly (the suspend + the notice
stand, the data waits — **the destructive path never runs on the app pool**). Every
log same-session at the wave's head.

## The delivered increments

- **THE SWEEP LANE** (`infrastructure/sandbox-expiry.job.ts`): pg-boss queue
  `platform.sandbox-expiry`, daily **02:45 UTC** (before the fleet's early-morning
  class: the auto-drill 03:10 Sundays · retention 03:15 · the purge sweep 03:50 · sync
  retention 04:10); the degraded-boot discipline verbatim (a registration failure never
  takes the module down); the engine itself never modified (the phase doc §2's fence).
- **THE SERVICE** (`application/sandbox-expiry-service.ts`): the candidates read
  (ACTIVE SANDBOX past `sandbox_expires_at`, platform scope) + the three acts with the
  per-candidate isolation law (one failure never kills the batch) + the resumable law
  (a failed cleanup leaves the honest console state: suspended-but-not-purged) + the
  console board read.
- **THE STORE** (`infrastructure/sandbox.store.ts`): the candidates + the board
  listing (the 0060 plane's own columns: status · expiry · the user cap · the owner
  contact · the template) + **the purge-evidence fold** (one platform-audit pass over
  the board's tenant ids — `demoDataPurged`; the sweep's evidence actions
  `platform.sandbox.expired` / `platform.sandbox.demo_data_purged`).
- **THE CONSOLE** (`presentation/sandboxes.controller.ts`): `GET /api/v1/platform/sandboxes`
  on the 0195-seeded `platform.sandboxes` key + `@PlatformScope()` (the 0060 law:
  platform_admin ONLY). **ROUTE_PERMISSIONS 1,581 → 1,582** (one dated row; zero new
  keys). Reads carry no audit row (the SLO precedent). The 040 provisioning route
  (`GET sandbox-tenants` on platform.subscriptions.manage) stands untouched.
- **THE LIFECYCLE SEAM** (`tenancy/application/lifecycle-service.ts`): the suspend's
  actor widened `string → string | null` (the system path carries NO actor — the same
  one-line seam the retention sweep's `retention.run(null, …)` precedent established;
  the full rule-6 semantics unchanged — the ONE suspend path).
- **THE SUBSTRATE EXTRACTION** (`tenancy/application/offboarding/purge-service.ts`):
  the documented deletion machinery factored into `deleteTenantOwnedData` (the sandbox
  cleanup rides the SAME path, never a parallel delete); `purgeTenant` delegates and
  keeps its own OFFBOARDED mark + certificate (behavior byte-identical — the standing
  offboarding-purge spec re-proven 7/7 at this head).
- **MIGRATION 0197 — THE APPEND-ONLY SUBSTRATE PURGE EXEMPTIONS, THE FAMILY FIX** (the
  wave's own dated slot, the in-flight precedent): SIX guards (billing_events ·
  journal_lines · partner_subledger_entries · cash_movements ·
  tax_document_summaries · stock_moves) admit DELETE only under `erp.purge_mode` (the
  0037/0038/0043 pattern verbatim) — the standing gap family: the guards raised for
  EVERY DELETE, so the offboarding purge could never purge a tenant with any of these
  rows (the standing spec's minimal fixtures never caught it; the demo-seeded sandbox
  did — billing_events on provisioning, stock_moves on the seed's postings). The chain
  **196 → 197**; catalog 447 (ZERO table delta); the Drizzle mirror unchanged; the
  journal + the manifest pin + the tail-pin traveled in the same increment.
- **THE FK-CYCLE LAW** (`deleteTenantOwnedData`'s own disclosure — the wave's second
  honest catch): the REAL tenant graph carries a **28-table strongly-connected FK
  component** (accounts · branches · warehouses · items · partners · price_lists ·
  uoms · fiscal_years/periods · journal_entries · …) — the cross-referenced "default
  X" columns mutually reference; NO topological delete order exists (the standing
  purge was only ever proven against minimal fixtures). **THE CYCLE LAW: the delete
  loop runs under `SET session_replication_role = replica`** — the standard bulk-purge
  tool (pg_dump/restore's own mechanism): the FK triggers suspend on the
  migration-scope connection ONLY; the role is restored in a try/finally around the
  whole loop; the anonymization UPDATE runs at origin through its designed 0036
  purge_mode exemption; the RLS policies hold (policies are not triggers); the
  zero-rows verification proves the outcome. SUSET disclosure: the setting needs the
  superuser-shaped migrate URL (the compose/dev reference shape); a provisioned
  erp_migrate-only credential degrades honestly (the attempt fails, the topological
  order stands alone, a cyclic tenant fails LOUDLY — the resumable-purge law).
- **THE WEB CONSOLE**: `app/[locale]/platform/sandboxes/page.tsx` (the server
  component: the board read through the BFF, 401 → login, 403 → the platformNoAccess
  notice) + `components/sandboxes-console-board.tsx` (the client board: the live
  state + the expiry axes + the evidence badges — expired + demoDataPurged, the
  honest three-shape render) + the FALLBACK_CRUMBS row + **the 15-key i18n set**
  (`sandboxesConsole*` — AR/EN parity by both counts: **9,586 → 9,601 = 9,601**).
- **THE NAV ROW** (`packages/contracts/src/navigation.ts`): the platform.sandboxes row
  (the W-159 precedent's dual gates: featureKey `platform.ops_console` +
  permission `platform.sandboxes`; order 100 after the jobs row). **NAV_ITEMS 171 →
  172** — all three standing count pins (analytics · governance · payments-commerce)
  traveled in the same increment with the dated extension comments (the reader-copy
  law), the web battery re-proven whole after.

## The proofs

- `__db__/platform-ops/sandbox-expiry.db.spec.ts` — **5 arms against the REAL
  embedded PostgreSQL + the REAL 040 provisioning plane**: E1 the three acts on a
  sandbox provisioned through the REAL SandboxService (the FULL demo seed — branches
  posted, the substrate's zero-rows verification green) — the SUSPENDED status, the
  platform-center notice row (category 'platform', the dedupe key), the demo data
  GONE (the branches count 0), the sweep's two audit rows, and **NO
  purged_tenants certificate** (the flow's record, never the sweep's); E2 the
  idempotency seal (the second sweep picks nothing); E3 the honest degradation (no
  MIGRATE_DATABASE_URL: the suspend + the notice stand, the data waits, the board
  shows suspended-not-purged); E4 the board's evidence fold (demoDataPurged true on
  the purged row, the 0060 axes verbatim); E5 the 040 fence (an un-expired sandbox
  stays ACTIVE, its data intact).
- The standing **offboarding-purge.db.spec re-proven 7/7** at this head (the
  substrate extraction + the 0197 guards + the cycle law all ride its path).
- `components/__tests__/sandboxes-console-board.test.tsx` (4 arms — the three
  lifecycle shapes side by side, the refresh re-read, the typed refusal localized,
  the AR parity) + `components/__tests__/sandboxes-console-nav-rows.test.tsx` (3
  arms — the declared row's dual gates, the order slot, both label sides).

## The honest catches (self-caught, fixed/disclosed in the same increment)

1. **THE APPEND-ONLY GAP FAMILY (the wave's first honest catch):** the sandbox
   provisioning records `trial.started` in billing_events → the substrate's DELETE
   hit `billing_events_guard` raising for EVERY DELETE. Investigation widened the
   finding: FIVE more substrate guards (journal_lines · partner_subledger ·
   cash_movements · tax_summaries · stock_moves) had no purge exemption while the
   0037/0038/0043 guards did — the offboarding purge could never have purged a real
   tenant. Fixed by migration 0197 (the family fix, the 0037/0038 pattern verbatim)
   + the standing offboarding spec re-proven.
2. **THE FK-CYCLE DISCLOSURE (the second):** even with the guards exempt, the
   accounts DELETE violated `fk_warehouses_inventory_account` — the order
   computation stalls on a 28-table strongly-connected component (the "default X"
   cross-references) and appends it ALPHABETICALLY (accounts before warehouses).
   Diagnosed with a one-off scratch spec (disclosed, then removed); fixed with the
   `session_replication_role = replica` window (the standard bulk-purge tool, the
   migration-scope connection only, try/finally-restored, the anonymization kept
   at origin through its designed exemption).
3. **THE PLATFORM-SCOPE CATCH:** the first draft's `audit.recordPlatform` calls ran
   in the ambient scope — the audit store requires `withPlatformScope()` (its own
   law); wrapped in the same increment.
4. **THE DRIZZLE ANY-BINDING CATCH:** `= ANY(${ids}::uuid[])` expands a bare JS
   array to a row constructor (`($1,$2)::uuid[]` — invalid); fixed to the verified
   `ANY(ARRAY[${sql.join(...)}])` shape with the comment naming the trap.
5. **THE TEMPLATE-KEY CATCH:** the first draft used `templateKey: "retail"` — the
   040 plane's key is `industry.retail` (the standing isolation spec's own usage).
6. **THE S16-NUMBERING precedent held** (the W-160 lesson): every evidence row and
   label checked against the standing seeds before writing (the 0195 key comment,
   the 0060 column set, the tenants status vocabulary).
7. **THE READER-COPY LAW held:** the three NAV_ITEMS count pins + the migration
   tail-pin + the journal + the manifest all traveled in the same increment.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| The wave's own DB suite (sandbox-expiry.db.spec — the real 040 provisioning + the real rule-6 + the real substrate) | **5/5 GREEN** | `regression-w161.log` |
| The standing offboarding-purge spec re-proven (the substrate refactor + 0197 + the cycle law) | **7/7 GREEN** | `regression-w161.log` |
| The combined regression (the platform-ops folder ×7 + jobs.db.spec + identity-flows + migrations + offboarding-purge) | **11 files / 83 tests GREEN** | `regression-w161.log` |
| The wave's own web specs (the board ×4 + the nav rows ×3) | **7/7 GREEN** | `battery-web-w161.log` |
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first — the parsed `Tests N passed` lines the gate) | **19/19 GREEN** (see the progress log + the 19 isolate logs) | `isolates-progress-w161.log` + the isolate logs |
| The api unit battery | **1,386/1,386** (110 files — unchanged count; the migrations spec's tail-pin updated in place) | `battery-w161.log` |
| The web unit battery | **582/582** (107 files — 105 standing + the wave's 2) | `battery-web-w161.log` |
| The drift CLI | **441 = 441** (zero new keys; the one new route rides the standing platform.sandboxes key) | (run inline) |
| docs:validate | **35/35** | (run inline) |
| id-ledger | **0 errors** (G 74 · INV 42 · BR 108 — unchanged) | (run inline) |
| i18n parity (the 15-key set) | **9,601 = 9,601, no empty values** | (run inline) |
| typecheck (the FULL monorepo) | **8/8** | `typecheck-w161.log` |
| lint (the FULL monorepo) | **8/8** | `lint-w161.log` |
| ROUTE_PERMISSIONS / SESSION_ROUTES / PUBLIC_ROUTES | **1,582 / 41 / 22** (+1 the wave's own board read) | (counted inline) |
| NAV_ITEMS | **172** (171 standing + the wave's row; all three count-pins traveled) | (counted inline) |
| The migration chain | **196 → 197** (the journal + the manifest pin + the tail-pin + the migration spec all traveled) | (run inline) |
