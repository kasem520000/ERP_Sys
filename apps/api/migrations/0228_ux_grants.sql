-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0228 · THE DATA-ONLY GRANTS BLOCK (the 0215 pattern — the
-- 0206/0215 precedent): the EIGHT permission keys + the FOUR feature
-- flags (CR-36 b + f — both sides together in the same increment: the
-- matrix §3.38 rows + the PERMISSION_SEED_MIGRATIONS list + the
-- permissions-drift spec's own copy extend in the SAME change — the
-- 0152/W-134 lesson).
--
--   §1 THE EIGHT KEYS (the drift 459 → 467, zero-drift from the first
--     increment, seed = mirror): the UX Excellence family —
--     ux.print-templates.manage (the template designer + the
--     watermark/stamp/batch/reprint planes) · ux.labels.manage (the
--     barcode label designer) · ux.comments.create (the record
--     comments + @mentions) · ux.comments.moderate (the edit/delete of
--     others' comments) · ux.bulk-operations.execute (the batch
--     runner) · ux.attachments.manage (the folders/versions acts on
--     the unified panel) · platform.branding.manage (the white-label
--     studio — the risky commercial plane, its own key) ·
--     platform.locales.manage (the locale-pack installs).
--     ROLE GRANTS: the OWNER template gets ALL EIGHT (the 0056 owner
--     law); the ACCOUNTANT gets ux.print-templates.manage (the
--     payslip/statement family the close reads); the SALES template
--     gets ux.comments.create (the record-collaboration plane); the
--     other templates get NONE. THE LEAST-PRIVILEGE FLOOR (the plan's
--     own reading, disclosed): dark mode, personalization, ⌘K, the
--     realtime channel, the PWA shell, the guidance layer, saved
--     views, and the column chooser ride the EXISTING keys + the
--     session plane — core UX, never new permission walls.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the FOUR feature
--     flags — ux.excellence_suite (the interaction-depth family) ·
--     ux.print_studio (the document-design family) ·
--     platform.theming.branding (the white-label studio — the 065
--     partner program's substrate) · platform.theming.locales (the
--     locale-pack plane) — ALL BUSINESS+ENTERPRISE (STARTER none; the
--     F1 law; no manifest enablement lands this wave). Dark mode +
--     the core personalization/realtime/guidance planes are available
--     on EVERY plan (the accessibility floor — TB-13's own letter;
--     the plan's own reading, disclosed at the master plan D-04).
--   §3 ROUTE_PERMISSIONS STAY 1,719 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 32. SESSION_ROUTES STAY 42.
--
--   THE D-01 DISCLOSURE: the chain 227 → 228 · ENTITY_CATALOG 484
--   (ZERO table delta — this migration adds no tables; the eight
--   schema slots' +12 together: 472 → 484) · the permissions drift
--   459 → 467 (the +8 keys — zero-drift from the first increment,
--   both sides together) · ROUTE_PERMISSIONS 1,719 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE EIGHT PERMISSION KEYS (matrix §3.38; the drift 459 → 467 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('ux.print-templates.manage', 'ux', 'Manage the print-template designer — the per-document-type layouts, the payslip template, the watermarks and DRAFT stamps, the batch print, and the reprint-with-reason log (FD-21…FD-27) / إدارة مصمم قوالب الطباعة: التخطيطات وقالب كشف الراتب والعلامات المائية والطباعة الجماعية وسجل أسباب إعادة الطباعة'),
('ux.labels.manage', 'ux', 'Manage the barcode label templates — the paper sizes, the barcode kinds, and the field mapping; the print path rides the ESC/POS label builders (FD-29) / إدارة قوالب ملصقات الباركود: الأحجام وأنواع الرموز وربط الحقول'),
('ux.comments.create', 'ux', 'Create the record comments with the @mentions — the per-record collaboration plane (FD-15/FD-16) / إنشاء تعليقات السجلات مع ذكر المستخدمين'),
('ux.comments.moderate', 'ux', 'Moderate the record comments — the edit and the soft-delete of others'' comments (FD-15) / إدارة تعليقات السجلات: تعديل وحذف تعليقات الآخرين'),
('ux.bulk-operations.execute', 'ux', 'Execute the batch operations — the bulk runner with the per-row permission re-check, the live progress, and the reversal-only undo (FD-01/FD-10) / تنفيذ العمليات الجماعية: فحص الصلاحية لكل صف والتقدم الحي والتراجع بالعكس فقط'),
('ux.attachments.manage', 'ux', 'Manage the unified attachments panel — the ECM-style folders and the version chains over the file register (FD-17) / إدارة لوحة المرفقات: المجلدات وسلسلة الإصدارات'),
('platform.branding.manage', 'platform', 'Manage the tenant white-label branding — the logo, the brand colors, and the login-screen configuration; the risky commercial plane with its own key (TB-03) / إدارة الهوية البيضاء للمستأجر: الشعار والألوان وشاشة الدخول'),
('platform.locales.manage', 'platform', 'Manage the locale packs — the installable additional-locale data planes (H-23) / إدارة حزم اللغات: بيانات اللغات الإضافية القابلة للتثبيت')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL EIGHT (the 0056 owner law: the tenant-
-- plane family rides the owner template; the platform.* pair rides it
-- too — the branding/locales planes are the TENANT's own white-label
-- acts, never the platform staff's console).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ux.print-templates.manage', 'ux.labels.manage', 'ux.comments.create',
  'ux.comments.moderate', 'ux.bulk-operations.execute', 'ux.attachments.manage',
  'platform.branding.manage', 'platform.locales.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — the print studio (the payslip/statement
-- family the close reads).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ux.print-templates.manage'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES TEMPLATE — the record-collaboration plane.
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ux.comments.create'
)
WHERE r."key" = 'sales' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE PURCHASING/WAREHOUSE/CASHIER/VIEWER/PAYROLL_OFFICER TEMPLATES: NONE
-- (the least-privilege floor disclosed at §1 — the core UX planes ride
-- the session plane, never these admin keys).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the FOUR flags on business + enterprise; STARTER
--    gets none; the template-composable letter recorded (no manifest
--    enablement lands this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ux.excellence_suite',
  'ux.print_studio',
  'platform.theming.branding',
  'platform.theming.locales'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('ux.excellence_suite' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ux.print_studio'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('ux.print_studio' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'platform.theming.branding'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('platform.theming.branding' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'platform.theming.locales'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('platform.theming.locales' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 228)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
