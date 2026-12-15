-- PHASE-063 (W-230 — the plan-own foundation wave, dated 2026-12-14) ·
-- migration 0229 · THE LOCALIZATION SEASONS SLOT (CR-33 — the Gulf &
-- Arabic Differentiators foundation's first slot; the master plan's
-- D-01/D-05 shapes + THE D-02 CALENDAR RE-BIND): the season packs
-- (Ramadan/Hajj/Eid/custom — DF-02) + the season demand profiles feeding
-- the 043 reorder suggestions through the EXISTING MRP engine's demand
-- hooks (never a second reorder engine) + THE user_ui_preferences
-- EXTENSION — the additive `calendar` column.
--
--   §1 season_packs: the seasonal register — name/name_ar, the kind
--     (ramadan/hajj/eid/custom), THE GREGORIAN WINDOW (the fiscal
--     machinery stays Gregorian — the phase doc's own out-of-scope law:
--     no second fiscal-calendar engine), budget_template jsonb — the
--     payload the EXISTING budgeting module's planes consume, never a
--     parallel budgets table · shift_pattern jsonb — the payload the 045
--     roster engine consumes, never a second roster engine · status.
--   §2 season_demand_profiles: pack FK + item FK + the uplift/factor
--     fields + notes — the 043 reorder join's own source (the OA-06
--     budget row P2, EXPLAIN-verified on the largest seeded set at the
--     migration spec).
--   §3 THE user_ui_preferences EXTENSION (D-02 — the honest re-bind): the
--     phase doc says the calendar preference was "delivered by
--     PHASE-062" — but the DELIVERED table stores numerals only (062's
--     D-13 stored the numerals flag and rendered nothing). THIS slot
--     adds the calendar column itself: text IN
--     ('gregorian','hijri','dual') DEFAULT 'dual' — additive, existing
--     rows backfill to 'dual' (the phase's own letter is "dual-calendar
--     display everywhere" and the product is Arabic-canonical; the
--     fiscal periods stay Gregorian — a display layer ONLY). Disclosed
--     as this plan's own delta in the catalog row's dated note.
--
--   THE D-01/D-14 DISCLOSURE: the chain 228 → 229 · ENTITY_CATALOG
--   484 → 486 (TWO tables this slot; the three slots' +5 together:
--   484 → 489) · the permissions drift 467 UNCHANGED (the FIVE keys
--   land in 0231 — the grants ALWAYS last) · ROUTE_PERMISSIONS 1,742
--   UNCHANGED (keys-seed-first — the 0169 §3 precedent: zero routes
--   before the service waves).
--
--   The posting engine, the RLS model, the fiscal (Gregorian) calendar
--   machinery, and the audit §21 surfaces are NOT touched (the registers
--   are ADDITIVE localization planes; the MRP/roster/budgeting engines
--   consume them through their EXISTING hooks).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. season_packs (D-05 — the seasonal register; the budget/shift payloads
--    are DATA the existing engines consume, never parallel engines).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "season_packs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "name" text NOT NULL,
  "name_ar" text,
  "kind" text NOT NULL,
  "window_start" date NOT NULL,
  "window_end" date NOT NULL,
  "budget_template" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "shift_pattern" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" text NOT NULL DEFAULT 'draft',
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_season_packs PRIMARY KEY ("id"),
  CONSTRAINT uq_season_packs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_season_packs_tenant_name UNIQUE ("tenant_id", "name"),
  CONSTRAINT ck_season_packs_kind_values
    CHECK ("kind" IN ('ramadan', 'hajj', 'eid', 'custom')),
  CONSTRAINT ck_season_packs_window_order
    CHECK ("window_end" >= "window_start"),
  CONSTRAINT ck_season_packs_status_values
    CHECK ("status" IN ('draft', 'active', 'archived')),
  CONSTRAINT ck_season_packs_budget_shape
    CHECK (jsonb_typeof("budget_template") = 'object'),
  CONSTRAINT ck_season_packs_shift_shape
    CHECK (jsonb_typeof("shift_pattern") = 'object')
);

--> statement-breakpoint
-- The seasonal-board probe: the tenant's packs by kind and window (the
-- OA-06 budget row P1 — the EXPLAIN-verified hot path at the migration
-- spec).
CREATE INDEX IF NOT EXISTS ix_season_packs_tenant_kind_window
  ON "season_packs" ("tenant_id", "kind", "window_start");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. season_demand_profiles (D-05 — the per-item uplift register feeding
--    the 043 reorder suggestions through the EXISTING MRP demand hooks).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "season_demand_profiles" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "pack_id" uuid NOT NULL REFERENCES "season_packs" ("id") ON DELETE CASCADE,
  "item_id" uuid NOT NULL REFERENCES "items" ("id") ON DELETE RESTRICT,
  "uplift_pct" numeric(9,4) NOT NULL DEFAULT 0,
  "demand_factor" numeric(9,4),
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_season_demand_profiles PRIMARY KEY ("id"),
  CONSTRAINT uq_season_demand_profiles_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_season_demand_profiles_pack_item
    UNIQUE ("tenant_id", "pack_id", "item_id"),
  CONSTRAINT ck_season_demand_profiles_uplift
    CHECK ("uplift_pct" >= 0),
  CONSTRAINT ck_season_demand_profiles_factor
    CHECK ("demand_factor" IS NULL OR "demand_factor" > 0)
);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE user_ui_preferences EXTENSION (D-02 — the calendar preference
--    column itself; additive, DEFAULT 'dual', the 062 columns untouched).
--> statement-breakpoint
ALTER TABLE "user_ui_preferences" ADD COLUMN IF NOT EXISTS "calendar" text NOT NULL DEFAULT 'dual';
--> statement-breakpoint
ALTER TABLE "user_ui_preferences" DROP CONSTRAINT IF EXISTS ck_user_ui_preferences_calendar_values;
--> statement-breakpoint
ALTER TABLE "user_ui_preferences"
  ADD CONSTRAINT ck_user_ui_preferences_calendar_values
  CHECK ("calendar" IN ('gregorian', 'hijri', 'dual'));

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over the two registers (the 0200 §2
--    precedent verbatim: ENABLE + FORCE + apply_tenant_policy + the
--    purge-path guards for the offboarding substrate).
--> statement-breakpoint
ALTER TABLE "season_packs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "season_packs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"season_packs"');
--> statement-breakpoint
ALTER TABLE "season_demand_profiles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "season_demand_profiles" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"season_demand_profiles"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'season_packs',
    'season_demand_profiles'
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
-- 5. Grants — the standing house discipline: full CRUD to erp_app for
--    both registers (the seasonal board is the tenant's own live-config
--    management plane; the profiles are its per-item authoring plane);
--    read to erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "season_packs", "season_demand_profiles" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "season_packs" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "season_demand_profiles" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "season_packs", "season_demand_profiles" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "season_packs", "season_demand_profiles" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "season_packs" IS 'PHASE-063 (W-230, D-05): the season packs — Ramadan/Hajj/Eid/custom windows with the seasonal budget templates (consumed by the EXISTING budgeting planes) + the shift patterns (consumed by the 045 roster engine) — never a parallel engine (DF-02) / حزم المواسم: رمضان والحج والعيد والنوافذ المخصصة مع قوالب الموازنات الموسمية وأنماط الوردية الموسمية';
--> statement-breakpoint
COMMENT ON TABLE "season_demand_profiles" IS 'PHASE-063 (W-230, D-05): the per-item seasonal demand profiles — the uplift/factor fields feeding the 043 reorder suggestions through the EXISTING MRP engine''s demand hooks / ملفات الطلب الموسمية لكل صنف تغذي اقتراحات إعادة الطلب عبر محرك التخطيط القائم';
--> statement-breakpoint
COMMENT ON COLUMN "user_ui_preferences"."calendar" IS 'PHASE-063 (W-230, D-02 — the honest re-bind): the calendar display preference — gregorian/hijri/dual, DEFAULT dual (the phase doc cites a 062 preference that was never delivered; 062 stored numerals only — this column IS the preference); a DISPLAY layer only, the fiscal periods stay Gregorian / تفضيل عرض التقويم: ميلادي أو هجري أو مزدوج — طبقة عرض فقط والفترات المالية تبقى ميلادية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 229)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
