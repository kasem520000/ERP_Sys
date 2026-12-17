-- PHASE-065 (W-268 — T-01, the foundation wave, dated 2026-12-17) ·
-- migration 0239 · THE DATA-ONLY GRANTS BLOCK (the 0215/0228/0231/0234
-- pattern): the SIX permission keys + the TWO feature flags (CR-36
-- b + f — both sides together in the same increment: the matrix §3.41
-- rows + the PERMISSION_SEED_MIGRATIONS list + the permissions-drift
-- CLI's own copy + the feature-catalog closed registration extend in
-- the SAME change — the 0152/W-134 lesson).
--
--   §1 THE SIX KEYS (the drift 477 → 483, zero-drift from the first
--     increment, seed = matrix): the Growth Platform family — ALL
--     platform-plane operator keys (the phase doc §4's own letter;
--     the matrix §3.10 law: platform staff hold the growth family's
--     platform namespace, the 060 portal precedent's exact grant
--     shape): growth.referrals.manage (the referrals console — the
--     codes + the reward-credit ledger review) ·
--     growth.partners.manage (the partner program console — the
--     accounts + the attribution/consent links + the commission
--     statements) · growth.campaigns.manage (the campaigns console —
--     the authoring + the delivery ladder) · growth.analytics.view
--     (the dashboards — the MRR/ARR/churn + the adoption + the
--     health boards) · growth.feedback.moderate (the voting board's
--     moderation queue) · platform.trust.manage (the trust center +
--     the legal library + the public changelog content — the §3.10
--     never-tenant-assignable namespace, the 062 platform brand
--     precedent). ROLE GRANTS (the phase doc §4 law): the
--     PLATFORM_ADMIN template ONLY — the tenant-plane surfaces (the
--     referral card, the tips, the voting, the trust pages, the
--     changelog) need NO new tenant keys (the OWNER/tenant templates
--     get NONE, disclosed); the growth console rows ride the
--     dual-gate nav law at the web waves.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the TWO feature
--     flags — growth.referrals (the referral program's tenant
--     surfaces) · growth.tips (the in-app tips engine) — BOTH
--     ALL-PLANS (STARTER + BUSINESS + ENTERPRISE — the phase doc
--     §4's own letter: "referrals and the voting board are
--     public-plane features available to all plans unless the pricing
--     table says otherwise"; the voting board itself is a public
--     surface with NO flag). THE KEY-SHAPE LAW (the F1/0006 floor —
--     the 0232 correction's own class, re-pinned at the FIRST
--     authoring): every key carries underscore segments ONLY.
--   §3 ROUTE_PERMISSIONS STAY 1,792 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 34 (the FIVE widenings — the public
--     changelog + the feature-requests trio + the partner login —
--     land at their own waves with their route rows + their dated
--     notes, D-17). SESSION_ROUTES STAY 73 (+1 at the tips wave).
--
--   THE D-01 DISCLOSURE: the chain 238 → 239 · ENTITY_CATALOG 504
--   (ZERO table delta — this migration adds no tables; the four
--   slots' +11 together: 493 → 504) · the permissions drift 477 →
--   483 (the SIX keys — zero-drift from the first increment, both
--   sides together) · ROUTE_PERMISSIONS 1,792 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE SIX PERMISSION KEYS (matrix §3.41; the drift 477 → 483 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('growth.referrals.manage', 'growth', 'Manage the referral program console — the referral-code register and the reward-credit ledger review (the append-only grant/application rows; the price tables are never touched) / إدارة برنامج الإحالة: رموز الإحالة ومراجعة سجل أرصدة المكافآت دون المساس بجداول الأسعار'),
('growth.partners.manage', 'growth', 'Manage the partner program console — the partner accounts with their margins, the attribution links with the RECORDED consent, and the commission statements (statements, never payouts) / إدارة برنامج الشركاء: الحسابات والهوامش وروابط الإسناد بالموافقة الموثقة وكشوف العمولات'),
('growth.campaigns.manage', 'growth', 'Author and deliver in-app announcement campaigns — the bilingual ANNOUNCEMENT/TIP register, the segment targeting, and the delivery ladder through the inbox + outbox only / تأليف حملات الإعلانات داخل التطبيق وإيصالها عبر البريد والصندوق القائمين فقط'),
('growth.analytics.view', 'growth', 'View the growth analytics dashboards — the MRR/ARR/churn revenue overview with the reconciliation tie, the feature-adoption folds, and the customer health scores (advisory only) / عرض لوحات تحليلات النمو: الإيرادات الشهرية والسنوية والتسرب وتبنّي الميزات وصحة العملاء الاستشارية'),
('growth.feedback.moderate', 'growth', 'Moderate the feature-request voting board — the status ladder (PLANNED/IN_PROGRESS/SHIPPED), the spam hides, and the public roadmap curation / إشراف لوحة طلبات الميزات: سلم الحالات وإخفاء المزعجات وتنظيم خارطة الطريق العامة'),
('platform.trust.manage', 'platform', 'Manage the public trust center and the legal content — the legal document library (Terms/DPA/SLA/AUP), the trust badges, and the platform changelog entries (the never-tenant-assignable namespace) / إدارة مركز الثقة والمحتوى القانوني العام ومقالات سجل التغييرات')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE PLATFORM_ADMIN ROLE TEMPLATE — the ONLY template (the phase doc
-- §4 law: platform-plane operator keys ride the platform_admin
-- template, the matrix §3.10 platform-staff law; the 0195 grants
-- precedent's exact grant shape).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'growth.referrals.manage',
  'growth.partners.manage',
  'growth.campaigns.manage',
  'growth.analytics.view',
  'growth.feedback.moderate',
  'platform.trust.manage'
)
WHERE r."key" = 'platform_admin' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE OWNER/ACCOUNTANT/SALES/PURCHASING/WAREHOUSE/CASHIER/VIEWER/
-- PAYROLL_OFFICER TEMPLATES: NONE (the phase doc §4's own letter,
-- disclosed at §1 — the tenant-plane surfaces [the referral card, the
-- tips, the voting, the trust pages, the changelog] need NO new
-- tenant keys: the referral card rides tenancy.subscription.manage,
-- the tips read rides the session plane, the voting + the trust +
-- the changelog are public surfaces).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the TWO family flags on ALL THREE plans (the
--    phase doc §4's "available to all plans" reading, disclosed):
--    STARTER + BUSINESS + ENTERPRISE. THE F1 KEY-SHAPE LAW re-pinned:
--    underscore segments ONLY (the 0232 correction class never
--    re-hits — pinned at the FIRST authoring).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'growth.referrals'
])
WHERE "key" IN ('starter', 'business', 'enterprise')
  AND NOT ('growth.referrals' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'growth.tips'
])
WHERE "key" IN ('starter', 'business', 'enterprise')
  AND NOT ('growth.tips' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 239)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
