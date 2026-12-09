-- PHASE-059 (W-153 — T-01, dated 2026-12-09) ·
-- migration 0192 · THE PER-TENANT BACKUP/EXPORT TABLES (CR-29 — the
-- Platform Operations & Trust foundation's first slot; the master plan's
-- D-02/D-03 shapes): the per-tenant backup jobs register (H-19's own
-- substrate — the snapshot export register: full or entity-scoped, the
-- recorded drill rows with the end-to-end timings, the artifact anchors on
-- the files substrate, the checksum discipline) and the full-data export
-- jobs register (TB-32's own substrate — the portability bundle register:
-- JSON + CSV per entity, the versioned schema manifest, the
-- fresh-tenant reconstruction evidence).
--
--   §1 tenant_backup_jobs: the per-tenant snapshot job register — the kind
--     discriminator (FULL | ENTITY_SCOPED — the scope's entity-class list
--     rides scope_classes), the status ladder QUEUED → RUNNING →
--     COMPLETED | FAILED | CANCELLED with the shape floors (COMPLETED ⇔
--     completed_at + artifact_uri + checksum; FAILED ⇔ error), the
--     artifact discipline (the files substrate's bucket URI + the
--     SHA-256 checksum — byte-verifiable, never a claim), the
--     RECORDED-TIMINGS law (duration_ms + the per-phase timings jsonb —
--     export/restore/verify — H-19's acceptance is the recorded drill,
--     never a configuration claim), and the drill axis (is_drill — the
--     scheduled restore drills and the auto-DR verification runs mark
--     their rows; the DRIFT record the auto-drill compares rides
--     drift_row_count/drift_checksum on the drill's own row).
--   §2 tenant_export_jobs: the portability bundle register — the format
--     (JSON | CSV | BOTH), the bundle's schema manifest version (the
--     documented entity list + per-entity field maps live in
--     docs/operations/DATA_EXPORT_SCHEMA.md; the row pins the version the
--     bundle carries), the entity counts evidence (entity_counts jsonb —
--     the reconstruction drill reconciles against it), the artifact
--     discipline (bucket URI + checksum), the status ladder with the
--     same shape floors.
--
--   THE D-01 DISCLOSURE: the chain 191 → 192 · ENTITY_CATALOG 437 → 439
--   (TWO tables this slot; the four slots' +10 together: 437 → 447) ·
--   the permissions drift 431 unchanged (the TEN platform.* keys land in
--   0195) · ROUTE_PERMISSIONS 1,562 unchanged (keys-seed-first — the
--   routes land with the service waves).
--
--   The posting engine, the RLS model, and the pg-boss engine are NOT
--   touched (the phase doc §2's out-of-scope fence — the registers are
--   ADDITIVE surfaces; the backup/export jobs ride pg-boss as the queue
--   of record).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The per-tenant backup jobs (H-19 — the snapshot register with the
--    recorded drill timings).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenant_backup_jobs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "job_no" text NOT NULL,
  "kind" text NOT NULL DEFAULT 'FULL',
  "scope_classes" text[] NOT NULL DEFAULT '{}',
  "status" text NOT NULL DEFAULT 'QUEUED',
  "is_drill" boolean NOT NULL DEFAULT false,
  "artifact_uri" text,
  "artifact_bytes" bigint,
  "checksum_sha256" char(64),
  "row_count" integer,
  "duration_ms" integer,
  "phase_timings" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "drift_row_count" integer,
  "drift_checksum" char(64),
  "started_at" timestamptz,
  "completed_at" timestamptz,
  "error" text,
  CONSTRAINT pk_tenant_backup_jobs PRIMARY KEY ("id"),
  CONSTRAINT uq_tenant_backup_jobs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tenant_backup_jobs_tenant_no UNIQUE ("tenant_id", "job_no"),
  CONSTRAINT ck_tenant_backup_jobs_no_shape
    CHECK ("job_no" ~ '^BK-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_tenant_backup_jobs_kind_values
    CHECK ("kind" IN ('FULL', 'ENTITY_SCOPED')),
  CONSTRAINT ck_tenant_backup_jobs_status_values
    CHECK ("status" IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  CONSTRAINT ck_tenant_backup_jobs_scope_law
    CHECK (
      ("kind" = 'FULL' AND array_length("scope_classes", 1) IS NULL)
      OR ("kind" = 'ENTITY_SCOPED' AND array_length("scope_classes", 1) >= 1)
    ),
  CONSTRAINT ck_tenant_backup_jobs_completed_shape
    CHECK (
      ("status" <> 'COMPLETED')
      OR (
        "completed_at" IS NOT NULL
        AND "artifact_uri" IS NOT NULL
        AND "checksum_sha256" IS NOT NULL
        AND "duration_ms" IS NOT NULL
      )
    ),
  CONSTRAINT ck_tenant_backup_jobs_failed_shape
    CHECK ("status" <> 'FAILED' OR ("error" IS NOT NULL AND "completed_at" IS NOT NULL)),
  CONSTRAINT ck_tenant_backup_jobs_running_shape
    CHECK ("status" <> 'RUNNING' OR "started_at" IS NOT NULL),
  CONSTRAINT ck_tenant_backup_jobs_timings_shape
    CHECK (jsonb_typeof("phase_timings") = 'object'),
  CONSTRAINT ck_tenant_backup_jobs_bytes_floor
    CHECK ("artifact_bytes" IS NULL OR "artifact_bytes" >= 0),
  CONSTRAINT ck_tenant_backup_jobs_rowcount_floor
    CHECK ("row_count" IS NULL OR "row_count" >= 0),
  CONSTRAINT ck_tenant_backup_jobs_duration_floor
    CHECK ("duration_ms" IS NULL OR "duration_ms" >= 0),
  CONSTRAINT ck_tenant_backup_jobs_drift_pair
    CHECK (
      ("drift_row_count" IS NULL AND "drift_checksum" IS NULL)
      OR ("drift_row_count" IS NOT NULL AND "drift_checksum" IS NOT NULL)
    )
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tenant_backup_jobs_tenant_status
  ON "tenant_backup_jobs" ("tenant_id", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tenant_backup_jobs_tenant_drill
  ON "tenant_backup_jobs" ("tenant_id", "is_drill", "completed_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The full-data export jobs (TB-32 — the portability bundle register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenant_export_jobs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "job_no" text NOT NULL,
  "format" text NOT NULL DEFAULT 'BOTH',
  "schema_manifest_version" integer NOT NULL DEFAULT 1,
  "status" text NOT NULL DEFAULT 'QUEUED',
  "entity_counts" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "artifact_uri" text,
  "artifact_bytes" bigint,
  "checksum_sha256" char(64),
  "duration_ms" integer,
  "started_at" timestamptz,
  "completed_at" timestamptz,
  "error" text,
  CONSTRAINT pk_tenant_export_jobs PRIMARY KEY ("id"),
  CONSTRAINT uq_tenant_export_jobs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tenant_export_jobs_tenant_no UNIQUE ("tenant_id", "job_no"),
  CONSTRAINT ck_tenant_export_jobs_no_shape
    CHECK ("job_no" ~ '^EXP-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_tenant_export_jobs_format_values
    CHECK ("format" IN ('JSON', 'CSV', 'BOTH')),
  CONSTRAINT ck_tenant_export_jobs_status_values
    CHECK ("status" IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  CONSTRAINT ck_tenant_export_jobs_completed_shape
    CHECK (
      ("status" <> 'COMPLETED')
      OR (
        "completed_at" IS NOT NULL
        AND "artifact_uri" IS NOT NULL
        AND "checksum_sha256" IS NOT NULL
      )
    ),
  CONSTRAINT ck_tenant_export_jobs_failed_shape
    CHECK ("status" <> 'FAILED' OR ("error" IS NOT NULL AND "completed_at" IS NOT NULL)),
  CONSTRAINT ck_tenant_export_jobs_running_shape
    CHECK ("status" <> 'RUNNING' OR "started_at" IS NOT NULL),
  CONSTRAINT ck_tenant_export_jobs_counts_shape
    CHECK (jsonb_typeof("entity_counts") = 'object'),
  CONSTRAINT ck_tenant_export_jobs_manifest_floor
    CHECK ("schema_manifest_version" >= 1),
  CONSTRAINT ck_tenant_export_jobs_bytes_floor
    CHECK ("artifact_bytes" IS NULL OR "artifact_bytes" >= 0),
  CONSTRAINT ck_tenant_export_jobs_duration_floor
    CHECK ("duration_ms" IS NULL OR "duration_ms" >= 0)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tenant_export_jobs_tenant_status
  ON "tenant_export_jobs" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "tenant_backup_jobs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tenant_backup_jobs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tenant_backup_jobs"');
--> statement-breakpoint
ALTER TABLE "tenant_export_jobs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tenant_export_jobs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tenant_export_jobs"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenant_backup_jobs', 'tenant_export_jobs'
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
-- 4. Grants — the evidence discipline: both registers are evidence
--    (UPDATE to progress, never DELETE — a job row is the record; the
--    artifact is reproducible, the row is the audit).
--> statement-breakpoint
REVOKE ALL ON "tenant_backup_jobs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tenant_backup_jobs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tenant_backup_jobs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tenant_backup_jobs" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "tenant_export_jobs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tenant_export_jobs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tenant_export_jobs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tenant_export_jobs" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "tenant_backup_jobs" IS 'PHASE-059 (W-153, T-01, CR-29): the per-tenant backup jobs — full or entity-scoped snapshot exports with the recorded drill rows, the end-to-end timings, the artifact checksums, and the auto-DR drift evidence / مهام النسخ الاحتياطي لكل مستأجر: لقطات كاملة أو نطاق كيانات مع تدريبات موثقة بالتوقيتات وأدلة انحراف التعافي';

--> statement-breakpoint
COMMENT ON TABLE "tenant_export_jobs" IS 'PHASE-059 (W-153, T-01, CR-29): the full-data export jobs — the portability bundle register (JSON + CSV per entity, the versioned schema manifest, the reconstruction evidence) / مهام تصدير البيانات الكامل: حزمة قابلية النقل مع قائمة إصدار المخطط وأدلة إعادة البناء';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 192)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
