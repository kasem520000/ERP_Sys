-- PHASE-056 (W-97 — T-01, dated 2026-12-06; **the shape floor caught by this
-- wave's own chunk-smoke run**: the source/format CHECKs were first written
-- without the hyphen segment; the existing format-adapters' id shape
-- (generic-csv — the treasury parser surfaces' own convention) admitted in
-- the SAME increment — the drift CLI's key-shape convention) ·
-- migration 0168 · THE BANK FEED IMPORTS (IN-01, N-09): the aggregator
-- statement import's own register — `bank_feed_imports` records the
-- fetch (the aggregator source, the window, the file's name/hash, the
-- created statement); the statement LINES land in the EXISTING
-- `bank_statements`/`bank_statement_lines` through the existing parser
-- surfaces (D-13's law: NO new reconciliation engine — the feed is a
-- transport into the standing reconciliation, the file_hash dedup the
-- existing law: a re-fetch of the same statement file is inert).
--
--   §1 bank_feed_imports: the import register — the import_no (BF-
--     shape, unique per tenant), the aggregator source axis (the
--     adapter id shape — the adapters land at W-109 with their
--     documented ids; the DB floor the shape, the service validates
--     the known adapter set — NO fabricated aggregator endpoints, the
--     placeholder-port law), the treasury cash account axis (the
--     composite FK → cash_accounts — the statement's own account
--     binding), the fetch window (period_start/period_end with the
--     ordering floor), the file identity (name + the 64-hex hash — the
--     SAME file re-fetched is inert by the existing law, unique per
--     tenant), the format axis (the format-adapters' id shape), the
--     created statement link (the composite FK → bank_statements — the
--     EXISTING reconciliation's register), the line count, the status
--     ladder (FETCHING → IMPORTED | FAILED with its shape floors:
--     IMPORTED ⇒ a statement row + the count; FAILED ⇒ the error).
--
--   THE D-02 DISCLOSURE: the chain 167 → 168 · ENTITY_CATALOG 411 →
--   412 (ONE table this slot; the five slots' +7 together: 405 → 412)
--   · the drift 402 unchanged (the keys land in 0169) ·
--   ROUTE_PERMISSIONS 1,402 unchanged (keys-seed-first).
--
--   Ledger-free by design (the statement lines are informational rows —
--   they NEVER create ledger entries, the standing RECONCILIATION §4
--   law carried verbatim; NO G/BR consumption here).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The bank feed imports (IN-01 — the fetch register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "bank_feed_imports" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "import_no" text NOT NULL,
  -- THE AGGREGATOR SOURCE (the adapter id shape — the known set lives
  -- at the service; the DB floor the shape. NO fabricated aggregator
  -- endpoints — the placeholder-port law until verified credentials
  -- exist).
  "source" text NOT NULL,
  "cash_account_id" uuid NOT NULL,
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  "file_name" text NOT NULL,
  -- THE FILE HASH (64-hex — the existing dedup law: the SAME file
  -- re-fetched is inert; unique per tenant, the bank_statements law's
  -- own class).
  "file_hash" text NOT NULL,
  -- THE FORMAT (the format-adapters' id shape — the parser surface's
  -- own selector).
  "format" text NOT NULL,
  -- THE CREATED STATEMENT (the EXISTING reconciliation register — the
  -- lines land there, never in a new engine).
  "statement_id" uuid,
  "line_count" integer NOT NULL DEFAULT 0,
  -- THE STATUS LADDER (FETCHING → IMPORTED | FAILED).
  "status" text NOT NULL DEFAULT 'FETCHING',
  "error_detail" text,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_bank_feed_imports PRIMARY KEY ("id"),
  CONSTRAINT uq_bank_feed_imports_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_bank_feed_imports_tenant_no UNIQUE ("tenant_id", "import_no"),
  CONSTRAINT uq_bank_feed_imports_tenant_hash UNIQUE ("tenant_id", "file_hash"),
  CONSTRAINT ck_bank_feed_imports_no_shape
    CHECK ("import_no" ~ '^BF-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_bank_feed_imports_source_shape
    CHECK ("source" ~ '^[a-z][a-z0-9_.-]{2,39}$'),
  CONSTRAINT ck_bank_feed_imports_format_shape
    CHECK ("format" ~ '^[a-z][a-z0-9_.-]{1,39}$'),
  CONSTRAINT ck_bank_feed_imports_hash_shape
    CHECK ("file_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT ck_bank_feed_imports_period CHECK ("period_end" >= "period_start"),
  CONSTRAINT ck_bank_feed_imports_filename_length
    CHECK (length("file_name") BETWEEN 1 AND 200),
  CONSTRAINT ck_bank_feed_imports_count CHECK ("line_count" >= 0),
  CONSTRAINT ck_bank_feed_imports_status_values
    CHECK ("status" IN ('FETCHING', 'IMPORTED', 'FAILED')),
  CONSTRAINT ck_bank_feed_imports_imported_shape
    CHECK ("status" <> 'IMPORTED' OR ("statement_id" IS NOT NULL AND "line_count" >= 0)),
  CONSTRAINT ck_bank_feed_imports_failed_shape
    CHECK ("status" <> 'FAILED' OR "error_detail" IS NOT NULL),
  CONSTRAINT ck_bank_feed_imports_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000),
  CONSTRAINT fk_bank_feed_imports_cash_account
    FOREIGN KEY ("cash_account_id", "tenant_id")
    REFERENCES "cash_accounts" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_bank_feed_imports_statement
    FOREIGN KEY ("statement_id", "tenant_id")
    REFERENCES "bank_statements" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_bank_feed_imports_tenant_account_period
  ON "bank_feed_imports" ("tenant_id", "cash_account_id", "period_start", "period_end");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_bank_feed_imports_tenant_status_created
  ON "bank_feed_imports" ("tenant_id", "status", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. RLS — the A1–A10 family.
--> statement-breakpoint
ALTER TABLE "bank_feed_imports" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "bank_feed_imports" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"bank_feed_imports"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bank_feed_imports'] LOOP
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
-- 3. Grants — the import evidence discipline (no DELETE — a fetch record
--    is the statement's provenance evidence; the FAILED row is the
--    operator's own diagnostics, never garbage).
--> statement-breakpoint
REVOKE ALL ON "bank_feed_imports" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "bank_feed_imports" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "bank_feed_imports" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "bank_feed_imports" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "bank_feed_imports" IS 'PHASE-056 (W-97, T-01/T-14, IN-01/N-09): the aggregator bank-feed import register — the fetch record; the statement lines land in the EXISTING bank reconciliation (no new engine), the file_hash dedup the standing law / سجل استيراد كشوف البنوك: سجلُ الجلب، والبنود تصل إلى التسوية المصرفية القائمة — دون محرك جديد';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 168)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
