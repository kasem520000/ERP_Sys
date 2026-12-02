-- PHASE-054 (W-67 — T-01, dated 2026-12-02) ·
-- migration 0149 · THE TAX CALENDAR + THE OBLIGATIONS TRACKER (X-11 +
-- G-08): the jurisdiction-aware obligation definitions (returns ·
-- renewals · instalments) + the materialized obligation events with the
-- completion state per obligation. The reminders through the
-- notifications inbox land at W-71 WITH the `tax` category writer (the
-- same-increment law — the 0118/0123/0131/0143 precedent: the category
-- widening ships WITH its writer in its own declared additive slot).
--
--   §1 tax_calendar: the obligation DEFINITION register — the
--     jurisdiction + the tax family (CIT/ZAKAT/WHT/EXCISE/STAMP/VAT) +
--     the obligation kind (RETURN/RENEWAL/INSTALMENT) + the bilingual
--     title + the due rule (the due day + the months-after-period
--     anchor) + the reminder lead days + the status ladder; ONE live
--     definition per (tenant, jurisdiction, tax family, kind).
--   §2 tax_obligations: the materialized EVENT per (definition,
--     period) — the due date derived from the definition's rule + the
--     period's own calendar, the completion state per obligation (the
--     completion stamps + the optional filed-declaration link), the
--     cancellation terminal; the G-08 completion tracking face.
--
--   THE D-02 DISCLOSURE: the chain 148 → 149 · ENTITY_CATALOG 393 → 395
--   (TWO tables this slot) · the drift 380 unchanged (the keys land in
--   0152) · ROUTE_PERMISSIONS 1,333 unchanged.
--
--   Ledger-free by design (red line §6.3): the calendar tracks and
--   reminds; it never posts — the completion state is evidence
--   bookkeeping (the filed declaration's own link), never a journal.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The obligation definitions (X-11 — the calendar register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tax_calendar" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "code" text NOT NULL,
  "jurisdiction" char(2) NOT NULL,
  "tax_kind" text NOT NULL,
  "obligation_kind" text NOT NULL,
  "title" text NOT NULL,
  "title_ar" text NOT NULL,
  -- THE DUE RULE: the due day-of-month + the months-after-period anchor
  -- (e.g., VAT return due day 15, 1 month after the period end; the
  -- CIT instalment due day 30, 6 months after the year's period start).
  "due_day" integer NOT NULL,
  "months_after_period_end" integer NOT NULL DEFAULT 1,
  -- THE REMINDER LEAD (the days-before-due the reminder ladder starts —
  -- the W-71 sweep's own config face).
  "reminder_lead_days" integer NOT NULL DEFAULT 30,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_tax_calendar PRIMARY KEY ("id"),
  CONSTRAINT uq_tax_calendar_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tax_calendar_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_tax_calendar_tax_kind
    CHECK ("tax_kind" IN ('CIT', 'ZAKAT', 'WHT', 'EXCISE', 'STAMP', 'VAT')),
  CONSTRAINT ck_tax_calendar_obligation_kind
    CHECK ("obligation_kind" IN ('RETURN', 'RENEWAL', 'INSTALMENT')),
  CONSTRAINT ck_tax_calendar_status
    CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT ck_tax_calendar_due_day
    CHECK ("due_day" BETWEEN 1 AND 28),
  CONSTRAINT ck_tax_calendar_months_after
    CHECK ("months_after_period_end" BETWEEN 0 AND 12),
  CONSTRAINT ck_tax_calendar_reminder_lead
    CHECK ("reminder_lead_days" BETWEEN 1 AND 120),
  CONSTRAINT ck_tax_calendar_code_shape
    CHECK ("code" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_tax_calendar_title_length
    CHECK (length("title") BETWEEN 1 AND 300),
  CONSTRAINT ck_tax_calendar_title_ar_length
    CHECK (length("title_ar") BETWEEN 1 AND 300),
  CONSTRAINT ck_tax_calendar_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- ONE LIVE DEFINITION per (tenant, jurisdiction, tax family, kind).
CREATE UNIQUE INDEX IF NOT EXISTS uq_tax_calendar_tenant_scope_live
  ON "tax_calendar" ("tenant_id", "jurisdiction", "tax_kind", "obligation_kind")
  WHERE "status" = 'ACTIVE';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tax_calendar_tenant_status
  ON "tax_calendar" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The obligation events (X-11/G-08 — the materialized tracker).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tax_obligations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "calendar_id" uuid NOT NULL,
  "fiscal_period_id" uuid NOT NULL,
  -- THE PERIOD LABEL (the obligation's own period identity — e.g.,
  -- 2026-12 for a December VAT return, 2026 for the annual CIT).
  "period_label" text NOT NULL,
  -- THE DUE DATE (derived from the definition's rule + the period's own
  -- calendar at materialization — the engine's own figure, never
  -- recomputed).
  "due_date" date NOT NULL,
  -- THE COMPLETION STATE (G-08 — the tracker's own ladder).
  "status" text NOT NULL DEFAULT 'PENDING',
  "completed_at" timestamptz,
  "completed_by" uuid,
  -- THE FILED DECLARATION LINK (the completion's own evidence — the
  -- optional declaration the filing produced).
  "declaration_id" uuid,
  "completion_note" text,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_tax_obligations PRIMARY KEY ("id"),
  CONSTRAINT uq_tax_obligations_id_tenant UNIQUE ("id", "tenant_id"),
  -- ONE EVENT per (definition, period): the idempotent materialization.
  CONSTRAINT uq_tax_obligations_calendar_period
    UNIQUE ("calendar_id", "fiscal_period_id"),
  CONSTRAINT ck_tax_obligations_status
    CHECK ("status" IN ('PENDING', 'COMPLETED', 'CANCELLED')),
  -- THE COMPLETED SHAPE FLOOR: COMPLETED ⇔ the stamps together (the
  -- declaration link optional — a renewal completes without a filing).
  CONSTRAINT ck_tax_obligations_completed_shape
    CHECK (
      "status" <> 'COMPLETED'
      OR ("completed_at" IS NOT NULL AND "completed_by" IS NOT NULL)
    ),
  CONSTRAINT ck_tax_obligations_noncompleted_shape
    CHECK (
      "status" = 'COMPLETED'
      OR ("completed_at" IS NULL AND "completed_by" IS NULL)
    ),
  CONSTRAINT ck_tax_obligations_period_label_shape
    CHECK ("period_label" ~ '^[0-9]{4}(-[0-9]{2})?$'),
  CONSTRAINT fk_tax_obligations_calendar
    FOREIGN KEY ("calendar_id", "tenant_id")
    REFERENCES "tax_calendar" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_tax_obligations_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_tax_obligations_declaration
    FOREIGN KEY ("declaration_id", "tenant_id")
    REFERENCES "tax_declarations" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_tax_obligations_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- THE UPCOMING READ (the calendar board's own face) + the sweep's own
-- due-window scan.
CREATE INDEX IF NOT EXISTS ix_tax_obligations_tenant_due_status
  ON "tax_obligations" ("tenant_id", "due_date", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "tax_calendar" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tax_calendar" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tax_calendar"');
--> statement-breakpoint
ALTER TABLE "tax_obligations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tax_obligations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tax_obligations"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tax_calendar', 'tax_obligations'] LOOP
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
-- 4. Grants — the evidence discipline (no DELETE on either table).
--> statement-breakpoint
REVOKE ALL ON "tax_calendar" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tax_calendar" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tax_calendar" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tax_calendar" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "tax_obligations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tax_obligations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tax_obligations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tax_obligations" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "tax_calendar" IS 'PHASE-054 (W-67, T-01/T-07, X-11): the tax calendar — the jurisdiction-aware obligation definitions (returns/renewals/instalments) with the due rules and the reminder leads / تقويم الضرائب: تعريفات الالتزامات حسب الولاية (إقرارات وتجديدات وأقساط) بقواعد الاستحقاق ومدد التذكير';

--> statement-breakpoint
COMMENT ON TABLE "tax_obligations" IS 'PHASE-054 (W-67, T-01/T-07, X-11/G-08): the obligation events — the materialized tracker with the completion state per obligation and the filed-declaration link / أحداث الالتزامات: المتتبع المتجسد بحالات الإنجاز لكل التزام وربط الإقرار المودع';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 149)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
