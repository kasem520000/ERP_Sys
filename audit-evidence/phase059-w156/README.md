# PHASE-059 W-156 (T-04) — THE AUTO-DR DRILLS + BCP — the evidence envelope

The scheduled auto-DR verification drills + the drift alerting + the BCP document + the
runbook linkage — **PL-16 closes on the recorded machinery (the sweep + the drift
tripwire), G-14 on the documented BCP — never on a configuration claim.** Every log
same-session at the wave's head (this session's clone: `/home/z/erp_fresh`).

## The delivered increments

- **MIGRATION 0196 (`0196_platform_notification_category.sql`)** — the ADDITIVE
  notifications category widening: `platform` joins the CHECK domains of
  `notifications.category` + `notification_prefs.category` (the union 24 → 25, the
  0143/0155/0177/0191 additive precedent verbatim). The chain 195 → 196; the catalog
  unchanged (a widening, not a table); the permissions drift 441 unchanged; the
  ROUTE_PERMISSIONS 1,572 unchanged (no new console routes — the drill rows are the SAME
  register the existing `platform.backups` family reads).
- **THE SCHEDULED SWEEP (`application/backup-service.ts` + `infrastructure/auto-drill.job.ts`)** —
  `launchAutoDrill` + `runAutoDrillSweep`: every ACTIVE tenant with a latest COMPLETED
  snapshot gets ONE system-provenance verification drill per 7-day window (created_by
  NULL; `phase_timings.auto = true` — the row is its own alerting eligibility + the
  window dedupe key), provisioned + stashed + enqueued onto the SAME `platform.backup-run`
  worker queue the console's drills ride (the F-7 law: one run path, never two — the
  sweep decides, the queue executes), audited on the platform ledger
  (`platform.backup.auto_drill_launched`). The sweep's own laws: the isolation law (one
  tenant's launch failure never kills the batch), the per-tenant UoW (ADR-0005), the
  degraded-boot registration (Sundays 03:10 UTC, `platform.auto-drill-sweep`).
- **THE DRIFT ALERTING (D-04 + D-23)** — the drill's own outcome feeding the
  notification center under the `platform` category (migration 0196's FIRST writer, the
  same-increment law): a **drift verdict is CRITICAL** (the recorded delta + the digest
  pair in the bilingual body — the S4 anti-tamper tripwire: a tampered artifact restores
  faithfully to its own tampered bytes and the canonical digest still refuses the sealed
  anchor); a **failed run is WARNING** (continuity readiness unproven); a **passing
  scheduled drill is QUIET** (the row is the evidence); the **manual console drill NEVER
  alerts** (the operator reads it live). The dedupe key rides the drill's own jobNo.
- **THE BCP DOCUMENT (`docs/operations/BCP.md` — NEW)** — the Business Continuity Plan
  (G-14's closure): the objectives (RPO ≤ 15 min / RTO ≤ 4 h bound to the verification
  cadence, never to a claim), the continuity organization, the three-tier verification
  cadence, the activation criteria (the drift alert IS one), the review cadence, and the
  runbook linkage table.
- **THE RUNBOOK LINKAGE** — `BACKUP_RESTORE_RUNBOOK.md`: the new §10 (the per-tenant
  auto-DR drills — the sweep, the drill, the alerts, the honest boundary, the spec) + §2's
  third verification tier + §9's drift/failure alert escalation rows + the BCP link.
  `DISASTER_RECOVERY.md`: the BCP link + §5's standing verification tier note.
- **THE DB-SPEC DRILL (`__db__/platform-ops/auto-drill-sweep.db.spec.ts`)** — FIVE arms:
  the scheduled sweep end-to-end (A1 — the system-provenance row, the platform audit
  actor NULL, the SAME worker path, 28 rows restored, restore 45 ms / verify 43 ms,
  drift 0, QUIET success) · the window dedupe (A2) · THE S4 TAMPER ARM (A3 — one field
  surgically rewritten in the sealed artifact bytes, the envelope digest left stale: the
  row counts AND the per-class content both reconcile, the canonical digest refuses the
  anchor — the DIGEST arm catches what counts cannot; the drill FAILED with the drift
  pair recorded + the CRITICAL `platform` alert with the recorded evidence in the body) ·
  the missing-artifact failure arm + the no-backup eligibility floor (A4) · the
  manual-parity arm (A5 — the operator-launched drill never alerts).

## The honest catches (self-caught, fixed/disclosed in the same increment)

1. **THE EXIT-CODE ARTIFACT (the runner's GREEN line was NOT evidence):** in THIS
   environment `pnpm test:db` exits 0 even on test failures (proven with a deliberate
   failing probe, deleted after) — the isolate runner's exit-code branch printed
   `isolate-soak GREEN` for a FAILED run. The evidence gate is the parsed
   `Tests N passed` line in each log, never the exit code; the verdict table below and
   the progress-log correction are stated here plainly (the raw logs stand unedited —
   the soak's own log carries `Tests 1 failed (1)`).
2. **THE SOAK ENVIRONMENT CATCH (two runs, both recorded):** the soak isolate failed the
   transient queue-depth budget in THIS sandbox — sampled max 8 (run 1) / 10 (run 2) vs
   the +4-over-baseline headroom — while every RUNAWAY signal stayed green (last-depth 0
   on both; dead-letter delta 0; heap flat at ~287 MB; 5xx=0; the single spike fully
   drained within one 15 s sample). This is the spec's own +4 note's class, one step
   past: THIS machine's CPU cannot keep the paced traffic within the widened headroom.
   The wave's surfaces are not involved (no queue the soak drives is touched; the
   migration widens a CHECK only). The standing obligation's faster-hardware pass
   (W-155: sampled max=4) stays the evidence; the hosted-tier soak re-run remains the
   recorded follow-up obligation (D-20's honesty rule — nothing claimed beyond what ran).
3. **THE NOT-NULL PREFS CATCH:** the first A1 probe inserted the `notification_prefs`
   row with `user_id NULL` — the column is NOT NULL; fixed with the fixture actor's id.
4. **THE UNTYPED-BOOLEAN CATCH:** `to_jsonb($3)` with the JS boolean bind refused at the
   PG seam ("could not determine polymorphic type because input has type unknown") —
   fixed with the explicit `::boolean` cast (the W-146 date-plus-param catch's own class:
   PostgreSQL cannot infer an untyped parameter against a polymorphic).
5. **THE TURBO-OOM DISCLOSURE:** the PARALLEL monorepo build (turbo `--force`) OOMs in
   this sandbox (exit 137 on `@erp/api`) — typecheck + lint were re-run SERIALIZED
   (`--concurrency=1`, heap 6 GB): 8/8 both. The direct per-package `tsc --noEmit` was
   green independently.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| The wave's own suite (auto-drill-sweep.db.spec — PL-16's evidence) | **5/5 GREEN** — the scheduled drill PASSED (28 rows restored, restore 45 ms / verify 43 ms / wall 99 ms, drift 0, quiet); the S4 tamper arm FAILED the drill exactly as designed (the digest arm) with the CRITICAL alert recorded; the missing-artifact arm recorded the WARNING; the window dedupe + the manual parity held | `regression-w156.log` (the standalone dev runs in the session transcript) |
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first) | **18/19 GREEN (123 tests)** — fcm 8 · email 5 · cmms-sweep 4 · quality-sweep 4 · trade-sweep 6 · workflow-sweep 9 · guarantees-sweep 5 · tax-sweep 4 · webhook-sweep 11 · store-import 12 · carrier-poll 8 · bank-feed-fetch 5 · schedule-delivery-sweep 6 · alert-eval-sweep 6 · kpi-snapshot-sweep 4 · retention-sweep 7 · ldap-sync 13 · fraud-eval-sweep 6; **the soak: 1 FAILED in this environment** (catch #2 — the transient queue-depth budget; two runs recorded, all runaway signals green) | `isolates-progress-w156.log` + the 19 isolate logs + `isolate-soak-rerun.log` |
| The COMBINED regression: the platform-ops folder (×4) + the isolation twins + migrations.db.spec + identity-flows + jobs.db.spec | **9 files / 2,583 tests GREEN** (W-155's 8/2,578 + the wave's own spec) | `regression-w156.log` |
| The drift CLI | **441 = 441** | (run inline) |
| docs:validate | **35/35** | (run inline) |
| api unit battery | **1,347/1,347** (107 files) | `battery-w156.log` |
| typecheck (the FULL monorepo, serialized — catch #5) | **8/8** | `typecheck-w156.log` |
| lint (the FULL monorepo, serialized) | **8/8** | `lint-w156.log` |
| ROUTE_PERMISSIONS / SESSION_ROUTES / PUBLIC_ROUTES | **1,572 / 41 / 22 — all unchanged** (no new routes this wave) | (counted inline) |
