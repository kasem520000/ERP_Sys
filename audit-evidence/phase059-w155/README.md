# PHASE-059 W-155 (T-03) — THE EXPORT BUNDLE JOB — the evidence envelope

The full-data portability bundle over the W-154 substrate: the `tenant_export_jobs`
register's job (JSON + CSV per class, the manifest version, the entity-counts
evidence), the presigned download, and THE FRESH-TENANT RECONSTRUCTION — **TB-32
closes on the register's own evidence, never a configuration claim.** Every log
same-session at the wave's head.

## The delivered increments

- **THE EXPORT SERVICE (`application/export-service.ts`)** — the portability plane
  over the SAME substrate as the backup plane (D-02's own letter: the T-03 export
  substrate shared): `runExportJob` rides the W-154 `exportSnapshotClasses` (one
  REPEATABLE READ pass, raw PG wire rows) and assembles `erp.export/1` — the machine
  rows (`rows`) + the human alternates (`csv` per class) under the register's SINGLE
  artifact per the requested format (JSON | CSV | BOTH), the manifest version, the
  canonical digest (the same formula as the snapshot's), the entity-counts
  reconciliation set, and the artifact digest on the row.
- **THE CSV ALTERNATES (`snapshot.store.selectClassFieldRows`)** — the header is the
  LIVE schema's column order; every field extracts as TEXT server-side
  (`row->>'col'` — money exact: `15000.2500`, never a JS float; the rows pack as a
  `jsonb_build_array` of STRINGS so the JS side parses text only); NULL renders
  empty; the RFC-4180-lite quoting is TEXT-side only. LF endings, no trailing
  newline — deterministic.
- **THE RECONSTRUCTION (TB-32)** — `reconstructFromBundle`: a FRESH tenant rebuilt
  from the bundle's machine rows through the SAME restore machinery as the recorded
  drill (the id-translation re-graft + the live-schema projection + the fresh-target
  probe), then the SAME verify reconciliation (the entity counts · the canonical
  digest through the inverse map · the money sums) — the DB-spec drill drives it
  against a fresh fixture tenant and reconciles against the register's own
  `entity_counts` evidence. A CSV-only bundle refuses TYPED (the human alternates
  are not a machine source).
- **THE CONSOLE FAMILY** — five session-plane routes on the 0195-seeded
  `platform.exports` key (ROUTE_PERMISSIONS 1,567 → 1,572 with the matrix §3.35
  dated note): the create · the register board · the detail (the counts evidence) ·
  the QUEUED cancel · THE DOWNLOAD presign (the A11 tenant-prefix law — the URL can
  never fetch another tenant's object; audited per-use).
- **THE WORKER TRANSPORT (`platform.export-run`)** — the backup queue's own twin
  (degraded-boot verbatim; the engine itself untouched; the row is the record).
- **THE DOC** — DATA_EXPORT_SCHEMA.md §3.2 (the `erp.export/1` contract: the machine
  rows + the CSV alternates + the reconstruction law + the A11 download) + the
  changelog v1.1 entry.
- **THE DB-SPEC DRILL (`__db__/platform-ops/export-bundle-reconstruction.db.spec.ts`)**
  — FIVE arms: the bundle run byte-exact with the counts evidence (X1) · the bundle
  contract (the CSV header/columns, the exact money wire text, the machine rows,
  the RLS arm — Tenant B's partner never rides the bundle) (X2) · THE RECONSTRUCTION
  (29 rows rebuilt into a fresh tenant; the counts reconciled against the register's
  own entity_counts; the sums exact; the INV-001 balance; the canonical digest equal
  to the bundle's own) (X3) · the download + the non-COMPLETED refusal (X4) · the
  negative arms (the cancelled ladder · the CSV-only reconstruction refusal · the
  not-fresh target refusal) (X5).

## The honest catches (self-caught, fixed in the same increment, disclosed)

1. **The register's own shape (the 0192 law):** the first store draft carried a
   `phase_timings` column on `tenant_export_jobs` — 0192 gives that column to the
   BACKUP register only (the export register's evidence is `duration_ms` + the
   entity-counts set). The store/service/spec were corrected to the schema's own
   shape in the same increment.
2. **The fixture-count miss:** the spec's first EXPECTED_TOTAL_ROWS (28) missed the
   fixture's second credit_terms row — the reconstruction's own evidence (29)
   exposed the count in the same run; the pin now documents the +1.
3. **THE P2 PLANNER-ECONOMICS PIN (the W-153 catch #4's own class):** with real
   `tenant_export_jobs` rows in the shared suite run, the planner legitimately
   picks the (tenant_id, job_no) UNIQUE index over the (tenant_id, status) index for
   the board probe — the pin moved to the TENANT-PREFIXED floor (never a seq scan;
   the dated note at the probe).
4. **THE P-T3 CORPUS-COEXISTENCE PIN:** the platform-variant arm's exact GLOBAL
   support_tickets count (2) was the standalone-run artifact — the explain corpus
   legitimately seeds 2000+ tickets in a shared run; the pin moved to the
   probe-row floor (the OWN rows visible under the platform GUC — the dated note
   at the arm).

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first) | **19/19 GREEN** (124 tests, the W-154 envelope's own counts) | `isolates-progress-w155.log` + the 19 isolate logs |
| export-bundle-reconstruction.db.spec (the wave's own suite — TB-32's evidence) | **5/5 GREEN — RECONSTRUCTION PASSED** (29 rows rebuilt into a fresh tenant; the entity counts reconciled against the register's own evidence; the canonical digest equal to the bundle's own; the sums exact; the INV-001 balance; the reconstruction record block printed in the log) | `export-reconstruction-w155.log` |
| The COMBINED regression: the platform-ops folder (the drill + the explain budgets + the export reconstruction) + the isolation twins + migrations.spec + identity-flows (the checklist iterates BOTH new platform.* route families) + jobs.db.spec (the boss suite over both queue registrations) | **8 files / 2,578 tests GREEN** | `regression-w155.log` |
| The drift CLI | **441 = 441** | (run inline) |
| docs:validate | **35/35** | (run inline) |
| api unit battery | **1,347/1,347** (107 files) | `battery-w155.log` |
| typecheck (the FULL monorepo, forced) | **8/8** | `typecheck-w155.log` |
| lint (the FULL monorepo, forced) | **8/8** | `lint-w155.log` |
