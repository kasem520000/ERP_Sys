-- PHASE-053 (W-62 — T-12, dated 2026-12-04) ·
-- migration 0146 · THE CLOSING CHECKLIST + THE GROUP CLOSE (PP-09/A-04):
-- the tenant's own persisted close plan per period — the ordered
-- checklist items (the reconciliation runs to verify green, the reports
-- to freeze, the accruals to review), each item VERIFIED or WAIVED with
-- its reason, the checklist's own ladder refusing to close a period
-- over an unverified blocking item — the existing period-close machinery
-- (PC-04's assertCoreChecksGreen + the RECONCILIATION runs) consumed
-- VERBATIM by the service, zero parallel computation.
--
--   §1 closing_checklists: the per-period close plan — ONE per
--     (tenant, fiscal period); the ladder OPEN → COMPLETED (+ the
--     CANCELLED abandonment terminal); the COMPLETED shape floor
--     (completed_at + completed_by stamped together); the close act
--     itself lives in the service (the ladder + the live PC-04 gate +
--     the drive through the standing soft-close/lock machinery).
--   §2 closing_checklist_items: the ordered items — the kind
--     vocabulary RECONCILIATION (a reconciliation_runs kind, the
--     PC-04 family + BANK_REC) · REPORT (a report to freeze) ·
--     REVIEW (an accruals/process review) · CUSTOM; the blocking
--     flag; the state PENDING → VERIFIED | WAIVED with the terminal
--     stamp floors (VERIFIED carries verified_at + verified_by +
--     the evidence bag; WAIVED carries waived_at + waived_by + the
--     MANDATORY waive_reason — never a silent pass); the kind↔shape
--     law (RECONCILIATION ⇔ recon_kind NOT NULL; the others carry
--     none); the position ordering (unique per checklist, ≥ 1).
--
--   THE D-02 DISCLOSURE: the chain 145 → 146 · ENTITY_CATALOG
--   384 → 386 (TWO tables this slot) · the drift 380 unchanged (the
--   routes bind the W-52-seeded accounting.periods.compare) ·
--   ROUTE_PERMISSIONS 1,326 → 1,332 (six routes, zero new keys).
--
--   The GROUP CLOSE (A-04) rides ZERO new tables by design: the
--   orchestration is a READ — each member's own close state IS its
--   period status (the platform-plane reader's own member-periods
--   leg, BR-056's own substrate), the G-70 pairing plane's own
--   voucher reads feed the elimination readiness — zero cross-tenant
--   writes, the audited reader seam consumed verbatim.
--
--   Ledger-free by design (red line §6.3): the checklist GATES and
--   RECORDS the close; the standing period machinery closes — zero
--   account purposes seeded.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The close plan register (one per tenant + fiscal period).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "closing_checklists" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "fiscal_period_id" uuid NOT NULL,
  "status" text NOT NULL DEFAULT 'OPEN',
  "completed_at" timestamptz,
  "completed_by" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_closing_checklists PRIMARY KEY ("id"),
  CONSTRAINT uq_closing_checklists_id_tenant UNIQUE ("id", "tenant_id"),
  -- ONE close plan per fiscal period (the tenant's own plan — the
  -- close act is the plan's completion, never a second plan's).
  CONSTRAINT uq_closing_checklists_tenant_period UNIQUE ("tenant_id", "fiscal_period_id"),
  -- THE LADDER (PP-09's own state machine; the plan opens, the close
  -- act completes it; CANCELLED is the abandonment terminal).
  CONSTRAINT ck_closing_checklists_status
    CHECK ("status" IN ('OPEN', 'COMPLETED', 'CANCELLED')),
  -- THE COMPLETED SHAPE FLOOR: the completion stamps land together.
  CONSTRAINT ck_closing_checklists_completed_shape
    CHECK (
      "status" <> 'COMPLETED'
      OR ("completed_at" IS NOT NULL AND "completed_by" IS NOT NULL)
    ),
  CONSTRAINT fk_closing_checklists_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_closing_checklists_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000),
  CONSTRAINT ck_closing_checklists_description_ar_length
    CHECK ("description_ar" IS NULL OR length("description_ar") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- The period's own plan lookup (the console's entry read).
CREATE INDEX IF NOT EXISTS ix_closing_checklists_tenant_period
  ON "closing_checklists" ("tenant_id", "fiscal_period_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The ordered checklist items (the plan's own task list).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "closing_checklist_items" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "checklist_id" uuid NOT NULL,
  "position" integer NOT NULL,
  "item_kind" text NOT NULL,
  "recon_kind" text,
  "title" text NOT NULL,
  "title_ar" text,
  "detail" text,
  "is_blocking" boolean NOT NULL DEFAULT true,
  "status" text NOT NULL DEFAULT 'PENDING',
  "verified_at" timestamptz,
  "verified_by" uuid,
  "evidence" jsonb,
  "waived_at" timestamptz,
  "waived_by" uuid,
  "waive_reason" text,
  CONSTRAINT pk_closing_checklist_items PRIMARY KEY ("id"),
  CONSTRAINT uq_closing_checklist_items_id_tenant UNIQUE ("id", "tenant_id"),
  -- The ordered plan: ONE item per position per checklist.
  CONSTRAINT uq_closing_checklist_items_checklist_position
    UNIQUE ("checklist_id", "position"),
  -- THE KIND VOCABULARY: the reconciliation runs to verify green · the
  -- reports to freeze · the accruals/process reviews · the custom tasks.
  CONSTRAINT ck_closing_checklist_items_kind
    CHECK ("item_kind" IN ('RECONCILIATION', 'REPORT', 'REVIEW', 'CUSTOM')),
  -- THE KIND↔SHAPE LAW: a RECONCILIATION item names its reconciliation
  -- kind (the reconciliation_runs family — the PC-04 members + the
  -- BANK_REC completion check); the other kinds carry none.
  CONSTRAINT ck_closing_checklist_items_recon_shape
    CHECK (
      ("item_kind" = 'RECONCILIATION' AND "recon_kind" IS NOT NULL)
      OR ("item_kind" <> 'RECONCILIATION' AND "recon_kind" IS NULL)
    ),
  CONSTRAINT ck_closing_checklist_items_recon_kind
    CHECK (
      "recon_kind" IS NULL
      OR "recon_kind" IN ('AR', 'AP', 'CASH', 'BANK_REC', 'VAT', 'INVENTORY',
                          'GRNI', 'WIP', 'FIXED_ASSETS', 'NOTES')
    ),
  -- THE ITEM LADDER: PENDING → VERIFIED | WAIVED (both terminal).
  CONSTRAINT ck_closing_checklist_items_status
    CHECK ("status" IN ('PENDING', 'VERIFIED', 'WAIVED')),
  -- THE TERMINAL STAMP FLOORS: VERIFIED carries its stamps + the
  -- evidence bag; WAIVED carries its stamps + the MANDATORY reason —
  -- never a silent pass; PENDING carries none of them.
  CONSTRAINT ck_closing_checklist_items_verified_shape
    CHECK (
      ("status" = 'VERIFIED') = ("verified_at" IS NOT NULL AND "verified_by" IS NOT NULL)
    ),
  CONSTRAINT ck_closing_checklist_items_waived_shape
    CHECK (
      ("status" = 'WAIVED')
        = ("waived_at" IS NOT NULL AND "waived_by" IS NOT NULL
           AND "waive_reason" IS NOT NULL AND length("waive_reason") BETWEEN 1 AND 2000)
    ),
  CONSTRAINT ck_closing_checklist_items_pending_shape
    CHECK (
      "status" <> 'PENDING'
      OR ("verified_at" IS NULL AND "verified_by" IS NULL AND "evidence" IS NULL
          AND "waived_at" IS NULL AND "waived_by" IS NULL AND "waive_reason" IS NULL)
    ),
  CONSTRAINT fk_closing_checklist_items_checklist
    FOREIGN KEY ("checklist_id", "tenant_id")
    REFERENCES "closing_checklists" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_closing_checklist_items_position
    CHECK ("position" >= 1),
  CONSTRAINT ck_closing_checklist_items_title_length
    CHECK (length("title") BETWEEN 1 AND 300),
  CONSTRAINT ck_closing_checklist_items_title_ar_length
    CHECK ("title_ar" IS NULL OR length("title_ar") BETWEEN 1 AND 300),
  CONSTRAINT ck_closing_checklist_items_detail_length
    CHECK ("detail" IS NULL OR length("detail") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- The plan's ordered read + the ladder's blocking scan.
CREATE INDEX IF NOT EXISTS ix_closing_checklist_items_tenant_checklist
  ON "closing_checklist_items" ("tenant_id", "checklist_id", "position");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_closing_checklist_items_tenant_checklist_status
  ON "closing_checklist_items" ("tenant_id", "checklist_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "closing_checklists" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "closing_checklists" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"closing_checklists"');
--> statement-breakpoint
ALTER TABLE "closing_checklist_items" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "closing_checklist_items" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"closing_checklist_items"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['closing_checklists', 'closing_checklist_items'] LOOP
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
REVOKE ALL ON "closing_checklists" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "closing_checklists" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "closing_checklists" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "closing_checklists" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "closing_checklist_items" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "closing_checklist_items" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "closing_checklist_items" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "closing_checklist_items" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "closing_checklists" IS 'PHASE-053 (W-62, T-12, PP-09): the tenant''s own persisted close plan per fiscal period — ONE per period, the ladder OPEN → COMPLETED, the close act driving the standing soft-close/lock machinery over the live PC-04 gate / خطة الإقفال المحفوظة لكل فترة مالية: خطة واحدة لكل فترة، والسلّم من المفتوح إلى المكتمل، وفعل الإقفال يقود آلية الإقفال الراهنة عبر بوابة PC-04 الحية';

--> statement-breakpoint
COMMENT ON TABLE "closing_checklist_items" IS 'PHASE-053 (W-62, T-12, PP-09): the ordered checklist items — the reconciliation runs to verify green, the reports to freeze, the accruals to review — each VERIFIED with evidence or WAIVED with its mandatory reason / بنود خطة الإقفال المرتبة: مطابقات تُتحقق خضراء وتقارير تُجمّد ومراجعات تستحق، وكل بند موثّق بدليل أو مُتنازل عنه بسبب إلزامي';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 146)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
