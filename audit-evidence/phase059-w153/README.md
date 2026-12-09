# PHASE-059 W-153 (T-01) — THE FOUNDATION — the evidence envelope

The four migration slots + the Drizzle mirror + the catalog + the isolation
triple + the +10 keys + the ONE flag — every log same-session at the wave's
head.

## The delivered increments

- **Migrations 0192…0195** (the chain 191 → 195): 0192_platform_tenant_backup
  (tenant_backup_jobs · tenant_export_jobs — H-19/TB-32's substrates) ·
  0193_platform_trust (support_tickets · support_ticket_messages ·
  status_components · status_incidents · kb_articles — the FIVE
  platform-scoped registers) · 0194_platform_ops (tenant_quotas ·
  archival_jobs · finops_cost_records) · 0195_platform_ops_grants (the
  DATA-ONLY grants block).
- **ENTITY_CATALOG 437 → 447** (the ten rows + the dated header).
- **The permissions drift 431 → 441** — the TEN platform.* operations keys,
  zero-drift from the first increment (matrix §3.35 both sides together; the
  PERMISSION_SEED_MIGRATIONS list extends in the SAME change — the 0152
  lesson). **The 0060 law honored**: platform.* NEVER tenant-assignable — the
  keys grant to the platform_admin ROLE TEMPLATE ONLY; the identity-flows
  platform-key pin extends in the SAME increment (the grant count 10 → 20).
- **The ONE feature flag** platform.ops_console — the closed-catalog
  registration (feature-catalog.ts) + the FEATURE_CATALOG.md pack section +
  the 0195 plan grants (business + enterprise, starter at the declared
  neutral zero). The public trust surfaces are UNGATED public routes; the
  sandbox behavior is the 0060 tenant-kind plane — never a feature key.
- **The Drizzle mirror** — the TEN pgTable exports (every constraint/index
  name mirrors the SQL 1:1; the finops natural key rides the UNIQUE
  CONSTRAINT with nullsNotDistinct() — the drizzle unique() constraint's own
  API, the 1:1 parity law).
- **The isolation triple in the SAME increment** (the W-97/W-117/W-133
  lesson): the FIVE tenant-scoped tables' registry rows + the seed fixtures +
  OWN_ROW + MISMATCHED_INSERT + the NO_UPDATE_GRANT arm for the append-only
  finops ledger + the registry-completeness negative proof (the
  PLATFORM_VARIANT documented set: support_tickets' optional tenant CONTEXT
  is never tenant-owned data — the phase doc §2 item 9's own law, "Support-
  ticket and status tables are platform-scoped (not tenant RLS)").
- **The documented PLATFORM-VARIANT class in check-rls.ts**: the platform GUC
  the only RLS axis for the five trust tables (0193's `platform_scope_only`
  policy); the checker's floor: FORCE RLS + the policy's BOTH predicates
  `erp.platform_scope_active()` applicable to erp_app — a new member requires
  the dated row + the catalog row + the attack arms (the same-increment law).
- **THE NINETEEN standing isolates honored FIRST** (the W-150 promotion — the
  059 waves' pre-isolation mandate): all NINETEEN standalone-green at the
  extended head BEFORE the foundation's own proofs ran.
- **The OA-06 EXPLAIN budgets** (the phase acceptance #9's gate, the 050
  precedent's shape): the nine probe arms over the ten tables' documented
  hot paths — the corpus spread across a synthetic fleet (2000 rows/register,
  the paged console shapes ORDER BY + LIMIT, ANALYZE'd) so the planner reads
  the indexes the loaded console actually rides.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first) | **19/19 GREEN** (123 tests: soak 1 · fcm 8 · email 5 · cmms 4 · quality 4 · trade 6 · workflow 9 · guarantees 5 · tax 4 · webhook 11 · store-import 12 · carrier 8 · bank-feed 5 · schedule-delivery 6 · alert-eval 6 · kpi-snapshot 4 · retention 7 · ldap 13 · fraud 6) | `isolates-progress-w153.log` + the 19 isolate logs |
| THE 195-CHAIN FROM ZERO ×2 | **CHAIN_195_APPLIED — schema_version=195 · journal=195**, the PHASE-059 tables 10/10, permissions=441, the platform_admin ops grants 10/10, the plans with the flag 2/2, **check-rls exit=0 — 447 catalog tables** (both runs) | `chain-from-zero-1.log` · `chain-from-zero-2.log` |
| The identity-isolation suite (A1–A10 × the registry + the platform-variant arms) | **2,513/2,513 GREEN** (the suite grew with the FIVE new tables' generated A1–A10 battery + the P-T1…P-T5 platform-scope arms: no-GUC 0 rows · the TENANT GUC never opens the trust tables (the tenant-linked ticket row included — the optional-context axis never widens the tenant plane) · the PLATFORM GUC opens them · the platform GUC cannot write tenant-scoped rows (42501) · the finops NULL-tenant shared lines behind the platform GUC only + the natural-key idempotence (the re-ingest REFUSED)) | `identity-isolation-w153.log` |
| platform-isolation + migrations.db.spec | **19/19 GREEN** (the P1–P5 platform GUC matrix + the RLS/catalog checker on the real schema + the negative proof) | `platform-migrations-w153.log` |
| The OA-06 EXPLAIN budgets (the ten tables' nine probe arms) | **9/9 GREEN** (the fleet corpus: every hot path rides its dedicated index — the boards, the drill history, the uniques, the public feeds, the paged LIMITs) | `ops-explain-budgets-w153.log` |
| The drift CLI | **441 = 441** (zero drift from the first increment) | (run inline) |
| The capabilities matrix | **PASS 25 · DEFERRED 3** — every implemented claim carries a gate | (run inline) |
| migrations.spec.ts (manifest ↔ journal ↔ files) | **4/4 GREEN** (after the last-migration pin flip — the dated note) | (run inline) |
| typecheck (the FULL monorepo, forced) | **8/8** (1m20s) | `typecheck-w153.log` |
| lint (the FULL monorepo, forced) | **8/8** (59.5s) | `lint-w153.log` |
| docs:validate | **35/35** (the matrix §3.35 + the FEATURE_CATALOG pack + the catalog rows) | (run inline) |

## The four honest catches (self-caught, fixed in the same increment, disclosed)

1. **The migrations-manifest pin** (`migrations.spec.ts`'s `files.at(-1)`
   pinned at 0191 — the W-133 catch's own class, verbatim): flipped to 0195
   with the dated note.
2. **The drizzle nullsNotDistinct gap**: the finops natural key's NULLS NOT
   DISTINCT floor (the PG15+ dedupe of the NULL axes) does not exist on
   drizzle-orm's uniqueIndex builder at the pinned 0.45.4 — the SQL moved to
   the UNIQUE **CONSTRAINT** form (ALTER TABLE ... ADD CONSTRAINT ... UNIQUE
   NULLS NOT DISTINCT) whose Drizzle twin IS expressible (the unique()
   constraint's own nullsNotDistinct()) — the 1:1 parity law restored, the
   dedupe semantics identical (proven by the P-T5 re-ingest REFUSED arm).
3. **The check-rls platform-variant extension**: support_tickets bears a
   NULLABLE tenant_id (the optional-context axis) — the checker's
   tenant_id-bearing law demanded the tenant policy the phase doc's own
   letter forbids. The documented PLATFORM_VARIANT class (the tenants
   precedent's own extension): the platform_scope_only policy floor,
   mirrored in the identity-isolation registry-completeness scan + the
   dedicated attack arms. Disclosed as a design decision, never a checker
   bypass: a new member requires the dated row + the catalog row + the
   attack arms.
4. **The EXPLAIN corpus calibration**: the tiny-probe corpus (5 rows) and the
   single-tenant corpus (2000 rows, one tenant) both seq-scan by the
   planner's own economics — the corpus rebuilt as the real loading shape
   (the 100-tenant fleet spread + the paged console probes ORDER BY + LIMIT
   + ANALYZE), and the archival board probe asserts the tenant-prefixed
   index family (at the 200-row bands the planner may pick either tenant
   index — the floor is a tenant-prefixed index, never a seq scan). The
   budgets are the planner's own honest choices, not forced paths.
