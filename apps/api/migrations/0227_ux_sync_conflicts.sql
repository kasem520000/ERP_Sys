-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0227 · THE UX SYNC CONFLICT RESOLUTIONS (CR-32 — TB-34:
-- the user-facing conflict surfaces for offline users; the master
-- plan's D-14 shape): sync_conflict_resolutions — the resolution
-- register over the EXISTING sync conflict records (the inbox_commands
-- rejections + the health-service conflictsByType reads — ZERO change
-- to the sync engine itself, the audit §21 "do not touch" surface: the
-- resolutions are a NEW user-facing plane over the existing records,
-- never a rewrite of the conflict machinery).
--
--   §1 sync_conflict_resolutions: the per-resolution register — the
--     device + the inbox command link (the conflict's own evidence),
--     the entity axis, the conflict kind, the resolution act
--     (KEEP_SERVER / KEEP_CLIENT / MANUAL_MERGE) + the note, the
--     resolved_by/resolved_at stamps. EVERY resolution writes its audit
--     event (the W-216 timeline renders them; the sync-fleet harness
--     extension at the W-223 wave proves the surface per OA-02).
--
--   THE D-01 DISCLOSURE: the chain 226 → 227 · ENTITY_CATALOG 483 →
--   484 (ONE table this slot — the LAST of the twelve) · the
--   permissions drift 459 unchanged · ROUTE_PERMISSIONS 1,719
--   unchanged.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. sync_conflict_resolutions (D-14 — the user-facing resolutions).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sync_conflict_resolutions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "resolved_by" uuid NOT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "device_id" uuid,
  "inbox_command_id" uuid,
  "entity_type" text NOT NULL,
  "entity_ref" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "conflict_kind" text NOT NULL,
  "resolution" text NOT NULL,
  "resolution_note" text,
  "resolved_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_sync_conflict_resolutions PRIMARY KEY ("id"),
  CONSTRAINT uq_sync_conflict_resolutions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_sync_conflict_resolutions_entity_shape
    CHECK (length("entity_type") BETWEEN 2 AND 60),
  CONSTRAINT ck_sync_conflict_resolutions_ref_shape
    CHECK (jsonb_typeof("entity_ref") = 'object'),
  CONSTRAINT ck_sync_conflict_resolutions_kind_values
    CHECK ("conflict_kind" IN ('REJECTION', 'VERSION', 'TOMBSTONE', 'SCHEMA')),
  CONSTRAINT ck_sync_conflict_resolutions_resolution_values
    CHECK ("resolution" IN ('KEEP_SERVER', 'KEEP_CLIENT', 'MANUAL_MERGE')),
  CONSTRAINT ck_sync_conflict_resolutions_note_shape
    CHECK ("resolution_note" IS NULL OR length("resolution_note") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- The conflict console's scan: the tenant's resolutions newest-first
-- (the EXPLAIN budget row P9 — the OA-06 budget at the migration
-- spec).
CREATE INDEX IF NOT EXISTS ix_sync_conflict_resolutions_tenant_created
  ON "sync_conflict_resolutions" ("tenant_id", "created_at");
--> statement-breakpoint
-- The device drill: a device's resolution history.
CREATE INDEX IF NOT EXISTS ix_sync_conflict_resolutions_tenant_device
  ON "sync_conflict_resolutions" ("tenant_id", "device_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. RLS — the A1–A10 family (the 0200 §2 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "sync_conflict_resolutions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sync_conflict_resolutions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sync_conflict_resolutions"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sync_conflict_resolutions'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS purge_path_delete ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS purge_path_update ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY purge_path_delete ON public.%I FOR DELETE TO erp_migrate '
        || 'USING (tenant_id = erp.current_tenant_id())', t);
    EXECUTE format(
      'CREATE POLICY purge_path_update ON public.%I FOR UPDATE TO erp_migrate '
        || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)', t);
  END LOOP;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. Grants — the standing house discipline: S/I/U to erp_app (a
--    resolution is a recorded act — the register is the audit evidence;
--    no app-role DELETE — the resolution history is retained); read to
--    erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "sync_conflict_resolutions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "sync_conflict_resolutions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "sync_conflict_resolutions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "sync_conflict_resolutions" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "sync_conflict_resolutions" IS 'PHASE-062 (W-209, T-01, D-14): the user-facing sync-conflict resolutions — the conflict list + the resolution acts (keep-server/keep-client/manual-merge) with the audit event per resolution; over the EXISTING sync conflict records, never a rewrite of the engine (TB-34) / حل تعارضات المزامنة: القائمة والإجراءات مع سجل تدقيق لكل حل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 227)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
