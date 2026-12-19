-- PHASE-067 (W-302 — T-01, CR-43, dated 2026-12-19) ·
-- migration 0260 · THE IFRS COMBINATION-FAMILY SLOT (the master plan's
-- D-01 shape + D-02/D-03/D-05/D-07/D-10 floors; the 0249 table-migration
-- precedent): the TWO IFRS 3 business-combination tables (L2-06 — the
-- transaction side; 066 shipped L2-05 the measurement side):
--
--   §1 business_combinations (TENANT-SCOPED, D-02/D-05 — the IFRS 3
--     acquisition register): the acquirer + acquiree as group-entity
--     refs (the 034 machinery's own members — the consolidation entry
--     extends it additively, D-10), the acquisition date, the
--     consideration breakdown (cash + equity instruments issued +
--     other assets) with the CONTINGENT CONSIDERATION fields per the
--     spec §2.1 (the acquisition-date fair value + the IFRS 3.32
--     classification ladder LIABILITY/EQUITY — the equity class is
--     NEVER remeasured after acquisition; the P&L class remeasures at
--     W-305), the NCI percentage at acquisition + the PARTIAL/FULL
--     goodwill-method election (partial goodwill consistent with the
--     066 register, D-07/D-10), the NOT-NULL source evidence (the
--     D-05 REQUIRES_VERIFICATION law: no combination without its
--     cited acquisition agreement), the SoD approval pair (the
--     ifrs.combinations.approve authority — the approver ≠ the author
--     class, the 066 CGU-gate precedent), and the posting links (the
--     engine journal + the goodwill record the W-304 act creates —
--     the D-07 landing zone populated, never re-shaped).
--   §2 ppa_allocations (TENANT-SCOPED, APPEND-ONLY — the D-03 fact
--     ledger law): the PPA worksheet lines — the identifiable asset/
--     liability at fair value (vs the acquiree's carrying amount),
--     every fair value carrying its NOT-NULL source evidence (the
--     D-05 worksheet law at the schema floor, the strongest form —
--     the ecl_rates/BR-113 class), and the correction model of the
--     ledger: an ORIGINAL line is a fact; a correction is a REVERSAL
--     row referencing the line it negates + the corrected ORIGINAL —
--     corrections are reversing movements, never edits (the
--     no-last-write-wins law; the provision_movements class). The
--     net identifiable assets are a SUM over the ledger, never a
--     mutated column; INSERT + SELECT only.
--
--   THE D-01 DISCLOSURE: the chain 259 → 260 · ENTITY_CATALOG 517 →
--   519 (TWO tables this slot; the phase's ELEVEN together: 517 →
--   528) · TENANT_TABLES_REGISTRY 479 → 481 this slot (→ 490 at the
--   phase, the claim chain — the raw 480 offset disclosed at the 066
--   W-291, never renumbered post-hoc) · the permissions drift 494
--   UNCHANGED this slot (the NINE ifrs keys land in 0265 — the
--   grants ALWAYS last, the 0215/0228/0231/0234/0239/0253 precedent)
--   · ROUTE_PERMISSIONS 1,907 UNCHANGED (keys-seed-first — the 0169
--   §3 precedent: zero routes before the service waves).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): every combination posting —
--   the consideration → net identifiable assets → goodwill / bargain-
--   purchase gain entry (the G-85 shape) + the consolidation entry —
--   rides the EXISTING posting engine through the journal_id link;
--   NEVER a direct journal INSERT (the golden's canon row landing at
--   the W-314 writer). The PPA completeness law (BR-114) is the W-304
--   engine's own typed refusal: the combination journal balances
--   only against a COMPLETE allocation — no partial combinations.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. business_combinations (D-02/D-05 — the IFRS 3 acquisition register:
--    the consideration breakdown with the contingent-consideration fields
--    per the spec §2.1, the SoD approval pair, and the D-07/D-10 posting
--    links; the source evidence is NOT NULL — no combination without its
--    cited agreement).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "business_combinations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "acquirer_entity_id" uuid NOT NULL,
  "acquiree_entity_id" uuid NOT NULL,
  "acquisition_date" date NOT NULL,
  "description" text NOT NULL,
  "cash_consideration" numeric(19,4) NOT NULL DEFAULT 0,
  "equity_consideration" numeric(19,4) NOT NULL DEFAULT 0,
  "other_consideration" numeric(19,4) NOT NULL DEFAULT 0,
  "contingent_consideration_fv" numeric(19,4) NOT NULL DEFAULT 0,
  "contingent_class" varchar(20),
  "contingent_evidence" text,
  "currency_code" varchar(3) NOT NULL,
  "nci_percentage_at_acquisition" numeric(5,2),
  "goodwill_method" varchar(20),
  "source_evidence" text NOT NULL,
  "approved_by" uuid,
  "approved_at" timestamptz,
  "journal_id" uuid,
  "goodwill_record_id" uuid,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_business_combinations PRIMARY KEY ("id"),
  CONSTRAINT uq_business_combinations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_business_combinations_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_business_combinations_acquirer FOREIGN KEY ("acquirer_entity_id", "tenant_id")
    REFERENCES "group_entities" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_business_combinations_acquiree FOREIGN KEY ("acquiree_entity_id", "tenant_id")
    REFERENCES "group_entities" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_business_combinations_journal FOREIGN KEY ("journal_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_business_combinations_goodwill FOREIGN KEY ("goodwill_record_id", "tenant_id")
    REFERENCES "goodwill_records" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_business_combinations_status_values
    CHECK ("status" IN ('DRAFT', 'APPROVED', 'COMPLETED', 'RETIRED')),
  CONSTRAINT ck_business_combinations_approval_pair
    CHECK (("approved_by" IS NULL) = ("approved_at" IS NULL)),
  CONSTRAINT ck_business_combinations_distinct_parties
    CHECK ("acquirer_entity_id" <> "acquiree_entity_id"),
  CONSTRAINT ck_business_combinations_amounts_nonnegative
    CHECK (
      "cash_consideration" >= 0
      AND "equity_consideration" >= 0
      AND "other_consideration" >= 0
      AND "contingent_consideration_fv" >= 0
    ),
  CONSTRAINT ck_business_combinations_contingent_class_values
    CHECK ("contingent_class" IS NULL OR "contingent_class" IN ('LIABILITY', 'EQUITY')),
  CONSTRAINT ck_business_combinations_contingent_shape
    CHECK (
      ("contingent_consideration_fv" = 0)
      OR ("contingent_class" IS NOT NULL AND "contingent_evidence" IS NOT NULL)
    ),
  CONSTRAINT ck_business_combinations_nci_band
    CHECK (
      "nci_percentage_at_acquisition" IS NULL
      OR ("nci_percentage_at_acquisition" >= 0 AND "nci_percentage_at_acquisition" <= 100)
    ),
  CONSTRAINT ck_business_combinations_goodwill_method_values
    CHECK ("goodwill_method" IS NULL OR "goodwill_method" IN ('PARTIAL', 'FULL')),
  CONSTRAINT ck_business_combinations_method_required_with_nci
    CHECK (
      ("nci_percentage_at_acquisition" IS NULL OR "nci_percentage_at_acquisition" = 0)
      OR "goodwill_method" IS NOT NULL
    )
);

--> statement-breakpoint
-- The combination board probe (the tenant's combinations by status — the
-- console listing + the approval watch list, W-303).
CREATE INDEX IF NOT EXISTS ix_business_combinations_tenant_status
  ON "business_combinations" ("tenant_id", "status");

--> statement-breakpoint
-- The member-consolidation probe (the combinations per group entity —
-- the NCI presentation + the consolidation-entry derivation walk).
CREATE INDEX IF NOT EXISTS ix_business_combinations_tenant_parties
  ON "business_combinations" ("tenant_id", "acquirer_entity_id", "acquiree_entity_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. ppa_allocations (D-03 — THE APPEND-ONLY FACT LEDGER): the PPA
--    worksheet lines — the identifiable asset/liability at fair value
--    with its NOT-NULL source evidence (the D-05 worksheet law at the
--    schema floor); the correction model: an ORIGINAL line is a fact,
--    a correction is a REVERSAL row referencing the negated line + the
--    corrected ORIGINAL (corrections are reversing movements, never
--    edits); the net identifiable assets are a SUM over the ledger,
--    never a mutated column; INSERT + SELECT only.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ppa_allocations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "combination_id" uuid NOT NULL,
  "line_kind" varchar(20) NOT NULL DEFAULT 'ORIGINAL',
  "reverses_line_id" uuid,
  "asset_liability_type" varchar(20) NOT NULL,
  "description" text NOT NULL,
  "carrying_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "fair_value" numeric(19,4) NOT NULL,
  "source_evidence" text NOT NULL,
  CONSTRAINT pk_ppa_allocations PRIMARY KEY ("id"),
  CONSTRAINT uq_ppa_allocations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT fk_ppa_allocations_combination FOREIGN KEY ("combination_id", "tenant_id")
    REFERENCES "business_combinations" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_ppa_allocations_reverses FOREIGN KEY ("reverses_line_id", "tenant_id")
    REFERENCES "ppa_allocations" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_ppa_allocations_line_kind_values
    CHECK ("line_kind" IN ('ORIGINAL', 'REVERSAL')),
  CONSTRAINT ck_ppa_allocations_type_values
    CHECK ("asset_liability_type" IN ('ASSET', 'LIABILITY')),
  CONSTRAINT ck_ppa_allocations_amounts_nonnegative
    CHECK ("carrying_amount" >= 0 AND "fair_value" >= 0),
  CONSTRAINT ck_ppa_allocations_reversal_shape
    CHECK (
      ("line_kind" = 'ORIGINAL' AND "reverses_line_id" IS NULL)
      OR ("line_kind" = 'REVERSAL' AND "reverses_line_id" IS NOT NULL)
    )
);

--> statement-breakpoint
-- The PPA worksheet fold probe (the combination's own ledger, time-
-- ordered — the net-identifiable-assets SUM + the BR-114 completeness
-- gate's own source; the OA-06 budget row: the allocation join).
CREATE INDEX IF NOT EXISTS ix_ppa_allocations_tenant_combination_time
  ON "ppa_allocations" ("tenant_id", "combination_id", "created_at");

--> statement-breakpoint
-- The net-assets fold probe (the ORIGINAL lines by type — the
-- consideration-vs-net-assets walk the W-304 engine runs).
CREATE INDEX IF NOT EXISTS ix_ppa_allocations_tenant_combination_type
  ON "ppa_allocations" ("tenant_id", "combination_id", "asset_liability_type")
  WHERE "line_kind" = 'ORIGINAL';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the D-02 tenant-plane law: BOTH registers are the tenant's
--    own compliance data (the 0200 §2 precedent verbatim: ENABLE +
--    FORCE + apply_tenant_policy + the purge-path guards for the
--    offboarding substrate). NO platform-plane register this phase,
--    disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "business_combinations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "business_combinations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"business_combinations"');
--> statement-breakpoint
ALTER TABLE "ppa_allocations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ppa_allocations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ppa_allocations"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'business_combinations',
    'ppa_allocations'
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
-- 4. Grants — the standing house discipline (the 0233/0236/0249 shape):
--    the combination register carries S/I/U (the RETIRED terminal is
--    an UPDATE, never a delete — the D-03 register law); the PPA
--    worksheet ledger carries INSERT + SELECT ONLY (the append-only
--    fact ledger — any UPDATE/DELETE is grant-denied outright, the
--    provision_movements/ecl_runs class); NO app-role DELETE anywhere
--    (the D-03 floor); read to erp_readonly + erp_definer.
--> statement-breakpoint
REVOKE ALL ON "business_combinations", "ppa_allocations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "business_combinations" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "ppa_allocations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "business_combinations", "ppa_allocations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "business_combinations", "ppa_allocations" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "business_combinations" IS 'PHASE-067 (W-302, T-01, D-02/D-05/D-07; CR-43): the IFRS 3 business-combination register — the acquirer/acquiree group entities, the acquisition date, the consideration breakdown with the contingent-consideration fields (the IFRS 3.32 liability/equity class — the equity class never remeasured), the NCI percentage at acquisition with the partial/full goodwill-method election, the NOT-NULL source citation, the SoD approval pair, and the engine-journal + goodwill-record posting links (the 066 register populated, never re-shaped) / سجل اندماج الأعمال: الطرفان وتاريخ الاستحواذ وتفصيل المقابل مع البدل المشروط مصنفًا، ونسبة الحصص غير المسيطرة وأسلوب الشهرة، والدليل المصدر وزوج الاعتماد الفاصل، وربطا القيد وسجل الشهرة';
--> statement-breakpoint
COMMENT ON TABLE "ppa_allocations" IS 'PHASE-067 (W-302, T-01, D-03/D-05; CR-43): the append-only purchase-price-allocation worksheet ledger — the identifiable asset/liability at fair value (vs the acquiree carrying amount), every fair value with its NOT-NULL source citation, corrections as reversing rows referencing the negated line; the net identifiable assets are a SUM over the ledger, never a mutated column / سجل بنود توزيع ثمن الشراء الملحق فقط: أصل أو التزام بالقيمة العادلة بدليل مصدر لكل قيمة، والتصحيح صف عكسي يحيل إلى الملغى، والمجموع لا عمود متغير';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 260)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
