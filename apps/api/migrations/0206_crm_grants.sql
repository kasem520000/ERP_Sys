-- PHASE-060 (W-174 — T-01, dated 2026-12-12) ·
-- migration 0206 · THE DATA-ONLY GRANTS BLOCK (the 0195/0200 pattern —
-- the 0044/0046/0047 → 0152/0158/0169/0179/0187/0195 precedent): the
-- ELEVEN permission keys + the TWO feature flags (CR-36 b + f — both
-- sides together in the same increment: the matrix §3.36 rows + the
-- PERMISSION_SEED_MIGRATIONS list + the permissions-drift spec's own
-- copy extend in the SAME change — the 0152/W-134 lesson).
--
--   §1 THE ELEVEN KEYS (the drift 442 → 453, zero-drift from the first
--     increment, seed = mirror): the sales & CRM depth family —
--     crm.opportunities (the pipeline board + the stage config) ·
--     crm.campaigns (the campaign/cost/member register) ·
--     sales.targets (the target register + the vs-actual reads) ·
--     sales.territories (the territory tree + assignments) ·
--     sales.forecasts (the forecast snapshots + the weighted reads) ·
--     sales.rebates (the agreement register + the accrual/settlement
--     console) · sales.channels (the channel registry) ·
--     pricing.agreements (the contract price register) ·
--     pricing.rules (the formula rules) · partners.credit_scoring (the
--     score history console + the review triggers) ·
--     portal.customer_accounts (the portal invite/manage console —
--     the RISKY surface: the account sees the partner's financial
--     documents, hence its own key never folded into a broader one).
--     ROLE GRANTS — the tenant-plane family (never platform.*): the
--     OWNER template gets ALL ELEVEN (the 0056 owner law); the
--     ACCOUNTANT gets the financial five (targets, forecasts, rebates,
--     agreements, rules); the SALES template gets the pipeline six
--     (opportunities, campaigns, targets, territories, forecasts,
--     channels); the viewer/cashier/warehouse templates get NONE.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the TWO feature
--     flags — crm.depth (the pipeline/campaign/targets/territories
--     family) + sales.customer_portal (the customer-portal plane, the
--     038 purchasing.supplier_portal precedent's own shape) —
--     BUSINESS+ENTERPRISE (STARTER none; template-composable, the F1
--     law; no manifest enablement lands this wave).
--   §3 ROUTE_PERMISSIONS STAY 1,607 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 30 (the portal login's public route +
--     its definer slot land with the portal wave W-186 per the
--     0188/0198 precedent).
--
--   THE D-01 DISCLOSURE: the chain 205 → 206 · ENTITY_CATALOG 465
--   (ZERO table delta — this migration adds no tables; the five slots'
--   +17 together: 448 → 465) · the permissions drift 442 → 453 (the
--   +11 keys — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,607 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE ELEVEN PERMISSION KEYS (matrix §3.36; the drift 442 → 453 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('crm.opportunities', 'crm', 'Manage the opportunity pipeline — the configurable stages, the board moves with audit, the value/probability/owner register (S-01) / إدارة فرص البيع: المراحل القابلة للتهيئة واللوحة بحركات موثقة والقيمة والاحتمالية والمالك'),
('crm.campaigns', 'crm', 'Manage the marketing campaigns — the member attribution and the cost register feeding the ROI computation (S-02) / إدارة الحملات التسويقية: انتساب الأعضاء وسجل التكاليف لحساب العائد'),
('sales.targets', 'sales', 'Manage the sales targets — rep/team/territory × period with the vs-actual aggregation (S-03) / إدارة أهداف المبيعات: مندوب أو فريق أو منطقة في فترة مع مقارنة الفعلي'),
('sales.territories', 'sales', 'Manage the sales territories — the geographic tree and the partner/rep assignment windows (S-04) / إدارة مناطق البيع: الشجرة الجغرافية ونوافذ إسناد العملاء والمندوبين'),
('sales.forecasts', 'sales', 'Manage the sales forecast snapshots — the weighted pipeline and the history baseline per period (S-17) / إدارة لقطات التوقع: خط الأنابيب المرجّح وخط الأساس التاريخي لكل فترة'),
('sales.rebates', 'sales', 'Manage the volume rebate agreements — the append-only scales, the periodic accruals (G-75), and the credit-note settlements (S-05) / إدارة اتفاقيات خصومات الحجم: المقاييس والاستحقاقات الدورية والتسوية بإشعار دائن'),
('sales.channels', 'sales', 'Manage the governed sales-channel registry with per-channel pricing (S-11) / إدارة سجل قنوات البيع المحكوم بتسعير لكل قناة'),
('pricing.agreements', 'pricing', 'Manage the contract price agreements — validity windows, quantity bounds, priority; the first layer of the resolution precedence (S-06/S-18) / إدارة اتفاقيات الأسعار التعاقدية: صلاحية وحدود كمية وأولوية — الطبقة الأولى في أولوية التسوية'),
('pricing.rules', 'pricing', 'Manage the price-list formula rules — cost + margin + rounding with evaluation order and preview parity (S-07) / إدارة قواعد صيغ قوائم الأسعار: التكلفة والهامش والتقريب مع ترتيب التقييم ومعاينة مطابقة'),
('partners.credit_scoring', 'partners', 'Operate the partner credit-scoring console — the automated review triggers and the score history; complements the dunning ladder / تشغيل لوحة التقييم الائتماني: محفزات المراجعة الآلية وسجل النتائج — يكمّل سلّم التحصيل'),
('portal.customer_accounts', 'portal', 'Manage the customer-portal accounts — the contact-scoped invitations on the hashed-token plane; the risky surface with its own key (S-20) / إدارة حسابات بوابة العملاء: دعوات بنطاق جهة الاتصال عبر الرموز الملبّدة — سطح حساس بمفتاحه الخاص')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL ELEVEN (the 0056 owner law: the
-- non-platform family rides the owner template).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'crm.opportunities', 'crm.campaigns', 'sales.targets', 'sales.territories',
  'sales.forecasts', 'sales.rebates', 'sales.channels',
  'pricing.agreements', 'pricing.rules', 'partners.credit_scoring',
  'portal.customer_accounts'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — the financial five (targets, forecasts,
-- rebates, agreements, rules: the money-adjacent family the
-- close-cycle reads).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'sales.targets', 'sales.forecasts', 'sales.rebates',
  'pricing.agreements', 'pricing.rules'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES TEMPLATE — the pipeline six (the CRM-facing family the
-- sales office runs daily).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'crm.opportunities', 'crm.campaigns', 'sales.targets',
  'sales.territories', 'sales.forecasts', 'sales.channels'
)
WHERE r."key" = 'sales' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE VIEWER/CASHIER/WAREHOUSE/PAYROLL_OFFICER TEMPLATES: NONE — the
-- depth surfaces are management planes (the 0056 dunning class).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the TWO flags on business + enterprise; STARTER
--    gets none; the template-composable letter recorded (no manifest
--    enablement lands this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'crm.depth'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('crm.depth' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'sales.customer_portal'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('sales.customer_portal' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 206)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
