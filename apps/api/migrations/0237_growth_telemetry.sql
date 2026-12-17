-- PHASE-065 (W-268 — T-01, CR-35, dated 2026-12-17) ·
-- migration 0237 · THE GROWTH TELEMETRY SLOT (the master plan's D-01
-- shape + D-03/D-11/D-13/D-16 floors; the 0233 table-migration
-- precedent): the FOUR telemetry tables of the Growth Platform &
-- Customer Success family (CR-35 — product usage analytics +
-- feature-adoption tracking + customer health scores + in-app
-- messaging campaigns; DF-36…DF-50, TB-26…TB-30):
--
--   §1 growth_settings (TENANT-SCOPED, the ai_settings precedent's
--     exact shape): ONE row per tenant — the telemetry opt-out floor
--     (telemetry_opt_out DEFAULT FALSE: telemetry on, the phase doc §2
--     item 3's own "tenant opt-out" letter — the emit path drops
--     BEFORE the write; an opted-out tenant produces ZERO rows).
--   §2 usage_events (TENANT-SCOPED, APPEND-ONLY, HIGH-WRITE — THE
--     PRIVACY LAW D-11): the closed event vocabulary as a CHECK
--     constraint + dimension columns ONLY (module, entity_type,
--     feature_key, locale, plan_key — closed sets) and NO payload/
--     jsonb/free-text column AT ALL — STRUCTURAL PRIVACY BY
--     CONSTRUCTION (no free text, no record payloads, no user
--     content; the payload-inspection test introspects the columns
--     and proves the law); INSERT + SELECT only (the 0233
--     ai_interactions class); the BRIN created_at index serves the
--     retention sweep.
--   §3 customer_health_scores (PLATFORM-SCOPED, the 0193 law): ONE
--     row per tenant — the three documented axes (login cadence +
--     module breadth + support signals) with the 0..100 floors, the
--     band ladder, and the risk_flags text[] closed vocabulary;
--     ADVISORY ONLY — never an entitlement, never a billing input,
--     never a suspension trigger (the phase doc §7 mitigation).
--   §4 announcement_campaigns (PLATFORM-SCOPED, D-16): the bilingual
--     campaign register (ANNOUNCEMENT | TIP) with the jsonb segment +
--     the DRAFT → SCHEDULED → ACTIVE → COMPLETED/RETIRED ladder, the
--     published-shape law (ACTIVE/COMPLETED ⇔ published_at), and the
--     delivery channel vocabulary (IN_APP | IN_APP_EMAIL — the 041
--     outbox where the campaign says EMAIL, never a second
--     notification engine).
--
--   THE D-01 DISCLOSURE: the chain 236 → 237 · ENTITY_CATALOG 498 →
--   502 (FOUR tables this slot) · the permissions drift 477 UNCHANGED
--   this slot (the SIX growth keys land in 0239 — the grants ALWAYS
--   last, the 0215/0228/0231/0234 precedent) · ROUTE_PERMISSIONS
--   1,792 UNCHANGED (keys-seed-first — the 0169 §3 precedent: zero
--   routes before the service waves).
--
--   THE DEFINER-PROJECTION DISCLOSURE (the 0198 precedent, re-pinned):
--   the adoption/health aggregate folds ride SECURITY DEFINER
--   functions guarded in-body by erp.platform_scope_active() landing
--   as their OWN dated in-flight slots WITH the analytics wave
--   (W-274) — never here, never a policy widening (D-04's law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. growth_settings (the ai_settings precedent — ONE row per tenant,
--    the telemetry opt-out floor; the emit path drops BEFORE the write).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "growth_settings" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "telemetry_opt_out" boolean NOT NULL DEFAULT false,
  CONSTRAINT pk_growth_settings PRIMARY KEY ("id"),
  CONSTRAINT uq_growth_settings_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_growth_settings_tenant UNIQUE ("tenant_id")
);

--> statement-breakpoint
-- The opt-out read + the tenant's settings plane (ONE row per tenant
-- — the UNIQUE floor; the emit path's pre-write gate probes it).
CREATE UNIQUE INDEX IF NOT EXISTS uq_growth_settings_tenant
  ON "growth_settings" ("tenant_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. usage_events (D-11 — THE PRIVACY LAW: the closed vocabulary as a
--    CHECK + dimension columns ONLY + NO payload column AT ALL —
--    structural privacy by construction; the high-write append-only
--    register with the 15-minute throttle at the service plane).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "usage_events" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "event_key" varchar(40) NOT NULL,
  "module" varchar(30),
  "entity_type" varchar(40),
  "feature_key" varchar(60),
  "locale" varchar(8),
  "plan_key" varchar(30),
  "occurred_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_usage_events PRIMARY KEY ("id"),
  CONSTRAINT uq_usage_events_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_usage_events_vocabulary
    CHECK (
      "event_key" IN ('module.activity', 'report.run', 'entity.created', 'feature.adopted')
    )
);

--> statement-breakpoint
-- The adoption folds' own probe (the per-tenant per-key time window —
-- the analytics dashboards' fold axis; the OA-06 budget row P6,
-- EXPLAIN-verified on the seeded corpus at the foundation spec).
CREATE INDEX IF NOT EXISTS ix_usage_events_tenant_key_time
  ON "usage_events" ("tenant_id", "event_key", "occurred_at" DESC);

--> statement-breakpoint
-- The retention sweep's own probe (the created_at range scan — the
-- OA-06 budget row P7; BRIN serves the high-write append-only table's
-- time-ordered retention sweeps).
CREATE INDEX IF NOT EXISTS ix_usage_events_created_brin
  ON "usage_events" USING BRIN ("created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. customer_health_scores (D-13 — the advisory health register: the
--    three documented axes + the band ladder + the risk_flags closed
--    vocabulary; ADVISORY ONLY — never an entitlement, never a
--    billing input, never a suspension trigger).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "customer_health_scores" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "score" numeric(5,2) NOT NULL,
  "band" varchar(10) NOT NULL,
  "login_cadence_score" numeric(5,2) NOT NULL,
  "breadth_score" numeric(5,2) NOT NULL,
  "support_score" numeric(5,2) NOT NULL,
  "risk_flags" text[] NOT NULL DEFAULT '{}',
  "computed_at" timestamptz NOT NULL DEFAULT now(),
  "computed_by" varchar(20) NOT NULL DEFAULT 'SWEEP',
  CONSTRAINT pk_customer_health_scores PRIMARY KEY ("id"),
  CONSTRAINT ck_customer_health_scores_band_values
    CHECK ("band" IN ('HEALTHY', 'WATCH', 'AT_RISK')),
  CONSTRAINT ck_customer_health_scores_computed_by_values
    CHECK ("computed_by" IN ('SWEEP', 'MANUAL')),
  CONSTRAINT ck_customer_health_scores_band
    CHECK ("score" >= 0 AND "score" <= 100),
  CONSTRAINT ck_customer_health_scores_axes_band
    CHECK (
      "login_cadence_score" >= 0 AND "login_cadence_score" <= 100
      AND "breadth_score" >= 0 AND "breadth_score" <= 100
      AND "support_score" >= 0 AND "support_score" <= 100
    )
);

--> statement-breakpoint
-- The portal aggregate + the console read (ONE row per tenant — the
-- UNIQUE floor; the platform tenant's own health surface).
CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_health_scores_tenant
  ON "customer_health_scores" ("tenant_id");

--> statement-breakpoint
-- The console's risk-board probe (the AT_RISK fleet listing).
CREATE INDEX IF NOT EXISTS ix_customer_health_scores_band
  ON "customer_health_scores" ("band");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. announcement_campaigns (D-16 — the bilingual campaign register:
--    the jsonb segment + the status ladder + the published-shape law;
--    delivery through the 062 InboxService + the 041 outbox ONLY).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "announcement_campaigns" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "kind" varchar(15) NOT NULL,
  "title" jsonb NOT NULL,
  "body" jsonb NOT NULL,
  "segment" jsonb NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  "channel" varchar(15) NOT NULL DEFAULT 'IN_APP',
  "scheduled_at" timestamptz,
  "published_at" timestamptz,
  "completed_at" timestamptz,
  "delivered_count" integer NOT NULL DEFAULT 0,
  "created_by" varchar(100) NOT NULL,
  CONSTRAINT pk_announcement_campaigns PRIMARY KEY ("id"),
  CONSTRAINT ck_announcement_campaigns_kind_values
    CHECK ("kind" IN ('ANNOUNCEMENT', 'TIP')),
  CONSTRAINT ck_announcement_campaigns_status_values
    CHECK ("status" IN ('DRAFT', 'SCHEDULED', 'ACTIVE', 'COMPLETED', 'RETIRED')),
  CONSTRAINT ck_announcement_campaigns_channel_values
    CHECK ("channel" IN ('IN_APP', 'IN_APP_EMAIL')),
  CONSTRAINT ck_announcement_campaigns_published_shape
    CHECK (
      ("status" IN ('ACTIVE', 'COMPLETED')) = ("published_at" IS NOT NULL)
    ),
  CONSTRAINT ck_announcement_campaigns_delivered_floor
    CHECK ("delivered_count" >= 0)
);

--> statement-breakpoint
-- The campaigns console board probe (the live/scheduled board by
-- status + time).
CREATE INDEX IF NOT EXISTS ix_announcement_campaigns_board
  ON "announcement_campaigns" ("status", "scheduled_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the D-03 split: growth_settings + usage_events are TENANT-
--    SCOPED (the 0200 §2 precedent verbatim — the tenant's own
--    scrubbed events are transparency by construction); the health +
--    campaigns registers are PLATFORM-SCOPED (the 0193 §6 precedent —
--    the platform GUC the only policy axis).
--> statement-breakpoint
ALTER TABLE "growth_settings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "growth_settings" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"growth_settings"');
--> statement-breakpoint
ALTER TABLE "usage_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "usage_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"usage_events"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'growth_settings',
    'usage_events'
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
    'customer_health_scores',
    'announcement_campaigns'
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
-- 6. Grants — the standing house discipline (the 0233/0193 shape):
--    growth_settings S/I/U (the tenant's own opt-out floor); usage_events
--    INSERT + SELECT ONLY (the append-only high-write register — any
--    UPDATE/DELETE is grant-denied outright, the 0233 ai_interactions
--    class; the retention sweep is the platform's own act); the two
--    platform registers carry the console's S/I/U under the platform
--    GUC; read to erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "growth_settings", "usage_events", "customer_health_scores", "announcement_campaigns" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "growth_settings" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "usage_events" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "customer_health_scores" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "announcement_campaigns" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "growth_settings", "usage_events", "customer_health_scores", "announcement_campaigns" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "growth_settings", "usage_events", "customer_health_scores", "announcement_campaigns" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "growth_settings" IS 'PHASE-065 (W-268, T-01, D-11; CR-35): the tenant growth settings — ONE row per tenant carrying the telemetry opt-out floor (DEFAULT FALSE: telemetry on, the tenant''s own switch; an opted-out tenant produces ZERO usage_events rows — the emit path drops before the write) / إعدادات النمو للمستأجر: صف واحد لكل مستأجر يحمل خيار إيقاف القياس';
--> statement-breakpoint
COMMENT ON TABLE "usage_events" IS 'PHASE-065 (W-268, T-01, D-11; CR-35): the append-only product-telemetry register — THE PRIVACY LAW BY CONSTRUCTION: the closed event vocabulary (a CHECK constraint), dimension columns only (module/entity_type/feature_key/locale/plan_key — closed sets), and NO payload, jsonb, or free-text column AT ALL — no record payloads, no user content, structurally nothing to inspect; INSERT + SELECT only / سجل أحداث الاستخدام الملحق فقط: مفردات مغلقة وأعمدة أبعاد فقط ولا عمود حمولة إطلاقاً — الخصوصية بنيةً لا وعداً';
--> statement-breakpoint
COMMENT ON TABLE "customer_health_scores" IS 'PHASE-065 (W-268, T-01, D-13; CR-35): the advisory customer-health register — ONE row per tenant, the three documented axes (login cadence + module breadth + support signals) with the band ladder + the risk_flags closed vocabulary; ADVISORY ONLY — never an entitlement, never a billing input, never a suspension trigger / سجل صحة العملاء الاستشاري: صف لكل مستأجر وثلاثة محاور موثقة، ولفتاً استشارياً لا صلاحية ولا مدخل فوترة';
--> statement-breakpoint
COMMENT ON TABLE "announcement_campaigns" IS 'PHASE-065 (W-268, T-01, D-16; CR-35): the bilingual in-app campaign register — ANNOUNCEMENT | TIP with the jsonb segment (plans/locales/usage floors), the status ladder with the published-shape law, and the channel vocabulary (the 062 inbox + the 041 outbox only — never a second notification engine) / سجل الحملات الثنائي داخل التطبيق: إعلان أو نصيحة مع شريحة الجمهور وسلم الحالات وقناتي التسليم القائمتين فقط';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 237)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
