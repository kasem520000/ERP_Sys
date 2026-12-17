-- PHASE-065 (W-268 — T-01, CR-35, dated 2026-12-17) ·
-- migration 0236 · THE GROWTH CHANNEL SLOT (the master plan's D-01 shape
-- + D-02/D-03/D-05/D-06 floors; the 0233 table-migration precedent):
-- the FIVE channel tables of the Growth Platform & Customer Success
-- family (CR-35 — referral program + partner/reseller program with
-- margin management; DF-36…DF-50, TB-26…TB-30):
--
--   §1 referral_codes (TENANT-SCOPED, D-03: the referrer tenant's own
--     codes — apply_tenant_policy + the registry + the A1–A10 family):
--     the public code register with the shape floor (^[A-Z0-9]{6,24}$),
--     the ACTIVE/RETIRED ladder, and the redemption cap arithmetic
--     (max_redemptions NULL = unlimited; the count never exceeds the
--     cap).
--   §2 reward_credits (TENANT-SCOPED, APPEND-ONLY — the D-07 credit
--     ledger law): grant rows positive + application rows negative; the
--     balance is a SUM over the ledger, NEVER a mutated balance column;
--     the source-shape CHECKs make the two row kinds structurally
--     disjoint (a REFERRAL_GRANT carries the code + the attributed
--     tenant; an INVOICE_APPLICATION carries the applied invoice);
--     INSERT + SELECT only (the 0233 ai_interactions class — a ledger
--     line is a fact). The plans.priceAmount tables are NEVER touched
--     (the phase doc §2 item 1's own letter).
--   §3 partner_accounts (PLATFORM-SCOPED, D-09: the 0193
--     platform_scope_only law — the platform GUC the ONLY policy axis,
--     no tenant GUC ever opens it): the partner/reseller register with
--     the code shape floor + the margin band (0..100) + the
--     login_secret_hash (the "{salt}.{secret}" credential shape's
--     hashed side, length >= 64 when present).
--   §4 partner_tenant_links (PLATFORM-SCOPED): the attribution +
--     RECORDED-CONSENT link — acceptance #3's own letter "no tenant
--     data access without recorded consent" cannot ride a bare uuid[]
--     column (D-02's honest addition): the link row carries
--     consent_granted_at/by/scope with the review-pair law
--     (consent_granted_at ⇔ consent_granted_by complete together — the
--     062 published_at shape) and the closed consent_scope vocabulary
--     (STATUS_ONLY).
--   §5 partner_commission_statements (PLATFORM-SCOPED): the monthly
--     margin statements — statements, NEVER payouts or postings (CR-29's
--     deferred-payouts decision held; D-21's posting-engine monopoly);
--     the tie CHECK makes commission_amount exactly the
--     revenue × margin product at the money-decimals scale (the D-15
--     reconciliation discipline at the schema floor).
--
--   THE D-01 DISCLOSURE: the chain 235 → 236 · ENTITY_CATALOG 493 →
--   498 (FIVE tables this slot) · the permissions drift 477 UNCHANGED
--   this slot (the SIX growth keys land in 0239 — the grants ALWAYS
--   last, the 0215/0228/0231/0234 precedent) · ROUTE_PERMISSIONS
--   1,792 UNCHANGED (keys-seed-first — the 0169 §3 precedent: zero
--   routes before the service waves).
--
--   THE DEFINER-PROJECTION DISCLOSURE (the 0198 precedent, re-pinned):
--   the consent-gated partner-portal projections + the public
--   submit/vote/list projections ride SECURITY DEFINER functions that
--   land as their OWN dated in-flight slots WITH their service waves
--   (W-270/W-271/W-278) — never here, never a policy widening on any
--   table (D-04's platform-aggregate law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. referral_codes (D-03 tenant-scoped + D-08: the referrer tenant's
--    own public code register — the attribution act's own lookup anchor).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "referral_codes" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "code" varchar(24) NOT NULL,
  "label" varchar(120),
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "max_redemptions" integer,
  "redemption_count" integer NOT NULL DEFAULT 0,
  CONSTRAINT pk_referral_codes PRIMARY KEY ("id"),
  CONSTRAINT uq_referral_codes_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_referral_codes_code_shape
    CHECK ("code" ~ '^[A-Z0-9]{6,24}$'),
  CONSTRAINT ck_referral_codes_status_values
    CHECK ("status" IN ('ACTIVE', 'RETIRED')),
  CONSTRAINT ck_referral_codes_redemptions
    CHECK (
      ("max_redemptions" IS NULL)
      OR ("max_redemptions" >= 1 AND "redemption_count" >= 0
          AND "redemption_count" <= "max_redemptions")
    )
);

--> statement-breakpoint
-- The registration lookup anchor (the public code resolved at the
-- register DTO — the OA-06 budget row P1, EXPLAIN-verified on the
-- seeded corpus at the foundation spec).
CREATE UNIQUE INDEX IF NOT EXISTS uq_referral_codes_code
  ON "referral_codes" ("code");

--> statement-breakpoint
-- The balance folds + the tenant's own code board (the referrer's
-- code list — the OA-06 budget row P2).
CREATE INDEX IF NOT EXISTS ix_referral_codes_tenant
  ON "referral_codes" ("tenant_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. reward_credits (D-07 — the append-only credit ledger: grant rows
--    positive, application rows negative; the balance is a SUM, never a
--    mutated column; the application rides the EXISTING billing seam,
--    the price tables never touched).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "reward_credits" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "amount" numeric(19,4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "source_type" varchar(30) NOT NULL,
  "source_referral_code" varchar(24),
  "attributed_tenant_id" uuid,
  "applied_invoice_id" uuid REFERENCES "subscription_invoices" ("id") ON DELETE RESTRICT,
  "granted_by" varchar(100),
  "note" varchar(200),
  CONSTRAINT pk_reward_credits PRIMARY KEY ("id"),
  CONSTRAINT uq_reward_credits_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_reward_credits_amount_nonzero
    CHECK ("amount" <> 0),
  CONSTRAINT ck_reward_credits_source_type_values
    CHECK ("source_type" IN ('REFERRAL_GRANT', 'INVOICE_APPLICATION')),
  CONSTRAINT ck_reward_credits_grant_shape
    CHECK (
      ("source_type" = 'REFERRAL_GRANT')
      = ("amount" > 0 AND "source_referral_code" IS NOT NULL
         AND "attributed_tenant_id" IS NOT NULL)
    ),
  CONSTRAINT ck_reward_credits_application_shape
    CHECK (
      ("source_type" = 'INVOICE_APPLICATION')
      = ("amount" < 0 AND "applied_invoice_id" IS NOT NULL)
    )
);

--> statement-breakpoint
-- The balance fold's own probe (the tenant's credit ledger newest-first
-- — the OA-06 budget row P3).
CREATE INDEX IF NOT EXISTS ix_reward_credits_tenant
  ON "reward_credits" ("tenant_id");

--> statement-breakpoint
-- The application history probe (the per-invoice application lookup —
-- the OA-06 budget row P4).
CREATE INDEX IF NOT EXISTS ix_reward_credits_application
  ON "reward_credits" ("tenant_id", "applied_invoice_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. partner_accounts (D-09 — the platform-scoped partner/reseller
--    register: the margin band + the hashed portal credential; the
--    platform GUC the only policy axis).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "partner_accounts" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "code" varchar(20) NOT NULL,
  "name" varchar(120) NOT NULL,
  "contact_name" varchar(120),
  "contact_email" varchar(254) NOT NULL,
  "margin_percent" numeric(5,2) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "login_secret_hash" varchar(200),
  CONSTRAINT pk_partner_accounts PRIMARY KEY ("id"),
  CONSTRAINT ck_partner_accounts_code_shape
    CHECK ("code" ~ '^[A-Z0-9]{4,20}$'),
  CONSTRAINT ck_partner_accounts_margin_band
    CHECK ("margin_percent" >= 0 AND "margin_percent" <= 100),
  CONSTRAINT ck_partner_accounts_status_values
    CHECK ("status" IN ('ACTIVE', 'SUSPENDED', 'RETIRED')),
  CONSTRAINT ck_partner_accounts_secret_hash_shape
    CHECK ("login_secret_hash" IS NULL OR length("login_secret_hash") >= 64)
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_accounts_code
  ON "partner_accounts" ("code");

--> statement-breakpoint
-- The partners board's live-fleet probe (the ACTIVE partners console
-- listing).
CREATE INDEX IF NOT EXISTS ix_partner_accounts_status
  ON "partner_accounts" ("status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. partner_tenant_links (D-02/D-09 — the attribution + RECORDED-CONSENT
--    link: a partner without a recorded consent row sees NOTHING; the
--    tenant data access is consent-gated by construction).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "partner_tenant_links" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "partner_id" uuid NOT NULL REFERENCES "partner_accounts" ("id") ON DELETE CASCADE,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "attributed_at" timestamptz NOT NULL DEFAULT now(),
  "consent_granted_at" timestamptz,
  "consent_granted_by" varchar(100),
  "consent_scope" varchar(20),
  CONSTRAINT pk_partner_tenant_links PRIMARY KEY ("id"),
  CONSTRAINT ck_partner_tenant_links_consent_pair
    CHECK (("consent_granted_at" IS NULL) = ("consent_granted_by" IS NULL)),
  CONSTRAINT ck_partner_tenant_links_consent_scope_values
    CHECK ("consent_scope" IS NULL OR "consent_scope" IN ('STATUS_ONLY'))
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_tenant_links_pair
  ON "partner_tenant_links" ("partner_id", "tenant_id");

--> statement-breakpoint
-- The reverse attribution lookup (the tenant's partner status probe —
-- the OA-06 budget row P5).
CREATE INDEX IF NOT EXISTS ix_partner_tenant_links_tenant
  ON "partner_tenant_links" ("tenant_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. partner_commission_statements (D-09/CR-29 — the monthly margin
--    statements: statements, never payouts, never postings; the tie
--    CHECK pins commission_amount to the revenue × margin product at
--    the money-decimals scale).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "partner_commission_statements" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "partner_id" uuid NOT NULL REFERENCES "partner_accounts" ("id") ON DELETE RESTRICT,
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  "attributed_revenue" numeric(19,4) NOT NULL DEFAULT 0,
  "margin_percent" numeric(5,2) NOT NULL,
  "commission_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "currency_code" varchar(3) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  "computed_at" timestamptz,
  "computed_by" varchar(100),
  CONSTRAINT pk_partner_commission_statements PRIMARY KEY ("id"),
  CONSTRAINT ck_partner_commission_period_order
    CHECK ("period_end" > "period_start"),
  CONSTRAINT ck_partner_commission_amounts_nonnegative
    CHECK ("attributed_revenue" >= 0 AND "commission_amount" >= 0),
  CONSTRAINT ck_partner_commission_margin_band
    CHECK ("margin_percent" >= 0 AND "margin_percent" <= 100),
  CONSTRAINT ck_partner_commission_status_values
    CHECK ("status" IN ('DRAFT', 'FINAL')),
  CONSTRAINT ck_partner_commission_tie
    CHECK (
      "commission_amount" = round(("attributed_revenue" * "margin_percent" / 100)::numeric, 4)
    )
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_commission_period
  ON "partner_commission_statements" ("partner_id", "period_start", "period_end");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the D-03 split: referral_codes + reward_credits are TENANT-
--    SCOPED (the 0200 §2 precedent verbatim: ENABLE + FORCE +
--    apply_tenant_policy + the purge-path guards for the offboarding
--    substrate); the three partner tables are PLATFORM-SCOPED (the
--    0193 §6 precedent: the platform GUC the ONLY policy axis — the
--    tenant GUC never opens them; the consent-gated partner reads
--    ride the definer projections landing at the service waves).
--> statement-breakpoint
ALTER TABLE "referral_codes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "referral_codes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"referral_codes"');
--> statement-breakpoint
ALTER TABLE "reward_credits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "reward_credits" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"reward_credits"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'referral_codes',
    'reward_credits'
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
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'partner_accounts',
    'partner_tenant_links',
    'partner_commission_statements'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS platform_scope_only ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY platform_scope_only ON public.%I TO erp_app, erp_readonly '
        || 'USING (erp.platform_scope_active()) WITH CHECK (erp.platform_scope_active())', t);
  END LOOP;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 7. Grants — the standing house discipline (the 0233/0193 shape):
--    referral_codes S/I/U (the tenant's own code register — the
--    RETIRED terminal is an UPDATE, never a DELETE); reward_credits
--    INSERT + SELECT ONLY (the append-only ledger — any UPDATE/DELETE
--    is grant-denied outright, the 0233 ai_interactions class); the
--    three platform registers carry the console's S/I/U under the
--    platform GUC; read to erp_readonly + erp_definer (the 0200 §3
--    shape).
--> statement-breakpoint
REVOKE ALL ON "referral_codes", "reward_credits", "partner_accounts", "partner_tenant_links", "partner_commission_statements" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "referral_codes" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "reward_credits" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "partner_accounts" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "partner_tenant_links" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "partner_commission_statements" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "referral_codes", "reward_credits", "partner_accounts", "partner_tenant_links", "partner_commission_statements" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "referral_codes", "reward_credits", "partner_accounts", "partner_tenant_links", "partner_commission_statements" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "referral_codes" IS 'PHASE-065 (W-268, T-01, D-03/D-08; CR-35): the tenant''s own referral-code register — the public code shape floor, the ACTIVE/RETIRED ladder, and the redemption cap arithmetic (NULL cap = unlimited) / سجل رموز الإحالة للمستأجر: شكل الرمز العام وسلم الحالة وحساب سقف الاستبدال';
--> statement-breakpoint
COMMENT ON TABLE "reward_credits" IS 'PHASE-065 (W-268, T-01, D-07; CR-35): the append-only reward-credit ledger — grant rows positive + application rows negative, the balance is a SUM never a mutated column; the application rides the EXISTING billing seam and the price tables are never touched / سجل أرصدة المكافآت الملحق فقط: منح موجبة واستخدام سالبة والمجموع هو الرصيد، والتطبيق عبر مسار الفوترة القائم';
--> statement-breakpoint
COMMENT ON TABLE "partner_accounts" IS 'PHASE-065 (W-268, T-01, D-09; CR-35): the platform-scoped partner/reseller register — the margin band 0..100, the status ladder, and the hashed portal credential; platform-scope RLS only (no tenant GUC ever opens it) / سجل حسابات الشركاء على مستوى المنصة: نطاق العمولة وسلم الحالة وبيان الدخول المشفر';
--> statement-breakpoint
COMMENT ON TABLE "partner_tenant_links" IS 'PHASE-065 (W-268, T-01, D-02/D-09; CR-35): the attribution + RECORDED-CONSENT link — no tenant data access without the recorded consent row; the review-pair law (consent_granted_at ⇔ consent_granted_by) and the closed consent_scope vocabulary / ربط الإسناد والموافقة الموثقة: لا وصول لبيانات المستأجر دون سجل موافقة';
--> statement-breakpoint
COMMENT ON TABLE "partner_commission_statements" IS 'PHASE-065 (W-268, T-01, D-09/CR-29; CR-35): the monthly partner margin statements — statements, never payouts, never postings (the posting-engine monopoly held); the tie CHECK pins the commission to the revenue × margin product at the money-decimals scale / كشوف عمولات الشركاء الشهرية: بيانات لا مدفوعات ولا قيود، والربط الحسابي مقيد بالمساواة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 236)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
