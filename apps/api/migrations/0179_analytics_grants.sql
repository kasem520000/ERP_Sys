-- PHASE-057 (W-117 — T-02, dated 2026-12-07) ·
-- migration 0179 · THE DATA-ONLY GRANTS BLOCK (the 0169 pattern — the
-- 0044/0046/0047 → 0152/0158/0169 precedent): the SIX permission keys +
-- the ONE feature flag.
--
--   §1 THE SIX KEYS (D-16 — the drift 410 → 416, zero-drift from
--     the first increment, seed = mirror; the matrix §3.33 rows land in
--     the SAME increment — both sides together; the PERMISSION_SEED_
--     MIGRATIONS list extends in the SAME change — the 0152 lesson):
--     the builder — analytics.report_builder (the definitions + the
--     assembly execution: the dimension/measure picker over the governed
--     datasets) · the dashboards — analytics.dashboards (the widget
--     grids + the KPI tiles + the home strip) · the schedules —
--     analytics.schedules (the cron delivery register — the F-7 surface)
--     · the alerts — analytics.alerts (the threshold conditions) · the
--     KPI engine — analytics.kpi_engine (the definitions + the snapshot
--     materialization trigger) · the shares — analytics.shares (the
--     scoped-token issuance + revocation). Role grants: the owner
--     template holds ALL SIX (the BI-admin class); the analyst needs no
--     template here (no analyst template exists in the seeded set);
--     the accountant + viewer + cashier get NONE this wave (the
--     boards' read surface rides the module's own manage keys — the
--     0169 viewer precedent's own class).
--   §2 THE PLAN GRANTS (D-17 — the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the ONE feature
--     flag with THE UNDERSCORE SHAPE — analytics.self_service —
--     BUSINESS+ENTERPRISE (the Stage-14 enterprise sellable-foundation
--     promise; STARTER NONE). THE TEMPLATE-COMPOSABLE LETTER recorded:
--     the flag may compose into industry templates (the manifest
--     feature structure may enable it) — NO manifest enablement lands
--     THIS wave (no template requires BI by default).
--   §3 ROUTE_PERMISSIONS STAY 1,428 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave).
--
--   THE D-02/D-03 DISCLOSURE: the chain 178 → 179 · ENTITY_CATALOG 420
--   (ZERO table delta — this migration adds no tables; the four slots'
--   +8 together: 412 → 420) · the permissions drift 410 → 416 (the +6
--   keys, D-16 — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,428 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE SIX PERMISSION KEYS + the role grants (matrix §3.33;
--    the drift 410 → 416 — zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('analytics.report_builder', 'analytics', 'Build the governed-dataset reports — the dimension/measure picker, the structured picks, the live preview (never raw SQL — the W-116 assembly law) / بناء تقارير مجموعات البيانات المحكومة: منتقي الأبعاد والمقاييس والمعاينة الحية — لا SQL خام أبداً'),
('analytics.dashboards', 'analytics', 'Manage the self-service dashboards — the per-user and per-role widget grids and the KPI tiles / إدارة لوحات المعلومات الذاتية: شبكات الأدوات لكل مستخدم أو دور وبلاطات المؤشرات'),
('analytics.schedules', 'analytics', 'Manage the scheduled report delivery — the cron register and the email/WhatsApp dispatch through the 041 channels (the F-7 closure''s surface) / إدارة جدولة تسليم التقارير عبر كرون وقنوات البريد وواتساب — إغلاق F-7'),
('analytics.alerts', 'analytics', 'Manage the report alerts — the dataset/measure threshold conditions with the dedupe windows / إدارة تنبيهات التقارير: شروط العتبات مع نوافذ منع التكرار'),
('analytics.kpi_engine', 'analytics', 'Manage the KPI engine — the definitions, the period grains, the targets, and the snapshot materialization / إدارة محرّك مؤشرات الأداء: التعريفات وحبيبات الفترات والأهداف وتجسيد اللقطات'),
('analytics.shares', 'analytics', 'Issue and revoke the scoped, expiring, read-only report share tokens / إصدار وإلغاء رموز مشاركة التقارير الموثقة المؤقتة للقراءة فقط')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- The owner template holds ALL SIX (the BI-admin class — the 0169
-- integration-admin precedent: the schedules create outbound delivery
-- and the shares create access tokens, the riskiest acts on the plane).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'analytics.report_builder', 'analytics.dashboards', 'analytics.schedules',
  'analytics.alerts', 'analytics.kpi_engine', 'analytics.shares'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT/VIEWER/CASHIER TEMPLATES: NONE — the boards' read
-- surface rides the module's own manage keys (the 0169 viewer
-- precedent's own class).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the ONE flag on business + enterprise (D-17);
--    STARTER gets none; the template-composable letter recorded (no
--    manifest enablement lands this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'analytics.self_service'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('analytics.self_service' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 179)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
