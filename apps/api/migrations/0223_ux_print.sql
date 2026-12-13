-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0223 · THE UX PRINT (CR-32 — the document-design foundation;
-- the master plan's D-09 shapes): the print_templates EXTENSION (the
-- honest re-bind — FD-21's tenant print-template designer EXTENDS the
-- 0020 reporting pipeline's table: the doc-type discriminator + the
-- layout/watermark/barcode columns ride additively, NEVER a parallel
-- table; templates render through the EXISTING print pipeline, never
-- beside it — the phase doc's own §2.4 law) · print_events (FD-26 —
-- the reprint-with-reason audit log) · barcode_label_templates (FD-29 —
-- the barcode label designer's register).
--
--   §1 print_templates EXTENSION: + doc_type text NULL (the
--     discriminator: invoice | receipt | cheque | statement | PAYSLIP —
--     FD-23's missing template the audit found) · layout jsonb (the
--     section order/visibility) · watermark jsonb (FD-24) · draft_stamp
--     boolean (the DRAFT stamps) · barcode_qr jsonb (FD-28 — building
--     on PHASE-037's scannable QR). The existing key/locale_variants
--     semantics are UNTOUCHED (the four reporting format keys stay);
--     the designer's rows carry the doc_type + the partial unique index
--     (ONE designer template per doc type per tenant).
--   §2 print_events: the append-only print/reprint/batch/PDF register
--     — the reprint REQUIRES a reason (the CHECK floor); the audit
--     trail of every paper act.
--   §3 barcode_label_templates: the label designer's register — the
--     paper size, the barcode kind, the field mapping, the layout grid;
--     the printing path CONSUMES the W-202 ESC/POS label builders (the
--     061 handoff honored verbatim).
--
--   THE D-01 DISCLOSURE: the chain 222 → 223 · ENTITY_CATALOG 477 →
--   479 (TWO new tables + ONE extension this slot) · the permissions
--   drift 459 unchanged · ROUTE_PERMISSIONS 1,719 unchanged.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. print_templates EXTENSION (D-09 — the designer's columns; the
--    existing reporting format keys stay verbatim).
--> statement-breakpoint
ALTER TABLE "print_templates" ADD COLUMN IF NOT EXISTS "doc_type" text;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD COLUMN IF NOT EXISTS "layout" jsonb;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD COLUMN IF NOT EXISTS "watermark" jsonb;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD COLUMN IF NOT EXISTS "draft_stamp" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD COLUMN IF NOT EXISTS "barcode_qr" jsonb;
--> statement-breakpoint
ALTER TABLE "print_templates" DROP CONSTRAINT IF EXISTS ck_print_templates_doctype_values;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD CONSTRAINT ck_print_templates_doctype_values
  CHECK ("doc_type" IS NULL OR "doc_type" IN (
    'invoice', 'receipt', 'cheque', 'statement', 'payslip'
  ));
--> statement-breakpoint
ALTER TABLE "print_templates" DROP CONSTRAINT IF EXISTS ck_print_templates_layout_shape;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD CONSTRAINT ck_print_templates_layout_shape
  CHECK ("layout" IS NULL OR jsonb_typeof("layout") = 'object');
--> statement-breakpoint
ALTER TABLE "print_templates" DROP CONSTRAINT IF EXISTS ck_print_templates_watermark_shape;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD CONSTRAINT ck_print_templates_watermark_shape
  CHECK ("watermark" IS NULL OR jsonb_typeof("watermark") = 'object');
--> statement-breakpoint
ALTER TABLE "print_templates" DROP CONSTRAINT IF EXISTS ck_print_templates_barcode_shape;
--> statement-breakpoint
ALTER TABLE "print_templates" ADD CONSTRAINT ck_print_templates_barcode_shape
  CHECK ("barcode_qr" IS NULL OR jsonb_typeof("barcode_qr") = 'object');
--> statement-breakpoint
-- ONE designer template per doc type per tenant (the designer rows
-- carry doc_type; the reporting format rows carry doc_type NULL and
-- stay outside the index).
CREATE UNIQUE INDEX IF NOT EXISTS uq_print_templates_tenant_doctype
  ON "print_templates" ("tenant_id", "doc_type") WHERE "doc_type" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. print_events (D-09 — the append-only print/reprint register; the
--    reprint REQUIRES a reason — the CHECK floor).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "print_events" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "printed_by" uuid NOT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "kind" text NOT NULL,
  "document_type" text NOT NULL,
  "document_id" uuid,
  "reason" text,
  "pages" integer,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT pk_print_events PRIMARY KEY ("id"),
  CONSTRAINT uq_print_events_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_print_events_kind_values
    CHECK ("kind" IN ('PRINT', 'REPRINT', 'BATCH', 'PDF_EXPORT', 'LABEL')),
  CONSTRAINT ck_print_events_doctype_shape
    CHECK (length("document_type") BETWEEN 2 AND 60),
  CONSTRAINT ck_print_events_reprint_reason
    CHECK ("kind" <> 'REPRINT' OR ("reason" IS NOT NULL AND length("reason") BETWEEN 2 AND 500)),
  CONSTRAINT ck_print_events_pages_floor
    CHECK ("pages" IS NULL OR "pages" > 0),
  CONSTRAINT ck_print_events_metadata_shape
    CHECK (jsonb_typeof("metadata") = 'object')
);

--> statement-breakpoint
-- The document's print history (the EXPLAIN budget row P5 — the OA-06
-- budget at the migration spec).
CREATE INDEX IF NOT EXISTS ix_print_events_tenant_document
  ON "print_events" ("tenant_id", "document_type", "document_id", "created_at");
--> statement-breakpoint
-- The register console's scan: the tenant's print history newest-first.
CREATE INDEX IF NOT EXISTS ix_print_events_tenant_created
  ON "print_events" ("tenant_id", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. barcode_label_templates (D-09 — the label designer's register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "barcode_label_templates" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "paper" text NOT NULL DEFAULT 'LABEL_50x30',
  "barcode_kind" text NOT NULL DEFAULT 'CODE128',
  "width_mm" numeric(6, 2) NOT NULL DEFAULT '50',
  "height_mm" numeric(6, 2) NOT NULL DEFAULT '30',
  "columns_per_row" integer NOT NULL DEFAULT 1,
  "fields" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "is_active" boolean NOT NULL DEFAULT true,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_barcode_label_templates PRIMARY KEY ("id"),
  CONSTRAINT uq_barcode_label_templates_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_barcode_label_templates_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_barcode_label_templates_paper_values
    CHECK ("paper" IN ('LABEL_50x30', 'LABEL_60x40', 'LABEL_100x50', 'CUSTOM')),
  CONSTRAINT ck_barcode_label_templates_barcode_values
    CHECK ("barcode_kind" IN ('CODE128', 'EAN13', 'QR')),
  CONSTRAINT ck_barcode_label_templates_dims_floor
    CHECK ("width_mm" > 0 AND "height_mm" > 0 AND "width_mm" <= 500 AND "height_mm" <= 500),
  CONSTRAINT ck_barcode_label_templates_columns_floor
    CHECK ("columns_per_row" BETWEEN 1 AND 8),
  CONSTRAINT ck_barcode_label_templates_name_shape
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_barcode_label_templates_code_shape
    CHECK (length("code") BETWEEN 1 AND 60),
  CONSTRAINT ck_barcode_label_templates_custom_paper
    CHECK ("paper" <> 'CUSTOM' OR ("width_mm" IS NOT NULL AND "height_mm" IS NOT NULL)),
  CONSTRAINT ck_barcode_label_templates_fields_shape
    CHECK (jsonb_typeof("fields") = 'object')
);

--> statement-breakpoint
-- The label print path's probe: the tenant's active templates.
CREATE INDEX IF NOT EXISTS ix_barcode_label_templates_tenant_active
  ON "barcode_label_templates" ("tenant_id", "is_active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family (the 0200 §2 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "print_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "print_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"print_events"');
--> statement-breakpoint
ALTER TABLE "barcode_label_templates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "barcode_label_templates" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"barcode_label_templates"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'print_events',
    'barcode_label_templates'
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
-- 5. Grants — the standing house discipline: the print_events register
--    is APPEND-ONLY (S/I — no app-role UPDATE/DELETE: a print act is a
--    fact, the reason log is the audit trail; the audit_events
--    precedent); the label templates are the designer's live-config
--    management plane (S/I/U/D); read to erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "print_events", "barcode_label_templates" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "print_events" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "barcode_label_templates" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "print_events", "barcode_label_templates" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "print_events", "barcode_label_templates" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "print_events" IS 'PHASE-062 (W-209, T-01, D-09): the append-only print/reprint/batch/PDF register — a reprint REQUIRES a reason (the CHECK floor — FD-26) / سجل الطباعة وإعادة الطباعة: إعادة الطباعة تتطلب سبباً — لا يُعدَّل ولا يُحذف';
--> statement-breakpoint
COMMENT ON TABLE "barcode_label_templates" IS 'PHASE-062 (W-209, T-01, D-09): the barcode label designer''s register — the paper, the barcode kind, the field mapping, the layout grid; the print path consumes the W-202 ESC/POS label builders (FD-29) / مصمم ملصقات الباركود: الورق ونوع الرمز وربط الحقول';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 223)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
