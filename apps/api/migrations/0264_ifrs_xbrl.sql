-- PHASE-067 (W-302 — T-01, CR-43, dated 2026-12-19) ·
-- migration 0264 · THE IFRS XBRL-FAMILY SLOT + THE GROUP_ENTITIES
-- OWNERSHIP ADDITIVE COLUMNS (the master plan's D-01 shape + D-02/D-03/
-- D-05/D-09/D-10 floors; the 0260…0263 table-migration precedent + the
-- 0250 §4 additive-columns precedent): the TWO L2-18 XBRL tables over
-- the shipped statement engine + the IFRS 10/IFRS 3 ownership register
-- extension (L2-16):
--
--   §1 xbrl_mappings (TENANT-SCOPED, D-02 — the taxonomy mapping
--     layer): the statement line → taxonomy concept register — the
--     statement key + the line key (the shipped statement engine's
--     own coordinates) → the taxonomy + the concept (the
--     taxonomy-versioned mapping), bilingual labels, ONE mapping per
--     (tenant, statement, line) — the unmapped line is the export's
--     own typed failure (D-09: unmapped/failing facts block the
--     export); the RETIRED terminal as an UPDATE.
--   §2 xbrl_tagged_facts (TENANT-SCOPED, APPEND-ONLY — the D-03
--     fact-ledger law + the D-02 "tagged-fact run artifact"): one
--     row per tagged-fact generation run over the statutory
--     statements — the period + the taxonomy, the generated fact set
--     (the tagged facts jsonb), the validation report listing EVERY
--     failure (the unmapped + the failing facts with their typed
--     errors), and the export gate's own shape: COMPLETED ⇔ zero
--     unmapped + zero failing (the D-09/BR-116 law: the export
--     BLOCKS on validation failure — a REFUSED row carries its
--     failure counts, never a silent partial export); a run row is a
--     fact, re-runs are NEW rows; INSERT + SELECT only.
--   §3 THE GROUP_ENTITIES OWNERSHIP ADDITIVE COLUMNS (D-10 — the
--     NCI presentation register over the PHASE-034 machinery, the
--     0250 assets-additive precedent verbatim: ADDITIVE columns on
--     the EXISTING 0041 register, never a parallel register, never a
--     destructive ALTER): nci_percentage (NULL = not yet formalized
--     — the 067 W-310 register act records it; NEVER defaulted to a
--     fabricated zero) + ownership_evidence (the D-05 source
--     citation backing the ownership/NCI figures) +
--     ownership_formalized_at (the register act's own stamp). ZERO
--     data change to existing rows (all three columns land NULL);
--     ownership_percent stays the single ownership source (DR-006
--     presentation-only — no waterfall automation).
--
--   THE D-01 DISCLOSURE: the chain 263 → 264 · ENTITY_CATALOG 526 →
--   528 (TWO tables this slot; the phase's ELEVEN together: 517 →
--   528 — the group_entities additive columns extend an EXISTING
--   row, never a new catalog row) · TENANT_TABLES_REGISTRY 488 →
--   490 this slot (the phase's band; the claim chain) · the
--   permissions drift 494 UNCHANGED this slot (the NINE ifrs keys
--   land in 0265) · ROUTE_PERMISSIONS 1,907 UNCHANGED
--   (keys-seed-first).
--
--   THE EXPORT GATE (D-09): the XBRL export surface registers with
--   the export wizard at W-311 (the 054 SAF-T precedent — never a
--   second export surface); the validation report lists every
--   failure, and the export refuses past a failing validation — the
--   BR-116 anchor landing with the W-311 writer.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. xbrl_mappings (D-02 — the taxonomy mapping layer over the shipped
--    statement engine: the statement line → taxonomy concept register;
--    ONE mapping per (tenant, statement, line) — the unmapped line is
--    the export's own typed failure).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "xbrl_mappings" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "statement_key" varchar(60) NOT NULL,
  "line_key" varchar(120) NOT NULL,
  "taxonomy" varchar(120) NOT NULL,
  "concept" varchar(200) NOT NULL,
  "label" varchar(300),
  "label_ar" varchar(300),
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_xbrl_mappings PRIMARY KEY ("id"),
  CONSTRAINT uq_xbrl_mappings_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_xbrl_mappings_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT uq_xbrl_mappings_tenant_statement_line
    UNIQUE ("tenant_id", "statement_key", "line_key"),
  CONSTRAINT ck_xbrl_mappings_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RETIRED'))
);

--> statement-breakpoint
-- The mapping board probe (the tenant's mappings by statement + status
-- — the coverage board + the unmapped-line watch, W-311).
CREATE INDEX IF NOT EXISTS ix_xbrl_mappings_tenant_statement_status
  ON "xbrl_mappings" ("tenant_id", "statement_key", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. xbrl_tagged_facts (D-03/D-09 — THE APPEND-ONLY TAGGED-FACT RUN
--    ARTIFACT): one row per generation run — the period + the
--    taxonomy, the generated tagged-fact set, and the validation
--    report listing EVERY failure; the export gate's own shape:
--    COMPLETED ⇔ zero unmapped + zero failing (the export BLOCKS on
--    validation failure — a REFUSED row carries its failure counts,
--    never a silent partial export); a run row is a fact; INSERT +
--    SELECT only.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "xbrl_tagged_facts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "period_id" uuid NOT NULL,
  "statement_key" varchar(60) NOT NULL,
  "taxonomy" varchar(120) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  "unmapped_count" integer NOT NULL DEFAULT 0,
  "failed_count" integer NOT NULL DEFAULT 0,
  "facts" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "validation_report" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT pk_xbrl_tagged_facts PRIMARY KEY ("id"),
  CONSTRAINT uq_xbrl_tagged_facts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_xbrl_tagged_facts_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_xbrl_tagged_facts_period FOREIGN KEY ("period_id", "tenant_id")
    REFERENCES "fiscal_periods" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_xbrl_tagged_facts_status_values
    CHECK ("status" IN ('DRAFT', 'COMPLETED', 'REFUSED')),
  CONSTRAINT ck_xbrl_tagged_facts_counts_nonnegative
    CHECK ("unmapped_count" >= 0 AND "failed_count" >= 0),
  CONSTRAINT ck_xbrl_tagged_facts_export_gate_shape
    CHECK (
      ("status" = 'COMPLETED' AND "unmapped_count" = 0 AND "failed_count" = 0)
      OR ("status" <> 'COMPLETED')
    )
);

--> statement-breakpoint
-- The run-history fold probe (the tenant's tagging runs, time-ordered
-- — the validation-report board + the export wizard's own source).
CREATE INDEX IF NOT EXISTS ix_xbrl_tagged_facts_tenant_period
  ON "xbrl_tagged_facts" ("tenant_id", "period_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE GROUP_ENTITIES OWNERSHIP ADDITIVE COLUMNS (D-10 — the 0250
--    assets-additive precedent: ADDITIVE columns on the EXISTING 0041
--    register, never a parallel register; ZERO data change to existing
--    rows — all three columns land NULL, the honest not-yet-formalized
--    state; the W-310 NCI register act records them, never a default).
--> statement-breakpoint
ALTER TABLE "group_entities" ADD COLUMN IF NOT EXISTS "nci_percentage" numeric(7,4);
--> statement-breakpoint
ALTER TABLE "group_entities" ADD COLUMN IF NOT EXISTS "ownership_evidence" text;
--> statement-breakpoint
ALTER TABLE "group_entities" ADD COLUMN IF NOT EXISTS "ownership_formalized_at" timestamptz;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_group_entities_nci_band'
  ) THEN
    ALTER TABLE "group_entities" ADD CONSTRAINT ck_group_entities_nci_band
      CHECK ("nci_percentage" IS NULL
        OR ("nci_percentage" >= 0 AND "nci_percentage" <= 100));
  END IF;
END $$;
--> statement-breakpoint
-- The NCI presentation probe (the formalized ownership register walk —
-- the consolidated-statement split's own anchor, W-310).
CREATE INDEX IF NOT EXISTS ix_group_entities_tenant_nci
  ON "group_entities" ("tenant_id", "nci_percentage")
  WHERE "nci_percentage" IS NOT NULL;

--> statement-breakpoint
COMMENT ON COLUMN "group_entities"."nci_percentage" IS 'PHASE-067 (W-302, T-01; IFRS 10/IFRS 3, D-10): the non-controlling-interest percentage — the NCI presentation register''s own record; NULL = not yet formalized (the honest neutral — NEVER a fabricated zero; the W-310 register act records it consistent with ownership_percent, the single ownership source per DR-006) / نسبة الحصص غير المسيطرة: تسجل عند التوثيق، والفراغ يعني لم توثق بعد';
--> statement-breakpoint
COMMENT ON COLUMN "group_entities"."ownership_evidence" IS 'PHASE-067 (W-302, T-01; D-05): the source citation backing the recorded ownership/NCI figures (the REQUIRES_VERIFICATION discipline — the register act refuses without it) / دليل مصدر نسبة الملكية الموثقة شرط للتوثيق';
--> statement-breakpoint
COMMENT ON COLUMN "group_entities"."ownership_formalized_at" IS 'PHASE-067 (W-302, T-01; D-10): the NCI register act''s own stamp — when the ownership split was formalized for presentation (NULL = not yet formalized) / ختم توثيق انقسام الملكية للعرض، والفراغ يعني لم يوثق بعد';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the D-02 tenant-plane law: BOTH XBRL registers are the
--    tenant's own compliance data (the 0200 §2 precedent verbatim; the
--    group_entities row is ALREADY tenant-isolated at 0041 — the
--    additive columns inherit its standing policy, never a second
--    policy). NO platform-plane register this phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "xbrl_mappings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "xbrl_mappings" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"xbrl_mappings"');
--> statement-breakpoint
ALTER TABLE "xbrl_tagged_facts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "xbrl_tagged_facts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"xbrl_tagged_facts"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'xbrl_mappings',
    'xbrl_tagged_facts'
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
-- 5. Grants — the standing house discipline (the 0249…0263 shape): the
--    mapping register carries S/I/U (the RETIRED terminal is an
--    UPDATE, never a delete); the tagged-fact run artifact carries
--    INSERT + SELECT ONLY (the append-only fact ledger); NO app-role
--    DELETE anywhere; read to erp_readonly + erp_definer. The
--    group_entities columns inherit the standing 0041 table grants
--    (column-level grants are NEVER re-issued — the additive floor).
--> statement-breakpoint
REVOKE ALL ON "xbrl_mappings", "xbrl_tagged_facts" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "xbrl_mappings" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "xbrl_tagged_facts" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "xbrl_mappings", "xbrl_tagged_facts" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "xbrl_mappings", "xbrl_tagged_facts" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "xbrl_mappings" IS 'PHASE-067 (W-302, T-01, D-02/D-09; CR-43): the XBRL taxonomy mapping layer — the statement line → taxonomy concept register over the shipped statement engine, ONE mapping per (tenant, statement, line); the unmapped line is the export''s own typed failure / طبقة ربط مفاهيم XBRL: ربط بنود القوائم بمفاهيم التصنيف، وربط واحد لكل بند، والبند غير المرتبط رفض مطبوع للتصدير';
--> statement-breakpoint
COMMENT ON TABLE "xbrl_tagged_facts" IS 'PHASE-067 (W-302, T-01, D-03/D-09; CR-43): the append-only XBRL tagged-fact run artifact — one row per generation run: the period + taxonomy, the tagged fact set, and the validation report listing every failure; the export gate: COMPLETED ⇔ zero unmapped + zero failing (the export blocks on validation failure, never a silent partial export) / سجل الحقائق الموسومة الملحق فقط: تشغيل لكل صف بالموقع والمفاهيم والتقرير المفصل لكل فشل، والتصدير يحجب عند أي فشل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 264)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
