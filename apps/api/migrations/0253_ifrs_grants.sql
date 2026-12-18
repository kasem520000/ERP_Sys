-- PHASE-066 (W-286 — T-01, the foundation wave, dated 2026-12-18) ·
-- migration 0253 · THE DATA-ONLY GRANTS BLOCK (the 0215/0228/0231/0234/
-- 0239 pattern): the ELEVEN permission keys + the TWO feature flags
-- (CR-36 b + f — both sides together in the same increment: the matrix
-- §3.42 rows + the PERMISSION_SEED_MIGRATIONS list + the
-- permissions-drift CLI's own copy + the feature-catalog closed
-- registration extend in the SAME change — the 0152/W-134 lesson).
--
--   §1 THE ELEVEN KEYS (the drift 483 → 494, zero-drift from the first
--     increment, seed = matrix): the IFRS Advanced Compliance I family
--     — ALL tenant-plane accountant keys (the master plan's D-10 law:
--     the IFRS family is the tenant's own compliance work, the matrix
--     §3 per-module grant law): ifrs.related-parties.manage (the IAS 24
--     relation graph + the disclosure derivation) · ifrs.grants.manage
--     (the IAS 20 register + both recognition methods + the forfeiture
--     flip) · ifrs.held-for-sale.manage (the IFRS 5 classification +
--     the criteria checklist + the remeasurement with the capped
--     reversal) · ifrs.investment-property.manage (the IAS 40 class
--     flag + the fair-value/cost model election) ·
--     ifrs.goodwill.manage (the IFRS 3 register + the annual-test
--     scheduling) · ifrs.provisions.manage (the IAS 37 provisions +
--     movements + contingencies) · ifrs.impairment.manage (the IAS 36
--     test workflow — the indicators → the recoverable amount → the
--     posting acts) · ifrs.impairment.approve (THE SoD APPROVAL KEY —
--     OWNER ONLY: the approver ≠ the author class, and the D-15 CGU
--     definition gate rides it) · ifrs.going-concern.manage (the IAS 1
--     assessment at close) · ifrs.disclosures.read (the disclosure
--     pack — the read-only surface) · ifrs.ecl.manage (the ECL console
--     — the evidenced rate register + the periodic runs, the §2.10
--     extension's own act). Hyphens in PERMISSION keys are the
--     standing codebase convention (localization.country-packs.manage
--     · reports.ar-alloc.read — grep verified; the F1 underscore law
--     binds FEATURE keys only). ROLE GRANTS (the D-10 law): the OWNER
--     template gets ALL ELEVEN; the ACCOUNTANT template gets the ten
--     manage/read keys (the family is accountant work — the 0142 §1
--     "the accountant is these surfaces' daily user" precedent) EXCEPT
--     ifrs.impairment.approve (OWNER ONLY — the SoD split: the
--     approver ≠ the author class); ifrs.disclosures.read ALSO rides
--     the VIEWER template (the read-only disclosure surface, the 0142
--     viewer law); the other templates get NONE.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the TWO feature
--     flags — ifrs.measurements (the measurement family: related
--     parties · grants · HFS/IP · goodwill · impairment · provisions ·
--     going concern · ECL — BUSINESS + ENTERPRISE) · ifrs.disclosures
--     (the disclosure-pack family — ENTERPRISE ONLY). THE KEY-SHAPE
--     LAW (the F1/0006 floor — the 0232 correction's own class,
--     pinned at the FIRST authoring): every key carries underscore
--     segments ONLY.
--   §3 ROUTE_PERMISSIONS STAY 1,822 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 39. SESSION_ROUTES STAY 74 (NO public
--     IFRS surface — all the family's surfaces ride the authenticated
--     tenant console, D-12's own letter).
--
--   THE D-01 DISCLOSURE: the chain 252 → 253 · ENTITY_CATALOG 515
--   (ZERO table delta — this migration adds no tables; the phase's
--   FIVE slots together: 504 → 515) · the permissions drift 483 →
--   494 (the ELEVEN keys — zero-drift from the first increment, both
--   sides together) · ROUTE_PERMISSIONS 1,822 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE ELEVEN PERMISSION KEYS (matrix §3.42; the drift 483 → 494 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('ifrs.related-parties.manage', 'ifrs', 'Manage the related-party relation graph — the IAS 24 typed taxonomy (ownership/control/KMP/family across partners, employees, and group entities) with the evidence citation on every relation, and the RP transaction/balance disclosure derivation over the 054 TP extracts / إدارة سجل الأطراف ذات العلاقة: التصنيف الموثق بدليل مصدر لكل علاقة واشتقاق إفصاح المعاملات والأرصدة'),
('ifrs.grants.manage', 'ifrs', 'Manage the government grants — the IAS 20 register with both recognition methods (deferred income over the vesting schedule, or deduction from asset), the condition tracking with the forfeiture risk flags, and the forfeiture flip posting through the engine / إدارة المنح الحكومية: أسلوبا الاعتراف وتتبع الشروط ومخاطر المصادرة وترحيل أثرها'),
('ifrs.held-for-sale.manage', 'ifrs', 'Manage the held-for-sale classification — the IFRS 5 criteria checklist (sale-active + within a year), the carrying-minus-costs-to-sell remeasurement with the write-down posted through the engine, and the reversal capped at the prior write-down / إدارة الأصول المحتفظ بها للبيع: قائمة الشروط وإعادة القياس بالتكلفة ناقص تكاليف البيع وتراجع محدود بالخفض السابق'),
('ifrs.investment-property.manage', 'ifrs', 'Manage the investment-property class — the IAS 40 flag on the asset register with the per-property fair-value/cost model election, the fair-value updates riding the 026 revaluation machinery, and the IAS 40 disclosure pack / إدارة العقارات الاستثمارية: العلامة على سجل الأصول واختيار نموذج القيمة العادلة أو التكلفة عبر آلية إعادة التقييم القائمة'),
('ifrs.goodwill.manage', 'ifrs', 'Manage the goodwill register — the IFRS 3 CGU-allocated balances with the annual-test scheduling (test-only, NO amortization; empty-capable until 067 records business combinations — never a fabricated opening balance) / إدارة سجل الشهرة: الأرصدة الموزعة على وحدات توليد النقد والاختبار السنوي بلا استهلاك'),
('ifrs.provisions.manage', 'ifrs', 'Manage the provisions and contingencies — the IAS 37 typed register (warranty/litigation/onerous contract/restructuring/other) with the present-obligation recognition checklist, the append-only addition/use/release/reversal movements, and the disclosure-only contingency register (never recognized) / إدارة المخصصات والأحداث الطارئة: السجل المصنف وقائمة الاعتراف والحركات الملحقة وسجل الإفصاح بلا اعتراف'),
('ifrs.impairment.manage', 'ifrs', 'Run the impairment test workflow — the IAS 36 indicator checklist, the CGU/asset allocation, the recoverable amount (the higher of FVCTS and the evidenced VIU from the 053 forecasting feed), and the loss/reversal postings through the engine / تنفيذ اختبارات الإضمحلال: المؤشرات والتوزيع والمبلغ القابل للاسترداد وترحيل الخسارة والتراجع عبر المحرك'),
('ifrs.impairment.approve', 'ifrs', 'Approve the CGU definitions and the impairment conclusions — the SoD approval gate (the approver never the author class): arbitrary CGU splits distort impairment, so every definition change and every annual-test conclusion rides this authority / اعتماد تعريفات وحدات توليد النقد ونتائج الإضمحلال — فصل الموافقة عن الإعداد حمايةً من التلاعب'),
('ifrs.going-concern.manage', 'ifrs', 'Manage the going-concern assessment at period close — the IAS 1 indicator checklist, the management evaluation with evidence attachments (the 053 cash-flow-forecast links), the material-uncertainty disclosure drafting, and the 058 risk-register linkage / إدارة تقييم افتراض الاستمرارية عند الإقفال: المؤشرات وتقييم الإدارة بالأدلة ومسودة الإفصاح وربط سجل المخاطر'),
('ifrs.disclosures.read', 'ifrs', 'Read the IFRS disclosure pack — the related-party disclosure, the provision movement schedule (incl. the ECL charge/release lines), the impairment summary, and the going-concern note, every figure the registers'' own read / قراءة حزمة إفصاحات المعايير المتقدمة: الأطراف ذات العلاقة وحركات المخصصات وملخص الإضمحلال وملاحظة الاستمرارية'),
('ifrs.ecl.manage', 'ifrs', 'Manage the expected-credit-loss console — the IFRS 9 simplified provision matrix: the evidenced rate register over the ar.aging buckets (no rate without its source — the worksheet refuses to post) and the periodic runs posting the AR allowance through the engine as one journal per run / إدارة الخسائر الائتمانية المتوقعة: معدلات موثقة على أعمار المدينين وتشغيلات دورية بقيد واحد لكل تشغيل')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL ELEVEN (the D-10 law: the tenant-plane
-- family rides the owner template; the SoD approval key rides it too —
-- the owner is the approver class).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ifrs.related-parties.manage',
  'ifrs.grants.manage',
  'ifrs.held-for-sale.manage',
  'ifrs.investment-property.manage',
  'ifrs.goodwill.manage',
  'ifrs.provisions.manage',
  'ifrs.impairment.manage',
  'ifrs.impairment.approve',
  'ifrs.going-concern.manage',
  'ifrs.disclosures.read',
  'ifrs.ecl.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — the TEN manage/read keys (the family is
-- the accountant's daily work — the 0142 §1 precedent) EXCEPT
-- ifrs.impairment.approve (OWNER ONLY — the SoD split: the approver ≠
-- the author class, the D-10/D-15 law).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ifrs.related-parties.manage',
  'ifrs.grants.manage',
  'ifrs.held-for-sale.manage',
  'ifrs.investment-property.manage',
  'ifrs.goodwill.manage',
  'ifrs.provisions.manage',
  'ifrs.impairment.manage',
  'ifrs.going-concern.manage',
  'ifrs.disclosures.read',
  'ifrs.ecl.manage'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE VIEWER TEMPLATE — the read-only disclosure surface only (the
-- 0142 §1 viewer law: the pure-read key rides the viewer template).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ifrs.disclosures.read'
)
WHERE r."key" = 'viewer' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES/PURCHASING/WAREHOUSE/CASHIER/PAYROLL_OFFICER TEMPLATES:
-- NONE (the least-privilege floor — the IFRS measurement family is
-- the accounting plane's own work; the platform_admin template gets
-- NONE either: there is NO platform-plane IFRS register this phase,
-- disclosed at D-02).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the TWO family flags (the closed-catalog
--    registration at feature-catalog.ts rides the SAME increment):
--    ifrs.measurements on business + enterprise (starter does NOT get
--    the measurement family — the declared neutral zero) ·
--    ifrs.disclosures on enterprise ONLY (the disclosure-pack family
--    is the enterprise tier's own). THE F1 KEY-SHAPE LAW re-pinned:
--    underscore segments ONLY (the 0232 correction class never
--    re-hits — pinned at the FIRST authoring).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ifrs.measurements'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('ifrs.measurements' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ifrs.disclosures'
])
WHERE "key" IN ('enterprise')
  AND NOT ('ifrs.disclosures' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 253)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
