-- PHASE-068 (W-319 — T-01, the foundation wave, dated 2026-12-21) ·
-- migration 0270 · THE DATA-ONLY GRANTS BLOCK (the 0215/0228/0231/
-- 0234/0239/0253/0265 pattern): the NINE permission keys + the THREE
-- feature flags (CR-36 b + f — both sides together in the same
-- increment: the matrix §3.44 rows + the PERMISSION_SEED_MIGRATIONS
-- list + the permissions-drift CLI's own copy + the feature-catalog
-- closed registration extend in the SAME change — the 0152/W-134
-- lesson).
--
--   §1 THE NINE KEYS (the drift 503 → 512, zero-drift from the first
--     increment, seed = matrix): the accrual engine, revenue
--     recognition & recurring-commerce family (CR-44 — the phase doc
--     §4's own list, the master plan's D-09 law):
--     accounting.schedules.manage (the allocation-schedule register +
--     the period grid + the amendments) · accounting.schedules.post
--     (the period-run posting act — the release/recognition/
--     amortization slices through the EXISTING posting engine, the
--     accounting.journal_entries.post class) ·
--     accounting.accruals.manage (the recurring-journal accrual
--     templates + the auto-reversal pairing) · sales.recurring.manage
--     (the recurring invoice templates + the generation runs) ·
--     sales.standing-orders.manage (the customer standing orders +
--     the release discipline) · sales.subscriptions.manage (the
--     subscription depth: the escalation clauses + the renewal
--     repricing) · sales.usage.manage (the metered usage register +
--     the rating) · sales.contract-balances.read (the IFRS-15
--     contract-asset/liability register + the RPO disclosure's read
--     plane) · accounting.allocation.read (the schedules board's read
--     plane — the close checklist's own register walk). Hyphens in
--     PERMISSION keys are the standing codebase convention
--     (ifrs.combinations.approve · localization.country-packs.manage
--     — grep verified; the F1 underscore law binds FEATURE keys
--     only). ROLE GRANTS (the D-09 law: OWNER + ACCOUNTANT the
--     manage family — the 067 pattern; the SoD split settles at T-01
--     against the matrix precedent: NO approval key rides this
--     family — the posting rides the standing accounting keys, so
--     there is NO owner-only key — and the matrix namespace
--     precedent carries the SALES template on the sales.* manage
--     keys, the sales.commissions.manage class): the OWNER template
--     ALL NINE; the ACCOUNTANT template ALL NINE (the accounting
--     plane's daily user — the 0142 §1 precedent — + the sales-plane
--     manage keys per the commissions/dunning precedent); the SALES
--     template the FOUR sales.* manage keys; the VIEWER template the
--     TWO read keys (the 066 ifrs.disclosures.read precedent class);
--     the other templates NONE.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the THREE family
--     flags — accounting.accrual_engine (the accrual/deferral
--     engine: the allocation schedules + the deferred revenue +
--     the recognition + the prepaid amortization + the accrual
--     auto-reversal) · sales.recurring_billing (the recurring
--     document generation: the invoice templates + the standing
--     orders) · sales.subscriptions_depth (the subscription billing
--     depth: the metered usage + the escalation + the renewal
--     repricing) — ALL THREE BUSINESS + ENTERPRISE (the tier-4
--     precedent, the phase doc §4's own letter; STARTER the declared
--     neutral zero). THE KEY-SHAPE LAW (the F1/0006 floor — the
--     0232/0266 correction class, the FOURTH instance taught the
--     lesson; the master plan's D-10 names it AND this migration
--     ships the underscore shape at the FIRST authoring): every
--     FEATURE key carries underscore segments ONLY — the phase
--     doc §4's own hyphenated spellings (accrual-engine ·
--     recurring-billing · subscriptions-depth) are the authored-plan
--     artifact the F1 law corrects, never shipped.
--   §3 ROUTE_PERMISSIONS STAY 1,973 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave, the W-330 band). PUBLIC_ROUTES STAY 39. SESSION_ROUTES
--     STAY 74 (NO public accrual surface — all the family's surfaces
--     ride the authenticated tenant console, the D-12 law).
--
--   THE D-01 DISCLOSURE: the chain 269 → 270 · ENTITY_CATALOG 535
--   (ZERO table delta — this migration adds no tables; the phase's
--   FOUR slots together: 528 → 535) · the permissions drift 503 →
--   512 (the NINE keys — zero-drift from the first increment, both
--   sides together) · ROUTE_PERMISSIONS 1,973 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE NINE PERMISSION KEYS (matrix §3.44; the drift 503 → 512 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('accounting.schedules.manage', 'accounting', 'Manage the allocation schedules — the multi-consumer periodic-allocation register (deferred revenue · revenue recognition · prepaid expense · SBP vesting · the grants/provisions time-release): the source-document link, the rule (ratably / milestones / deliverables / straight-line units), the period grid, and the future-only amendments (rule changes re-grid the unposted tail — the posted grid is immutable history) / إدارة جداول التوزيع: السجل متعدد المستهلكين بوثيقة المصدر والقاعدة وشبكة الفترات، والتعديلات الفترات القادمة فقط دون مسك الموثق'),
('accounting.schedules.post', 'accounting', 'Post the allocation period runs — the release/recognition/amortization slices through the EXISTING posting engine (DR deferred-revenue / CR revenue per period; the prepaid slices; the recognition entries), idempotent per period key — the replayed run is the typed rejection / ترحيل تشغيلات الفترة لجداول التوزيع عبر محرك الترحيل القائم، مرة واحدة لكل فترة، وإعادة التشغيل رفض مصنّف'),
('accounting.accruals.manage', 'accounting', 'Manage the monthly accrual templates — the recurring-journal machinery extended with the auto-reversal pair (accrue at close, reverse first day of the next period, both legs exactly once each), the approval path from DRAFT riding the existing approval machinery / إدارة قوالب الاستحقاق الشهرية: توسيع القيود المتكررة بزوج العكس التلقائي، مرة واحدة لكل ساق، والموافقة عبر آلية الاعتماد القائمة'),
('sales.recurring.manage', 'sales', 'Manage the recurring invoice templates — the generic recurring sales-invoice register (customer, lines, cycle, validity — not tied to a service contract) + the idempotent generation runs per period key (the concurrent double-fire a graceful skip) / إدارة قوالب الفواتير المتكررة العامة وتشغيلات التوليد مرة واحدة لكل فترة'),
('sales.standing-orders.manage', 'sales', 'Manage the customer standing orders — the blanket-orders release discipline mirrored on the customer side: the order template, the cycle, the max-commitment caps with the over-release typed rejection, and the idempotent per-period generation / إدارة الأوامر الدائمة لجانب العملاء: مرآة انضباط أوامر التغطية بسقف الالتزام والرفض المصنف للإفراج الزائد'),
('sales.subscriptions.manage', 'sales', 'Manage the subscription billing depth — the escalation clauses (indexed or fixed-step, effective-dated as NEW rows, never a price-table edit) + the renewal repricing on the RENEWED contract-copy flow / إدارة عمق الاشتراكات: بنود التصاعد بتواريخ سريان وصفوف جديدة، وإعادة تسعير التجديد عبر مسار النسخ المتجدد'),
('sales.usage.manage', 'sales', 'Manage the metered usage — the subscription usage register + the rating into invoice lines ONLY against priced plan lines (unrated events queue, never a guess; audit events on rating) / إدارة الاستخدام المقاس: السجل والتقييم ضد بنود مسعّرة فقط، وغير المقيّم في قائمة الانتظار'),
('sales.contract-balances.read', 'sales', 'Read the IFRS-15 contract balances — the contract-asset/liability derived register (recognized vs billed, with the computation stamps) + the RPO disclosure (the transaction price allocated to unsatisfied obligations with expected timing) / قراءة أصول والتزامات العقود: السجل المشتق بإفصاح الالتزامات المتبقية وتوقيتها'),
('accounting.allocation.read', 'accounting', 'Read the allocation boards — the schedules register + the period grid + the deferred/prepaid liability and coverage balance reports'' read plane (the close checklist''s own register walk) / قراءة لوحات التوزيع: السجل وشبكة الفترات وتقارير الأرصدة المؤجلة والمغطاة')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";

--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL NINE (the D-09 law: the tenant-plane
-- family rides the owner template).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'accounting.schedules.manage',
  'accounting.schedules.post',
  'accounting.accruals.manage',
  'sales.recurring.manage',
  'sales.standing-orders.manage',
  'sales.subscriptions.manage',
  'sales.usage.manage',
  'sales.contract-balances.read',
  'accounting.allocation.read'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — ALL NINE (the accounting plane's daily
-- user — the 0142 §1 precedent — + the sales-plane manage keys per
-- the matrix commissions/dunning precedent; there is NO SoD split
-- key this family: the posting rides the standing accounting keys,
-- so no approval authority rides these keys at all).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'accounting.schedules.manage',
  'accounting.schedules.post',
  'accounting.accruals.manage',
  'sales.recurring.manage',
  'sales.standing-orders.manage',
  'sales.subscriptions.manage',
  'sales.usage.manage',
  'sales.contract-balances.read',
  'accounting.allocation.read'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES TEMPLATE — the FOUR sales.* manage keys (the matrix
-- namespace precedent: the sales plane's daily work, the
-- sales.commissions.manage class; the read keys ride the accountant
-- + viewer templates, never a second sales read surface).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'sales.recurring.manage',
  'sales.standing-orders.manage',
  'sales.subscriptions.manage',
  'sales.usage.manage'
)
WHERE r."key" = 'sales' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE VIEWER TEMPLATE — the TWO read keys (the 066
-- ifrs.disclosures.read precedent: the disclosure/report surfaces'
-- pure-read plane). THE PURCHASING/WAREHOUSE/CASHIER/PAYROLL_OFFICER
-- TEMPLATES: NONE (the least-privilege floor — the accrual/recurring
-- family is the accounting + sales planes' own work; the
-- platform_admin template gets NONE either: there is NO
-- platform-plane register this phase, disclosed at D-02).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'sales.contract-balances.read',
  'accounting.allocation.read'
)
WHERE r."key" = 'viewer' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the THREE family flags (the closed-catalog
--    registration at feature-catalog.ts rides the SAME increment):
--    ALL THREE BUSINESS + ENTERPRISE (the tier-4 precedent, the phase
--    doc §4's own letter; STARTER the declared neutral zero). THE
--    F1 KEY-SHAPE LAW (the 0232/0266 correction class, pinned at the
--    FIRST authoring — the W-315 fourth-instance lesson standing):
--    underscore segments ONLY — the hyphenated phase-doc spellings
--    never ship.
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'accounting.accrual_engine'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('accounting.accrual_engine' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'sales.recurring_billing'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('sales.recurring_billing' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'sales.subscriptions_depth'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('sales.subscriptions_depth' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 270)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
