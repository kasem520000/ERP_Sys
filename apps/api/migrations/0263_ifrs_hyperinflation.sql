-- PHASE-067 (W-302 — T-01, CR-43, dated 2026-12-19) ·
-- migration 0263 · THE IFRS HYPERINFLATION-FAMILY SLOT (the master
-- plan's D-01 shape + D-02/D-03/D-05/D-08 floors; the 0260/0261/0262
-- table-migration precedent): the TWO IAS 29 tables (L2-10 — the
-- index register + the restatement run mode):
--
--   §1 inflation_indices (TENANT-SCOPED, D-05/D-08 — the index series
--     register): the per-economy price-index series (the currency +
--     the basis + the observations jsonb — the period → index-value
--     map the restatement consumes), the OFFICIAL DESIGNATION
--     EVIDENCE as a NOT-NULL column (the D-08 REQUIRES_VERIFICATION
--     law at the schema floor: no series without its cited official
--     designation of the hyperinflationary economy — no tenant is
--     flagged by guesswork) + the NOT-NULL series source evidence
--     (the official statistics citation — the D-05 worksheet law,
--     the ecl_rates class), and the RETIRED terminal as an UPDATE.
--   §2 hyperinflation_runs (TENANT-SCOPED, APPEND-ONLY — the D-03
--     fact ledger law): the restatement run register — one row per
--     bounded restatement run for a designated group entity: the
--     designated entity + the index version consumed (the
--     restatement_snapshot as taken at run time), the index-
--     restated statements + the net-monetary-position gain/loss
--     (the G-88 posting rides the engine), the COMPLETED ⇔
--     journal shape, and the REFUSED row (the D-08 typed refusal:
--     the run mode REFUSES without the verified designation — the
--     BR-115 anchor, the ecl_runs refusal class); a run row is a
--     fact, re-runs are NEW rows; INSERT + SELECT only.
--
--   THE D-01 DISCLOSURE: the chain 262 → 263 · ENTITY_CATALOG 524 →
--   526 (TWO tables this slot; the phase's ELEVEN together: 517 →
--   528) · TENANT_TABLES_REGISTRY 486 → 488 this slot (→ 490 at the
--   phase, the claim chain) · the permissions drift 494 UNCHANGED
--   this slot (the NINE ifrs keys land in 0265) · ROUTE_PERMISSIONS
--   1,907 UNCHANGED (keys-seed-first).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): the restatement postings —
--   the index restatement of the historical-cost statements + the
--   net-monetary-position gain/loss (G-88) — ride the EXISTING
--   posting engine through the journal_id link; NEVER a direct
--   journal INSERT. THE DESIGNATION GATE (D-08): the W-309 service
--   refuses to activate the restatement mode for an entity without
--   a designated index series for its functional-currency economy —
--   the typed refusal, never a guesswork flag.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. inflation_indices (D-05/D-08 — the IAS 29 index series register:
--    the per-economy price-index series with the OFFICIAL DESIGNATION
--    EVIDENCE as a NOT-NULL column — no series without its cited
--    designation (no tenant flagged by guesswork) — and the NOT-NULL
--    official-statistics source for the observations themselves).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inflation_indices" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "name" varchar(160) NOT NULL,
  "name_ar" varchar(160),
  "currency_code" varchar(3) NOT NULL,
  "basis" varchar(160) NOT NULL,
  "observations" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "designation_evidence" text NOT NULL,
  "source_evidence" text NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_inflation_indices PRIMARY KEY ("id"),
  CONSTRAINT uq_inflation_indices_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_inflation_indices_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_inflation_indices_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RETIRED'))
);

--> statement-breakpoint
-- The index board probe (the tenant's index series by currency +
-- status — the designation gate's own lookup, W-309).
CREATE INDEX IF NOT EXISTS ix_inflation_indices_tenant_currency_status
  ON "inflation_indices" ("tenant_id", "currency_code", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. hyperinflation_runs (D-03/D-08 — THE APPEND-ONLY RESTATEMENT RUN
--    REGISTER, the spec §2.5's own "restatement run mode"): one row
--    per bounded run for a designated group entity — the entity + the
--    index version consumed with its snapshot as taken at run time,
--    the net-monetary-position exposure + gain/loss, the COMPLETED ⇔
--    journal shape (the G-88 posting rides the engine), and the
--    REFUSED row for the D-08 typed refusal (no verified designation
--    → the run mode refuses); a run row is a fact, re-runs are NEW
--    rows; INSERT + SELECT only.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hyperinflation_runs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "entity_id" uuid NOT NULL,
  "index_id" uuid NOT NULL,
  "as_of" date NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  "net_monetary_exposure" numeric(19,4) NOT NULL DEFAULT 0,
  "net_monetary_gain_loss" numeric(19,4) NOT NULL DEFAULT 0,
  "journal_id" uuid,
  "restatement_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "results" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT pk_hyperinflation_runs PRIMARY KEY ("id"),
  CONSTRAINT uq_hyperinflation_runs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_hyperinflation_runs_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_hyperinflation_runs_entity FOREIGN KEY ("entity_id", "tenant_id")
    REFERENCES "group_entities" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_hyperinflation_runs_index FOREIGN KEY ("index_id", "tenant_id")
    REFERENCES "inflation_indices" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_hyperinflation_runs_journal FOREIGN KEY ("journal_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_hyperinflation_runs_status_values
    CHECK ("status" IN ('DRAFT', 'COMPLETED', 'REFUSED')),
  CONSTRAINT ck_hyperinflation_runs_journal_shape
    CHECK (("status" = 'COMPLETED' AND "journal_id" IS NOT NULL)
        OR ("status" <> 'COMPLETED' AND "journal_id" IS NULL)),
  CONSTRAINT ck_hyperinflation_runs_refused_shape
    CHECK (
      ("status" <> 'REFUSED')
      OR ("journal_id" IS NULL AND "net_monetary_gain_loss" = 0)
    )
);

--> statement-breakpoint
-- The run-history fold probe (the tenant's restatement runs, time-
-- ordered — the bounded-run board + the disclosure's own source).
CREATE INDEX IF NOT EXISTS ix_hyperinflation_runs_tenant_asof
  ON "hyperinflation_runs" ("tenant_id", "as_of", "status");

--> statement-breakpoint
-- The designated-entity probe (the entity's own run history — the
-- designation-gate walkthrough's own axis).
CREATE INDEX IF NOT EXISTS ix_hyperinflation_runs_tenant_entity
  ON "hyperinflation_runs" ("tenant_id", "entity_id", "as_of");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the D-02 tenant-plane law: BOTH registers are the tenant's
--    own compliance data (the 0200 §2 precedent verbatim). NO
--    platform-plane register this phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "inflation_indices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "inflation_indices" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"inflation_indices"');
--> statement-breakpoint
ALTER TABLE "hyperinflation_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "hyperinflation_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"hyperinflation_runs"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'inflation_indices',
    'hyperinflation_runs'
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
-- 4. Grants — the standing house discipline (the 0249…0262 shape): the
--    index register carries S/I/U (the RETIRED terminal is an
--    UPDATE, never a delete); the run ledger carries INSERT + SELECT
--    ONLY (the append-only fact ledger); NO app-role DELETE anywhere;
--    read to erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "inflation_indices", "hyperinflation_runs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "inflation_indices" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "hyperinflation_runs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "inflation_indices", "hyperinflation_runs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "inflation_indices", "hyperinflation_runs" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "inflation_indices" IS 'PHASE-067 (W-302, T-01, D-05/D-08; CR-43): the IAS 29 inflation-index series register — the per-economy price-index series with the official designation evidence as a NOT-NULL citation (no series without its cited designation — no tenant flagged by guesswork) and the official-statistics source for every observation / سجل سلاسل مؤشرات التضخم: السلسلة لكل اقتصاد بدليل التصنيف الرسمي الملزم ومصدر إحصائي موثق لكل قيمة';
--> statement-breakpoint
COMMENT ON TABLE "hyperinflation_runs" IS 'PHASE-067 (W-302, T-01, D-03/D-08; CR-43): the append-only IAS 29 restatement run register — one row per bounded run for a designated group entity: the index version consumed with its snapshot, the index-restated statements and the net-monetary-position gain/loss posting (the engine link, COMPLETED ⇔ journal), and the REFUSED row when the designation gate refuses (no verified designation — the typed refusal) / سجل تشغيلات إعادة العرض الملحق فقط: تشغيل محدود لكل كيان موثق التصنيف، بلقطة الفهرس والقوائم المعاد عرضها وربح أو خسارة المركز النقدي بقيد المحرك، وصف الرفض المطبوع عند غياب التصنيف';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 263)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
