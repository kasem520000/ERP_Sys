-- PHASE-066 (W-286 — T-01, CR-42, dated 2026-12-18) ·
-- migration 0251 · THE GOING-CONCERN SLOT (the master plan's D-01
-- shape + D-02/D-16 floors; the 0236 table-migration precedent): the
-- ONE assessment register of the IFRS Advanced Compliance I family
-- (CR-42 — the IAS 1 going-concern assessment integrated into period
-- close; L2-19):
--
--   §1 going_concern_assessments (TENANT-SCOPED, D-02/D-16 — the
--     structured assessment template at period close): ONE assessment
--     per (tenant, fiscal period) — the indicator checklist (the
--     standard's own criteria as the jsonb framework, never
--     auto-scored numbers), the management evaluation record (the
--     bilingual free-text evaluation — drafting surface content, never
--     an auto-generated number, the D-05 law), the evidence jsonb (the
--     attachment refs + the PHASE-053 cash-flow-forecast links), the
--     conclusion ladder (GOING_CONCERN / MATERIAL_UNCERTAINTY — the
--     material-uncertainty verdict surfaces the disclosure draft in
--     the pack), the disclosure draft surface (bilingual content), and
--     the risk-register link (the PHASE-058 L1-18 rows — the
--     assessment result links to the register, D-16).
--
--   THE D-01 DISCLOSURE: the chain 250 → 251 · ENTITY_CATALOG 512 →
--   513 (ONE table this slot; the phase's ELEVEN together: 504 → 515)
--   · TENANT_TABLES_REGISTRY 474 → 475 this slot (→ 477 at the phase)
--   · the permissions drift 483 UNCHANGED this slot (the ELEVEN ifrs
--   keys land in 0253 — the grants ALWAYS last) · ROUTE_PERMISSIONS
--   1,822 UNCHANGED (keys-seed-first).
--
--   THE CLOSE INTEGRATION (the phase doc §2.8): the assessment rides
--   the period-close checklist surface at the W-293 service wave —
--   this slot ships the register only; NO journal contact, NO ledger,
--   NO goldens (the going-concern conclusion is a disclosure input,
--   never a posting).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. going_concern_assessments (D-02/D-16 — the structured assessment
--    at period close: the indicator checklist + the management
--    evaluation + the evidence attachments + the conclusion ladder +
--    the disclosure draft + the risk-register link; ONE per period).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "going_concern_assessments" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "period_id" uuid NOT NULL,
  "indicator_checklist" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "management_evaluation" text NOT NULL,
  "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "conclusion" varchar(30) NOT NULL,
  "disclosure_draft" text,
  "risk_register_link" text,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_going_concern_assessments PRIMARY KEY ("id"),
  CONSTRAINT uq_going_concern_assessments_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_going_concern_assessments_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT uq_going_concern_assessments_tenant_period UNIQUE ("tenant_id", "period_id"),
  CONSTRAINT fk_going_concern_assessments_period FOREIGN KEY ("period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_going_concern_assessments_conclusion_values
    CHECK ("conclusion" IN ('GOING_CONCERN', 'MATERIAL_UNCERTAINTY')),
  CONSTRAINT ck_going_concern_assessments_status_values
    CHECK ("status" IN ('DRAFT', 'COMPLETED', 'RETIRED')),
  CONSTRAINT ck_going_concern_assessments_disclosure_shape
    CHECK ("conclusion" <> 'MATERIAL_UNCERTAINTY' OR "disclosure_draft" IS NOT NULL)
);

--> statement-breakpoint
-- The close board probe (the tenant's assessments by status — the
-- period-close checklist's own surface, W-293).
CREATE INDEX IF NOT EXISTS ix_going_concern_assessments_tenant_status
  ON "going_concern_assessments" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. RLS — the D-02 tenant-plane law (the 0200 §2 precedent verbatim:
--    ENABLE + FORCE + apply_tenant_policy + the purge-path guards).
--> statement-breakpoint
ALTER TABLE "going_concern_assessments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "going_concern_assessments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"going_concern_assessments"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'going_concern_assessments'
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
-- 3. Grants — the standing house discipline (the 0233/0236 shape): the
--    register carries S/I/U (the assessment is drafted then completed —
--    the RETIRED terminal is an UPDATE, never a delete; the D-03
--    register law); NO app-role DELETE; read to erp_readonly +
--    erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "going_concern_assessments" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "going_concern_assessments" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "going_concern_assessments" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "going_concern_assessments" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "going_concern_assessments" IS 'PHASE-066 (W-286, T-01, D-02/D-16; CR-42): the IAS 1 going-concern assessment at period close — ONE per (tenant, fiscal period): the indicator checklist, the management evaluation with evidence attachments (the 053 cash-flow-forecast links), the conclusion ladder (the material-uncertainty verdict surfaces the disclosure draft), and the 058 risk-register link; drafting content, never an auto-generated number / تقييم افتراض الاستمرارية عند الإقفال: قائمة المؤشرات وتقييم الإدارة بالأدلة والروابط، والخلاصة تظهر مسودة الإفصاح عند الشك الجوهري';
--> statement-breakpoint
COMMENT ON COLUMN "going_concern_assessments"."evidence" IS 'the evidence attachments + the 053 cash-flow-forecast links (D-16 — the assessment is the tenant''s own documented evaluation, never a fabricated scenario)';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 251)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
