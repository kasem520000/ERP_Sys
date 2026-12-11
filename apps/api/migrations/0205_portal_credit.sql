-- PHASE-060 (W-174 — T-01, dated 2026-12-12) ·
-- migration 0205 · THE PORTAL + CREDIT (CR-30 — the foundation's fifth
-- slot; the master plan's D-14/D-15 shapes): the customer-portal
-- account register (S-20 — the contact-scoped logins on the P-05/038
-- scoped-token precedent: hashed tokens, never plaintext, the
-- one-time reveal on invite; NEVER staff-capability inheritance) and
-- the partner credit-score register (the credit-risk complement to
-- the 039 dunning engine: the score class + the factors breakdown +
-- the review-trigger clock — complements, never duplicates, the
-- dunning ladder).
--
--   §1 portal_accounts: the contact-scoped login register — the
--     partner + contact link, the HASHED token (SHA-256 + salt — the
--     P-05 sealed pattern; the one-time reveal lands at invite time,
--     never stored plaintext), the status ladder INVITED → ACTIVE →
--     SUSPENDED, the locale preference, the last-login audit fields.
--     The portal session is a SCOPED token plane — NEVER a staff
--     session, NEVER identity-inheritance (the middleware resolves
--     the token to (partner, contact) only; the staff route table is
--     unreachable from the portal plane).
--   §2 partner_credit_scores: the score register — partner × the
--     computed score (0–100) + the class (A|B|C|D — mapped to the
--     0057 creditScoreClass columns the BR-001 credit check already
--     enforces through the 039 service's own path — never a second
--     write path) × the factors breakdown jsonb (the payment
--     behavior: the on-time ratio; the exposure: the open AR balance
--     vs the limit; the aging buckets) × the computed_at + the
--     computed_by. APPEND-ONLY history (a re-computation inserts a
--     fresh row — the honest history; the class flip rides the
--     partners update through the 039 service).
--
--   THE D-01 DISCLOSURE: the chain 204 → 205 · ENTITY_CATALOG 463 →
--   465 (TWO tables this slot; +17 together: 448 → 465) · the
--   permissions drift 442 unchanged (the ELEVEN keys land in 0206) ·
--   ROUTE_PERMISSIONS 1,607 unchanged (keys-seed-first; the portal
--   LOGIN public route lands with the portal wave's definer slot per
--   the 0188/0198 precedent).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. portal_accounts (D-14 — the contact-scoped login register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "portal_accounts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "partner_id" uuid NOT NULL REFERENCES "partners" ("id") ON DELETE CASCADE,
  "contact_id" uuid REFERENCES "partner_contacts" ("id") ON DELETE SET NULL,
  "display_name" text NOT NULL,
  "email" text,
  "token_hash" char(64) NOT NULL,
  "token_salt" char(32) NOT NULL,
  "token_revealed_at" timestamptz,
  "status" text NOT NULL DEFAULT 'INVITED',
  "locale" text NOT NULL DEFAULT 'ar',
  "last_login_at" timestamptz,
  "login_count" integer NOT NULL DEFAULT 0,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_portal_accounts PRIMARY KEY ("id"),
  CONSTRAINT uq_portal_accounts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_portal_accounts_partner_email UNIQUE NULLS NOT DISTINCT
    ("tenant_id", "partner_id", "email"),
  CONSTRAINT ck_portal_accounts_status_values
    CHECK ("status" IN ('INVITED', 'ACTIVE', 'SUSPENDED')),
  CONSTRAINT ck_portal_accounts_locale_values
    CHECK ("locale" IN ('ar', 'en')),
  CONSTRAINT ck_portal_accounts_name_shape
    CHECK (length("display_name") BETWEEN 1 AND 200),
  CONSTRAINT ck_portal_accounts_login_floor
    CHECK ("login_count" >= 0)
);

--> statement-breakpoint
-- The login probe: the hashed-token lookup (the scoped plane's ONE
-- index read per portal session).
CREATE UNIQUE INDEX IF NOT EXISTS uq_portal_accounts_token_hash
  ON "portal_accounts" ("token_hash");
--> statement-breakpoint
-- The console list: the tenant's portal accounts by partner.
CREATE INDEX IF NOT EXISTS ix_portal_accounts_tenant_partner
  ON "portal_accounts" ("tenant_id", "partner_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. partner_credit_scores (D-15 — the append-only score history).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "partner_credit_scores" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "partner_id" uuid NOT NULL REFERENCES "partners" ("id") ON DELETE CASCADE,
  "score" integer NOT NULL,
  "score_class" text NOT NULL,
  "factors" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "computed_at" timestamptz NOT NULL DEFAULT now(),
  "computed_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "review_task_id" uuid,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_partner_credit_scores PRIMARY KEY ("id"),
  CONSTRAINT uq_partner_credit_scores_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_partner_credit_scores_score_floor
    CHECK ("score" BETWEEN 0 AND 100),
  CONSTRAINT ck_partner_credit_scores_class_values
    CHECK ("score_class" IN ('A', 'B', 'C', 'D')),
  CONSTRAINT ck_partner_credit_scores_factors_shape
    CHECK (jsonb_typeof("factors") = 'object')
);

--> statement-breakpoint
-- The history scan: the partner's score rows, newest first.
CREATE INDEX IF NOT EXISTS ix_partner_credit_scores_tenant_partner
  ON "partner_credit_scores" ("tenant_id", "partner_id", "computed_at" DESC);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over the two registers (the 0200 §2
--    precedent verbatim).
--> statement-breakpoint
ALTER TABLE "portal_accounts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "portal_accounts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"portal_accounts"');
--> statement-breakpoint
ALTER TABLE "partner_credit_scores" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "partner_credit_scores" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"partner_credit_scores"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'portal_accounts',
    'partner_credit_scores'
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
-- 4. Grants — the standing house discipline (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "portal_accounts", "partner_credit_scores" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "portal_accounts" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "partner_credit_scores" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "portal_accounts", "partner_credit_scores" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "portal_accounts", "partner_credit_scores" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "portal_accounts" IS 'PHASE-060 (W-174, T-01, D-14): the customer-portal account register — contact-scoped logins on the hashed-token plane (the P-05/038 precedent); NEVER a staff session, NEVER identity-inheritance; the account sees ONLY its partner''s documents / حسابات بوابة العملاء: دخول بنطاق جهة الاتصال عبر رمز مُلبّد — ليس جلسة موظفين ولا وراثة صلاحيات';
--> statement-breakpoint
COMMENT ON TABLE "partner_credit_scores" IS 'PHASE-060 (W-174, T-01, D-15): the partner credit-score history — the computed score + class (A|B|C|D mapped to the 039 plane) + the factors breakdown; append-only rows; complements — never duplicates — the dunning ladder / تقييم ائتماني للشركاء: النتيجة والفئة والعوامل — تُضاف الصفوف فقط وتكمّل سلّم التحصيل ولا تكرره';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 205)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
