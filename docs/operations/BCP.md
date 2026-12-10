# Business Continuity Plan (BCP) — خطة استمرارية الأعمال

> **Status:** STABLE · **Owner:** Platform Operations · **Updated:** 2026-12-10
> **Scope:** the ERP platform's business continuity plan — the umbrella over the technical
> recovery plans, the scheduled verification drills that keep the plan *proven*, and the
> activation ladder. This plan closes the 2026-11 gap register's **G-14** («لا Business
> Continuity Plan موثَّق» — no documented BCP) on the delivered machinery, never on
> adjectives: every verification claim in this document names its evidence surface.

**The plan family (who owns what):**

| Document | Owns | Tier |
|---|---|---|
| This plan (BCP) | The continuity umbrella: objectives, organization, activation, verification cadence, review | Business + technical |
| [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) | The scenario-driven technical recovery (S1–S6), communications templates, readiness inventory | Technical |
| [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) | The backup jobs, the restore procedures, the quarterly cold drills, the drill log | Technical (execution) |
| [../security/INCIDENT_RESPONSE.md](../security/INCIDENT_RESPONSE.md) | Incident command, severity ladder, the incident record | Process |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Rollback (S6's recovery path), release pre-flight | Process |
| [MONITORING.md](MONITORING.md) | The detection plane (alerts that wake this plan) | Technical |

## 1. Continuity objectives

The platform's commitments (NFR-007, unchanged): **RPO ≤ 15 min / RTO ≤ 4 h** platform-wide,
with per-scenario targets in
[DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §1 (region loss ≤ 8 h RTO; logical corruption
≤ 1 h to read-only). **A continuity objective is only as real as its last proven
recovery** — directive §16: *backups do not exist until they have been restored*. This
plan therefore binds every objective to a **standing verification cadence** (§3), not to
a configuration claim.

## 2. Continuity organization

| Role | Held by | Responsibility during a continuity event |
|---|---|---|
| Incident commander (IC) | On-call lead | Declares the event, owns the §5 activation ladder, decides read-only mode, runs [../security/INCIDENT_RESPONSE.md](../security/INCIDENT_RESPONSE.md) |
| Recovery lead | On-call engineer | Executes the scenario's recovery path from [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §1 + [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §5–§7, records timings |
| Communications | Product owner | Tenant notices + status page per [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §3 (AR+EN templates pre-drafted) |
| Scribe | Any responder | The ops-channel timeline — the post-incident review's required input (§7) |

## 3. The verification cadence (what keeps this plan honest)

Three automated verification tiers run on this platform — **each one recorded, never
assumed**:

1. **The per-tenant auto-DR verification drills** (PHASE-059 W-156 — weekly): the
   `platform.auto-drill-sweep` job (Sundays 03:10 UTC) launches, for every ACTIVE tenant
   with a completed snapshot, a **recorded restore drill against that tenant's latest
   backup** — a fresh disposable SANDBOX target is provisioned, the artifact is restored
   through the id-translation machinery, the target is re-exported, and the reconciliation
   runs: per-class row counts, the money-axis sums, and the **canonical digest**
   (byte equality over the tenant-stripped rows). One drill per tenant per 7-day window
   (a redelivery never drills twice). The evidence is the drill's own row on
   `tenant_backup_jobs` — the end-to-end timings, the drift record, the source artifact
   anchor — readable in the platform backup console (`platform.backups`).
2. **The nightly restore-and-invariant-smoke** — [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md)
   §3 (the instance-level plane: the pg_dump artifact restored + the invariant smoke).
3. **The quarterly cold drill + the cross-region rehearsal** —
   [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §4/§7 (a second engineer, cold,
   timed; the append-only §8 log is the record).

**The drift tripwire (the S4 anti-tamper class).** The auto-DR drill's canonical digest
is computed over the *tenant-stripped content* of every restored row — a tampered
artifact (the ransomware/backup-bucket-corruption scenario) restores *faithfully to its
own tampered bytes*, and the digest still refuses to match the sealed bundle's recorded
anchor: **content fidelity, not just count parity, is the proof.** A drift verdict or a
failed drill is a **notification-center alert** under the `platform` category
(critical on drift / warning on a failed run), bilingual, with the recorded evidence in
the body — the tenant's admins see their restore-readiness state; the platform operator
sees the same row in the backup register.

**What the auto-DR drills do NOT cover (the honest boundary):** they verify the
*application-level per-tenant restore path* (the snapshot bundle plane). The
*instance-level* recovery (pg_dump/PITR, region loss) is verified by tiers 2 and 3 —
the two-tier honesty recorded in
[DATA_EXPORT_SCHEMA.md](DATA_EXPORT_SCHEMA.md) and [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md).

## 4. Activation criteria (when this plan is invoked)

Any of the following activates this plan — the IC declares the event and opens the
incident record (severity per [../security/INCIDENT_RESPONSE.md](../security/INCIDENT_RESPONSE.md)):

1. A scenario S1–S6 from [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §1 materializes
   (region loss, instance loss, logical corruption, ransomware, bad migration,
   multi-service outage).
2. **An auto-DR verification drill reports drift or repeated failure for a tenant** —
   the restore-readiness claim is broken until a drill passes; two consecutive failed
   windows for the same tenant escalate the page (RISK-018's detection arm).
3. The nightly restore-smoke or the quarterly drill fails twice consecutively
   ([BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §9).

During activation: the recovery lead works the scenario's path; the IC may switch tenants
to read-only ([DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §2 — the platform flag, an
audited act); communications go out per §3's templates within 15 minutes of a Sev-1
declaration.

## 5. Review cadence

- **Quarterly** (with the cold drill): this plan + [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md)
  §7's readiness inventory reviewed by the ops lead; the auto-DR drill outcomes for the
  quarter summarized into the drill log row ([BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §8).
- **Per phase gate:** the drift/alerting machinery is re-proven by the DB-spec suite
  (`apps/api/src/__db__/platform-ops/auto-drill-sweep.db.spec.ts` — the S4 tamper arm,
  the failure arm, the quiet-success arm, the window dedupe).
- **Post-incident:** within 5 business days of any S1–S5 closure
  ([DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §6) — recurring causes become actions
  here, "be more careful" does not.

**Evidence envelope at delivery (PHASE-059 W-156, 2026-12-10):** the sweep's DB spec
ran green at the wave's head — the scheduled drill passed (28 rows restored, restore
45 ms / verify 43 ms, drift 0, quiet success), the S4 tamper arm caught the corrupted
artifact on the digest arm (row delta 0, digest mismatch — critical alert recorded under
`platform`), the missing-artifact arm recorded the warning alert, and the window dedupe
+ the manual-drill parity arms held. The log: `audit-evidence/phase059-w156/`.

## 6. Runbook linkage (the operator's one table)

| Situation | The runbook | The act |
|---|---|---|
| Auto-DR drill reported drift (critical `platform` notification) | [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §10 | Read the drill row (the digest pair is the evidence); treat the newest *passing* snapshot as the RPO boundary; re-run the drill after remediation |
| Auto-DR drill failed to complete (warning) | [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §10 | The artifact/substrate is the suspect — §9's escalation ladder |
| Tenant-level restore needed | [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §5–§7 + the platform backup console (`platform.backups`) | The recorded-drill machinery is the same path an operator drives live |
| Instance/region recovery | [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §1 + [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §5–§7 | Timed; the §8 log is the record |
| Tenant communications | [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) §3 | AR+EN templates; status page within 15 min |
