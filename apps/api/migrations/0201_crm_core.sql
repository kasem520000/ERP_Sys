-- PHASE-060 (W-174 — T-01, dated 2026-12-12) ·
-- migration 0201 · THE CRM CORE (CR-30 — the Sales & CRM Depth
-- foundation's first slot; the master plan's D-02/D-03/D-04 shapes):
-- the configurable pipeline stage register (per tenant, ordered, the
-- OPEN|WON|LOST classification with the per-stage probability defaults
-- — S-01's own substrate), the opportunities register (the
-- pipeline's value/probability/owner/source-lead plane — pure CRM, no
-- journal effects of its own), and the campaigns family (S-02: the
-- campaign register + the member attribution (lead OR partner) + the
-- cost register — the memo-register class, no auto-posted marketing
-- accrual, the honest boundary recorded in SALES_AND_CRM.md).
--
--   §1 sales_pipeline_stages: the per-tenant stage ladder — position,
--     kind (OPEN | WON | LOST — exactly ONE WON row enforced in the
--     service layer; the CHECK floor keeps the three-value union),
--     probability_default 0–100, the soft-disable discipline
--     (is_active — never a hard delete once referenced), the
--     provisioning/writer path seeds the default ladder in the same
--     increment (NEW 10 → QUALIFIED 25 → PROPOSAL 50 → NEGOTIATION 70
--     → COMMITTED 90 → CLOSED_WON 100 + LOST 0).
--   §2 opportunities: the source-lead link (nullable FK to leads — the
--     lead's own convertedAt never touched by this link, audit §21),
--     the owner user, the partner link (nullable — the opportunity may
--     precede a partner), value + currency (numeric 19,4), the
--     probability override (NULL = the stage default — INV-043's
--     resolution rule), the expected close date, the closed_at mirror
--     (set when the stage kind is WON|LOST), the lost-reason mirror.
--     NO journal effects: the posting engine is never invoked by
--     opportunity writes (the pure CRM register).
--   §3 campaigns: the campaign register — status ladder DRAFT →
--     ACTIVE → COMPLETED | CANCELLED, the window dates, the bilingual
--     names. The channel axis link lands additively at 0203 (the
--     sales_channels slot — the additive-only law).
--   §4 campaign_members: the attribution register — member_type
--     (LEAD | PARTNER) with exactly-one-target shape floors, the
--     joined_at timestamp, the note.
--   §5 campaign_costs: the cost register — dated, the amount +
--     currency + the category text + the note (the memo-register
--     class; the marketing cost accrual is NOT auto-posted — the ROI
--     computation reads this register; the honest boundary documented
--     in SALES_AND_CRM.md §campaigns).
--
--   THE D-01 DISCLOSURE: the chain 200 → 201 · ENTITY_CATALOG 448 →
--   453 (FIVE tables this slot; the five slots' +17 together: 448 →
--   465) · the permissions drift 442 unchanged (the ELEVEN keys land
--   in 0206) · ROUTE_PERMISSIONS 1,607 unchanged (keys-seed-first —
--   the routes land with the service waves per the 0169 §3 precedent).
--
--   The posting engine, the RLS model, and the pg-boss engine are NOT
--   touched (the registers are ADDITIVE surfaces; the rebate accrual
--   job that DOES post rides pg-boss as the queue of record at its
--   own wave).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. sales_pipeline_stages (D-02 — the configurable stage ladder).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sales_pipeline_stages" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "position" integer NOT NULL,
  "kind" text NOT NULL DEFAULT 'OPEN',
  "probability_default" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_sales_pipeline_stages PRIMARY KEY ("id"),
  CONSTRAINT uq_sales_pipeline_stages_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_sales_pipeline_stages_tenant_position UNIQUE ("tenant_id", "position"),
  CONSTRAINT ck_sales_pipeline_stages_kind_values
    CHECK ("kind" IN ('OPEN', 'WON', 'LOST')),
  CONSTRAINT ck_sales_pipeline_stages_probability_floor
    CHECK ("probability_default" BETWEEN 0 AND 100),
  CONSTRAINT ck_sales_pipeline_stages_position_floor
    CHECK ("position" >= 0),
  CONSTRAINT ck_sales_pipeline_stages_name_shape
    CHECK (length("name") BETWEEN 1 AND 200)
);

--> statement-breakpoint
-- The board's hot path: the tenant's ordered ladder in ONE scan.
CREATE INDEX IF NOT EXISTS ix_sales_pipeline_stages_tenant_active_position
  ON "sales_pipeline_stages" ("tenant_id", "is_active", "position");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. opportunities (D-03 — the pipeline value register; pure CRM, no
--    journal effects of its own).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "opportunities" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "title" text NOT NULL,
  "title_ar" text,
  "stage_id" uuid NOT NULL REFERENCES "sales_pipeline_stages" ("id") ON DELETE RESTRICT,
  "partner_id" uuid REFERENCES "partners" ("id") ON DELETE SET NULL,
  "owner_user_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "source_lead_id" uuid REFERENCES "leads" ("id") ON DELETE SET NULL,
  "value" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "probability_override" integer,
  "expected_close_date" date,
  "closed_at" timestamptz,
  "lost_reason" text,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_opportunities PRIMARY KEY ("id"),
  CONSTRAINT uq_opportunities_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_opportunities_probability_floor
    CHECK ("probability_override" IS NULL OR "probability_override" BETWEEN 0 AND 100),
  CONSTRAINT ck_opportunities_value_floor
    CHECK ("value" >= 0),
  CONSTRAINT ck_opportunities_title_shape
    CHECK (length("title") BETWEEN 1 AND 200)
  -- No further shape CHECK on closed_at/lost_reason at the SQL floor:
  -- the stage-kind validation lives in the transition service (the
  -- stage row's kind is the source of truth; the mirrors are set by
  -- the service in the same transaction — the D-02 guard).
);

--> statement-breakpoint
-- The board/list hot path: the tenant's open pipeline by stage.
CREATE INDEX IF NOT EXISTS ix_opportunities_tenant_stage
  ON "opportunities" ("tenant_id", "stage_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_opportunities_tenant_partner
  ON "opportunities" ("tenant_id", "partner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_opportunities_tenant_owner
  ON "opportunities" ("tenant_id", "owner_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_opportunities_tenant_close_date
  ON "opportunities" ("tenant_id", "expected_close_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. campaigns (D-04 — the campaign register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "campaigns" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "starts_on" date,
  "ends_on" date,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_campaigns PRIMARY KEY ("id"),
  CONSTRAINT uq_campaigns_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_campaigns_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
  CONSTRAINT ck_campaigns_name_shape
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_campaigns_window_shape
    CHECK ("starts_on" IS NULL OR "ends_on" IS NULL OR "ends_on" >= "starts_on")
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_campaigns_tenant_status
  ON "campaigns" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. campaign_members (D-04 — the LEAD|PARTNER attribution register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "campaign_members" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns" ("id") ON DELETE CASCADE,
  "member_type" text NOT NULL,
  "lead_id" uuid REFERENCES "leads" ("id") ON DELETE SET NULL,
  "partner_id" uuid REFERENCES "partners" ("id") ON DELETE SET NULL,
  "joined_at" timestamptz NOT NULL DEFAULT now(),
  "note" text,
  CONSTRAINT pk_campaign_members PRIMARY KEY ("id"),
  CONSTRAINT uq_campaign_members_id_tenant UNIQUE ("id", "tenant_id"),
  -- NULLS NOT DISTINCT (PG15+; the 0067/0194 house precedent): a LEAD
  -- row's partner_id IS NULL — the plain UNIQUE would let duplicate
  -- (campaign, LEAD, lead) rows land (NULL ≠ NULL); the closed cell
  -- keeps the natural key honest.
  CONSTRAINT uq_campaign_members_campaign_target UNIQUE NULLS NOT DISTINCT
    ("tenant_id", "campaign_id", "member_type", "lead_id", "partner_id"),
  CONSTRAINT ck_campaign_members_type_values
    CHECK ("member_type" IN ('LEAD', 'PARTNER')),
  CONSTRAINT ck_campaign_members_lead_shape
    CHECK ("member_type" <> 'LEAD' OR "lead_id" IS NOT NULL),
  CONSTRAINT ck_campaign_members_partner_shape
    CHECK ("member_type" <> 'PARTNER' OR "partner_id" IS NOT NULL)
);

--> statement-breakpoint
-- The attribution scan: the campaign's members in ONE probe.
CREATE INDEX IF NOT EXISTS ix_campaign_members_tenant_campaign
  ON "campaign_members" ("tenant_id", "campaign_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_campaign_members_tenant_partner
  ON "campaign_members" ("tenant_id", "partner_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. campaign_costs (D-04 — the memo cost register; never auto-posted).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "campaign_costs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns" ("id") ON DELETE CASCADE,
  "incurred_on" date NOT NULL,
  "amount" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "category" text,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_campaign_costs PRIMARY KEY ("id"),
  CONSTRAINT uq_campaign_costs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_campaign_costs_amount_floor
    CHECK ("amount" >= 0)
);

--> statement-breakpoint
-- The ROI scan: the campaign's costs aggregated in ONE probe.
CREATE INDEX IF NOT EXISTS ix_campaign_costs_tenant_campaign
  ON "campaign_costs" ("tenant_id", "campaign_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the A1–A10 family over the five registers (the 0200 §2
--    precedent verbatim: ENABLE + FORCE + apply_tenant_policy + the
--    purge-path guards for the offboarding substrate).
--> statement-breakpoint
ALTER TABLE "sales_pipeline_stages" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sales_pipeline_stages" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sales_pipeline_stages"');
--> statement-breakpoint
ALTER TABLE "opportunities" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "opportunities" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"opportunities"');
--> statement-breakpoint
ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "campaigns" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"campaigns"');
--> statement-breakpoint
ALTER TABLE "campaign_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "campaign_members" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"campaign_members"');
--> statement-breakpoint
ALTER TABLE "campaign_costs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "campaign_costs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"campaign_costs"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sales_pipeline_stages',
    'opportunities',
    'campaigns',
    'campaign_members',
    'campaign_costs'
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
-- 7. Grants — the standing house discipline: full CRUD to erp_app,
--    read to erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "sales_pipeline_stages", "opportunities", "campaigns", "campaign_members", "campaign_costs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "sales_pipeline_stages" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "opportunities" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "campaigns" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "campaign_members" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "campaign_costs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "sales_pipeline_stages", "opportunities", "campaigns", "campaign_members", "campaign_costs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "sales_pipeline_stages", "opportunities", "campaigns", "campaign_members", "campaign_costs" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "sales_pipeline_stages" IS 'PHASE-060 (W-174, T-01, D-02): the per-tenant pipeline stage ladder — ordered, OPEN|WON|LOST classified, per-stage probability defaults; soft-disable only once referenced; the default ladder seeded by the provisioning path / سلّم مراحل خط أنابيب المبيعات لكل مستأجر: مرتّب ومصنّف ومسبوق باحتمالية افتراضية لكل مرحلة';
--> statement-breakpoint
COMMENT ON TABLE "opportunities" IS 'PHASE-060 (W-174, T-01, D-03): the opportunity register — stage, value, probability (override else stage default), owner, source lead, partner; pure CRM, never a journal effect of its own / سجل الفرص البيعية: المرحلة والقيمة والاحتمالية والمالك والمصدر — سجل CRM خالص بلا أثر قيود';
--> statement-breakpoint
COMMENT ON TABLE "campaigns" IS 'PHASE-060 (W-174, T-01, D-04): the marketing campaign register with the member attribution and cost registers (the ROI computation) / سجل الحملات التسويقية مع انتساب الأعضاء والتكاليف لحساب العائد';
--> statement-breakpoint
COMMENT ON TABLE "campaign_members" IS 'PHASE-060 (W-174, T-01, D-04): the campaign attribution register — LEAD or PARTNER members, exactly one target per row / انتساب أعضاء الحملة: عميل محتمل أو شريك — هدف واحد بالضبط لكل صف';
--> statement-breakpoint
COMMENT ON TABLE "campaign_costs" IS 'PHASE-060 (W-174, T-01, D-04): the campaign cost register — dated memo costs feeding the ROI computation; never auto-posted to the journal / تكاليف الحملة: مسجلّة كمرصد للحساب ولا تُقيّد آلياً في اليومية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 201)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
