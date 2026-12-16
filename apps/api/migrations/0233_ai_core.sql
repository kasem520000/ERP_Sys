-- PHASE-064 (W-248 — T-01, the foundation wave, dated 2026-12-16) ·
-- migration 0233 · THE AI CORE SLOT (CR-34 — the formal reversal of the
-- documented non-goal #9 by register decision; the master plan's D-01
-- shapes + D-02/D-05/D-06/D-07/D-19 floors): the FOUR tenant-scoped
-- tables of the AI capability family — the guardrails are INVARIANTS,
-- not preferences (INV-045, the phase's own ID_LEDGER allocation).
--
--   §1 ai_settings: ONE row per tenant — the tenant opt-in (DEFAULT
--     FALSE — the INV-045 opt-in floor is the column's own default;
--     a fresh tenant is OFF by construction) · the provider
--     configuration as data (provider_id + provider_config jsonb — the
--     D-02 port law: the SECRET fields inside the config ride the 041
--     sealSecret envelope at the service plane, NEVER a plaintext
--     credential in the repo) · the cost caps (monthly_cost_cap
--     numeric(19,4) DEFAULT 0 — the fail-closed cap floor: a cap of
--     zero hard-stops every billable call until the owner raises it) ·
--     the alert threshold fraction (DEFAULT 80 — the operator notice
--     arm of D-19).
--   §2 ai_interactions: THE APPEND-ONLY AUDIT LEDGER — every model
--     call recorded (actor · feature · provider · model · the prompt
--     shape · the tools invoked · the result disposition); INSERT +
--     SELECT only (an audit row is a fact — corrections arrive as new
--     rows, the print_events/finops precedent). INV-045 clause (3)'s
--     own floor.
--   §3 ai_suggestions: the staged-draft ledger (the D-05 staging law
--     + the D-06 deterministic substrate): type/payload/status
--     (pending/accepted/rejected/dismissed) + the confidence + the
--     target entity refs + the provenance link to the producing
--     interaction where a model call produced it (the deterministic
--     suggesters carry no interaction — no model call, D-06); the
--     review pair law (reviewed_by ⇔ reviewed_at complete together —
--     the 062 published_at shape).
--   §4 ai_cost_ledgers: THE APPEND-ONLY COST LEDGER (INV-045 clause
--     (4)'s own floor): every call's tokens + cost + the accounting
--     period; INSERT + SELECT only (a cost line is never edited).
--
--   THE D-01/D-16 DISCLOSURE: the chain 232 → 233 · ENTITY_CATALOG
--   489 → 493 (FOUR tables this slot) · the permissions drift 472
--   UNCHANGED (the FIVE keys land in 0234 — the grants ALWAYS last,
--   the 0215/0228/0231 precedent) · ROUTE_PERMISSIONS 1,769 UNCHANGED
--   (keys-seed-first — the 0169 §3 precedent: zero routes before the
--   service waves) · PUBLIC_ROUTES 33 UNCHANGED (the intake webhook
--   lands at its own wave with its route row, D-09).
--
--   The posting engine, the RLS model, and the AP draft flow are NOT
--   touched: the AI family STAGES drafts and suggestions only (INV-045
--   clause (1) — no AI subsystem holds posting authority); the only
--   document-creation path rides the EXISTING SupplierInvoiceService
--   under the confirming user's identity at the review waves.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. ai_settings (D-02/D-19 — the tenant opt-in + the provider config as
--    data + the cost caps; ONE row per tenant, the UNIQUE floor).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_settings" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "opt_in" boolean NOT NULL DEFAULT false,
  "provider_id" text NOT NULL DEFAULT 'scripted',
  "provider_config" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "monthly_cost_cap" numeric(19,4) NOT NULL DEFAULT 0,
  "alert_threshold_pct" numeric(5,2) NOT NULL DEFAULT 80.00,
  "cost_currency" text NOT NULL DEFAULT 'USD',
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_ai_settings PRIMARY KEY ("id"),
  CONSTRAINT uq_ai_settings_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_ai_settings_tenant UNIQUE ("tenant_id"),
  CONSTRAINT ck_ai_settings_cap_nonnegative
    CHECK ("monthly_cost_cap" >= 0),
  CONSTRAINT ck_ai_settings_threshold_band
    CHECK ("alert_threshold_pct" > 0 AND "alert_threshold_pct" <= 100),
  CONSTRAINT ck_ai_settings_config_shape
    CHECK (jsonb_typeof("provider_config") = 'object')
);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. ai_interactions (INV-045 clause (3) — the append-only audit ledger
--    of every model call: the actor, the feature, the provider/model,
--    the prompt shape, the tools invoked, the disposition).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_interactions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "actor_user_id" uuid REFERENCES "users" ("id") ON DELETE RESTRICT,
  "feature" text NOT NULL,
  "provider_id" text NOT NULL,
  "model" text NOT NULL,
  "prompt_tokens" integer,
  "completion_tokens" integer,
  "tool_calls" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "outcome" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "disposition" text NOT NULL,
  "duration_ms" integer,
  CONSTRAINT pk_ai_interactions PRIMARY KEY ("id"),
  CONSTRAINT uq_ai_interactions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_ai_interactions_disposition_values
    CHECK ("disposition" IN ('answered', 'refused', 'error', 'staged', 'suggested', 'skipped')),
  CONSTRAINT ck_ai_interactions_tokens_nonnegative
    CHECK (
      ("prompt_tokens" IS NULL OR "prompt_tokens" >= 0)
      AND ("completion_tokens" IS NULL OR "completion_tokens" >= 0)
    ),
  CONSTRAINT ck_ai_interactions_duration_nonnegative
    CHECK ("duration_ms" IS NULL OR "duration_ms" >= 0)
);

--> statement-breakpoint
-- The audit listing (the tenant's interactions newest-first — the OA-06
-- budget row P1, EXPLAIN-verified on the seeded corpus at the
-- foundation spec).
CREATE INDEX IF NOT EXISTS ix_ai_interactions_tenant_created
  ON "ai_interactions" ("tenant_id", "created_at");

--> statement-breakpoint
-- The per-user review probe (the actor's own interaction history — the
-- OA-06 budget row P2).
CREATE INDEX IF NOT EXISTS ix_ai_interactions_tenant_actor
  ON "ai_interactions" ("tenant_id", "actor_user_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. ai_suggestions (D-05 the staging law + D-06 the deterministic
--    substrate — the drafts and suggestions ledger; INV-045 clause (1)'s
--    own register: every AI output that would mutate a financial record
--    lands HERE as a staged draft, never as a write).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_suggestions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "type" text NOT NULL,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" text NOT NULL DEFAULT 'pending',
  "confidence" numeric(9,4),
  "target_entity_type" text,
  "target_entity_id" uuid,
  "ai_interaction_id" uuid REFERENCES "ai_interactions" ("id") ON DELETE RESTRICT,
  "source" text NOT NULL DEFAULT 'inline',
  "reviewed_by" uuid REFERENCES "users" ("id") ON DELETE RESTRICT,
  "reviewed_at" timestamptz,
  "review_note" text,
  CONSTRAINT pk_ai_suggestions PRIMARY KEY ("id"),
  CONSTRAINT uq_ai_suggestions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_ai_suggestions_type_values
    CHECK ("type" IN ('ocr_invoice_draft', 'gl_account', 'bank_match', 'reorder_recommendation')),
  CONSTRAINT ck_ai_suggestions_status_values
    CHECK ("status" IN ('pending', 'accepted', 'rejected', 'dismissed')),
  CONSTRAINT ck_ai_suggestions_confidence_band
    CHECK ("confidence" IS NULL OR ("confidence" >= 0 AND "confidence" <= 1)),
  CONSTRAINT ck_ai_suggestions_payload_shape
    CHECK (jsonb_typeof("payload") = 'object'),
  CONSTRAINT ck_ai_suggestions_review_pair
    CHECK (("reviewed_by" IS NULL) = ("reviewed_at" IS NULL))
);

--> statement-breakpoint
-- The review board's queue probe (the tenant's pending suggestions by
-- type — the OA-06 budget row P3, EXPLAIN-verified at the foundation
-- spec).
CREATE INDEX IF NOT EXISTS ix_ai_suggestions_tenant_type_status
  ON "ai_suggestions" ("tenant_id", "type", "status");

--> statement-breakpoint
-- The contextual lookup probe (the per-target suggestions — the OA-06
-- budget row P4: the document-line and the rec-screen joins).
CREATE INDEX IF NOT EXISTS ix_ai_suggestions_tenant_target
  ON "ai_suggestions" ("tenant_id", "target_entity_type", "target_entity_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. ai_cost_ledgers (INV-045 clause (4) — the append-only cost ledger:
--    every call's tokens + cost + the accounting period; the hard-stop
--    check's own source).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_cost_ledgers" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "ai_interaction_id" uuid REFERENCES "ai_interactions" ("id") ON DELETE RESTRICT,
  "feature" text NOT NULL,
  "provider_id" text NOT NULL,
  "model" text NOT NULL,
  "input_tokens" integer NOT NULL DEFAULT 0,
  "output_tokens" integer NOT NULL DEFAULT 0,
  "cost_amount" numeric(19,4) NOT NULL,
  "currency_code" text NOT NULL DEFAULT 'USD',
  "period_start" date NOT NULL,
  CONSTRAINT pk_ai_cost_ledgers PRIMARY KEY ("id"),
  CONSTRAINT uq_ai_cost_ledgers_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_ai_cost_ledgers_cost_nonnegative
    CHECK ("cost_amount" >= 0),
  CONSTRAINT ck_ai_cost_ledgers_tokens_nonnegative
    CHECK ("input_tokens" >= 0 AND "output_tokens" >= 0)
);

--> statement-breakpoint
-- The cap check + the activity report's period probe (the tenant's
-- month-to-date cost — the OA-06 budget row P5, EXPLAIN-verified at the
-- foundation spec).
CREATE INDEX IF NOT EXISTS ix_ai_cost_ledgers_tenant_period
  ON "ai_cost_ledgers" ("tenant_id", "period_start");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over the four registers (the 0200 §2
--    precedent verbatim: ENABLE + FORCE + apply_tenant_policy + the
--    purge-path guards for the offboarding substrate).
--> statement-breakpoint
ALTER TABLE "ai_settings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_settings" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ai_settings"');
--> statement-breakpoint
ALTER TABLE "ai_interactions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_interactions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ai_interactions"');
--> statement-breakpoint
ALTER TABLE "ai_suggestions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_suggestions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ai_suggestions"');
--> statement-breakpoint
ALTER TABLE "ai_cost_ledgers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_cost_ledgers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ai_cost_ledgers"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'ai_settings',
    'ai_interactions',
    'ai_suggestions',
    'ai_cost_ledgers'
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
-- 6. Grants — the standing house discipline: ai_settings S/I/U (the
--    tenant's own configuration plane; a settings row is never
--    app-deleted) · ai_interactions INSERT + SELECT ONLY (the
--    append-only audit ledger — any UPDATE/DELETE is grant-denied
--    outright, the print_events/finops_cost_records precedent) ·
--    ai_suggestions S/I/U (the review states transition; the ledger is
--    retained — never app-deleted) · ai_cost_ledgers INSERT + SELECT
--    ONLY (a cost line is never edited); read to erp_readonly +
--    erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "ai_settings", "ai_interactions", "ai_suggestions", "ai_cost_ledgers" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "ai_settings" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "ai_interactions" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "ai_suggestions" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "ai_cost_ledgers" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "ai_settings", "ai_interactions", "ai_suggestions", "ai_cost_ledgers" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "ai_settings", "ai_interactions", "ai_suggestions", "ai_cost_ledgers" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "ai_settings" IS 'PHASE-064 (W-248, D-02/D-19; CR-34 the register-recorded reversal of non-goal #9): the tenant AI settings — the opt-in DEFAULT FALSE (a fresh tenant is OFF by construction, INV-045''s own floor), the provider configuration as data (the port law: secret fields sealed per the 041 envelope discipline, never plaintext in the repo), and the cost caps with the hard-stop floor (a cap of zero stops every billable call) / إعدادات الذكاء الاصطناعي للمستأجر: الاشتراك الافتراضي معطل، وإعداد المزود كبيانات، وسقوف التكلفة مع الإيقاف الصارم';
--> statement-breakpoint
COMMENT ON TABLE "ai_interactions" IS 'PHASE-064 (W-248; INV-045 clause 3): the append-only audit ledger of every model call — the actor, the feature, the provider/model, the prompt shape, the tools invoked, and the result disposition; INSERT + SELECT only (an audit row is a fact) / سجل تدقيق ملحق فقط لكل نداء نموذج: الفاعل والميزة والمزود والأدوات المستدعاة والنتيجة';
--> statement-breakpoint
COMMENT ON TABLE "ai_suggestions" IS 'PHASE-064 (W-248, D-05/D-06; INV-045 clause 1): the staged-drafts and suggestions ledger — every AI output that would mutate a financial record lands HERE as a staged draft for human confirmation, never as a write; the deterministic suggesters carry no model call (the 058 fence precedent) / سجل المسودات والاقتراحات: كل مخرج ذكاء اصطناعي يمس سجلاً ماليًا يُرحَّل هنا كمسودة بانتظار تأكيد بشري لا ككتابة';
--> statement-breakpoint
COMMENT ON TABLE "ai_cost_ledgers" IS 'PHASE-064 (W-248; INV-045 clause 4): the append-only cost ledger — every call''s tokens + cost + the accounting period; the tenant cap hard-stop''s own source (a cost line is never edited) / سجل التكاليف الملحق فقط: رموز وتكلفة كل نداء وفترته المحاسبية، ومصدر الإيقاف الصارم عند بلوغ السقف';
--> statement-breakpoint
COMMENT ON COLUMN "ai_settings"."opt_in" IS 'PHASE-064 (W-248; INV-045): the tenant opt-in — DEFAULT FALSE; a fresh tenant is OFF by construction and only the owner flips it (the register-recorded CR-34 guardrail) / اشتراك المستأجر: معطل افتراضياً ولا يفعله إلا المالك';
--> statement-breakpoint
COMMENT ON COLUMN "ai_settings"."monthly_cost_cap" IS 'PHASE-064 (W-248, D-19): the monthly cost cap in cost_currency — DEFAULT 0, the fail-closed floor (every billable call hard-stops until the owner raises it) / السقف الشهري للتكلفة: صفر افتراضياً — كل نداء خاضع للفاتورة يتوقف حتى يرفعه المالك';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 233)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
