# PHASE-059 W-154 (T-02) — THE BACKUP/RESTORE SERVICE — the evidence envelope

The per-tenant backup/restore plane over the W-153 foundation: the documented
snapshot catalog (the T-03 export substrate shared), the snapshot export job,
the recorded restore drill with the timings end-to-end, and the platform
console family on the 0195-seeded `platform.backups` key. **H-19 closes on the
recorded evidence here — never a configuration claim.** Every log same-session
at the wave's head.

## The delivered increments

- **THE SNAPSHOT CATALOG (`application/snapshot-catalog.ts`)** — the DOCUMENTED
  ENTITY LIST of manifest v1: TWENTY-ONE FK-closed classes (master data · the
  partner/item plane · the accounting core · the GL + the AR/AP subledger),
  dependency-ordered, each with its in-catalog edges and its money axes. The
  FK closure is derived from the LIVE graph and re-proven by the spec's own
  B1 arm against `pg_constraint` (twenty-one classes; the global refs — tenants
  · users · currencies · jurisdictions · countries — and the ONE disclosed
  nullable cross-plane edge `journal_lines → projects`).
- **THE SNAPSHOT EXPORT** — one REPEATABLE READ transaction over the source
  tenant (RLS-scoped on the app-role connection — never a superuser shortcut);
  every row leaves PG as `to_jsonb(t.*)::text` and the bundle assembles by
  STRING CONCATENATION (the rows never parse in JS — numerics stay bit-exact);
  the artifact seals to the files substrate with the SHA-256 artifact digest +
  byte length on the job row.
- **THE ID-TRANSLATION RE-GRAFT (the global-PK law)** — primary keys are
  GLOBAL in this schema (two tenants can never share an id in one database),
  so the restore allocates a fresh uuidv7 per source row and translates every
  in-catalog FK edge consistently; the typed column projection derives from
  the LIVE schema (information_schema + pg_constraint — never a
  hand-maintained copy); the jsonb-null and to_jsonb-strict wire laws hold
  (each one caught by the spec, each one documented in
  DATA_EXPORT_SCHEMA.md §4.6).
- **THE RECORDED DRILL (`runDrillJob`)** — provisions its own disposable
  SANDBOX drill tenant (`DRILL-<jobNo>`, 7-day expiry — reaped by the phase's
  own T-09 sweep), restores the artifact id-for-content, then RE-EXPORTS the
  target and proves it: per-class row counts, the money-axis sums as exact
  wire text, and the INVERSE-TRANSLATED CANONICAL PROOF — every translated
  column mapped back through the inverse id map and compared BYTE-FOR-BYTE
  with the bundle's own canonical rows (a mis-linked FK, a lost value, or a
  corrupted row cannot pass; the drift names the drifted classes). The phase
  timings (restore · verify) + the drift record land on the drill's own row.
- **THE CONSOLE FAMILY** — five session-plane routes on `platform.backups`
  (ROUTE_PERMISSIONS 1,562 → 1,567; platform_admin only — the 0060 law; the
  per-operation tenant scoping on the platform UoW; every act audited on the
  platform ledger) + the `platform.backup-run` pg-boss worker (the engine
  itself untouched; the degraded-boot discipline verbatim).
- **THE DOCUMENTED CONTRACT (`docs/operations/DATA_EXPORT_SCHEMA.md`)** — the
  migration 0192 comment's own named doc: the two-tier honesty (the
  instance-level pg_dump plane vs this application-level per-tenant plane),
  the 21-class field maps, the wire-type table, the restore discipline, the
  drill protocol, the deliberately-out classes with reasons, and the manifest
  roadmap. The matrix §3.35 carries the dated ROUTE_PERMISSIONS note.
- **THE DB-SPEC DRILL (`__db__/platform-ops/backup-restore-drill.db.spec.ts`)**
  — SEVEN arms: the FK-closure invariant (B1) · the byte-exact export with the
  recorded timings (B2) · the envelope + the RLS arm (B3 — Tenant B's partner
  never rides the bundle) · THE RECORDED DRILL with drift 0 (B4) · the parity
  proofs (B5 — counts, the money sums, the INV-001 balance) · the negative
  arms (B6 — the closure refusal, the unknown-class refusal, the NOT-FRESH
  target refusal with the FAILED row recorded, the cancelled ladder) · the
  entity-scoped path (B7 — a closed scope through the same machinery).

## The honest catches (self-caught, fixed in the same increment, disclosed)

1. **THE GLOBAL-PK COLLISION (the design catch):** the first restore design
   re-grafted id-for-id — the drill hit `duplicate key value violates unique
   constraint pk_uoms` because primary keys are GLOBAL in this schema (the
   source tenant's rows already own those ids in the same database). The
   honest universal fix: the **id-translation re-graft** (fresh uuidv7 ids,
   every FK edge translated, the verify phase inverse-translating to prove
   byte-equal content through the translation) — works for fresh-tenant
   rebuilds AND disaster recovery; the doc's §4.2 records the law.
2. **The jsonb-null wire law:** a SQL-NULL jsonb column serializes as JSON
   null and the naive `row->'col'` re-materializes it as jsonb `'null'` (a
   DIFFERENT value — it violates shape CHECKs like
   `ck_journal_lines_dimensions_shape`). Fixed with `NULLIF(row->'col',
   'null'::jsonb)`; documented §4.6.
3. **The to_jsonb-strict trap:** `to_jsonb(NULL::uuid)` is SQL NULL (strict
   polymorphic) and `jsonb_set(..., NULL)` NULLs the whole expression — the
   verify's normalize chain produced NULL rows for every row with a NULL
   translated column. Fixed with the `'null'::jsonb` coalesce; documented
   §4.6 with the rest of the wire laws.
4. **THE W-134 MIRROR CLASS (the permissions-drift spec):** W-153 extended the
   CLI's PERMISSION_SEED_MIGRATIONS list but the SPEC's own SEED_PATHS mirror
   still read the 431-era union — caught by this wave's unit gate re-run
   (the CLI was green 441 = 441 while the spec failed). Fixed in the same
   increment with the dated note at the pin site.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first) | **19/19 GREEN** (124 tests: soak 1 · fcm 8 · email 5 · cmms 4 · quality 4 · trade 6 · workflow 9 · guarantees 5 · tax 4 · webhook 11 · store-import 12 · carrier 8 · bank-feed 5 · schedule-delivery 6 · alert-eval 6 · kpi-snapshot 4 · retention 7 · ldap 13 · fraud 6) | `isolates-progress-w154.log` + the 19 isolate logs |
| backup-restore-drill.db.spec (the wave's own suite — H-19's evidence) | **7/7 GREEN — DRILL PASSED** (restore 55ms · verify 53ms · end-to-end 118ms · drift 0 · the inverse-translated canonical digest equal to the bundle's own · sums parity true · the drill record block printed in the log) | `backup-restore-drill-w154.log` |
| The COMBINED regression: the platform-ops folder (drill + explain budgets) + the isolation twins + migrations.spec + identity-flows (the checklist iterates the NEW platform.backups routes + the 441 catalog pin) + jobs.db.spec (the boss suite over the new queue registration) | **7 files / 2,573 tests GREEN** | `regression-w154.log` |
| The drift CLI | **441 = 441** | (run inline) |
| docs:validate | **35/35** | (run inline) |
| api unit battery | **1,347/1,347** (107 files — includes the permissions-drift spec after the 0195 mirror fix) | (run inline) |
| typecheck (the FULL monorepo, forced) | **8/8** (1m22s) | `typecheck-w154.log` |
| lint (the FULL monorepo, forced) | **8/8** (59.4s) | `lint-w154.log` |

## The honest execution note

The first soak-isolate pass failed its queue-depth budget (`maxDepth 8 > baseline+4 =
5`) — the honest cause was MY OWN execution error, not a code defect: the unit
battery was started CONCURRENTLY with the soak's first run (CPU contention slowed
the boss worker drain and the depth spiked). The soak re-ran STANDALONE with
nothing else on the machine: **1/1 GREEN** (`isolate-soak.log`, replaced). The
gates table above records the standalone results, and every later suite ran
sequentially — no concurrent DB workloads anywhere else in this envelope.
