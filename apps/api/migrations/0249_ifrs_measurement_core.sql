-- PHASE-066 (W-286 — T-01, CR-42, dated 2026-12-18) ·
-- migration 0249 · THE IFRS MEASUREMENT-CORE SLOT (the master plan's
-- D-01 shape + D-02/D-03/D-05/D-10 floors; the 0236 table-migration
-- precedent): the FIVE estimate-family tables of the IFRS Advanced
-- Compliance I family (CR-42 — related parties + government grants +
-- provisions & contingencies; L2-01 IAS 24 · L2-02 IAS 20 · L2-11
-- IAS 37):
--
--   §1 related_party_relations (TENANT-SCOPED, D-02/D-05 — the IAS 24
--     relation graph): the typed taxonomy the STANDARD's own criteria
--     build — party_type (PARTNER/EMPLOYEE/GROUP_ENTITY) × related_type
--     (OWNERSHIP/CONTROL/KMP/FAMILY) with the two endpoint refs
--     (party_ref + related_party_ref — polymorphic by party_type, the
--     graph is between partners, employees, and group entities), the
--     ownership share band (0..100, present where the relation is an
--     OWNERSHIP), and the evidence field (the D-05 REQUIRES_VERIFICATION
--     law: no relation without its cited source — the W-287 service
--     refuses the authoring without it, the SoD typed rejection).
--   §2 government_grants (TENANT-SCOPED, D-05/D-06 — the IAS 20
--     register): the per-grant recognition-method election
--     (DEFERRED_INCOME riding the 068 schedule interface with the
--     manual fallback, or DEDUCTION_FROM_ASSET), the vesting span, the
--     conditions jsonb with the condition_status ladder + the
--     forfeiture_risk flag (the BR-111 forfeiture flip's own inputs),
--     and the source-evidence citation (no fabricated grant terms).
--   §3 provisions (TENANT-SCOPED, D-05 + the BR-110 gate — the IAS 37
--     register): the typed taxonomy (warranty/litigation/onerous_
--     contract/restructuring/other — lowercase, the 0230 structure
--     precedent), the measurement basis + the source evidence (the D-05
--     worksheet law: the W-292 service refuses any recognition posting
--     without it), the recognition_checklist jsonb (the present-
--     obligation/probable-outflow/reliable-estimate trio — the BR-110
--     recognition gate), and the warranty derivation link (D-14: the
--     039 warranty liability VIEWS here, reconciled never re-posted).
--   §4 provision_movements (TENANT-SCOPED, APPEND-ONLY — the D-03 fact
--     ledger law): the addition/use/release/reversal ledger with the
--     composite-FK provision link + the composite-FK engine journal
--     link; the kind↔sign CHECK makes the four row kinds structurally
--     disjoint (ADDITION positive; USE + RELEASE negative; REVERSAL
--     carries the negation of the reversed row — corrections are
--     reversing movements, never edits); INSERT + SELECT only (the
--     reward_credits/usage_events class — a ledger line is a fact).
--   §5 contingencies (TENANT-SCOPED, D-05 — the IAS 37 possible-
--     obligation register): the possible-outflow ladder (REMOTE/
--     POSSIBLE/PROBABLE) with the amount estimate (nullable — a
--     possible obligation may not be reliably estimable) and THE
--     DISCLOSURE-ONLY LAW BY CONSTRUCTION: NO journal link column
--     exists on this table at all — a contingency is disclosed, never
--     recognized (the phase doc §2.6's own letter; the W-292 service
--     never posts from here).
--
--   THE D-01 DISCLOSURE: the chain 248 → 249 · ENTITY_CATALOG 504 →
--   509 (FIVE tables this slot; the phase's ELEVEN together: 504 →
--   515) · TENANT_TABLES_REGISTRY 466 → 471 this slot (→ 477 at the
--   phase) · the permissions drift 483 UNCHANGED this slot (the ELEVEN
--   ifrs keys land in 0253 — the grants ALWAYS last, the
--   0215/0228/0231/0234/0239 precedent) · ROUTE_PERMISSIONS 1,822
--   UNCHANGED (keys-seed-first — the 0169 §3 precedent: zero routes
--   before the service waves).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): every measurement posting —
--   the grant recognition/forfeiture, the provision add/use/release —
--   rides the EXISTING posting engine through journal_id links on the
--   ledger rows; NEVER a direct journal INSERT (the goldens G-83's
--   own shape, landing at the W-296 writer).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. related_party_relations (D-02/D-05 — the IAS 24 typed relation
--    graph: ownership/control/KMP/family across partners, employees,
--    and group entities; the evidence field carries the D-05 citation).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "related_party_relations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "party_type" varchar(20) NOT NULL,
  "party_ref" uuid NOT NULL,
  "related_type" varchar(20) NOT NULL,
  "related_party_ref" uuid,
  "relation_details" text,
  "share_pct" numeric(5,2),
  "evidence" text,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  CONSTRAINT pk_related_party_relations PRIMARY KEY ("id"),
  CONSTRAINT uq_related_party_relations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_related_party_relations_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_related_party_relations_party_type_values
    CHECK ("party_type" IN ('PARTNER', 'EMPLOYEE', 'GROUP_ENTITY')),
  CONSTRAINT ck_related_party_relations_related_type_values
    CHECK ("related_type" IN ('OWNERSHIP', 'CONTROL', 'KMP', 'FAMILY')),
  CONSTRAINT ck_related_party_relations_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RETIRED')),
  CONSTRAINT ck_related_party_relations_share_band
    CHECK ("share_pct" IS NULL OR ("share_pct" >= 0 AND "share_pct" <= 100))
);

--> statement-breakpoint
-- The disclosure-report fold probe (the tenant's relations by type +
-- status — the OA-06 budget row: the RP transaction/balance derivation
-- joins the relation graph by party, W-287).
CREATE INDEX IF NOT EXISTS ix_related_party_relations_tenant_type_status
  ON "related_party_relations" ("tenant_id", "related_type", "status");

--> statement-breakpoint
-- The reverse lookup probe (the per-party relation walk — the graph
-- traversal's own anchor).
CREATE INDEX IF NOT EXISTS ix_related_party_relations_tenant_party
  ON "related_party_relations" ("tenant_id", "party_type", "party_ref");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. government_grants (D-05/D-06 — the IAS 20 register: the per-grant
--    recognition-method election + the condition tracking with the
--    forfeiture risk flag; the deferred-income amortization PREFERs the
--    068 schedule engine and SHIPS the manual fallback with the same
--    journals — never a blocker).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "government_grants" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "grantor" varchar(200) NOT NULL,
  "description" text NOT NULL,
  "amount" numeric(19,4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "recognition_method" varchar(30) NOT NULL,
  "vesting_months" integer,
  "conditions" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "condition_status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "forfeiture_risk" boolean NOT NULL DEFAULT false,
  "source_evidence" text,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_government_grants PRIMARY KEY ("id"),
  CONSTRAINT uq_government_grants_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_government_grants_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_government_grants_amount_nonnegative
    CHECK ("amount" >= 0),
  CONSTRAINT ck_government_grants_recognition_method_values
    CHECK ("recognition_method" IN ('DEFERRED_INCOME', 'DEDUCTION_FROM_ASSET')),
  CONSTRAINT ck_government_grants_vesting_months
    CHECK ("vesting_months" IS NULL OR ("vesting_months" >= 1 AND "vesting_months" <= 600)),
  CONSTRAINT ck_government_grants_condition_status_values
    CHECK ("condition_status" IN ('PENDING', 'MET', 'BREACHED')),
  CONSTRAINT ck_government_grants_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'FORFEITED', 'RETIRED'))
);

--> statement-breakpoint
-- The grant board probe (the tenant's grants by status — the console
-- listing + the forfeiture-flip watch list, W-288).
CREATE INDEX IF NOT EXISTS ix_government_grants_tenant_status
  ON "government_grants" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. provisions (D-05 + the BR-110 gate — the IAS 37 register): the
--    typed taxonomy + the measurement basis with its source evidence
--    (the worksheet refuses to post without it — the typed refusal) +
--    the recognition_checklist jsonb (the present-obligation /
--    probable-outflow / reliable-estimate trio) + the warranty
--    derivation link (D-14: the 039 liability stays posted; the
--    register VIEWS it, reconciled never re-posted).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provisions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "type" varchar(30) NOT NULL,
  "description" text NOT NULL,
  "measurement_basis" text NOT NULL,
  "amount" numeric(19,4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "recognition_checklist" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "source_evidence" text,
  "warranty_link" text,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_provisions PRIMARY KEY ("id"),
  CONSTRAINT uq_provisions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_provisions_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_provisions_type_values
    CHECK ("type" IN ('warranty', 'litigation', 'onerous_contract', 'restructuring', 'other')),
  CONSTRAINT ck_provisions_amount_nonnegative
    CHECK ("amount" >= 0),
  CONSTRAINT ck_provisions_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RELEASED', 'RETIRED'))
);

--> statement-breakpoint
-- The movement-schedule fold probe (the tenant's provisions by type +
-- status — the disclosure pack's movement schedule groups by these
-- axes, W-295).
CREATE INDEX IF NOT EXISTS ix_provisions_tenant_type_status
  ON "provisions" ("tenant_id", "type", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. provision_movements (D-03 — THE APPEND-ONLY FACT LEDGER): the
--    addition/use/release/reversal movements with the kind↔sign law
--    (ADDITION positive; USE + RELEASE negative — the liability falls;
--    REVERSAL carries the negation of the reversed row, sign free);
--    the composite-FK provision link + the composite-FK engine
--    journal link; the balance is a SUM over the ledger, never a
--    mutated column; INSERT + SELECT only (a movement is a fact).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provision_movements" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "provision_id" uuid NOT NULL,
  "kind" varchar(20) NOT NULL,
  "amount" numeric(19,4) NOT NULL,
  "journal_id" uuid,
  "note" varchar(200),
  "moved_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_provision_movements PRIMARY KEY ("id"),
  CONSTRAINT uq_provision_movements_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT fk_provision_movements_provision FOREIGN KEY ("provision_id", "tenant_id")
    REFERENCES "provisions" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_provision_movements_journal FOREIGN KEY ("journal_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_provision_movements_kind_values
    CHECK ("kind" IN ('ADDITION', 'USE', 'RELEASE', 'REVERSAL')),
  CONSTRAINT ck_provision_movements_amount_nonzero
    CHECK ("amount" <> 0),
  CONSTRAINT ck_provision_movements_kind_sign
    CHECK (
      ("kind" = 'ADDITION' AND "amount" > 0)
      OR ("kind" = 'USE' AND "amount" < 0)
      OR ("kind" = 'RELEASE' AND "amount" < 0)
      OR ("kind" = 'REVERSAL')
    )
);

--> statement-breakpoint
-- The movement-schedule fold probe (the provision's own ledger, time-
-- ordered — the disclosure pack's movement schedule + the balance SUM;
-- the OA-06 budget row: the provision movement ledger scan).
CREATE INDEX IF NOT EXISTS ix_provision_movements_tenant_provision_time
  ON "provision_movements" ("tenant_id", "provision_id", "moved_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. contingencies (D-05 — the IAS 37 possible-obligation register:
--    the possible-outflow ladder + the amount estimate (nullable — a
--    possible obligation may not be reliably estimable); THE
--    DISCLOSURE-ONLY LAW BY CONSTRUCTION: no journal link column exists
--    on this table at all — a contingency is disclosed, never
--    recognized, and the W-292 service never posts from here).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "contingencies" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "nature" varchar(120) NOT NULL,
  "description" text NOT NULL,
  "possible_outflow" varchar(20) NOT NULL,
  "amount_estimate" numeric(19,4),
  "currency_code" varchar(3) NOT NULL,
  "source_evidence" text,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_contingencies PRIMARY KEY ("id"),
  CONSTRAINT uq_contingencies_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_contingencies_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_contingencies_possible_outflow_values
    CHECK ("possible_outflow" IN ('REMOTE', 'POSSIBLE', 'PROBABLE')),
  CONSTRAINT ck_contingencies_amount_estimate
    CHECK ("amount_estimate" IS NULL OR "amount_estimate" >= 0),
  CONSTRAINT ck_contingencies_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'RESOLVED', 'RETIRED'))
);

--> statement-breakpoint
-- The disclosure board probe (the tenant's contingencies by possible
-- outflow + status — the disclosure register's own listing).
CREATE INDEX IF NOT EXISTS ix_contingencies_tenant_outflow_status
  ON "contingencies" ("tenant_id", "possible_outflow", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the D-02 tenant-plane law: ALL FIVE registers are the
--    tenant's own compliance data (the 0200 §2 precedent verbatim:
--    ENABLE + FORCE + apply_tenant_policy + the purge-path guards for
--    the offboarding substrate). NO platform-plane register this
--    phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "related_party_relations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "related_party_relations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"related_party_relations"');
--> statement-breakpoint
ALTER TABLE "government_grants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "government_grants" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"government_grants"');
--> statement-breakpoint
ALTER TABLE "provisions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "provisions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"provisions"');
--> statement-breakpoint
ALTER TABLE "provision_movements" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "provision_movements" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"provision_movements"');
--> statement-breakpoint
ALTER TABLE "contingencies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "contingencies" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"contingencies"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'related_party_relations',
    'government_grants',
    'provisions',
    'provision_movements',
    'contingencies'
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
-- 7. Grants — the standing house discipline (the 0233/0236 shape): the
--    four registers carry S/I/U (the RETIRED/CLOSED terminals are
--    UPDATEs, never deletes — the D-03 register law); the movements
--    ledger carries INSERT + SELECT ONLY (the append-only fact ledger —
--    any UPDATE/DELETE is grant-denied outright, the reward_credits/
--    usage_events class); NO app-role DELETE anywhere (the D-03 floor);
--    read to erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "related_party_relations", "government_grants", "provisions", "provision_movements", "contingencies" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "related_party_relations" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "government_grants" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "provisions" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "provision_movements" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "contingencies" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "related_party_relations", "government_grants", "provisions", "provision_movements", "contingencies" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "related_party_relations", "government_grants", "provisions", "provision_movements", "contingencies" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "related_party_relations" IS 'PHASE-066 (W-286, T-01, D-02/D-05; CR-42): the IAS 24 related-party relation graph — the typed taxonomy (party: partner/employee/group entity × relation: ownership/control/KMP/family) with the two endpoint refs, the ownership share band, and the evidence citation (no relation without its source) / سجل العلاقات بين الأطراف ذات العلاقة: التصنيف الموثق بمرجعيه ونسبة الملكية والدليل المصدر';
--> statement-breakpoint
COMMENT ON TABLE "government_grants" IS 'PHASE-066 (W-286, T-01, D-05/D-06; CR-42): the IAS 20 government-grants register — the per-grant recognition-method election (deferred income or deduction from asset), the vesting span, the condition tracking with the forfeiture-risk flag, and the source-evidence citation / سجل المنح الحكومية: أسلوب الاعتراف لكل منحة ومدة الاستحقاق وتتبع الشروط ومخاطر المصادرة مع الدليل المصدر';
--> statement-breakpoint
COMMENT ON TABLE "provisions" IS 'PHASE-066 (W-286, T-01, D-05; CR-42): the IAS 37 provisions register — the typed taxonomy (warranty/litigation/onerous contract/restructuring/other) with the measurement basis + source evidence (the worksheet refuses to post without it), the recognition checklist (the present-obligation/probable-outflow/reliable-estimate trio), and the 039 warranty derivation link (reconciled, never re-posted) / سجل المخصصات: التصنيف وأساس القياس بدليل المصدر وقائمة شروط الاعتراف وربط الضمان القائم';
--> statement-breakpoint
COMMENT ON TABLE "provision_movements" IS 'PHASE-066 (W-286, T-01, D-03; CR-42): the append-only provision movement ledger — addition/use/release/reversal with the kind↔sign law (addition positive; use + release negative; reversal the negation), the composite-FK provision + engine-journal links; the balance is a SUM over the ledger, never a mutated column / سجل حركات المخصصات الملحق فقط: إضافة واستخدام وتحرير وتراجع بالعلامة الموافقة للنوع، والمجموع لا عمود متغير';
--> statement-breakpoint
COMMENT ON TABLE "contingencies" IS 'PHASE-066 (W-286, T-01, D-05; CR-42): the IAS 37 contingencies register — the possible-outflow ladder (remote/possible/probable) with the amount estimate; DISCLOSURE-ONLY BY CONSTRUCTION: no journal link column exists — a contingency is disclosed, never recognized / سجل الأحداث الطارئة: احتمالية التدفق الخارجي مع تقدير المبلغ — إفصاح فقط بلا أي اعتراف محاسبي بحكم البنية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 249)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
