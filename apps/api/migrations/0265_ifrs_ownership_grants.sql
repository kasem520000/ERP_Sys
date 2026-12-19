-- PHASE-067 (W-302 — T-01, the foundation wave, dated 2026-12-19) ·
-- migration 0265 · THE DATA-ONLY GRANTS BLOCK (the 0215/0228/0231/
-- 0234/0239/0253 pattern): the NINE permission keys + the TWO feature
-- flags (CR-36 b + f — both sides together in the same increment: the
-- matrix §3.43 rows + the PERMISSION_SEED_MIGRATIONS list + the
-- permissions-drift CLI's own copy + the feature-catalog closed
-- registration extend in the SAME change — the 0152/W-134 lesson).
--
--   §1 THE NINE KEYS (the drift 494 → 503, zero-drift from the first
--     increment, seed = matrix): the IFRS Advanced Compliance II
--     family (CR-43 — the transaction/ownership family; the master
--     plan's D-12 law): ifrs.combinations.manage (the IFRS 3
--     acquisition register + the PPA worksheet authoring) ·
--     ifrs.combinations.approve (THE SoD APPROVAL KEY — OWNER ONLY:
--     the approver ≠ the author class, the D-05/066 CGU-gate
--     precedent; arbitrary allocations distort goodwill, so every
--     combination rides this authority) · ifrs.sbp.manage (the
--     IFRS 2 plans + grants + the vesting schedule + the forfeiture
--     acts) · ifrs.db-plans.manage (the IAS 19 plan register + the
--     net-DB-liability computation + the read-only payroll EOS
--     reconciliation) · ifrs.actuarial.manage (the versioned
--     assumption register + the run history + the sensitivity
--     disclosure) · ifrs.hyperinflation.manage (the IAS 29 index
--     register + the designation-gated restatement run mode) ·
--     ifrs.nci.manage (the IFRS 10/IFRS 3 ownership register + the
--     NCI share presentation over the 034 machinery) ·
--     ifrs.xbrl.manage (the taxonomy mapping layer + the tagged-fact
--     generation + the validation report) · ifrs.xbrl.export (the
--     export act itself — the 054 SAF-T wizard precedent's own key
--     class: the export surface registers with the export wizard,
--     never a second surface). Hyphens in PERMISSION keys are the
--     standing codebase convention (localization.country-packs.
--     manage · ifrs.related-parties.manage — grep verified; the F1
--     underscore law binds FEATURE keys only). ROLE GRANTS (the
--     D-12 law): the OWNER template gets ALL NINE; the ACCOUNTANT
--     template gets the EIGHT manage keys (the ownership family is
--     tenant-plane accountant work — the 0142 §1 "the accountant is
--     these surfaces' daily user" precedent) EXCEPT
--     ifrs.combinations.approve (OWNER ONLY — the SoD split: the
--     approver ≠ the author class); the VIEWER template gets NONE
--     (the family's disclosure surfaces ride the 066
--     ifrs.disclosures.read key + the report contracts — no new
--     read key this family); the other templates get NONE.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the TWO feature
--     flags — ifrs.ownership (the business/ownership family:
--     combinations · SBP · DB plans · actuarial · hyperinflation ·
--     NCI — ENTERPRISE ONLY) · ifrs.structured-reporting (the XBRL
--     structured-reporting family — ENTERPRISE ONLY). THE KEY-SHAPE
--     LAW (the F1/0006 floor — the 0232 correction's own class,
--     pinned at the FIRST authoring): every key carries underscore
--     segments ONLY.
--   §3 ROUTE_PERMISSIONS STAY 1,907 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave, the W-313 band). PUBLIC_ROUTES STAY 39. SESSION_ROUTES
--     STAY 74 (NO public IFRS surface — all the family's surfaces
--     ride the authenticated tenant console, the D-15 law).
--
--   THE D-01 DISCLOSURE: the chain 264 → 265 · ENTITY_CATALOG 528
--   (ZERO table delta — this migration adds no tables; the phase's
--   SIX slots together: 517 → 528) · the permissions drift 494 →
--   503 (the NINE keys — zero-drift from the first increment, both
--   sides together) · ROUTE_PERMISSIONS 1,907 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE NINE PERMISSION KEYS (matrix §3.43; the drift 494 → 503 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('ifrs.combinations.manage', 'ifrs', 'Manage the business combinations — the IFRS 3 acquisition register (the acquirer/acquiree group entities, the acquisition date, the consideration breakdown with the contingent-consideration fields) and the PPA allocation worksheet with its source-evidenced fair values (the D-05 worksheet law: no line without its citation); the combination journal and the consolidation entry ride the posting engine at the writer waves / إدارة اندماج الأعمال: سجل الاستحواذ بتفصيل المقابل مع البدل المشروط، وجدول توزيع ثمن الشراء بقيم عادلة موثقة المصدر، والقيد عبر المحرك'),
('ifrs.combinations.approve', 'ifrs', 'Approve the business combinations — the SoD approval gate (the approver never the author class): arbitrary allocations distort goodwill, so every combination''s PPA completeness (the BR-114 law) rides this authority before the posting act / اعتماد اندماج الأعمال — فصل الموافقة عن الإعداد: لا قيد إلا بعد اكتمال التوزيع الموثق'),
('ifrs.sbp.manage', 'ifrs', 'Manage the share-based payments — the IFRS 2 plans (equity-settled and cash-settled with the vesting terms) and the grants (the grant-date fair value from sourced model inputs, never a fabricated price; the vesting-condition tracking; the forfeiture reversal of the remaining schedule; the cash-settled remeasurement through the engine) / إدارة المدفوعات على أساس الأسهم: الخطط والمنح بقيمة عادلة موثقة وتتبع الاستحقاق والمصادرة وإعادة القياس النقدي عبر المحرك'),
('ifrs.db-plans.manage', 'ifrs', 'Manage the defined-benefit plans — the IAS 19 plan register (the benefit formula per plan) and the net-DB-liability computation (the service cost + the net interest in P&L, the remeasurements in the equity reserve), reconciling read-only against the payroll EOS data — the feed, never a duplication / إدارة خطط المزايا المحددة: السجل والمعادلة والمركز بخدماته وفوائده وإعادة قياسه في الاحتياطي، ومطابقة نهاية الخدمة قراءة فقط'),
('ifrs.actuarial.manage', 'ifrs', 'Manage the actuarial assumptions — the versioned register (the discount rate, the salary growth, the mortality table, the turnover — every rate with its cited source), the append-only run history, and the ±reasonable-shift sensitivity disclosure / إدارة الافتراضات الاكتوارية: السجل المرقم بمصادر موثقة وسجل التشغيلات وإفصاح تحليل الحساسية'),
('ifrs.hyperinflation.manage', 'ifrs', 'Manage the hyperinflation mode — the IAS 29 index series register with its NOT-NULL official designation evidence and the designation-gated restatement run mode (the typed refusal without the verified designation — no tenant flagged by guesswork; the net-monetary gain/loss posting through the engine) / إدارة اقتصادات التضخم المفرط: سجل المؤشرات بدليل التصنيف الرسمي ووضع إعادة العرض المقيّد بالتصنيف الموثق، وربح المركز النقدي عبر المحرك'),
('ifrs.nci.manage', 'ifrs', 'Manage the ownership register — the IFRS 10/IFRS 3 non-controlling-interest presentation over the group entities (the additive ownership register, source-evidenced), the NCI share of profit and equity in the consolidated statements, and the partial-goodwill allocation consistent with the goodwill register / إدارة سجل الملكية: عرض الحصص غير المسيطرة على كيانات المجموعة ونصيبها من الربح والحقوق والشهرة الجزئية بما يطابق السجل'),
('ifrs.xbrl.manage', 'ifrs', 'Manage the XBRL layer — the taxonomy mapping register (the statement line → taxonomy concept) and the tagged-fact generation with its validation report (unmapped/failing facts block the export with typed errors — the report lists every failure) / إدارة طبقة XBRL: ربط المفاهيم وتوليد الحقائق الموسومة وتقرير التحقق الذي يفصل كل فشل ويحجب التصدير'),
('ifrs.xbrl.export', 'ifrs', 'Export the XBRL-tagged statutory statements — the structured-reporting export act through the export wizard surface (the SAF-T precedent: never a second export surface); the export refuses past a failing validation / تصدير القوائم المالية الموسومة عبر معالج التصدير — يرفض عند أي فشل تحقق')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL NINE (the D-12 law: the tenant-plane
-- family rides the owner template; the SoD approval key rides it too —
-- the owner is the approver class).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ifrs.combinations.manage',
  'ifrs.combinations.approve',
  'ifrs.sbp.manage',
  'ifrs.db-plans.manage',
  'ifrs.actuarial.manage',
  'ifrs.hyperinflation.manage',
  'ifrs.nci.manage',
  'ifrs.xbrl.manage',
  'ifrs.xbrl.export'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — the EIGHT manage keys (the family is the
-- accountant's daily work — the 0142 §1 precedent) EXCEPT
-- ifrs.combinations.approve (OWNER ONLY — the SoD split: the
-- approver ≠ the author class, the D-05/D-12 law).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ifrs.combinations.manage',
  'ifrs.sbp.manage',
  'ifrs.db-plans.manage',
  'ifrs.actuarial.manage',
  'ifrs.hyperinflation.manage',
  'ifrs.nci.manage',
  'ifrs.xbrl.manage',
  'ifrs.xbrl.export'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE VIEWER TEMPLATE: NONE (no new read key this family — the
-- disclosure surfaces ride the 066 ifrs.disclosures.read key + the
-- report contracts). THE SALES/PURCHASING/WAREHOUSE/CASHIER/
-- PAYROLL_OFFICER TEMPLATES: NONE (the least-privilege floor — the
-- IFRS transaction/ownership family is the accounting plane's own
-- work; the platform_admin template gets NONE either: there is NO
-- platform-plane IFRS register this phase, disclosed at D-02).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the TWO family flags (the closed-catalog
--    registration at feature-catalog.ts rides the SAME increment):
--    ifrs.ownership on enterprise ONLY (the business/ownership family
--    — combinations · SBP · DB plans · actuarial · hyperinflation ·
--    NCI) · ifrs.structured-reporting on enterprise ONLY (the XBRL
--    structured-reporting family). THE F1 KEY-SHAPE LAW re-pinned:
--    underscore segments ONLY (the 0232 correction class never
--    re-hits — pinned at the FIRST authoring).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ifrs.ownership'
])
WHERE "key" IN ('enterprise')
  AND NOT ('ifrs.ownership' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ifrs.structured-reporting'
])
WHERE "key" IN ('enterprise')
  AND NOT ('ifrs.structured-reporting' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 265)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
