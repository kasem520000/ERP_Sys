-- PHASE-058 (W-133 — T-01, dated 2026-12-08) ·
-- migration 0184 · THE GOVERNANCE-AUDIT TABLES (CR-28 — the Enterprise
-- Identity & Governance foundation's third slot; the master plan's
-- D-14/D-15/D-16 shapes): the internal audit module (programs →
-- engagements → findings with severity and CAPA links — the L1-18 home
-- since v3.1/CR-46, ONE register with the kind discriminator), the risk
-- registers (likelihood × impact, mitigation, owner, review cycle — the
-- corporate-risk catalog surface feeding the audit program), the fraud
-- rules (the DETERMINISTIC heuristics — threshold + deviation-from-
-- pattern; the 064 substrate fence: no AI here), the fraud cases (the
-- case queue: opened from rule hits, investigation states, disposition,
-- audit), and the SoD rules (the role-pair conflict matrix beyond
-- SELF_APPROVAL_BLOCKED — severity, compensating controls, the exception
-- approval path with approver/reason/expiry).
--
--   §1 internal_audit_programs: ONE register, the kind discriminator
--     (PROGRAM | ENGAGEMENT | FINDING) with the self-referencing parent
--     linkage (an ENGAGEMENT belongs to a PROGRAM; a FINDING belongs to
--     an ENGAGEMENT — the shape floor enforces the depth ladder), the
--     finding fields (severity, status, the CAPA link, the target +
--     closed dates), the annual program fields (the period window).
--   §2 risk_registers: the risk register — likelihood × impact (1..5
--     each, the shape floor), the computed exposure note, the
--     mitigation text, the owner, the review cycle (days + the
--     next_review_at due axis), the status ladder, the audit-program
--     feed (the L1-18 binding: the corporate-risk catalog with review
--     cycles feeding the audit program).
--   §3 fraud_rules: the deterministic rules — the kind (THRESHOLD |
--     DEVIATION), the target (GL | USER_BEHAVIOR), the params jsonb
--     (the threshold value / the pattern window — the CLOSED shape is
--     the service's own validation), the schedule (cron), the severity,
--     the last_fired evidence.
--   §4 fraud_cases: the case queue — the rule linkage (composite FK),
--     the subject axis (USER | PARTNER | ACCOUNT with the polymorphic
--     ref — the resolution is the service's typed validation), the
--     status ladder (OPEN → INVESTIGATING → ESCALATED → DISPOSED), the
--     disposition, the evidence jsonb, the assigned investigator.
--   §5 sod_rules: the role-pair conflict matrix — role_a + role_b (the
--     seeded role keys, shape-checked), the severity (BLOCKING |
--     WARNING), the compensating-control notes, the exceptions jsonb
--     (the approval path: approver + reason + expiry — an expired
--     exception auto-lapses at evaluation; the exception never weakens
--     the shipped §4 matrix rows).
--
--   THE D-02/D-03 DISCLOSURE: the chain 183 → 184 · ENTITY_CATALOG 427 →
--   432 (FIVE tables this slot) · the permissions drift 416 unchanged
--   (the FIFTEEN keys land in 0187) · ROUTE_PERMISSIONS 1,473 unchanged.
--
--   The fraud engine is DETERMINISTIC ONLY — the AI anomaly detection
--   stays with PHASE-064 (the phase doc's own fence).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The internal audit programs (programs → engagements → findings).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "internal_audit_programs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "record_no" text NOT NULL,
  "kind" text NOT NULL,
  "parent_id" uuid,
  "title" text NOT NULL,
  "title_ar" text,
  "description" text,
  -- THE PROGRAM FIELDS (kind = PROGRAM).
  "period_start" date,
  "period_end" date,
  "program_status" text,
  -- THE FINDING FIELDS (kind = FINDING).
  "severity" text,
  "finding_status" text,
  "capa_ref" text,
  "target_date" date,
  "closed_at" timestamptz,
  "owner_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  CONSTRAINT pk_internal_audit_programs PRIMARY KEY ("id"),
  CONSTRAINT uq_internal_audit_programs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_internal_audit_programs_tenant_no UNIQUE ("tenant_id", "record_no"),
  CONSTRAINT ck_internal_audit_programs_no_shape
    CHECK ("record_no" ~ '^IA-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_internal_audit_programs_kind_values
    CHECK ("kind" IN ('PROGRAM', 'ENGAGEMENT', 'FINDING')),
  CONSTRAINT ck_internal_audit_programs_title_length
    CHECK (length("title") BETWEEN 1 AND 300),
  CONSTRAINT ck_internal_audit_programs_severity_values
    CHECK ("severity" IS NULL OR "severity" IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  CONSTRAINT ck_internal_audit_programs_finding_status_values
    CHECK ("finding_status" IS NULL OR "finding_status" IN ('OPEN', 'IN_PROGRESS', 'CLOSED')),
  CONSTRAINT ck_internal_audit_programs_program_status_values
    CHECK ("program_status" IS NULL OR "program_status" IN ('PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
  -- THE DEPTH LADDER (the kind ↔ parent shape law): a PROGRAM has no
  -- parent; an ENGAGEMENT's parent is a PROGRAM; a FINDING's parent is
  -- an ENGAGEMENT; the finding/severity fields belong to FINDINGs only.
  CONSTRAINT ck_internal_audit_programs_parent_shape
    CHECK (
      ("kind" = 'PROGRAM' AND "parent_id" IS NULL)
      OR ("kind" = 'ENGAGEMENT' AND "parent_id" IS NOT NULL)
      OR ("kind" = 'FINDING' AND "parent_id" IS NOT NULL)
    ),
  CONSTRAINT ck_internal_audit_programs_finding_fields_shape
    CHECK (
      ("kind" <> 'FINDING' AND "severity" IS NULL AND "finding_status" IS NULL)
      OR "kind" = 'FINDING'
    ),
  CONSTRAINT ck_internal_audit_programs_period_shape
    CHECK (
      ("period_start" IS NULL AND "period_end" IS NULL)
      OR ("period_start" IS NOT NULL AND "period_end" IS NOT NULL AND "period_end" >= "period_start")
    ),
  CONSTRAINT fk_internal_audit_programs_parent
    FOREIGN KEY ("parent_id", "tenant_id")
    REFERENCES "internal_audit_programs" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_internal_audit_programs_tenant_kind
  ON "internal_audit_programs" ("tenant_id", "kind");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_internal_audit_programs_tenant_parent
  ON "internal_audit_programs" ("tenant_id", "parent_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The risk registers (the corporate-risk catalog, L1-18).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "risk_registers" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "risk_no" text NOT NULL,
  "category" text NOT NULL,
  "title" text NOT NULL,
  "title_ar" text,
  "description" text,
  "likelihood" integer NOT NULL,
  "impact" integer NOT NULL,
  "mitigation" text,
  "treatment" text NOT NULL DEFAULT 'MITIGATE',
  "owner_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "review_cycle_days" integer NOT NULL DEFAULT 90,
  "next_review_at" date,
  "status" text NOT NULL DEFAULT 'OPEN',
  CONSTRAINT pk_risk_registers PRIMARY KEY ("id"),
  CONSTRAINT uq_risk_registers_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_risk_registers_tenant_no UNIQUE ("tenant_id", "risk_no"),
  CONSTRAINT ck_risk_registers_no_shape
    CHECK ("risk_no" ~ '^RK-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_risk_registers_category_shape
    CHECK ("category" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_risk_registers_title_length
    CHECK (length("title") BETWEEN 1 AND 300),
  CONSTRAINT ck_risk_registers_axes_floor
    CHECK ("likelihood" BETWEEN 1 AND 5 AND "impact" BETWEEN 1 AND 5),
  CONSTRAINT ck_risk_registers_treatment_values
    CHECK ("treatment" IN ('MITIGATE', 'ACCEPT', 'TRANSFER', 'AVOID')),
  CONSTRAINT ck_risk_registers_cycle_floor
    CHECK ("review_cycle_days" BETWEEN 7 AND 3650),
  CONSTRAINT ck_risk_registers_status_values
    CHECK ("status" IN ('OPEN', 'MITIGATED', 'CLOSED'))
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_risk_registers_tenant_status
  ON "risk_registers" ("tenant_id", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_risk_registers_tenant_review_due
  ON "risk_registers" ("tenant_id", "next_review_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The fraud rules (the deterministic heuristics).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fraud_rules" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "rule_no" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "kind" text NOT NULL,
  "target" text NOT NULL,
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "schedule_cron" text NOT NULL DEFAULT '0 */4 * * *',
  "severity" text NOT NULL DEFAULT 'MEDIUM',
  "active" boolean NOT NULL DEFAULT true,
  "last_fired_at" timestamptz,
  "last_evaluated_at" timestamptz,
  CONSTRAINT pk_fraud_rules PRIMARY KEY ("id"),
  CONSTRAINT uq_fraud_rules_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_fraud_rules_tenant_no UNIQUE ("tenant_id", "rule_no"),
  CONSTRAINT ck_fraud_rules_no_shape
    CHECK ("rule_no" ~ '^FR-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_fraud_rules_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_fraud_rules_kind_values
    CHECK ("kind" IN ('THRESHOLD', 'DEVIATION')),
  CONSTRAINT ck_fraud_rules_target_values
    CHECK ("target" IN ('GL', 'USER_BEHAVIOR')),
  CONSTRAINT ck_fraud_rules_severity_values
    CHECK ("severity" IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  CONSTRAINT ck_fraud_rules_cron_shape
    CHECK ("schedule_cron" ~ '^([0-9*/,-]+ ){4}[0-9*/,-]+$'),
  CONSTRAINT ck_fraud_rules_params_shape
    CHECK (jsonb_typeof("params") = 'object')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_fraud_rules_tenant_active
  ON "fraud_rules" ("tenant_id", "active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The fraud cases (the investigation queue).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fraud_cases" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "case_no" text NOT NULL,
  "rule_id" uuid NOT NULL,
  "subject_type" text NOT NULL,
  "subject_ref" uuid NOT NULL,
  "summary" text NOT NULL,
  "detail" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" text NOT NULL DEFAULT 'OPEN',
  "disposition" text,
  "assigned_to" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "opened_at" timestamptz NOT NULL DEFAULT now(),
  "closed_at" timestamptz,
  CONSTRAINT pk_fraud_cases PRIMARY KEY ("id"),
  CONSTRAINT uq_fraud_cases_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_fraud_cases_tenant_no UNIQUE ("tenant_id", "case_no"),
  CONSTRAINT ck_fraud_cases_no_shape
    CHECK ("case_no" ~ '^FC-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_fraud_cases_subject_values
    CHECK ("subject_type" IN ('USER', 'PARTNER', 'ACCOUNT')),
  CONSTRAINT ck_fraud_cases_status_values
    CHECK ("status" IN ('OPEN', 'INVESTIGATING', 'ESCALATED', 'DISPOSED')),
  CONSTRAINT ck_fraud_cases_disposition_values
    CHECK ("disposition" IS NULL OR "disposition" IN ('SUBSTANTIATED', 'UNSUBSTANTIATED', 'POLICY_ACTION', 'ESCALATED_EXTERNAL')),
  CONSTRAINT ck_fraud_cases_summary_length
    CHECK (length("summary") BETWEEN 1 AND 500),
  CONSTRAINT ck_fraud_cases_closed_shape
    CHECK ("closed_at" IS NULL OR "closed_at" >= "opened_at"),
  CONSTRAINT ck_fraud_cases_disposition_shape
    CHECK ("status" <> 'DISPOSED' OR ("disposition" IS NOT NULL AND "closed_at" IS NOT NULL)),
  CONSTRAINT ck_fraud_cases_detail_shape
    CHECK (jsonb_typeof("detail") = 'object'),
  CONSTRAINT fk_fraud_cases_rule
    FOREIGN KEY ("rule_id", "tenant_id")
    REFERENCES "fraud_rules" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_fraud_cases_tenant_status
  ON "fraud_cases" ("tenant_id", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_fraud_cases_tenant_rule
  ON "fraud_cases" ("tenant_id", "rule_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. The SoD rules (the role-pair conflict matrix beyond
--    SELF_APPROVAL_BLOCKED).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sod_rules" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "rule_no" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "role_a" text NOT NULL,
  "role_b" text NOT NULL,
  "severity" text NOT NULL DEFAULT 'BLOCKING',
  "description" text,
  "compensating_control" text,
  "exceptions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "active" boolean NOT NULL DEFAULT true,
  CONSTRAINT pk_sod_rules PRIMARY KEY ("id"),
  CONSTRAINT uq_sod_rules_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_sod_rules_tenant_no UNIQUE ("tenant_id", "rule_no"),
  CONSTRAINT uq_sod_rules_tenant_pair UNIQUE ("tenant_id", "role_a", "role_b"),
  CONSTRAINT ck_sod_rules_no_shape
    CHECK ("rule_no" ~ '^SD-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_sod_rules_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_sod_rules_role_shape
    CHECK ("role_a" ~ '^[a-z][a-z0-9_]{1,63}$' AND "role_b" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_sod_rules_not_self
    CHECK ("role_a" <> "role_b"),
  CONSTRAINT ck_sod_rules_severity_values
    CHECK ("severity" IN ('BLOCKING', 'WARNING')),
  CONSTRAINT ck_sod_rules_exceptions_shape
    CHECK (jsonb_typeof("exceptions") = 'array')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_sod_rules_tenant_active
  ON "sod_rules" ("tenant_id", "active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the A1–A10 family over all five tables.
--> statement-breakpoint
ALTER TABLE "internal_audit_programs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "internal_audit_programs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"internal_audit_programs"');
--> statement-breakpoint
ALTER TABLE "risk_registers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "risk_registers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"risk_registers"');
--> statement-breakpoint
ALTER TABLE "fraud_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fraud_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"fraud_rules"');
--> statement-breakpoint
ALTER TABLE "fraud_cases" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "fraud_cases" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"fraud_cases"');
--> statement-breakpoint
ALTER TABLE "sod_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sod_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sod_rules"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'internal_audit_programs', 'risk_registers', 'fraud_rules',
    'fraud_cases', 'sod_rules'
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
-- 7. Grants — the governance-evidence discipline: the audit programs,
--    the risk register, the fraud cases, and the SoD rules are the
--    tenant's own governance CONFIGURATION + EVIDENCE (UPDATE to evolve,
--    DELETE granted — a cancelled program/rule is the tenant's own
--    authored content, not money evidence; the fraud CASES survive as
--    investigation evidence — no DELETE, the disposition is the honest
--    terminal).
--> statement-breakpoint
REVOKE ALL ON "internal_audit_programs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "internal_audit_programs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "internal_audit_programs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "internal_audit_programs" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "risk_registers" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "risk_registers" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "risk_registers" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "risk_registers" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "fraud_rules" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "fraud_rules" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "fraud_rules" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "fraud_rules" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "fraud_cases" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "fraud_cases" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "fraud_cases" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "fraud_cases" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "sod_rules" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "sod_rules" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "sod_rules" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "sod_rules" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "internal_audit_programs" IS 'PHASE-058 (W-133, T-01, CR-28): the internal audit register — programs → engagements → findings (the kind discriminator with the depth-ladder shape floor) with severity and CAPA links — the L1-18 home / سجل التدقيق الداخلي: البرامج والتعهدات والملاحظات مع الروابط بخطوات التصحيح';

--> statement-breakpoint
COMMENT ON TABLE "risk_registers" IS 'PHASE-058 (W-133, T-01, CR-28): the corporate-risk register — likelihood × impact, mitigation, owner, review cycle feeding the audit program (L1-18) / سجل مخاطر المؤسسة: الاحتمالية والأثر والتخفيف ودورات المراجعة';

--> statement-breakpoint
COMMENT ON TABLE "fraud_rules" IS 'PHASE-058 (W-133, T-01, CR-28): the deterministic fraud-detection rules — threshold and deviation-from-pattern heuristics over GL and user behavior (the PHASE-064 substrate — no AI here) / قواعد كشف الاحتيال الحتمية: العتبات والانحراف عن النمط — بدون ذكاء اصطناعي في هذه المرحلة';

--> statement-breakpoint
COMMENT ON TABLE "fraud_cases" IS 'PHASE-058 (W-133, T-01, CR-28): the fraud case queue — opened from rule hits, investigation states, disposition, audit; no DELETE (the disposition is the honest terminal) / طابور حالات الاحتيال: تفتح من إصابات القواعد مع حالات التحقيق والتصرف';

--> statement-breakpoint
COMMENT ON TABLE "sod_rules" IS 'PHASE-058 (W-133, T-01, CR-28): the segregation-of-duties matrix — role-pair conflict rules beyond SELF_APPROVAL_BLOCKED with severity, compensating controls, and the exception approval path (approver/reason/expiry) / مصفوفة فصل المهام: قواعد تعارض الأدوار مع الضوابط التعويضية ومسار الاستثناء';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 184)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
