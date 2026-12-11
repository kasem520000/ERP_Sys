# PHASE-059 W-167 (T-15) — THE FINOPS + ARCHIVAL — the evidence envelope

The cost-allocation plane + the cold-storage policy plane (the phase doc §4/T-15 + §2 items
13/15; D-17/D-18's letters — PL-12 + PL-17/TB-33). **Deploy workflows untouched; the W-166
exporter completion stands.**

## The delivered increments

- **THE FINOPS SERVICE** (`apps/api/src/modules/platform_ops/application/finops-service.ts`
  + the NEW `infrastructure/finops.store.ts` + `domain/finops-errors.ts`): the cloud-billing
  ingestion over the **DOCUMENTED CSV SHAPE** (`docs/operations/FINOPS.md` §2 — the exact
  six-field header, RFC4180-lite quoting, the typed per-line refusals naming the line number,
  the 5,000-line cap) — **validation-first, never a half-import**: the whole export parses and
  validates BEFORE any row lands; the unknown-tenant-axis refusal precedes the first insert.
  **THE IDEMPOTENT NATURAL KEY** (0194's `uq_finops_ingest_natural_key` — ON CONFLICT DO
  NOTHING + RETURNING): the re-ingest of the same export SKIPS, counted honestly (inserted
  vs skipped); the audit anchor resolves the first landed row's id — or, on the pure
  re-ingest, the first line's EXISTING row through the NULL-safe natural-key lookup (the
  platform ledger's uuid axis, never a non-uuid source string).
- **THE ALLOCATION BOARD** (`GET /api/v1/platform/finops/allocation?period=YYYY-MM`): **THE
  FOUR-AXIS MEAN SHARE** (FINOPS.md §3 — the documented formula): each ACTIVE tenant with a
  quota row weighs by the MEAN of its four normalized canon-axis shares (storage · documents
  · API calls · report runs, from the W-157 counters — "joined to the quota usage counters");
  an all-zero fleet splits EVENLY; a member with NO quota row carries NO evidence → NO share;
  an EMPTY/zero-weight fleet leaves the pool UNSPLIT (the honest verdict). **The exact
  minor-unit split**: Decimal half-up per share, **the rounding residue lands on the
  highest-weight member so Σ allocated = the pool EXACTLY** (the money discipline — never a
  JS float on a money axis). The module fold = the export's own attribution (never smeared);
  the shared pool renders on its own axis.
- **THE TENANT-AXIS SCOPING** (0194 §4's RLS policy honored — never bypassed): a
  tenant-labeled line inserts under the TENANT GUC (per-operation withTenantOnTx); the shared
  (NULL-tenant) lines behind the platform GUC only. **THE DISCLOSED ISOLATION CATCH** (the
  wave's own honest fix, in the same increment): the first draft's member reads rode
  `withTenantOnTx` INSIDE the platform UoW — **both GUCs on one transaction made the
  register's own policy show the NULL-tenant shared lines to the member's read** (the
  platform_scope arm); the fix: every tenant-scoped read (the board's member reads + the
  evidence page's tenant branch) opens its OWN tenant UoW where only the tenant GUC rides —
  exactly as the RLS policy reads.
- **THE GOVERNED DATASET** (`ops_finops` in the 057 registry — D-17's dataset law: the
  tenant-facing allocation analytics through structured picks, NEVER raw SQL at the builder
  surface): the 12th dataset (the registry + `datasets-assembler.spec` + `builder.db.spec`
  counts in the same increment + the ANALYTICS_DATASETS.md §4 row); the DATA-SLOT law holds
  (the root register = platform_ops' own 0194 ingestion register; the quota join = the W-157
  counters' own row); **the review-time EXPLAIN evidence recorded**:
  `ops-finops-explain-w167.log` — the heaviest legal pick (all dimensions grouped, all
  measures aggregated) rode **16.46 estimated cost** (the register on
  `ix_finops_records_tenant_period`, the quota join on `uq_tenant_quotas_tenant`): the
  1,500 budget holds with two orders of magnitude of headroom.
- **THE ARCHIVAL SERVICE** (`application/archival-service.ts` + the NEW
  `infrastructure/archival.store.ts` + `infrastructure/archival.job.ts` (the pg-boss lane
  `platform.archival-run` — the export queue's twin; the engine never modified) +
  `domain/archival-errors.ts`): **the policy act** (the entity class validated against THE
  DOCUMENTED EXPORT CATALOG — the snapshot catalog, the refusal names it; the years floor ≥ 1;
  **the cutoff derived at the DB's own clock inside the INSERT** — `current_date −
  make_interval(years => N)`); **the cold-bundle run** (the F-7 law — the SAME implementation
  the DB spec drives): the dormant rows (`created_at < cutoff`) of the ONE class read in a
  REPEATABLE READ point-in-time transaction (the snapshot substrate's own shape), assembled
  into **`erp.archive/1`** (the third bundle over the SAME rows wire — DATA_EXPORT_SCHEMA §7:
  the class key/table, the money-axis sums over the archived rows, the canonical digest, the
  retention evidence), sealed through the files module's sealed write path (`cold_archive/`).
  **THE ARCHIVAL LAW** (0194 §2's own comment, carried verbatim; INV-042): the cold archive is
  an **ADDITIONAL copy — ZERO delete paths by construction**; the live rows stay; the 058
  retention substrate's classes stay the retention job's own.
- **THE RESTORE-FROM-ARCHIVE PATH** (D-18's letter — documented at
  `docs/operations/ARCHIVAL_RUNBOOK.md` §3): the download presign (COMPLETED rows only) +
  **the restore-note act recorded against a BYTE-VERIFIED artifact only** — the server reads
  the sealed bundle back through the files substrate and asserts the SHA-256 BEFORE the note
  lands (a restore claim on unreadable/corrupt bytes refuses typed — never a fabricated
  green; the DB spec corrupts the artifact under the key and asserts the refusal).
- **THE CONSOLE SURFACES** (web): `/{locale}/platform/finops` + `/{locale}/platform/archival`
  (the NEW boards `finops-console-board.tsx` + `archival-console-board.tsx` — the ingestion
  form, the allocation board, the policy create/cancel/download/restore-note acts; the
  NAV_ITEMS rows order 104/105, the FALLBACK_CRUMBS, **the job-ladder vocabulary**
  (`jobLadderStatusLabel` — the QUEUED/RUNNING/COMPLETED/FAILED/CANCELLED labels) + **63 new
  i18n keys AR/EN** (9,785 → 9,848 both counts; the 0194 ladder's first web-plane vocab) +
  the archive icon's one-line registry review entry).
- **THE DOCS**: `docs/operations/FINOPS.md` NEW (the CSV contract + the four-axis-mean
  formula + the operating notes) · `docs/operations/ARCHIVAL_RUNBOOK.md` NEW (the policy
  act, the run, the restore path §3, the operating notes) · `DATA_EXPORT_SCHEMA.md` §7 NEW +
  the v1.2 changelog row (the erp.archive/1 bundle over the same substrate) ·
  `ANALYTICS_DATASETS.md` §4 row + the §5 contract honored.

## The proofs

- **The new DB specs** (standalone-first, each its own fresh embedded-PG boot):
  `finops-allocation.db.spec.ts` **7/7** (F1 the ingestion + the raw-line verbatim evidence +
  the audit · F2 the idempotent natural key + the correction-under-a-new-source law · F3 the
  validation-first refusals — the register count unchanged after every refused import · F4
  **the allocation board against the MIRRORED FORMULA** (the fleet-weight mirror over the live
  fleet — the STRONGER proof: the service must implement FINOPS.md §3 exactly whatever the
  fleet; the triad + the residue law) · F5 the honest floors (no quota row → no share; the
  suspended tenant outside the fleet) · F6 the scope laws (the tenant GUC never sees the
  shared lines nor another tenant's rows) · F7 the governed-dataset drive (the structured
  picks over the tenant's own register, the executor's own EXPLAIN budget held, the typed
  unknown-id refusals)) + `archival-jobs.db.spec.ts` **5/5** (A1 the policy act — the
  class-catalog refusal naming the catalog, the years floor, the tenant not-found, the
  DB-clock cutoff equality, the ARC numbering · A2 the run — the bundle's format/retention
  evidence, the register row's checksum = the sealed bytes, the dormant-only rows, **the
  live rows STAY** (the additional-copy law asserted on the table count) · A3 the ladder —
  the cancel, the ARC sequence, the typed state refusals · A4 the restore path — the
  presign, the byte-verified note, **the corrupted-artifact typed refusal** (the bytes
  replaced under the key) · A5 the audit evidence + the tenant-GUC isolation floor).
- **The NINETEEN standing isolates: 19/19 standalone GREEN (124 tests)** —
  `run-isolates-w167.sh` + the per-isolate logs + `isolates-progress-w167.log`.
- **The combined regression**: the platform-ops folder ×12 + jobs.db.spec + identity-flows +
  migrations + offboarding-purge — **16 files / 108 tests GREEN**
  (`regression-w167.log`). **THE HONEST CATCHES each disclosed** (self-caught, fixed + the
  re-proof in the same increment — `regression-w167-attempt2-flake.log` keeps the RED middle
  attempt): (1) **the co-residency catch** — the first combined run hit the shared-register
  plane: the ops-explain-budgets P5 probe rows (2000 rows, all periods, the NULL-tenant
  alternates) landed in the same `finops_cost_records` the F1/F4/F6 fixed constants assumed
  empty → the honest hardening: the F1/F6 counts scoped to THIS run's source labels + **the
  F4 MIRROR** (the formula over the live fleet — immune to co-residency, and a stronger
  proof than constants); (2) **the cross-spec flake** — the status-page E5 + support-portal
  E3 failed in the first combined run, **BOTH standalone GREEN** (9/9) and the final combined
  re-run GREEN 16/16 (the W-166 disclosed 2-CPU interference class; the wave touches neither
  surface).
- **The unit battery**: the api **1,442/1,442 GREEN (114 files — 111 standing + the wave's
  finops-csv.spec 6 arms + the two registry-count sites updated)** (the standing 1,436 +
  the wave's 6) + the web **621/621 GREEN (117 files — unchanged; the three NAV_ITEMS count
  sites extended 176 → 178 in the same increment — the pin-site law)**.
- **The CLIs**: the permissions drift **441 = 441 (zero new keys — the 0195-seeded
  platform.finops + platform.archival, keys-seed-first honored)** · i18n **9,848 = 9,848**
  (+63 both counts) · mobile **371 = 371** · docs:validate **35/35** · id-ledger **0 errors
  (G 74 · INV 42 · BR 108 unchanged; the wave's reservation law held)** · check:deps **11
  manifests 0 violations** · **check:observability GREEN at the extended head** (19 alerts /
  11 dashboards / 37 metric literals conformant — the wave adds NO new instruments, the
  exporter completion's own fence) · ROUTE_PERMISSIONS **1,605** (1,597 + 8) ·
  SESSION_ROUTES **42** · PUBLIC_ROUTES **30** · NAV_ITEMS **178** (176 + 2).
- **typecheck**: **8/8 GREEN** (`typecheck-w167.log`) with **the one environmental catch
  disclosed** (the fresh-container class): the first turbo runs failed with a nondeterministic
  `Exec format error (os error 8)` on random tasks — root-caused to **the session's pnpm shim
  missing its shebang** (bash falls back to /bin/sh on ENOEXEC; turbo's direct exec does not)
  — the shim repaired (`#!/bin/sh` + exec), the suite re-run; the api's tsc then hit the
  container's memory ceiling under the shared NODE_OPTIONS heap (exit 137) — re-proven
  standalone at its own heap (the standing reaping law), 8/8 whole.
- **lint: 8/8** (`lint-w167.log`, 58.9s).
- **The standing environmental catch re-hit + repaired** (the W-166 §0a class, disclosed):
  the first battery run failed `zatca-qr-decode.spec` on the missing
  `chromium_headless_shell-1248` binary (the fresh container) — re-provisioned with
  `playwright install chromium-headless-shell`, the battery re-proven whole 1,442/1,442.

## The honest disclosures

1. **The GUC-visibility catch** (the design's own): the withTenantOnTx-on-the-platform-UoW
   shape — the established §3.10 pattern for tenant-scoped registers — LEAKS on a
   NULL-bearing register (both GUCs arm the policy's platform_scope arm); fixed before the
   first commit by the own-tenant-UoW member reads, asserted by the F6 scope law.
2. **The co-residency hardening** (the F4 mirror): the suite's shared register plane makes
   fixed-constant fleet assertions un-honest; the mirrored-formula proof is both stable and
   stronger.
3. **The EXPLAIN truth-correction**: the dataset's budget comment first carried an
   unverified "~55" estimate — the actual review-time EXPLAIN rode **16.46**; the comment
   corrected to the measured number BEFORE the commit (never a fabricated evidence figure).
4. **The combined-run status/support flakes**: both standalone GREEN; the re-run green —
   the standing 2-CPU interference class, kept disclosed with the RED middle attempt's log.

— delivered, never production-approved. تسليم لا قبول. NEXT (W-168, T-16): THE EDGE
SECURITY — the security-header completion, the WAF/DDoS runbooks + configuration guides,
the per-tenant IP whitelisting middleware.
