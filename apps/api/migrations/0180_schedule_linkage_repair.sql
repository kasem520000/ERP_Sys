-- PHASE-057 (W-120 — T-05, dated 2026-12-07) ·
-- migration 0180 · THE report_runs SCHEDULE-LINKAGE REPAIR (the in-flight
-- addition law: a constraint a spec surfaces lands as its OWN dated slot,
-- never an edit to a shipped slot — the journal's append-only law).
--
--   THE CATCH (self-caught RED by the schedule-delivery DB spec, fixed in
--   the SAME increment, disclosed at the claim site): 0177's composite FK
--   fk_report_runs_schedule carried ON DELETE SET NULL over the PAIR
--   (schedule_id, tenant_id) — PostgreSQL's SET NULL action nulls EVERY
--   referencing column of the composite, and tenant_id is NOT NULL: the
--   action can NEVER fire; deleting a schedule with linked runs raised
--   23502 (not-null violation) instead of unlinking. THE REPAIR: the
--   named-column form (PostgreSQL 15+, the platform floor — PG 16): ON
--   DELETE SET NULL ("schedule_id") — the linkage unlinks, the run ledger
--   row SURVIVES its schedule's deletion (the append-mostly discipline:
--   the runs ledger keeps every honest record; the orphaned run keeps its
--   frozen params + result + delivery evidence, only the linkage clears).
--
--   THE D-02 DISCLOSURE: the chain 179 → 180 · ENTITY_CATALOG 420
--   unchanged (a constraint repair, no tables) · the permissions drift
--   416 unchanged · ROUTE_PERMISSIONS 1,450 at this wave's own landing
--   (the routes note rides the wave's route-permissions change).
--
--   Reporting surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   057 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- The repair: drop the defective action, re-add with the named-column
-- SET NULL (only the nullable member of the pair unlinks).
ALTER TABLE "report_runs" DROP CONSTRAINT "fk_report_runs_schedule";

--> statement-breakpoint
ALTER TABLE "report_runs"
  ADD CONSTRAINT fk_report_runs_schedule
  FOREIGN KEY ("schedule_id", "tenant_id")
  REFERENCES "report_schedules" ("id", "tenant_id")
  ON DELETE SET NULL ("schedule_id");

--> statement-breakpoint
COMMENT ON CONSTRAINT fk_report_runs_schedule ON "report_runs" IS 'PHASE-057 (W-120, 0180): the scheduled run''s linkage — ON DELETE SET NULL names ONLY schedule_id (the 0177 pair-form could never fire: tenant_id is NOT NULL); a deleted schedule unlinks its runs, the honest run rows survive with their frozen evidence';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 180)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
