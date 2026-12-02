-- PHASE-054 (W-67 — T-01, dated 2026-12-02) ·
-- migration 0147 · THE TAX PROVISIONS + THE DECLARATIONS (X-01 + X-06 +
-- X-07): the corporate income tax provisioning per jurisdiction profile —
-- the computed bases over the GL with rate profiles sourced ONLY from the
-- verified compliance matrices (D-05's rate-honesty floor: the worksheet
-- mode for unverified jurisdictions, the posting refused with the typed
-- RATE_UNVERIFIED error — G-71's balanced accrual journals only through a
-- VERIFIED profile) + the declaration document family (CIT · ZAKAT · WHT ·
-- EXCISE · STAMP) with the filing workflow prepare → verify → file →
-- archive through the WorkflowGateway (the 052 chains — the approval gate
-- before filing) and INV-039's immutability once FILED.
--
--   §1 tax_provision_runs: the CIT provision run per (tenant, fiscal
--     period, jurisdiction) — ONE live run per period per jurisdiction
--     (the partial unique, the 0134 one-run-per-period precedent); the
--     rate + its source citation + the verification state (the
--     REQUIRES_VERIFICATION default — the matrices' own shipped state;
--     a profile turns VERIFIED only through the verification protocol
--     with its archived evidence — never a seed, never a guess); the
--     status ladder DRAFT → COMPUTED → POSTED with the posted-shape
--     floor (POSTED ⇔ journal_entry_id + the posted stamps together);
--     the G-71 posting rides the purpose-mapping machinery (the 053
--     substrate — never a parallel posting path).
--   §2 tax_provision_lines: the GL-derived base components — the
--     revenue/expense/deduction/adjustment lines computed over the
--     posting engine's own reads (the 053 dimension-aware surfaces
--     where configured), each line its account + its signed amount;
--     the ordered evidence of the computed base.
--   §3 tax_declarations: the declaration document family — the kind
--     vocabulary CIT/ZAKAT/WHT/EXCISE/STAMP; the filing ladder DRAFT →
--     PREPARED → VERIFIED → FILED → ARCHIVED (the prepare → verify →
--     file → archive workflow; the approval gate binds the
--     WorkflowGateway at the service); the INV-039 immutability floor
--     (once FILED or ARCHIVED the declaration is immutable — the
--     store-guard WHERE law + the service's typed refusal, the INV-037
--     two-floors precedent) + the filed-shape floor (FILED ⇔ filed_at +
--     filed_by + filing_reference together).
--
--   THE D-02 DISCLOSURE: the chain 146 → 147 · ENTITY_CATALOG 386 → 389
--   (THREE tables this slot) · the drift 380 unchanged (the keys land in
--   the grants block 0152 — the 0142 precedent: keys-seed-first, zero
--   routes before the service waves) · ROUTE_PERMISSIONS 1,333 unchanged.
--
--   Ledger-free by design (red line §6.3): the provisions post through
--   the ONE posting engine (the purpose-mapped accrual pair — G-71's
--   ΣDR = ΣCR through the engine's own verification loop); the registers
--   compute and record, never post by themselves.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The CIT provision runs (X-01 — one live run per period per jurisdiction).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tax_provision_runs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "run_no" text NOT NULL,
  "fiscal_period_id" uuid NOT NULL,
  "jurisdiction" char(2) NOT NULL,
  -- THE RATE PROFILE (D-05 — tenant data with source evidence, never a
  -- shipped fact; the percentage convention: 20.0000 = 20%).
  "rate" numeric(7,4) NOT NULL,
  "rate_source" text NOT NULL,
  "verification_status" text NOT NULL DEFAULT 'REQUIRES_VERIFICATION',
  "verified_at" timestamptz,
  "verified_by" uuid,
  "verification_evidence" text,
  -- THE COMPUTED BASE (the GL-derived figure the lines carry in detail).
  "computed_base" numeric(19,4) NOT NULL DEFAULT 0,
  "provision_amount" numeric(19,4) NOT NULL DEFAULT 0,
  -- THE LADDER: DRAFT → COMPUTED (the worksheet mode's own terminal for
  -- an unverified profile) → POSTED (refused at RATE_UNVERIFIED unless
  -- the profile is VERIFIED — the service floor).
  "status" text NOT NULL DEFAULT 'DRAFT',
  "journal_entry_id" uuid,
  "posted_at" timestamptz,
  "posted_by" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_tax_provision_runs PRIMARY KEY ("id"),
  CONSTRAINT uq_tax_provision_runs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tax_provision_runs_tenant_no UNIQUE ("tenant_id", "run_no"),
  CONSTRAINT ck_tax_provision_runs_status
    CHECK ("status" IN ('DRAFT', 'COMPUTED', 'POSTED')),
  -- THE POSTED FLOOR: the posted run carries its G-71 journal together
  -- with its posted stamps.
  CONSTRAINT ck_tax_provision_runs_posted_shape
    CHECK (
      "status" <> 'POSTED'
      OR ("journal_entry_id" IS NOT NULL AND "posted_at" IS NOT NULL
          AND "posted_by" IS NOT NULL)
    ),
  CONSTRAINT ck_tax_provision_runs_nonposted_shape
    CHECK (
      "status" = 'POSTED'
      OR ("journal_entry_id" IS NULL AND "posted_at" IS NULL AND "posted_by" IS NULL)
    ),
  -- THE VERIFIED-SHAPE FLOOR: a VERIFIED profile carries its evidence
  -- together (the archived official-source reference — the README §4
  -- protocol, RISK-005's own record shape).
  CONSTRAINT ck_tax_provision_runs_verified_shape
    CHECK (
      "verification_status" <> 'VERIFIED'
      OR ("verified_at" IS NOT NULL AND "verified_by" IS NOT NULL
          AND "verification_evidence" IS NOT NULL)
    ),
  CONSTRAINT ck_tax_provision_runs_unverified_shape
    CHECK (
      "verification_status" = 'VERIFIED'
      OR ("verified_at" IS NULL AND "verified_by" IS NULL
          AND "verification_evidence" IS NULL)
    ),
  CONSTRAINT ck_tax_provision_runs_verification_values
    CHECK ("verification_status" IN ('REQUIRES_VERIFICATION', 'VERIFIED')),
  CONSTRAINT ck_tax_provision_runs_rate_range
    CHECK ("rate" >= 0 AND "rate" <= 100),
  CONSTRAINT ck_tax_provision_runs_base_nonnegative
    CHECK ("computed_base" >= 0 AND "provision_amount" >= 0),
  CONSTRAINT fk_tax_provision_runs_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_tax_provision_runs_journal
    FOREIGN KEY ("journal_entry_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_tax_provision_runs_run_no_shape
    CHECK ("run_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_tax_provision_runs_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000),
  CONSTRAINT ck_tax_provision_runs_description_ar_length
    CHECK ("description_ar" IS NULL OR length("description_ar") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- ONE LIVE RUN per (tenant, period, jurisdiction): a second run is refused
-- while one stands un-posted (the 0134 partial-unique precedent).
CREATE UNIQUE INDEX IF NOT EXISTS uq_tax_provision_runs_tenant_period_live
  ON "tax_provision_runs" ("tenant_id", "fiscal_period_id", "jurisdiction")
  WHERE "status" <> 'POSTED';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tax_provision_runs_tenant_status_period
  ON "tax_provision_runs" ("tenant_id", "status", "fiscal_period_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The provision lines — the GL-derived base components (the ordered
--    evidence of the computed base).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tax_provision_lines" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "run_id" uuid NOT NULL,
  "line_no" integer NOT NULL,
  "component" text NOT NULL,
  "account_id" uuid NOT NULL,
  "description" text,
  "description_ar" text,
  -- THE SIGNED AMOUNT (the direction law: revenue components carry the
  -- sign of their contribution to the base — the service computes the
  -- base as the sum; the amount is the engine's own figure verbatim).
  "amount" numeric(19,4) NOT NULL,
  CONSTRAINT pk_tax_provision_lines PRIMARY KEY ("id"),
  CONSTRAINT uq_tax_provision_lines_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tax_provision_lines_run_line UNIQUE ("run_id", "line_no"),
  CONSTRAINT ck_tax_provision_lines_component
    CHECK ("component" IN ('REVENUE', 'EXPENSE', 'DEDUCTION', 'ADJUSTMENT')),
  CONSTRAINT ck_tax_provision_lines_line_no CHECK ("line_no" >= 1),
  CONSTRAINT ck_tax_provision_lines_amount_nonzero CHECK ("amount" <> 0),
  CONSTRAINT fk_tax_provision_lines_run
    FOREIGN KEY ("run_id", "tenant_id")
    REFERENCES "tax_provision_runs" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_tax_provision_lines_account
    FOREIGN KEY ("account_id", "tenant_id")
    REFERENCES "accounts" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_tax_provision_lines_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tax_provision_lines_tenant_run
  ON "tax_provision_lines" ("tenant_id", "run_id", "line_no");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The declarations (X-06 + X-07 — the non-VAT declaration documents).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tax_declarations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "declaration_no" text NOT NULL,
  "tax_kind" text NOT NULL,
  "jurisdiction" char(2) NOT NULL,
  "fiscal_period_id" uuid NOT NULL,
  -- THE ZAKAT WORKSHEET'S OWN FIGURES (X-06 — the base components, the
  -- adjustments, the final base) + the CIT/WHT/EXCISE/STAMP declarations'
  -- own computed figures (the kind's own worksheet figures — the engine
  -- computes, the declaration records).
  "base_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "adjustments_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "final_base_amount" numeric(19,4) NOT NULL DEFAULT 0,
  -- THE SOURCE LINK (the CIT declaration derives from a provision run;
  -- the WHT/EXCISE/STAMP kinds carry their own registers' links at the
  -- service layer — the declaration records its figures).
  "provision_run_id" uuid,
  -- THE FILING LADDER (X-07): DRAFT → PREPARED → VERIFIED → FILED →
  -- ARCHIVED (the prepare → verify → file → archive workflow; the
  -- approval gate binds the WorkflowGateway before the FILED hop).
  "status" text NOT NULL DEFAULT 'DRAFT',
  "filed_at" timestamptz,
  "filed_by" uuid,
  "filing_reference" text,
  "archived_at" timestamptz,
  "archived_by" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_tax_declarations PRIMARY KEY ("id"),
  CONSTRAINT uq_tax_declarations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_tax_declarations_tenant_no UNIQUE ("tenant_id", "declaration_no"),
  CONSTRAINT ck_tax_declarations_tax_kind
    CHECK ("tax_kind" IN ('CIT', 'ZAKAT', 'WHT', 'EXCISE', 'STAMP')),
  -- THE ONE-DECLARATION LAW: one live declaration per (tenant, period,
  -- jurisdiction, kind) — a re-file is the same declaration's own
  -- lifecycle, never a second row (the partial unique, the 0134
  -- precedent).
  CONSTRAINT ck_tax_declarations_status
    CHECK ("status" IN ('DRAFT', 'PREPARED', 'VERIFIED', 'FILED', 'ARCHIVED')),
  -- THE FILED FLOOR (INV-039's shape): FILED ⇔ the stamps + the filing
  -- reference together; the pre-filed states carry none.
  CONSTRAINT ck_tax_declarations_filed_shape
    CHECK (
      "status" NOT IN ('FILED', 'ARCHIVED')
      OR ("filed_at" IS NOT NULL AND "filed_by" IS NOT NULL
          AND "filing_reference" IS NOT NULL)
    ),
  CONSTRAINT ck_tax_declarations_prefiled_shape
    CHECK (
      "status" IN ('FILED', 'ARCHIVED')
      OR ("filed_at" IS NULL AND "filed_by" IS NULL AND "filing_reference" IS NULL)
    ),
  -- THE ARCHIVED FLOOR: ARCHIVED carries its own stamps.
  CONSTRAINT ck_tax_declarations_archived_shape
    CHECK (
      "status" <> 'ARCHIVED'
      OR ("archived_at" IS NOT NULL AND "archived_by" IS NOT NULL)
    ),
  CONSTRAINT ck_tax_declarations_cit_run_link
    CHECK (
      "tax_kind" <> 'CIT'
      OR "provision_run_id" IS NOT NULL
    ),
  CONSTRAINT fk_tax_declarations_period
    FOREIGN KEY ("fiscal_period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_tax_declarations_provision_run
    FOREIGN KEY ("provision_run_id", "tenant_id")
    REFERENCES "tax_provision_runs" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_tax_declarations_no_shape
    CHECK ("declaration_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_tax_declarations_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000),
  CONSTRAINT ck_tax_declarations_description_ar_length
    CHECK ("description_ar" IS NULL OR length("description_ar") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_tax_declarations_tenant_period_kind_live
  ON "tax_declarations" ("tenant_id", "fiscal_period_id", "jurisdiction", "tax_kind")
  WHERE "status" <> 'ARCHIVED';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_tax_declarations_tenant_status_kind
  ON "tax_declarations" ("tenant_id", "status", "tax_kind");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over all three tables.
--> statement-breakpoint
ALTER TABLE "tax_provision_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tax_provision_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tax_provision_runs"');
--> statement-breakpoint
ALTER TABLE "tax_provision_lines" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tax_provision_lines" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tax_provision_lines"');
--> statement-breakpoint
ALTER TABLE "tax_declarations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tax_declarations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tax_declarations"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tax_provision_runs', 'tax_provision_lines', 'tax_declarations'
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
-- 5. Grants — the evidence discipline (no DELETE on any of the three).
--> statement-breakpoint
REVOKE ALL ON "tax_provision_runs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tax_provision_runs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tax_provision_runs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tax_provision_runs" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "tax_provision_lines" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tax_provision_lines" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tax_provision_lines" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tax_provision_lines" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "tax_declarations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "tax_declarations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tax_declarations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tax_declarations" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "tax_provision_runs" IS 'PHASE-054 (W-67, T-01/T-03, X-01): the CIT provision run per jurisdiction — the rate profile sourced ONLY from the verified compliance matrices with the worksheet mode refusing to post an unverified profile (REQUIRES_VERIFICATION honored, zero fabricated rates) / دورة احتياطي ضريبة أرباح الشركات لكل ولاية: نسبة من مصدر موثّق فقط، ووضع ورقة العمل يرفض الترحيل قبل التحقق';

--> statement-breakpoint
COMMENT ON TABLE "tax_provision_lines" IS 'PHASE-054 (W-67, T-01/T-03, X-01): the GL-derived base components of a provision run — the ordered evidence of the computed base over the posting engine''s own reads / مكوّنات وعاء الاحتساب المشتقة من الأستاذ العام: الدليل المرتب لأرقام الوعاء من قراءات محرك الترحيل نفسه';

--> statement-breakpoint
COMMENT ON TABLE "tax_declarations" IS 'PHASE-054 (W-67, T-01/T-04, X-06/X-07): the non-VAT declaration documents (CIT/ZAKAT/WHT/EXCISE/STAMP) with the filing workflow prepare → verify → file → archive and INV-039''s immutability once filed / مستندات الإقرارات غير المتعلقة بالقيمة المضافة مع دورة التقديم والتحقق والإيداع والأرشفة وثبات الإقرار بعد الإيداع';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 147)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
