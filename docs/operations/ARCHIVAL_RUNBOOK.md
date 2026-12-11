# Cold-Archival Runbook — the Policy Register & the Restore-From-Archive Path

> **Status:** STABLE · **Owner:** Platform Operations · **Updated:** 2026-12-11 (PHASE-059 W-167 — T-15)

The cold-storage archival plane (CR-29/PL-17/TB-33; migration 0194's §2
register): `archival_jobs` — the per-entity-class policy register with the
documented restore-from-archive path. **THE ARCHIVAL LAW (INV-042 carried):**
the cold archive is an **ADDITIONAL copy** — the archival never deletes
journal-bearing rows, never touches the live registers, and never replaces
the 058 retention substrate's own classes (the retention job's ANONYMIZE
acts stay the retention job's). This service has **zero delete paths** by
construction; the register records WHAT was copied, WHEN, against WHICH
boundary.

Surfaces: the operator console at `/{locale}/platform/archival`
(`platform.archival`, platform_admin only — the 0060 law) · the API family
under `/api/v1/platform/archival/jobs` · the pg-boss lane
`platform.archival-run` (the export queue's own twin — the engine itself
never modified).

## 1. The policy act (the create)

`POST /api/v1/platform/archival/jobs { tenantId, entityClass, retentionYears }`:

- **entity class** — validated against **the documented export catalog**
  ([DATA_EXPORT_SCHEMA.md](DATA_EXPORT_SCHEMA.md) §2 — the twenty-one
  manifest-v1 classes; an undocumented class refuses typed naming the
  catalog). The catalog is the contract; the cold bundle carries the same
  per-class rows wire as the recovery snapshot and the export bundle.
- **retention years** — an integer ≥ 1 (the 0194 CHECK floor).
- **cutoff date** — **derived at the DB's own clock inside the INSERT**
  (`current_date - make_interval(years => N)`): the row records the exact
  archive boundary the run walks, never a service-clock guess.
- The job lands QUEUED and enqueues on the pg-boss lane; the console's
  cancel act stops a QUEUED row (typed refusal on any other state).

## 2. The run (the cold bundle)

The worker (`runArchivalJob` — the SAME implementation the DB spec drives,
the F-7 law) walks the ladder QUEUED → RUNNING → COMPLETED | FAILED:

1. **The dormant-rows read** — the ONE class's rows with
   `created_at < cutoff_date`, in a REPEATABLE READ point-in-time
   transaction with the tenant GUC transaction-local (the snapshot
   substrate's own shape; a committed write mid-export never straddles
   the bundle). Rows leave PostgreSQL as `to_jsonb(t.*)::text` — the
   wire-safe law, never a JS number.
2. **The bundle** — `erp.archive/1` (the third bundle format over the
   same substrate — [DATA_EXPORT_SCHEMA.md](DATA_EXPORT_SCHEMA.md) §7):
   the class key/table, the row count, the money-axis sums over the
   archived rows, the canonical (tenant-stripped) digest, the retention
   evidence (`retentionYears` + `cutoffDate`), the raw rows verbatim.
3. **The seal** — the files module's sealed write path
   (`writeArtifact`, the folder `cold_archive`, the name
   `<jobNo>.archive.json`) — never a widened upload allow-list. The
   register records the artifact discipline: the bucket URI, the
   SHA-256 of the bundle bytes, the rows-archived count, the
   started/completed stamps.

**No deletion follows the copy.** The live rows stay exactly as they
were — the cold bundle is the dormant evidence copy for
compliance/audit access and disaster reconstruction.

## 3. THE RESTORE-FROM-ARCHIVE PATH (the documented discipline)

### 3.1 The compliance read (the common case)

The archived rows are for **compliance and audit access** (the live rows
remain in the register — the cold bundle is a point-in-time evidence
copy):

1. **Presign** — `POST …/archival/jobs/:tenantId/:jobId/download`
   (COMPLETED rows only) → the sealed artifact's presigned URL.
2. **Verify** — before treating the bytes as evidence, assert the
   SHA-256 of the downloaded bundle against the register row's
   `checksum_sha256` (`sha256sum <file>` — a mismatch is a Sev-2
   incident; the artifact is quarantined, never trusted).
3. **Read** — the bundle is JSON: `classes[0].rows[]` carries the
   to_jsonb row texts in id order; `classSums` the money-axis sums;
   `rowsArchived` the count. `canonicalSha256` re-verifies the
   tenant-stripped content if needed.

### 3.2 The reconstruction case (a tenant rebuild from cold evidence)

When the live rows are gone (an offboarded tenant, a catastrophic loss)
and the cold bundle is the surviving evidence, the reconstruction rides
**the same restore machinery the recovery snapshot owns**
([DATA_EXPORT_SCHEMA.md](DATA_EXPORT_SCHEMA.md) §4 — the restore
discipline, the fresh-target INSERT path, the id translation): the
`erp.archive/1` bundle carries the SAME per-class rows wire, so the
restore path applies verbatim over the single-class scope. The
reconstruction is a **fresh-target** act — it never writes back into a
live tenant's register.

### 3.3 The restore-note act (the recorded evidence)

`POST …/archival/jobs/:tenantId/:jobId/restore-note { note }` — the
operator records the restore evidence **against a byte-verified
artifact only**: the server reads the sealed bundle back through the
files substrate and asserts the SHA-256 **before** the note lands (a
restore claim on unreadable or corrupt bytes refuses typed —
`platform/archival-artifact-checksum` — never a fabricated green).
The note stamps `restore_note` with the timestamp + the operator's note
+ the verified digest; **every act is audited** on the platform ledger
(`platform.archival.restore_recorded` — the full history; the column
carries the latest).

## 4. Operating notes

- **The retention substrate stays the retention substrate's**: the 058
  ANONYMIZE policies (the closed `partner_contact`/`employee` classes)
  keep running their own acts — the cold archive never substitutes for
  them, and the journal-bearing rows are never deleted by either.
- **Re-running a class**: a second policy row for the same class/years
  lands a fresh `ARC-YYYY-NNNNNN` job with a fresh cutoff — the register
  allows it (the artifact discipline keeps every run distinguishable).
- **The daily cadence is NOT scheduled**: the archival is an
  **operator-driven** policy act (a compliance program's own calendar),
  never an autonomous sweep — the phase's fence (no unplanned data
  movement).
- **The artifact retention**: cold artifacts ride the files bucket's own
  lifecycle (the sealed-prefix discipline); the register row is the
  index — never delete the register row (grants S/I/U only, no DELETE —
  the job row is the record).
