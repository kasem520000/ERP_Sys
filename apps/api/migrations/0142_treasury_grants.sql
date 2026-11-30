-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0142 · THE DATA-ONLY GRANTS BLOCK (the 0098/0103/0108/
-- 0116/0122/0130 §5 pattern): the FOURTEEN accounting.*/treasury.*
-- permission keys + the TWELVE feature flags on business+enterprise
-- at the declared neutral zero — the owner's approval dispatch §1a
-- ruling (ب), 2026-11-30: «أعتمد المفاتيح الأربعة عشر عبر
-- accounting.* و treasury.* (الانحراف 366 → 380 من أول تزايد)
-- والأعلام الاثني عشر كما اقترحت — أعلام الوثيقة الثمانية + الأربعة
-- الحاملة لإضافات v3.1/v3.2 — على business+enterprise في الصفر
-- المحايد المعلن».
--
--   §1 THE FOURTEEN KEYS (D-03 — the drift 366 → 380, zero-drift from
--     the first increment, seed = mirror; the matrix §3.1/§3.4 rows
--     land in the SAME increment — both sides together):
--     the accounting six — accounting.dimensions.manage (A-01) ·
--     accounting.revaluation.run (A-03/G-68 — the run register's own
--     key; the legacy G-19 surface's treasury.fx_revaluation.run
--     stands untouched in the 366) · accounting.netting.manage
--     (A-09/G-69) · accounting.intercompany.manage (A-10/G-70 + the
--     R-07 trade links) · accounting.segments.view (A-06) ·
--     accounting.periods.compare (PP-05/PP-09/A-04 — the period
--     close/compare plane);
--     the treasury eight — treasury.forecasts.manage (A-08/T-01) ·
--     treasury.position.view (T-02) · treasury.guarantees.manage
--     (T-03) · treasury.vaults.manage (T-07/T-08) ·
--     treasury.transfers.clearing (T-06 — the in-transit clearing
--     surface) · treasury.card_reconciliation.manage (T-09/T-10) ·
--     treasury.custody.manage (T-11) · treasury.employee_spend.manage
--     (L1-07/08/09 — the employee-spend family: travel + per-diem +
--     mileage + cards).
--     Role grants: the owner template holds all fourteen; the
--     accountant template the finance-plane keys (the dimensions ·
--     revaluation · netting · intercompany · segments · compare ·
--     forecasts · position · guarantees · vaults · clearing · card
--     reconciliation · custody · employee spend — the accountant is
--     these surfaces' daily user, the existing
--     treasury.fx_revaluation.run precedent's own class; the viewer
--     template the two pure-read keys: segments.view + position.view).
--   §2 THE PLAN GRANTS (D-04 — the 0130 precedent verbatim): business
--     + enterprise carry the TWELVE FEATURE FLAGS — the doc §4's eight
--     (accounting.dimensions · accounting.revaluation ·
--     accounting.netting · accounting.intercompany ·
--     treasury.forecasts · treasury.position · treasury.guarantees ·
--     treasury.vaults) + the four the v3.1/v3.2 scope additions carry
--     (treasury.travel · treasury.cards · accounting.dualbook ·
--     accounting.ic_trade — [the F1 dated correction, 2026-11-30: the
--     plan's D-04 letter spelled it ic-trade; the entitlements
--     key-shape floor (0122's CHECK) admits the platform's underscore
--     segments ONLY — the hyphen 23514-ed the onboarding provisioning
--     path at W-52's first full-envelope run; renamed at every site,
--     the 0122 bare-plan-key widening precedent NOT spent on a
--     cosmetic hyphen]). STARTER GETS NONE. NO INDUSTRY-TEMPLATE
--     MANIFEST ENABLEMENTS (the capabilities matrix stays agreeing
--     with zero delta — plan-gated, never template-gated).
--   §3 ROUTE_PERMISSIONS STAYS 1,222 (keys-seed-first — the 0116 §1
--     precedent: zero routes before the W-54+ service waves; the
--     routes ledger's every change carries its dated note at the
--     landing wave).
--
--   THE D-02 DISCLOSURE: the chain 141 → 142 · ENTITY_CATALOG 382
--   (ZERO table delta — this migration adds no tables; the eleven
--   slots' +22 together: 360 → 382) · the permissions drift 366 → 380
--   (the +14 keys, D-03 — zero-drift from the first increment, both
--   sides together) · ROUTE_PERMISSIONS 1,222 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE FOURTEEN PERMISSION KEYS + the role grants (matrix §3.1/§3.4;
--    the drift 366 → 380 — zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('accounting.dimensions.manage', 'accounting', 'Manage the analytic dimensions — the definitions register, the HOT/BAG kinds, the value registries (A-01) / إدارة الأبعاد التحليلية: سجل التعريفات وأنواعها وسجلات القيم'),
('accounting.revaluation.run', 'accounting', 'Run the FX revaluation — the per-period run register, approval-gated, the auto-reversal pair (A-03/G-68) / تنفيذ إعادة تقييم العملات: سجل الدورات لكل فترة، بموافقة، مع عكس الفترة التالية'),
('accounting.netting.manage', 'accounting', 'Manage the AR/AP netting documents for dual-role partners — the paired applications, the zero-sum (A-09/G-69) / إدارة مستندات مقاصة الذمم للطرف المزدوج: التطبيقات المزدوجة والمجموع الصفري'),
('accounting.intercompany.manage', 'accounting', 'Manage the intercompany vouchers and the IC trade links — the paired per-tenant journals, zero cross-tenant writes (A-10/G-70, R-07) / إدارة الإيصالات بين الشركات وروابطها: القيود المزدوجة لكل مستأجر وبلا أي كتابة عابرة'),
('accounting.segments.view', 'accounting', 'View the segment P&L statements and the segment picker on the financial statements (A-06) / عرض قوائم الأرباح المرحلية ومنتقي القطاعات في القوائم المالية'),
('accounting.periods.compare', 'accounting', 'The period close/compare plane — the closing checklist console and the one-click period-vs-period comparison (PP-05/PP-09) / مستوى الإقفال والمقارنة: وحدة إقفال الفترات ومقارنة الفترة بالفترة بنقرة واحدة'),
('treasury.forecasts.manage', 'treasury', 'Manage the cash-flow forecasts — the AR/AP aging, recurring, and budget-schedule assembly (A-08) / إدارة توقعات التدفق النقدي: تجميع أعمار الذمم والقيود المتكررة وجداول الموازنات'),
('treasury.position.view', 'treasury', 'View the daily cash position — the per-account, per-currency drill-down (T-02) / عرض المركز النقدي اليومي: التفصيل لكل حساب وعملة'),
('treasury.guarantees.manage', 'treasury', 'Manage the bank guarantees register — issue/expiry/margin with the expiry alerts (T-03) / إدارة سجل الضمانات البنكية: الإصدار والانتهاء والهامش مع التنبيهات'),
('treasury.vaults.manage', 'treasury', 'Manage the vault registers and transactions — the multi-currency cash boxes (T-07/T-08) / إدارة الخزائن وحركاتها: الصناديق متعددة العملات'),
('treasury.transfers.clearing', 'treasury', 'Manage the inter-account transfer netting with the in-transit clearing account (T-06) / إدارة مقاصة التحويلات بين الحسابات عبر حساب الأموال في الطريق'),
('treasury.card_reconciliation.manage', 'treasury', 'Manage the card/gateway settlement reconciliation surfaces — the batches reconciled to receipts and card charges (T-09/T-10) / إدارة تسوية البطاقات والبوابات: مطابقة الدفعات مع المقبوضات ومصروفات البطاقات'),
('treasury.custody.manage', 'treasury', 'Manage the employee custody/advance documents and their settlement against expenses (T-11) / إدارة مستندات عهد وسلف الموظفين وتسويتها مقابل المصروفات'),
('treasury.employee_spend.manage', 'treasury', 'Manage the employee-spend family — travel requests and advances, per-diem policies, mileage rates, corporate cards (L1-07/08/09) / إدارة إنفاق الموظفين: طلبات السفر وسلفها وسياسات البدلات وأجور الميل وبطاقات الشركة')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- The owner template holds all fourteen.
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'accounting.dimensions.manage', 'accounting.revaluation.run',
  'accounting.netting.manage', 'accounting.intercompany.manage',
  'accounting.segments.view', 'accounting.periods.compare',
  'treasury.forecasts.manage', 'treasury.position.view',
  'treasury.guarantees.manage', 'treasury.vaults.manage',
  'treasury.transfers.clearing', 'treasury.card_reconciliation.manage',
  'treasury.custody.manage', 'treasury.employee_spend.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- The accountant template: the finance-plane keys (the accountant is
-- these surfaces' daily user — the existing treasury.fx_revaluation.run
-- precedent's own class: accountant + owner).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'accounting.dimensions.manage', 'accounting.revaluation.run',
  'accounting.netting.manage', 'accounting.intercompany.manage',
  'accounting.segments.view', 'accounting.periods.compare',
  'treasury.forecasts.manage', 'treasury.position.view',
  'treasury.guarantees.manage', 'treasury.vaults.manage',
  'treasury.transfers.clearing', 'treasury.card_reconciliation.manage',
  'treasury.custody.manage', 'treasury.employee_spend.manage'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- The viewer template: the two pure-read keys (the segments + the
-- position dashboards — the read planes the viewer role already
-- parallels on the statements and balances).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'accounting.segments.view', 'treasury.position.view'
)
WHERE r."key" = 'viewer' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — business + enterprise carry the TWELVE flags;
--    STARTER stays at THE DECLARED NEUTRAL ZERO (the 0130 precedent —
--    the depth pack is a horizontal capability, not a starter feature).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'accounting.dimensions', 'accounting.revaluation', 'accounting.netting',
  'accounting.intercompany', 'treasury.forecasts', 'treasury.position',
  'treasury.guarantees', 'treasury.vaults',
  'treasury.travel', 'treasury.cards',
  'accounting.dualbook', 'accounting.ic_trade'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('accounting.dimensions' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 142)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
