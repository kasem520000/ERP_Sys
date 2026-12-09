-- PHASE-059 (W-153 — T-01, dated 2026-12-09) ·
-- migration 0194 · THE PLATFORM OPS TABLES (CR-29 — the Platform
-- Operations & Trust foundation's third slot; the master plan's
-- D-05/D-17/D-18 shapes): the tenant quota register (PL-13 — the four
-- canon axes with the usage counters, the warning thresholds, and the
-- overage policy), the cold-storage archival jobs (PL-17/TB-33 — the
-- per-entity-class policy jobs with the documented restore-from-archive
-- path), and the FinOps cost records (PL-12 — the cloud-billing ingestion
-- joined to the quota counters for the per-tenant/module allocation
-- views).
--
--   §1 tenant_quotas: ONE row per tenant (the strict unique) — the four
--     canon axes as the limit/used pairs (storage_bytes · document_count
--     · api_calls_monthly · report_runs_monthly — the phase doc §2 item
--     4's own letter), the enforcement configuration (the warning
--     threshold pct + the per-axis enablement + the overage policy
--     BLOCK | WARN — never silent degradation), the counter stamps (the
--     monthly window + the last-sweep stamps), and the honest floors
--     (limits >= 0; used >= 0 — the used MAY exceed the limit when the
--     policy is WARN: the enforcement middleware blocks at the seam when
--     BLOCK, the counter is the record, never the enforcer).
--   §2 archival_jobs: the per-entity-class cold-storage policy register
--     — the entity class (the documented export-catalog class list), the
--     retention years (the policy floor: years >= 1), the cutoff date
--     (rows older than the cutoff are the archive candidates), the
--     status ladder QUEUED → RUNNING → COMPLETED | FAILED with the
--     shape floors, the artifact discipline (the files substrate's
--     bucket URI + checksum + the row counts), and the restore note
--     (the documented restore-from-archive path's own evidence column).
--     THE ARCHIVAL LAW: the archival NEVER deletes journal-bearing rows
--     (the INV-042 discipline carried verbatim — the classes the
--     retention substrate pins to ANONYMIZE stay the retention job's
--     own; the cold archive is an ADDITIONAL copy for the
--     dormant-after-N-years classes, the service enforces the
--     class-catalog membership).
--   §3 finops_cost_records: the cloud-billing ingestion register — the
--     billing period (the month), the service axis (the provider's own
--     service label), the optional module axis (the platform module the
--     cost is allocated to), the cost (numeric(18,4) — the money
--     discipline: storage numeric, math through domain-core), the
--     currency, the tenant axis (NULL = the platform-shared line — the
--     allocation views split shared costs by the documented formula),
--     the source (the export provider's label), the raw-line evidence
--     (jsonb — the billing export's own row preserved verbatim), and
--     the ingestion stamps.
--
--   THE D-01 DISCLOSURE: the chain 193 → 194 · ENTITY_CATALOG 444 → 447
--   (THREE tables this slot; the four slots' +10 together: 437 → 447) ·
--   the permissions drift 431 unchanged (the TEN platform.* keys land in
--   0195) · ROUTE_PERMISSIONS 1,562 unchanged (keys-seed-first).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The tenant quotas (PL-13 — ONE row per tenant, the four canon axes).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenant_quotas" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "storage_bytes_limit" bigint NOT NULL DEFAULT 5368709120,
  "storage_bytes_used" bigint NOT NULL DEFAULT 0,
  "document_count_limit" integer NOT NULL DEFAULT 50000,
  "document_count_used" integer NOT NULL DEFAULT 0,
  "api_calls_monthly_limit" integer NOT NULL DEFAULT 50000,
  "api_calls_monthly_used" integer NOT NULL DEFAULT 0,
  "report_runs_monthly_limit" integer NOT NULL DEFAULT 500,
  "report_runs_monthly_used" integer NOT NULL DEFAULT 0,
  "storage_enabled" boolean NOT NULL DEFAULT true,
  "documents_enabled" boolean NOT NULL DEFAULT true,
  "api_calls_enabled" boolean NOT NULL DEFAULT true,
  "report_runs_enabled" boolean NOT NULL DEFAULT true,
  "warning_threshold_pct" integer NOT NULL DEFAULT 80,
  "overage_policy" text NOT NULL DEFAULT 'BLOCK',
  "usage_window_start" date NOT NULL DEFAULT now()::date,
  "last_warning_at" timestamptz,
  "last_sweep_at" timestamptz,
  CONSTRAINT pk_tenant_quotas PRIMARY KEY ("id"),
  CONSTRAINT uq_tenant_quotas_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tenant_quotas_tenant UNIQUE ("tenant_id"),
  CONSTRAINT ck_tenant_quotas_storage_floor
    CHECK ("storage_bytes_limit" >= 0 AND "storage_bytes_used" >= 0),
  CONSTRAINT ck_tenant_quotas_documents_floor
    CHECK ("document_count_limit" >= 0 AND "document_count_used" >= 0),
  CONSTRAINT ck_tenant_quotas_api_floor
    CHECK ("api_calls_monthly_limit" >= 0 AND "api_calls_monthly_used" >= 0),
  CONSTRAINT ck_tenant_quotas_reports_floor
    CHECK ("report_runs_monthly_limit" >= 0 AND "report_runs_monthly_used" >= 0),
  CONSTRAINT ck_tenant_quotas_threshold_floor
    CHECK ("warning_threshold_pct" BETWEEN 1 AND 100),
  CONSTRAINT ck_tenant_quotas_overage_values
    CHECK ("overage_policy" IN ('BLOCK', 'WARN'))
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tenant_quotas_window
  ON "tenant_quotas" ("usage_window_start");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The archival jobs (PL-17/TB-33 — the cold-storage policy register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "archival_jobs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "job_no" text NOT NULL,
  "entity_class" text NOT NULL,
  "retention_years" integer NOT NULL,
  "cutoff_date" date NOT NULL,
  "status" text NOT NULL DEFAULT 'QUEUED',
  "rows_archived" integer,
  "artifact_uri" text,
  "checksum_sha256" char(64),
  "restore_note" text,
  "started_at" timestamptz,
  "completed_at" timestamptz,
  "error" text,
  CONSTRAINT pk_archival_jobs PRIMARY KEY ("id"),
  CONSTRAINT uq_archival_jobs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_archival_jobs_tenant_no UNIQUE ("tenant_id", "job_no"),
  CONSTRAINT ck_archival_jobs_no_shape
    CHECK ("job_no" ~ '^ARC-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_archival_jobs_years_floor
    CHECK ("retention_years" >= 1),
  CONSTRAINT ck_archival_jobs_status_values
    CHECK ("status" IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  CONSTRAINT ck_archival_jobs_completed_shape
    CHECK (
      ("status" <> 'COMPLETED')
      OR ("completed_at" IS NOT NULL AND "artifact_uri" IS NOT NULL AND "rows_archived" IS NOT NULL)
    ),
  CONSTRAINT ck_archival_jobs_failed_shape
    CHECK ("status" <> 'FAILED' OR ("error" IS NOT NULL AND "completed_at" IS NOT NULL)),
  CONSTRAINT ck_archival_jobs_running_shape
    CHECK ("status" <> 'RUNNING' OR "started_at" IS NOT NULL),
  CONSTRAINT ck_archival_jobs_rows_floor
    CHECK ("rows_archived" IS NULL OR "rows_archived" >= 0)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_archival_jobs_tenant_status
  ON "archival_jobs" ("tenant_id", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_archival_jobs_tenant_class
  ON "archival_jobs" ("tenant_id", "entity_class", "cutoff_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The FinOps cost records (PL-12 — the billing-ingestion register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "finops_cost_records" (
  "id" uuid NOT NULL,
  "tenant_id" uuid REFERENCES "tenants" ("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "billing_period" char(7) NOT NULL,
  "service" text NOT NULL,
  "module" text,
  "cost_amount" numeric(18, 4) NOT NULL,
  "currency" char(3) NOT NULL DEFAULT 'SAR',
  "source" text NOT NULL,
  "raw_line" jsonb,
  "ingested_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_finops_cost_records PRIMARY KEY ("id"),
  CONSTRAINT ck_finops_period_shape
    CHECK ("billing_period" ~ '^[0-9]{4}-[0-9]{2}$'),
  CONSTRAINT ck_finops_amount_floor
    CHECK ("cost_amount" >= 0),
  CONSTRAINT ck_finops_service_length
    CHECK (length("service") BETWEEN 1 AND 80),
  CONSTRAINT ck_finops_source_length
    CHECK (length("source") BETWEEN 1 AND 40),
  CONSTRAINT ck_finops_module_length
    CHECK ("module" IS NULL OR length("module") BETWEEN 1 AND 60),
  CONSTRAINT ck_finops_raw_shape
    CHECK ("raw_line" IS NULL OR jsonb_typeof("raw_line") = 'object')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_finops_records_period
  ON "finops_cost_records" ("billing_period", "service");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_finops_records_tenant_period
  ON "finops_cost_records" ("tenant_id", "billing_period");

--> statement-breakpoint
-- The allocation views' dedupe axis: one source row per (source,
-- period, service, tenant, module) — the idempotent ingestion floor
-- (the re-ingest of the same export line hits the unique and skips).
-- A UNIQUE TABLE CONSTRAINT (not an index) because the NULLS NOT
-- DISTINCT floor (PG15+ — the platform pins PG16) must dedupe the
-- NULL axes EXACTLY like the valued ones: a platform-shared line
-- (tenant_id NULL) or an unallocated line (module NULL) dedupes the
-- same way — PostgreSQL's default NULLS DISTINCT would let the same
-- shared line ingest twice; the Drizzle mirror rides the unique()
-- constraint's own nullsNotDistinct() (the 1:1 parity law).
--> statement-breakpoint
ALTER TABLE "finops_cost_records"
  ADD CONSTRAINT uq_finops_ingest_natural_key
  UNIQUE NULLS NOT DISTINCT ("source", "billing_period", "service", "tenant_id", "module");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over the three tenant-scoped tables (the
--    finops tenant axis is NULL-bearing for the platform-shared lines:
--    the NULL rows are platform-scope-only, exactly like the audit
--    ledger's platform rows — the tenant GUC never sees them).
--> statement-breakpoint
ALTER TABLE "tenant_quotas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tenant_quotas" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tenant_quotas"');
--> statement-breakpoint
ALTER TABLE "archival_jobs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "archival_jobs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"archival_jobs"');
--> statement-breakpoint
ALTER TABLE "finops_cost_records" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "finops_cost_records" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS tenant_isolation ON "finops_cost_records";
--> statement-breakpoint
-- The NULL-tenant platform rows follow the audit ledger's own shape
-- (0006 §"platform rows"): visible to the platform GUC, invisible to
-- every tenant GUC — a shared cost line is never a tenant's read.
CREATE POLICY tenant_isolation ON "finops_cost_records" TO erp_app, erp_readonly
  USING (
    ("tenant_id" = erp.current_tenant_id() AND "tenant_id" IS NOT NULL)
    OR ("tenant_id" IS NULL AND erp.platform_scope_active())
  )
  WITH CHECK (
    ("tenant_id" = erp.current_tenant_id() AND "tenant_id" IS NOT NULL)
    OR ("tenant_id" IS NULL AND erp.platform_scope_active())
  );
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenant_quotas', 'archival_jobs', 'finops_cost_records'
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
-- 5. Grants — the evidence discipline: the quota register UPDATEs (the
--    counters + the config — never DELETE: the row is the tenant's own
--    operating contract); the archival register UPDATEs to progress
--    (never DELETE — the job row is the record); the finops rows are
--    INSERT + SELECT only (the ingestion is append-only evidence, a
--    cost line is never edited — corrections arrive as new lines).
--> statement-breakpoint
REVOKE ALL ON "tenant_quotas" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tenant_quotas" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tenant_quotas" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tenant_quotas" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "archival_jobs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "archival_jobs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "archival_jobs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "archival_jobs" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "finops_cost_records" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "finops_cost_records" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "finops_cost_records" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT, INSERT ON "finops_cost_records" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "tenant_quotas" IS 'PHASE-059 (W-153, T-01, CR-29): the tenant quota register — ONE row per tenant, the four canon axes (storage bytes, documents, API calls, report runs) with the usage counters, the warning thresholds, and the BLOCK | WARN overage policy (never silent degradation) / سجل حصص المستأجر: المحاور الأربعة مع العدادات وعتبات التحذير وسياسة التجاوز';

--> statement-breakpoint
COMMENT ON TABLE "archival_jobs" IS 'PHASE-059 (W-153, T-01, CR-29): the cold-storage archival jobs — the per-entity-class policies after N years with the artifact discipline and the documented restore-from-archive path; the archival NEVER deletes journal-bearing rows (the INV-042 discipline) / مهام الأرشفة الباردة حسب فئة الكيانات مع مسار الاستعادة الموثق';

--> statement-breakpoint
COMMENT ON TABLE "finops_cost_records" IS 'PHASE-059 (W-153, T-01, CR-29): the FinOps cost records — the cloud-billing ingestion (the raw export line preserved verbatim) with the idempotent natural key, the optional module axis, and the NULL-tenant platform-shared lines behind the platform GUC only / سجلات تكاليف FinOps: استيعاب فواتير السحابة مع المفتاح الطبيعي وتوزيع التكاليف';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 194)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
