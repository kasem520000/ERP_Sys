-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0221 · THE UX LISTS (CR-32 — the list-operations foundation;
-- the master plan's D-05/D-06 shapes): the report_views EXTENSION (the
-- honest re-bind — FD-03's saved_views IS the delivered PHASE-057 W-127
-- report_views substrate whose surface_key already carries the dotted
-- LIST keys; the column-chooser/sort/default-view columns extend it
-- additively, never a parallel table) · document_drafts (FD-09/PP-34 —
-- the autosave drafts' server-side persistence) · bulk_operations
-- (FD-01 — THE L1-21 batch-operations home since v3.1/CR-46; FD-10 the
-- reversal-only undo; PP-32 the live progress).
--
--   §1 report_views EXTENSION: + columns jsonb (the column-chooser
--     state — hidden/order per list) · sort jsonb (the multi-column
--     order) · is_default boolean (default false — the applied-on-entry
--     flag). The existing filters/shared semantics are UNTOUCHED (the
--     W-127 panel's own law).
--   §2 document_drafts: the per-user draft register — draft_key per
--     (tenant, user, surface, entity), the payload jsonb (the surface's
--     own draft shape), the entity link (nullable — a new draft vs an
--     edit draft). Drafts NEVER post (the D-06 law: the draft plane is
--     the surface family's existing draft/seam substrate, persisted).
--   §3 bulk_operations: the per-tenant batch-job register — the
--     operation key from the per-surface registry, the target ids, the
--     status ladder with the completed_with_errors honest state, the
--     progress counters (the live-progress plane the panel polls — and
--     the realtime channel pushes at W-220), the per-row results, the
--     undo_of chain (the reversal-only undo composes the house
--     pattern — never mutating posted rows).
--
--   THE D-01 DISCLOSURE: the chain 220 → 221 · ENTITY_CATALOG 474 →
--   476 (TWO new tables + ONE extension this slot) · the permissions
--   drift 459 unchanged · ROUTE_PERMISSIONS 1,719 unchanged.
--
--   The per-row permission re-check (the intersection law) is the
--   SERVICE floor at the W-212 wave — the register stores the accepted
--   job only; the DB never trusts the client's menu.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. report_views EXTENSION (D-06 — the column-chooser/sort/default
--    columns; the W-127 surface's own table, additively extended).
--> statement-breakpoint
ALTER TABLE "report_views" ADD COLUMN IF NOT EXISTS "columns" jsonb;
--> statement-breakpoint
ALTER TABLE "report_views" ADD COLUMN IF NOT EXISTS "sort" jsonb;
--> statement-breakpoint
ALTER TABLE "report_views" ADD COLUMN IF NOT EXISTS "is_default" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "report_views" DROP CONSTRAINT IF EXISTS ck_report_views_columns_shape;
--> statement-breakpoint
ALTER TABLE "report_views" ADD CONSTRAINT ck_report_views_columns_shape
  CHECK ("columns" IS NULL OR jsonb_typeof("columns") = 'object');
--> statement-breakpoint
ALTER TABLE "report_views" DROP CONSTRAINT IF EXISTS ck_report_views_sort_shape;
--> statement-breakpoint
ALTER TABLE "report_views" ADD CONSTRAINT ck_report_views_sort_shape
  CHECK ("sort" IS NULL OR jsonb_typeof("sort") = 'array');

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. document_drafts (D-06 — the autosave drafts' server-side plane).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "document_drafts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "surface_key" text NOT NULL,
  "entity_id" uuid,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "saved_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_document_drafts PRIMARY KEY ("id"),
  CONSTRAINT uq_document_drafts_id_tenant UNIQUE ("id", "tenant_id"),
  -- NULLS NOT DISTINCT (the 0201 campaign_members precedent): exactly-one
  -- draft per (tenant, user, surface, entity) INCLUDING the NULL-entity
  -- new-draft case — the autosave upsert's own floor.
  CONSTRAINT uq_document_drafts_key UNIQUE NULLS NOT DISTINCT
    ("tenant_id", "user_id", "surface_key", "entity_id"),
  CONSTRAINT ck_document_drafts_surface_shape
    CHECK ("surface_key" ~ '^[a-z][a-z0-9_.]{1,63}$'),
  CONSTRAINT ck_document_drafts_payload_shape
    CHECK (jsonb_typeof("payload") = 'object')
);

--> statement-breakpoint
-- The autosave seam's hot path: the caller's draft for a surface in ONE
-- probe (the EXPLAIN budget row P2 — the OA-06 budget at the migration
-- spec).
CREATE INDEX IF NOT EXISTS ix_document_drafts_tenant_user_surface
  ON "document_drafts" ("tenant_id", "user_id", "surface_key");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. bulk_operations (D-05 — the L1-21 batch-operations job register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "bulk_operations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid NOT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "op" text NOT NULL,
  "surface_key" text NOT NULL,
  "target_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" text NOT NULL DEFAULT 'pending',
  "progress_done" integer NOT NULL DEFAULT 0,
  "progress_total" integer NOT NULL DEFAULT 0,
  "results" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "undo_of" uuid REFERENCES "bulk_operations" ("id") ON DELETE SET NULL,
  "error" text,
  "started_at" timestamptz,
  "finished_at" timestamptz,
  CONSTRAINT pk_bulk_operations PRIMARY KEY ("id"),
  CONSTRAINT uq_bulk_operations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_bulk_operations_status_values
    CHECK ("status" IN ('pending', 'running', 'completed', 'completed_with_errors', 'cancelled')),
  CONSTRAINT ck_bulk_operations_op_shape
    CHECK (length("op") BETWEEN 2 AND 80),
  CONSTRAINT ck_bulk_operations_surface_shape
    CHECK ("surface_key" ~ '^[a-z][a-z0-9_.]{1,63}$'),
  CONSTRAINT ck_bulk_operations_targets_shape
    CHECK (jsonb_typeof("target_ids") = 'array'),
  CONSTRAINT ck_bulk_operations_params_shape
    CHECK (jsonb_typeof("params") = 'object'),
  CONSTRAINT ck_bulk_operations_results_shape
    CHECK (jsonb_typeof("results") = 'array'),
  CONSTRAINT ck_bulk_operations_progress_floor
    CHECK ("progress_done" >= 0 AND "progress_total" >= 0
       AND "progress_done" <= "progress_total"),
  CONSTRAINT ck_bulk_operations_finished_shape
    CHECK ("finished_at" IS NULL OR "status" IN ('completed', 'completed_with_errors', 'cancelled')),
  CONSTRAINT ck_bulk_operations_running_shape
    CHECK ("status" <> 'running' OR "started_at" IS NOT NULL)
);

--> statement-breakpoint
-- The caller's job history + the live-progress poll (the EXPLAIN budget
-- row P3): the tenant's operations newest-first in ONE ordered scan.
CREATE INDEX IF NOT EXISTS ix_bulk_operations_tenant_status_created
  ON "bulk_operations" ("tenant_id", "status", "created_at");
--> statement-breakpoint
-- The undo chain probe: the source job's undo rows.
CREATE INDEX IF NOT EXISTS ix_bulk_operations_tenant_undo_of
  ON "bulk_operations" ("tenant_id", "undo_of");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family (the 0200 §2 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "document_drafts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "document_drafts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"document_drafts"');
--> statement-breakpoint
ALTER TABLE "bulk_operations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "bulk_operations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"bulk_operations"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'document_drafts',
    'bulk_operations'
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
-- 5. Grants — the standing house discipline: the drafts register is the
--    user's own management plane (S/I/U/D — a discarded draft deletes);
--    the job register carries NO app-role DELETE (the job history is
--    the audit evidence of every batch act — the report_runs precedent:
--    S/I/U only; the cancel is an UPDATE stamp); read to
--    erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "document_drafts", "bulk_operations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "document_drafts" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "bulk_operations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "document_drafts", "bulk_operations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "document_drafts", "bulk_operations" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "document_drafts" IS 'PHASE-062 (W-209, T-01, D-06): the autosave drafts'' server-side register — local-first (localStorage) then persisted per (user, surface, entity); drafts NEVER post (FD-09/PP-34) / مسودة المستندات المحفوظة تلقائياً: محلية أولاً ثم محفوظة لكل مستخدم وواجهة — لا تُرحّل أبداً';
--> statement-breakpoint
COMMENT ON TABLE "bulk_operations" IS 'PHASE-062 (W-209, T-01, D-05): the batch-operations job register — the L1-21 home: the per-row permission re-check at the service floor, the pg-boss execution, the live progress, the reversal-only undo chain (FD-01/FD-10/PP-32) / سجل العمليات الجماعية: فحص الصلاحية لكل صف والتقدم الحي والتراجع بالعكس فقط';
--> statement-breakpoint
COMMENT ON COLUMN "bulk_operations"."undo_of" IS 'PHASE-062 (D-05): the undo chain — an undo job references its source; the undo composes the house REVERSAL-ONLY pattern, never mutating posted rows';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 221)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
